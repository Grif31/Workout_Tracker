import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, FlatList, StyleSheet, TouchableOpacity, Alert, ActivityIndicator,
  Modal, TextInput, KeyboardAvoidingView, Platform, Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useActionSheet } from '@expo/react-native-action-sheet';
import { decodeRouteSegments, thinSegments } from '../utils/routeSegments';

// react-native-maps is only available in dev/production builds, not Expo Go.
// Guard the require so a missing native module never crashes the app at startup.
let _MapsModule: any = null;
try { _MapsModule = require('react-native-maps'); } catch {}
const MapView: React.ComponentType<any> | null = _MapsModule?.default ?? null;
const Polyline: React.ComponentType<any> | null = _MapsModule?.Polyline ?? null;
import { Workout } from '../types/models';
import { useAuth } from '../context/AuthContext';
import { apiFetch, isNetworkError } from '../utils/api';
import { useTheme, type Colors } from '../context/ThemeContext';
import { spacing, radius } from '../theme/spacing';
import { typography } from '../theme/typography';
import { estimateCalories } from '../utils/cardioCalories';
import { GPS_DISTANCE_UNIT_KEY, toDisplayDistance, toDisplayPace, toExactVolume, toKm } from '../utils/units';
import { isCycling, speedLabel } from '../utils/gpsMetrics';
import { fmtMinSec, PR_TYPE_LABELS } from '../utils/prFormat';
import Collapsible, { useCollapseAnim } from './Collapsible';
import { captureAndShare } from '../utils/shareCapture';
import MuscleSetBreakdown from './MuscleSetBreakdown';
import FieldError from './FieldError';
import { muscleSetCounts } from '../utils/muscleSetCounts';
import { fmtHold, fmtMinutes } from './workout/types';
import WorkoutShareCard, { bestWorkingSet, type ShareExercise } from './share/WorkoutShareCard';
import CardioShareCard from './share/CardioShareCard';
import { LaurelBranch } from './LaurelWreath';
import StreakFlame from './StreakFlame';
import { supersetPositions } from '../utils/supersets';


export type PrefillWorkoutData = {
  name: string;
  notes: string;
  // Original workout datetime (ISO) — set in edit mode only so the date
  // picker keeps the workout's real date instead of resetting to today
  date?: string;
  exercises: {
    id?: number;
    name: string;
    exercise_template_id?: number;
    exercise_type?: string;
    equipment?: string;
    muscle_group?: string;
    primary_muscles?: string[];
    // Drives the exercise GIF in WorkoutLog. Optional, but callers that have
    // it must pass it: a .map() result is checked for assignability, not for
    // excess properties, so an omitted field here fails silently.
    image_url?: string;
    bodyweight_load_factor?: number | null;
    notes?: string;
    superset_group?: number | null;
    sets: {
      id?: number;
      reps: string;
      weight: string;
      set_type?: string;
      rpe?: string;
      cardio_duration?: string;
      distance?: string;
      distance_unit?: string;
      intensity?: string;
    }[];
  }[];
};

type Props = {
  workoutId: number;
  onBack?: () => void;
  onEdit?: (prefill: PrefillWorkoutData) => void;
  onDelete?: (workoutId: number) => void;
  onSaveAsTemplate?: () => void;
  onPerformAgain?: (prefill: PrefillWorkoutData) => void;
};

export default function WorkoutDetailsScreen({
  workoutId, onBack, onEdit, onDelete, onSaveAsTemplate, onPerformAgain,
}: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const SET_TYPE_COLORS = useMemo(() => ({
    N: colors.textSecondary,
    W: colors.warmup,
    D: colors.dropset,
    F: colors.danger,
  }), [colors]);

  const { showActionSheetWithOptions } = useActionSheet();
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const weightUnit = user?.weight_unit === 'kg' ? 'kg' : 'lbs';

  const [workout, setWorkout] = useState<Workout | null>(null);
  const [loading, setLoading] = useState(true);
  const [prExpanded, setPrExpanded] = useState(false);
  const prAnim = useCollapseAnim(prExpanded);
  const shareCardRef = useRef<View>(null);
  const [templateModal, setTemplateModal] = useState<{ visible: boolean; name: string; excluded: number; error?: string }>({
    visible: false, name: '', excluded: 0,
  });
  const [savingTemplate, setSavingTemplate] = useState(false);
  const savingTemplateRef = useRef(false);
  // An alert raised while iOS is still dismissing the dialog goes down with it,
  // so the outcome waits for onDismiss. Android has no onDismiss and no such
  // problem; the iOS timer is for an onDismiss that never arrives.
  const afterTemplateModal = useRef<(() => void) | null>(null);
  const runAfterTemplateModal = useCallback(() => {
    const queued = afterTemplateModal.current;
    afterTemplateModal.current = null;
    queued?.();
  }, []);
  useEffect(() => {
    if (templateModal.visible) return;
    const t = setTimeout(runAfterTemplateModal, Platform.OS === 'ios' ? 800 : 0);
    return () => clearTimeout(t);
  }, [templateModal.visible, runAfterTemplateModal]);
  const [distanceUnit, setDistanceUnit] = useState<'km' | 'mi'>('mi');

  useEffect(() => {
    if (!user?.id) return;
    AsyncStorage.getItem(`${GPS_DISTANCE_UNIT_KEY}_${user.id}`).then(v => {
      setDistanceUnit(v === 'km' ? 'km' : 'mi');
    });
  }, [user?.id]);

  useFocusEffect(useCallback(() => { fetchWorkout(); }, [workoutId]));

  const fetchWorkout = async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/workouts/${workoutId}`);
      if (!res.ok) { Alert.alert("Couldn't Load Workout", 'Try again in a moment.'); return; }
      setWorkout(await res.json());
    } catch (err) {
      if (!isNetworkError(err)) Alert.alert("Couldn't Load Workout", 'Try again in a moment.');
    } finally {
      setLoading(false);
    }
  };

  const buildPrefill = (mode: 'perform' | 'edit'): PrefillWorkoutData => {
    if (!workout) throw new Error('no workout loaded');
    return {
      name: workout.name,
      notes: workout.notes || '',
      date: mode === 'edit' ? workout.date : undefined,
      exercises: workout.exercises.map(e => ({
        id: mode === 'edit' ? e.id : undefined,
        name: e.name,
        exercise_template_id: e.exercise_template_id,
        exercise_type: e.exercise_type,
        equipment: e.equipment,
        muscle_group: e.muscle_group,
        primary_muscles: e.primary_muscles,
        image_url: e.image_url,
        bodyweight_load_factor: e.bodyweight_load_factor,
        notes: mode === 'edit' ? (e.notes ?? '') : undefined,
        superset_group: e.superset_group ?? null,
        sets: e.sets.map(s => ({
          id: mode === 'edit' ? s.id : undefined,
          reps: mode === 'edit' ? (s.reps ?? '') : '',
          weight: mode === 'edit' ? (s.weight ?? '') : '',
          // Perform Again keeps warm-ups and drop sets as they were planned;
          // only the logged numbers start blank
          set_type: s.set_type ?? 'N',
          rpe: mode === 'edit' ? (s.rpe != null ? String(s.rpe) : '') : '',
          cardio_duration: mode === 'edit' ? (s.cardio_duration ?? '') : '',
          distance: mode === 'edit' ? (s.distance ?? '') : '',
          distance_unit: mode === 'edit' ? (s.distance_unit ?? 'km') : distanceUnit,
          intensity: mode === 'edit' ? (s.intensity ?? '') : '',
        })),
      })),
    };
  };

  const confirmDelete = () => {
    Alert.alert('Delete Workout', 'Are you sure you want to delete this workout?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: deleteWorkout },
    ]);
  };

  const deleteWorkout = async () => {
    try {
      const res = await apiFetch(`/api/workouts/${workoutId}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const err = await res.json();
        Alert.alert("Couldn't Delete Workout", err.message || 'Try again in a moment.');
        return;
      }
      onDelete?.(workoutId);
    } catch (err) {
      if (!isNetworkError(err)) Alert.alert("Couldn't Delete Workout", 'Try again in a moment.');
    }
  };

  const doSaveTemplate = async () => {
    if (savingTemplateRef.current) return;
    savingTemplateRef.current = true;
    setSavingTemplate(true);
    const name = templateModal.name.trim() || workout!.name;
    // Groups ride alongside the ids, so filter the exercises, not the ids
    const kept = workout!.exercises.filter(e => e.exercise_template_id != null);
    const ids = kept.map(e => e.exercise_template_id);
    const supersetGroups = kept.map(e => e.superset_group ?? null);
    const closeThen = (after?: () => void) => {
      afterTemplateModal.current = after ?? null;
      setTemplateModal(m => ({ ...m, visible: false, error: undefined }));
    };
    try {
      const res = await apiFetch('/api/workout-templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, exercise_template_ids: ids, superset_groups: supersetGroups }),
      });
      if (res.ok) {
        closeThen(() => Alert.alert('Template Saved', `"${name}" saved as a template.`));
        onSaveAsTemplate?.();
      } else if (res.status === 409) {
        // The dialog stays open with the reason under the name, so a new one is a keystroke away
        const data = await res.json();
        setTemplateModal(m => ({ ...m, error: data.message || 'You already have a template with this name.' }));
      } else {
        closeThen(() => Alert.alert("Couldn't Save Template", 'Try again in a moment.'));
      }
    } catch (err) {
      closeThen(isNetworkError(err) ? undefined : () => Alert.alert("Couldn't Save Template", 'Try again in a moment.'));
    } finally {
      savingTemplateRef.current = false;
      setSavingTemplate(false);
    }
  };

  // Held open while a save is out: its outcome decides whether the dialog closes
  const cancelTemplate = () => {
    if (savingTemplateRef.current) return;
    setTemplateModal(m => ({ ...m, visible: false, error: undefined }));
  };

  const handleShare = async () => {
    try {
      await captureAndShare(shareCardRef);
    } catch {
      // user cancelled or capture failed — no-op
    }
  };

  // Off-screen share card data — derived from the loaded workout
  const shareData = useMemo(() => {
    if (!workout) return null;
    const dateStr = workout.date
      ? new Date(workout.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
      : '';

    // A cardio card only for an all-cardio workout, matching workout_type: a
    // lifting session with a treadmill warm-up shares as a workout. Distance
    // and time are the backend's totals across every bout, not the first set.
    if (workout.workout_type === 'cardio') {
      const routed = workout.exercises.find(e => e.route_polyline || e.route_segments?.length);
      const coords = thinSegments(decodeRouteSegments(routed));
      const elevated: any = workout.exercises.flatMap(e => e.sets).find((st: any) => st.elevation_gain != null);
      return {
        kind: 'cardio' as const,
        date: dateStr,
        activityName: workout.name,
        distance: toDisplayDistance(toKm(Number(workout.distance) || 0, workout.distance_unit === 'mi' ? 'mi' : 'km'), distanceUnit),
        distanceUnit,
        durationMin: Number(workout.cardio_duration) || 0,
        elevationM: elevated ? parseFloat(elevated.elevation_gain) || null : null,
        coords,
        cycling: workout.exercises.some(e => isCycling(e.name)),
      };
    }

    let totalReps = 0;
    let setCount = 0;
    let holdMinutes = 0;
    const prs: { exercise_name: string; pr_type: string }[] = [];
    const exercises: ShareExercise[] = [];
    for (const ex of workout.exercises) {
      for (const s of ex.sets) {
        const reps = parseFloat(s.reps ?? '0') || 0;
        if (reps > 0) { totalReps += reps; setCount += 1; }
        // A timed hold has no reps but is still a set
        const hold = ex.exercise_type === 'duration' ? Number(s.cardio_duration) || 0 : 0;
        if (hold > 0) { holdMinutes += hold; setCount += 1; }
        for (const t of s.pr_types ?? []) {
          if (t !== 'estimated_1rm') prs.push({ exercise_name: ex.name, pr_type: t });
        }
      }
      const bestSet = bestWorkingSet(ex.sets.map(s => ({
        reps: parseFloat(s.reps ?? '0') || 0,
        weight: parseFloat(s.weight ?? '0') || 0,
        set_type: s.set_type,
      })));
      exercises.push({ name: ex.name, bestSet });
    }
    return {
      kind: 'strength' as const,
      date: dateStr,
      totalReps,
      setCount,
      holdMinutes,
      prs,
      exercises: exercises.slice(0, 3),
    };
  }, [workout, distanceUnit]);

  const openMenu = () => {
    if (!workout) return;
    const options: string[] = [];
    const handlers: (() => void)[] = [];

    if (onEdit) {
      options.push('Edit Workout');
      handlers.push(() => onEdit(buildPrefill('edit')));
    }
    options.push('Perform Again');
    handlers.push(() => onPerformAgain?.(buildPrefill('perform')));

    options.push('Share Workout');
    handlers.push(handleShare);

    const cardioExercise = workout.exercises[0];
    if (cardioExercise?.exercise_type === 'cardio' && cardioExercise.exercise_template_id != null) {
      options.push('View History');
      handlers.push(() => {
        navigation.navigate('ProgressTab', {
          screen: 'ExerciseDetail',
          params: {
            exerciseId: cardioExercise.exercise_template_id,
            exerciseName: cardioExercise.name,
            muscleGroup: 'Cardio',
            initialTab: 'history',
          },
          initial: false,
        });
      });
    }

    if (onSaveAsTemplate) {
      options.push('Save as Template');
      handlers.push(() => {
        const ids = workout.exercises
          .map(e => e.exercise_template_id)
          .filter((id): id is number => id != null);
        if (ids.length === 0) {
          Alert.alert(
            "Can't Save as Template",
            "Templates only work with exercises from the library, and this workout doesn't have any.",
          );
          return;
        }
        setTemplateModal({
          visible: true,
          name: workout.name,
          excluded: workout.exercises.length - ids.length,
        });
      });
    }
    options.push('Delete Workout');
    handlers.push(confirmDelete);
    options.push('Cancel');
    handlers.push(() => {});

    showActionSheetWithOptions(
      { options, destructiveButtonIndex: options.indexOf('Delete Workout'), cancelButtonIndex: options.length - 1 },
      (i) => { if (i !== undefined) handlers[i]?.(); }
    );
  };

  const muscleCounts = useMemo(
    () => (workout ? muscleSetCounts(workout.exercises, { logged: true }) : []),
    [workout],
  );

  // One row per exercise+type, counting every PR (two rep records at two
  // weights are two) and listing what each was, as on the workout summary.
  // Cardio best times/distances keep just their type: the milestone they
  // were set at isn't on the set.
  const workoutPrs = useMemo(() => {
    if (!workout) return [];
    const map = new Map<string, { exercise_name: string; pr_type: string; count: number; values: string[] }>();
    for (const ex of workout.exercises) {
      for (const s of ex.sets) {
        for (const t of s.pr_types ?? []) {
          if (t === 'estimated_1rm') continue;
          const reps = parseFloat(s.reps ?? '0') || 0;
          const weight = parseFloat(s.weight ?? '0') || 0;
          const value = t === 'max_weight' ? `${weight} ${weightUnit}`
            : t === 'max_reps' ? (weight > 0 ? `${reps} reps at ${weight} ${weightUnit}` : `${reps} reps`)
            : t === 'max_duration' && Number(s.cardio_duration) > 0 ? fmtHold(Number(s.cardio_duration))
            : null;
          const key = `${ex.name}|${t}`;
          const entry = map.get(key) ?? { exercise_name: ex.name, pr_type: t, count: 0, values: [] };
          entry.count += 1;
          if (value) entry.values.push(value);
          map.set(key, entry);
        }
      }
    }
    return [...map.values()];
  }, [workout, weightUnit]);

  const prTitle = (pr: { exercise_name: string; pr_type: string; count: number }) =>
    `${pr.exercise_name} · ${PR_TYPE_LABELS[pr.pr_type] ?? 'PR'}${pr.count > 1 ? 's' : ''}`;

  const totalPrCount = useMemo(
    () => workoutPrs.reduce((n, pr) => n + pr.count, 0),
    [workoutPrs],
  );

  if (loading || !workout) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  const supersetPos = supersetPositions(workout.exercises);
  const totalSets = workout.exercises.reduce((sum, ex) => sum + ex.sets.length, 0);
  const totalReps = workout.exercises.reduce((sum, ex) =>
    sum + ex.sets.reduce((s, set) => s + (parseFloat(set.reps ?? '0') || 0), 0), 0);
  const totalVolume = workout.volume ?? workout.exercises.reduce((sum, ex) =>
    sum + ex.sets.reduce((s, set) => s + (parseFloat(set.reps ?? '0') || 0) * (parseFloat(set.weight ?? '0') || 0), 0), 0);
  // The backend reports volume in lbs whatever the user's unit, so it converts.
  // The fallback above (older workouts with no stored volume) sums stored set
  // weights, which are already in the user's unit, so it must not be converted.
  const exactVolume = workout.volume != null
    ? toExactVolume(workout.volume, weightUnit)
    : Math.round(totalVolume).toLocaleString();

  return (
    <>
    <FlatList
      style={styles.container}
      contentContainerStyle={styles.content}
      data={workout.exercises}
      keyExtractor={item => item.id.toString()}
      ListHeaderComponent={
        <View>
          {/* Title row */}
          <View style={styles.titleRow}>
            {onBack && (
              <TouchableOpacity onPress={onBack} style={styles.backBtn} hitSlop={8} accessibilityRole="button" accessibilityLabel="Go back">
                <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
              </TouchableOpacity>
            )}
            <Text style={styles.title} numberOfLines={2}>{workout.name}</Text>
            <TouchableOpacity onPress={openMenu} style={styles.menuBtn} accessibilityRole="button" accessibilityLabel="Workout options">
              <Ionicons name="ellipsis-vertical" size={22} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          {/* Date */}
          <View style={styles.metaRow}>
            <Text style={styles.metaText}>
              {new Date(workout.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
            </Text>
          </View>

          {/* Notes */}
          {workout.notes ? (
            <Text style={styles.notes}>{workout.notes}</Text>
          ) : null}

          {/* Summary bar */}
          <View style={styles.summaryCard}>
            <View style={styles.summaryRow}>
              <View style={styles.summaryItem}>
                {/* Exact, not abbreviated: this is the workout's own detail view */}
                <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                  {exactVolume}
                </Text>
                <Text style={styles.summaryLabel}>Volume ({weightUnit})</Text>
              </View>
              {workout.duration ? (
                <>
                  <View style={styles.summaryDivider} />
                  <View style={styles.summaryItem}>
                    <Text style={styles.summaryValue}>{fmtMinutes(workout.duration)}</Text>
                    <Text style={styles.summaryLabel}>Duration</Text>
                  </View>
                </>
              ) : null}
            </View>

            <View style={styles.summaryRowDivider} />

            <View style={styles.summaryRow}>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryValue}>{workout.exercises.length}</Text>
                <Text style={styles.summaryLabel}>{workout.exercises.length === 1 ? 'Exercise' : 'Exercises'}</Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryItem}>
                <Text style={styles.summaryValue}>{totalSets}</Text>
                <Text style={styles.summaryLabel}>{totalSets === 1 ? 'Set' : 'Sets'}</Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryItem}>
                <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                  {totalReps.toLocaleString()}
                </Text>
                <Text style={styles.summaryLabel}>{totalReps === 1 ? 'Rep' : 'Reps'}</Text>
              </View>
            </View>

            {/* Only rendered when a wearable actually recorded the workout. */}
            {workout.avg_heart_rate || workout.max_heart_rate ? (
              <>
                <View style={styles.summaryRowDivider} />
                <View style={styles.summaryRow}>
                  <View style={styles.summaryItem}>
                    <View style={styles.hrValueRow}>
                      <Ionicons name="heart" size={16} color={colors.danger} />
                      <Text style={styles.summaryValue}>{workout.avg_heart_rate ?? '--'}</Text>
                    </View>
                    <Text style={styles.summaryLabel}>Avg HR (bpm)</Text>
                  </View>
                  <View style={styles.summaryDivider} />
                  <View style={styles.summaryItem}>
                    <View style={styles.hrValueRow}>
                      <Ionicons name="heart-outline" size={16} color={colors.danger} />
                      <Text style={styles.summaryValue}>{workout.max_heart_rate ?? '--'}</Text>
                    </View>
                    <Text style={styles.summaryLabel}>Max HR (bpm)</Text>
                  </View>
                </View>
              </>
            ) : null}
          </View>

          {/* PR dropdown */}
          {workoutPrs.length > 0 && (
            <View style={styles.prSection}>
              {workoutPrs.length === 1 ? (
                <View style={styles.prHeader}>
                  <LaurelBranch height={20} color={colors.prGoldBorder} />
                  <View style={styles.prTextCol}>
                    <Text style={styles.prHeaderText}>{prTitle(workoutPrs[0])}</Text>
                    {workoutPrs[0].values.length > 0 && (
                      <Text style={styles.prValuesText}>{workoutPrs[0].values.join(', ')}</Text>
                    )}
                  </View>
                  <LaurelBranch side="right" height={20} color={colors.prGoldBorder} />
                </View>
              ) : (
                <>
                  <TouchableOpacity
                    style={styles.prHeader}
                    onPress={() => setPrExpanded(v => !v)}
                    activeOpacity={0.8}
                  >
                    <LaurelBranch height={20} color={colors.prGoldBorder} />
                    <Text style={styles.prHeaderText}>{totalPrCount} Personal Records</Text>
                    <Animated.View
                      style={{
                        transform: [{
                          rotate: prAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: ['0deg', '180deg'],
                          }),
                        }],
                      }}
                    >
                      <Ionicons name="chevron-down" size={14} color={colors.prGold} />
                    </Animated.View>
                    <LaurelBranch side="right" height={20} color={colors.prGoldBorder} />
                  </TouchableOpacity>
                  <Collapsible progress={prAnim} expanded={prExpanded}>
                    {workoutPrs.map((pr, i) => (
                      <View key={i} style={styles.prRow}>
                        <LaurelBranch height={18} color={colors.prGoldBorder} />
                        <View style={styles.prTextCol}>
                          <Text style={styles.prRowText}>{prTitle(pr)}</Text>
                          {pr.values.length > 0 && (
                            <Text style={styles.prValuesText}>{pr.values.join(', ')}</Text>
                          )}
                        </View>
                        <LaurelBranch side="right" height={18} color={colors.prGoldBorder} />
                      </View>
                    ))}
                  </Collapsible>
                </>
              )}
            </View>
          )}

          {/* Muscle diagram */}
          {muscleCounts.length > 0 && (
            <View style={styles.diagramCard}>
              <Text style={styles.diagramLabel}>Muscles Targeted</Text>
              <MuscleSetBreakdown counts={muscleCounts} logged />
            </View>
          )}

          <Text style={styles.exercisesLabel}>Exercises</Text>
        </View>
      }
      renderItem={({ item: exercise, index }) => {
        const isCardio = exercise.exercise_type === 'cardio';
        const superset = supersetPos[index];
        const joined = !!superset && superset.position < superset.size;
        const cardStyle = [styles.exerciseCard, superset && styles.supersetCard, joined && styles.supersetJoined];
        const nameRow = (
          <View style={styles.exNameRow}>
            {superset && (
              <Text
                style={[styles.supersetChip, { backgroundColor: colors.accent, color: colors.accentText }]}
                accessibilityLabel={`Superset ${superset.letter}, exercise ${superset.position} of ${superset.size}`}
              >
                {superset.label}
              </Text>
            )}
            <Text style={[styles.exerciseName, { flexShrink: 1 }]}>{exercise.name}</Text>
          </View>
        );

        if (isCardio) {
          const bodyKg = user?.bodyweight
            ? (user.weight_unit === 'kg' ? user.bodyweight : user.bodyweight / 2.205)
            : 70;
          const totalDur = exercise.sets.reduce((s, b) => s + (Number(b.cardio_duration) || 0), 0);
          const totalDistKm = exercise.sets.reduce((s, b) => {
            const d = Number(b.distance) || 0;
            return s + toKm(d, b.distance_unit === 'mi' ? 'mi' : 'km');
          }, 0);
          const speedKmH = totalDur > 0 && totalDistKm > 0 ? totalDistKm / (totalDur / 60) : undefined;
          const climbedM = exercise.sets.reduce((t, b) => t + (Number(b.elevation_gain) || 0), 0);
          const kcal = estimateCalories(exercise.name, totalDur, bodyKg, speedKmH, climbedM);
          const cycling = isCycling(exercise.name);

          // Segments, so a pause or a stretch with no GPS isn't drawn as a straight line
          const routeSegments = thinSegments(decodeRouteSegments(exercise));
          const routePoints = routeSegments.flat();

          const region = routePoints.length > 0 ? (() => {
            const lats = routePoints.map(c => c.latitude);
            const lngs = routePoints.map(c => c.longitude);
            const minLat = Math.min(...lats), maxLat = Math.max(...lats);
            const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
            return {
              latitude: (minLat + maxLat) / 2,
              longitude: (minLng + maxLng) / 2,
              latitudeDelta: Math.max(maxLat - minLat, 0.01) * 1.3,
              longitudeDelta: Math.max(maxLng - minLng, 0.01) * 1.3,
            };
          })() : null;

          return (
            <View style={styles.exerciseCard}>
              <Text style={styles.exerciseName}>{exercise.name}</Text>

              {MapView && Polyline && region && (
                <MapView
                  style={styles.routeMap}
                  region={region}
                  scrollEnabled={false}
                  zoomEnabled={false}
                  pitchEnabled={false}
                  rotateEnabled={false}
                >
                  {routeSegments.map((seg, i) => (
                    <Polyline
                      key={i}
                      coordinates={seg}
                      strokeColor={colors.accent}
                      strokeWidth={3}
                    />
                  ))}
                </MapView>
              )}

              {exercise.sets.map((s, i) => {
                const dur = Number(s.cardio_duration) || 0;
                const dist = Number(s.distance) || 0;
                const intensity = Number(s.intensity) || 0;
                const loggedUnit = s.distance_unit === 'mi' ? 'mi' : 'km';
                const durStr = dur > 0 ? fmtMinSec(dur) : null;
                const distStr = dist > 0
                  ? `${toDisplayDistance(toKm(dist, loggedUnit), distanceUnit).toFixed(2)} ${distanceUnit}`
                  : null;
                // intensity is a pace in the bout's own unit; shown as m:ss in the
                // user's, or for a ride as the speed it works out to
                const pace = intensity > 0
                  ? toDisplayPace(loggedUnit === 'mi' ? intensity / toKm(1, 'mi') : intensity, distanceUnit)
                  : 0;
                const paceStr = pace > 0
                  ? (cycling ? `${(60 / pace).toFixed(1)} ${speedLabel(distanceUnit)}` : `${fmtMinSec(pace)} /${distanceUnit}`)
                  : null;
                return (
                  <View key={i} style={styles.cardioBoutRow}>
                    <Text style={[styles.setNumText, { color: colors.textSecondary, width: 20 }]}>{i + 1}</Text>
                    <Text style={styles.cardioBoutText}>
                      {[durStr, distStr, paceStr].filter(Boolean).join(' · ') || '—'}
                    </Text>
                  </View>
                );
              })}

              <View style={styles.cardioSummaryBar}>
                <StreakFlame size={14} />
                <Text style={styles.cardioSummaryText}>
                  ~{kcal} kcal  ·  {totalDur.toFixed(0)} min  ·  {toDisplayDistance(totalDistKm, distanceUnit).toFixed(2)} {distanceUnit}
                </Text>
              </View>
            </View>
          );
        }

        if ((exercise.exercise_type ?? 'strength') === 'duration') {
          return (
            <View style={cardStyle}>
              {nameRow}
              {exercise.equipment ? (
                <Text style={styles.equipmentText}>{exercise.equipment}</Text>
              ) : null}
              {exercise.notes ? (
                <Text style={styles.exerciseNotes}>{exercise.notes}</Text>
              ) : null}
              {exercise.sets.map((s: any, i: number) => {
                const mins = Number(s.cardio_duration) || 0;
                const isHoldPr = (s.pr_types ?? []).includes('max_duration');
                return (
                  <View key={i} style={styles.cardioBoutRow}>
                    <Text style={[styles.setNumText, { color: colors.textSecondary, width: 20 }]}>{i + 1}</Text>
                    <Text style={[styles.cardioBoutText, isHoldPr && styles.prGoldText]}>
                      {mins > 0 ? `${fmtHold(mins)} hold` : '—'}
                    </Text>
                    {isHoldPr && <Ionicons name="trophy" size={14} color={colors.prGold} />}
                  </View>
                );
              })}
            </View>
          );
        }

        return (
          <View style={cardStyle}>
            {nameRow}
            {exercise.equipment ? (
              <Text style={styles.equipmentText}>{exercise.equipment}</Text>
            ) : null}
            {exercise.notes ? (
              <Text style={styles.exerciseNotes}>{exercise.notes}</Text>
            ) : null}

            {/* Column headers */}
            {(() => {
              const hasPr = exercise.sets.some(s => s.pr_types && s.pr_types.length > 0);
              return (
                <>
                  <View style={styles.setHeaderRow}>
                    <View style={styles.colBadge} />
                    <Text style={[styles.setHeaderCell, styles.colReps]}>Reps</Text>
                    <Text style={[styles.setHeaderCell, styles.colWeight]}>{weightUnit}</Text>
                    {hasPr && <View style={styles.colPr} />}
                  </View>

                  {exercise.sets.map((s, i) => {
                    const type = (s.set_type ?? 'N') as keyof typeof SET_TYPE_COLORS;
                    const tc = SET_TYPE_COLORS[type] ?? colors.textSecondary;
                    const prTypes = s.pr_types ?? [];

                    const isMaxWeight = prTypes.includes('max_weight');
                    const isRepPr = prTypes.includes('max_reps');
                    const isPr = isMaxWeight || isRepPr;

                    return (
                      <View key={i} style={styles.setRow}>
                        <View style={[styles.setNumBadge, styles.colBadge, { borderColor: tc }]}>
                          <Text style={[styles.setNumText, { color: tc }]}>{i + 1}</Text>
                          {type !== 'N' && <Text style={[styles.setTypeText, { color: tc }]}>{type}</Text>}
                        </View>
                        <Text style={[styles.setCellText, styles.colReps, isRepPr && styles.prGoldText]}>
                          {s.reps}
                        </Text>
                        <Text style={[styles.setCellText, styles.colWeight, isMaxWeight && styles.prGoldText]}>
                          {(parseFloat(s.weight ?? '0') || 0) === 0 ? 'BW' : s.weight}
                        </Text>
                        {hasPr && (
                          isPr
                            ? <Ionicons name="trophy" size={14} color={colors.prGold} style={styles.colPr} />
                            : <View style={styles.colPr} />
                        )}
                      </View>
                    );
                  })}
                </>
              );
            })()}
          </View>
        );
      }}
      ListEmptyComponent={
        <Text style={styles.emptyText}>No exercises recorded</Text>
      }
    />

    {/* Off-screen share card (captured by handleShare) */}
    {shareData && (
      <View
        ref={shareCardRef}
        style={{ position: 'absolute', left: -9999, top: -9999 }}
        collapsable={false}
      >
        {shareData.kind === 'cardio' ? (
          <CardioShareCard
            activityName={shareData.activityName}
            date={shareData.date}
            distance={shareData.distance}
            distanceUnit={shareData.distanceUnit}
            durationMin={shareData.durationMin}
            elevationM={shareData.elevationM}
            coords={shareData.coords}
            accentColor={colors.accentDark}
            cycling={shareData.cycling}
          />
        ) : (
          <WorkoutShareCard
            workoutName={workout.name}
            date={shareData.date}
            volumeText={totalVolume > 0 ? exactVolume : null}
            totalSets={shareData.setCount}
            totalReps={shareData.totalReps}
            duration={workout.duration ?? null}
            holdMinutes={shareData.holdMinutes}
            weightUnit={weightUnit}
            exercises={shareData.exercises}
            prs={shareData.prs}
            accentColor={colors.accentDark}
          />
        )}
      </View>
    )}

    <Modal
      visible={templateModal.visible}
      transparent
      animationType="fade"
      onRequestClose={cancelTemplate}
      onDismiss={runAfterTemplateModal}
    >
      <KeyboardAvoidingView
        style={styles.modalBackdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>Save as Template</Text>
          <TextInput
            style={[styles.modalInput, !!templateModal.error && { borderColor: colors.danger }]}
            value={templateModal.name}
            onChangeText={v => setTemplateModal(m => ({ ...m, name: v, error: undefined }))}
            placeholder="Template name"
            placeholderTextColor={colors.placeholder}
            autoFocus
            returnKeyType="done"
            accessibilityLabel="Template name"
          />
          <FieldError message={templateModal.error} />
          {templateModal.excluded > 0 && (
            <Text style={styles.modalWarning}>
              {templateModal.excluded} exercise{templateModal.excluded > 1 ? 's' : ''} not from the library will be excluded.
            </Text>
          )}
          <View style={styles.modalBtns}>
            <TouchableOpacity
              style={styles.modalCancelBtn}
              onPress={cancelTemplate}
              disabled={savingTemplate}
            >
              <Text style={styles.modalCancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalSaveBtn, savingTemplate && { opacity: 0.6 }]}
              onPress={doSaveTemplate}
              disabled={savingTemplate}
            >
              <Text style={styles.modalSaveText}>{savingTemplate ? 'Saving…' : 'Save'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  </>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },

  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  title: {
    flex: 1,
    fontSize: typography.fontSize.xl,
    fontWeight: '700',
    color: colors.textPrimary,
    marginRight: spacing.sm,
  },
  menuBtn: { padding: spacing.xs },
  backBtn: { padding: spacing.xs, marginRight: spacing.xs },

  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  metaText: { fontSize: typography.fontSize.sm, color: colors.textSecondary },

  notes: {
    fontSize: typography.fontSize.sm,
    color: colors.textSecondary,
    fontStyle: 'italic',
    marginBottom: spacing.md,
  },

  summaryCard: {
    backgroundColor: colors.surface,
    borderRadius: spacing.sm,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  summaryRow: { flexDirection: 'row' },
  summaryRowDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginHorizontal: spacing.md,
    marginVertical: spacing.sm,
  },
  summaryItem: { flex: 1, alignItems: 'center' },
  hrValueRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  summaryValue: { fontSize: typography.fontSize.lg, fontWeight: '700', color: colors.textPrimary },
  summaryLabel: { fontSize: typography.fontSize.xs, color: colors.textSecondary, marginTop: 2, textAlign: 'center' },
  summaryDivider: { width: 1, backgroundColor: colors.border, marginVertical: spacing.xs },

  exerciseCard: {
    backgroundColor: colors.surface,
    borderRadius: spacing.sm,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  // A superset's cards share an accent rail and sit close together
  supersetCard: { borderLeftWidth: 4, borderLeftColor: colors.accent },
  supersetJoined: { marginBottom: 2 },
  exNameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  supersetChip: {
    fontSize: typography.fontSize.xs, fontWeight: '700', borderRadius: radius.sm,
    paddingHorizontal: 6, paddingVertical: 1, overflow: 'hidden', marginBottom: 2,
  },
  exerciseName: {
    fontSize: typography.fontSize.md,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  exerciseNotes: {
    fontSize: typography.fontSize.sm,
    color: colors.textSecondary,
    fontStyle: 'italic',
    marginBottom: spacing.xs,
  },
  equipmentText: {
    fontSize: 12,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },

  setHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  setHeaderCell: {
    fontSize: typography.fontSize.xs,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    textAlign: 'center',
  },

  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  colBadge: { width: 36, marginRight: spacing.sm },
  colReps: { flex: 1, textAlign: 'center' },
  colWeight: { flex: 1, textAlign: 'center' },
  colPr: { width: 24, alignItems: 'center' },
  prGoldText: { color: colors.prGold, fontWeight: '700' },

  setNumBadge: {
    borderWidth: 1.5,
    borderRadius: 6,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  setNumText: { fontSize: 13, fontWeight: '700', lineHeight: 15 },
  setTypeText: { fontSize: 10, fontWeight: '600', lineHeight: 11 },

  setCellText: {
    fontSize: typography.fontSize.md,
    fontWeight: '600',
    color: colors.textPrimary,
    textAlign: 'center',
  },

  emptyText: {
    textAlign: 'center',
    color: colors.textSecondary,
    marginTop: spacing.lg,
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: spacing.md,
    padding: spacing.lg,
  },
  modalTitle: {
    fontSize: typography.fontSize.md,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  modalInput: {
    backgroundColor: colors.background,
    borderRadius: spacing.xs,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: typography.fontSize.md,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  modalWarning: {
    fontSize: typography.fontSize.sm,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  modalBtns: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: typography.fontSize.md,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  modalSaveBtn: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: spacing.xs,
    backgroundColor: colors.accent,
    alignItems: 'center',
  },
  modalSaveText: {
    fontSize: typography.fontSize.md,
    color: colors.accentText,
    fontWeight: '600',
  },

  diagramCard: {
    backgroundColor: colors.surface,
    borderRadius: spacing.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
    alignItems: 'center',
    gap: spacing.sm,
  },
  diagramLabel: {
    fontSize: typography.fontSize.sm,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    alignSelf: 'flex-start',
  },
  prSection: { paddingHorizontal: spacing.md, marginBottom: spacing.md },
  // Gold outline on a surface fill, matching WorkoutLog's PR banner and the
  // PR Dashboard box — not the old filled-gold blocks.
  prHeader: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.prGoldBorder,
    borderRadius: 10, padding: 12, marginBottom: spacing.xs,
  },
  prHeaderText: { fontSize: typography.fontSize.sm, fontWeight: '700', color: colors.prGold, flex: 1 },
  prTextCol: { flex: 1 },
  prValuesText: { fontSize: typography.fontSize.xs, color: colors.textSecondary, marginTop: 2 },
  prRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.prGoldBorder + '66',
    borderRadius: 10, padding: 12, marginTop: spacing.xs,
  },
  prRowText: { fontSize: typography.fontSize.sm, fontWeight: '500', color: colors.textPrimary, flex: 1 },
  exercisesLabel: {
    fontSize: typography.fontSize.sm,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: spacing.sm,
  },

  routeMap: {
    height: 200,
    borderRadius: spacing.sm,
    marginBottom: spacing.sm,
    overflow: 'hidden',
  },
  cardioBoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  cardioBoutText: {
    flex: 1,
    fontSize: typography.fontSize.sm,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  cardioSummaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  cardioSummaryText: {
    fontSize: typography.fontSize.sm,
    color: colors.textSecondary,
    fontWeight: '500',
  },
});
