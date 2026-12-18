"""
Tests for /api/signup, /api/login, and /api/auth/social
"""
import json
import os
import time
from unittest.mock import patch

import pytest


class TestSignup:

    def test_signup_success(self, client):
        res = client.post('/api/signup', json={
            'username': 'newuser',
            'email': 'new@example.com',
            'password': 'password123',
        })
        assert res.status_code == 201
        data = res.get_json()
        assert 'token' in data
        assert data['user']['email'] == 'new@example.com'
        assert data['user']['username'] == 'newuser'

    def test_signup_missing_username(self, client):
        res = client.post('/api/signup', json={
            'email': 'new@example.com',
            'password': 'password123',
        })
        assert res.status_code == 400
        assert 'message' in res.get_json()

    def test_signup_missing_email(self, client):
        res = client.post('/api/signup', json={
            'username': 'newuser',
            'password': 'password123',
        })
        assert res.status_code == 400

    def test_signup_missing_password(self, client):
        res = client.post('/api/signup', json={
            'username': 'newuser',
            'email': 'new@example.com',
        })
        assert res.status_code == 400

    def test_signup_duplicate_email(self, client, registered_user):
        res = client.post('/api/signup', json={
            'username': 'differentuser',
            'email': 'test@example.com',  # already registered
            'password': 'password123',
        })
        assert res.status_code == 400
        assert 'Email' in res.get_json()['message']

    def test_signup_duplicate_username(self, client, registered_user):
        res = client.post('/api/signup', json={
            'username': 'testuser',  # already registered
            'email': 'different@example.com',
            'password': 'password123',
        })
        assert res.status_code == 400
        assert 'Username' in res.get_json()['message']

    def test_signup_password_is_hashed(self, client, app):
        client.post('/api/signup', json={
            'username': 'hashtest',
            'email': 'hash@example.com',
            'password': 'plaintext',
        })
        from models import User
        with app.app_context():
            user = User.query.filter_by(email='hash@example.com').first()
            assert user is not None
            assert user.password != 'plaintext'


class TestSignupRateLimit:
    """5 a minute alone let one IP make 7,200 throwaway accounts a day."""

    def test_one_ip_gets_20_signups_a_day_however_slowly_it_goes(self, client, monkeypatch):
        import limits.storage.memory as memory_storage
        from limiter import limiter
        clock = {'now': time.time()}
        # Moves only the limiter's clock, a minute per signup, so the per-minute limit never trips
        monkeypatch.setattr(memory_storage, 'time', type('Clock', (), {'time': staticmethod(lambda: clock['now'])}))
        limiter.reset()
        limiter.enabled = True
        try:
            codes = []
            for i in range(21):
                clock['now'] += 61
                codes.append(client.post('/api/signup', json={
                    'username': f'user{i}', 'email': f'user{i}@example.com', 'password': 'password123',
                }).status_code)
            assert codes[:20] == [201] * 20
            assert codes[20] == 429
        finally:
            limiter.enabled = False
            limiter.reset()


class TestLogin:

    def test_login_success(self, client, registered_user):
        res = client.post('/api/login', json={
            'email': 'test@example.com',
            'password': 'password123',
        })
        assert res.status_code == 200
        data = res.get_json()
        assert 'access_token' in data
        assert data['email'] == 'test@example.com'
        assert data['username'] == 'testuser'

    def test_login_wrong_password(self, client, registered_user):
        res = client.post('/api/login', json={
            'email': 'test@example.com',
            'password': 'wrongpassword',
        })
        assert res.status_code == 401
        assert 'Invalid' in res.get_json()['message']

    def test_login_wrong_email(self, client, registered_user):
        res = client.post('/api/login', json={
            'email': 'nobody@example.com',
            'password': 'password123',
        })
        assert res.status_code == 401

    def test_login_returns_user_fields(self, client, registered_user):
        res = client.post('/api/login', json={
            'email': 'test@example.com',
            'password': 'password123',
        })
        data = res.get_json()
        assert 'id' in data
        assert 'username' in data
        assert 'email' in data
        assert 'access_token' in data
        # Password should never be returned
        assert 'password' not in data

    def test_login_token_is_string(self, client, registered_user):
        res = client.post('/api/login', json={
            'email': 'test@example.com',
            'password': 'password123',
        })
        token = res.get_json()['access_token']
        assert isinstance(token, str)
        assert len(token) > 0


class TestAppleSocialAuth:

    def test_apple_fails_closed_without_bundle_id(self, client):
        """With APPLE_BUNDLE_ID unset, Apple auth must reject the token before
        any network call — never silently skip audience verification."""
        def _no_network(*args, **kwargs):
            raise AssertionError('network call attempted before config check')

        with patch.dict(os.environ, {}, clear=False):
            os.environ.pop('APPLE_BUNDLE_ID', None)
            with patch('routes.auth_routes.http_requests.get', _no_network):
                res = client.post('/api/auth/social', json={
                    'provider': 'apple', 'token': 'any-identity-token',
                })
        assert res.status_code == 401
        assert 'not configured' in res.get_json()['message'].lower()

    def test_unknown_provider_rejected(self, client):
        res = client.post('/api/auth/social', json={
            'provider': 'myspace', 'token': 'x',
        })
        assert res.status_code == 401


class _FakeResp:
    def __init__(self, payload, ok=True):
        self._payload = payload
        self.ok = ok

    def json(self):
        return self._payload


def _google_responses(tokeninfo, tokeninfo_ok=True, name='Social Person'):
    def _get(url, *args, **kwargs):
        if 'tokeninfo' in url:
            return _FakeResp(tokeninfo, ok=tokeninfo_ok)
        return _FakeResp({'name': name})
    return _get


GOOGLE_CLIENT = 'our-ios-client.apps.googleusercontent.com'


class TestGoogleSocialAuth:

    def _post(self, client, get):
        with patch.dict(os.environ, {'GOOGLE_CLIENT_IDS': f'other-id, {GOOGLE_CLIENT}'}):
            with patch('routes.auth_routes.http_requests.get', get):
                return client.post('/api/auth/social', json={
                    'provider': 'google', 'token': 'google-access-token',
                })

    def test_fails_closed_without_client_ids(self, client):
        def _no_network(*args, **kwargs):
            raise AssertionError('network call attempted before config check')

        with patch.dict(os.environ, {}, clear=False):
            os.environ.pop('GOOGLE_CLIENT_IDS', None)
            with patch('routes.auth_routes.http_requests.get', _no_network):
                res = client.post('/api/auth/social', json={
                    'provider': 'google', 'token': 'x',
                })
        assert res.status_code == 401
        assert 'not configured' in res.get_json()['message'].lower()

    def test_valid_token_creates_social_account(self, client, app):
        res = self._post(client, _google_responses({
            'aud': GOOGLE_CLIENT, 'email': 'new@example.com', 'email_verified': 'true',
        }))
        assert res.status_code == 200
        body = res.get_json()
        assert body['access_token']
        assert body['email'] == 'new@example.com'
        from models import User
        user = User.query.filter_by(email='new@example.com').first()
        assert user.is_social_only
        assert user.name == 'Social Person'

    def test_token_for_another_app_rejected(self, client, registered_user):
        res = self._post(client, _google_responses({
            'aud': 'someone-elses-app.apps.googleusercontent.com',
            'azp': 'someone-elses-app.apps.googleusercontent.com',
            'email': 'test@example.com', 'email_verified': 'true',
        }))
        assert res.status_code == 401
        assert 'access_token' not in res.get_json()

    def test_azp_match_accepted(self, client):
        res = self._post(client, _google_responses({
            'aud': 'web-backend-id', 'azp': GOOGLE_CLIENT,
            'email': 'azp@example.com', 'email_verified': 'true',
        }))
        assert res.status_code == 200

    def test_unverified_email_cannot_sign_into_existing_account(self, client, registered_user):
        res = self._post(client, _google_responses({
            'aud': GOOGLE_CLIENT, 'email': 'test@example.com', 'email_verified': 'false',
        }))
        assert res.status_code == 401
        assert 'access_token' not in res.get_json()

    def test_invalid_token_rejected(self, client):
        res = self._post(client, _google_responses({'error': 'invalid_token'}, tokeninfo_ok=False))
        assert res.status_code == 401

    def test_verified_email_links_existing_account(self, client, registered_user):
        res = self._post(client, _google_responses({
            'aud': GOOGLE_CLIENT, 'email': 'test@example.com', 'email_verified': 'true',
        }))
        assert res.status_code == 200
        assert res.get_json()['id'] == registered_user['user']['id']

    def test_facebook_no_longer_accepted(self, client):
        def _no_network(*args, **kwargs):
            raise AssertionError('facebook token should not be looked up')

        with patch('routes.auth_routes.http_requests.get', _no_network):
            res = client.post('/api/auth/social', json={
                'provider': 'facebook', 'token': 'fb-token',
            })
        assert res.status_code == 401


class TestSocialPreHijack:
    """Signup never proved the address, and social login links by email. An
    attacker could register the victim's email with a password of their own,
    wait for the victim to sign in with Google/Apple, and log in afterward."""

    def _google(self, client, email='test@example.com'):
        with patch.dict(os.environ, {'GOOGLE_CLIENT_IDS': GOOGLE_CLIENT}):
            with patch('routes.auth_routes.http_requests.get', _google_responses({
                'aud': GOOGLE_CLIENT, 'email': email, 'email_verified': 'true',
            })):
                return client.post('/api/auth/social', json={'provider': 'google', 'token': 't'})

    def _password_login(self, client, pw='password123'):
        return client.post('/api/login', json={'email': 'test@example.com', 'password': pw})

    def test_squatters_password_stops_working(self, client, registered_user):
        # registered_user is the squatter: signed up with the victim's address.
        res = self._google(client)
        assert res.status_code == 200
        assert res.get_json()['id'] == registered_user['user']['id']
        assert self._password_login(client).status_code == 401

    def test_squatters_existing_session_is_revoked(self, client, registered_user):
        squatter = self._password_login(client).get_json()
        self._google(client)
        me = client.get('/api/me', headers={'Authorization': f"Bearer {squatter['access_token']}"})
        assert me.status_code == 401
        refresh = client.post('/api/refresh',
                              headers={'Authorization': f"Bearer {squatter['refresh_token']}"})
        assert refresh.status_code == 401

    def test_verified_owner_can_sign_in_again_with_social(self, client, registered_user):
        first = self._google(client).get_json()
        second = self._google(client)
        assert second.status_code == 200
        assert second.get_json()['id'] == first['id']
        me = client.get('/api/me', headers={'Authorization': f"Bearer {first['access_token']}"})
        assert me.status_code == 200  # a later social sign-in revokes nothing

    def test_password_proven_by_reset_survives_social_sign_in(self, client, registered_user):
        with patch('routes.auth_routes._send_otp_email') as send:
            client.post('/api/forgot-password', json={'email': 'test@example.com'})
        otp = send.call_args[0][1]
        client.post('/api/reset-password', json={
            'email': 'test@example.com', 'otp': otp, 'new_password': 'proven456',
        })
        assert self._google(client).status_code == 200
        assert self._password_login(client, 'proven456').status_code == 200

    def test_new_social_account_is_verified(self, client, app):
        self._google(client, email='fresh@example.com')
        from models import User
        assert User.query.filter_by(email='fresh@example.com').first().email_verified


class TestAppleEmailVerified:

    def _apple(self, client, payload):
        import jwt as pyjwt
        with patch.dict(os.environ, {'APPLE_BUNDLE_ID': 'com.aretefitness.app'}), \
             patch('routes.auth_routes.http_requests.get',
                   return_value=_FakeResp({'keys': [{'kid': 'k1'}]})), \
             patch.object(pyjwt, 'get_unverified_header', return_value={'kid': 'k1'}), \
             patch('jwt.algorithms.RSAAlgorithm.from_jwk', return_value='public-key'), \
             patch.object(pyjwt, 'decode', return_value=payload):
            return client.post('/api/auth/social', json={'provider': 'apple', 'token': 'id-token'})

    def test_unverified_email_cannot_sign_into_existing_account(self, client, registered_user):
        res = self._apple(client, {'email': 'test@example.com', 'email_verified': 'false'})
        assert res.status_code == 401
        assert 'access_token' not in res.get_json()

    def test_verified_email_accepted_as_bool_or_string(self, client):
        for i, flag in enumerate((True, 'true')):
            res = self._apple(client, {'email': f'apple{i}@example.com', 'email_verified': flag})
            assert res.status_code == 200, (flag, res.get_json())


class TestAppleAudience:
    """Real signed tokens, so the audience check itself runs: Apple sets
    `aud` to the bundle ID of the app that asked, so the App Store app and the
    dev build each need theirs listed."""

    BOTH = 'com.aretefitness.app, com.aretefitness.app.dev'

    @pytest.fixture(scope='class')
    def signer(self):
        from cryptography.hazmat.primitives.asymmetric import rsa
        from jwt.algorithms import RSAAlgorithm
        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        jwk = json.loads(RSAAlgorithm.to_jwk(key.public_key()))
        return key, {**jwk, 'kid': 'test-kid'}

    def _sign_in(self, client, signer, aud, bundle_env):
        import jwt as pyjwt
        key, jwk = signer
        token = pyjwt.encode(
            {'iss': 'https://appleid.apple.com', 'aud': aud, 'exp': int(time.time()) + 600,
             'email': 'apple-aud@example.com', 'email_verified': 'true'},
            key, algorithm='RS256', headers={'kid': 'test-kid'},
        )
        with patch.dict(os.environ, {'APPLE_BUNDLE_ID': bundle_env}), \
             patch('routes.auth_routes.http_requests.get', return_value=_FakeResp({'keys': [jwk]})):
            return client.post('/api/auth/social', json={'provider': 'apple', 'token': token})

    def test_accepts_the_app_store_app_and_the_dev_build(self, client, signer):
        for aud in ('com.aretefitness.app', 'com.aretefitness.app.dev'):
            res = self._sign_in(client, signer, aud, self.BOTH)
            assert res.status_code == 200, (aud, res.get_json())

    def test_rejects_a_token_issued_to_another_app(self, client, signer):
        res = self._sign_in(client, signer, 'com.someone.else', self.BOTH)
        assert res.status_code == 401
        assert 'audience' in res.get_json()['message'].lower()

    def test_a_single_bundle_id_still_works_and_excludes_the_dev_build(self, client, signer):
        assert self._sign_in(client, signer, 'com.aretefitness.app', 'com.aretefitness.app').status_code == 200
        assert self._sign_in(client, signer, 'com.aretefitness.app.dev', 'com.aretefitness.app').status_code == 401


class TestRefresh:

    def _refresh_token(self, client, registered_user):
        res = client.post('/api/login', json={
            'email': 'test@example.com', 'password': 'password123',
        })
        return res.get_json()['refresh_token']

    def test_refresh_issues_new_tokens(self, client, registered_user):
        token = self._refresh_token(client, registered_user)
        res = client.post('/api/refresh', headers={'Authorization': f'Bearer {token}'})
        assert res.status_code == 200
        assert res.get_json()['access_token']

    def test_refresh_rejected_after_account_deleted(self, client, registered_user):
        token = self._refresh_token(client, registered_user)
        from models import db, User
        db.session.delete(db.session.get(User, registered_user['user']['id']))
        db.session.commit()

        res = client.post('/api/refresh', headers={'Authorization': f'Bearer {token}'})
        assert res.status_code == 401
