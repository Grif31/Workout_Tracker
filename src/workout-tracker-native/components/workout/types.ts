import { StyleSheet } from 'react-native';

export const REST_TIMER_KEY = 'default_rest_timer';
export const AUTO_REST_KEY = 'workout_auto_rest';
// Seconds of rest between a superset's members; 0 or unset = none (straight to the partner)
export const SUPERSET_REST_KEY = 'workout_superset_rest';
export const VIBRATE_KEY = 'workout_vibrate';
export const RPE_KEY = 'workout_show_rpe';
export const PLATE_CALC_KEY = 'workout_show_plate_calc';
export const REPEAT_LAST_SET_KEY = 'workout_repeat_last_set';
// Smallest weight jump per equipment group, per unit (utils/weightSteps.ts)
export const WEIGHT_STEPS_KEY = 'workout_weight_steps';
export const PREFILL_PREVIOUS_KEY = 'workout_prefill_previous_sets';
// Crash-insurance keys written while a workout is OPEN (WorkoutLog) and read
// on cold start (WorkoutSessionContext) to resurrect a killed workout.
export const WORKOUT_BACKUP_KEY = '@workout_open_backup';
export const TIMER_CHECKPOINT_KEY = '@workout_timer_checkpoint';

export const RPE_LABELS = [
  { value: 5,  desc: 'Moderate: many reps left' },
  { value: 6,  desc: 'Could do 4–5 more reps' },
  { value: 7,  desc: 'Could do 3–4 more reps' },
  { value: 8,  desc: 'Could do 2–3 more reps' },
  { value: 9,  desc: 'Could do 1 more rep' },
  { value: 10, desc: 'Max effort: no reps left' },
];

export const SET_TYPES = ['N', 'W', 'D', 'F'] as const;
export type SetType = typeof SET_TYPES[number];
export const SET_TYPE_NAMES: Record<SetType, string> = { N: 'Normal', W: 'Warm-up', D: 'Drop Set', F: 'Failure' };

export type WorkoutSet = {
  uid: string;
  id?: number;
  reps: string;
  weight: string;
  set_type: SetType;
  done?: boolean;
  rpe?: string;
  cardio_duration?: string;
  distance?: string;
  distance_unit?: string;
  intensity?: string;
};

export type PreviousSet = {
  reps: string; weight: string; set_type: string; cardio_duration?: string; rpe?: string;
  distance?: string; distance_unit?: string; intensity?: string;
};

export type ExerciseEntry = {
  uid: string;
  id?: number;
  name: string;
  exercise_template_id?: number;
  exercise_type?: 'strength' | 'cardio' | 'duration';
  muscle_group?: string;
  /** Which of muscle_group's entries are primary movers; missing on sessions saved before the API sent it. */
  primary_muscles?: string[];
  equipment?: string;
  image_url?: string;
  /** Fraction of bodyweight this movement shifts (Bodyweight/Weighted only). null/undefined -> 1. */
  bodyweight_load_factor?: number | null;
  sets: WorkoutSet[];
  previousSets?: PreviousSet[];
  currentPR?: {
    max_weight?: number | null;
    estimated_1rm?: number | null;
    per_weight_reps?: { weight: number; max_reps: number }[];
    max_duration?: number | null; // longest hold, in minutes
  };
  notes?: string;
  /** Shared with the other members of its superset; rules in utils/supersets.ts */
  superset_group?: number | null;
};

export const makeUid = () => Date.now().toString(36) + Math.random().toString(36).slice(2);

// Bodyweight exercises are reps-only — weight is always stored as 0.
// Added-weight work belongs on the separate 'Weighted' equipment variants.
export const isBodyweight = (ex: { exercise_type?: string; equipment?: string }) =>
  ex.exercise_type !== 'cardio' && ex.equipment === 'Bodyweight';

// Equipment where the true total load includes bodyweight — mirrors backend
// utils/volume.py's BODYWEIGHT_VOLUME_EQUIPMENT. Used ONLY for live volume
// display; PR/1RM logic must never use this (see isBodyweight above, which
// drives input-field behavior and must not change).
export const usesBodyweightForVolume = (ex: { equipment?: string }) =>
  ex.equipment === 'Bodyweight' || ex.equipment === 'Weighted';

// Fraction of bodyweight a Bodyweight/Weighted movement actually shifts for
// volume math (push-up ~0.6, sit-up ~0.35, pull-up ~1.0). Mirrors the
// backend's ExerciseTemplate.bodyweight_load_factor; missing -> full (1).
export const bodyweightLoadFactor = (ex: { bodyweight_load_factor?: number | null }) =>
  ex.bodyweight_load_factor ?? 1;

// Timed holds (planks, wall sits, dead hangs) — sets are a duration in
// seconds, no reps or weight. Stored in the set's cardio_duration column
// as minutes, same unit cardio uses; the UI converts to/from seconds.
export const isDuration = (ex: { exercise_type?: string }) =>
  ex.exercise_type === 'duration';

// Previous-session set in the input columns' order, reps first: "8 × 185".
// parseFloat drops the API's trailing ".0" on whole weights.
export function fmtPrevSet(prev: PreviousSet, bodyweight: boolean): string {
  if (bodyweight) return `${prev.reps} reps`;
  const w = parseFloat(String(prev.weight));
  return `${prev.reps} × ${isNaN(w) ? prev.weight : w}`;
}

// "25 min · 3.1 mi": last session's bout for a cardio row, empty when it logged neither
export function fmtPrevBout(prev: PreviousSet): string {
  const mins = parseFloat(prev.cardio_duration ?? '');
  const dist = parseFloat(prev.distance ?? '');
  return [
    mins > 0 ? `${Math.round(mins * 100) / 100} min` : '',
    dist > 0 ? `${Math.round(dist * 100) / 100} ${prev.distance_unit || 'mi'}` : '',
  ].filter(Boolean).join(' · ');
}

// A cardio row's fields from last session's bout. parseFloat drops the API's ".0".
export function prevBoutFields(prev: PreviousSet): Partial<WorkoutSet> {
  const clean = (v: string | undefined) => {
    const n = parseFloat(v ?? '');
    return n > 0 ? String(n) : '';
  };
  return {
    cardio_duration: clean(prev.cardio_duration),
    distance: clean(prev.distance),
    distance_unit: prev.distance_unit || 'mi',
    intensity: clean(prev.intensity),
  };
}

// "45s" / "1:30" — hold-time display from a minutes value
export function fmtHold(minutes: number): string {
  const secs = Math.round(minutes * 60);
  return secs < 60 ? `${secs}s` : fmtCountdown(secs);
}

// "45m" / "1h 5m" — a duration in minutes. Rounded first so 59.7 reads
// "1h 0m" rather than "60m".
export function fmtMinutes(minutes: number): string {
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  return h > 0 ? `${h}h ${total % 60}m` : `${total}m`;
}

// Blank set matching the exercise's logging mode
export const makeInitialSet = (ex: { exercise_type?: string; equipment?: string }): WorkoutSet =>
  ex.exercise_type === 'cardio'
    ? { uid: makeUid(), reps: '', weight: '', set_type: 'N', cardio_duration: '', distance: '', distance_unit: 'mi', intensity: '' }
    : isDuration(ex)
    ? { uid: makeUid(), reps: '', weight: '', set_type: 'N', cardio_duration: '' }
    : { uid: makeUid(), reps: '', weight: isBodyweight(ex) ? '0' : '', set_type: 'N' };

export function fmtElapsed(secs: number): string {
  if (secs < 60) return `${secs}s`;
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  if (m < 60) return `${m}:${s.toString().padStart(2, '0')}`;
  const h = Math.floor(m / 60);
  return `${h}h ${(m % 60)}m`;
}

export function fmtCountdown(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

// Shared column layout — used by ExerciseBlock (header row) and SetRow (data rows)
export const colStyles = StyleSheet.create({
  setType: { width: 40 },
  prev: { flex: 1 },
  input: { flex: 1, marginHorizontal: 4 },
  rpe: { width: 44, marginHorizontal: 4 },
  check: { width: 48 },
});
