import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Alert, TouchableOpacity,
  Platform, Vibration, ScrollView,
  Keyboard, Modal, Dimensions,
  Animated, AppState, FlatList, ActivityIndicator, TextInput, BackHandler,
} from 'react-native';
import {
  scheduleRestTimerAlert,
  cancelRestTimerAlert,
  postLiveWorkoutNotification,
  cancelLiveWorkoutNotification,
} from '../utils/notifications';
import NetInfo from '@react-native-community/netinfo';
import Reanimated from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { enqueueWorkout } from '../utils/offlineQueue';
import { loadExerciseList } from '../utils/exerciseCache';
import { showToast } from '../utils/toast';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LIVE_WORKOUT_NOTIF_KEY, REST_ALERTS_KEY } from '../constants/storageKeys';
import { useAuth } from '../context/AuthContext';
import { usePurchase } from '../context/PurchaseContext';
import { SAVE_TIMEOUT_MS, apiFetch, isNetworkError } from '../utils/api';
import { newClientId } from '../utils/clientId';
import { toLocalDateStr } from '../utils/date';
import { useTheme } from '../context/ThemeContext';
import { spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import ExerciseListModal from '../components/ExerciseList';
import NewExerciseForm from '../components/NewExerciseForm';
import { PrefillWorkoutData } from './WorkoutDetails';
import { muscleGroups } from '../constants/muscleGroups';
import { useWorkoutSession, sessionElapsedSeconds } from '../context/WorkoutSessionContext';
import { exercisePrSummary, nearPrHint, type PrRow } from '../utils/prFormat';
import { buildTemplatePrefill, parseProgramming, type TemplateExercise } from '../utils/templatePrefill';
import { muscleSetCounts, sameMuscleCounts, type MuscleSetCount } from '../utils/muscleSetCounts';
import { endLiveActivity, isLiveActivityActive, startOrUpdateLiveActivity } from '../utils/liveActivity';
import { currentExerciseName, liveActivityProps, nextSetLines, type LiveRest } from '../utils/liveActivityProps';

import {
  REST_TIMER_KEY,
  SUPERSET_REST_KEY,
  AUTO_REST_KEY,
  VIBRATE_KEY,
  PLATE_CALC_KEY,
  REPEAT_LAST_SET_KEY,
  PREFILL_PREVIOUS_KEY,
  RPE_KEY,
  WORKOUT_BACKUP_KEY,
  TIMER_CHECKPOINT_KEY,
  RPE_LABELS,
  SET_TYPES,
  type SetType,
  type WorkoutSet,
  type PreviousSet,
  type ExerciseEntry,
  makeUid,
  fmtElapsed,
  isBodyweight,
  isDuration,
  makeInitialSet,
  fmtPrevBout,
  prevBoutFields,
  usesBodyweightForVolume,
  bodyweightLoadFactor,
  SET_TYPE_NAMES,
} from './workout/types';
import WorkoutHeader from './workout/WorkoutHeader';
import ExerciseBlock from './workout/ExerciseBlock';
import SwapExerciseModal from './workout/SwapExerciseModal';
import SupersetPickerModal from './workout/SupersetPickerModal';
import { defaultSteps, loadWeightSteps, stepFor, type WeightSteps } from '../utils/weightSteps';
import NextTargetModal, { targetFor } from './workout/NextTargetModal';
import DraggableList, { useDragScroll } from './DraggableList';
import { animateNextLayout, animateNextRowChange } from '../utils/layoutAnimation';
import ExerciseReorderRow, { EXERCISE_REORDER_ROW_HEIGHT, exerciseReorderRowLabel } from './workout/ExerciseReorderRow';
import RestTimer from './workout/RestTimer';
import PlateCalculatorModal from './PlateCalculatorModal';
import UndoBar from './UndoBar';
import { syncFinishedWorkout } from '../utils/healthSync';
import type { NewAchievement } from '../utils/achievements';
import { normalizeSupersets, restoreExercise, pairExercises, removeFromSuperset, supersetPositions, completesRound, nextInRound, canJoinSuperset, logOrder, reorderExercises, supersetBlock } from '../utils/supersets';

type EditableSetField = 'reps' | 'weight';


// Header buttons are 60pt wide but only icon-tall; growing them to 44pt would
// push the header down, so the extra height is tap area only.
const HEADER_HIT_SLOP = { top: 10, bottom: 10 };

// A prefill (template, routine day, or a logged workout for Edit / Perform
// Again) as editable entries
const supersetEdge = (pos: { position: number; size: number } | null | undefined) =>
  !pos ? undefined : pos.position === 1 ? 'first' as const : pos.position === pos.size ? 'last' as const : 'middle' as const;

const prefillToEntries = (prefill: PrefillWorkoutData): ExerciseEntry[] =>
  prefill.exercises.map((ex: any) => ({
    uid: makeUid(),
    id: ex.id,
    exercise_template_id: ex.exercise_template_id,
    exercise_type: ex.exercise_type,
    name: ex.name,
    muscle_group: ex.muscle_group,
    primary_muscles: ex.primary_muscles,
    equipment: ex.equipment,
    image_url: ex.image_url,
    bodyweight_load_factor: ex.bodyweight_load_factor,
    notes: ex.notes ?? undefined,
    superset_group: ex.superset_group ?? null,
    sets: ex.sets.map((s: any) => ({
      uid: makeUid(),
      id: s.id,
      reps: String(s.reps ?? ''),
      weight: isBodyweight(ex) ? '0' : String(s.weight ?? ''),
      set_type: s.set_type ?? 'N',
      rpe: s.rpe != null ? String(s.rpe) : '',
      // Duration exercises edit in seconds; the API stores minutes
      cardio_duration: s.cardio_duration != null
        ? (ex.exercise_type === 'duration'
            ? String(Math.round(parseFloat(String(s.cardio_duration)) * 60))
            : String(s.cardio_duration))
        : '',
      distance: s.distance != null ? String(s.distance) : '',
      distance_unit: s.distance_unit ?? 'km',
      intensity: s.intensity != null ? String(s.intensity) : '',
    })),
  }));

// Has the data toggleSetDone requires before a set can be checked off
const isSetFilled = (ex: ExerciseEntry, s: WorkoutSet) =>
  ex.exercise_type === 'cardio'
    ? parseFloat(s.cardio_duration ?? '') > 0 || parseFloat(s.distance ?? '') > 0
    : isDuration(ex)
    ? parseFloat(s.cardio_duration ?? '') > 0
    : !!s.reps.trim() && (isBodyweight(ex) || !!s.weight.trim());

type Props = {
  prefill?: PrefillWorkoutData;
  editMode?: boolean;
  workoutId?: number;
  /** `summary` is for a new workout only; `newAchievements` is what either save earned */
  onSubmit?: (workoutId?: number, summary?: { workoutName: string; prs: any[]; totalVolume: number; totalReps: number; totalSets: number; muscles: string[]; isFirstWorkout: boolean; isBestVolume: boolean; isBestReps: boolean; newAchievements: NewAchievement[] }, newAchievements?: NewAchievement[]) => void;
  onCancel?: () => void;
  onViewExerciseHistory?: (
    exerciseName: string,
    exerciseTemplateId?: number,
    meta?: { muscleGroup?: string; equipment?: string; imageUrl?: string },
  ) => void;
};

export default function WorkoutLog({ prefill, editMode, workoutId, onSubmit, onCancel, onViewExerciseHistory }: Props) {
  const { user } = useAuth();
  const { isPremium } = usePurchase();
  const uid = user?.id;
  const restTimerKey       = `${REST_TIMER_KEY}_${uid}`;
  const autoRestKey        = `${AUTO_REST_KEY}_${uid}`;
  const supersetRestKey    = `${SUPERSET_REST_KEY}_${uid}`;
  const vibrateKey         = `${VIBRATE_KEY}_${uid}`;
  const rpeKey             = `${RPE_KEY}_${uid}`;
  const plateCalcKey       = `${PLATE_CALC_KEY}_${uid}`;
  const repeatLastSetKey   = `${REPEAT_LAST_SET_KEY}_${uid}`;
  const prefillPreviousKey = `${PREFILL_PREVIOUS_KEY}_${uid}`;
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const SET_TYPE_COLORS = useMemo<Record<SetType, string>>(() => ({
    N: colors.textSecondary,
    W: colors.warmup,
    D: colors.dropset,
    F: colors.danger,
  }), [colors]);
  const weightUnit = user?.weight_unit === 'kg' ? 'kg' : 'lbs';
  const insets = useSafeAreaInsets();
  const { session, saveSession, clearSession, setWorkoutOpen } = useWorkoutSession();
  // This workout's id for the server's duplicate check (Workout.client_id).
  // Carried through a minimize and the crash backup: a save that failed after
  // reaching the server must not get a new id when retried after a resume.
  const [clientId, setClientId] = useState(newClientId);

  const [workoutName, setWorkoutName] = useState('');
  const [nameError, setNameError] = useState('');
  // Stable, so the memoized header doesn't re-render on every keystroke elsewhere
  const onWorkoutNameChange = useCallback((v: string) => {
    setWorkoutName(v);
    setNameError('');
  }, []);
  const [notes, setNotes] = useState('');
  // Edits aren't queued offline (a delayed PATCH can overwrite newer changes),
  // so tell the user up front instead of only failing when they tap Update.
  const [isOffline, setIsOffline] = useState(false);
  useEffect(() => {
    if (!editMode) return;
    return NetInfo.addEventListener(state => {
      setIsOffline(state.isConnected === false || state.isInternetReachable === false);
    });
  }, [editMode]);
  const [exercises, setExercises] = useState<ExerciseEntry[]>([]);
  // Lets stable (useCallback'd) handlers read the latest exercises without
  // depending on `exercises` itself — depending on it would recreate the
  // handler (and blow the memoization of every ExerciseBlock) on every
  // keystroke, since exercises changes on every keystroke.
  const exercisesRef = useRef(exercises);
  exercisesRef.current = exercises;
  // `exercises` changes on every keystroke but the counts only when a set is
  // added, removed, retyped or checked off: keeping the previous array while
  // they match is what lets the memo'd WorkoutHeader skip those renders.
  const muscleCountsRef = useRef<MuscleSetCount[]>([]);
  const muscleCounts = useMemo(() => {
    const next = muscleSetCounts(exercises);
    if (!sameMuscleCounts(next, muscleCountsRef.current)) muscleCountsRef.current = next;
    return muscleCountsRef.current;
  }, [exercises]);
  // Computed here (not inside WorkoutHeader) so WorkoutHeader can be
  // React.memo'd on primitive totals instead of needing the whole
  // `exercises` array (which gets a new reference on every keystroke).
  const workoutTotals = useMemo(() => {
    const bw = user?.bodyweight ?? null;
    let volume = 0;
    let sets = 0;
    for (const ex of exercises) {
      const addsBodyweight = usesBodyweightForVolume(ex) && bw != null;
      const bwContribution = addsBodyweight ? bw! * bodyweightLoadFactor(ex) : 0;
      sets += ex.sets.length;
      for (const set of ex.sets) {
        // Prefilled-but-unlogged sets aren't volume yet, or a workout would open
        // showing last session's total.
        if (!set.done) continue;
        const r = parseFloat(set.reps);
        const w = parseFloat(set.weight);
        if (isNaN(r) || isNaN(w)) continue;
        volume += r * (w + bwContribution);
      }
    }
    return { totalVolume: volume, totalSets: sets };
  }, [exercises, user?.bodyweight]);
  const [autoFocusNoteIdx, setAutoFocusNoteIdx] = useState<number | null>(null);
  const [selectedDate, setSelectedDate] = useState(new Date());

  const [timerPaused, setTimerPaused] = useState(false);
  const [timerResets, setTimerResets] = useState(0);
  // startRef = wall-clock moment the current segment began; baseRef = seconds accumulated before this segment.
  // elapsed = baseRef + (now - startRef), so the timer survives minimize/resume without resetting.
  // Not state: the header's clock ticks on its own, so the log doesn't re-render every second.
  const startRef = useRef<Date>(new Date());
  const baseRef = useRef(0);

  const [defaultRest, setDefaultRest] = useState(90);
  const [restActive, setRestActive] = useState(false);
  const [restPaused, setRestPaused] = useState(false);
  const [restTotal, setRestTotal] = useState(90);
  // The countdown itself ticks inside RestTimer, from these: the wall-clock
  // finish while running, the seconds left while paused. Holding the
  // per-second count here re-rendered the whole log every second of a rest.
  const [restEndsAt, setRestEndsAt] = useState<number | null>(null);
  const [restPausedLeft, setRestPausedLeft] = useState(0);
  // Fires once, at the finish, for the alert and to close the timer
  const restRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Bumped whenever the rest timer's finish time changes without restActive or
  // restPaused flipping (restart, adjust), so the Live Activity gets the new time
  const [liveTick, setLiveTick] = useState(0);

  const [autoStartRest, setAutoStartRest] = useState(false);
  const [supersetRest, setSupersetRest] = useState(0);
  const [vibrateOnComplete, setVibrateOnComplete] = useState(true);
  const [showRpe, setShowRpe] = useState(false);
  const [showPlateCalc, setShowPlateCalc] = useState(true);
  const [repeatLastSet, setRepeatLastSet] = useState(false);
  const [prefillPreviousSets, setPrefillPreviousSets] = useState(true);
  const [focusedInput, setFocusedInput] = useState<{ exIdx: number; setIdx: number; field: 'reps' | 'weight' } | null>(null);
  // Live TextInput refs keyed `${exIdx}:${setIdx}:${field}` — lets the
  // keyboard toolbar's Next button move focus between set inputs
  const inputRefs = useRef<Map<string, TextInput | null>>(new Map());
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  // How far the keyboard overlaps THIS view (screen coords) — the toolbar's `bottom`
  const [kbOverlap, setKbOverlap] = useState(0);
  const rootViewRef = useRef<View>(null);
  const rootBottomRef = useRef(0);
  const [rpePickerTarget, setRpePickerTarget]     = useState<{ exIdx: number; setIdx: number } | null>(null);
  const [setTypePickerTarget, setSetTypePickerTarget] = useState<{ exIdx: number; setIdx: number } | null>(null);
  const [plateCalcTarget, setPlateCalcTarget]     = useState<{ exIdx: number; setIdx: number } | null>(null);
  // Keep refs in sync with state so AppState/setInterval closures always read current values.
  const vibrateRef = useRef(true);
  vibrateRef.current = vibrateOnComplete;
  // Read inside async IIFEs below (last-session enrichment) instead of the
  // state directly — those closures are created before the AsyncStorage
  // settings load resolves, so the state value they'd otherwise capture can
  // be stale by the time the awaited fetch actually applies it.
  const prefillPreviousRef = useRef(true);
  prefillPreviousRef.current = prefillPreviousSets;
  const timerPausedRef = useRef(false);
  timerPausedRef.current = timerPaused;

  // Current max-weight PR per exercise template, fetched once on open —
  // powers the near-PR hint under the focused set row
  const [maxWeightPrs, setMaxWeightPrs] = useState<Record<number, number>>({});
  // GET /api/personal-records, requested once: the near-PR hint and each added
  // exercise's PRs both read it, instead of a request per exercise. Kept as the
  // promise so an exercise added before it lands waits for it. null = it failed.
  const allPrsRef = useRef<Promise<PrRow[] | null> | null>(null);
  const loadAllPrs = () => {
    if (!allPrsRef.current) {
      allPrsRef.current = apiFetch('/api/personal-records')
        .then(res => (res.ok ? res.json() : null))
        .catch(() => null);
    }
    return allPrsRef.current;
  };

  const [prBanner, setPrBanner] = useState<{ name: string; type: string } | null>(null);
  const prAnim = useRef(new Animated.Value(0)).current;
  const prTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputFocusedRef = useRef(false);
  const listRef = useRef<FlatList<ExerciseEntry>>(null);
  const scrollOffsetRef = useRef(0);
  const kbScreenYRef = useRef<number | null>(null);
  // Pending keyboard scroll/clear callbacks, cancelled on unmount so none
  // fires after the log is gone (in Jest, after the test file's teardown)
  const kbScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const kbScrollFrameRef = useRef<number | null>(null);
  const kbHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // automaticallyAdjustKeyboardInsets adds scroll space but doesn't reliably
  // scroll the focused input into view on the New Architecture — do it manually
  const scrollFocusedInputAboveKeyboard = (kbTop: number) => {
    const input: any = (TextInput as any).State?.currentlyFocusedInput?.();
    if (!input?.measureInWindow) return;
    input.measureInWindow((_x: number, y: number, _w: number, h: number) => {
      const clearance = 56 + spacing.md; // floating +/- toolbar sits above the keyboard
      const overshoot = y + h + clearance - kbTop;
      if (overshoot > 0) {
        listRef.current?.scrollToOffset({
          offset: scrollOffsetRef.current + overshoot,
          animated: true,
        });
      }
    });
  };

  const [exerciseList, setExerciseList] = useState<{ id: number; name: string; muscle_group: string; equipment?: string; image_url?: string; exercise_type?: string; is_custom?: boolean }[]>([]);
  const [recentExercises, setRecentExercises] = useState<{ name: string; exercise_template_id: number | null }[]>([]);
  const [templates, setTemplates] = useState<{ id: number; name: string; programming_json?: string | null; exercises: TemplateExercise[] }[]>([]);
  const [exerciseModalVisible, setExerciseModalVisible] = useState(false);
  const [newExerciseFormVisible, setNewExerciseFormVisible] = useState(false);
  const [replacingExIndex, setReplacingExIndex] = useState<number | null>(null);
  // The exercise whose alternatives are showing (Premium's swap list)
  const [swapExIndex, setSwapExIndex] = useState<number | null>(null);
  // The exercise whose "Superset With..." sheet is open
  const [supersetAnchorIdx, setSupersetAnchorIdx] = useState<number | null>(null);
  // The exercise whose next-session target is showing (Premium)
  const [targetExIndex, setTargetExIndex] = useState<number | null>(null);

  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  // Which exercise's 3-dot menu is open. menuRendered lags openMenuIdx by
  // one animation — the Modal has to stay mounted a beat longer than
  // "closed" so the close animation has something to play against.
  const [openMenuIdx, setOpenMenuIdx] = useState<number | null>(null);
  // top is just under the 3-dot button and anchorY the button's own y; the menu's real top is worked out at render, once its height is known
  const [menuPosition, setMenuPosition] = useState<{ top: number; right: number; anchorY: number }>({ top: 0, right: 0, anchorY: 0 });
  const [menuHeight, setMenuHeight] = useState(0);
  const [menuRendered, setMenuRendered] = useState(false);
  // Which exercise the menu belongs to, for rendering — mirrors openMenuIdx
  // but holds its last value through the close animation, since openMenuIdx
  // itself goes null immediately (before the fade-out has played).
  const [renderedMenuIdx, setRenderedMenuIdx] = useState<number | null>(null);
  const exMenuAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (openMenuIdx !== null) {
      setRenderedMenuIdx(openMenuIdx);
      setMenuRendered(true);
      motionSpring(exMenuAnim, { toValue: 1, useNativeDriver: true, tension: 200, friction: 16 }).start();
    } else {
      motionTiming(exMenuAnim, { toValue: 0, duration: 120, useNativeDriver: true }).start();
      // Unmount on a timer, not the animation's completion callback — a
      // native-driver animation interrupted by a background/foreground can
      // resolve with finished:false, which would leave this Modal (and its
      // full-screen backdrop) mounted forever and swallow every tap.
      const t = setTimeout(() => { setMenuRendered(false); setRenderedMenuIdx(null); }, 160);
      return () => clearTimeout(t);
    }
  }, [openMenuIdx, exMenuAnim]);

  // Work queued to run only once the menu Modal's native view controller is
  // really gone. Presenting a second Modal (or an Alert) while iOS is still
  // dismissing the first makes UIKit drop the new presentation *and* can
  // strand the dismissing transparent modal on screen, where it silently eats
  // every tap — the whole workout goes unresponsive until the app is killed.
  // A timer can't tell us when the dismissal finished; onDismiss can.
  const afterMenuDismissRef = useRef<(() => void) | null>(null);
  const runAfterMenuDismiss = useCallback(() => {
    const queued = afterMenuDismissRef.current;
    afterMenuDismissRef.current = null;
    queued?.();
  }, []);
  const queueAfterMenuDismiss = useCallback((fn: () => void) => {
    afterMenuDismissRef.current = fn;
    setOpenMenuIdx(null);
  }, []);
  // onDismiss is iOS-only, so Android runs the queued work off the unmount
  // instead. The extra frame also covers the case where the menu Modal was
  // never mounted to begin with (nothing to wait for).
  useEffect(() => {
    if (menuRendered || Platform.OS === 'ios') return;
    runAfterMenuDismiss();
  }, [menuRendered, runAfterMenuDismiss]);
  // Safety net: if onDismiss never arrives the queued action would be stranded
  // and, worse, replacingExIndex would stay set and turn the next "Add
  // Exercise" into a silent replace. 500ms is far past any dismissal of an
  // animationType="none" modal, so running it here can't recreate the race.
  useEffect(() => {
    if (menuRendered || Platform.OS !== 'ios') return;
    const t = setTimeout(runAfterMenuDismiss, 500);
    return () => clearTimeout(t);
  }, [menuRendered, runAfterMenuDismiss]);
  // Reorder Mode — a compact drag-to-reorder view swapped in for the normal
  // set-editing list, since ExerciseBlock rows are variable-height (set
  // count, notes, RPE) and DraggableList needs a uniform row height to do
  // its drag-slot math.
  const [reorderMode, setReorderMode] = useState(false);
  const [reorderDragging, setReorderDragging] = useState(false);
  const reorderScroll = useDragScroll();
  // Order and superset keys on entering, for Cancel. Only those two: nothing
  // else can change behind the overlay, but an async merge (history, images)
  // landing meanwhile must not be rolled back with them.
  const reorderSnapshot = useRef<{ uid: string; superset_group?: number | null }[]>([]);
  // The exercise whose menu opened reorder mode: outlined, and scrolled into
  // view once the overlay's scroll view has measured itself
  const [reorderFocus, setReorderFocus] = useState<string | null>(null);
  const pendingReorderScroll = useRef<string | null>(null);
  const reorderViewSize = useRef({ height: 0, content: 0 });
  const enterReorderMode = useCallback(() => {
    reorderSnapshot.current = exercisesRef.current.map(e => ({ uid: e.uid, superset_group: e.superset_group }));
    setReorderFocus(null);
    pendingReorderScroll.current = null;
    reorderViewSize.current = { height: 0, content: 0 };
    setReorderMode(true);
  }, []);
  const reorderFrom = (exIndex: number) => {
    const uid = exercises[exIndex]?.uid ?? null;
    enterReorderMode();
    setReorderFocus(uid);
    pendingReorderScroll.current = uid;
    setOpenMenuIdx(null);
  };
  const scrollToReorderFocus = () => {
    const uid = pendingReorderScroll.current;
    const { height, content } = reorderViewSize.current;
    if (!uid || !height || !content) return;
    pendingReorderScroll.current = null;
    const index = exercisesRef.current.findIndex(e => e.uid === uid);
    if (index < 0) return;
    const rowTop = spacing.md + index * (EXERCISE_REORDER_ROW_HEIGHT + spacing.sm);
    const centred = rowTop - (height - EXERCISE_REORDER_ROW_HEIGHT) / 2;
    reorderScroll.ref.current?.scrollTo({ y: Math.max(0, Math.min(content - height, centred)), animated: false });
  };
  const cancelReorder = () => {
    const snap = reorderSnapshot.current;
    setExercises(prev => {
      const byUid = new Map(prev.map(e => [e.uid, e]));
      const restored = snap.flatMap(s => {
        const ex = byUid.get(s.uid);
        return ex ? [{ ...ex, superset_group: s.superset_group }] : [];
      });
      return [...restored, ...prev.filter(e => !snap.some(s => s.uid === e.uid))];
    });
    setReorderMode(false);
  };
  // Android back closes the overlay and keeps the new order, as Done does;
  // without this it would close the workout screen underneath
  useEffect(() => {
    if (!reorderMode) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setReorderMode(false); return true; });
    return () => sub.remove();
  }, [reorderMode]);

  useEffect(() => {
    setWorkoutOpen(true);
    return () => {
      setWorkoutOpen(false);
      // Deliberately NOT clearing WORKOUT_BACKUP_KEY here — every legitimate
      // "this workout is done" path (submit, offline save, discard) already
      // clears it at its own point of completion. Clearing it unconditionally
      // on every unmount meant an involuntary teardown (e.g. a forced logout
      // from a failed token refresh) wiped the one crash-recovery copy of an
      // in-progress workout moments before it was needed.
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(restTimerKey),
      AsyncStorage.getItem(autoRestKey),
      AsyncStorage.getItem(vibrateKey),
      AsyncStorage.getItem(rpeKey),
      AsyncStorage.getItem(plateCalcKey),
      AsyncStorage.getItem(repeatLastSetKey),
      AsyncStorage.getItem(prefillPreviousKey),
      AsyncStorage.getItem(supersetRestKey),
    ]).then(([timerVal, autoRestVal, vibrateVal, rpeVal, plateCalcVal, repeatVal, prefillPrevVal, supersetRestVal]) => {
      const between = supersetRestVal ? parseInt(supersetRestVal, 10) : 0;
      if (between > 0) setSupersetRest(between);
      const n = timerVal ? parseInt(timerVal, 10) : NaN;
      if (!isNaN(n)) { setDefaultRest(n); setRestTotal(n); }
      if (autoRestVal !== null) setAutoStartRest(autoRestVal === 'true');
      if (vibrateVal !== null) setVibrateOnComplete(vibrateVal !== 'false');
      if (rpeVal !== null) setShowRpe(rpeVal === 'true');
      if (plateCalcVal !== null) setShowPlateCalc(plateCalcVal !== 'false');
      if (repeatVal !== null) setRepeatLastSet(repeatVal === 'true');
      if (prefillPrevVal !== null) setPrefillPreviousSets(prefillPrevVal !== 'false');
    });
  }, []);

  // Keep refs in sync so the AppState closure always reads current values.
  const notesRef        = useRef(notes);
  notesRef.current      = notes;
  const selectedDateRef        = useRef(selectedDate);
  selectedDateRef.current      = selectedDate;

  const restoreTimerCheckpoint = async () => {
    try {
      const raw = await AsyncStorage.getItem(TIMER_CHECKPOINT_KEY);
      if (!raw) return;
      const cp = JSON.parse(raw) as { base: number; savedAt: number; paused: boolean };
      if (cp.paused) {
        baseRef.current = cp.base;
        setTimerPaused(true);
      } else {
        baseRef.current = cp.base + Math.floor((Date.now() - cp.savedAt) / 1000);
        startRef.current = new Date();
      }
      await AsyncStorage.removeItem(TIMER_CHECKPOINT_KEY);
    } catch {}
  };

  // Restore from minimized session if no prefill
  useEffect(() => {
    if (!prefill && !editMode && session) {
      setWorkoutName(session.workoutName);
      setNotes(session.notes);
      setExercises(session.exercises as ExerciseEntry[]);
      setSelectedDate(session.selectedDate);
      // Add the time that passed while minimized to baseRef so the timer continues from where it left off.
      baseRef.current = sessionElapsedSeconds(session);
      startRef.current = new Date();
      if (session.timerPaused) setTimerPaused(true);
      if (session.clientId) setClientId(session.clientId);
      clearSession();
      AsyncStorage.removeItem(TIMER_CHECKPOINT_KEY);
      AsyncStorage.removeItem(WORKOUT_BACKUP_KEY);
    } else if (!prefill && !editMode && !session) {
      // App may have been killed while workout was open without minimizing.
      // Restore both the exercises backup and the timer checkpoint.
      (async () => {
        const raw = await AsyncStorage.getItem(WORKOUT_BACKUP_KEY);
        if (raw) {
          try {
            const backup = JSON.parse(raw);
            // Another account's: WorkoutSessionContext files it under theirs
            if (typeof backup.ownerId === 'number' && backup.ownerId !== uid) return;
            setWorkoutName(backup.workoutName ?? '');
            setNotes(backup.notes ?? '');
            setExercises((backup.exercises as ExerciseEntry[]) ?? []);
            const d = new Date(backup.selectedDate);
            if (!isNaN(d.getTime())) setSelectedDate(d);
            if (typeof backup.clientId === 'string') setClientId(backup.clientId);
          } catch {}
          await AsyncStorage.removeItem(WORKOUT_BACKUP_KEY);
        }
        restoreTimerCheckpoint();
      })();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // iOS gets the will-events so the bar appears before the keyboard
    // finishes animating; Android only emits the did-events.
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvt, e => {
      if (Platform.OS === 'ios') {
        // Pure screen-coordinate math: keyboard top vs this view's bottom.
        // Independent of navigators, tab bars, or KeyboardAvoidingView quirks.
        setKbOverlap(Math.max(0, rootBottomRef.current - e.endCoordinates.screenY));
      }
      kbScreenYRef.current = e.endCoordinates.screenY;
      // Wait a frame so the keyboard metrics and layout settle before measuring
      if (kbScrollFrameRef.current != null) cancelAnimationFrame(kbScrollFrameRef.current);
      kbScrollFrameRef.current = requestAnimationFrame(() => {
        kbScrollFrameRef.current = null;
        scrollFocusedInputAboveKeyboard(e.endCoordinates.screenY);
      });
      setKeyboardVisible(true);
    });
    const hide = Keyboard.addListener(hideEvt, () => {
      kbScreenYRef.current = null;
      setKeyboardVisible(false);
      // Delay so onFocus on the next input can fire first when switching inputs.
      // If an input gained focus within this window, inputFocusedRef will be true and we skip the clear.
      if (kbHideTimerRef.current) clearTimeout(kbHideTimerRef.current);
      kbHideTimerRef.current = setTimeout(() => {
        kbHideTimerRef.current = null;
        if (!inputFocusedRef.current) setFocusedInput(null);
      }, 50);
    });
    return () => {
      show.remove();
      hide.remove();
      if (kbScrollFrameRef.current != null) cancelAnimationFrame(kbScrollFrameRef.current);
      if (kbScrollTimerRef.current) clearTimeout(kbScrollTimerRef.current);
      if (kbHideTimerRef.current) clearTimeout(kbHideTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (editMode || timerPaused) return;
    startRef.current = new Date();
  }, [editMode, timerPaused]);

  const getElapsed = useCallback(() => {
    if (editMode) return 0;
    if (timerPausedRef.current) return baseRef.current;
    return baseRef.current + Math.floor((Date.now() - startRef.current.getTime()) / 1000);
  }, [editMode]);

  const resetTimer = useCallback(() => {
    baseRef.current = 0;
    startRef.current = new Date();
    setTimerPaused(false);
    setTimerResets(n => n + 1);
  }, []);

  const toggleTimer = useCallback(() => {
    if (timerPausedRef.current) {
      // Set now, not in the effect: the clock mounts and reads getElapsed before it runs
      startRef.current = new Date();
      setTimerPaused(false);
    } else {
      baseRef.current = baseRef.current + Math.floor((Date.now() - startRef.current.getTime()) / 1000);
      // Set now, not on the re-render: getElapsed would otherwise add the running segment twice
      timerPausedRef.current = true;
      setTimerPaused(true);
    }
  }, []);

  // Wall-clock finish time of the running rest timer (null = not running or
  // paused), mirrored from restEndsAt for handlers that must read it now. JS
  // timers are suspended while the app is backgrounded, so this is the source
  // of truth to resync from on foreground.
  const restEndsAtRef = useRef<number | null>(null);
  const setRestFinish = (endsAt: number | null) => {
    restEndsAtRef.current = endsAt;
    setRestEndsAt(endsAt);
  };
  const clearRestFinish = () => {
    if (restRef.current) clearTimeout(restRef.current);
    restRef.current = null;
  };
  // Seconds left right now, running or paused
  const restLeftNow = () => restEndsAtRef.current == null
    ? restPausedLeft
    : Math.max(0, Math.ceil((restEndsAtRef.current - Date.now()) / 1000));

  const endRest = () => {
    clearRestFinish();
    setRestFinish(null);
    setRestActive(false);
    setRestPaused(false);
  };

  // One timeout for the finish rather than a tick a second. The side effects
  // stay out of state updaters: React may run an updater during render (it did
  // on returning from the background), and the toast's setState there throws
  // "Cannot update a component while rendering a different component".
  const _armRestFinish = useCallback(() => {
    if (restRef.current) clearTimeout(restRef.current);
    const endsAt = restEndsAtRef.current;
    if (endsAt == null) return;
    restRef.current = setTimeout(() => {
      restRef.current = null;
      if (restEndsAtRef.current !== endsAt) return;
      // A timer can fire a little early; wait out the rest
      if (Date.now() < endsAt) { _armRestFinish(); return; }
      restEndsAtRef.current = null;
      setRestEndsAt(null);
      setRestActive(false);
      setRestPaused(false);
      if (vibrateRef.current) Vibration.vibrate([0, 300, 100, 300]);
      // Only reached while JS timers run, i.e. the app is foregrounded, where
      // the scheduled OS notification is suppressed
      showToast('Rest over. Time for your next set.');
    }, Math.max(0, endsAt - Date.now()));
  }, []);

  // JS timers freeze during app suspension: settle the rest from the
  // wall-clock finish time when the app returns to the foreground.
  const resyncRestTimer = () => {
    if (restEndsAtRef.current == null) return;
    if (restEndsAtRef.current <= Date.now()) {
      // Finished while backgrounded: the OS notification already alerted
      endRest();
    } else {
      _armRestFinish();
    }
  };

  const beginRest = useCallback(async (duration: number) => {
    setRestTotal(duration);
    setRestActive(true);
    setRestPaused(false);
    restEndsAtRef.current = Date.now() + duration * 1000;
    setRestEndsAt(restEndsAtRef.current);
    setLiveTick(t => t + 1);
    _armRestFinish();
    const alertsOff = await AsyncStorage.getItem(REST_ALERTS_KEY);
    if (alertsOff !== 'false') scheduleRestTimerAlert(duration);
  }, [_armRestFinish]);

  const startRest = useCallback(() => beginRest(defaultRest), [beginRest, defaultRest]);

  const pauseRest = () => {
    setRestPausedLeft(restLeftNow());
    clearRestFinish();
    setRestFinish(null);
    setRestPaused(true);
    // The OS alert would still fire at the original wall-clock time — cancel
    // while paused; resumeRest re-schedules from the frozen remaining.
    cancelRestTimerAlert();
  };

  const resumeRest = async () => {
    const left = restPausedLeft;
    setRestPaused(false);
    setRestFinish(Date.now() + left * 1000);
    setLiveTick(t => t + 1);
    _armRestFinish();
    const alertsOff = await AsyncStorage.getItem(REST_ALERTS_KEY);
    if (alertsOff !== 'false') scheduleRestTimerAlert(left);
  };

  const adjustRest = async (delta: number) => {
    const left = restLeftNow();
    const next = delta < 0 ? Math.max(5, left + delta) : left + delta;
    // Keep the ring's denominator in sync when time is added past the original
    // total, so progress never exceeds the full circle
    if (next > restTotal) setRestTotal(next);
    setLiveTick(t => t + 1);
    if (restPaused) {
      setRestPausedLeft(next);
      return;
    }
    setRestFinish(Date.now() + next * 1000);
    _armRestFinish();
    // Re-schedule the OS alert to the adjusted finish time (paused timers have
    // no alert scheduled; resumeRest handles them)
    const alertsOff = await AsyncStorage.getItem(REST_ALERTS_KEY);
    if (alertsOff !== 'false') scheduleRestTimerAlert(next);
  };

  const stopRest = () => {
    endRest();
    cancelRestTimerAlert();
  };

  useEffect(() => () => { if (restRef.current) clearTimeout(restRef.current); }, []);

  useEffect(() => {
    if (editMode) return;
    const sub = AppState.addEventListener('change', async (nextState) => {
      if (nextState === 'background') {
        // Persist timer so it survives app suspension or kill without minimize.
        const elapsedSecs = timerPausedRef.current
          ? baseRef.current
          : baseRef.current + Math.floor((Date.now() - startRef.current.getTime()) / 1000);
        await AsyncStorage.setItem(TIMER_CHECKPOINT_KEY, JSON.stringify({
          base: elapsedSecs,
          savedAt: Date.now(),
          paused: timerPausedRef.current,
        }));

        // Save full workout state in case iOS kills the app while it's backgrounded.
        // On a normal foreground return this is cleared in the 'active' handler below.
        await AsyncStorage.setItem(WORKOUT_BACKUP_KEY, JSON.stringify({
          workoutName,
          notes: notesRef.current,
          exercises,
          selectedDate: selectedDateRef.current.toISOString(),
          clientId,
          ownerId: uid,
        }));

        const liveOff = await AsyncStorage.getItem(LIVE_WORKOUT_NOTIF_KEY);
        if (liveOff === 'false') return;
        // The Live Activity is already on the lock screen; the notification is its fallback
        if (isLiveActivityActive()) return;
        const setsDone = exercises.flatMap(e => e.sets).filter(s => s.done).length;
        const setsTotal = exercises.flatMap(e => e.sets).length;
        const currentExercise = currentExerciseName(exercises);
        postLiveWorkoutNotification({
          workoutName: workoutName || 'Workout',
          elapsed: fmtElapsed(elapsedSecs),
          setsDone,
          setsTotal,
          currentExercise,
        });
      } else if (nextState === 'active') {
        cancelLiveWorkoutNotification();
        // App resumed from background — update timer refs from checkpoint if JS was suspended.
        await restoreTimerCheckpoint();
        resyncRestTimer();
        // Deliberately NOT clearing WORKOUT_BACKUP_KEY here even though
        // exercises are still in memory right now — a token refresh triggered
        // by the next API call could still force a logout (e.g. a transient
        // network failure right after reconnecting), which unmounts this
        // screen a moment later. The backup gets overwritten wholesale next
        // time the app backgrounds, and is explicitly cleared by every real
        // completion path (submit, offline save, discard), so leaving it here
        // costs nothing and is the only thing that survives that scenario.
      }
    });
    return () => sub.remove();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercises, workoutName, editMode, clientId, uid]);

  // iOS Live Activity: the lock screen / Dynamic Island copy of this workout.
  // Pushed when what it shows changes (not on every keystroke in a set), since
  // its timers tick natively from the timestamps sent here.
  const keepLiveActivityRef = useRef(false);
  const allSets = exercises.flatMap(e => e.sets);
  const liveTarget = nextSetLines(exercises, weightUnit);
  const liveKey = `${workoutName}|${currentExerciseName(exercises) ?? ''}|${allSets.filter(s => s.done).length}/${allSets.length}|${liveTarget?.setLine ?? ''}|${liveTarget?.next ?? ''}`;
  useEffect(() => {
    if (editMode) return;
    if (exercises.length === 0) { endLiveActivity(); return; }
    let cancelled = false;
    (async () => {
      if ((await AsyncStorage.getItem(LIVE_WORKOUT_NOTIF_KEY)) === 'false') { endLiveActivity(); return; }
      if (cancelled) return;
      const rest: LiveRest = !restActive ? null
        : restPaused ? { pausedLeft: restPausedLeft }
        : restEndsAtRef.current != null ? { endsAt: restEndsAtRef.current } : null;
      startOrUpdateLiveActivity(liveActivityProps({
        workoutName,
        exercises,
        elapsedSeconds: timerPausedRef.current
          ? baseRef.current
          : baseRef.current + Math.floor((Date.now() - startRef.current.getTime()) / 1000),
        timerPaused: timerPausedRef.current,
        rest,
        accent: colors.accent,
        weightUnit,
        now: Date.now(),
      }));
    })();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveKey, timerPaused, restActive, restPaused, liveTick, editMode]);

  // Leaving without minimizing (save and discard end it themselves) must not
  // strand an activity for a workout that no longer exists. An edit never owns it.
  useEffect(() => () => {
    if (!editMode && !keepLiveActivityRef.current) endLiveActivity();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const showPRBanner = useCallback((exerciseName: string, prType: string) => {
    if (prTimerRef.current) clearTimeout(prTimerRef.current);
    setPrBanner({ name: exerciseName, type: prType });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    prAnim.setValue(0);
    motionSpring(prAnim, { toValue: 1, useNativeDriver: true, tension: 70, friction: 10 }).start();
    prTimerRef.current = setTimeout(() => {
      motionTiming(prAnim, { toValue: 0, duration: 250, useNativeDriver: true }).start(() => {
        setPrBanner(null);
      });
    }, 3500);
  }, [prAnim]);

  useEffect(() => () => { if (prTimerRef.current) clearTimeout(prTimerRef.current); }, []);

  useEffect(() => { fetchExercises(); fetchRecentExercises(); fetchTemplates(); }, []);

  // Apply the prefill exactly once. A later prefill -> undefined transition
  // must NOT re-run this: the live-workout notification re-navigates to
  // WorkoutLog with empty params, which would otherwise wipe an in-progress
  // prefilled workout while its timer kept running. Restoring a minimized or
  // crash-backed-up session is the mount effect above's job, not this one's.
  const prefillHandledRef = useRef(false);
  useEffect(() => {
    if (prefillHandledRef.current) return;
    prefillHandledRef.current = true;
    if (prefill) {
      setWorkoutName(prefill.name);
      setNotes(prefill.notes);
      // Keep the workout's original date when editing (defaults to today otherwise)
      if (prefill.date) {
        const d = new Date(prefill.date);
        if (!isNaN(d.getTime())) setSelectedDate(d);
      }
      const entries = prefillToEntries(prefill);
      // A saved workout's filled sets were logged; opening them unchecked sent
      // Update through the unchecked-sets prompt, where "Save Completed Sets"
      // would delete them. Blank sets stay unchecked so they never save as 0 x 0.
      const initialExercises = editMode
        ? entries.map(ex => ({ ...ex, sets: ex.sets.map(s => ({ ...s, done: isSetFilled(ex, s) })) }))
        : entries;
      setExercises(initialExercises);
      if (!editMode) enrichWithHistory(initialExercises);
    }
  }, [prefill]);

  const fetchRecentExercises = async () => {
    try {
      const res = await apiFetch('/api/stats/recent-exercises');
      if (res.ok) setRecentExercises((await res.json()).recent ?? []);
    } catch {}
  };

  const fetchExercises = async () => {
    await loadExerciseList(uid, data => setExerciseList(data as typeof exerciseList));
  };

  const fetchTemplates = async () => {
    try {
      const res = await apiFetch('/api/workout-templates');
      if (res.ok) setTemplates(await res.json());
    } catch {}
  };

  const addNewExercise = async (name: string, muscle: string, equipment: string, exerciseType?: string) => {
    if (!name.trim()) return;
    // NewExerciseForm's 'distance' logging type is a friendlier label for what
    // the backend just calls 'cardio' — ExerciseTemplate.exercise_type only
    // recognizes 'strength' | 'cardio' | 'duration'.
    const backendExerciseType = exerciseType === 'distance' ? 'cardio' : (exerciseType ?? 'strength');
    try {
      const res = await apiFetch('/api/exercises', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, muscle_group: muscle, equipment, exercise_type: backendExerciseType }),
      });
      const data = await res.json();
      if (res.ok) { fetchExercises(); Alert.alert('Success', 'Exercise added'); }
      else Alert.alert("Couldn't Add Exercise", data.message || 'Try again in a moment.');
    } catch (err) { if (!isNetworkError(err)) Alert.alert("Couldn't Add Exercise", 'Try again in a moment.'); }
  };

  const [weightSteps, setWeightSteps] = useState<WeightSteps>(() => defaultSteps(weightUnit));
  useEffect(() => {
    let cancelled = false;
    loadWeightSteps(uid, weightUnit).then(steps => { if (!cancelled) setWeightSteps(steps); });
    return () => { cancelled = true; };
  }, [uid, weightUnit]);
  const weightDelta = stepFor(focusedInput ? exercises[focusedInput.exIdx]?.equipment : undefined, weightSteps, weightUnit);

  // Advance focus: reps → weight (same set) → reps of the next set in logging
  // order, which runs across a superset's members round by round. Skips done
  // sets (their inputs are not editable), cardio and timed holds.
  const focusNextInput = () => {
    if (!focusedInput) return;
    const { exIdx, setIdx, field } = focusedInput;
    const candidates: [number, number, EditableSetField][] = [];
    // From reps, weight of the same set comes first
    if (field === 'reps' && !isBodyweight(exercises[exIdx] ?? {}) && !exercises[exIdx]?.sets[setIdx]?.done) {
      candidates.push([exIdx, setIdx, 'weight']);
    }
    const order = logOrder(exercises);
    const here = order.findIndex(p => p.exIdx === exIdx && p.setIdx === setIdx);
    for (const { exIdx: e, setIdx: s } of here < 0 ? [] : order.slice(here + 1)) {
      const ex = exercises[e];
      if (ex.exercise_type === 'cardio' || isDuration(ex) || ex.sets[s]?.done) continue;
      candidates.push([e, s, 'reps']);
      if (!isBodyweight(ex)) candidates.push([e, s, 'weight']);
    }
    for (const [e, s, f] of candidates) {
      const ref = inputRefs.current.get(`${e}:${s}:${f}`);
      if (ref) { ref.focus(); return; }
    }
    Keyboard.dismiss();
    setFocusedInput(null);
  };

  // Immutable, single-item replacement (not a full-array deep clone) so
  // ExerciseBlock's React.memo can skip re-rendering every OTHER exercise
  // when only one set field changes — sibling exercise objects keep their
  // exact prior reference.
  const updateSetField = useCallback((exIndex: number, setIndex: number, field: EditableSetField, value: string) => {
    setExercises(prev => {
      const ex = prev[exIndex];
      if (!ex || ex.sets[setIndex]?.done) return prev;
      const next = [...prev];
      next[exIndex] = { ...ex, sets: ex.sets.map((s, j) => j === setIndex ? { ...s, [field]: value } : s) };
      return next;
    });
  }, []);

  const adjustNumericField = (exIdx: number, setIdx: number, field: 'reps' | 'weight', delta: number) => {
    setExercises(prev => prev.map((ex, i) => {
      if (i !== exIdx) return ex;
      return {
        ...ex,
        sets: ex.sets.map((s, j) => {
          if (j !== setIdx || s.done) return s;
          const current = parseFloat(s[field] as string) || 0;
          const next = Math.max(0, current + delta);
          const formatted = field === 'reps' ? String(Math.round(next)) : String(parseFloat(next.toFixed(2)));
          return { ...s, [field]: formatted };
        }),
      };
    }));
  };

  const applySetType = useCallback((exIndex: number, setIndex: number, type: SetType) => {
    setExercises(prev => {
      const ex = prev[exIndex];
      if (!ex || !ex.sets[setIndex]) return prev;
      const next = [...prev];
      next[exIndex] = { ...ex, sets: ex.sets.map((s, j) => j === setIndex ? { ...s, set_type: type } : s) };
      return next;
    });
  }, []);

  // Scrolls a set into view when it's off screen (or under the rest timer and
  // bars at the bottom), without focusing it: the keyboard would cover the list.
  // A timed hold registers its seconds input under 'reps', so it's found too.
  const revealSet = useCallback((exIdx: number, setIdx: number) => {
    const ref: any = inputRefs.current.get(`${exIdx}:${setIdx}:reps`);
    if (!ref?.measureInWindow) return;
    requestAnimationFrame(() => ref.measureInWindow((_x: number, y: number, _w: number, h: number) => {
      const windowHeight = Dimensions.get('window').height;
      if (y >= insets.top + 120 && y + h <= windowHeight - insets.bottom - 160) return;
      listRef.current?.scrollToOffset({
        offset: Math.max(0, scrollOffsetRef.current + y - windowHeight / 3),
        animated: true,
      });
    }));
  }, [insets.top, insets.bottom]);

  const toggleSetDone = useCallback((exIndex: number, setIndex: number) => {
    // Read via the ref (not `exercises` directly) so this callback doesn't
    // need `exercises` in its dependency array — depending on it would
    // recreate the callback (and defeat memoization) on every keystroke.
    const ex = exercisesRef.current[exIndex];
    const set = ex?.sets[setIndex];
    if (!ex || !set) return;
    if (!set.done && !isSetFilled(ex, set)) {
      // Says why the tap did nothing: the set is missing reps, weight or time
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    const nowDone = !set.done;
    if (nowDone) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setExercises(prev => {
      const target = prev[exIndex];
      if (!target) return prev;
      const next = [...prev];
      next[exIndex] = { ...target, sets: target.sets.map((s, j) => j === setIndex ? { ...s, done: nowDone } : s) };
      return next;
    });
    // A finished cardio bout moves on rather than resting, like a warm-up set
    if (nowDone && set.set_type !== 'W' && ex.exercise_type !== 'cardio') {
      // In a superset, the full rest comes once per round; until then, go to
      // the partner, after the optional short rest between members
      if (completesRound(exercisesRef.current, exIndex, setIndex)) {
        if (autoStartRest) startRest();
      } else {
        if (autoStartRest && supersetRest > 0) beginRest(supersetRest);
        const next = nextInRound(exercisesRef.current, exIndex, setIndex);
        if (next) revealSet(next.exIdx, next.setIdx);
      }
    }
    const loggedReps = parseFloat(set.reps);
    if (nowDone && ex.currentPR && ex.exercise_type !== 'cardio' && !isDuration(ex) && loggedReps >= 1) {
      const w = parseFloat(set.weight);
      const r = loggedReps;
      // Mirrors the server's PR rules (epley_1rm and the max_reps branch in
      // workout_routes.py), so the banner never celebrates a PR that isn't saved:
      // 0-rep sets count for nothing, a single IS the 1RM, and 1-rep sets never
      // make a rep record.
      const e1rm = r <= 1 ? w : r <= 15 ? w * (1 + r / 30) : 0;
      const pr = ex.currentPR;
      const perWeightEntry = pr.per_weight_reps?.find(e => Math.abs(e.weight - w) < 0.01);
      const isNewRepsPR =
        !isNaN(r) && !isNaN(w) && r >= 2 &&
        pr.per_weight_reps != null &&
        r > (perWeightEntry?.max_reps ?? 0);
      const isNewPR =
        (!isNaN(w) && pr.max_weight != null && w > pr.max_weight) ||
        (r <= 15 && e1rm > 0 && pr.estimated_1rm != null && e1rm > pr.estimated_1rm) ||
        isNewRepsPR;
      if (isNewPR) {
        const prType = (!isNaN(w) && pr.max_weight != null && w > pr.max_weight)
          ? 'Max Weight'
          : isNewRepsPR
            ? 'Most Reps at Weight'
            : 'New Strength Record';
        showPRBanner(ex.name, prType);
        // Advance currentPR so subsequent sets in the same session don't re-trigger.
        // Match by exercise_template_id, not exIndex — the same exercise can appear
        // in more than one block (superset, repeated template entry, added twice),
        // and each block fetched its own currentPR snapshot on add. Without this,
        // a sibling block still holds the pre-PR snapshot and re-fires the banner
        // for a PR this workout already achieved a few sets earlier.
        setExercises(prev => prev.map(e => {
          if (e.exercise_template_id == null || e.exercise_template_id !== ex.exercise_template_id || !e.currentPR) return e;
          const updatedPR = { ...e.currentPR };
          if (!isNaN(w) && (updatedPR.max_weight == null || w > updatedPR.max_weight)) {
            updatedPR.max_weight = w;
          }
          if (!isNaN(e1rm) && (updatedPR.estimated_1rm == null || e1rm > updatedPR.estimated_1rm)) {
            updatedPR.estimated_1rm = e1rm;
          }
          if (isNewRepsPR && !isNaN(r) && !isNaN(w)) {
            const existing = updatedPR.per_weight_reps ?? [];
            const idx = existing.findIndex(e => Math.abs(e.weight - w) < 0.01);
            updatedPR.per_weight_reps = idx >= 0
              ? existing.map((e, j) => j === idx ? { ...e, max_reps: r } : e)
              : [...existing, { weight: w, max_reps: r }];
          }
          return { ...e, currentPR: updatedPR };
        }));
      }
    }
    if (nowDone && ex.currentPR && isDuration(ex)) {
      const secs = parseFloat(set.cardio_duration ?? '');
      const mins = secs / 60;
      const pr = ex.currentPR;
      if (!isNaN(secs) && secs > 0 && pr.max_duration != null && mins > pr.max_duration) {
        showPRBanner(ex.name, 'Longest Hold');
        // Advance currentPR so subsequent sets in the same session don't re-trigger (see above).
        setExercises(prev => prev.map(e =>
          (e.exercise_template_id != null && e.exercise_template_id === ex.exercise_template_id && e.currentPR)
            ? { ...e, currentPR: { ...e.currentPR, max_duration: mins } }
            : e
        ));
      }
    }
  }, [autoStartRest, startRest, beginRest, supersetRest, showPRBanner, revealSet]);

  const addSetToExercise = useCallback((exIndex: number) => {
    animateNextRowChange();
    setExercises(prev => {
      const ex = prev[exIndex];
      if (!ex) return prev;
      const last = ex.sets[ex.sets.length - 1];
      const newSet = repeatLastSet && last && ex.exercise_type !== 'cardio'
        ? (isDuration(ex)
            ? { uid: makeUid(), reps: '', weight: '', set_type: 'N' as SetType, cardio_duration: last.cardio_duration ?? '' }
            : { uid: makeUid(), reps: last.reps, weight: last.weight, set_type: 'N' as SetType, rpe: last.rpe })
        : makeInitialSet(ex);
      const next = [...prev];
      next[exIndex] = { ...ex, sets: [...ex.sets, newSet] };
      return next;
    });
  }, [repeatLastSet]);

  // Removing a set or an exercise happens without asking, and the last removal
  // is kept for one Undo. One slot, so a second removal replaces the first's bar
  const [pendingUndo, setPendingUndo] = useState<{ message: string; restore: () => void } | null>(null);

  const deleteSet = useCallback((exIndex: number, setIndex: number) => {
    const ex = exercisesRef.current[exIndex];
    const removed = ex?.sets[setIndex];
    if (!ex || !removed) return;
    animateNextRowChange();
    setExercises(prev => prev.map(e =>
      e.uid === ex.uid ? { ...e, sets: e.sets.filter(s => s.uid !== removed.uid) } : e
    ));
    setPendingUndo({
      message: `${ex.exercise_type === 'cardio' ? 'Bout' : 'Set'} ${setIndex + 1} removed from ${ex.name}`,
      restore: () => setExercises(prev => prev.map(e => {
        if (e.uid !== ex.uid) return e;
        const sets = [...e.sets];
        sets.splice(Math.min(setIndex, sets.length), 0, removed);
        return { ...e, sets };
      })),
    });
  }, []);

  const runUndo = () => {
    if (!pendingUndo) return;
    animateNextRowChange();
    pendingUndo.restore();
    setPendingUndo(null);
  };

  // Fills a set from the Prev column (last session's set in the same position)
  const copyPreviousToSet = useCallback((exIndex: number, setIndex: number) => {
    setExercises(prev => {
      const ex = prev[exIndex];
      const target = ex?.sets[setIndex];
      const last = ex?.previousSets?.[setIndex];
      if (!ex || !target || !last || target.done) return prev;
      let filled: Partial<WorkoutSet>;
      if (ex.exercise_type === 'cardio') {
        if (!fmtPrevBout(last)) return prev;
        filled = prevBoutFields(last);
      } else if (isDuration(ex)) {
        const mins = parseFloat(last.cardio_duration ?? '');
        if (!(mins > 0)) return prev;
        filled = { cardio_duration: String(Math.round(mins * 60)) };
      } else {
        const w = parseFloat(String(last.weight));
        filled = { reps: String(last.reps ?? ''), weight: isBodyweight(ex) ? '0' : isNaN(w) ? '' : String(w) };
      }
      const next = [...prev];
      next[exIndex] = { ...ex, sets: ex.sets.map((s, j) => j === setIndex ? { ...s, ...filled } : s) };
      return next;
    });
    Haptics.selectionAsync();
  }, []);

  // Nothing is saved until Finish, so this is undoable like a set: no confirm, an Undo instead
  const deleteEx = (exIndex: number) => {
    const ex = exercises[exIndex];
    if (!ex) return;
    // Its superset partners: removing one of a pair dissolves the superset, and Undo rebuilds it
    const mates = ex.superset_group == null ? [] : exercises
      .filter(e => e.uid !== ex.uid && e.superset_group === ex.superset_group)
      .map(e => e.uid);
    // After the menu Modal is gone, so the row's fade isn't hidden behind it
    queueAfterMenuDismiss(() => {
      animateNextRowChange();
      setExercises(prev => normalizeSupersets(prev.filter(e => e.uid !== ex.uid)));
      setPendingUndo({
        message: `Removed ${ex.name}`,
        restore: () => setExercises(prev => {
          if (prev.some(e => e.uid === ex.uid)) return prev;
          return restoreExercise(prev, ex, exIndex, e => mates.includes(e.uid), mates.length);
        }),
      });
    });
  };

  // Keyed on the grouping alone: `exercises` changes on every keystroke, and a
  // new supersetPos would rebuild renderExercise and re-render every cell
  const supersetKey = exercises.map(e => e.superset_group ?? '-').join(',');
  const supersetPos = useMemo(
    () => supersetPositions(supersetKey === '' ? [] : supersetKey.split(',').map(k => ({ superset_group: k === '-' ? null : Number(k) }))),
    [supersetKey],
  );

  // Stable references for DraggableList (React.memo'd) — an inline function
  // here would give it a "new" prop on every WorkoutLog render, including the
  // once-a-second rest-timer tick, defeating the memo and re-rendering every
  // row each second, mid-drag included.
  const reorderKeyExtractor = useCallback((item: ExerciseEntry) => item.uid, []);
  const handleReorderExercises = useCallback((from: number, to: number, count: number) => {
    setExercises(prev => reorderExercises(prev, from, to, count));
  }, []);
  const reorderRowLabel = useCallback((item: ExerciseEntry, index: number) => exerciseReorderRowLabel({
    name: item.name,
    setCount: item.sets.length,
    exerciseType: item.exercise_type,
    supersetLabel: supersetPos[index]?.label,
  }), [supersetPos]);
  const renderReorderRow = useCallback((item: ExerciseEntry, index: number) => (
    <ExerciseReorderRow
      name={item.name}
      muscleGroup={item.muscle_group}
      setCount={item.sets.length}
      exerciseType={item.exercise_type}
      supersetLabel={supersetPos[index]?.label}
      highlighted={item.uid === reorderFocus}
    />
  ), [supersetPos, reorderFocus]);

  const toggleExMenu = useCallback((exIndex: number) => {
    setOpenMenuIdx(prev => (prev === exIndex ? null : exIndex));
  }, []);

  // The rest of these are stable (useCallback, no deps that change per-keystroke)
  // specifically so ExerciseBlock can be React.memo'd — passing the same
  // function reference to every exercise block on every render lets memo skip
  // re-rendering the exercises the user isn't currently editing.
  const updateExerciseNotes = useCallback((exIndex: number, val: string) => {
    setExercises(prev => prev.map((ex, i) => i === exIndex ? { ...ex, notes: val } : ex));
  }, []);

  const updateCardioField = useCallback((exIndex: number, setIndex: number, field: string, value: string) => {
    setExercises(prev => {
      const ex = prev[exIndex];
      if (!ex) return prev;
      const next = [...prev];
      next[exIndex] = { ...ex, sets: ex.sets.map((s, j) => j === setIndex ? { ...s, [field]: value } : s) };
      return next;
    });
  }, []);

  const onFocusSetInput = useCallback((exIndex: number, setIdx: number, field: 'reps' | 'weight') => {
    inputFocusedRef.current = true;
    setFocusedInput({ exIdx: exIndex, setIdx, field });
    // Keyboard already open (input-to-input focus change) — no keyboard
    // event will fire, so scroll from here
    if (kbScreenYRef.current != null) {
      const kbTop = kbScreenYRef.current;
      if (kbScrollTimerRef.current) clearTimeout(kbScrollTimerRef.current);
      kbScrollTimerRef.current = setTimeout(() => {
        kbScrollTimerRef.current = null;
        scrollFocusedInputAboveKeyboard(kbTop);
      }, 60);
    }
  }, []);

  const onBlurSetInput = useCallback(() => { inputFocusedRef.current = false; }, []);

  const onOpenRpePicker = useCallback((exIndex: number, setIdx: number) => {
    setRpePickerTarget({ exIdx: exIndex, setIdx });
  }, []);

  const onOpenSetTypePicker = useCallback((exIndex: number, setIdx: number) => {
    setSetTypePickerTarget({ exIdx: exIndex, setIdx });
  }, []);

  const onRegisterSetInput = useCallback((exIndex: number, setIdx: number, field: 'reps' | 'weight', ref: any) => {
    inputRefs.current.set(`${exIndex}:${setIdx}:${field}`, ref);
  }, []);

  const onOpenExerciseMenu = useCallback((exIndex: number, e: any) => {
    const { pageX, pageY } = e.nativeEvent;
    const screenWidth = Dimensions.get('window').width;
    setMenuPosition({ top: pageY + 12, right: screenWidth - pageX - 4, anchorY: pageY });
    toggleExMenu(exIndex);
  }, [toggleExMenu]);

  // The menu opens under its button; near the bottom of the screen that would
  // cut it off, so it opens above the button instead, or as high as it needs to
  // be when there is no room above either.
  const exMenuTop = (() => {
    const edge = spacing.sm;
    const lowest = Dimensions.get('window').height - insets.bottom - edge - menuHeight;
    if (menuPosition.top <= lowest) return menuPosition.top;
    const above = menuPosition.anchorY - 12 - menuHeight;
    return above >= insets.top + edge ? above : Math.max(insets.top + edge, lowest);
  })();

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const rows = await loadAllPrs();
        if (!rows || !alive) return;
        const map: Record<number, number> = {};
        for (const r of rows) {
          if (r.pr_type === 'max_weight' && r.exercise_template_id) map[r.exercise_template_id] = r.value;
        }
        if (alive) setMaxWeightPrs(map);
      } catch {}
    })();
    return () => { alive = false; };
  }, []);

  // Hint for the focused set only — warm-ups and completed sets never earn
  // PRs, and bodyweight/cardio/duration exercises have no max_weight PR
  const prHint = useMemo(() => {
    if (!focusedInput) return null;
    const ex = exercises[focusedInput.exIdx];
    if (!ex?.exercise_template_id) return null;
    if (ex.exercise_type === 'cardio' || isDuration(ex) || isBodyweight(ex)) return null;
    const set = ex.sets[focusedInput.setIdx];
    if (!set || set.done || set.set_type === 'W') return null;
    const text = nearPrHint(set.weight, maxWeightPrs[ex.exercise_template_id], weightUnit);
    return text ? { setIdx: focusedInput.setIdx, exIdx: focusedInput.exIdx, text } : null;
  }, [focusedInput, exercises, maxWeightPrs, weightUnit]);

  // Every prop passed here is now a stable reference for a given
  // showRpe/weightUnit/theme combo, so this itself stays stable across
  // keystrokes — letting ExerciseBlock's React.memo actually skip
  // re-rendering the exercises the user isn't currently editing.
  const renderExercise = useCallback(({ item: exercise, index: exIndex }: { item: ExerciseEntry; index: number }) => (
    <ExerciseBlock
      exercise={exercise}
      exIndex={exIndex}
      collapsed={false}
      showRpe={showRpe}
      weightUnit={weightUnit}
      setTypeColors={SET_TYPE_COLORS}
      onUpdateNotes={updateExerciseNotes}
      autoFocusNotes={autoFocusNoteIdx === exIndex}
      onOpenSetTypePicker={onOpenSetTypePicker}
      onUpdateSetField={updateSetField}
      onFocusInput={onFocusSetInput}
      onBlurInput={onBlurSetInput}
      onToggleSetDone={toggleSetDone}
      onOpenRpePicker={onOpenRpePicker}
      onDeleteSet={deleteSet}
      onCopyPrevious={copyPreviousToSet}
      onAddSet={addSetToExercise}
      onRegisterInput={onRegisterSetInput}
      onStartRest={startRest}
      onOpenMenu={onOpenExerciseMenu}
      onUpdateCardioField={updateCardioField}
      prHint={prHint && prHint.exIdx === exIndex ? prHint : null}
      supersetLabel={supersetPos[exIndex]?.label}
      supersetSize={supersetPos[exIndex]?.size}
      supersetEdge={supersetEdge(supersetPos[exIndex])}
    />
  ), [
    supersetPos,
    showRpe, weightUnit, SET_TYPE_COLORS, updateExerciseNotes, autoFocusNoteIdx,
    onOpenSetTypePicker, updateSetField, onFocusSetInput, onBlurSetInput, toggleSetDone,
    onOpenRpePicker, deleteSet, copyPreviousToSet, addSetToExercise, onRegisterSetInput, startRest,
    onOpenExerciseMenu, updateCardioField, prHint,
  ]);

  // Stable so WorkoutHeader (React.memo'd) can skip re-rendering on
  // unrelated state changes (e.g. typing a set) instead of just on toggling
  // these specific settings.
  const onAutoStartRestChange = useCallback((val: boolean) => {
    setAutoStartRest(val);
    AsyncStorage.setItem(autoRestKey, String(val));
  }, [autoRestKey]);
  const onVibrateChange = useCallback((val: boolean) => {
    setVibrateOnComplete(val);
    AsyncStorage.setItem(vibrateKey, String(val));
  }, [vibrateKey]);
  const onShowRpeChange = useCallback((val: boolean) => {
    setShowRpe(val);
    AsyncStorage.setItem(rpeKey, String(val));
  }, [rpeKey]);
  const onShowPlateCalcChange = useCallback((val: boolean) => {
    setShowPlateCalc(val);
    AsyncStorage.setItem(plateCalcKey, String(val));
  }, [plateCalcKey]);
  const onRepeatLastSetChange = useCallback((val: boolean) => {
    setRepeatLastSet(val);
    AsyncStorage.setItem(repeatLastSetKey, String(val));
  }, [repeatLastSetKey]);
  const onPrefillPreviousSetsChange = useCallback((val: boolean) => {
    setPrefillPreviousSets(val);
    AsyncStorage.setItem(prefillPreviousKey, String(val));
  }, [prefillPreviousKey]);

  const openAddNotes = (exIndex: number) => {
    setOpenMenuIdx(null);
    setAutoFocusNoteIdx(exIndex);
    setExercises(prev => prev.map((ex, i) =>
      i === exIndex && ex.notes === undefined ? { ...ex, notes: '' } : ex
    ));
  };

  const startReplaceExercise = (exIndex: number) => {
    setReplacingExIndex(exIndex);
    // The picker can only be presented once the menu Modal is truly dismissed
    // — see queueAfterMenuDismiss.
    queueAfterMenuDismiss(() => setExerciseModalVisible(true));
  };

  // Hidden when there's nothing to pair with, so the sheet never opens empty
  const hasSupersetPartner = (exIndex: number) => {
    const ex = exercises[exIndex];
    if (!ex || !canJoinSuperset(ex)) return false;
    return exercises.some((other, i) => i !== exIndex && canJoinSuperset(other)
      && (ex.superset_group == null || other.superset_group !== ex.superset_group));
  };

  const startSuperset = (exIndex: number) => {
    queueAfterMenuDismiss(() => setSupersetAnchorIdx(exIndex));
  };

  const pickSupersetPartner = (partnerIdx: number) => {
    const anchor = supersetAnchorIdx;
    setSupersetAnchorIdx(null);
    if (anchor === null) return;
    animateNextLayout();
    setExercises(prev => pairExercises(prev, anchor, partnerIdx));
  };

  const leaveSuperset = (exIndex: number) => {
    setOpenMenuIdx(null);
    animateNextLayout();
    setExercises(prev => removeFromSuperset(prev, exIndex));
  };

  const startSwapExercise = (exIndex: number) => {
    queueAfterMenuDismiss(() => setSwapExIndex(exIndex));
  };

  const showNextTarget = (exIndex: number) => {
    queueAfterMenuDismiss(() => setTargetExIndex(exIndex));
  };

  // Turn last-session sets into editable set state for this exercise's logging mode
  const prevSetsToEditable = (ex: { exercise_type?: string; equipment?: string }, sets: any[]): WorkoutSet[] =>
    sets.map((s: any) => ex.exercise_type === 'cardio'
      ? { ...makeInitialSet(ex), ...prevBoutFields(s) }
      : isDuration(ex)
      ? {
          uid: makeUid(), reps: '', weight: '', set_type: s.set_type ?? 'N',
          cardio_duration: s.cardio_duration && parseFloat(s.cardio_duration) > 0
            ? String(Math.round(parseFloat(s.cardio_duration) * 60))
            : '',
        }
      : { uid: makeUid(), reps: String(s.reps ?? ''), weight: isBodyweight(ex) ? '0' : String(s.weight ?? ''), set_type: s.set_type ?? 'N' });

  // Merge a freshly-fetched PR snapshot with any more-advanced currentPR a
  // sibling block for the same exercise already holds. PRs achieved earlier
  // in this session aren't saved to the backend until Save, so fetching PR
  // data for a newly-added block always returns pre-PR data when the same
  // exercise was already logged once this workout — without this merge, that
  // new block would re-fire the "New PR!" banner for a PR already achieved.
  const mergeWithSessionPR = (
    templateId: number | undefined,
    fetched: ExerciseEntry['currentPR'],
    siblings: ExerciseEntry[],
  ): ExerciseEntry['currentPR'] => {
    if (templateId == null) return fetched;
    const sibling = siblings.find(e => e.exercise_template_id === templateId && e.currentPR);
    if (!sibling?.currentPR) return fetched;
    const s = sibling.currentPR;
    const merged: NonNullable<ExerciseEntry['currentPR']> = { ...fetched };
    if (s.max_weight != null && (merged.max_weight == null || s.max_weight > merged.max_weight)) merged.max_weight = s.max_weight;
    if (s.estimated_1rm != null && (merged.estimated_1rm == null || s.estimated_1rm > merged.estimated_1rm)) merged.estimated_1rm = s.estimated_1rm;
    if (s.max_duration != null && (merged.max_duration == null || s.max_duration > merged.max_duration)) merged.max_duration = s.max_duration;
    if (s.per_weight_reps) {
      const byWeight = new Map((merged.per_weight_reps ?? []).map(e => [e.weight, e]));
      for (const e of s.per_weight_reps) {
        const existing = byWeight.get(e.weight);
        if (!existing || e.max_reps > existing.max_reps) byWeight.set(e.weight, e);
      }
      merged.per_weight_reps = [...byWeight.values()];
    }
    return merged;
  };

  const addExToWorkout = async (
    exercise: { id: number; name: string; muscle_group?: string; primary_muscles?: string[]; equipment?: string; image_url?: string; exercise_type?: string; bodyweight_load_factor?: number | null },
    replaceAt: number | null = replacingExIndex,
  ) => {
    const initialSet: WorkoutSet = makeInitialSet(exercise);

    const fresh = (uid: string): ExerciseEntry => ({
      uid, name: exercise.name, exercise_template_id: exercise.id, exercise_type: exercise.exercise_type as ExerciseEntry['exercise_type'],
      muscle_group: exercise.muscle_group, primary_muscles: exercise.primary_muscles, equipment: exercise.equipment, image_url: exercise.image_url,
      bodyweight_load_factor: exercise.bodyweight_load_factor, sets: [initialSet],
    });

    if (replaceAt !== null) {
      const targetIdx = replaceAt;
      const target = exercisesRef.current[targetIdx];
      setReplacingExIndex(null);
      setExerciseModalVisible(false);
      if (!target) return;
      // Keeps its place in a superset, unless it's now cardio
      const replacement = { ...fresh(target.uid), superset_group: target.superset_group ?? null };
      setExercises(prev => normalizeSupersets(prev.map(ex => ex.uid === target.uid ? replacement : ex)));
      enrichWithHistory([replacement]);
      return;
    }

    const added = fresh(makeUid());
    animateNextRowChange();
    setExercises(prev => [...prev, added]);
    setExerciseModalVisible(false);
    enrichWithHistory([added]);
  };

  // Goes through buildTemplatePrefill like every other way a template is
  // logged, so the chips keep the programmed sets, reps and RPE instead of
  // starting each exercise at one blank set.
  const applyTemplate = (template: typeof templates[0]) => {
    const prefillData = buildTemplatePrefill(template.name, template.exercises, parseProgramming(template.programming_json));
    setWorkoutName(prefillData.name);
    const entries = prefillToEntries(prefillData);
    setExercises(entries);
    enrichWithHistory(entries);
  };

  // Attaches last session's sets and the current PRs to newly added entries.
  // Each result is merged by uid into whatever state is current when it lands,
  // and the sets are only swapped for last session's while the user hasn't
  // touched them, so a slow response can't wipe a set logged in the meantime.
  const enrichWithHistory = (entries: ExerciseEntry[]) => Promise.all(entries.map(async entry => {
    try {
      const tid = entry.exercise_template_id;
      const params = new URLSearchParams({ name: entry.name });
      if (tid) params.set('exercise_template_id', String(tid));
      const [lastRes, allPrs] = await Promise.all([
        apiFetch(`/api/stats/exercise/last-session?${params}`),
        tid ? loadAllPrs() : Promise.resolve(null),
      ]);
      let prData: ExerciseEntry['currentPR'] | undefined;
      if (tid && allPrs) {
        prData = exercisePrSummary(allPrs, tid);
      } else if (tid) {
        // The full list failed: one exercise's own lookup still beats no PRs
        const prRes = await apiFetch(`/api/personal-records/${tid}`);
        if (prRes.ok) {
          const pr = await prRes.json();
          prData = { max_weight: pr.max_weight, estimated_1rm: pr.estimated_1rm, per_weight_reps: pr.per_weight_reps, max_duration: pr.max_duration };
        }
      }
      if (!lastRes.ok) return;
      const data = await lastRes.json();
      const lastSets: PreviousSet[] | null = data.sets?.length > 0 ? data.sets : null;
      if (!lastSets && !prData) return;
      setExercises(prev => {
        const idx = prev.findIndex(ex => ex.uid === entry.uid);
        const cur = prev[idx];
        // Replaced again before this landed: the history belongs to another exercise
        if (!cur || cur.exercise_template_id !== tid || cur.name !== entry.name) return prev;
        const currentPR = mergeWithSessionPR(tid, prData, prev);
        const next = [...prev];
        next[idx] = lastSets
          ? {
              ...cur,
              ...(prefillPreviousRef.current && cur.sets === entry.sets ? { sets: prevSetsToEditable(cur, lastSets) } : {}),
              previousSets: lastSets,
              currentPR,
            }
          : { ...cur, currentPR };
        return next;
      });
    } catch {}
  }));

  const buildPayload = (exercisesToSave: ExerciseEntry[]) => ({
    // One id for every attempt at saving this workout, so a save that timed
    // out but landed isn't saved again by the retry or the offline queue
    ...(editMode ? {} : { client_id: clientId }),
    workoutName,
    notes,
    date: toLocalDateStr(selectedDate),
    duration: editMode ? undefined : Math.floor(getElapsed() / 60),
    // For the Eos badge (before 6 AM). Only a workout dated today started at a
    // time the phone knows; the server's own clock is UTC
    ...(!editMode && toLocalDateStr(selectedDate) === toLocalDateStr(new Date())
      ? { local_start_hour: new Date(Date.now() - getElapsed() * 1000).getHours() }
      : {}),
    exercises: normalizeSupersets(exercisesToSave).map((ex, exIndex) => ({
      id: ex.id,
      name: ex.name,
      exercise_template_id: ex.exercise_template_id,
      exercise_type: ex.exercise_type || 'strength',
      notes: ex.notes ?? null,
      superset_group: ex.superset_group ?? null,
      order: exIndex,
      sets: ex.sets.map((s, setIndex) => {
        if (ex.exercise_type === 'cardio') {
          return {
            id: s.id,
            order: setIndex,
            set_type: 'N',
            reps: null,
            weight: null,
            cardio_duration: Number(s.cardio_duration) || null,
            distance: Number(s.distance) || null,
            distance_unit: s.distance_unit || 'km',
            intensity: Number(s.intensity) || null,
          };
        }
        if (isDuration(ex)) {
          // UI edits in seconds; stored unit is minutes (matches cardio)
          const secs = Number(s.cardio_duration);
          return {
            id: s.id,
            order: setIndex,
            set_type: s.set_type ?? 'N',
            reps: null,
            weight: null,
            cardio_duration: secs > 0 ? Math.round((secs / 60) * 10000) / 10000 : null,
          };
        }
        return {
          id: s.id,
          // Round: reps is an integer column server-side, and a decimal here
          // used to desync the saved row from the in-memory value and crash
          // the PR calculation. The +/- buttons already round; typed input
          // (older builds allowed a decimal point) did not.
          reps: Math.round(Number(s.reps)),
          weight: isBodyweight(ex) ? 0 : Number(s.weight),
          order: setIndex,
          set_type: s.set_type ?? 'N',
          rpe: s.rpe ? Number(s.rpe) : null,
        };
      }),
    })),
  });

  const doSubmit = async (exercisesToSave: ExerciseEntry[]) => {
    // Re-entry guard — repeated Save presses must not save twice
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await _doSubmitInner(exercisesToSave);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const _doSubmitInner = async (exercisesToSave: ExerciseEntry[]) => {
    const payload = buildPayload(exercisesToSave);
    const isEditing = Boolean(editMode && workoutId);

    const workoutType: 'strength' | 'cardio' =
      exercisesToSave.some(ex => (ex.exercise_type || 'strength') !== 'cardio') ? 'strength' : 'cardio';

    // The queue uploads it later. The client_id in the payload makes that safe
    // even when the save that just failed did reach the server.
    const saveOffline = async () => {
      const endedAt = new Date();
      await enqueueWorkout(payload, {
        type: workoutType,
        startedAt: new Date(endedAt.getTime() - getElapsed() * 1000).toISOString(),
        endedAt: endedAt.toISOString(),
      });
      cancelLiveWorkoutNotification();
      endLiveActivity();
      clearSession();
      AsyncStorage.removeItem(TIMER_CHECKPOINT_KEY);
      AsyncStorage.removeItem(WORKOUT_BACKUP_KEY);
      showToast(
        "It's stored on this phone and will upload automatically when you're back online.",
        { title: 'Workout saved offline', icon: 'cloud-offline-outline', tone: 'warning', durationMs: 6500 },
      );
      onCancel?.();
    };

    // Offline path: only applies to new workouts, not edits
    if (!isEditing) {
      const net = await NetInfo.fetch();
      const online = net.isConnected && net.isInternetReachable !== false;
      if (!online) {
        await saveOffline();
        return;
      }
    }

    try {
      const res = await apiFetch(
        isEditing ? `/api/workouts/${workoutId}` : '/api/workouts',
        {
          method: isEditing ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          timeoutMs: SAVE_TIMEOUT_MS,
        }
      );
      const data = await res.json();
      if (!res.ok) { Alert.alert("Couldn't Save Workout", data.message || 'Try again in a moment.'); return; }
      // An edit never owns the live session: a workout can be minimized while
      // an old one is edited, and clearing here deleted it.
      if (!isEditing) {
        cancelLiveWorkoutNotification();
        endLiveActivity();
        clearSession();
        AsyncStorage.removeItem(TIMER_CHECKPOINT_KEY);
        AsyncStorage.removeItem(WORKOUT_BACKUP_KEY);
      }
      const endDate = new Date();
      const startDate = new Date(endDate.getTime() - getElapsed() * 1000);
      // Not awaited: Health and heart rate must not hold up the summary screen
      syncFinishedWorkout({
        type: workoutType, startDate, endDate, userId: uid, workoutId: isEditing ? workoutId : data.id,
      });
      if (onSubmit) onSubmit(
        isEditing ? workoutId : data.id,
        isEditing ? undefined : {
          workoutName,
          prs: data.new_prs ?? [],
          totalVolume: data.total_volume ?? 0,
          totalReps: data.total_reps ?? 0,
          totalSets: data.total_sets ?? 0,
          muscles: data.muscles ?? [],
          isFirstWorkout: data.is_first_workout ?? false,
          isBestVolume: data.is_best_volume ?? false,
          isBestReps: data.is_best_reps ?? false,
          newAchievements: data.new_achievements ?? [],
        },
        data.new_achievements ?? [],
      );
    } catch (err) {
      // A dropped or timed-out connection while NetInfo still said online: a new
      // workout goes to the queue rather than waiting on a Save that keeps failing.
      // An edit stays put (the queue only takes new workouts), with apiFetch's toast.
      if (isNetworkError(err)) {
        if (!isEditing) await saveOffline();
      } else {
        Alert.alert("Couldn't Save Workout", 'Try again in a moment.');
      }
    }
  };

  const submitWorkout = () => {
    if (savingRef.current) return;
    if (!workoutName.trim()) {
      // The field is at the top of the list and Finish usually isn't, so go to it
      setNameError('Name this workout to save it.');
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    const hasUnchecked = exercises.some(
      ex => (ex.exercise_type || 'strength') !== 'cardio' && ex.sets.some(s => !s.done)
    );
    if (hasUnchecked) {
      Alert.alert(
        'Unchecked Sets',
        "Some sets haven't been checked off yet. What would you like to do?",
        [
          { text: 'Go Back', style: 'cancel' },
          {
            text: 'Save Completed Sets',
            onPress: () => {
              const doneOnly = exercises
                .map(ex => ({
                  ...ex,
                  sets: (ex.exercise_type || 'strength') === 'cardio'
                    ? ex.sets
                    : ex.sets.filter(s => s.done),
                }))
                .filter(ex => ex.sets.length > 0);
              if (doneOnly.length === 0) {
                Alert.alert('Nothing to Save', 'Check off at least one set before saving.');
                return;
              }
              doSubmit(doneOnly);
            },
          },
          {
            text: 'Check Off & Save',
            onPress: () => {
              // Blank sets are dropped, not checked off: they used to save as
              // 0 reps x 0 weight and pad history and set counts.
              const allChecked = exercises
                .map(ex => (ex.exercise_type || 'strength') === 'cardio'
                  ? ex
                  : { ...ex, sets: ex.sets.filter(s => isSetFilled(ex, s)).map(s => ({ ...s, done: true })) })
                .filter(ex => ex.sets.length > 0);
              if (allChecked.length === 0) {
                Alert.alert('Nothing to Save', 'Fill in at least one set before saving.');
                return;
              }
              doSubmit(allChecked);
            },
          },
        ]
      );
      return;
    }
    doSubmit(exercises);
  };

  const minimizeWorkout = () => {
    const paused = timerPausedRef.current;
    // The minimized session carries no rest timer, so the activity drops its
    // countdown here and stays up for the mini bar to resume.
    if (!editMode) {
      keepLiveActivityRef.current = true;
      if (exercises.length > 0) {
        startOrUpdateLiveActivity(liveActivityProps({
          workoutName, exercises,
          elapsedSeconds: paused
            ? baseRef.current
            : baseRef.current + Math.floor((Date.now() - startRef.current.getTime()) / 1000),
          timerPaused: paused, rest: null, accent: colors.accent, weightUnit, now: Date.now(),
        }));
      }
    }
    saveSession({
      workoutName,
      notes,
      exercises,
      selectedDate,
      // baseElapsed already includes everything up to now, so startedAt must be
      // now too; the original start time made readers count that stretch twice.
      startedAt: new Date(),
      baseElapsed: paused
        ? baseRef.current
        : baseRef.current + Math.floor((Date.now() - startRef.current.getTime()) / 1000),
      timerPaused: paused,
      editMode,
      workoutId,
      clientId,
    });
    // The minimized session (SESSION_KEY) is now the single source of truth for
    // this in-progress workout — clear the crash-recovery backup so a stale,
    // pre-minimize snapshot can't outlive it. Every other exit path (submit,
    // offline save, discard, resume) already does this; minimize was the one
    // gap.
    AsyncStorage.removeItem(WORKOUT_BACKUP_KEY);
    onCancel?.();
  };

  return (
    <View
      ref={rootViewRef}
      style={{ flex: 1, backgroundColor: colors.background }}
      onLayout={() => {
        // Screen-coordinate of this view's bottom edge — used to convert the
        // keyboard's absolute position into a local `bottom` for the toolbar.
        rootViewRef.current?.measureInWindow((_x, y, _w, h) => {
          rootBottomRef.current = y + h;
        });
      }}
    >
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <View style={{ flexDirection: 'row', gap: spacing.xs }}>
          {onCancel && !editMode ? (
            <TouchableOpacity
              onPress={minimizeWorkout}
              style={styles.headerBtn}
              hitSlop={HEADER_HIT_SLOP}
              accessibilityRole="button"
              accessibilityLabel="Minimize workout"
            >
              <Ionicons name="chevron-down" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
          ) : onCancel ? (
            <TouchableOpacity
              onPress={onCancel}
              style={styles.headerBtn}
              hitSlop={HEADER_HIT_SLOP}
              accessibilityRole="button"
              accessibilityLabel="Cancel editing"
            >
              <Ionicons name="close" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
          ) : <View style={styles.headerBtn} />}
        </View>
        <Text style={styles.headerTitle}>{editMode ? 'Edit Workout' : 'Log Workout'}</Text>
        <TouchableOpacity onPress={submitWorkout} style={styles.headerBtn} disabled={saving} hitSlop={HEADER_HIT_SLOP}>
          {saving
            ? <ActivityIndicator size="small" color={colors.save} />
            : <Text style={styles.saveText}>{editMode ? 'Update' : 'Save'}</Text>
          }
        </TouchableOpacity>
      </View>
      {editMode && isOffline && (
        <View style={styles.offlineBanner} accessibilityRole="alert">
          <Ionicons name="cloud-offline-outline" size={20} color={colors.warmup} />
          <Text style={styles.offlineBannerText}>
            You're offline. Your changes are kept here, so tap Update once you're back online.
          </Text>
        </View>
      )}

      <ExerciseListModal
        visible={exerciseModalVisible}
        onClose={() => { setExerciseModalVisible(false); setReplacingExIndex(null); }}
        exercises={exerciseList}
        recentExercises={recentExercises}
        onSelect={ex => addExToWorkout(ex)}
        onAddExercise={addNewExercise}
        muscleGroups={muscleGroups}
        // Single-select when replacing an exercise; multi-select when adding new ones.
        multiSelect={replacingExIndex === null}
        addedIds={exercises.map(e => e.exercise_template_id)}
      />
      <NextTargetModal
        exercise={targetExIndex !== null ? exercises[targetExIndex] ?? null : null}
        weightUnit={weightUnit}
        steps={weightSteps}
        onClose={() => setTargetExIndex(null)}
      />
      <SwapExerciseModal
        exercise={swapExIndex !== null ? exercises[swapExIndex] ?? null : null}
        onClose={() => setSwapExIndex(null)}
        onPick={candidate => {
          const at = swapExIndex;
          setSwapExIndex(null);
          if (at !== null) addExToWorkout(candidate, at);
        }}
      />
      <SupersetPickerModal
        anchorIdx={supersetAnchorIdx}
        exercises={exercises}
        onPick={pickSupersetPartner}
        onClose={() => setSupersetAnchorIdx(null)}
      />
      <NewExerciseForm
        visible={newExerciseFormVisible}
        onClose={() => setNewExerciseFormVisible(false)}
        onSave={(name, muscle, equipment, exerciseType) => { addNewExercise(name, muscle, equipment, exerciseType); setNewExerciseFormVisible(false); }}
        muscleGroups={muscleGroups}
      />

      {/* Reorder Mode — compact drag-to-reorder view, swapped in for the
          normal set-editing list. See ExerciseReorderRow for why.
          Rendered as a plain absolutely-positioned overlay rather than a
          <Modal> — RN's Modal mounts its content in a separate native root,
          which broke DraggableList's long-press-to-drag when it was a
          PanResponder, and would need its own GestureHandlerRootView now. */}
      {reorderMode && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background, zIndex: 50 }]}>
          <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
            <TouchableOpacity onPress={cancelReorder} style={styles.headerBtn}>
              <Text style={styles.reorderCancelText}>Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Reorder Exercises</Text>
            <TouchableOpacity onPress={() => setReorderMode(false)} style={styles.headerBtn}>
              <Text style={styles.saveText}>Done</Text>
            </TouchableOpacity>
          </View>
          <Reanimated.ScrollView
            ref={reorderScroll.ref}
            contentContainerStyle={styles.reorderContent}
            scrollEnabled={!reorderDragging}
            onLayout={e => { reorderViewSize.current.height = e.nativeEvent.layout.height; scrollToReorderFocus(); }}
            onContentSizeChange={(_w, h) => { reorderViewSize.current.content = h; scrollToReorderFocus(); }}
          >
            <DraggableList
              data={exercises}
              keyExtractor={reorderKeyExtractor}
              rowHeight={EXERCISE_REORDER_ROW_HEIGHT}
              gap={spacing.sm}
              onDragActiveChange={setReorderDragging}
              onReorder={handleReorderExercises}
              blockOf={supersetBlock}
              renderItem={renderReorderRow}
              rowAccessibilityLabel={reorderRowLabel}
              scroll={reorderScroll}
            />
          </Reanimated.ScrollView>
        </View>
      )}

      <FlatList
        ref={listRef}
        data={exercises}
        keyExtractor={(item) => item.uid}
        style={{ flex: 1 }}
        contentContainerStyle={styles.container}
        // iOS: automatically adjusts scroll space for the keyboard;
        // scrollFocusedInputAboveKeyboard does the actual scrolling. A static
        // contentInset used to add extra bottom clearance here too, but it
        // fights automaticallyAdjustKeyboardInsets for control of the same
        // native inset (both manage UIScrollView.contentInset) and could
        // leave the scroll view stuck past the end of content until the
        // screen remounted. styles.container's paddingBottom (spacing.xl*2 =
        // 64pt) already covers the clearance that contentInset was adding.
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScroll={e => { scrollOffsetRef.current = e.nativeEvent.contentOffset.y; }}
        scrollEventThrottle={16}
        onScrollBeginDrag={() => setOpenMenuIdx(null)}
        ListHeaderComponent={(
          <WorkoutHeader
            workoutName={workoutName}
            onWorkoutNameChange={onWorkoutNameChange}
            nameError={nameError}
            notes={notes}
            onNotesChange={setNotes}
            selectedDate={selectedDate}
            onDateChange={setSelectedDate}
            getElapsed={getElapsed}
            timerPaused={timerPaused}
            timerResets={timerResets}
            onToggleTimer={toggleTimer}
            onResetTimer={resetTimer}
            editMode={editMode}
            autoStartRest={autoStartRest}
            onAutoStartRestChange={onAutoStartRestChange}
            vibrateOnComplete={vibrateOnComplete}
            onVibrateChange={onVibrateChange}
            showRpe={showRpe}
            onShowRpeChange={onShowRpeChange}
            showPlateCalc={showPlateCalc}
            onShowPlateCalcChange={onShowPlateCalcChange}
            repeatLastSet={repeatLastSet}
            onRepeatLastSetChange={onRepeatLastSetChange}
            prefillPreviousSets={prefillPreviousSets}
            onPrefillPreviousSetsChange={onPrefillPreviousSetsChange}
            onReorderPress={enterReorderMode}
            exerciseCount={exercises.length}
            totalSets={workoutTotals.totalSets}
            totalVolume={workoutTotals.totalVolume}
            weightUnit={weightUnit}
            muscleCounts={muscleCounts}
          />
        )}
        ListFooterComponent={(
          <View style={[styles.formSection, exercises.length === 0 && { marginTop: spacing.xl }]}>
            <TouchableOpacity style={styles.addExBtn} onPress={() => setExerciseModalVisible(true)}>
              <Ionicons name="add" size={18} color={colors.accentText} />
              <Text style={styles.addExBtnText}>Add Exercise</Text>
            </TouchableOpacity>

            {!editMode && exercises.length === 0 && templates.length > 0 && (
              <View style={styles.templateDividerSection}>
                <View style={styles.templateDividerLine} />
                <Text style={styles.templateDividerText}>Start from a template</Text>
                <View style={styles.templateDividerLine} />
              </View>
            )}
            {!editMode && exercises.length === 0 && templates.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.templateScrollContent}>
                {templates.map(t => (
                  <TouchableOpacity
                    key={t.id}
                    style={[styles.templateChip, { backgroundColor: colors.surface, borderColor: colors.border }]}
                    onPress={() => applyTemplate(t)}
                  >
                    <Text style={[styles.templateChipName, { color: colors.textPrimary }]} numberOfLines={1}>{t.name}</Text>
                    <Text style={[styles.templateChipSub, { color: colors.textSecondary }]}>
                      {t.exercises.length} {t.exercises.length === 1 ? 'exercise' : 'exercises'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            <TouchableOpacity
              style={styles.discardBtn}
              onPress={() => Alert.alert(
                editMode ? 'Discard Changes?' : 'Discard Workout?',
                editMode ? 'Your edits will be lost. The saved workout stays as it was.' : 'Your logged sets will be lost.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Discard',
                    style: 'destructive',
                    onPress: () => {
                      // See _doSubmitInner: an edit must not clear a minimized live workout
                      if (!editMode) {
                        endLiveActivity();
                        clearSession();
                        AsyncStorage.removeItem(TIMER_CHECKPOINT_KEY);
                        AsyncStorage.removeItem(WORKOUT_BACKUP_KEY);
                      }
                      onCancel?.();
                    },
                  },
                ]
              )}
            >
              <Text style={[styles.discardBtnText, { color: colors.danger }]}>{editMode ? 'Discard Changes' : 'Discard Workout'}</Text>
            </TouchableOpacity>
          </View>
        )}
        renderItem={renderExercise}
      />

      {/* Rest timer overlay */}
      {restActive && (
        <RestTimer
          endsAt={restEndsAt}
          pausedLeft={restPausedLeft}
          restTotal={restTotal}
          restPaused={restPaused}
          onStop={stopRest}
          onPause={pauseRest}
          onResume={resumeRest}
          onAdjust={adjustRest}
        />
      )}

      {/* Exercise 3-dot menu — rendered as Modal so it floats above the list.
          Scales/fades in from the tapped button's corner and reverses on close;
          menuRendered keeps the Modal mounted through the close animation
          (openMenuIdx itself goes null immediately). */}
      <Modal
        visible={menuRendered}
        transparent
        animationType="none"
        onRequestClose={() => setOpenMenuIdx(null)}
        // iOS-only, and the whole point: nothing queued by a menu item may be
        // presented until UIKit says this view controller is gone.
        onDismiss={runAfterMenuDismiss}
      >
        {/* Gated on openMenuIdx, not menuRendered — a Modal lingering through
            its close animation (or stuck) must never keep a full-screen
            touch-catcher over the screen. */}
        {openMenuIdx !== null && (
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setOpenMenuIdx(null)}
          />
        )}
        {renderedMenuIdx !== null && (
          <Animated.View
            onLayout={e => setMenuHeight(e.nativeEvent.layout.height)}
            style={[
              styles.exMenu,
              {
                top: exMenuTop,
                right: menuPosition.right,
                backgroundColor: colors.background,
                borderColor: colors.border,
                opacity: exMenuAnim,
                transform: [{ scale: exMenuAnim.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }],
                transformOrigin: 'top right',
              },
            ]}
          >
            <TouchableOpacity style={styles.exMenuItem} onPress={() => openAddNotes(renderedMenuIdx!)}>
              <Ionicons name="create-outline" size={15} color={colors.textPrimary} />
              <Text style={[styles.exMenuText, { color: colors.textPrimary }]}>Add Notes</Text>
            </TouchableOpacity>
            <View style={[styles.exMenuDivider, { backgroundColor: colors.border }]} />
            <TouchableOpacity style={styles.exMenuItem} onPress={() => {
              const ex = exercises[renderedMenuIdx!];
              setOpenMenuIdx(null);
              onViewExerciseHistory?.(ex.name, ex.exercise_template_id, {
                muscleGroup: ex.muscle_group,
                equipment: ex.equipment,
                imageUrl: ex.image_url,
              });
            }}>
              <Ionicons name="bar-chart-outline" size={15} color={colors.textPrimary} />
              <Text style={[styles.exMenuText, { color: colors.textPrimary }]}>View History</Text>
            </TouchableOpacity>
            <View style={[styles.exMenuDivider, { backgroundColor: colors.border }]} />
            <TouchableOpacity style={styles.exMenuItem} onPress={() => startReplaceExercise(renderedMenuIdx!)}>
              <Ionicons name="swap-horizontal-outline" size={15} color={colors.textPrimary} />
              <Text style={[styles.exMenuText, { color: colors.textPrimary }]}>Replace Exercise</Text>
            </TouchableOpacity>
            {hasSupersetPartner(renderedMenuIdx) && (
              <>
                <View style={[styles.exMenuDivider, { backgroundColor: colors.border }]} />
                <TouchableOpacity style={styles.exMenuItem} onPress={() => startSuperset(renderedMenuIdx!)}>
                  <Ionicons name="link-outline" size={15} color={colors.textPrimary} />
                  <Text style={[styles.exMenuText, { color: colors.textPrimary }]}>
                    {exercises[renderedMenuIdx]?.superset_group != null ? 'Add to Superset' : 'Superset With...'}
                  </Text>
                </TouchableOpacity>
              </>
            )}
            {exercises[renderedMenuIdx]?.superset_group != null && (
              <>
                <View style={[styles.exMenuDivider, { backgroundColor: colors.border }]} />
                <TouchableOpacity style={styles.exMenuItem} onPress={() => leaveSuperset(renderedMenuIdx!)}>
                  <Ionicons name="unlink-outline" size={15} color={colors.textPrimary} />
                  <Text style={[styles.exMenuText, { color: colors.textPrimary }]}>Remove from Superset</Text>
                </TouchableOpacity>
              </>
            )}
            {isPremium && targetFor(exercises[renderedMenuIdx], weightUnit, weightSteps) && (
              <>
                <View style={[styles.exMenuDivider, { backgroundColor: colors.border }]} />
                <TouchableOpacity style={styles.exMenuItem} onPress={() => showNextTarget(renderedMenuIdx!)}>
                  <Ionicons name="trending-up-outline" size={15} color={colors.textPrimary} />
                  <Text style={[styles.exMenuText, { color: colors.textPrimary }]}>Today's Target</Text>
                </TouchableOpacity>
              </>
            )}
            {isPremium && !!exercises[renderedMenuIdx]?.exercise_template_id && exercises[renderedMenuIdx].exercise_type !== 'cardio' && (
              <>
                <View style={[styles.exMenuDivider, { backgroundColor: colors.border }]} />
                <TouchableOpacity style={styles.exMenuItem} onPress={() => startSwapExercise(renderedMenuIdx!)}>
                  <Ionicons name="git-compare-outline" size={15} color={colors.textPrimary} />
                  <Text style={[styles.exMenuText, { color: colors.textPrimary }]}>Alternatives</Text>
                </TouchableOpacity>
              </>
            )}
            {exercises.length > 1 && (
              <>
                <View style={[styles.exMenuDivider, { backgroundColor: colors.border }]} />
                <TouchableOpacity style={styles.exMenuItem} onPress={() => reorderFrom(renderedMenuIdx!)}>
                  <Ionicons name="reorder-three-outline" size={15} color={colors.textPrimary} />
                  <Text style={[styles.exMenuText, { color: colors.textPrimary }]}>Reorder</Text>
                </TouchableOpacity>
              </>
            )}
            <View style={[styles.exMenuDivider, { backgroundColor: colors.border }]} />
            <TouchableOpacity style={styles.exMenuItem} onPress={() => deleteEx(renderedMenuIdx!)}>
              <Ionicons name="trash-outline" size={15} color={colors.danger} />
              <Text style={[styles.exMenuText, { color: colors.danger }]}>Remove</Text>
            </TouchableOpacity>
          </Animated.View>
        )}
      </Modal>

      {/* Numeric keyboard toolbar — absolutely positioned at the measured
          keyboard overlap (native InputAccessoryView is broken on the New
          Architecture, and KeyboardAvoidingView mis-measures in nested
          navigators). Android's adjustResize shrinks the window, so 0 works. */}
      {keyboardVisible && focusedInput && (
        <View style={[styles.keyboardAccessory, styles.floatingKeyboardBar, { bottom: Platform.OS === 'ios' ? kbOverlap : 0 }]}>
          <View style={styles.keyboardAdjRow}>
            <TouchableOpacity
              style={styles.keyboardAdjBtn}
              onPress={() => adjustNumericField(focusedInput.exIdx, focusedInput.setIdx, focusedInput.field, focusedInput.field === 'weight' ? -weightDelta : -1)}
            >
              <Text style={styles.keyboardAdjText}>
                {focusedInput.field === 'weight' ? `-${weightDelta}` : '−1 rep'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.keyboardAdjBtn}
              onPress={() => adjustNumericField(focusedInput.exIdx, focusedInput.setIdx, focusedInput.field, focusedInput.field === 'weight' ? weightDelta : 1)}
            >
              <Text style={styles.keyboardAdjText}>
                {focusedInput.field === 'weight' ? `+${weightDelta}` : '+1 rep'}
              </Text>
            </TouchableOpacity>
            {focusedInput.field === 'weight' && showPlateCalc && (
              <TouchableOpacity
                style={styles.keyboardAdjBtn}
                onPress={() => { setPlateCalcTarget(focusedInput); Keyboard.dismiss(); }}
              >
                <Ionicons name="barbell-outline" size={18} color={colors.textPrimary} />
                <Text style={styles.keyboardAdjText}>Plates</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.keyboardAdjBtn, styles.keyboardNextBtn]}
              onPress={focusNextInput}
              accessibilityLabel="Next field"
            >
              <Ionicons name="checkmark" size={20} color={colors.accentText} />
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            onPress={() => { Keyboard.dismiss(); setFocusedInput(null); }}
            style={styles.keyboardDismissBtn}
            accessibilityRole="button"
            accessibilityLabel="Hide keyboard"
          >
            <Ionicons name="chevron-down" size={20} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>
      )}

      {/* Plate Calculator Modal */}
      <PlateCalculatorModal
        visible={plateCalcTarget !== null}
        targetWeight={
          plateCalcTarget
            ? exercises[plateCalcTarget.exIdx]?.sets[plateCalcTarget.setIdx]?.weight ?? ''
            : ''
        }
        weightUnit={weightUnit}
        onClose={() => setPlateCalcTarget(null)}
      />

      {/* RPE Picker Modal */}
      <Modal
        visible={rpePickerTarget !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setRpePickerTarget(null)}
      >
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={() => setRpePickerTarget(null)}
        />
        <View style={[styles.rpeModal, { backgroundColor: colors.surface }]}>
          <View style={[styles.rpeModalHandle, { backgroundColor: colors.border }]} />
          <View style={styles.rpeModalHeader}>
            <Text style={[styles.rpeModalTitle, { color: colors.textPrimary }]}>Rate of Perceived Exertion</Text>
            <TouchableOpacity
              onPress={() => setRpePickerTarget(null)}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Close RPE picker"
            >
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.rpeScroll}
          >
            {RPE_LABELS.map(({ value, desc }) => {
              const currentRpe = rpePickerTarget
                ? exercises[rpePickerTarget.exIdx]?.sets[rpePickerTarget.setIdx]?.rpe
                : undefined;
              const selected = currentRpe === String(value);
              return (
                <TouchableOpacity
                  key={value}
                  style={[
                    styles.rpeItem,
                    { borderColor: colors.border },
                    selected && { backgroundColor: colors.accent, borderColor: colors.accent },
                  ]}
                  onPress={() => {
                    if (!rpePickerTarget) return;
                    setExercises(prev => prev.map((ex, i) => {
                      if (i !== rpePickerTarget.exIdx) return ex;
                      return {
                        ...ex,
                        sets: ex.sets.map((s, j) =>
                          j === rpePickerTarget.setIdx ? { ...s, rpe: String(value) } : s
                        ),
                      };
                    }));
                    setRpePickerTarget(null);
                  }}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.rpeItemNum, { color: selected ? colors.accentText : colors.textPrimary }]}>
                    {value}
                  </Text>
                  <Text style={[styles.rpeItemDesc, { color: selected ? colors.accentText : colors.textSecondary }]}>
                    {desc}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </Modal>

      {/* Set Type Picker Modal */}
      <Modal
        visible={setTypePickerTarget !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSetTypePickerTarget(null)}
      >
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={() => setSetTypePickerTarget(null)}
        />
        {/* Only four short options, so the sheet stays compact: a 2x2 grid
            instead of full-width rows, and the bottom padding tracks the safe
            area rather than the fixed spacing.xl * 2 the taller RPE sheet needs. */}
        <View
          style={[
            styles.rpeModal,
            { backgroundColor: colors.surface, paddingBottom: insets.bottom + spacing.md },
          ]}
        >
          <View style={[styles.rpeModalHandle, { backgroundColor: colors.border }]} />
          <View style={styles.setTypeHeader}>
            <Text style={[styles.rpeModalTitle, { color: colors.textPrimary }]}>Set Type</Text>
            <TouchableOpacity
              onPress={() => setSetTypePickerTarget(null)}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Close set type picker"
            >
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          <View style={styles.setTypeGrid}>
            {SET_TYPES.map(t => {
              const current = setTypePickerTarget
                ? ((exercises[setTypePickerTarget.exIdx]?.sets[setTypePickerTarget.setIdx]?.set_type as SetType) ?? 'N')
                : 'N';
              const selected = current === t;
              const tc = SET_TYPE_COLORS[t];
              return (
                <TouchableOpacity
                  key={t}
                  style={[
                    styles.setTypeTile,
                    { borderColor: selected ? tc : colors.border },
                    selected && { backgroundColor: tc + '18' },
                  ]}
                  activeOpacity={0.75}
                  onPress={() => {
                    if (setTypePickerTarget) {
                      applySetType(setTypePickerTarget.exIdx, setTypePickerTarget.setIdx, t);
                    }
                    setSetTypePickerTarget(null);
                  }}
                >
                  <View style={[styles.setTypeBadge, { borderColor: tc }]}>
                    <Text style={[styles.setTypeBadgeText, { color: tc }]}>{t}</Text>
                  </View>
                  <Text
                    style={[styles.setTypeLabel, { color: colors.textPrimary }]}
                    numberOfLines={1}
                  >
                    {SET_TYPE_NAMES[t]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </Modal>

      <UndoBar
        visible={pendingUndo !== null}
        undoKey={pendingUndo}
        message={pendingUndo?.message ?? ''}
        onUndo={runUndo}
        onDismiss={() => setPendingUndo(null)}
        bottomOffset={insets.bottom}
      />

      {/* PR banner — slides down from top, auto-dismisses */}
      {prBanner && (
        <Animated.View
          style={[
            styles.prBanner,
            {
              top: insets.top + 8,
              opacity: prAnim,
              transform: [{ translateY: prAnim.interpolate({ inputRange: [0, 1], outputRange: [-60, 0] }) }],
            },
          ]}
          pointerEvents="none"
        >
          <Ionicons name="trophy" size={22} color={colors.prGold} />
          <View style={styles.prBannerText}>
            <Text style={styles.prBannerTitle}>New PR</Text>
            <Text style={styles.prBannerExercise} numberOfLines={1}>{prBanner.name}</Text>
            <Text style={styles.prBannerType}>{prBanner.type}</Text>
          </View>
        </Animated.View>
      )}
    </View>
  );
}

import { type Colors } from '../context/ThemeContext';
import { motionTiming, motionSpring } from '../utils/motion';

const createStyles = (colors: Colors) => StyleSheet.create({
  container: { paddingBottom: spacing.xl * 2 },
  formSection: { paddingHorizontal: spacing.md },
  reorderCancelText: { fontSize: typography.fontSize.md, color: colors.textSecondary },
  reorderContent: { padding: spacing.md, paddingBottom: spacing.xl * 2 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerBtn: { width: 60 },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.warmup + '1F',
    borderBottomWidth: 1,
    borderBottomColor: colors.warmup + '55',
  },
  offlineBannerText: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: typography.fontSize.sm,
    fontWeight: '600',
    lineHeight: 19,
  },
  headerTitle: { fontSize: typography.fontSize.lg, fontWeight: '700', color: colors.textPrimary },
  saveText: { fontSize: typography.fontSize.md, fontWeight: '700', color: colors.save, textAlign: 'right' },

  addExBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.accent,
    borderRadius: spacing.sm,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  addExBtnText: { color: colors.accentText, fontWeight: '600', fontSize: typography.fontSize.md },

  discardBtn: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  discardBtnText: { fontSize: typography.fontSize.sm, fontWeight: '600' },

  // Exercise 3-dot popup menu
  exMenu: {
    position: 'absolute',
    width: 180,
    borderRadius: 10,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 8,
  },
  exMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  exMenuText: { fontSize: typography.fontSize.sm, fontWeight: '500', flex: 1 },
  exMenuDivider: { height: 1, marginHorizontal: 0 },

  keyboardAccessory: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  floatingKeyboardBar: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  keyboardAdjRow: {
    flex: 1,
    flexDirection: 'row',
    gap: spacing.sm,
  },
  keyboardAdjBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: 44,
    paddingVertical: spacing.sm,
    borderRadius: spacing.sm,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  keyboardNextBtn: {
    flex: 0,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  keyboardAdjText: {
    fontSize: typography.fontSize.md,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  keyboardDismissBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },

  rpeModal: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: spacing.xl * 2,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 12,
  },
  rpeModalHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  rpeModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rpeModalTitle: {
    fontSize: typography.fontSize.md,
    fontWeight: '700',
  },
  rpeScroll: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  rpeItem: {
    width: 110,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: spacing.sm,
    borderWidth: 1,
    alignItems: 'center',
    gap: 6,
  },
  rpeItemNum: {
    fontSize: 34,
    fontWeight: '800',
    lineHeight: 38,
  },
  rpeItemDesc: {
    fontSize: typography.fontSize.xs,
    textAlign: 'center',
    lineHeight: 14,
  },

  setTypeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xs,
  },
  setTypeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
  },
  setTypeTile: {
    // flexBasis under half leaves room for the gap, so exactly two tiles
    // sit per row and the four options land as a 2x2 block
    flexBasis: '47%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderRadius: spacing.xs,
  },
  setTypeBadge: {
    borderWidth: 1,
    borderRadius: 4,
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setTypeBadgeText: {
    fontSize: typography.fontSize.sm,
    fontWeight: '700',
  },
  setTypeLabel: {
    flexShrink: 1,
    fontSize: typography.fontSize.sm,
    fontWeight: '600',
  },

  prBanner: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.prGoldBorder,
    borderRadius: 14,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    shadowColor: colors.prGoldBorder,
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 10,
    zIndex: 100,
  },
  prBannerText: { flex: 1 },
  prBannerTitle: {
    fontSize: typography.fontSize.sm,
    fontWeight: '700',
    color: colors.prGold,
    letterSpacing: 0.4,
  },
  prBannerExercise: {
    fontSize: typography.fontSize.md,
    fontWeight: '600',
    color: colors.textPrimary,
    marginTop: 1,
  },
  prBannerType: {
    fontSize: typography.fontSize.xs,
    fontWeight: '600',
    color: colors.textSecondary,
    marginTop: 2,
  },

  templateDividerSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  templateDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  templateDividerText: {
    marginHorizontal: spacing.sm,
    fontSize: typography.fontSize.sm,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  templateScrollContent: {
    gap: spacing.sm,
    paddingBottom: spacing.sm,
  },
  templateChip: {
    borderRadius: spacing.sm,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minWidth: 120,
    maxWidth: 180,
  },
  templateChipName: {
    fontSize: typography.fontSize.sm,
    fontWeight: '700',
  },
  templateChipSub: {
    fontSize: typography.fontSize.xs,
    marginTop: 2,
  },
});
