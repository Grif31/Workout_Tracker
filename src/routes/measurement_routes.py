import os
import secrets
from datetime import datetime
from flask import Blueprint, jsonify, request, current_app, g
from flask_jwt_extended import jwt_required, get_jwt_identity
from flask_limiter.util import get_remote_address
from werkzeug.utils import secure_filename
from limiter import limiter
from models import db, BodyMeasurement, ProgressPhoto
from schemas import MeasurementSchema, _MEASUREMENT_FIELDS
from utils.validation import validate_body

ALLOWED_EXTENSIONS = {'jpg', 'jpeg', 'png', 'webp'}
MAX_PHOTO_BYTES = 5 * 1024 * 1024  # 5 MB
# Photos are files on the one server's disk, so an account's total is capped:
# a weekly front/side/back set for two years is about 300.
MAX_PHOTOS_PER_USER = 300
# Per-account caps reset with every free signup, so the disk also has a
# ceiling for all photos together: past it uploads pause for everyone, which
# beats a full disk taking the whole server down.
DEFAULT_PHOTO_STORAGE_MAX_GB = 5.0

_measurement_schema = MeasurementSchema()

def _allowed(filename: str) -> bool:
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS


def _photo_storage_max_bytes() -> float:
    try:
        gb = float(os.environ.get('PHOTO_STORAGE_MAX_GB', DEFAULT_PHOTO_STORAGE_MAX_GB))
    except ValueError:
        gb = DEFAULT_PHOTO_STORAGE_MAX_GB
    return gb * 1024 ** 3


def _dir_bytes(path: str) -> int:
    if not os.path.isdir(path):
        return 0
    return sum(entry.stat().st_size for entry in os.scandir(path) if entry.is_file())


def _is_image(head: bytes) -> bool:
    """The file's own signature, not its name: a .jpg can hold anything."""
    return (head.startswith(b'\xff\xd8\xff')                        # JPEG
            or head.startswith(b'\x89PNG\r\n\x1a\n')                 # PNG
            or (head[:4] == b'RIFF' and head[8:12] == b'WEBP'))         # WebP

measurement_bp = Blueprint('measurement_bp', __name__)


@measurement_bp.get('/api/measurements')
@jwt_required()
def get_measurements():
    user_id = get_jwt_identity()
    entries = (
        BodyMeasurement.query
        .filter_by(user_id=user_id)
        .order_by(BodyMeasurement.date.desc())
        .all()
    )
    return jsonify([e.to_dict() for e in entries]), 200


@measurement_bp.post('/api/measurements')
@jwt_required()
@validate_body(_measurement_schema)
def create_measurement():
    user_id = get_jwt_identity()
    data      = g.validated
    waist     = data.get('waist')
    chest     = data.get('chest')
    right_arm = data.get('right_arm')
    left_arm  = data.get('left_arm')
    right_leg = data.get('right_leg')
    left_leg  = data.get('left_leg')
    date_str  = data.get('date')

    entry_date = datetime.strptime(date_str, "%Y-%m-%d") if date_str else datetime.now()

    entry = BodyMeasurement(
        user_id=user_id,
        date=entry_date,
        waist=float(waist) if waist is not None else None,
        chest=float(chest) if chest is not None else None,
        right_arm=float(right_arm) if right_arm is not None else None,
        left_arm=float(left_arm) if left_arm is not None else None,
        right_leg=float(right_leg) if right_leg is not None else None,
        left_leg=float(left_leg) if left_leg is not None else None,
    )
    db.session.add(entry)
    db.session.commit()
    return jsonify(entry.to_dict()), 201


@measurement_bp.put('/api/measurements/<int:entry_id>')
@jwt_required()
@validate_body(_measurement_schema)
def update_measurement(entry_id):
    user_id = get_jwt_identity()
    entry = db.session.get(BodyMeasurement, entry_id)
    if not entry or str(entry.user_id) != str(user_id):
        return jsonify({'message': 'Not found'}), 404

    data = g.validated
    if data.get('date'):
        try:
            entry.date = datetime.strptime(data['date'], "%Y-%m-%d")
        except ValueError:
            return jsonify({'message': 'Invalid date'}), 400
    # Full replace: a field left blank in the edit form is cleared, not kept
    for field in _MEASUREMENT_FIELDS:
        value = data.get(field)
        setattr(entry, field, float(value) if value is not None else None)

    db.session.commit()
    return jsonify(entry.to_dict()), 200


@measurement_bp.delete('/api/measurements/<int:entry_id>')
@jwt_required()
def delete_measurement(entry_id):
    user_id = get_jwt_identity()
    entry = db.session.get(BodyMeasurement, entry_id)
    if not entry or str(entry.user_id) != str(user_id):
        return jsonify({'message': 'Not found'}), 404
    db.session.delete(entry)
    db.session.commit()
    return jsonify({'message': 'Deleted'}), 200


@measurement_bp.get('/api/progress-photos')
@jwt_required()
def get_progress_photos():
    user_id = get_jwt_identity()
    photos = (
        ProgressPhoto.query
        .filter_by(user_id=user_id)
        .order_by(ProgressPhoto.date.desc())
        .all()
    )
    return jsonify([p.to_dict() for p in photos]), 200


@measurement_bp.post('/api/progress-photos')
@jwt_required()
@limiter.limit('30 per hour', key_func=lambda: f"progress_photo:{get_jwt_identity()}")
# Shared by every account behind one IP, so making accounts doesn't reset it
@limiter.limit('60 per day', key_func=lambda: f"progress_photo_ip:{get_remote_address()}")
def upload_progress_photo():
    user_id = get_jwt_identity()

    if 'photo' not in request.files:
        return jsonify({'message': 'No file provided'}), 400
    file = request.files['photo']
    if file.filename == '':
        return jsonify({'message': 'No file selected'}), 400
    if not _allowed(file.filename):
        return jsonify({'message': 'File type not allowed. Use jpg, png, or webp.'}), 400

    file.seek(0, 2)
    size = file.tell()
    file.seek(0)
    if size > MAX_PHOTO_BYTES:
        return jsonify({'message': 'File too large (max 5 MB)'}), 400
    if not _is_image(file.read(12)):
        return jsonify({'message': 'That file is not a jpg, png, or webp image.'}), 400
    file.seek(0)
    if ProgressPhoto.query.filter_by(user_id=user_id).count() >= MAX_PHOTOS_PER_USER:
        return jsonify({'message': f'You can keep up to {MAX_PHOTOS_PER_USER} progress photos. Delete some to add more.'}), 400

    photos_dir = os.path.join(current_app.static_folder, 'progress_photos')
    if _dir_bytes(photos_dir) + size > _photo_storage_max_bytes():
        current_app.logger.error('Progress photo storage ceiling reached; uploads paused')
        return jsonify({'message': "Photo uploads are paused right now. Your existing photos are safe; try again later."}), 503
    os.makedirs(photos_dir, exist_ok=True)

    ext = secure_filename(file.filename).rsplit('.', 1)[1].lower()
    # Served from public /static, so the URL is the only thing guarding a body
    # photo. A random part keeps it from being guessable from the user id and
    # an upload time.
    filename = f'{user_id}_{secrets.token_urlsafe(16)}.{ext}'
    file.save(os.path.join(photos_dir, filename))

    host = request.host_url.rstrip('/')
    photo_url = f'{host}/static/progress_photos/{filename}'
    notes = request.form.get('notes', '').strip() or None

    photo = ProgressPhoto(user_id=user_id, photo_url=photo_url, notes=notes)
    db.session.add(photo)
    db.session.commit()
    return jsonify(photo.to_dict()), 201


@measurement_bp.delete('/api/progress-photos/<int:photo_id>')
@jwt_required()
def delete_progress_photo(photo_id):
    user_id = get_jwt_identity()
    photo = db.session.get(ProgressPhoto, photo_id)
    if not photo or str(photo.user_id) != str(user_id):
        return jsonify({'message': 'Not found'}), 404

    # Remove file from disk
    try:
        filename = photo.photo_url.split('/static/progress_photos/')[-1]
        file_path = os.path.join(current_app.static_folder, 'progress_photos', filename)
        if os.path.exists(file_path):
            os.remove(file_path)
    except Exception:
        pass

    db.session.delete(photo)
    db.session.commit()
    return jsonify({'message': 'Deleted'}), 200
