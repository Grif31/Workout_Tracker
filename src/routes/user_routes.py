import os
import secrets
from flask import Blueprint, jsonify, request, current_app, g
from werkzeug.utils import secure_filename
from datetime import datetime
from models import (
    db, User, Workout, Exercise, Set, DeviceToken, PersonalRecord, PREvent,
    StrengthScoreSnapshot, BodyweightLog, BodyMeasurement, ProgressPhoto, InsightFeedback,
    CoachProfile, Insight,
    Routine, RoutineDay, WorkoutTemplate, WorkoutTemplateExercise,
    ExerciseTemplate, ExerciseMuscleMapping, UserAchievement, ProfilePRPin,
)
from flask_jwt_extended import  jwt_required, get_jwt_identity
from sqlalchemy.orm import selectinload
from limiter import limiter
from schemas import UpdateProfileSchema, DeviceTokenSchema, CoachProfileSchema
from utils.validation import validate_body

ALLOWED_EXTENSIONS = {'jpg', 'jpeg', 'png', 'webp'}
MAX_AVATAR_BYTES = 5 * 1024 * 1024  # 5 MB

_update_profile_schema = UpdateProfileSchema()
_device_token_schema   = DeviceTokenSchema()
_coach_profile_schema  = CoachProfileSchema()

def _allowed(filename: str) -> bool:
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS


def _remove_user_avatars(avatars_dir, user_id):
    """Delete every avatar file this user owns, found by filename prefix.

    Never by the stored profile_pic_url: PATCH /api/me lets the client set that
    to any string, so trusting it would let one user delete another's file.
    Also clears the pre-token `{id}.{ext}` names.
    """
    if not os.path.isdir(avatars_dir):
        return
    prefix = f'{user_id}_'
    legacy = {f'{user_id}.{ext}' for ext in ALLOWED_EXTENSIONS}
    for name in os.listdir(avatars_dir):
        if name.startswith(prefix) or name in legacy:
            os.remove(os.path.join(avatars_dir, name))

user_bp = Blueprint('user_bp', __name__)

KG_PER_LB = 0.453592
LBS_PER_KG = 2.20462
CM_PER_IN = 2.54


# Converted weights land on a half only when the true value is genuinely close
# to it (±0.15); otherwise they snap to the whole number. The whole-number bias
# keeps unit round-trips stable (100 → 45.5 kg → 100.31 → 100, not 100.5).
HALF_SNAP_TOLERANCE = 0.15


def convert_weight_value(value: float, new_unit: str) -> float:
    """Convert a single weight to the new unit: nearest whole lb/kg, or the
    nearest 0.5 when the converted value is within ±0.15 of a half."""
    scaled = value * (LBS_PER_KG if new_unit == 'lbs' else KG_PER_LB)
    if abs(scaled - round(scaled)) >= 0.5 - HALF_SNAP_TOLERANCE:
        return round(scaled * 2) / 2
    return float(round(scaled))


def _convert_stored_weights(user_id: int, new_unit: str) -> None:
    """Bulk-convert stored weights when the user switches kg↔lbs, preserving the
    invariant that stored values are always in the user's current unit.
    Excludes Workout.volume (canonical lbs) and cardio PR weight_context
    (those hold km/minute milestone targets, not weights)."""
    factor = KG_PER_LB if new_unit == 'kg' else LBS_PER_KG

    def _converted(col):
        # SQL twin of convert_weight_value: whole number unless near a half
        scaled = col * factor
        return db.case(
            (db.func.abs(scaled - db.func.round(scaled)) >= 0.5 - HALF_SNAP_TOLERANCE,
             db.func.round(scaled * 2) / 2.0),
            else_=db.func.round(scaled),
        )

    exercise_ids = (
        db.session.query(Exercise.id)
        .join(Workout, Exercise.workout_id == Workout.id)
        .filter(Workout.user_id == user_id)
        .scalar_subquery()
    )
    Set.query.filter(
        Set.exercise_id.in_(exercise_ids),
        Set.weight.isnot(None),
    ).update({Set.weight: _converted(Set.weight)}, synchronize_session=False)

    PersonalRecord.query.filter(
        PersonalRecord.user_id == user_id,
        PersonalRecord.pr_type.in_(('max_weight', 'estimated_1rm')),
    ).update({PersonalRecord.value: _converted(PersonalRecord.value)}, synchronize_session=False)

    PersonalRecord.query.filter(
        PersonalRecord.user_id == user_id,
        PersonalRecord.pr_type == 'max_reps',
        PersonalRecord.weight_context > 0,
    ).update({PersonalRecord.weight_context: _converted(PersonalRecord.weight_context)}, synchronize_session=False)

    # PR history mirrors personal_records: weight-typed values (and the beaten
    # previous_value) convert; rep counts, times, and km milestones don't.
    # _converted(NULL) stays NULL, so first-ever PRs are unaffected.
    PREvent.query.filter(
        PREvent.user_id == user_id,
        PREvent.pr_type.in_(('max_weight', 'estimated_1rm')),
    ).update({
        PREvent.value: _converted(PREvent.value),
        PREvent.previous_value: _converted(PREvent.previous_value),
    }, synchronize_session=False)

    PREvent.query.filter(
        PREvent.user_id == user_id,
        PREvent.pr_type == 'max_reps',
        PREvent.weight_context > 0,
    ).update({PREvent.weight_context: _converted(PREvent.weight_context)}, synchronize_session=False)

    # A pinned Max Reps PR names the weight it was done at, which converted
    # above; the pin must follow or it stops matching its record
    ProfilePRPin.query.filter(
        ProfilePRPin.user_id == user_id,
        ProfilePRPin.pr_type == 'max_reps',
        ProfilePRPin.weight_context > 0,
    ).update({ProfilePRPin.weight_context: _converted(ProfilePRPin.weight_context)}, synchronize_session=False)

    BodyweightLog.query.filter_by(user_id=user_id).update(
        {BodyweightLog.weight: _converted(BodyweightLog.weight)}, synchronize_session=False)

    # Body measurements have no unit of their own: they follow the weight unit
    # (lbs users measure in inches, kg users in cm), so they switch with it.
    # Tenths, not the weight half-snap, since tape measurements are that fine.
    length_factor = CM_PER_IN if new_unit == 'kg' else 1 / CM_PER_IN
    BodyMeasurement.query.filter_by(user_id=user_id).update({
        getattr(BodyMeasurement, f): db.func.round(getattr(BodyMeasurement, f) * length_factor * 10) / 10.0
        for f in ('waist', 'chest', 'right_arm', 'left_arm', 'right_leg', 'left_leg')
    }, synchronize_session=False)

@user_bp.get('/api/me')
@jwt_required()
def get_current_user():
    userId = get_jwt_identity()
    user = User.query.filter_by(id=userId).first()
    if not user:
        return jsonify({'message': 'User not found'}), 404
    return jsonify(user.to_dict()), 200

@user_bp.patch('/api/me')
@jwt_required()
@validate_body(_update_profile_schema)
def update_user_info():
    userId = get_jwt_identity()
    user = User.query.filter_by(id=userId).first()
    if not user:
        return jsonify({'message': 'User not found'}), 404
    data = g.validated
    if "name" in data:
        user.name = data["name"].strip() or None
    if "bio" in data:
        user.bio = data["bio"].strip() or None
    if "profile_pic_url" in data:
        user.profile_pic_url = data["profile_pic_url"]
    if "bodyweight" in data:
        user.bodyweight = float(data["bodyweight"]) if data["bodyweight"] not in (None, '') else None
    if "height" in data:
        user.height = float(data["height"]) if data["height"] not in (None, '') else None
    if "weight_unit" in data:
        new_unit = data["weight_unit"] if data["weight_unit"] in ('lbs', 'kg') else 'lbs'
        old_unit = user.weight_unit or 'lbs'
        if new_unit != old_unit:
            _convert_stored_weights(user.id, new_unit)
            # If this PATCH also carries a bodyweight, it's already in the new
            # unit (set above) — only convert the previously stored value.
            if "bodyweight" not in data and user.bodyweight is not None:
                user.bodyweight = convert_weight_value(user.bodyweight, new_unit)
        user.weight_unit = new_unit
    if "distance_unit" in data:
        user.distance_unit = data["distance_unit"]
    if "gender" in data:
        user.gender = data["gender"] if data["gender"] in ('male', 'female') else None
    if "birth_date" in data:
        user.birth_date = data["birth_date"]  # marshmallow already parses to date object

    db.session.commit()
    return jsonify(user.to_dict()), 200

@user_bp.post('/api/me/avatar')
@jwt_required()
def upload_avatar():
    user_id = get_jwt_identity()
    user = User.query.filter_by(id=user_id).first()
    if not user:
        return jsonify({'message': 'User not found'}), 404

    if 'avatar' not in request.files:
        return jsonify({'message': 'No file provided'}), 400
    file = request.files['avatar']
    if file.filename == '':
        return jsonify({'message': 'No file selected'}), 400
    if not _allowed(file.filename):
        return jsonify({'message': 'File type not allowed. Use jpg, png, or webp.'}), 400

    file.seek(0, 2)
    size = file.tell()
    file.seek(0)
    if size > MAX_AVATAR_BYTES:
        return jsonify({'message': 'File too large (max 5 MB)'}), 400

    avatars_dir = os.path.join(current_app.static_folder, 'avatars')
    os.makedirs(avatars_dir, exist_ok=True)

    ext = secure_filename(file.filename).rsplit('.', 1)[1].lower()
    # /static is public, so `{id}.{ext}` let anyone walk every user's photo by
    # counting. The random part makes the URL unguessable; the id prefix is
    # only there so _remove_user_avatars can find this user's own files.
    filename = f'{user_id}_{secrets.token_urlsafe(16)}.{ext}'

    _remove_user_avatars(avatars_dir, user_id)
    file.save(os.path.join(avatars_dir, filename))

    relative_path = f'/static/avatars/{filename}'
    user.profile_pic_url = relative_path
    db.session.commit()

    avatar_url = f'{request.host_url.rstrip("/")}{relative_path}'
    return jsonify({'avatar_url': avatar_url}), 200


@user_bp.post('/api/me/device-token')
@jwt_required()
@validate_body(_device_token_schema)
def register_device_token():
    user_id = get_jwt_identity()
    data = g.validated
    token = data['token']
    platform = data['platform']
    # A token is one phone. If another account still holds it (its logout
    # couldn't deregister, e.g. offline), that account's pushes would land here.
    DeviceToken.query.filter(
        DeviceToken.token == token, DeviceToken.user_id != int(user_id)
    ).delete(synchronize_session=False)
    existing = DeviceToken.query.filter_by(user_id=user_id).first()
    if existing:
        existing.token = token
        existing.platform = platform
        existing.updated_at = datetime.now()
    else:
        db.session.add(DeviceToken(user_id=user_id, token=token, platform=platform))
    db.session.commit()
    return jsonify({'message': 'ok'}), 200


@user_bp.delete('/api/me/device-token')
@jwt_required()
def deregister_device_token():
    user_id = get_jwt_identity()
    DeviceToken.query.filter_by(user_id=user_id).delete()
    db.session.commit()
    return jsonify({'message': 'ok'}), 200


@user_bp.get('/api/me/coach-profile')
@jwt_required()
def get_coach_profile():
    """profile is null until the app has uploaded one: the app then keeps
    whatever it holds on the device."""
    profile = CoachProfile.query.filter_by(user_id=int(get_jwt_identity())).first()
    return jsonify({'message': 'ok', 'profile': profile.to_dict() if profile else None}), 200


@user_bp.put('/api/me/coach-profile')
@jwt_required()
@limiter.limit('60 per hour', key_func=lambda: f"coach_profile:{get_jwt_identity()}")
@validate_body(_coach_profile_schema)
def put_coach_profile():
    """Replaces the whole profile: the app always sends every field."""
    user_id = int(get_jwt_identity())
    profile = CoachProfile.query.filter_by(user_id=user_id).first()
    if profile is None:
        profile = CoachProfile(user_id=user_id)
        db.session.add(profile)
    for key, value in g.validated.items():
        setattr(profile, key, value)
    db.session.commit()
    return jsonify({'message': 'ok', 'profile': profile.to_dict()}), 200


@user_bp.get('/api/me/export')
@jwt_required()
@limiter.limit('10 per hour', key_func=lambda: f"me_export:{get_jwt_identity()}")
def export_all_data():
    """Everything stored about the user, for the GDPR right of access.

    The workouts CSV covers lifting only; this is the complete copy. Keep it in
    step with _delete_all_user_data: a table that gets deleted with the account
    is one the user can ask to see. Device push tokens are left out, since
    they identify the phone to Apple rather than describe the user.
    """
    user_id = int(get_jwt_identity())
    user = db.session.get(User, user_id)
    if not user:
        return jsonify({'message': 'User not found'}), 404

    def rows(model, order_by):
        return model.query.filter_by(user_id=user_id).order_by(order_by).all()

    workouts = (
        Workout.query.filter_by(user_id=user_id)
        .options(selectinload(Workout.exercises).selectinload(Exercise.sets))
        .order_by(Workout.date.asc())
        .all()
    )
    data = {
        'exported_at': datetime.now().isoformat(),
        'profile': user.to_dict(),
        'workouts': [w.to_dict(include_exercises=True) for w in workouts],
        'workout_templates': [t.to_dict(include_exercises=True) for t in rows(WorkoutTemplate, WorkoutTemplate.id)],
        'routines': [r.to_dict(include_days=True) for r in rows(Routine, Routine.id)],
        'custom_exercises': [
            {'id': e.id, 'name': e.name, 'equipment': e.equipment, 'exercise_type': e.exercise_type}
            for e in rows(ExerciseTemplate, ExerciseTemplate.id)
        ],
        'bodyweight_logs': [b.to_dict() for b in rows(BodyweightLog, BodyweightLog.date)],
        'body_measurements': [m.to_dict() for m in rows(BodyMeasurement, BodyMeasurement.date)],
        'progress_photos': [p.to_dict() for p in rows(ProgressPhoto, ProgressPhoto.date)],
        'personal_records': [p.to_dict() for p in rows(PersonalRecord, PersonalRecord.id)],
        'pr_history': [e.to_dict() for e in rows(PREvent, PREvent.id)],
        'score_history': [s.to_dict() for s in rows(StrengthScoreSnapshot, StrengthScoreSnapshot.id)],
        'coach_profile': next((p.to_dict() for p in rows(CoachProfile, CoachProfile.id)), None),
        'insights': [
            {**i.to_dict(), 'target': i.target, 'outcome': i.outcome,
             'created_at': i.created_at.isoformat() if i.created_at else None}
            for i in rows(Insight, Insight.id)
        ],
        'insight_feedback': [
            {'insight_type': f.insight_type, 'title': f.title, 'body': f.body,
             'helpful': f.helpful, 'reason': f.reason,
             'created_at': f.created_at.isoformat() if f.created_at else None}
            for f in rows(InsightFeedback, InsightFeedback.id)
        ],
    }
    response = jsonify(data)
    response.headers['Content-Disposition'] = 'attachment; filename="arete_data.json"'
    return response


def _delete_all_user_data(user_id: int) -> None:
    """Delete every row owned by the user in FK-safe order.

    workouts.user_id / workout_templates.user_id / routines.user_id have no
    DB-level delete cascade, so deleting the user row directly raises an
    IntegrityError for any user with data.
    """
    # Rows that only reference the user
    # PREvent also cascades from workouts in Postgres, but deleting it here
    # doesn't rely on DB-level cascades (SQLite, which tests use, skips them).
    for model in (PersonalRecord, PREvent, StrengthScoreSnapshot, DeviceToken,
                  BodyweightLog, BodyMeasurement, ProgressPhoto, InsightFeedback, Insight,
                  CoachProfile, UserAchievement, ProfilePRPin):
        model.query.filter_by(user_id=user_id).delete(synchronize_session=False)

    # Sets → Exercises → Workouts
    exercise_ids = (
        db.session.query(Exercise.id)
        .join(Workout, Exercise.workout_id == Workout.id)
        .filter(Workout.user_id == user_id)
        .scalar_subquery()
    )
    Set.query.filter(Set.exercise_id.in_(exercise_ids)).delete(synchronize_session=False)
    workout_ids = db.session.query(Workout.id).filter_by(user_id=user_id).scalar_subquery()
    Exercise.query.filter(Exercise.workout_id.in_(workout_ids)).delete(synchronize_session=False)
    Workout.query.filter_by(user_id=user_id).delete(synchronize_session=False)

    # RoutineDays → Routines (clear the user's active_routine pointer first)
    User.query.filter_by(id=user_id).update({'active_routine_id': None}, synchronize_session=False)
    routine_ids = db.session.query(Routine.id).filter_by(user_id=user_id).scalar_subquery()
    RoutineDay.query.filter(RoutineDay.routine_id.in_(routine_ids)).delete(synchronize_session=False)
    Routine.query.filter_by(user_id=user_id).delete(synchronize_session=False)

    # Template join rows → WorkoutTemplates (routine days referencing them are gone)
    template_ids = db.session.query(WorkoutTemplate.id).filter_by(user_id=user_id).scalar_subquery()
    WorkoutTemplateExercise.query.filter(
        WorkoutTemplateExercise.workout_template_id.in_(template_ids)
    ).delete(synchronize_session=False)
    WorkoutTemplate.query.filter_by(user_id=user_id).delete(synchronize_session=False)

    # Custom exercise templates (only the owner can reference them, and those
    # references — exercises, template joins, PRs — were deleted above)
    custom_template_ids = db.session.query(ExerciseTemplate.id).filter_by(user_id=user_id).scalar_subquery()
    ExerciseMuscleMapping.query.filter(
        ExerciseMuscleMapping.exercise_template_id.in_(custom_template_ids)
    ).delete(synchronize_session=False)
    ExerciseTemplate.query.filter_by(user_id=user_id).delete(synchronize_session=False)

    User.query.filter_by(id=user_id).delete(synchronize_session=False)


@user_bp.delete('/api/me')
@jwt_required()
def delete_account():
    user_id = int(get_jwt_identity())
    user = db.session.get(User, user_id)
    if not user:
        return jsonify({'message': 'User not found'}), 404

    # Read before the rows go: the image files are publicly served from
    # /static and would outlive the account otherwise.
    photo_filenames = [
        os.path.basename(p.photo_url.split('/static/progress_photos/')[-1])
        for p in ProgressPhoto.query.filter_by(user_id=user_id).all()
    ]

    try:
        _delete_all_user_data(user_id)
        db.session.commit()
    except Exception:
        db.session.rollback()
        current_app.logger.exception('Account deletion failed for user %s', user_id)
        return jsonify({'message': 'Internal server error'}), 500

    _remove_user_avatars(os.path.join(current_app.static_folder, 'avatars'), user_id)

    photos_dir = os.path.join(current_app.static_folder, 'progress_photos')
    for filename in photo_filenames:
        path = os.path.join(photos_dir, filename)
        if filename and os.path.exists(path):
            os.remove(path)

    return jsonify({'message': 'Account deleted'}), 200

