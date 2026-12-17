import csv
import math
from contextvars import ContextVar
from datetime import datetime
from io import StringIO
from flask import Blueprint, request, jsonify, current_app, g, make_response
from models import db, Workout, Set, Exercise, PersonalRecord, PREvent, ExerciseTemplate, User, CardioBestEffort, UserAchievement
from sqlalchemy.exc import IntegrityError
from sqlalchemy import func
from sqlalchemy.orm import selectinload
from flask_jwt_extended import  jwt_required, get_jwt_identity
from schemas import WorkoutSchema, UpdateWorkoutSchema
from utils.validation import validate_body
from utils.exercise_access import visible_exercise_ids
from utils.strength_standards import epley_1rm
from utils.volume import get_bodyweight_at
# Milestone tables moved to utils/endurance_standards.py so the Endurance
# Score's pace tables share the exact float keys PR rows are written with.
from utils.endurance_standards import cardio_milestones, is_cycling
from utils.achievements import evaluate_achievements
from utils.supersets import superset_group_value, normalize_superset_groups

workout_bp = Blueprint('workout_bp', __name__)


def _award_achievements(user):
    """Badges the save just crossed. Runs after the workout is committed, so a
    failure here costs the user an unlock sheet, never their workout."""
    try:
        new = evaluate_achievements(user)
        db.session.commit()
        return new
    except Exception:
        db.session.rollback()
        current_app.logger.exception('evaluate_achievements failed for user %s', user.id)
        return []

_workout_schema        = WorkoutSchema()
_update_workout_schema = UpdateWorkoutSchema()


# Set while _recompute_prs_for_templates replays: the replay starts from no
# records for its templates, so the records it has written so far are all
# there are, and a dict answers what was a query per exercise per PR type
# (38k queries, most of a minute, for an imported 1,000-workout history).
_replay_records: ContextVar[dict | None] = ContextVar('_replay_records', default=None)


def _find_pr(user_id, template_id, pr_type, weight_context):
    records = _replay_records.get()
    if records is not None:
        return records.get((template_id, pr_type, weight_context))
    return PersonalRecord.query.filter_by(
        user_id=user_id, exercise_template_id=template_id, pr_type=pr_type, weight_context=weight_context,
    ).first()


def _add_pr(record):
    db.session.add(record)
    records = _replay_records.get()
    if records is not None:
        records[(record.exercise_template_id, record.pr_type, record.weight_context)] = record


def _record_pr_event(user_id, exercise, pr_type, value, previous_value, weight_context, achieved_at):
    """Append a PREvent history row alongside every PersonalRecord upsert."""
    db.session.add(PREvent(
        user_id=user_id,
        exercise_template_id=exercise.exercise_template_id,
        workout_id=exercise.workout_id,
        pr_type=pr_type,
        value=value,
        weight_context=weight_context,
        previous_value=previous_value,
        achieved_at=achieved_at,
    ))


def _differs(stored, incoming):
    """Whether an incoming set value actually changes a stored one.

    JSON gives numbers as int, float or string depending on the caller, so a
    plain != flags an edit every time the app round-trips 5.0 as "5".
    """
    if stored is None and incoming is None:
        return False
    try:
        return float(stored) != float(incoming)
    except (TypeError, ValueError):
        return stored != incoming


def _build_best_efforts(ex_data):
    """CardioBestEffort rows from an exercise payload's `best_efforts`.

    The phone scans its GPS track at save time and sends what it found. This is
    client-supplied input feeding PR math, so anything malformed is dropped
    rather than trusted: a bad pair would otherwise land as an all-time PR the
    user has no way to clear.
    """
    raw = ex_data.get('best_efforts')
    if not isinstance(raw, list):
        return []
    rows = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        if item.get('milestone_type') not in ('distance', 'duration'):
            continue
        try:
            distance_km = float(item['distance_km'])
            duration_min = float(item['duration_min'])
        except (KeyError, TypeError, ValueError):
            continue
        if not (math.isfinite(distance_km) and math.isfinite(duration_min)) or distance_km <= 0 or duration_min <= 0:
            continue
        rows.append(CardioBestEffort(
            milestone_type=item['milestone_type'],
            distance_km=distance_km,
            duration_min=duration_min,
        ))
    return rows


def _upsert_ride_record(user_id, exercise, pr_type, value, workout_date):
    """A one-per-exercise, higher-is-better ride PR (weight_context = -1, like
    max_duration). Returns the new-PR dict, or None when it isn't one."""
    existing = _find_pr(user_id, exercise.exercise_template_id, pr_type, -1.0)
    if existing and value <= existing.value:
        return None
    previous = existing.value if existing else None
    if existing:
        existing.value = value
        existing.achieved_at = workout_date
    else:
        _add_pr(PersonalRecord(
            user_id=user_id,
            exercise_template_id=exercise.exercise_template_id,
            pr_type=pr_type,
            value=value,
            achieved_at=workout_date,
            weight_context=-1.0,
        ))
    _record_pr_event(user_id, exercise, pr_type, value, previous, -1.0, workout_date)
    return {'exercise_name': exercise.name, 'pr_type': pr_type, 'value': value}


def _compute_and_upsert_cardio_prs(user_id, exercise_set_pairs, workout_date):
    """Compute best_time and best_distance PRs for cardio exercises.

    best_time: weight_context = target distance km, value = time in minutes (lower is better)
    best_distance: weight_context = target duration min, value = distance km (higher is better)
    Rides also get longest_distance (the ride's whole distance, km) and
    max_elevation (its climbing, metres), one each per exercise.
    """
    new_prs = []
    for exercise, sets in exercise_set_pairs:
        if not exercise.exercise_template_id:
            continue
        # By the template's name, so one exercise's PRs never mix two lists
        # when a workout's copy of it was renamed
        tmpl = db.session.get(ExerciseTemplate, exercise.exercise_template_id)
        ride = is_cycling(tmpl.name if tmpl else exercise.name)
        if ride:
            # The whole ride, from its sets: neither needs a duration, which the
            # milestone bouts below do, and a best effort is a slice of the ride, not more of it
            ridden = sum(
                s.distance if (s.distance_unit or 'km') == 'km' else s.distance * 1.60934
                for s in sets if s.distance and s.distance > 0
            )
            climbed = sum(s.elevation_gain for s in sets if s.elevation_gain and s.elevation_gain > 0)
            for pr_type, value in (('longest_distance', round(ridden, 4)), ('max_elevation', round(climbed, 1))):
                if value > 0:
                    pr = _upsert_ride_record(user_id, exercise, pr_type, value, workout_date)
                    if pr:
                        new_prs.append(pr)
        bouts = []
        for s in sets:
            if s.distance and s.cardio_duration and s.distance > 0 and s.cardio_duration > 0:
                dist_km = s.distance if (s.distance_unit or 'km') == 'km' else s.distance * 1.60934
                bouts.append((dist_km, s.cardio_duration))
        # A best effort extracted from a GPS track is just another bout, one
        # whose distance (or duration) lands exactly on a milestone. Feeding
        # them through the same loop means a measured 5K beats the whole-run
        # extrapolation on merit, via the upsert that already keeps the best.
        for effort in (exercise.best_efforts or []):
            if effort.distance_km > 0 and effort.duration_min > 0:
                bouts.append((effort.distance_km, effort.duration_min))
        if not bouts:
            continue
        distance_milestones, duration_milestones = cardio_milestones(tmpl.name if tmpl else exercise.name)

        # The best bout per milestone first, then one upsert each: a measured
        # 5K usually beats the whole-run extrapolation too, and upserting per
        # bout would report (and log) the same milestone twice in one save
        best_times = {}
        best_dists = {}
        for dist_km, duration in bouts:
            for target_km, _ in distance_milestones:
                if dist_km >= target_km:
                    est = round(duration * (target_km / dist_km), 4)
                    if target_km not in best_times or est < best_times[target_km]:
                        best_times[target_km] = est
            for target_min, _ in duration_milestones:
                if duration >= target_min:
                    est = round(dist_km * (target_min / duration), 4)
                    if target_min not in best_dists or est > best_dists[target_min]:
                        best_dists[target_min] = est

        for target_km, label in distance_milestones:
            if target_km in best_times:
                est_time = best_times[target_km]
                existing = _find_pr(user_id, exercise.exercise_template_id, 'best_time', target_km)
                if existing and est_time >= existing.value:
                    continue
                previous = existing.value if existing else None
                if existing:
                    existing.value = est_time
                    existing.achieved_at = workout_date
                else:
                    _add_pr(PersonalRecord(
                        user_id=user_id,
                        exercise_template_id=exercise.exercise_template_id,
                        pr_type='best_time',
                        value=est_time,
                        achieved_at=workout_date,
                        weight_context=target_km,
                    ))
                _record_pr_event(user_id, exercise, 'best_time', est_time, previous, target_km, workout_date)
                new_prs.append({'exercise_name': exercise.name, 'pr_type': 'best_time',
                                'label': label, 'value': est_time})

        for target_min, label in duration_milestones:
            if target_min in best_dists:
                est_dist = best_dists[target_min]
                existing = _find_pr(user_id, exercise.exercise_template_id, 'best_distance', target_min)
                if existing and est_dist <= existing.value:
                    continue
                previous = existing.value if existing else None
                if existing:
                    existing.value = est_dist
                    existing.achieved_at = workout_date
                else:
                    _add_pr(PersonalRecord(
                        user_id=user_id,
                        exercise_template_id=exercise.exercise_template_id,
                        pr_type='best_distance',
                        value=est_dist,
                        achieved_at=workout_date,
                        weight_context=target_min,
                    ))
                _record_pr_event(user_id, exercise, 'best_distance', est_dist, previous, target_min, workout_date)
                new_prs.append({'exercise_name': exercise.name, 'pr_type': 'best_distance',
                                'label': label, 'value': est_dist})
    return new_prs


def _compute_and_upsert_prs(user_id, exercise_set_pairs, workout_date):
    """Check if any sets in a workout beat existing personal records.

    exercise_set_pairs: list of (Exercise, list[Set])
    Returns a list of new PR dicts for exercises that set a new record.

    max_weight / estimated_1rm: one record per exercise (weight_context = -1).
    max_reps: one record per exercise PER WEIGHT (weight_context = the weight used).
    Weight-0 sets (bodyweight exercises) only produce max_reps records.

    Every set_type counts, including warm-ups ('W') — a weight/rep beaten on
    a warm-up set is still a genuine PR, and the frontend's "New PR!" banner
    (WorkoutLog.tsx toggleSetDone) already fires regardless of set_type, so
    excluding warm-ups here only produced a banner for a PR that then never
    actually got saved.
    """
    new_prs = []
    for exercise, sets in exercise_set_pairs:
        if not exercise.exercise_template_id:
            continue
        valid = [(s.reps, s.weight, s.id) for s in sets
                 if s.reps and s.weight is not None]
        if not valid:
            continue

        weighted = [(r, w, sid) for r, w, sid in valid if w > 0]
        epley_valid = [(r, w, sid) for r, w, sid in weighted if r <= 15]

        # Whether this lift counts toward the Strength Score, so the workout
        # summary can point at where the new PR ranks
        tmpl = db.session.get(ExerciseTemplate, exercise.exercise_template_id)
        scored = bool(tmpl and tmpl.standards_key)

        workout_max_weight = max((w for _, w, _ in weighted), default=None)
        workout_max_1rm    = max(epley_1rm(w, r) for r, w, _ in epley_valid) if epley_valid else None

        # ── max_weight and estimated_1rm: single record per exercise ──────────
        pr_candidates = []
        if workout_max_weight is not None:
            pr_candidates.append(
                ('max_weight', workout_max_weight,
                 next((sid for _, w, sid in weighted if w == workout_max_weight), None)),
            )
        if workout_max_1rm is not None:
            pr_candidates.append(('estimated_1rm', workout_max_1rm, None))

        for pr_type, workout_value, pr_set_id in pr_candidates:
            existing = _find_pr(user_id, exercise.exercise_template_id, pr_type, -1.0)

            # Compare what would be stored: an estimated 1RM like 233.33 against
            # the stored 233.3 read as a new PR every time the lift was repeated
            workout_value = round(workout_value, 1)
            if existing and workout_value <= existing.value:
                continue

            previous = existing.value if existing else None
            if existing:
                existing.value       = round(workout_value, 1)
                existing.achieved_at = workout_date
                existing.set_id      = pr_set_id
            else:
                _add_pr(PersonalRecord(
                    user_id=user_id,
                    exercise_template_id=exercise.exercise_template_id,
                    pr_type=pr_type,
                    value=round(workout_value, 1),
                    achieved_at=workout_date,
                    set_id=pr_set_id,
                    weight_context=-1.0,
                ))
            _record_pr_event(user_id, exercise, pr_type, round(workout_value, 1), previous, -1.0, workout_date)

            new_prs.append({
                'exercise_name': exercise.name,
                'pr_type': pr_type,
                'value': round(workout_value, 1),
                'scored': scored,
            })

        # ── max_reps: one record per weight used in this workout ───────────────
        for weight in set(w for _, w, _ in valid):
            sets_at_weight = [(r, sid) for r, w, sid in valid if w == weight]
            best_raw  = max(r for r, _ in sets_at_weight)
            best_reps = int(best_raw)
            if best_reps < 2:
                continue  # 1-rep sets are max_weight, not max_reps
            # Match on the RAW value, not the int-coerced one — a non-integer
            # reps value (8.5) matches nothing once truncated to 8, and a bare
            # next() then raises StopIteration, which surfaced as a 500 that
            # rolled the entire workout back before it was ever committed.
            # Defaulting to None mirrors the max_weight branch above.
            pr_set_id = next((sid for r, sid in sets_at_weight if r == best_raw), None)

            existing = _find_pr(user_id, exercise.exercise_template_id, 'max_reps', weight)

            if existing and best_reps <= existing.value:
                continue

            previous = existing.value if existing else None
            if existing:
                existing.value       = float(best_reps)
                existing.achieved_at = workout_date
                existing.set_id      = pr_set_id
            else:
                _add_pr(PersonalRecord(
                    user_id=user_id,
                    exercise_template_id=exercise.exercise_template_id,
                    pr_type='max_reps',
                    value=float(best_reps),
                    achieved_at=workout_date,
                    set_id=pr_set_id,
                    weight_context=weight,
                ))
            _record_pr_event(user_id, exercise, 'max_reps', float(best_reps), previous, weight, workout_date)

            new_prs.append({
                'exercise_name': exercise.name,
                'pr_type': 'max_reps',
                'value': best_reps,
                'weight_context': weight,
            })

    return new_prs


def _compute_and_upsert_duration_prs(user_id, exercise_set_pairs, workout_date):
    """Longest-hold PRs for duration exercises (planks, wall sits, dead hangs).

    max_duration: one record per exercise (weight_context = -1). Value is the
    hold length in minutes — the same unit sets store in cardio_duration.

    Every set_type counts, including warm-ups — see _compute_and_upsert_prs.
    """
    new_prs = []
    for exercise, sets in exercise_set_pairs:
        if not exercise.exercise_template_id:
            continue
        valid = [(s.cardio_duration, s.id) for s in sets
                 if s.cardio_duration and s.cardio_duration > 0]
        if not valid:
            continue

        best = max(d for d, _ in valid)
        pr_set_id = next(sid for d, sid in valid if d == best)

        existing = _find_pr(user_id, exercise.exercise_template_id, 'max_duration', -1.0)

        # Compared as stored, so repeating a hold isn't a new PR
        if existing and round(best, 4) <= existing.value:
            continue

        previous = existing.value if existing else None
        if existing:
            existing.value       = round(best, 4)
            existing.achieved_at = workout_date
            existing.set_id      = pr_set_id
        else:
            _add_pr(PersonalRecord(
                user_id=user_id,
                exercise_template_id=exercise.exercise_template_id,
                pr_type='max_duration',
                value=round(best, 4),
                achieved_at=workout_date,
                set_id=pr_set_id,
                weight_context=-1.0,
            ))
        _record_pr_event(user_id, exercise, 'max_duration', round(best, 4), previous, -1.0, workout_date)

        new_prs.append({
            'exercise_name': exercise.name,
            'pr_type': 'max_duration',
            'value': round(best, 4),
        })
    return new_prs


def _recompute_prs_for_templates(user_id, template_ids):
    """Rebuild PRs and PR history from scratch for the given template IDs.
    Called after a workout is edited or deleted to correct stale values, and by
    the backfill-pr-events CLI command.

    Replays every workout chronologically through the same upsert helpers the
    live save path uses, so the final PersonalRecord rows and the full PREvent
    chain (with correct previous_value links) stay consistent with each other.
    """
    template_ids = [t for t in template_ids if t]
    if not template_ids:
        return

    PersonalRecord.query.filter(
        PersonalRecord.user_id == user_id,
        PersonalRecord.exercise_template_id.in_(template_ids),
    ).delete(synchronize_session=False)
    PREvent.query.filter(
        PREvent.user_id == user_id,
        PREvent.exercise_template_id.in_(template_ids),
    ).delete(synchronize_session=False)
    db.session.expire_all()

    rows = (
        db.session.query(Exercise, Workout.date)
        .join(Workout, Exercise.workout_id == Workout.id)
        .filter(
            Workout.user_id == user_id,
            Exercise.exercise_template_id.in_(template_ids),
        )
        .options(selectinload(Exercise.sets), selectinload(Exercise.best_efforts))
        .order_by(Workout.date, Workout.id, Exercise.id)
        .all()
    )
    token = _replay_records.set({})
    try:
        for exercise, wdate in rows:
            pairs = [(exercise, exercise.sets)]
            etype = (exercise.exercise_type or 'strength').lower()
            if etype == 'cardio':
                _compute_and_upsert_cardio_prs(user_id, pairs, wdate)
            elif etype == 'duration':
                _compute_and_upsert_duration_prs(user_id, pairs, wdate)
            else:
                _compute_and_upsert_prs(user_id, pairs, wdate)
    finally:
        _replay_records.reset(token)


# Get all workouts for current user
def _workout_card_payload(workouts, include_exercises=False):
    """to_dict plus the fields a dashboard workout card renders: rep and
    exercise counts, muscles worked, rounded volume, and PR count. Shared by
    /recent and the date-filtered list so both produce identical cards.
    """
    template_ids = {
        ex.exercise_template_id
        for w in workouts for ex in w.exercises
        if ex.exercise_template_id
    }
    templates_by_id = {
        t.id: t for t in ExerciseTemplate.query.filter(ExerciseTemplate.id.in_(template_ids)).all()
    } if template_ids else {}

    # One grouped count for the whole card set. A count per workout scanned
    # personal_records once per card on a path the Dashboard hits every focus.
    workout_ids = [w.id for w in workouts]
    pr_counts = dict(
        db.session.query(Exercise.workout_id, func.count(PersonalRecord.id))
        .join(Set, Set.exercise_id == Exercise.id)
        .join(PersonalRecord, PersonalRecord.set_id == Set.id)
        .filter(Exercise.workout_id.in_(workout_ids))
        .group_by(Exercise.workout_id)
        .all()
    ) if workout_ids else {}

    result = []
    for w in workouts:
        total_reps = 0
        muscles = []

        for ex in w.exercises:
            if ex.exercise_template_id:
                tmpl = templates_by_id.get(ex.exercise_template_id)
                if tmpl and tmpl.muscle_group:
                    for m in tmpl.muscle_group.split(','):
                        m = m.strip()
                        if m and m not in muscles:
                            muscles.append(m)
            for s in ex.sets:
                if s.reps:
                    total_reps += s.reps

        data = w.to_dict(include_exercises=include_exercises)
        data['total_reps'] = total_reps
        data['volume'] = round(w.volume or 0.0)
        data['num_exercises'] = len(w.exercises)
        data['muscles'] = muscles
        data['pr_count'] = pr_counts.get(w.id, 0)
        result.append(data)

    return result


@workout_bp.get('/api/workouts')
@jwt_required()
def get_workouts():
    try:
        current_user_id = get_jwt_identity()
        include_exercises = request.args.get('include_exercises', 'false').lower() == 'true'
        date_filter = request.args.get('date')  # optional YYYY-MM-DD
        page = request.args.get('page', type=int)
        per_page = min(request.args.get('per_page', 20, type=int), 100)

        query = Workout.query.filter_by(user_id=current_user_id)
        if date_filter:
            from datetime import date as date_type
            try:
                target = date_type.fromisoformat(date_filter)
                query = query.filter(db.func.date(Workout.date) == target)
            except ValueError:
                return jsonify({'message': 'Invalid date format, use YYYY-MM-DD'}), 400

        query = query.order_by(Workout.date.desc())

        # Paginated response when ?page= is supplied; plain array otherwise (backwards-compat).
        if page is not None:
            # to_dict reads every workout's exercises (and a cardio one's sets)
            # for workout_type, so a lazy load would be a query or two per row
            pagination = query.options(
                selectinload(Workout.exercises).selectinload(Exercise.sets)
            ).paginate(page=page, per_page=per_page, error_out=False)
            workout_ids = [w.id for w in pagination.items]
            pr_counts: dict[int, int] = {}
            ex_counts: dict[int, int] = {}
            if workout_ids:
                rows = (
                    db.session.query(Exercise.workout_id, func.count(PersonalRecord.id))
                    .join(Set, Set.exercise_id == Exercise.id)
                    .join(PersonalRecord, PersonalRecord.set_id == Set.id)
                    .filter(
                        Exercise.workout_id.in_(workout_ids),
                        PersonalRecord.pr_type != 'estimated_1rm',
                    )
                    .group_by(Exercise.workout_id)
                    .all()
                )
                pr_counts = dict(rows)
                ex_rows = (
                    db.session.query(Exercise.workout_id, func.count(Exercise.id))
                    .filter(Exercise.workout_id.in_(workout_ids))
                    .group_by(Exercise.workout_id)
                    .all()
                )
                ex_counts = dict(ex_rows)
            items = []
            for w in pagination.items:
                d = w.to_dict(include_exercises=include_exercises)
                d['pr_count'] = pr_counts.get(w.id, 0)
                d['num_exercises'] = ex_counts.get(w.id, 0)
                items.append(d)
            return jsonify({
                'workouts': items,
                'page': page,
                'per_page': per_page,
                'total': pagination.total,
                'has_more': pagination.has_next,
            }), 200

        if date_filter:
            # A single day is a bounded set, so it gets the same card payload as
            # /recent. The unfiltered list below is unbounded and stays plain.
            day_workouts = query.options(
                selectinload(Workout.exercises).selectinload(Exercise.sets)
            ).all()
            return jsonify(_workout_card_payload(day_workouts, include_exercises)), 200

        return jsonify([w.to_dict(include_exercises=include_exercises) for w in query.all()]), 200

    except Exception:
        current_app.logger.exception('GET /api/workouts failed')
        return jsonify({'message': 'Internal server error'}), 500

# GET LAST 3 WORKOUTS

@workout_bp.get('/api/workouts/recent')
@jwt_required()
def get_recent_workouts():
    current_user_id = get_jwt_identity()
    workouts = (
        Workout.query.filter_by(user_id=current_user_id)
        .options(selectinload(Workout.exercises).selectinload(Exercise.sets))
        .order_by(Workout.date.desc())
        .limit(5)
        .all()
    )

    return jsonify(_workout_card_payload(workouts)), 200

# GET ALL WORKOUT DATES (for calendar view)

@workout_bp.get('/api/workouts/dates')
@jwt_required()
def get_workout_dates():
    current_user_id = get_jwt_identity()
    rows = db.session.query(Workout.date).filter_by(user_id=current_user_id).all()
    dates = sorted({
        (r.date.date() if hasattr(r.date, 'date') else r.date).isoformat()
        for r in rows
    })
    return jsonify({'dates': dates}), 200


# GET WORKOUT DETAILS

@workout_bp.get('/api/workouts/<int:workout_id>')
@jwt_required()
def get_workout_details(workout_id):
    current_user_id = get_jwt_identity()
    workout = (
        Workout.query.filter_by(user_id=current_user_id, id=workout_id)
        .options(
            selectinload(Workout.exercises).selectinload(Exercise.sets),
            selectinload(Workout.exercises).selectinload(Exercise.best_efforts),
        )
        .first()
    )
    if not workout:
        return jsonify({'message': 'Workout not found'}), 404
    # Exercise.to_dict looks its template up with session.get, which this one
    # IN query answers from the identity map instead of a query each. The map
    # holds objects weakly, so the list must stay referenced until to_dict runs.
    template_ids = {ex.exercise_template_id for ex in workout.exercises if ex.exercise_template_id}
    templates = ExerciseTemplate.query.filter(ExerciseTemplate.id.in_(template_ids)).all() if template_ids else []
    data = workout.to_dict(include_exercises=True)
    # Annotate each set with which PR types it holds
    all_set_ids = [s.id for ex in workout.exercises for s in ex.sets]
    if all_set_ids:
        pr_rows = PersonalRecord.query.filter(PersonalRecord.set_id.in_(all_set_ids)).all()
        pr_by_set: dict[int, list[str]] = {}
        for pr in pr_rows:
            pr_by_set.setdefault(pr.set_id, []).append(pr.pr_type)
        for ex_data, ex in zip(data['exercises'], workout.exercises):
            for set_data, s in zip(ex_data['sets'], ex.sets):
                set_data['pr_types'] = pr_by_set.get(s.id, [])
    return jsonify(data), 200

# CREATE WORKOUT 

def _allowed_template_ids(user_id, exercises):
    """The exercise_template_ids in a request payload this user may reference.

    Ids come straight off the body, and the PR queries join ExerciseTemplate
    without a visibility filter, so an id the user can't see would hand back
    another user's private custom exercise (name, equipment, muscle group,
    image) through their own workout. Ids not in the returned set are stored
    as NULL rather than rejected, which also repairs a stale id left behind by
    a deleted custom exercise.
    """
    ids = [ex.get('exercise_template_id') for ex in exercises if ex.get('exercise_template_id')]
    return set(visible_exercise_ids(user_id, ids))


def _already_saved(workout):
    """The answer to a repeated save: the same keys as a new one, so the app's
    summary reads it unchanged, but no PRs: they were announced the first time."""
    sets = [s for ex in workout.exercises for s in ex.sets]
    return {
        'id': workout.id,
        'message': 'Already saved',
        'already_saved': True,
        'new_prs': [],
        'new_achievements': [],
        'total_volume': round(workout.volume or 0.0),
        'total_reps': sum(s.reps or 0 for s in sets),
        'total_sets': len(sets),
        'muscles': [],
        'is_first_workout': False,
        'is_best_volume': False,
        'is_best_reps': False,
    }


@workout_bp.post('/api/workouts')
@jwt_required()
@validate_body(_workout_schema)
def add_workout():
    try:
        current_user_id = get_jwt_identity()
        data = g.validated
        name = data.get('workoutName')
        notes = data.get('notes')
        exercises = data.get('exercises', [])
        duration = data.get('duration')
        date_str = data.get('date')

        if not name:
            return jsonify({'message': 'Name required'}),400

        # A save the app already made (it timed out, or the offline queue is
        # sending it again): return that workout, never a second copy
        client_id = data.get('client_id')
        if client_id:
            existing = Workout.query.filter_by(user_id=current_user_id, client_id=client_id).first()
            if existing:
                result = _already_saved(existing)
                result['new_achievements'] = _award_achievements(existing.user)
                return jsonify(result), 200

        workout_date = datetime.now()
        if date_str:
            try:
                workout_date = datetime.strptime(date_str, "%Y-%m-%d")
            except ValueError:
                return jsonify({'message': 'Invalid date format, use YYYY-MM-DD'}), 400

        new_workout = Workout(
            user_id=current_user_id, name=name, notes=notes, date=workout_date, duration=duration,
            avg_heart_rate=data.get('avg_heart_rate'), max_heart_rate=data.get('max_heart_rate'),
            client_id=client_id, local_start_hour=data.get('local_start_hour'),
        )
        db.session.add(new_workout)
        db.session.flush()
        
        allowed_template_ids = _allowed_template_ids(current_user_id, exercises)

        exercise_set_pairs = []
        for ex_index, ex in enumerate(exercises):
            new_ex = Exercise(
                workout_id=new_workout.id,
                name=ex['name'],
                exercise_template_id=(
                    ex.get('exercise_template_id')
                    if ex.get('exercise_template_id') in allowed_template_ids else None
                ),
                order=ex.get('order', ex_index),
                exercise_type=ex.get('exercise_type', 'strength'),
                route_polyline=ex.get('route_polyline'),
                route_segments=ex.get('route_segments'),
                negative_split=ex.get('negative_split'),
                notes=ex.get('notes'),
                superset_group=superset_group_value(ex.get('superset_group')),
            )
            new_ex.best_efforts = _build_best_efforts(ex)
            db.session.add(new_ex)
            db.session.flush()

            new_sets = []
            for set_index, s in enumerate(ex.get('sets', [])):
                new_set = Set(
                    exercise_id=new_ex.id,
                    reps=s.get('reps'),
                    weight=s.get('weight'),
                    order=s.get('order', set_index),
                    set_type=s.get('set_type', 'N'),
                    cardio_duration=s.get('cardio_duration'),
                    distance=s.get('distance'),
                    distance_unit=s.get('distance_unit'),
                    intensity=s.get('intensity'),
                    rpe=s.get('rpe'),
                    elevation_gain=s.get('elevation_gain'),
                    max_speed=s.get('max_speed'),
                )
                db.session.add(new_set)
                new_sets.append(new_set)
            db.session.flush()
            exercise_set_pairs.append((new_ex, new_sets))

        normalize_superset_groups([ex for ex, _ in exercise_set_pairs])
        user = db.session.get(User, int(current_user_id))
        bodyweight_at_workout = get_bodyweight_at(current_user_id, workout_date)
        new_workout.calculate_volume(weight_unit=user.weight_unit or 'lbs', bodyweight=bodyweight_at_workout)
        strength_pairs = [(ex, s) for ex, s in exercise_set_pairs if (ex.exercise_type or 'strength').lower() == 'strength']
        cardio_pairs   = [(ex, s) for ex, s in exercise_set_pairs if (ex.exercise_type or 'strength').lower() == 'cardio']
        duration_pairs = [(ex, s) for ex, s in exercise_set_pairs if (ex.exercise_type or 'strength').lower() == 'duration']
        new_prs = _compute_and_upsert_prs(current_user_id, strength_pairs, workout_date)
        new_prs += _compute_and_upsert_cardio_prs(current_user_id, cardio_pairs, workout_date)
        new_prs += _compute_and_upsert_duration_prs(current_user_id, duration_pairs, workout_date)
        db.session.commit()

        total_reps = 0
        total_sets = 0
        muscles_worked = []
        for ex, sets in exercise_set_pairs:
            if ex.exercise_template_id:
                tmpl = db.session.get(ExerciseTemplate, ex.exercise_template_id)
                if tmpl and tmpl.muscle_group:
                    for m in tmpl.muscle_group.split(','):
                        m = m.strip()
                        if m and m not in muscles_worked:
                            muscles_worked.append(m)
            for s in sets:
                total_sets += 1
                if s.reps:
                    total_reps += s.reps

        is_first = Workout.query.filter_by(user_id=current_user_id).count() == 1

        # Whole-workout PRs (distinct from the per-exercise PRs in new_prs
        # above) — is this the highest-volume or most-total-reps workout
        # this user has ever logged, excluding itself.
        prev_max_volume = (
            db.session.query(func.max(Workout.volume))
            .filter(Workout.user_id == current_user_id, Workout.id != new_workout.id)
            .scalar()
        ) or 0.0
        is_best_volume = (new_workout.volume or 0.0) > 0 and (new_workout.volume or 0.0) > prev_max_volume

        reps_subq = (
            db.session.query(func.sum(Set.reps).label('reps_sum'))
            .join(Exercise, Set.exercise_id == Exercise.id)
            .join(Workout, Exercise.workout_id == Workout.id)
            .filter(Workout.user_id == current_user_id, Workout.id != new_workout.id)
            .group_by(Workout.id)
            .subquery()
        )
        prev_max_reps = db.session.query(func.max(reps_subq.c.reps_sum)).scalar() or 0
        is_best_reps = total_reps > 0 and total_reps > prev_max_reps

        new_achievements = _award_achievements(user)

        return jsonify({
            'id': new_workout.id,
            'message': 'New Workout Added',
            'new_prs': new_prs,
            'total_volume': round(new_workout.volume or 0.0),
            'total_reps': total_reps,
            'total_sets': total_sets,
            'muscles': muscles_worked,
            'is_first_workout': is_first,
            'is_best_volume': is_best_volume,
            'is_best_reps': is_best_reps,
            'new_achievements': new_achievements,
        }), 201
    except IntegrityError:
        # Two saves with the same client_id at once: the first won the unique
        # constraint, and this one returns its workout
        db.session.rollback()
        existing = (
            Workout.query.filter_by(user_id=get_jwt_identity(), client_id=g.validated.get('client_id')).first()
            if g.validated.get('client_id') else None
        )
        if existing:
            return jsonify(_already_saved(existing)), 200
        current_app.logger.exception('POST /api/workouts failed')
        return jsonify({'message': 'Internal server error'}), 500
    except Exception:
        db.session.rollback()
        current_app.logger.exception('POST /api/workouts failed')
        return jsonify({'message': 'Internal server error'}), 500
    
# DELETE WORKOUT    
    
@workout_bp.delete('/api/workouts/<int:workoutId>')
@jwt_required()
def delete_workout(workoutId):
    current_user_id = get_jwt_identity()
    workout = Workout.query.filter_by(user_id=current_user_id, id=workoutId).first()
    if not workout:
        return jsonify({'message': 'Workout not found'}), 404
    template_ids = [ex.exercise_template_id for ex in workout.exercises]
    # The badge it earned stays; only the link to the workout goes (Postgres
    # would SET NULL itself, SQLite in tests doesn't)
    UserAchievement.query.filter_by(user_id=current_user_id, workout_id=workout.id).update(
        {'workout_id': None}, synchronize_session=False)
    db.session.delete(workout)
    db.session.commit()
    _recompute_prs_for_templates(current_user_id, template_ids)
    db.session.commit()
    return jsonify({"message": "Workout deleted"}), 200

    
# UPDATE WORKOUT    

@workout_bp.route('/api/workouts/<int:workout_id>', methods=['PUT', 'PATCH'])
@jwt_required()
@validate_body(_update_workout_schema)
def update_workout(workout_id):
    current_user_id = get_jwt_identity()
    workout = Workout.query.filter_by(user_id=current_user_id, id=workout_id).first()

    if not workout:
        return jsonify({'error': 'workout not found'}), 404

    data = g.validated
    
    if 'workoutName' in data:
        workout.name = data['workoutName']
    if 'date' in data: 
        try: 
            workout.date = datetime.strptime(data['date'], "%Y-%m-%d").date()

        except ValueError:
            return jsonify({"error": "Invalid date format, use YYYY-MM-DD"}), 400
    if 'notes' in data: 
        workout.notes = data['notes']
    if "duration" in data:
        workout.duration = data["duration"]
    for hr_field in ('avg_heart_rate', 'max_heart_rate'):
        if hr_field in data:
            setattr(workout, hr_field, data[hr_field])


    
    if 'exercises' in data:
        exIds = {ex.id for ex in workout.exercises}
        newExIds = {ex.get('id') for ex in data['exercises'] if ex.get('id')}
        allowed_template_ids = _allowed_template_ids(current_user_id, data['exercises'])
        
        for ex in workout.exercises[:]:
            if ex.id not in newExIds:
                db.session.delete(ex)
            
        for ex_index, exData in enumerate(data['exercises']):
            exId = exData.get('id')
            if exId and exId in exIds: # update exercise if it exists
                ex = next(e for e in workout.exercises if e.id == exId)
                if "name" in exData:
                    ex.name = exData["name"]
                if "exercise_template_id" in exData:
                    new_tmpl_id = exData["exercise_template_id"]
                    # An id already on the row stays put: it was vetted when the
                    # workout was written, and re-checking would wipe the link
                    # if the template has since been deleted.
                    if new_tmpl_id != ex.exercise_template_id:
                        ex.exercise_template_id = (
                            new_tmpl_id if new_tmpl_id in allowed_template_ids else None
                        )
                if "exercise_type" in exData:
                    ex.exercise_type = exData["exercise_type"]
                if "route_polyline" in exData:
                    ex.route_polyline = exData["route_polyline"]
                if "route_segments" in exData:
                    ex.route_segments = exData["route_segments"]
                if "notes" in exData:
                    ex.notes = exData.get("notes")
                # Absent on builds from before supersets: keep what's stored
                if "superset_group" in exData:
                    ex.superset_group = superset_group_value(exData["superset_group"])
                ex.order = exData.get('order', ex_index)

                setIds = {s.id for s in ex.sets}
                newSetIds = {s.get('id') for s in exData.get('sets', []) if s.get('id')}

                # Stored best efforts describe the GPS trace as recorded. Once
                # the user corrects the distance or duration by hand they are
                # telling us that trace was wrong, so the splits derived from
                # it can't stand as all-time PRs. Only an actual change counts:
                # editing one exercise in a mixed workout resubmits the others
                # untouched, and those must keep what they found.
                cardio_edited = False

                for s in ex.sets[:]:
                    if s.id not in newSetIds:
                        db.session.delete(s)
                        cardio_edited = True

                for set_index, s_data in enumerate(exData.get("sets", [])):
                    s_id = s_data.get("id")
                    if s_id and s_id in setIds:
                        s = next(st for st in ex.sets if st.id == s_id)
                        if "reps" in s_data:
                            s.reps = s_data["reps"]
                        if "weight" in s_data:
                            s.weight = s_data["weight"]
                        if "set_type" in s_data:
                            s.set_type = s_data["set_type"]
                        if "cardio_duration" in s_data:
                            cardio_edited |= _differs(s.cardio_duration, s_data["cardio_duration"])
                            s.cardio_duration = s_data["cardio_duration"]
                        if "distance" in s_data:
                            cardio_edited |= _differs(s.distance, s_data["distance"])
                            s.distance = s_data["distance"]
                        if "distance_unit" in s_data:
                            cardio_edited |= (s.distance_unit or 'km') != (s_data["distance_unit"] or 'km')
                            s.distance_unit = s_data["distance_unit"]
                        if "intensity" in s_data:
                            s.intensity = s_data["intensity"]
                        if "rpe" in s_data:
                            s.rpe = s_data["rpe"]
                        if "elevation_gain" in s_data:
                            s.elevation_gain = s_data["elevation_gain"]
                        if "max_speed" in s_data:
                            s.max_speed = s_data["max_speed"]
                        s.order = s_data.get('order', set_index)
                    else:
                        cardio_edited = True
                        ex.sets.append(Set(
                            reps=s_data.get("reps"),
                            weight=s_data.get("weight"),
                            order=s_data.get('order', set_index),
                            set_type=s_data.get('set_type', 'N'),
                            cardio_duration=s_data.get('cardio_duration'),
                            distance=s_data.get('distance'),
                            distance_unit=s_data.get('distance_unit'),
                            intensity=s_data.get('intensity'),
                            rpe=s_data.get('rpe'),
                            elevation_gain=s_data.get('elevation_gain'),
                            max_speed=s_data.get('max_speed'),
                        ))

                if cardio_edited and ex.best_efforts:
                    ex.best_efforts = []
                # Worked out from the recorded track, which an edited set no longer matches
                if cardio_edited:
                    ex.negative_split = None
            else:
                new_ex = Exercise(
                    name=exData["name"],
                    workout_id=workout_id,
                    exercise_template_id=(
                        exData.get('exercise_template_id')
                        if exData.get('exercise_template_id') in allowed_template_ids else None
                    ),
                    order=exData.get('order', ex_index),
                    exercise_type=exData.get('exercise_type', 'strength'),
                    route_polyline=exData.get('route_polyline'),
                    route_segments=exData.get('route_segments'),
                    negative_split=exData.get('negative_split'),
                    notes=exData.get('notes'),
                    superset_group=superset_group_value(exData.get('superset_group')),
                )
                new_ex.best_efforts = _build_best_efforts(exData)
                for set_index, s in enumerate(exData.get("sets", [])):
                    new_ex.sets.append(Set(
                        reps=s.get("reps"),
                        weight=s.get("weight"),
                        order=s.get('order', set_index),
                        set_type=s.get('set_type', 'N'),
                        cardio_duration=s.get('cardio_duration'),
                        distance=s.get('distance'),
                        distance_unit=s.get('distance_unit'),
                        intensity=s.get('intensity'),
                        rpe=s.get('rpe'),
                        elevation_gain=s.get('elevation_gain'),
                        max_speed=s.get('max_speed'),
                    ))
                workout.exercises.append(new_ex)
                        
    db.session.flush()
    db.session.expire(workout)
    normalize_superset_groups(workout.exercises)
    user = db.session.get(User, int(current_user_id))
    bodyweight_at_workout = get_bodyweight_at(current_user_id, workout.date)
    workout.calculate_volume(weight_unit=user.weight_unit or 'lbs', bodyweight=bodyweight_at_workout)
    db.session.commit()

    template_ids = [ex.exercise_template_id for ex in workout.exercises]
    _recompute_prs_for_templates(current_user_id, template_ids)
    db.session.commit()

    # A rename or the heart-rate PATCH can't change what the replay reads, and
    # their callers ignore the response: awarding there would bury the unlock
    new_achievements = (_award_achievements(user)
                        if any(f in data for f in ('exercises', 'date', 'duration')) else [])
    return jsonify({**workout.to_dict(include_exercises=True), 'new_achievements': new_achievements}), 200


@workout_bp.route('/api/workouts/export', methods=['GET'])
@jwt_required()
def export_workouts():
    current_user_id = get_jwt_identity()
    workouts = (
        Workout.query
        .filter_by(user_id=current_user_id)
        .options(selectinload(Workout.exercises).selectinload(Exercise.sets))
        .order_by(Workout.date.asc())
        .all()
    )

    output = StringIO()
    writer = csv.writer(output)
    writer.writerow([
        'date', 'workout_name', 'duration_min',
        'exercise_name', 'set_number', 'set_type',
        'reps', 'weight', 'volume', 'superset_group',
    ])

    from utils.volume import compute_effective_weight

    templates_cache = {}
    bodyweight_cache = {}

    def _template_for(tid):
        if tid is None:
            return None
        if tid not in templates_cache:
            templates_cache[tid] = db.session.get(ExerciseTemplate, tid)
        return templates_cache[tid]

    for workout in workouts:
        date_str = workout.date.strftime('%Y-%m-%d') if workout.date else ''
        duration_min = round(workout.duration / 60, 1) if workout.duration else ''
        if workout.id not in bodyweight_cache:
            bodyweight_cache[workout.id] = get_bodyweight_at(current_user_id, workout.date)
        bw = bodyweight_cache[workout.id]
        for exercise in workout.exercises:
            tmpl = _template_for(exercise.exercise_template_id)
            equipment = tmpl.equipment if tmpl else None
            load_factor = tmpl.bodyweight_load_factor if tmpl else None
            for i, s in enumerate(exercise.sets, start=1):
                reps = s.reps if s.reps is not None else ''
                weight = s.weight if s.weight is not None else ''
                volume = round(s.reps * compute_effective_weight(s.weight, equipment, bw, load_factor), 2) if s.reps and s.weight is not None else ''
                writer.writerow([
                    date_str,
                    workout.name,
                    duration_min,
                    exercise.name,
                    i,
                    s.set_type,
                    reps,
                    weight,
                    volume,
                    exercise.superset_group or '',
                ])

    csv_data = output.getvalue()
    response = make_response(csv_data)
    response.headers['Content-Type'] = 'text/csv'
    response.headers['Content-Disposition'] = 'attachment; filename="workouts.csv"'
    return response

    