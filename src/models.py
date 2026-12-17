from flask_sqlalchemy import SQLAlchemy
from datetime import datetime

db = SQLAlchemy()

class User(db.Model):
    __tablename__ = "user"
    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(250), unique=True, nullable=False)
    username = db.Column(db.String(250), unique=True, nullable=False)
    password = db.Column(db.String(250), nullable=False)
    name = db.Column(db.String(100))
    bio = db.Column(db.Text)
    profile_pic_url = db.Column(db.Text)
    bodyweight = db.Column(db.Float, nullable=True)
    height = db.Column(db.Float, nullable=True)
    weight_unit = db.Column(db.String(3), default='lbs', nullable=True)
    # 'mi' | 'km', chosen on the phone (Settings, onboarding) and sent here so
    # the server's distance badges use the same ladder. NULL until the app reports it.
    distance_unit = db.Column(db.String(2), nullable=True)
    active_routine_id = db.Column(db.Integer, db.ForeignKey('routines.id', ondelete='SET NULL'), nullable=True)
    reset_otp_hash     = db.Column(db.String(64), nullable=True)
    reset_otp_expiry   = db.Column(db.DateTime,   nullable=True)
    reset_otp_attempts = db.Column(db.Integer,    default=0, nullable=False, server_default='0')
    is_social_only     = db.Column(db.Boolean,    default=False, nullable=False)
    # Stamped into every JWT as the `tv` claim and compared on each request;
    # bumping it revokes every token issued before, which is the only way a
    # password change can lock out someone holding a stolen 30-day refresh token.
    token_version      = db.Column(db.Integer,    default=0, nullable=False, server_default='0')
    # Signup never proves the address is theirs; an Apple/Google sign-in or a
    # completed password reset does. Social login links by email, so an
    # unproven password account for someone else's address must not survive
    # that address's real owner signing in (see social_auth).
    email_verified     = db.Column(db.Boolean,    default=False, nullable=False, server_default=db.false())
    # Set by the RevenueCat webhook and POST /api/premium/sync, never by the app
    # itself. Only read when PREMIUM_ENFORCED is on (see utils/premium.py).
    is_premium         = db.Column(db.Boolean,    default=False, nullable=False, server_default=db.false())
    # Set once a starter routine is saved, and never cleared: a free account's
    # one onboarding program must not come back by deleting the routine
    starter_granted    = db.Column(db.Boolean,    default=False, nullable=False, server_default=db.false())
    gender           = db.Column(db.String(10),  nullable=True)   # 'male' | 'female' | None
    birth_date        = db.Column(db.Date,          nullable=True)
    # True once the user picks Profile's displayed PRs, so choosing none is
    # told apart from never choosing (which shows defaults worked out from their PRs)
    pr_pins_saved     = db.Column(db.Boolean,    default=False, nullable=False, server_default=db.false())
    # Set once the user picks their pinned badges, even none: until then the
    # profile shows their three finest
    badge_pins_saved  = db.Column(db.Boolean,    default=False, nullable=False, server_default=db.false())
    workouts = db.relationship('Workout', backref='user', lazy=True)

    def to_dict(self):
        return {
            'id': self.id,
            'username': self.username,
            'email': self.email,
            'name': self.name,
            'bio': self.bio,
            'profile_pic_url': self.profile_pic_url,
            'bodyweight': self.bodyweight,
            'height': self.height,
            'weight_unit': self.weight_unit or 'lbs',
            'distance_unit': self.distance_unit,
            'active_routine_id': self.active_routine_id,
            'gender': self.gender,
            'birth_date': self.birth_date.isoformat() if self.birth_date else None,
            # No password to change yet: the app offers "set a password" instead
            'is_social_only': bool(self.is_social_only),
        }


class Workout(db.Model):
    __tablename__ = "workouts"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    date = db.Column(db.DateTime, default=datetime.now)
    name = db.Column(db.String(250))
    notes = db.Column(db.Text)
    duration = db.Column(db.Integer)
    volume = db.Column(db.Float)  # always stored in lbs; convert on display
    # Beats per minute, read back from Apple Health / Health Connect after the
    # workout is saved. NULL when the user has no wearable or health sync is
    # off -- never defaulted to 0, since 0 bpm would read as a real measurement.
    avg_heart_rate = db.Column(db.Integer)
    max_heart_rate = db.Column(db.Integer)
    # The app's own id for a workout, sent with every save. A save that timed out
    # may still have landed, and the offline queue then sends it again: the same
    # client_id returns the workout already saved instead of a second copy.
    # NULL for workouts from builds before it; NULLs never collide.
    client_id = db.Column(db.String(64), nullable=True)
    # The hour (0-23, the phone's local time) the workout started, sent with a
    # new save for the Eos badge. Workout.date is the server's clock or a bare
    # date, so it can't tell. NULL for edits, past-dated logs and older builds.
    local_start_hour = db.Column(db.Integer, nullable=True)
    # Ordered so the app gets exercises as logged: an edit's reorder lives only
    # in `order`, and a superset's members must come out next to each other
    exercises = db.relationship('Exercise', backref='workouts', cascade="all, delete-orphan", lazy=True,
                                order_by=lambda: (Exercise.order, Exercise.id))

    __table_args__ = (
        db.Index('ix_workouts_user_date', 'user_id', 'date'),
        db.UniqueConstraint('user_id', 'client_id', name='uq_workouts_user_client_id'),
    )

    def to_dict(self, include_exercises=False):
        # Cardio only when every exercise is: a lifting session with a treadmill
        # warm-up is still a strength workout (and opens WorkoutDetails, not
        # CardioDetails). Matches the type WorkoutLog syncs to Apple Health.
        is_cardio = bool(self.exercises) and all(
            (e.exercise_type or 'strength').lower() == 'cardio' for e in self.exercises
        )
        data = {
            "id": self.id,
            "user_id": self.user_id,
            "name": self.name,
            "date": self.date.isoformat() if self.date else None,
            "notes": self.notes,
            "duration": self.duration,
            "volume": self.volume,
            "workout_type": "cardio" if is_cardio else "strength",
            "avg_heart_rate": self.avg_heart_rate,
            "max_heart_rate": self.max_heart_rate,
        }
        if is_cardio and self.exercises:
            # Totals across every bout of every cardio exercise: intervals, or a
            # run then a walk, are several sets, and reading only the first set
            # showed a fraction of the session. Distances add up in the first
            # bout's unit, so a km bout and a mi bout aren't summed raw.
            bouts = [s for e in self.exercises if (e.exercise_type or '').lower() == 'cardio' for s in e.sets]
            unit = next((s.distance_unit for s in bouts if s.distance and s.distance_unit), None) or 'km'
            to_unit = {('km', 'mi'): 1 / 1.609344, ('mi', 'km'): 1.609344}
            minutes = sum(float(s.cardio_duration) for s in bouts if s.cardio_duration)
            distance = sum(
                float(s.distance) * to_unit.get((s.distance_unit or 'km', unit), 1.0)
                for s in bouts if s.distance
            )
            data['cardio_duration'] = minutes or None
            data['distance'] = round(distance, 3) if distance else None
            data['distance_unit'] = unit
        if include_exercises:
            data["exercises"] = [ex.to_dict(include_sets=True) for ex in self.exercises]
        return data

    def calculate_volume(self, weight_unit: str = 'lbs', bodyweight: float = None) -> float:
        """Sum reps × effective-weight across all strength sets. Always stored
        in lbs. Pass the user's weight_unit so kg entries are normalised
        before storing. `bodyweight` is the user's bodyweight AT THE TIME of
        this workout (already in weight_unit's unit) -- used only to fill in
        the true load for Bodyweight/Weighted equipment sets. Pass None
        (e.g. user never logged a bodyweight) to leave those sets' stored
        weight as-is."""
        from utils.volume import compute_effective_weight  # deferred: utils/volume.py imports from models

        kg_to_lbs = 2.20462
        total = 0.0
        for ex in self.exercises:
            if (ex.exercise_type or 'strength').lower() == 'cardio':
                continue
            equipment = None
            load_factor = None
            if ex.exercise_template_id:
                tmpl = db.session.get(ExerciseTemplate, ex.exercise_template_id)
                if tmpl:
                    equipment = tmpl.equipment
                    load_factor = tmpl.bodyweight_load_factor
            for s in ex.sets:
                if (s.set_type or 'N') == 'W':
                    continue
                w = compute_effective_weight(s.weight, equipment, bodyweight, load_factor)
                if weight_unit == 'kg':
                    w *= kg_to_lbs
                total += (s.reps or 0) * w
        self.volume = total
        return total

class Exercise(db.Model):
    __tablename__ = "exercises"
    id = db.Column(db.Integer, primary_key=True)
    workout_id = db.Column(db.Integer, db.ForeignKey('workouts.id'), nullable=False, index=True)
    name = db.Column(db.String(250), nullable=False)
    exercise_template_id = db.Column(db.Integer, db.ForeignKey('exerciseTemplates.id', ondelete='SET NULL'), nullable=True, index=True)
    order = db.Column(db.Integer, nullable=True)
    exercise_type = db.Column(db.String(10), nullable=False, server_default='strength')
    route_polyline = db.Column(db.Text, nullable=True)
    notes = db.Column(db.Text, nullable=True)
    # A GPS route split where the recording had a gap (a pause, a resume after
    # the app was killed, a stretch with no fixes): a list of encoded polylines,
    # so nothing draws a straight line across ground nobody recorded.
    # route_polyline keeps the whole joined line for app builds from before this.
    route_segments = db.Column(db.JSON, nullable=True)
    # A GPS run's second half faster than its first (the Kairos badge). Worked
    # out on the phone from per-point timing, which the polyline doesn't keep,
    # so it's stored: the achievements replay rebuilds badges from history.
    negative_split = db.Column(db.Boolean, nullable=True)
    # Exercises in a workout sharing this key are a superset; rules in utils/supersets.py
    superset_group = db.Column(db.Integer, nullable=True)
    sets = db.relationship('Set', backref='exercises', cascade="all, delete-orphan", lazy=True, order_by='Set.order')
    best_efforts = db.relationship('CardioBestEffort', backref='exercise', cascade="all, delete-orphan", lazy=True)

    def to_dict(self, include_sets=False):
        tmpl = db.session.get(ExerciseTemplate, self.exercise_template_id) if self.exercise_template_id else None
        data = {
            "id": self.id,
            "workout_id": self.workout_id,
            "name": self.name,
            "exercise_template_id": self.exercise_template_id,
            "order": self.order,
            "exercise_type": (self.exercise_type or 'strength').lower(),
            "route_polyline": self.route_polyline,
            "notes": self.notes,
            "superset_group": self.superset_group,
            "equipment": tmpl.equipment if tmpl else None,
            "muscle_group": tmpl.muscle_group if tmpl else None,
            "primary_muscles": tmpl.primary_muscles if tmpl else [],
            "image_url": tmpl.image_url if tmpl else None,
            "bodyweight_load_factor": tmpl.bodyweight_load_factor if tmpl else None,
        }
        if include_sets:
            data["sets"] = [s.to_dict() for s in self.sets]
        if self.best_efforts:
            data["best_efforts"] = [b.to_dict() for b in self.best_efforts]
        data["route_segments"] = self.route_segments
        return data

# ── WorkoutTemplate ─────────────────────────────────────────
# A single-day workout plan with a list of exercises.
# Used as the building block for multi-day Routines.

class WorkoutTemplate(db.Model):
    __tablename__ = "workout_templates"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False, index=True)
    name = db.Column(db.String(250), nullable=False)
    programming_json = db.Column(db.Text, nullable=True)
    # Made by onboarding's generated routine: free accounts' template cap skips it
    starter = db.Column(db.Boolean, nullable=False, default=False, server_default=db.false())

    exercises = db.relationship(
        "ExerciseTemplate",
        secondary="workout_template_exercises",
        back_populates="workout_templates",
    )

    def to_dict(self, include_exercises=False):
        data = {"id": self.id, "user_id": self.user_id, "name": self.name, "programming_json": self.programming_json, "starter": self.starter}
        if include_exercises:
            ordered = (
                db.session.query(ExerciseTemplate, WorkoutTemplateExercise.superset_group)
                .join(WorkoutTemplateExercise, WorkoutTemplateExercise.exercise_template_id == ExerciseTemplate.id)
                .filter(WorkoutTemplateExercise.workout_template_id == self.id)
                .order_by(WorkoutTemplateExercise.order, WorkoutTemplateExercise.id)
                .all()
            )
            data["exercises"] = [
                {
                    "id": e.id,
                    "name": e.name,
                    "muscle_group": e.muscle_group,
                    "primary_muscles": e.primary_muscles,
                    "equipment": e.equipment,
                    "exercise_type": e.exercise_type,
                    "image_url": e.image_url,
                    "bodyweight_load_factor": e.bodyweight_load_factor,
                    "superset_group": group,
                }
                for e, group in ordered
            ]
        return data


class WorkoutTemplateExercise(db.Model):
    __tablename__ = "workout_template_exercises"
    id = db.Column(db.Integer, primary_key=True)
    workout_template_id = db.Column(db.Integer, db.ForeignKey("workout_templates.id"), nullable=False, index=True)
    exercise_template_id = db.Column(db.Integer, db.ForeignKey("exerciseTemplates.id"), nullable=False)
    order = db.Column(db.Integer)
    # Same rules as Exercise.superset_group (utils/supersets.py)
    superset_group = db.Column(db.Integer, nullable=True)


# ── Routine ─────────────────────────────────────────────────────────────────
# A multi-day workout plan (e.g. PPL, 5-day split).
# Each day references a WorkoutTemplate via RoutineDay.

class Routine(db.Model):
    __tablename__ = "routines"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False, index=True)
    name = db.Column(db.String(250), nullable=False)
    description = db.Column(db.Text, nullable=True)
    # Made by onboarding: free accounts' routine cap skips it
    starter = db.Column(db.Boolean, nullable=False, default=False, server_default=db.false())
    days = db.relationship(
        "RoutineDay",
        backref="routine",
        cascade="all, delete-orphan",
        order_by="RoutineDay.day_order",
    )

    def to_dict(self, include_days=False):
        data = {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "day_count": len(self.days),
            "starter": self.starter,
        }
        if include_days:
            data["days"] = [d.to_dict() for d in self.days]
        return data

# Day in a Routine, which references a WorkoutTemplate. The day_order field determines the sequence of days in the routine.
class RoutineDay(db.Model):
    __tablename__ = "routine_days"
    id = db.Column(db.Integer, primary_key=True)
    routine_id = db.Column(db.Integer, db.ForeignKey("routines.id"), nullable=False, index=True)
    workout_template_id = db.Column(db.Integer, db.ForeignKey("workout_templates.id"), nullable=False)
    day_order = db.Column(db.Integer, nullable=False)
    label = db.Column(db.String(100), nullable=True)
    workout_template = db.relationship("WorkoutTemplate")

    def to_dict(self):
        return {
            "id": self.id,
            "day_order": self.day_order,
            "label": self.label,
            "workout_template": self.workout_template.to_dict(include_exercises=True),
        }

# ── ExerciseTemplate ─────────────────────────────────────────
# A master list of exercises with metadata (muscle group, equipment, etc).
class ExerciseTemplate(db.Model):
    __tablename__ = "exerciseTemplates"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(250), nullable=False)
    equipment = db.Column(db.String(100), nullable=True)
    image_url = db.Column(db.Text, nullable=True)
    exercise_type = db.Column(db.String(10), nullable=False, server_default='strength')
    standards_key = db.Column(db.String(100), nullable=True, index=True)
    description = db.Column(db.Text, nullable=True)
    # Fraction of bodyweight this movement shifts, for Bodyweight/Weighted
    # volume math (push-up ~0.6, sit-up ~0.35, pull-up ~1.0). NULL -> 1.0.
    bodyweight_load_factor = db.Column(db.Float, nullable=True)
    # NULL = global library exercise visible to all users
    # Set = custom exercise created by that user, only visible to them
    user_id = db.Column(db.Integer, db.ForeignKey('user.id', ondelete='CASCADE'), nullable=True, index=True)
    # ExerciseDB id the image came from, set when the admin picks one. NULL for
    # images added before this existed or pasted by URL.
    image_source_id = db.Column(db.String(16), nullable=True)

    __table_args__ = (
        db.UniqueConstraint('name', 'equipment', 'user_id', name='uq_exercise_name_equipment_user'),
    )

    # selectin: muscle_group/primary_muscles are read in loops over exercises
    # (cards, details, PRs, templates); lazy loading cost a query per template.
    muscle_mappings = db.relationship(
        'ExerciseMuscleMapping',
        cascade='all, delete-orphan',
        lazy='selectin',
    )

    workout_templates = db.relationship(
        "WorkoutTemplate",
        secondary="workout_template_exercises",
        back_populates="exercises",
    )

    @property
    def muscle_group(self) -> str:
        """Assembles the comma-separated muscle string from the join table: primary first."""
        primaries = [m.muscle_group for m in self.muscle_mappings if m.is_primary]
        secondaries = [m.muscle_group for m in self.muscle_mappings if not m.is_primary]
        return ', '.join(primaries + secondaries)

    @property
    def primary_muscles(self) -> list[str]:
        """The muscle_group entries that are primary movers. The string alone can't say where they end."""
        return [m.muscle_group for m in self.muscle_mappings if m.is_primary]


# ── ExerciseMuscleMapping ─────────────────────────────────────
# Join table: one row per (exercise, muscle). is_primary=True marks the main mover.
class ExerciseMuscleMapping(db.Model):
    __tablename__ = "exercise_muscle_mappings"
    id = db.Column(db.Integer, primary_key=True)
    exercise_template_id = db.Column(
        db.Integer,
        db.ForeignKey('exerciseTemplates.id', ondelete='CASCADE'),
        nullable=False,
        index=True,
    )
    muscle_group = db.Column(db.String(50), nullable=False)
    is_primary = db.Column(db.Boolean, nullable=False, default=True)

    __table_args__ = (
        db.UniqueConstraint('exercise_template_id', 'muscle_group', name='uq_exercise_muscle'),
    )

# ── Set ─────────────────────────────────────────────────────────────────
# A single set of an exercise, with reps and weight. Linked to Exercise via exercise_id.
class Set(db.Model):
    __tablename__ = "sets"
    id = db.Column(db.Integer, primary_key=True)
    exercise_id = db.Column(db.Integer, db.ForeignKey('exercises.id'), nullable=False, index=True)
    reps = db.Column(db.Integer, nullable=True)
    weight = db.Column(db.Float, nullable=True)
    order = db.Column(db.Integer, nullable=True)
    set_type = db.Column(db.String(1), default='N', nullable=True)  # N=Normal W=Warmup D=Drop F=Failure
    cardio_duration = db.Column(db.Float, nullable=True)   # minutes
    distance = db.Column(db.Float, nullable=True)
    distance_unit = db.Column(db.String(5), nullable=True)  # 'km' or 'mi'
    intensity = db.Column(db.Float, nullable=True)          # pace or watts
    rpe = db.Column(db.Integer, nullable=True)               # 1-10 rating of perceived exertion
    elevation_gain = db.Column(db.Float, nullable=True)     # metres of ascent
    # km/h, the top speed a GPS activity reached. A unit-free number like
    # elevation: the app converts to mph for display
    max_speed = db.Column(db.Float, nullable=True)

    def to_dict(self):
        return {
            "id": self.id,
            "exercise_id": self.exercise_id,
            "reps": self.reps,
            "weight": self.weight,
            "order": self.order,
            "set_type": self.set_type or 'N',
            "cardio_duration": self.cardio_duration,
            "distance": self.distance,
            "distance_unit": self.distance_unit,
            "intensity": self.intensity,
            "rpe": self.rpe,
            "elevation_gain": self.elevation_gain,
            "max_speed": self.max_speed,
        }

# ── CardioBestEffort ────────────────────────────────────────────────────
# Segments pulled out of a GPS track at save time: the fastest window covering
# each distance milestone, and the furthest reached inside each duration
# milestone. Stored rather than recomputed because the encoded route_polyline
# keeps no per-point timing, and because _recompute_prs_for_templates rebuilds
# PRs from what is on the Exercise — an effort that lived only in the original
# request would be wiped the first time any workout for that exercise was
# edited. Exactly one of the two columns lands on a milestone value: the other
# is what was measured.
class CardioBestEffort(db.Model):
    __tablename__ = "cardio_best_efforts"
    id = db.Column(db.Integer, primary_key=True)
    exercise_id = db.Column(db.Integer, db.ForeignKey('exercises.id', ondelete='CASCADE'), nullable=False, index=True)
    milestone_type = db.Column(db.String(10), nullable=False)  # 'distance' | 'duration'
    distance_km = db.Column(db.Float, nullable=False)
    duration_min = db.Column(db.Float, nullable=False)

    def to_dict(self):
        return {
            "milestone_type": self.milestone_type,
            "distance_km": self.distance_km,
            "duration_min": self.duration_min,
        }

# ── DeviceToken ─────────────────────────────────────────────
class DeviceToken(db.Model):
    __tablename__ = "device_tokens"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id', ondelete='CASCADE'), nullable=False)
    token = db.Column(db.Text, nullable=False)
    platform = db.Column(db.String(10), nullable=False)  # 'ios' | 'android'
    updated_at = db.Column(db.DateTime, default=datetime.now, onupdate=datetime.now)
    # Throttle for the re-engagement cron — at most one nudge per 7 days
    last_reengagement_at = db.Column(db.DateTime, nullable=True)

    __table_args__ = (db.UniqueConstraint('user_id', name='uq_device_token_user'),)

    def to_dict(self):
        return {"id": self.id, "user_id": self.user_id, "platform": self.platform}


# ── BodyweightLog ─────────────────────────────────────────
# Logs of user's bodyweight over time, with timestamp. Linked to User via user_id.
class BodyweightLog(db.Model):
    __tablename__ = "bodyweight_logs"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id', ondelete='CASCADE'), nullable=False)
    weight = db.Column(db.Float, nullable=False)
    date = db.Column(db.DateTime, default=datetime.now, nullable=False)

    __table_args__ = (
        db.Index('ix_bodyweight_user_date', 'user_id', 'date'),
    )

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "weight": self.weight,
            "date": self.date.isoformat() if self.date else None,
        }

# ── BodyMeasurement ─────────────────────────────────────────
class BodyMeasurement(db.Model):
    __tablename__ = "body_measurements"
    id      = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id', ondelete='CASCADE'), nullable=False)
    date    = db.Column(db.DateTime, default=datetime.now, nullable=False)
    waist     = db.Column(db.Float, nullable=True)
    chest     = db.Column(db.Float, nullable=True)
    right_arm = db.Column(db.Float, nullable=True)
    left_arm  = db.Column(db.Float, nullable=True)
    right_leg = db.Column(db.Float, nullable=True)
    left_leg  = db.Column(db.Float, nullable=True)

    __table_args__ = (db.Index('ix_measurements_user_date', 'user_id', 'date'),)

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "date": self.date.isoformat() if self.date else None,
            "waist": self.waist,
            "chest": self.chest,
            "right_arm": self.right_arm,
            "left_arm": self.left_arm,
            "right_leg": self.right_leg,
            "left_leg": self.left_leg,
        }


# ── ProgressPhoto ─────────────────────────────────────────
class ProgressPhoto(db.Model):
    __tablename__ = "progress_photos"
    id        = db.Column(db.Integer, primary_key=True)
    user_id   = db.Column(db.Integer, db.ForeignKey('user.id', ondelete='CASCADE'), nullable=False)
    date      = db.Column(db.DateTime, default=datetime.now, nullable=False)
    photo_url = db.Column(db.Text, nullable=False)
    notes     = db.Column(db.String(250), nullable=True)

    __table_args__ = (db.Index('ix_progress_photos_user_date', 'user_id', 'date'),)

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "date": self.date.isoformat() if self.date else None,
            "photo_url": self.photo_url,
            "notes": self.notes,
        }


# ── PersonalRecord ─────────────────────────────────────────
# User's personal record for a specific exercise and PR type (max weight, estimated 1RM, max reps).
# Linked to User, ExerciseTemplate, and optionally the Set where the PR was achieved.
class PersonalRecord(db.Model):
    __tablename__ = "personal_records"
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id', ondelete='CASCADE'), nullable=False)
    exercise_template_id = db.Column(db.Integer, db.ForeignKey('exerciseTemplates.id', ondelete='CASCADE'), nullable=False)
    pr_type = db.Column(db.String(20), nullable=False)  # 'max_weight', 'estimated_1rm', 'max_reps'
    value = db.Column(db.Float, nullable=False)
    # For max_reps: the weight at which these reps were achieved.
    # For max_weight / estimated_1rm: -1.0 (sentinel, no weight context needed).
    weight_context = db.Column(db.Float, nullable=False, default=-1.0)
    achieved_at = db.Column(db.DateTime, nullable=False)
    set_id = db.Column(db.Integer, db.ForeignKey('sets.id', ondelete='SET NULL'), nullable=True, index=True)

    __table_args__ = (
        db.UniqueConstraint(
            'user_id', 'exercise_template_id', 'pr_type', 'weight_context',
            name='uq_pr_user_exercise_type_weight',
        ),
    )

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "exercise_template_id": self.exercise_template_id,
            "pr_type": self.pr_type,
            "value": self.value,
            "weight_context": None if self.weight_context < 0 else self.weight_context,
            "achieved_at": self.achieved_at.isoformat() if self.achieved_at else None,
            "set_id": self.set_id,
        }


# ── PREvent ───────────────────────────────────────────────────
# Append-only PR history. PersonalRecord rows are upserted in place, so this
# table is the only record of beaten PRs. One row per PR moment; previous_value
# is the beaten value (null on a first-ever PR).
class PREvent(db.Model):
    __tablename__ = 'pr_events'
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id', ondelete='CASCADE'), nullable=False)
    exercise_template_id = db.Column(db.Integer, db.ForeignKey('exerciseTemplates.id', ondelete='CASCADE'), nullable=False)
    workout_id = db.Column(db.Integer, db.ForeignKey('workouts.id', ondelete='CASCADE'), nullable=False, index=True)
    pr_type = db.Column(db.String(20), nullable=False)
    value = db.Column(db.Float, nullable=False)
    weight_context = db.Column(db.Float, nullable=False, default=-1.0)
    previous_value = db.Column(db.Float, nullable=True)
    achieved_at = db.Column(db.DateTime, nullable=False)

    __table_args__ = (
        db.Index('ix_pr_events_user_achieved', 'user_id', 'achieved_at'),
        db.Index('ix_pr_events_user_template', 'user_id', 'exercise_template_id'),
    )

    def improved_by(self):
        """Sign-normalized improvement (positive = better). best_time PRs improve downward."""
        if self.previous_value is None:
            return None
        delta = self.value - self.previous_value
        return -delta if self.pr_type == 'best_time' else delta

    def to_dict(self):
        return {
            'id': self.id,
            'exercise_template_id': self.exercise_template_id,
            'workout_id': self.workout_id,
            'pr_type': self.pr_type,
            'value': self.value,
            'weight_context': None if self.weight_context < 0 else self.weight_context,
            'previous_value': self.previous_value,
            'improved_by': self.improved_by(),
            'achieved_at': self.achieved_at.isoformat() if self.achieved_at else None,
        }


# ── ProfilePRPin ──────────────────────────────────────────────
# A PR the user chose to show on Profile's Personal Records card, up to three,
# kept on the server so the choice survives a reinstall or a new phone. Points
# at a PR by exercise, type and context rather than personal_records.id, since
# editing a workout rebuilds those rows.
class ProfilePRPin(db.Model):
    __tablename__ = 'profile_pr_pins'
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id', ondelete='CASCADE'), nullable=False, index=True)
    position = db.Column(db.Integer, nullable=False)
    exercise_template_id = db.Column(db.Integer, db.ForeignKey('exerciseTemplates.id', ondelete='CASCADE'), nullable=False)
    pr_type = db.Column(db.String(20), nullable=False)
    # As on personal_records: -1.0 for none, a weight for max_reps, a km or
    # minute milestone for cardio
    weight_context = db.Column(db.Float, nullable=False, default=-1.0)

    def to_dict(self):
        return {
            'exercise_template_id': self.exercise_template_id,
            'pr_type': self.pr_type,
            'weight_context': None if self.weight_context < 0 else self.weight_context,
        }


# ── UserAchievement ───────────────────────────────────────────
# One row per badge earned, kept for good: editing or deleting a workout never
# takes one back, so only account deletion removes a row. The key names a rung
# (`volume_6`), never a value, so a kg/lbs switch has nothing to convert and
# can't award the other unit's matching rung again. Catalogue: utils/achievements.py
class UserAchievement(db.Model):
    __tablename__ = 'user_achievements'
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id', ondelete='CASCADE'), nullable=False, index=True)
    key = db.Column(db.String(48), nullable=False)
    earned_at = db.Column(db.DateTime, nullable=False)
    workout_id = db.Column(db.Integer, db.ForeignKey('workouts.id', ondelete='SET NULL'), nullable=True, index=True)
    seen = db.Column(db.Boolean, nullable=False, default=False, server_default=db.false())
    # 0-2: where the badge sits on the profile's pinned row. NULL when unpinned
    pin_position = db.Column(db.Integer, nullable=True)

    __table_args__ = (
        db.UniqueConstraint('user_id', 'key', name='uq_user_achievements_user_key'),
    )


# ── StrengthScoreSnapshot ─────────────────────────────────────
# Records the user's overall strength percentile score once per day.
class StrengthScoreSnapshot(db.Model):
    __tablename__ = 'strength_score_snapshots'
    id         = db.Column(db.Integer, primary_key=True)
    user_id    = db.Column(db.Integer, db.ForeignKey('user.id', ondelete='CASCADE'), nullable=False, index=True)
    score      = db.Column(db.Float, nullable=False)   # overall percentile 0–100
    # 'strength' | 'endurance': both ladders share this table, so every read
    # filters by type or one chart shows the other's points.
    score_type = db.Column(db.String(16), nullable=False, server_default='strength')
    created_at = db.Column(db.DateTime, default=datetime.now)

    def to_dict(self):
        return {
            'id': self.id,
            'score': self.score,
            'score_type': self.score_type,
            'created_at': self.created_at.isoformat() if self.created_at else None,
        }


# ── CoachProfile ──────────────────────────────────────────────
# What the user told the Coach about themselves. The app keeps its own copy in
# AsyncStorage and uploads it; this one survives a reinstall and is what the
# AI routes read when a request doesn't carry the fields.
class CoachProfile(db.Model):
    __tablename__ = 'coach_profiles'
    id                 = db.Column(db.Integer, primary_key=True)
    user_id            = db.Column(db.Integer, db.ForeignKey('user.id', ondelete='CASCADE'), nullable=False, unique=True)
    goal               = db.Column(db.String(100), nullable=False)
    experience         = db.Column(db.String(100), nullable=False)
    equipment          = db.Column(db.String(100), nullable=False)
    days_per_week      = db.Column(db.Integer, nullable=False)
    session_length_min = db.Column(db.Integer, nullable=False)
    # Option keys ('knees', 'lower_back'); an empty list is "no injuries"
    avoid              = db.Column(db.JSON, nullable=False, default=list)
    notes              = db.Column(db.String(1000), nullable=False, default='')
    updated_at         = db.Column(db.DateTime, default=datetime.now, onupdate=datetime.now)

    def to_dict(self):
        return {
            'goal': self.goal,
            'experience': self.experience,
            'equipment': self.equipment,
            'days_per_week': self.days_per_week,
            'session_length_min': self.session_length_min,
            'avoid': list(self.avoid or []),
            'notes': self.notes or '',
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
        }


# ── Insight ───────────────────────────────────────────────────
# One Coach insight as the user was shown it. A refresh writes one batch
# (rows sharing batch_id), so the Coach can be told what it said before and
# votes can point at a row instead of matching on text.
class Insight(db.Model):
    __tablename__ = 'insights'
    id           = db.Column(db.Integer, primary_key=True)
    user_id      = db.Column(db.Integer, db.ForeignKey('user.id', ondelete='CASCADE'), nullable=False, index=True)
    batch_id     = db.Column(db.String(32), nullable=False, index=True)
    position     = db.Column(db.Integer, nullable=False)
    insight_type = db.Column(db.String(32), nullable=True)
    title        = db.Column(db.String(200), nullable=False)
    body         = db.Column(db.String(1000), nullable=False)
    priority     = db.Column(db.String(16), nullable=True)
    evidence     = db.Column(db.JSON, nullable=True)
    # For a follow_up: the earlier insight whose suggestion it checks
    follows_id   = db.Column(db.Integer, db.ForeignKey('insights.id', ondelete='SET NULL'), nullable=True)
    # A measurable ask: {metric, subject, from, to} with from measured by the
    # server when the insight was written. A top_weight target also carries the
    # unit it was set in and is converted when checked, so it never needs
    # _convert_stored_weights.
    target       = db.Column(db.JSON, nullable=True)
    # 'met' | 'partial' | 'not_met' | 'no_data', from the latest check against
    # the data; what the Coach's record of this user's follow-through is built from
    outcome      = db.Column(db.String(16), nullable=True)
    checked_at   = db.Column(db.DateTime, nullable=True)
    created_at   = db.Column(db.DateTime, default=datetime.now, nullable=False)

    def to_dict(self):
        return {
            'id': self.id,
            'type': self.insight_type,
            'title': self.title,
            'body': self.body,
            'priority': self.priority,
            'evidence': self.evidence,
        }


# ── InsightFeedback ───────────────────────────────────────────
# A user's helpful / not helpful vote on one Coach insight. The vote keeps the
# insight's own text as well as its id: votes cast before insights were stored
# have no id, and the next insights prompt and the admin pages quote the text.
class InsightFeedback(db.Model):
    __tablename__ = 'insight_feedback'
    id           = db.Column(db.Integer, primary_key=True)
    user_id      = db.Column(db.Integer, db.ForeignKey('user.id', ondelete='CASCADE'), nullable=False, index=True)
    # NULL for votes from before insights were stored, or from a build that sends only the text
    insight_id   = db.Column(db.Integer, db.ForeignKey('insights.id', ondelete='SET NULL',
                                                       name='fk_insight_feedback_insight_id'),
                             nullable=True, index=True)
    insight_type = db.Column(db.String(32), nullable=True)
    title        = db.Column(db.String(200), nullable=False)
    body         = db.Column(db.String(1000), nullable=False)
    helpful      = db.Column(db.Boolean, nullable=False)
    # Why a not-helpful vote: one of INSIGHT_FEEDBACK_REASONS in schemas.py
    reason       = db.Column(db.String(32), nullable=True)
    created_at   = db.Column(db.DateTime, default=datetime.now, onupdate=datetime.now)


# ── AdminAuditLog ─────────────────────────────────────────────
# One row per write made from /admin, so a bad edit can be traced and undone
# by hand. Written in the same commit as the change it records.
class AdminAuditLog(db.Model):
    __tablename__ = 'admin_audit_log'
    id          = db.Column(db.Integer, primary_key=True)
    action      = db.Column(db.String(64), nullable=False)
    target_type = db.Column(db.String(64), nullable=False)
    target_id   = db.Column(db.Integer, nullable=True)
    before      = db.Column(db.JSON, nullable=True)
    after       = db.Column(db.JSON, nullable=True)
    ip          = db.Column(db.String(64), nullable=True)
    created_at  = db.Column(db.DateTime, default=datetime.now, nullable=False, index=True)


# ── ExerciseDB catalog ───────────────────────────────────────
# A local copy of ExerciseDB's exercise list, so the admin's GIF search runs
# here instead of spending RapidAPI calls (690 a month, 10 rows a page).
class ExerciseDBEntry(db.Model):
    __tablename__ = 'exercisedb_catalog'
    id                = db.Column(db.String(16), primary_key=True)
    name              = db.Column(db.String(250), nullable=False)
    equipment         = db.Column(db.String(64), nullable=False)
    body_part         = db.Column(db.String(64), nullable=False)
    target            = db.Column(db.String(64), nullable=False)
    secondary_muscles = db.Column(db.JSON, nullable=True)
    description       = db.Column(db.Text, nullable=True)
    fetched_at        = db.Column(db.DateTime, default=datetime.now, nullable=False)


# Each thumbnail costs one RapidAPI call, so one fetched is kept for good.
class ExerciseDBThumbnail(db.Model):
    __tablename__ = 'exercisedb_thumbnails'
    exercisedb_id = db.Column(db.String(16), primary_key=True)
    content       = db.Column(db.LargeBinary, nullable=False)
    content_type  = db.Column(db.String(64), nullable=False)
    fetched_at    = db.Column(db.DateTime, default=datetime.now, nullable=False)


# ── AiCallLog ─────────────────────────────────────────────────
# One row per Anthropic call, written by utils/ai_client.py, so the admin can
# see cost, failures and latency. user_id survives as NULL when the account
# is deleted, so totals don't shrink.
class AiCallLog(db.Model):
    __tablename__ = 'ai_call_log'
    id            = db.Column(db.Integer, primary_key=True)
    endpoint      = db.Column(db.String(32), nullable=False)
    user_id       = db.Column(db.Integer, db.ForeignKey('user.id', ondelete='SET NULL'), nullable=True, index=True)
    model         = db.Column(db.String(64), nullable=False)
    input_tokens  = db.Column(db.Integer, nullable=True)
    output_tokens = db.Column(db.Integer, nullable=True)
    cache_read_tokens  = db.Column(db.Integer, nullable=True)
    cache_write_tokens = db.Column(db.Integer, nullable=True)
    latency_ms    = db.Column(db.Integer, nullable=False)
    ok            = db.Column(db.Boolean, nullable=False)
    error         = db.Column(db.String(200), nullable=True)
    created_at    = db.Column(db.DateTime, default=datetime.now, nullable=False, index=True)


# ── PaywallEvent ──────────────────────────────────────────────
# One row per step a user takes toward Premium (a teaser shown, the paywall
# opened, a plan picked, a purchase or restore and how it ended), posted by
# utils/paywallEvents.ts, for the admin's Paywall page. Every row carries the
# paywall source, so a purchase is credited to what opened the paywall.
# user_id survives as NULL when the account is deleted, like AiCallLog.
class PaywallEvent(db.Model):
    __tablename__ = 'paywall_events'
    id         = db.Column(db.Integer, primary_key=True)
    user_id    = db.Column(db.Integer, db.ForeignKey('user.id', ondelete='SET NULL'), nullable=True, index=True)
    event      = db.Column(db.String(32), nullable=False)
    source     = db.Column(db.String(32), nullable=True)
    plan       = db.Column(db.String(16), nullable=True)
    trial      = db.Column(db.Boolean, nullable=True)
    # How a purchase or restore ended: PURCHASE_OUTCOMES / RESTORE_OUTCOMES in schemas.py
    outcome    = db.Column(db.String(16), nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.now, nullable=False, index=True)


# ── AdminState ────────────────────────────────────────────────
# Small facts the admin remembers between visits, such as when the Coach
# page was last opened (so the dashboard can count what's new since).
class AdminState(db.Model):
    __tablename__ = 'admin_state'
    key        = db.Column(db.String(64), primary_key=True)
    value      = db.Column(db.String(255), nullable=True)
    updated_at = db.Column(db.DateTime, default=datetime.now, onupdate=datetime.now, nullable=False)
