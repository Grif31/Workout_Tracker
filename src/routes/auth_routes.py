import hashlib
import hmac
import json
import os
import secrets
import threading
import requests as http_requests
from datetime import datetime, timedelta, timezone
from flask import Blueprint, request, jsonify, current_app, g
from sqlalchemy import func
from models import db, User
from werkzeug.security import check_password_hash, generate_password_hash
from flask_jwt_extended import (
    create_access_token, create_refresh_token, jwt_required, get_jwt_identity,
)
from limiter import limiter
from schemas import SignupSchema, ResetPasswordSchema, ChangePasswordSchema
from utils.validation import validate_body

auth_bp = Blueprint('auth_bp', __name__)

_signup_schema          = SignupSchema()
_reset_password_schema  = ResetPasswordSchema()
_change_password_schema = ChangePasswordSchema()


def _str_field(data, key):
    # Public endpoints: a wrong-typed field is treated as missing rather than
    # reaching .strip() and turning into a 500.
    value = data.get(key) if isinstance(data, dict) else None
    return value if isinstance(value, str) else ''


def _user_by_email(email):
    # Case-insensitive: accounts made before signup lowercased the address
    # still hold it as typed, and the reset routes lowercase what they're sent.
    return User.query.filter(func.lower(User.email) == email.strip().lower()).first()


@auth_bp.route('/api/login', methods=['POST'])
@limiter.limit('10 per minute')
def login():
    data = request.get_json(silent=True)
    # Accept either 'identifier' (new clients) or 'email' (backwards compat)
    identifier = _str_field(data, 'identifier') or _str_field(data, 'email')
    password = _str_field(data, 'password')
    if not identifier or not password:
        return jsonify({'message': 'Invalid credentials'}), 401

    user = _user_by_email(identifier) or User.query.filter_by(username=identifier).first()

    if user and check_password_hash(user.password, password):
        access  = create_access_token(identity=str(user.id))
        refresh = create_refresh_token(identity=str(user.id))
        return jsonify({'access_token': access, 'refresh_token': refresh, **user.to_dict()}), 200
    return jsonify({'message': 'Invalid credentials'}), 401


@auth_bp.post('/api/signup')
# The daily cap is what bounds throwaway accounts: 5 a minute alone is 7,200 a day.
@limiter.limit('5 per minute;20 per day')
@validate_body(_signup_schema)
def signup():
    try:
        data = g.validated
        username = data.get('username', '').strip()
        email = data.get('email', '').strip().lower()
        password = data.get('password', '')

        if not username or not email or not password:
            return jsonify({'message': 'All fields required'}), 400
        if len(password) < 6:
            return jsonify({'message': 'Password must be at least 6 characters'}), 400
        if _user_by_email(email):
            return jsonify({'message': 'Email already in use'}), 400
        if User.query.filter_by(username=username).first():
            return jsonify({'message': 'Username taken'}), 400

        hashed = generate_password_hash(password, method='pbkdf2:sha256')
        new_user = User(email=email, username=username, password=hashed)
        db.session.add(new_user)
        db.session.commit()

        access  = create_access_token(identity=str(new_user.id))
        refresh = create_refresh_token(identity=str(new_user.id))
        return jsonify({'user': new_user.to_dict(), 'token': access, 'access_token': access, 'refresh_token': refresh}), 201
    except Exception:
        db.session.rollback()
        current_app.logger.exception('Signup failed')
        return jsonify({'message': 'Internal server error'}), 500


@auth_bp.post('/api/refresh')
@jwt_required(refresh=True)
def refresh():
    user_id = get_jwt_identity()
    # Refresh tokens outlive account deletion; without this a deleted account
    # could keep minting access tokens until the refresh token expires.
    if not db.session.get(User, int(user_id)):
        return jsonify({'message': 'User not found'}), 401
    new_access  = create_access_token(identity=user_id)
    new_refresh = create_refresh_token(identity=user_id)
    return jsonify({'access_token': new_access, 'refresh_token': new_refresh}), 200


@auth_bp.post('/api/forgot-password')
@limiter.limit('5 per hour')
def forgot_password():
    data  = request.get_json(silent=True)
    email = _str_field(data, 'email').strip().lower()
    # Always return the same message to prevent email enumeration
    SAFE  = jsonify({'message': 'If that email is registered, a code has been sent.'}), 200
    if not email:
        return SAFE
    user = _user_by_email(email)
    if not user:
        return SAFE
    raw_otp = str(secrets.randbelow(900000) + 100000)  # always 6 digits: 100000–999999
    user.reset_otp_hash     = _hash_otp(raw_otp)
    user.reset_otp_expiry   = datetime.now(timezone.utc) + timedelta(minutes=15)
    user.reset_otp_attempts = 0
    db.session.commit()
    _send_otp_email(user.email, raw_otp)
    return SAFE


@auth_bp.post('/api/verify-otp')
@limiter.limit('10 per hour')
def verify_otp():
    """Check an OTP is valid without consuming it or changing the password."""
    data  = request.get_json(silent=True)
    email = _str_field(data, 'email').strip().lower()
    otp   = _str_field(data, 'otp').strip()
    if not email or not otp:
        return jsonify({'message': 'Email and code are required.'}), 400
    user    = _user_by_email(email)
    INVALID = jsonify({'message': 'Invalid or expired code.'}), 400
    if not user or not user.reset_otp_hash or not user.reset_otp_expiry:
        return INVALID
    if datetime.now(timezone.utc) > user.reset_otp_expiry.replace(tzinfo=timezone.utc):
        user.reset_otp_hash = user.reset_otp_expiry = None
        user.reset_otp_attempts = 0
        db.session.commit()
        return INVALID
    if (user.reset_otp_attempts or 0) >= 5:
        user.reset_otp_hash = user.reset_otp_expiry = None
        user.reset_otp_attempts = 0
        db.session.commit()
        return INVALID
    if not secrets.compare_digest(_hash_otp(otp), user.reset_otp_hash):
        user.reset_otp_attempts = (user.reset_otp_attempts or 0) + 1
        db.session.commit()
        return INVALID
    return jsonify({'message': 'Code verified.'}), 200


@auth_bp.post('/api/reset-password')
@limiter.limit('10 per hour')
@validate_body(_reset_password_schema)
def reset_password():
    data         = g.validated
    email        = data.get('email', '').strip().lower()
    otp          = str(data.get('otp', '')).strip()
    new_password = data.get('new_password', '')
    if not email or not otp or not new_password:
        return jsonify({'message': 'Email, code, and new password are required.'}), 400
    if len(new_password) < 6:
        return jsonify({'message': 'Password must be at least 6 characters.'}), 400
    user = _user_by_email(email)
    INVALID = jsonify({'message': 'Invalid or expired code.'}), 400

    def _clear_otp():
        user.reset_otp_hash     = None
        user.reset_otp_expiry   = None
        user.reset_otp_attempts = 0
        db.session.commit()

    if not user or not user.reset_otp_hash or not user.reset_otp_expiry:
        return INVALID
    if datetime.now(timezone.utc) > user.reset_otp_expiry.replace(tzinfo=timezone.utc):
        _clear_otp()
        return INVALID
    # Lock out after 5 wrong attempts — attacker must request a fresh OTP
    if (user.reset_otp_attempts or 0) >= 5:
        _clear_otp()
        return INVALID
    if not secrets.compare_digest(_hash_otp(otp), user.reset_otp_hash):
        user.reset_otp_attempts = (user.reset_otp_attempts or 0) + 1
        db.session.commit()
        return INVALID
    user.password       = generate_password_hash(new_password, method='pbkdf2:sha256')
    user.is_social_only = False
    user.email_verified = True
    user.token_version  = (user.token_version or 0) + 1
    _clear_otp()
    return jsonify({'message': 'Password reset successfully.'}), 200


@auth_bp.post('/api/me/change-password')
@jwt_required()
@limiter.limit('10 per hour')
@validate_body(_change_password_schema)
def change_password():
    user_id = int(get_jwt_identity())
    user = db.session.get(User, user_id)
    if not user:
        return jsonify({'message': 'User not found.'}), 404
    if user.is_social_only:
        return jsonify({'message': 'Your account uses social sign-in. Use Forgot Password to set a password.'}), 400
    data       = g.validated
    current_pw = data.get('current_password', '')
    new_pw     = data.get('new_password', '')
    confirm_pw = data.get('confirm_password', '')
    if not current_pw or not new_pw or not confirm_pw:
        return jsonify({'message': 'All fields are required.'}), 400
    if new_pw != confirm_pw:
        return jsonify({'message': 'New passwords do not match.'}), 400
    if len(new_pw) < 6:
        return jsonify({'message': 'Password must be at least 6 characters.'}), 400
    if not check_password_hash(user.password, current_pw):
        return jsonify({'message': 'Current password is incorrect.'}), 400
    if current_pw == new_pw:
        return jsonify({'message': 'New password must differ from your current password.'}), 400
    user.password = generate_password_hash(new_pw, method='pbkdf2:sha256')
    user.token_version = (user.token_version or 0) + 1
    db.session.commit()
    # The bump just revoked the caller's own tokens along with everyone
    # else's, so hand this device a fresh pair to stay signed in on.
    return jsonify({
        'message': 'Password changed successfully.',
        'access_token': create_access_token(identity=str(user.id)),
        'refresh_token': create_refresh_token(identity=str(user.id)),
    }), 200


@auth_bp.post('/api/auth/social')
@limiter.limit('20 per hour')
def social_auth():
    data = request.get_json()
    provider = data.get('provider')  # 'apple' | 'google'
    token = data.get('token')

    if not provider or not token:
        return jsonify({'message': 'provider and token required'}), 400

    try:
        email, display_name = _extract_social_identity(provider, token)
    except ValueError as e:
        return jsonify({'message': str(e)}), 401
    except Exception:
        current_app.logger.exception('Social token verification failed')
        return jsonify({'message': 'Could not verify social token'}), 401

    if not email:
        return jsonify({'message': 'Could not retrieve email from provider. Try email/password login.'}), 400
    email = email.strip().lower()

    user = _user_by_email(email)
    if not user:
        # Create a new account for this social identity
        base = email.split('@')[0]
        username = _unique_username(base)
        hashed = generate_password_hash(secrets.token_hex(32), method='pbkdf2:sha256')
        user = User(email=email, username=username, password=hashed, name=display_name,
                    is_social_only=True, email_verified=True)
        db.session.add(user)
        db.session.commit()
    elif not user.email_verified:
        # Signup never proved this address, and the provider just did. If the
        # password account was registered by someone squatting on the address,
        # the password and any sessions are theirs: drop both so the verified
        # owner is the only one who can get in. A genuine owner who also had a
        # password keeps this sign-in and can set a new one via Forgot Password.
        if not user.is_social_only:
            user.password = generate_password_hash(secrets.token_hex(32), method='pbkdf2:sha256')
            user.is_social_only = True
            user.token_version = (user.token_version or 0) + 1
        user.email_verified = True
        db.session.commit()

    access  = create_access_token(identity=str(user.id))
    refresh = create_refresh_token(identity=str(user.id))
    return jsonify({'access_token': access, 'refresh_token': refresh, **user.to_dict()}), 200


# ── helpers ───────────────────────────────────────────────────────────────────

def _hash_otp(otp: str) -> str:
    """Keyed hash for the stored reset code. A 6-digit code has only 900,000
    values, so a bare SHA-256 reverses instantly for anyone holding a DB
    snapshot; keying it with a server secret means the snapshot alone isn't
    enough. Changing JWT_SECRET_KEY invalidates codes still in flight."""
    key = ('otp:' + current_app.config['JWT_SECRET_KEY']).encode()
    return hmac.new(key, otp.encode(), hashlib.sha256).hexdigest()


def _send_otp_email(recipient: str, otp: str) -> None:
    # Sent via Resend's HTTPS API — Railway blocks outbound SMTP ports, so
    # Flask-Mail/smtplib times out in production.
    # Fire-and-forget in a daemon thread so the route returns immediately.
    app = current_app._get_current_object()
    api_key = os.environ.get('RESEND_API_KEY', '')
    sender  = os.environ.get('RESEND_FROM', 'Aretē <support@aretefitnessapp.com>')
    if not api_key:
        app.logger.error('RESEND_API_KEY not set — OTP email not sent to %s', recipient)
        return

    def _send() -> None:
        html = f"""<!DOCTYPE html>
<html><body style="margin:0;padding:0;background:#0D0D0D;font-family:-apple-system,sans-serif;">
  <table width="100%" style="background:#0D0D0D;padding:40px 0;"><tr><td align="center">
  <table width="480" style="background:#1C1C1E;border-radius:16px;border:1px solid #2C2C2E;">
    <tr><td style="padding:32px 40px 0;text-align:center;">
      <p style="font-size:12px;color:#8E8E93;text-transform:uppercase;letter-spacing:1px;margin:0 0 12px;">Ar&#x113;te: Strength &amp; Cardio Log</p>
      <h1 style="color:#fff;font-size:22px;font-weight:700;margin:0 0 8px;">Password Reset Code</h1>
      <p style="color:#8E8E93;font-size:15px;margin:0;">Enter this code in the app to reset your password.</p>
    </td></tr>
    <tr><td style="padding:32px 40px;text-align:center;">
      <div style="background:#0D0D0D;border-radius:12px;border:1px solid #2C2C2E;display:inline-block;padding:20px 48px;">
        <span style="font-size:40px;font-weight:700;color:#30D158;letter-spacing:10px;">{otp}</span>
      </div>
      <p style="color:#8E8E93;font-size:13px;margin:16px 0 0;">Expires in <strong style="color:#fff;">15 minutes</strong></p>
    </td></tr>
    <tr><td style="border-top:1px solid #2C2C2E;padding:20px 40px;text-align:center;">
      <p style="color:#636366;font-size:12px;margin:0;">If you didn&#39;t request this, ignore this email.</p>
      <p style="color:#636366;font-size:12px;margin:6px 0 0;">
        <a href="mailto:support@aretefitnessapp.com" style="color:#30D158;">support@aretefitnessapp.com</a>
      </p>
    </td></tr>
  </table></td></tr></table>
</body></html>"""
        plain = (
            f"Your Aretē reset code: {otp}\n\n"
            f"Expires in 15 minutes.\n"
            f"If you didn't request this, ignore this email."
        )
        try:
            resp = http_requests.post(
                'https://api.resend.com/emails',
                headers={'Authorization': f'Bearer {api_key}'},
                json={
                    'from': sender,
                    'to': [recipient],
                    'subject': 'Your Aretē reset code',
                    'html': html,
                    'text': plain,
                },
                timeout=15,
            )
            if resp.status_code >= 400:
                app.logger.error(
                    'OTP email send failed for %s: HTTP %s %s',
                    recipient, resp.status_code, resp.text,
                )
        except Exception:
            app.logger.exception('OTP email send failed for %s', recipient)

    threading.Thread(target=_send, daemon=True).start()



def _extract_social_identity(provider: str, token: str):
    """Return (email, display_name) for the given OAuth token."""
    if provider == 'google':
        return _verify_google_token(token)

    if provider == 'apple':
        return _verify_apple_token(token)

    raise ValueError(f'Unknown provider: {provider}')


def _verify_google_token(access_token: str):
    """Verify a Google OAuth access token was issued to this app and return (email, name)."""
    # userinfo alone accepts a token minted for ANY Google client, so another
    # app could replay its users' tokens here. tokeninfo exposes the audience.
    client_ids = {c.strip() for c in os.environ.get('GOOGLE_CLIENT_IDS', '').split(',') if c.strip()}
    if not client_ids:
        raise ValueError('Google Sign-In is not configured (GOOGLE_CLIENT_IDS missing)')

    resp = http_requests.get(
        'https://oauth2.googleapis.com/tokeninfo',
        params={'access_token': access_token},
        timeout=10,
    )
    if not resp.ok:
        raise ValueError('Google token invalid')
    info = resp.json()
    if info.get('aud') not in client_ids and info.get('azp') not in client_ids:
        raise ValueError('Google token was not issued for this app')
    # Accounts are matched by email, so an unverified address would let the
    # caller sign into someone else's existing account.
    if str(info.get('email_verified')).lower() != 'true':
        raise ValueError('Google email is not verified')

    profile = http_requests.get(
        'https://www.googleapis.com/userinfo/v2/me',
        headers={'Authorization': f'Bearer {access_token}'},
        timeout=10,
    )
    name = profile.json().get('name') if profile.ok else None
    return info.get('email'), name


def _verify_apple_token(identity_token: str):
    """Decode Apple identityToken JWT and return (email, name)."""
    # Fail closed: without the expected audience we cannot tell our app's
    # tokens from any other app's — never skip the check.
    # Comma-separated, because Apple sets `aud` to the requesting app's bundle
    # ID: the App Store app (com.aretefitness.app) and the dev build
    # (com.aretefitness.app.dev) each get tokens for their own.
    bundle_ids = [b.strip() for b in os.environ.get('APPLE_BUNDLE_ID', '').split(',') if b.strip()]
    if not bundle_ids:
        raise ValueError('Apple Sign-In is not configured (APPLE_BUNDLE_ID missing)')

    try:
        import jwt as pyjwt
        from jwt.algorithms import RSAAlgorithm

        resp = http_requests.get('https://appleid.apple.com/auth/keys', timeout=10)
        keys = resp.json().get('keys', [])

        headers = pyjwt.get_unverified_header(identity_token)
        kid = headers.get('kid')
        key_data = next((k for k in keys if k['kid'] == kid), None)
        if not key_data:
            raise ValueError('Apple public key not found')

        public_key = RSAAlgorithm.from_jwk(json.dumps(key_data))
        payload = pyjwt.decode(
            identity_token,
            public_key,
            algorithms=['RS256'],
            audience=bundle_ids,
            issuer='https://appleid.apple.com',
        )
    except Exception as exc:
        raise ValueError(f'Apple token verification failed: {exc}') from exc
    # Accounts are matched by email, same as the Google path. Apple documents
    # this claim as always true (as bool or "true"), so this only rejects a
    # token that contradicts that.
    if payload.get('email') and str(payload.get('email_verified')).lower() != 'true':
        raise ValueError('Apple email is not verified')
    return payload.get('email'), None


def _unique_username(base: str) -> str:
    """Return a unique username derived from base, appending numbers if needed."""
    candidate = base[:20]
    if not User.query.filter_by(username=candidate).first():
        return candidate
    for i in range(1, 1000):
        candidate = f'{base[:17]}{i}'
        if not User.query.filter_by(username=candidate).first():
            return candidate
    return f'{base[:10]}{secrets.token_hex(4)}'
