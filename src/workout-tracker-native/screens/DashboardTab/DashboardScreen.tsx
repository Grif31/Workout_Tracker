import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Alert, Image,
  ActivityIndicator, Animated, ScrollView, PanResponder, Modal, RefreshControl, Easing,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { DashboardStackParamsList } from '../../navigation/types';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { useGpsRunStatus } from '../../context/GpsRunContext';
import { useWorkoutSession } from '../../context/WorkoutSessionContext';
import { alertActivityInProgress, alertWorkoutInProgress } from '../../utils/sessionConflict';
import { useTheme, type Colors } from '../../context/ThemeContext';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { toDisplayVolume, WeightUnit, GPS_DISTANCE_UNIT_KEY, toDisplayDistance, toKm, roundTenth, type DistanceUnit } from '../../utils/units';
import { fmtDuration } from '../../utils/cardioFormat';
import { parseApiDate, toLocalDateStr } from '../../utils/date';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { HOME_STREAK_TYPE_KEY, PROFILE_FRAME_RANK_KEY, WEEKLY_GOAL_KEY } from '../../constants/storageKeys';
import { apiFetch, isNetworkError, resolveMediaUrl } from '../../utils/api';
import {
  announceFlushResult, discardStuckWorkout, flushQueue, getPendingCount, getStuckCount, getStuckWorkouts,
  isUploading, onPendingCountChange, onStuckCountChange, onUploadingChange, onWorkoutsUploaded,
  retryStuckWorkout, type StuckWorkout,
} from '../../utils/offlineQueue';
import { animateNextLayout } from '../../utils/layoutAnimation';
import { showToast } from '../../utils/toast';
import { answered, appCache, useRefetchGate } from '../../utils/appCache';
import { LaurelBranch } from '../../components/LaurelWreath';
import { WEEKLY_SUMMARY_LAST_SHOWN_KEY } from './WeeklySummaryScreen';
import SectionRule from '../../components/SectionRule';
import PressableScale from '../../components/PressableScale';
import StreakFlame from '../../components/StreakFlame';
import ProfileAvatarFrame, { frameOverflow } from '../../components/ProfileAvatarFrame';
import Collapsible, { useCollapseAnim } from '../../components/Collapsible';
import { activeDayFilter, cardSize, defaultLayout, fixedHomeLayout, loadDashboardLayout, packRows, saveDashboardLayout, type DashboardLayout } from '../../utils/dashboardLayout';
import { CARD_SIZES, DASHBOARD_CARDS, HOME_CUSTOMIZATION_ENABLED, type CardSize, type DashboardCardId } from '../../constants/dashboardCards';
import WeeklyGoalCard from '../../components/dashboard/WeeklyGoalCard';
import GreekRankCard from '../../components/dashboard/GreekRankCard';
import { GREEK_RANK_CACHED_KEY } from '../../constants/storageKeys';
import type { GreekRankData } from '../../utils/greekRank';
import DraggableList from '../../components/DraggableList';
import { writeWidgetSnapshot, writeWidgetWeek } from '../../utils/widgetData';
import { buildRoutine } from '../../utils/widgetSnapshot';
import { buildTemplatePrefill, parseProgramming, type TemplateExercise } from '../../utils/templatePrefill';
import { routineRotation, type RotationWorkout } from '../../utils/routineRotation';
import { motionTiming, motionSpring } from '../../utils/motion';

const GREETINGS = [
  'Ready to work out', 'Welcome back', 'Ready to train', "Let's work out",
  'Crush it today', 'Train hard today', 'Make today count',
  'Stronger every day', 'Time to sweat', 'Bring your best',
];

// Monday of the current week as YYYY-MM-DD, local time. Matches the Mon-start
// convention the weekly summary popup and the backend's streak math already use.
function currentWeekMondayStr() {
  const today = new Date();
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7)); // getDay(): 0=Sun
  return toLocalDateStr(monday);
}

function getDailyGreeting() {
  const key = toLocalDateStr(new Date());
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) % 1e9;
  return GREETINGS[Math.abs(hash) % GREETINGS.length];
}


type User = {
  id: number; username: string; email: string; name?: string | null;
  active_routine_id?: number | null; profile_pic_url?: string | null;
};
type Workout = {
  id: number; name: string; notes: string; date: Date;
  duration?: number; volume?: number; total_reps?: number;
  num_exercises?: number; muscles?: string[]; pr_count?: number;
  workout_type?: string; cardio_duration?: number; distance?: number; distance_unit?: string;
};
type RoutineDay = {
  id: number; day_order: number; label: string;
  workout_template: { id: number; name: string; exercises: TemplateExercise[]; programming_json?: string | null };
};
type ActiveRoutine = { id: number; name: string; days: RoutineDay[] };
type StreakType = 'weekly' | 'monthly' | 'daily';

type Props = NativeStackScreenProps<DashboardStackParamsList, 'DashboardHome'>;

const ARRANGE_ROW_HEIGHT = 64;

// ─── This Week Calendar ──────────────────────────────────────────────────────
function WeekCalendar({
  workoutDates,
  selectedDate,
  onSelectDate,
}: {
  workoutDates: string[];
  selectedDate: string | null;
  onSelectDate: (date: string) => void;
}) {
  const { colors } = useTheme();
  const calStyles = useMemo(() => createCalStyles(colors), [colors]);
  const [weekOffset, setWeekOffset] = useState(0); // 0 = current week, -1 = last week

  const today = new Date();
  const todayStr = toLocalDateStr(today);
  const dayOfWeek = today.getDay();
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((dayOfWeek + 6) % 7) + weekOffset * 7);

  const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const workoutSet = new Set(workoutDates);

  const goBack = () => setWeekOffset(o => o - 1);
  const goForward = () => setWeekOffset(o => Math.min(0, o + 1));

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderRelease: (_, g) => {
        if (g.dx < -40) goForward();
        else if (g.dx > 40) goBack();
      },
    })
  ).current;

  const slideAnim     = useRef(new Animated.Value(0)).current;
  const prevOffsetRef = useRef(weekOffset);
  const isFirstRef    = useRef(true);

  useEffect(() => {
    if (isFirstRef.current) { isFirstRef.current = false; return; }
    const dir = weekOffset < prevOffsetRef.current ? -1 : 1;
    prevOffsetRef.current = weekOffset;
    slideAnim.setValue(dir * 50);
    motionSpring(slideAnim, { toValue: 0, useNativeDriver: true, damping: 20, stiffness: 200, mass: 0.8 }).start();
  }, [weekOffset]);

  const weekLabel = weekOffset === 0
    ? 'This Week'
    : weekOffset === -1
    ? 'Last Week'
    : `Week of ${monday.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;

  return (
    <View>
      <View style={calStyles.weekNav}>
        <TouchableOpacity onPress={goBack} hitSlop={8}>
          <Ionicons name="chevron-back" size={18} color={colors.textSecondary} />
        </TouchableOpacity>
        <Text style={calStyles.weekLabel}>{weekLabel}</Text>
        <TouchableOpacity onPress={goForward} hitSlop={8} disabled={weekOffset === 0}>
          <Ionicons name="chevron-forward" size={18} color={weekOffset === 0 ? colors.border : colors.textSecondary} />
        </TouchableOpacity>
      </View>

      <Animated.View style={[calStyles.row, { transform: [{ translateX: slideAnim }] }]} {...panResponder.panHandlers}>
        {DAY_LETTERS.map((letter, i) => {
          const d = new Date(monday);
          d.setDate(monday.getDate() + i);
          const dateStr = toLocalDateStr(d);
          const isToday = dateStr === todayStr;
          const hasWorkout = workoutSet.has(dateStr);
          const isSelected = dateStr === selectedDate;
          const isFuture = dateStr > todayStr;

          return (
            <TouchableOpacity
              key={i}
              onPress={() => onSelectDate(dateStr)}
              disabled={isFuture}
              style={[
                calStyles.cell,
                isToday && calStyles.cellToday,
                isSelected && calStyles.cellSelected,
                isFuture && calStyles.cellFuture,
              ]}
            >
              <Text style={[calStyles.letter, isToday && calStyles.letterToday, isSelected && calStyles.letterSelected]}>
                {letter}
              </Text>
              <Text style={[calStyles.num, isToday && calStyles.numToday, isSelected && calStyles.numSelected]}>
                {d.getDate()}
              </Text>
              {hasWorkout && <View style={[calStyles.dot, isSelected && calStyles.dotSelected]} />}
            </TouchableOpacity>
          );
        })}
      </Animated.View>
    </View>
  );
}

const createCalStyles = (colors: Colors) => StyleSheet.create({
  weekNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  weekLabel: {
    fontSize: typography.fontSize.sm,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
    marginBottom: spacing.md,
  },
  cell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.xs,
    borderRadius: 6,
    gap: 2,
    minHeight: 54,
    justifyContent: 'center',
  },
  cellToday: { backgroundColor: colors.save + '18', borderWidth: 1, borderColor: colors.save },
  letter: { fontSize: typography.fontSize.xs, fontWeight: '600', color: colors.textSecondary },
  letterToday: { color: colors.save },
  num: { fontSize: typography.fontSize.sm, fontWeight: '700', color: colors.textPrimary },
  numToday: { color: colors.save },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.accent, marginTop: 1 },
  cellSelected: { backgroundColor: colors.save, borderWidth: 1, borderColor: colors.save },
  letterSelected: { color: colors.accentText },
  numSelected: { color: colors.accentText },
  dotSelected: { backgroundColor: colors.accentText },
  cellFuture: { opacity: 0.4 },
});

// Stand-in shapes for Home's top section while the first load runs, so the
// layout doesn't jump from a lone spinner to a full page.
function HomeSkeleton() {
  const { colors } = useTheme();
  const sk = useMemo(() => createSkeletonStyles(colors), [colors]);
  const pulse = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <View style={sk.container} accessibilityLabel="Loading Home" testID="home-skeleton">
      <Animated.View style={{ opacity: pulse }}>
        <View style={[sk.block, sk.streak]} />
        <View style={[sk.block, sk.greetingShort]} />
        <View style={[sk.block, sk.greetingLong]} />
        <View style={[sk.block, sk.logButton]} />
        <View style={[sk.block, sk.trackButton]} />
        <View style={[sk.block, sk.card]} />
        <View style={[sk.block, sk.calendar]} />
        <View style={[sk.block, sk.card]} />
      </Animated.View>
    </View>
  );
}

const createSkeletonStyles = (colors: Colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, padding: spacing.lg },
  block: { backgroundColor: colors.surface, borderRadius: spacing.sm, marginBottom: spacing.md },
  streak: { width: 90, height: 20, alignSelf: 'center', marginBottom: spacing.sm },
  greetingShort: { width: 120, height: 14, marginBottom: spacing.xs },
  greetingLong: { width: 200, height: 26 },
  logButton: { height: 52 },
  trackButton: { height: 36 },
  card: { height: 96 },
  calendar: { height: 80 },
});

// Home's framed avatar: sized to the two-line greeting beside it.
// Long enough to read "<name> uploaded" before the card folds away
const UPLOADED_CARD_MS = 2500;
const AVATAR_FRAME_SIZE = 44;
const AVATAR_SIZE = 38;

// ─── Main Screen ─────────────────────────────────────────────────────────────
export default function DashboardScreen({ navigation }: Props) {
  const { user: authUser } = useAuth();
  const { trackingState: gpsTrackingState } = useGpsRunStatus();
  const { session: minimizedWorkout } = useWorkoutSession();
  const { colors, accentPreset } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  // Starts from the profile PreloadScreen just fetched. The refetch gate below
  // counts that preload as this screen's first /api/me, so without this seed
  // the greeting name and weight unit stayed empty until the cache went stale
  // (a minute, or the next save) and Home was revisited.
  const [user, setUser] = useState<User | undefined>(() => appCache.get<User>('me') ?? undefined);
  const weightUnit: WeightUnit = (user as any)?.weight_unit === 'kg' ? 'kg' : 'lbs';
  // Non-breaking spaces inside the name mean a wrap can only happen between
  // the greeting and the name -- never mid-name -- so a long name moves to
  // the second line as a whole instead of splitting across both lines.
  // The logged-in user covers an empty cache: login already returned the name.
  const displayName = (user?.name || user?.username || authUser?.name || authUser?.username || '')
    .replace(/ /g, ' ');
  // Same photo and frame as the Profile card. The frame is whichever one the
  // user equipped on Greek Rank, re-read on focus since they change it there.
  const profilePicUrl = user?.profile_pic_url ?? authUser?.profile_pic_url;
  const avatarSource = useMemo(() =>
    profilePicUrl
      ? { uri: resolveMediaUrl(profilePicUrl) }
      : require('../../assets/profile-placeholder.png'),
  [profilePicUrl]);
  const [frameRank, setFrameRank] = useState('Neophyte');
  const [activeRoutine, setActiveRoutine] = useState<ActiveRoutine | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState(getPendingCount);
  useEffect(() => onPendingCountChange(setPendingSyncCount), []);
  const [retryingSync, setRetryingSync] = useState(false);
  const [uploading, setUploading] = useState(isUploading);
  useEffect(() => onUploadingChange(setUploading), []);
  // The waiting card turns into "<name> uploaded" for a moment instead of vanishing
  const [justUploaded, setJustUploaded] = useState<string | null>(null);
  const refreshHomeRef = useRef<(force: boolean) => Promise<unknown>>(async () => {});
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsub = onWorkoutsUploaded(list => {
      setJustUploaded(list.length === 1 ? `${list[0].name} uploaded` : `${list.length} workouts uploaded`);
      // The upload's write marked the data stale; Home is often on screen when it lands
      refreshHomeRef.current(false);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        animateNextLayout();
        setJustUploaded(null);
      }, UPLOADED_CARD_MS);
    });
    return () => {
      unsub();
      if (timer) clearTimeout(timer);
    };
  }, []);
  // Workouts the server keeps refusing: never deleted for the user, kept here
  // to retry or delete (TODO.md section 22)
  const [stuckCount, setStuckCount] = useState(getStuckCount);
  useEffect(() => onStuckCountChange(setStuckCount), []);
  const [stuckWorkouts, setStuckWorkouts] = useState<StuckWorkout[]>([]);
  useEffect(() => {
    let alive = true;
    getStuckWorkouts().then(list => { if (alive) setStuckWorkouts(list); }).catch(() => {});
    return () => { alive = false; };
  }, [stuckCount, pendingSyncCount]);
  const [retryingStuckId, setRetryingStuckId] = useState<string | null>(null);
  const retryStuck = async (w: StuckWorkout) => {
    setRetryingStuckId(w.id);
    try {
      const outcome = await retryStuckWorkout(w.id);
      if (outcome === 'synced') showToast(`${w.name} synced`);
      else if (outcome === 'rejected') showToast(`${w.name} still couldn't sync. It's kept here.`);
      else showToast("Couldn't reach the server. Try again when you're online.");
    } finally {
      setRetryingStuckId(null);
      // Refused again changes the reason, not the count, so the list is re-read here
      getStuckWorkouts().then(setStuckWorkouts).catch(() => {});
    }
  };
  const deleteStuck = (w: StuckWorkout) => Alert.alert(
    'Delete this workout?',
    `${w.name} never reached your history, and deleting it can't be undone.`,
    [
      { text: 'Keep It', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { discardStuckWorkout(w.id); } },
    ],
  );
  // mm/dd/yyyy, the app's date style for logged things
  const stuckDate = (d: string | null) => {
    if (!d) return '';
    const day = parseApiDate(d);
    return isNaN(day.getTime()) ? '' : `${day.getMonth() + 1}/${day.getDate()}/${day.getFullYear()}`;
  };
  // Waiting to upload, as opposed to stuck: those have their own card
  const waitingCount = Math.max(0, pendingSyncCount - stuckCount);
  // Automatic flushes only run on reconnect or login, so a workout that failed
  // while online (e.g. the server was down) would otherwise sit here until then.
  const retrySync = async () => {
    setRetryingSync(true);
    try {
      const result = await flushQueue();
      announceFlushResult(result);
      if (result.synced === 0 && getPendingCount() > 0) {
        showToast("Couldn't upload right now. It's still saved on this phone and will keep trying.");
      }
    } finally {
      setRetryingSync(false);
    }
  };
  const [daysVisible, setDaysVisible] = useState(false);
  // No animateNextLayout() here: the day list drives its own height/opacity
  // animation below. Running LayoutAnimation as well made the card's height
  // snap shut on its own schedule while the rows were still fading, which is
  // what made the collapse look broken.
  const toggleDaysVisible = () => setDaysVisible(v => !v);
  // Recent workouts by name and date: routineRotation reads the active
  // routine's position (up next) and this week's done days from them.
  const [routineHistory, setRoutineHistory] = useState<RotationWorkout[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCalDate, setSelectedCalDate] = useState<string | null>(null);
  const [dateWorkouts, setDateWorkouts] = useState<Workout[]>([]);
  const [allWorkoutDates, setAllWorkoutDates] = useState<string[]>([]);
  const [weeklyStreak, setWeeklyStreak] = useState(0);
  const [monthlyStreak, setMonthlyStreak] = useState(0);
  const [dailyStreak, setDailyStreak] = useState(0);
  const [longestDailyStreak, setLongestDailyStreak] = useState(0);
  const [streakType, setStreakTypeState] = useState<StreakType>('weekly');
  const setStreakType = (t: StreakType) => {
    setStreakTypeState(t);
    if (authUser?.id != null) AsyncStorage.setItem(`${HOME_STREAK_TYPE_KEY}_${authUser.id}`, t).catch(() => {});
  };
  // Cardio: totals since Monday, plus the all-time activity count. The card is
  // only worth a slot for someone who actually logs cardio, so the all-time
  // count is what decides whether it renders at all.
  const [weekCardio, setWeekCardio] = useState({ activities: 0, distanceKm: 0, minutes: 0 });
  const [weeklyGoal, setWeeklyGoal] = useState(3);
  const [thisWeekCount, setThisWeekCount] = useState(0);
  const [greekRank, setGreekRank] = useState<{ rank: string | null; score: number | null; heldByGate: boolean }>(
    { rank: null, score: null, heldByGate: false },
  );
  const [distanceUnit, setDistanceUnit] = useState<DistanceUnit>('mi');
  const [streakModalVisible, setStreakModalVisible] = useState(false);

  const [refreshing, setRefreshing] = useState(false);
  const [layout, setLayout] = useState<DashboardLayout>(
    () => (HOME_CUSTOMIZATION_ENABLED ? defaultLayout() : fixedHomeLayout()),
  );
  // Arrange mode swaps the cards for equal-height chips in place, rather than
  // sending the user to a separate screen to arrange a copy of their Home
  const [arranging, setArranging] = useState(false);
  // Rows drag inside the page's ScrollView, which would pan under the finger
  const [dragging, setDragging] = useState(false);
  const hasLoaded = useRef(false);
  // The two responses the widgets' week comes from arrive separately (and the
  // dates call can be skipped as fresh), so each one writes with the latest of
  // both. Seeded from the preload for the same reason.
  const widgetWeek = useRef({
    profileStats: appCache.get<any>('profile_stats'),
    allWorkoutDates: appCache.get<{ dates: string[] }>('workout_dates')?.dates ?? null,
  });


  // ── Active routine: which day is up next ───────────────────────────────────
  const routineDays = useMemo(
    () => [...(activeRoutine?.days ?? [])].sort((a, b) => a.day_order - b.day_order),
    [activeRoutine]
  );
  const rotation = useMemo(
    () => routineRotation(
      routineDays.map(d => d.label),
      routineHistory,
      toLocalDateStr(new Date()),
      currentWeekMondayStr(),
    ),
    [routineDays, routineHistory]
  );
  const nextDay = routineDays[rotation.nextIndex] ?? null;
  const allDoneThisWeek = routineDays.length > 0 && rotation.doneThisWeek.size === routineDays.length;

  // Not written while activeRoutine is still null from the first render: that
  // would clear the widget's routine on every app open. fetchUser writes the
  // null itself when the user really has no active routine.
  useEffect(() => {
    if (activeRoutine) writeWidgetSnapshot(authUser?.id, { routine: buildRoutine(activeRoutine, [], new Date(), rotation.nextIndex) });
  }, [activeRoutine, rotation.nextIndex, authUser?.id]);

  useEffect(() => {
    writeWidgetSnapshot(authUser?.id, { accent: { dark: accentPreset.value, light: accentPreset.light } });
  }, [accentPreset, authUser?.id]);

  const logRoutineDay = (day: RoutineDay) => navigation.navigate('WorkoutLog', {
    prefill: buildTemplatePrefill(
      day.label,
      day.workout_template.exercises,
      parseProgramming(day.workout_template.programming_json),
    ),
    editMode: false,
  });

  const expandAnim = useCollapseAnim(daysVisible);

  // Populate from preload cache instantly on mount
  useEffect(() => {
    const rw = appCache.get<Workout[]>('recent_workouts');
    const wd = appCache.get<{ dates: string[] }>('workout_dates');
    const ps = appCache.get<any>('profile_stats');
    const me = appCache.get<any>('me');
    const gr = appCache.get<GreekRankData>('greek_rank');
    if (rw) setWorkouts(rw);
    if (wd) setAllWorkoutDates(wd.dates ?? []);
    if (ps) {
      setWeeklyStreak(ps.current_streak ?? 0);
      setMonthlyStreak(ps.current_monthly_streak ?? 0);
      setDailyStreak(ps.current_daily_streak ?? 0);
      setLongestDailyStreak(ps.longest_daily_streak ?? 0);
    }
    if (gr) setGreekRank({ rank: gr.greek_rank ?? null, score: gr.greek_score ?? null, heldByGate: !!gr.held_by_gate });
    if (me?.active_routine_id) fetchActiveRoutine(me.active_routine_id);
    if (rw || me) {
      setLoading(false);
      hasLoaded.current = true;
    }
  }, []);

  // Auto-popup: at most once per week, if last week had >=1 workout. Not part
  // of the Promise.all below — this shouldn't hold up the dashboard's own
  // loading state, it's a secondary check.
  const checkWeeklySummaryPopup = async () => {
    const uid = authUser?.id;
    if (!uid) return;
    try {
      const today = new Date();
      const mondayOffset = (today.getDay() + 6) % 7; // getDay(): 0=Sun → offset back to Monday
      const monday = new Date(today);
      monday.setDate(today.getDate() - mondayOffset);
      const mondayStr = toLocalDateStr(monday);

      const key = `${WEEKLY_SUMMARY_LAST_SHOWN_KEY}_${uid}`;
      const lastShown = await AsyncStorage.getItem(key);
      if (lastShown === mondayStr) return; // already checked/shown this week

      const res = await apiFetch('/api/stats/weekly-summary');
      if (!res.ok) return;
      const data = await res.json();
      await AsyncStorage.setItem(key, mondayStr);
      if (data.workouts >= 1) {
        navigation.navigate('WeeklySummary', { data });
      }
    } catch { /* silently fail — this is a nice-to-have, not critical */ }
  };

  // Seeded from the preload so the first focus, a moment after it, doesn't
  // repeat the requests the mount effect above just painted from.
  const refetchIfStale = useRefetchGate(() => ({
    me: appCache.stampOf('me'),
    recent: appCache.stampOf('recent_workouts'),
    dates: appCache.stampOf('workout_dates'),
    greek: appCache.stampOf('greek_rank'),
  }));

  // fetchStreak is never gated: its query carries the weekly goal, which lives
  // in AsyncStorage and changes without a write that would mark data stale.
  const refreshHome = (force: boolean) => Promise.all([
    refetchIfStale('me', fetchUser, force),
    refetchIfStale('recent', fetchRecentWorkouts, force),
    refetchIfStale('week', fetchRoutineHistory, force),
    refetchIfStale('dates', fetchAllWorkoutDates, force),
    fetchStreak(),
    // Ungated: a workout on this day may have been edited or deleted since it loaded
    ...(selectedCalDateRef.current ? [fetchDateWorkouts(selectedCalDateRef.current)] : []),
    ...(HOME_CUSTOMIZATION_ENABLED ? [refetchIfStale('greek', fetchGreekRank, force)] : []),
  ]);
  refreshHomeRef.current = refreshHome;

  useFocusEffect(useCallback(() => {
    const firstLoad = !hasLoaded.current;
    if (firstLoad) setLoading(true);
    refreshHome(false).finally(() => {
      setLoading(false);
      hasLoaded.current = true;
    });
    checkWeeklySummaryPopup();
    // Re-read on focus: arrange mode saves as the user drags.
    // authUser, not the /api/me copy below, which is undefined on first render
    if (HOME_CUSTOMIZATION_ENABLED) loadDashboardLayout(authUser?.id).then(setLayout);
    if (authUser?.id != null) {
      AsyncStorage.getItem(`${GPS_DISTANCE_UNIT_KEY}_${authUser.id}`)
        .then(v => { if (v === 'km' || v === 'mi') setDistanceUnit(v); })
        .catch(() => { /* keep the default */ });
      AsyncStorage.getItem(`${HOME_STREAK_TYPE_KEY}_${authUser.id}`)
        .then(v => { if (v === 'weekly' || v === 'monthly' || v === 'daily') setStreakTypeState(v); })
        .catch(() => { /* keep weekly */ });
      AsyncStorage.getItem(`${PROFILE_FRAME_RANK_KEY}_${authUser.id}`)
        .then(v => { if (v) setFrameRank(v); })
        .catch(() => { /* keep Neophyte */ });
    }
  }, [authUser?.id]));

  // Home fades in once, when the first load finishes; later refreshes update in place
  const contentAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!loading) motionTiming(contentAnim, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [loading, contentAnim]);

  const handleRefresh = () => {
    setRefreshing(true);
    refreshHome(true).finally(() => setRefreshing(false));
  };

  const fetchUser = async () => {
    try {
      const res = await apiFetch('/api/me');
      if (!res.ok) return answered(res);
      const data = await res.json();
      setUser(data);
      if (data.active_routine_id) fetchActiveRoutine(data.active_routine_id);
      else {
        setActiveRoutine(null);
        writeWidgetSnapshot(authUser?.id, { routine: null });
      }
    } catch (err) {
      if (!isNetworkError(err)) Alert.alert("Couldn't Load Profile", 'Try again in a moment.');
      return false;
    }
  };

  const fetchActiveRoutine = async (routineId: number) => {
    try {
      const res = await apiFetch(`/api/routines/${routineId}`);
      if (res.ok) setActiveRoutine(await res.json());
    } catch { /* silently fail */ }
  };

  const fetchRecentWorkouts = async () => {
    try {
      const res = await apiFetch('/api/workouts/recent');
      if (!res.ok) return answered(res);
      setWorkouts(await res.json());
    } catch (err) {
      if (!isNetworkError(err)) Alert.alert("Couldn't Load Workouts", 'Try again in a moment.');
      return false;
    }
  };

  // Separate from fetchRecentWorkouts: /api/workouts/recent caps at 5 rows.
  // The rotation needs enough history to find the last routine day logged
  // among other workouts, and to see a two-week layoff.
  const fetchRoutineHistory = async () => {
    try {
      const res = await apiFetch('/api/workouts?page=1&per_page=50');
      if (!res.ok) return answered(res);
      const data = await res.json();
      const history: RotationWorkout[] = (data.workouts ?? []).map((w: Workout) => ({ id: w.id, name: w.name ?? '', date: String(w.date) }));
      setRoutineHistory(history);
      // The Coach tab's Plans reads the same rotation for its Up Next
      appCache.set('routine_history', history);
    } catch {
      return false; // the card falls back to day 1
    }
  };

  // The latest day asked for. A response for any other day is dropped, so
  // tapping two days quickly can't land the first day's list under the second.
  const selectedCalDateRef = useRef<string | null>(null);
  const fetchDateWorkouts = async (dateStr: string) => {
    try {
      const res = await apiFetch(`/api/workouts?date=${dateStr}`);
      const list = res.ok ? await res.json() : [];
      if (selectedCalDateRef.current === dateStr) setDateWorkouts(list);
    } catch {
      if (selectedCalDateRef.current === dateStr) setDateWorkouts([]);
    }
  };

  const handleCalendarSelect = (dateStr: string) => {
    // Tapping the already-selected date deselects it
    if (dateStr === selectedCalDate) {
      selectedCalDateRef.current = null;
      setSelectedCalDate(null);
      setDateWorkouts([]);
      return;
    }
    selectedCalDateRef.current = dateStr;
    setSelectedCalDate(dateStr);
    setDateWorkouts([]);
    fetchDateWorkouts(dateStr);
  };

  const fetchAllWorkoutDates = async () => {
    try {
      const res = await apiFetch('/api/workouts/dates');
      if (!res.ok) return answered(res);
      const data = await res.json();
      setAllWorkoutDates(data.dates ?? []);
      widgetWeek.current.allWorkoutDates = data.dates ?? [];
      writeWidgetWeek(authUser?.id, widgetWeek.current);
    } catch {
      return false;
    }
  };

  const fetchGreekRank = async () => {
    try {
      const cached = await AsyncStorage.getItem(GREEK_RANK_CACHED_KEY);
      if (cached) setGreekRank(prev => (prev.rank ? prev : { rank: cached, score: null, heldByGate: false }));
      const res = await apiFetch('/api/stats/greek-rank');
      if (!res.ok) return answered(res);
      const data: GreekRankData = await res.json();
      setGreekRank({
        rank: data.greek_rank ?? null,
        score: data.greek_score ?? null,
        heldByGate: !!data.held_by_gate,
      });
      if (data.greek_rank) AsyncStorage.setItem(GREEK_RANK_CACHED_KEY, data.greek_rank).catch(() => {});
    } catch {
      return false; // the card shows its cached or empty state
    }
  };

  const fetchStreak = async () => {
    try {
      const goalRaw = await AsyncStorage.getItem(`${WEEKLY_GOAL_KEY}_${authUser?.id}`);
      const weeklyGoal = goalRaw ? (parseInt(goalRaw, 10) || 3) : 3;
      setWeeklyGoal(weeklyGoal);
      const res = await apiFetch(`/api/stats/profile?weekly_goal=${weeklyGoal}`);
      if (res.ok) {
        const data = await res.json();
        const ws = data.current_streak ?? 0;
        setWeeklyStreak(ws);
        widgetWeek.current.profileStats = data;
        writeWidgetWeek(authUser?.id, widgetWeek.current);
        setMonthlyStreak(data.current_monthly_streak ?? 0);
        setDailyStreak(data.current_daily_streak ?? 0);
        setLongestDailyStreak(data.longest_daily_streak ?? 0);
        setThisWeekCount(data.this_week_count ?? 0);
        setWeekCardio({
          activities: data.week_cardio_activities ?? 0,
          distanceKm: data.week_cardio_distance_km ?? 0,
          minutes: data.week_cardio_minutes ?? 0,
        });
      }
    } catch { /* silently fail */ }
  };


  if (loading) return <HomeSkeleton />;

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.fill, { opacity: contentAnim, transform: [{ translateY: contentAnim.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}>
      <ScrollView
        scrollEnabled={!dragging}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.accent} colors={[colors.accent]} />}
      >
          {(() => {
            const streakDisplay = streakType === 'weekly'
              ? { value: weeklyStreak, unit: 'wk' }
              : streakType === 'monthly'
              ? { value: monthlyStreak, unit: 'mo' }
              : { value: dailyStreak, unit: 'd' };
            return (
              <>
              {/* The streak sits on its own row above the greeting: sharing a
                  row squeezed the greeting into the width left over and cut
                  off longer names. Equal flex spacers either side keep it
                  dead centre. */}
              <View style={styles.topbar}>
                <View style={styles.topbarSide} />
                <TouchableOpacity
                  onPress={() => setStreakModalVisible(true)}
                  style={styles.streakBadge}
                  accessibilityRole="button"
                  accessibilityLabel="Change streak type"
                >
                  <StreakFlame
                    size={20}
                    active={streakDisplay.value > 0}
                    inactiveColor={colors.textSecondary}
                    testID="streak-flame"
                  />
                  <Text style={styles.streakCount}>{streakDisplay.value}{streakDisplay.unit}</Text>
                  <Text style={styles.streakLabel}>Streak</Text>
                </TouchableOpacity>
                <View style={styles.topbarSide} />
              </View>

              <View style={styles.greetingBlock}>
                {/* The name flexes and truncates so a long one shortens itself
                    rather than pushing the button off the row. */}
                <View style={styles.greetingTextBlock}>
                  <Text style={styles.greetingText} numberOfLines={1}>{getDailyGreeting()},</Text>
                  <Text style={styles.greetingName} numberOfLines={1}>{displayName}</Text>
                </View>
                {/* Opens the Profile tab as a tab-bar tap would. Naming its root
                    screen with initial: false would stack Profile on itself. */}
                <TouchableOpacity
                  onPress={() => (navigation as any).navigate('ProfileTab')}
                  // Only the Aretē wreath draws outside the ring; keep it off the edge.
                  style={[styles.avatarButton, { marginRight: frameOverflow(frameRank, AVATAR_FRAME_SIZE, AVATAR_SIZE) }]}
                  accessibilityRole="button"
                  accessibilityLabel="Open your profile"
                  testID="home-avatar"
                >
                  <Image source={avatarSource} style={styles.avatarImage} />
                  <ProfileAvatarFrame rankName={frameRank} size={AVATAR_FRAME_SIZE} avatarSize={AVATAR_SIZE} />
                </TouchableOpacity>
                {HOME_CUSTOMIZATION_ENABLED && (
                  <TouchableOpacity
                    onPress={() => setArranging(v => !v)}
                    style={styles.customizeButton}
                    accessibilityRole="button"
                    accessibilityLabel={arranging ? 'Done customizing dashboard' : 'Customize your dashboard'}
                  >
                    {arranging
                      ? <Text style={[styles.doneText, { color: colors.accent }]}>Done</Text>
                      : <Ionicons name="options-outline" size={20} color={colors.textSecondary} />}
                  </TouchableOpacity>
                )}
              </View>
              </>
            );
          })()}

          <PressableScale
            accessibilityRole="button"
            style={styles.logButton}
            onPress={() => {
              // A minimized workout is resumed; a run in progress is said so here, not
              // by opening a screen that closes itself
              if (!minimizedWorkout && gpsTrackingState !== 'idle') { alertActivityInProgress(); return; }
              navigation.navigate('WorkoutLog', { prefill: undefined, editMode: false });
            }}
          >
            <Ionicons name={minimizedWorkout ? 'play-circle' : 'add-circle'} size={20} color={colors.accentText} />
            <Text style={styles.logButtonText}>{minimizedWorkout ? 'Resume Workout' : 'Log Workout'}</Text>
          </PressableScale>

          <PressableScale
            accessibilityRole="button"
            style={styles.trackButton}
            onPress={() => {
              if (minimizedWorkout) { alertWorkoutInProgress(); return; }
              navigation.navigate('GPSCardio');
            }}
          >
            <Ionicons name="location-outline" size={16} color={colors.accent} style={{ marginRight: spacing.xs }} />
            <Text style={styles.trackButtonText}>{gpsTrackingState === 'idle' ? 'Track Activity' : 'Resume Activity'}</Text>
          </PressableScale>

          {/* Explains the dot on the Home tab icon: queued workouts aren't in the list below yet */}
          {stuckWorkouts.length > 0 && (
            <View style={styles.stuckCard} accessibilityRole="summary">
              <View style={styles.stuckHeader}>
                <Ionicons name="alert-circle-outline" size={24} color={colors.danger} />
                <View style={styles.pendingSyncTextBlock}>
                  <Text style={styles.pendingSyncTitle}>
                    {stuckWorkouts.length === 1 ? "1 workout couldn't sync" : `${stuckWorkouts.length} workouts couldn't sync`}
                  </Text>
                  <Text style={styles.pendingSyncBody}>
                    The server turned {stuckWorkouts.length === 1 ? 'it' : 'them'} down, so {stuckWorkouts.length === 1 ? "it's" : "they're"} kept on this phone. Retry, or delete one you don't need.
                  </Text>
                </View>
              </View>
              {stuckWorkouts.map(w => (
                <View key={w.id} style={styles.stuckRow}>
                  <View style={styles.pendingSyncTextBlock}>
                    <Text style={styles.stuckName} numberOfLines={1}>
                      {[w.name, stuckDate(w.date)].filter(Boolean).join('  ·  ')}
                    </Text>
                    {w.reason ? <Text style={styles.stuckReason} numberOfLines={2}>{w.reason}</Text> : null}
                  </View>
                  <TouchableOpacity
                    style={styles.pendingSyncButton}
                    onPress={() => retryStuck(w)}
                    disabled={retryingStuckId != null}
                    accessibilityRole="button"
                    accessibilityLabel={`Retry ${w.name}`}
                  >
                    {retryingStuckId === w.id
                      ? <ActivityIndicator size="small" color={colors.textPrimary} />
                      : <Text style={styles.pendingSyncButtonText}>Retry</Text>}
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.stuckDelete}
                    onPress={() => deleteStuck(w)}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${w.name}`}
                  >
                    <Ionicons name="trash-outline" size={18} color={colors.danger} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}

          {waitingCount === 0 && justUploaded && (
            <View style={[styles.pendingSyncCard, styles.uploadedCard]} accessibilityRole="summary" accessibilityLiveRegion="polite">
              <Ionicons name="cloud-done-outline" size={24} color={colors.accent} />
              <Text style={[styles.pendingSyncTitle, styles.pendingSyncTextBlock]}>{justUploaded}</Text>
            </View>
          )}

          {waitingCount > 0 && (uploading ? (
            <View style={styles.pendingSyncCard} accessibilityRole="summary" accessibilityLiveRegion="polite">
              <ActivityIndicator size="small" color={colors.warmup} />
              <Text style={[styles.pendingSyncTitle, styles.pendingSyncTextBlock]}>
                {waitingCount === 1 ? 'Uploading 1 workout…' : `Uploading ${waitingCount} workouts…`}
              </Text>
            </View>
          ) : (
            <View style={styles.pendingSyncCard} accessibilityRole="summary">
              <Ionicons name="cloud-upload-outline" size={24} color={colors.warmup} />
              <View style={styles.pendingSyncTextBlock}>
                <Text style={styles.pendingSyncTitle}>
                  {waitingCount === 1 ? '1 workout waiting to upload' : `${waitingCount} workouts waiting to upload`}
                </Text>
                <Text style={styles.pendingSyncBody}>
                  {waitingCount === 1
                    ? "Saved on this phone while you were offline. It will upload automatically when you're back online."
                    : "Saved on this phone while you were offline. They will upload automatically when you're back online."}
                </Text>
                <TouchableOpacity
                  style={styles.pendingSyncButton}
                  onPress={retrySync}
                  disabled={retryingSync}
                  accessibilityRole="button"
                  accessibilityLabel="Try uploading now"
                >
                  {retryingSync
                    ? <ActivityIndicator size="small" color={colors.textPrimary} />
                    : <Text style={styles.pendingSyncButtonText}>Try Now</Text>}
                </TouchableOpacity>
              </View>
            </View>
          ))}

          {/* Cards render in the user's saved order, hidden ones dropped
              (Customize Home). Everything above stays put. */}
          {(() => {
            const activeDate = activeDayFilter(layout, selectedCalDate);
            const routineCompact = cardSize(layout, 'activeRoutine') === 'half';
            const cardNodes: Record<DashboardCardId, React.ReactNode> = {
              activeRoutine: (
                <>
          {/* Active Routine */}
          {activeRoutine && (
            <PressableScale
              style={[styles.activeBlock, routineCompact && styles.cardHalf]}
              onPress={routineCompact ? undefined : toggleDaysVisible}
            >
              <View style={styles.activeRoutineNameRow}>
                <Text style={styles.activeRoutineName} numberOfLines={1}>{activeRoutine.name}</Text>
                {/* Plain View, not a TouchableOpacity: the whole card already
                    toggles via PressableScale, and nesting a touchable inside
                    it left the label stuck at its pressed opacity because the
                    outer responder swallowed the press-out. */}
                <View style={[styles.toggleDaysBtn, routineCompact && styles.hiddenControl]}>
                  <Text style={[styles.toggleDaysBtnText, { color: colors.accent }]}>
                    {routineDays.length} Day{routineDays.length !== 1 ? 's' : ''}
                  </Text>
                  <Animated.View
                    style={{
                      transform: [{
                        rotate: expandAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: ['0deg', '180deg'],
                        }),
                      }],
                    }}
                  >
                    <Ionicons name="chevron-down" size={14} color={colors.accent} />
                  </Animated.View>
                </View>
              </View>

              {allDoneThisWeek && (
                <View style={styles.allDoneRow}>
                  <Ionicons name="checkmark-circle" size={18} color={colors.save} />
                  <Text style={styles.allDoneText}>
                    Nice Job, keep going or take some rest.
                  </Text>
                </View>
              )}

              {/* Up next — the day to train, with a one-tap Log */}
              {nextDay && !allDoneThisWeek && (
                <View style={[styles.upNextRow, routineCompact && styles.upNextRowCompact]}>
                  <View style={routineCompact ? undefined : { flex: 1 }}>
                    <Text style={styles.upNextLabel}>{rotation.restarted ? 'Up Next · Fresh start' : 'Up Next'}</Text>
                    {/* Name and exercise count share a line to keep the card short */}
                    <View style={styles.upNextNameRow}>
                      <Text style={styles.upNextName} numberOfLines={1}>{nextDay.label}</Text>
                      {!routineCompact && (
                        <Text style={styles.upNextMeta}>
                          {nextDay.workout_template.exercises.length} ex
                        </Text>
                      )}
                    </View>
                  </View>
                  <TouchableOpacity
                    style={[styles.logNextBtn, routineCompact && styles.logNextBtnCompact]}
                    onPress={() => logRoutineDay(nextDay)}
                  >
                    <Text style={styles.logDayBtnText}>Log</Text>
                  </TouchableOpacity>
                </View>
              )}

              <Collapsible progress={expandAnim} expanded={daysVisible && !routineCompact}>
                <View style={styles.daysList}>
                  {routineDays.map((day, index) => {
                    const done = rotation.doneThisWeek.has(index);
                    return (
                      <View key={day.id} style={styles.dayRow}>
                        <View style={{ flex: 1 }}>
                          <View style={styles.dayLabelRow}>
                            {done && <Ionicons name="checkmark-circle" size={14} color={colors.save} />}
                            <Text style={[styles.dayLabel, done && styles.dayLabelDone]} numberOfLines={1}>
                              {day.label}
                            </Text>
                          </View>
                          <Text style={styles.dayExCount}>
                            {day.workout_template.exercises.length} exercise{day.workout_template.exercises.length !== 1 ? 's' : ''}
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={[styles.logDayBtn, done && styles.logDayBtnDone]}
                          onPress={() => logRoutineDay(day)}
                        >
                          <Text style={[styles.logDayOutlineText, done && { color: colors.textSecondary }]}>
                            {done ? 'Again' : 'Log'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>
              </Collapsible>
            </PressableScale>
          )}
                </>
              ),
              weeklyGoal: (
                <WeeklyGoalCard done={thisWeekCount} goal={weeklyGoal} size={cardSize(layout, 'weeklyGoal')} />
              ),
              greekRank: (
                <GreekRankCard
                  rank={greekRank.rank}
                  score={greekRank.score}
                  heldByGate={greekRank.heldByGate}
                  size={cardSize(layout, 'greekRank')}
                />
              ),
              weekCardio: (
                <>
          {/* Cardio This Week — only in a week with cardio in it. An empty card
              had nothing to say, to lifters and runners alike. */}
          {weekCardio.activities > 0 && (
            <View style={[styles.weekCardioCard, cardSize(layout, 'weekCardio') === 'half' && styles.cardHalf]}>
              <View style={styles.weekCardioHeader}>
                <Ionicons name="pulse" size={14} color={colors.accent} />
                <Text style={styles.weekCardioTitle}>Cardio This Week</Text>
              </View>
              {cardSize(layout, 'weekCardio') === 'half' ? (
                /* Half width can't carry three columns: lead with the number
                   that matters and demote the rest to one line. */
                <View>
                  <Text style={styles.weekCardioValue}>
                    {weekCardio.distanceKm > 0
                      ? roundTenth(toDisplayDistance(weekCardio.distanceKm, distanceUnit)).toLocaleString()
                      : fmtDuration(weekCardio.minutes)}
                  </Text>
                  <Text style={styles.weekCardioLabel}>
                    {weekCardio.distanceKm > 0 ? (distanceUnit === 'mi' ? 'miles' : 'km') : 'total time'}
                  </Text>
                  <Text style={styles.weekCardioSub} numberOfLines={1}>
                    {weekCardio.activities} {weekCardio.activities === 1 ? 'activity' : 'activities'}
                    {weekCardio.distanceKm > 0 ? ` · ${fmtDuration(weekCardio.minutes)}` : ''}
                  </Text>
                </View>
              ) : (
                <View style={styles.weekCardioStats}>
                  {/* Machine cardio is often logged as time with no distance,
                      so distance only earns its column when there is some. */}
                  {weekCardio.distanceKm > 0 && (
                    <View style={styles.weekCardioStat}>
                      <Text style={styles.weekCardioValue}>
                        {roundTenth(toDisplayDistance(weekCardio.distanceKm, distanceUnit)).toLocaleString()}
                      </Text>
                      <Text style={styles.weekCardioLabel}>{distanceUnit === 'mi' ? 'miles' : 'km'}</Text>
                    </View>
                  )}
                  <View style={styles.weekCardioStat}>
                    <Text style={styles.weekCardioValue}>{fmtDuration(weekCardio.minutes)}</Text>
                    <Text style={styles.weekCardioLabel}>time</Text>
                  </View>
                  <View style={styles.weekCardioStat}>
                    <Text style={styles.weekCardioValue}>{weekCardio.activities}</Text>
                    <Text style={styles.weekCardioLabel}>
                      {weekCardio.activities === 1 ? 'activity' : 'activities'}
                    </Text>
                  </View>
                </View>
              )}
            </View>
          )}
                </>
              ),
              weekCalendar: (
                <>
          {/* Week Calendar */}
          <WeekCalendar
            workoutDates={allWorkoutDates}
            selectedDate={selectedCalDate}
            onSelectDate={handleCalendarSelect}
          />
                </>
              ),
              workouts: (
                <>
          {/* Workouts — filtered by selected date or recent */}
          <SectionRule
            label={activeDate
              ? new Date(activeDate + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
              : 'Recent Workouts'}
            style={{ marginBottom: spacing.sm }}
          />
          {(() => {
            const list = activeDate ? dateWorkouts : workouts;
            if (list.length === 0) return activeDate ? (
              <Text style={styles.emptyText}>No workouts on this day</Text>
            ) : (
              <View style={styles.emptyCard}>
                <Ionicons name="barbell-outline" size={28} color={colors.textSecondary} />
                <Text style={styles.emptyTitle}>No workouts yet</Text>
                <Text style={styles.emptyBody}>
                  Tap Log Workout to record your first session, or Track Activity for a run, walk or ride.
                </Text>
              </View>
            );
            return list.map((item) => {
              return (
              <PressableScale
                key={item.id}
                style={styles.workoutCard}
                onPress={() =>
                  item.workout_type === 'cardio'
                    ? navigation.navigate('CardioDetails', { workoutId: item.id })
                    : navigation.navigate('WorkoutDetails', { workoutId: item.id })
                }
              >
                <View style={styles.cardHeader}>
                  <Ionicons
                    name={item.workout_type === 'cardio' ? 'location-outline' : 'barbell-outline'}
                    size={14}
                    color={colors.textSecondary}
                    style={{ marginRight: spacing.xs, marginTop: 1 }}
                  />
                  <Text style={styles.workoutName}>{item.name || 'Workout'}</Text>
                  {!!item.pr_count && (
                    <View style={styles.prRow}>
                      <LaurelBranch height={16} color={colors.prGoldBorder} />
                      <Text style={styles.prText}>{item.pr_count} PR{item.pr_count > 1 ? 's' : ''}</Text>
                      <LaurelBranch side="right" height={16} color={colors.prGoldBorder} />
                    </View>
                  )}
                </View>
                <Text style={styles.workoutDate}>
                  {new Date(item.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                </Text>
                {item.workout_type === 'cardio' ? (
                  <View style={styles.statPills}>
                    {/* cardio_duration is the time logged; duration is only the
                        logging screen's timer, ~0 for a run entered afterwards */}
                    {(item.cardio_duration ?? item.duration) != null && (
                      <View style={styles.pill}>
                        <Text style={styles.pillText}>{fmtDuration(item.cardio_duration ?? item.duration ?? 0)}</Text>
                      </View>
                    )}
                    {item.distance != null && item.distance > 0 && (
                      <View style={styles.pill}>
                        <Text style={styles.pillText}>
                          {toDisplayDistance(toKm(item.distance, item.distance_unit === 'mi' ? 'mi' : 'km'), distanceUnit).toFixed(2)} {distanceUnit}
                        </Text>
                      </View>
                    )}
                  </View>
                ) : (
                  <>
                    <View style={styles.statPills}>
                      {item.num_exercises != null && (
                        <View style={styles.pill}>
                          <Text style={styles.pillText}>{item.num_exercises} exercise{item.num_exercises !== 1 ? 's' : ''}</Text>
                        </View>
                      )}
                      {item.total_reps != null && item.total_reps > 0 && (
                        <View style={styles.pill}>
                          <Text style={styles.pillText}>{item.total_reps} reps</Text>
                        </View>
                      )}
                      {item.volume != null && item.volume > 0 && (
                        <View style={styles.pill}>
                          <Text style={styles.pillText}>{toDisplayVolume(item.volume, weightUnit)}</Text>
                        </View>
                      )}
                    </View>
                    {item.muscles && item.muscles.length > 0 && (
                      <Text style={styles.muscles} numberOfLines={1}>{item.muscles.join('  ·  ')}</Text>
                    )}
                  </>
                )}
              </PressableScale>
              );
            });
          })()}
                </>
              ),
            };
            if (!arranging) {
              // Two adjacent half cards share a row; a lone half keeps its
              // width and leaves the other slot empty rather than stretching.
              return packRows(layout).map(row => (
                row.size === 'full' ? (
                  <React.Fragment key={row.ids[0]}>{cardNodes[row.ids[0]]}</React.Fragment>
                ) : (
                  <View key={row.ids.join('+')} style={styles.halfRow}>
                    {row.ids.map(id => (
                      <React.Fragment key={id}>{cardNodes[id]}</React.Fragment>
                    ))}
                    {row.ids.length === 1 && <View style={styles.halfSpacer} />}
                  </View>
                )
              ));
            }

            const persistLayout = (next: DashboardLayout) => {
              setLayout(next);
              saveDashboardLayout(authUser?.id, next);
            };
            const cards = layout.order
              .map(id => DASHBOARD_CARDS.find(c => c.id === id))
              .filter((c): c is typeof DASHBOARD_CARDS[number] => !!c);

            return (
              <View style={styles.arrangePanel}>
                <View style={styles.arrangeHeader}>
                  <Text style={styles.arrangeTitle}>Customize your dashboard</Text>
                  <TouchableOpacity onPress={() => persistLayout(defaultLayout())}>
                    <Text style={[styles.arrangeReset, { color: colors.accent }]}>Reset</Text>
                  </TouchableOpacity>
                </View>
                <DraggableList
                  data={cards}
                  keyExtractor={c => c.id}
                  rowHeight={ARRANGE_ROW_HEIGHT}
                  gap={spacing.sm}
                  onDragActiveChange={setDragging}
                  onReorder={(from, to) => {
                    const order = [...layout.order];
                    const [moved] = order.splice(from, 1);
                    order.splice(to, 0, moved);
                    persistLayout({ ...layout, order });
                  }}
                  renderItem={card => {
                    const isHidden = layout.hidden.includes(card.id);
                    const allowed = CARD_SIZES[card.id] ?? ['full'];
                    const current = cardSize(layout, card.id);
                    return (
                      <View
                        style={[styles.arrangeRow, isHidden && styles.arrangeRowHidden]}
                        testID={`arrange-row-${card.id}`}
                      >
                        <Ionicons name="reorder-three" size={22} color={colors.textSecondary} />
                        <View style={styles.arrangeRowText}>
                          <Text style={styles.arrangeRowTitle}>{card.title}</Text>
                          <Text style={styles.arrangeRowDescription} numberOfLines={1}>{card.description}</Text>
                        </View>
                        {/* Only cards with a compact variant offer a width;
                            the rest would render badly in half a phone. */}
                        {allowed.length > 1 && (
                          <View style={styles.sizeToggle}>
                            {(['full', 'half'] as CardSize[]).filter(sz => allowed.includes(sz)).map(sz => {
                              const on = current === sz;
                              return (
                                <TouchableOpacity
                                  key={sz}
                                  onPress={() => persistLayout({
                                    ...layout,
                                    sizes: { ...layout.sizes, [card.id]: sz },
                                  })}
                                  style={[styles.sizeOption, on && { backgroundColor: colors.accent }]}
                                  testID={`arrange-size-${card.id}-${sz}`}
                                  accessibilityRole="button"
                                  accessibilityState={{ selected: on }}
                                  accessibilityLabel={`Show ${card.title} at ${sz === 'full' ? 'full' : 'half'} width`}
                                >
                                  <Ionicons
                                    name={sz === 'full' ? 'square-outline' : 'tablet-portrait-outline'}
                                    size={14}
                                    color={on ? colors.accentText : colors.textSecondary}
                                  />
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                        )}
                        <TouchableOpacity
                          onPress={() => persistLayout({
                            ...layout,
                            hidden: isHidden
                              ? layout.hidden.filter(h => h !== card.id)
                              : [...layout.hidden, card.id],
                          })}
                          style={styles.arrangeToggle}
                          accessibilityRole="button"
                          accessibilityLabel={`${isHidden ? 'Show' : 'Hide'} ${card.title} on Home`}
                        >
                          <Ionicons
                            name={isHidden ? 'eye-off-outline' : 'eye-outline'}
                            size={20}
                            color={isHidden ? colors.textSecondary : colors.accent}
                          />
                        </TouchableOpacity>
                      </View>
                    );
                  }}
                />
                <Text style={styles.arrangeHint}>
                  Press and hold a card to drag it. Tap the eye to hide one. Log Workout and Track Activity always stay at the top.
                </Text>
              </View>
            );
          })()}

        </ScrollView>
      </Animated.View>
      {/* Streak selector modal */}
      <Modal visible={streakModalVisible} transparent animationType="fade">
        <TouchableOpacity style={styles.streakOverlay} activeOpacity={1} onPress={() => setStreakModalVisible(false)}>
          <View style={styles.streakModalBox}>
            <Text style={styles.streakModalTitle}>Streak Type</Text>
            {([
              { key: 'weekly' as const, icon: null, label: 'Weekly', value: weeklyStreak, unit: 'wk', sub: null },
              { key: 'monthly' as const, icon: 'calendar-outline' as const, label: 'Monthly', value: monthlyStreak, unit: 'mo', sub: null },
              { key: 'daily' as const, icon: 'flash-outline' as const, label: 'Daily', value: dailyStreak, unit: 'd', sub: `Longest: ${longestDailyStreak} ${longestDailyStreak === 1 ? 'day' : 'days'}` },
            ] as const).map(row => (
              <TouchableOpacity
                key={row.key}
                style={[styles.streakRow, streakType === row.key && styles.streakRowActive]}
                onPress={() => setStreakType(row.key)}
              >
                {/* Weekly is the streak the flame stands for elsewhere, so it
                    gets the drawn flame; the other two get plain icons. */}
                <View style={styles.streakRowIcon}>
                  {row.icon
                    ? <Ionicons name={row.icon} size={20} color={row.value > 0 ? colors.accent : colors.textSecondary} />
                    : <StreakFlame size={20} active={row.value > 0} inactiveColor={colors.textSecondary} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.streakRowLabel, streakType === row.key && { color: colors.accent }]}>{row.label}</Text>
                  {row.sub && <Text style={styles.streakRowSub}>{row.sub}</Text>}
                </View>
                <Text style={[styles.streakRowValue, streakType === row.key && { color: colors.accent }]}>
                  {row.value}{row.unit}
                </Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={styles.streakModalDone} onPress={() => setStreakModalVisible(false)}>
              <Text style={styles.streakModalDoneText}>Done</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },

  content: { padding: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.xl },
  topbarSide: { flex: 1 },
  doneText: { fontSize: typography.fontSize.md, fontWeight: '700' },
  arrangePanel: { gap: spacing.sm, marginBottom: spacing.md },
  arrangeHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrangeTitle: { fontSize: typography.fontSize.md, fontWeight: '700', color: colors.textPrimary },
  arrangeReset: { fontSize: typography.fontSize.sm, fontWeight: '600' },
  arrangeRow: {
    height: ARRANGE_ROW_HEIGHT,
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface, borderRadius: spacing.sm,
    borderWidth: 1, borderColor: colors.border,
  },
  arrangeRowHidden: { opacity: 0.55 },
  arrangeRowText: { flex: 1 },
  arrangeRowTitle: { fontSize: typography.fontSize.md, fontWeight: '600', color: colors.textPrimary },
  arrangeRowDescription: { fontSize: typography.fontSize.xs, color: colors.textSecondary },
  arrangeToggle: { height: '100%', justifyContent: 'center', paddingLeft: spacing.sm },
  sizeToggle: {
    flexDirection: 'row',
    borderRadius: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  sizeOption: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  arrangeHint: { fontSize: typography.fontSize.xs, color: colors.textSecondary },
  customizeButton: { padding: spacing.xs },
  topbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.xs },
  greetingBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  greetingTextBlock: { flex: 1 },
  avatarButton: {
    width: AVATAR_FRAME_SIZE, height: AVATAR_FRAME_SIZE, alignItems: 'center', justifyContent: 'center',
  },
  avatarImage: { width: AVATAR_SIZE, height: AVATAR_SIZE, borderRadius: AVATAR_SIZE / 2, backgroundColor: colors.border },
  greetingText: { fontSize: typography.fontSize.sm, fontWeight: '600', color: colors.textSecondary },
  greetingName: { fontSize: typography.fontSize.xl, fontWeight: '800', color: colors.textPrimary, marginTop: 1 },

  logButton: {
    backgroundColor: colors.save,
    borderRadius: spacing.md,
    paddingVertical: spacing.md + 2,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    marginBottom: spacing.sm,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.accentText + '28',
  },
  logButtonText: { color: colors.accentText, fontSize: typography.fontSize.md, fontWeight: '700' },
  trackButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: spacing.sm,
    padding: spacing.sm,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: colors.surface,
  },
  trackButtonText: { color: colors.accent, fontSize: typography.fontSize.sm, fontWeight: '600' },

  pendingSyncCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + spacing.xs,
    backgroundColor: colors.warmup + '1A',
    borderWidth: 1,
    borderColor: colors.warmup + '66',
    borderRadius: spacing.sm,
    padding: spacing.sm + spacing.xs,
    marginBottom: spacing.md,
  },
  pendingSyncTextBlock: { flex: 1 },
  uploadedCard: { backgroundColor: colors.accent + '1A', borderColor: colors.accent + '66' },
  pendingSyncTitle: { color: colors.textPrimary, fontSize: typography.fontSize.md, fontWeight: '700' },
  pendingSyncBody: { color: colors.textSecondary, fontSize: typography.fontSize.sm, lineHeight: 19, marginTop: 2 },
  pendingSyncButton: {
    alignSelf: 'flex-start',
    minWidth: 88,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: spacing.sm,
    borderWidth: 1,
    borderColor: colors.warmup,
  },
  pendingSyncButtonText: { color: colors.textPrimary, fontSize: typography.fontSize.sm, fontWeight: '700' },
  stuckCard: {
    backgroundColor: colors.danger + '14',
    borderWidth: 1,
    borderColor: colors.danger + '59',
    borderRadius: spacing.sm,
    padding: spacing.sm + spacing.xs,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  stuckHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + spacing.xs },
  stuckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  stuckName: { color: colors.textPrimary, fontSize: typography.fontSize.sm, fontWeight: '700' },
  stuckReason: { color: colors.textSecondary, fontSize: typography.fontSize.xs, marginTop: 2 },
  stuckDelete: { padding: spacing.sm },

  // Active Routine
  activeBlock: {
    backgroundColor: colors.surface,
    borderRadius: spacing.sm,
    padding: spacing.sm + spacing.xs,
    marginBottom: spacing.md,
    borderTopWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderLeftWidth: 3,
    borderTopColor: colors.border,
    borderRightColor: colors.border,
    borderBottomColor: colors.border,
    borderLeftColor: colors.accent,
  },
  halfRow: { flexDirection: 'row', alignItems: 'stretch', gap: spacing.sm },
  hiddenControl: { display: 'none' },
  upNextRowCompact: { flexDirection: 'column', alignItems: 'stretch', gap: spacing.xs },
  logNextBtnCompact: { alignItems: 'center' },
  halfSpacer: { flex: 1 },
  cardHalf: { flex: 1 },
  weekCardioSub: { fontSize: typography.fontSize.xs, color: colors.textSecondary, marginTop: spacing.xs },
  weekCardioCard: {
    backgroundColor: colors.surface,
    borderRadius: spacing.sm,
    padding: spacing.sm + spacing.xs,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  weekCardioHeader: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  weekCardioTitle: {
    fontSize: typography.fontSize.xs, fontWeight: '700', color: colors.accent,
    textTransform: 'uppercase', letterSpacing: 0.8,
  },
  weekCardioStats: { flexDirection: 'row' },
  weekCardioStat: { flex: 1 },
  weekCardioValue: {
    fontSize: typography.fontSize.lg, fontWeight: '800', color: colors.textPrimary,
  },
  weekCardioLabel: { fontSize: typography.fontSize.xs, color: colors.textSecondary, marginTop: 1 },
  activeRoutineNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  activeRoutineName: {
    fontSize: typography.fontSize.md, fontWeight: '700', color: colors.textPrimary, flex: 1,
  },
  toggleDaysBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingLeft: spacing.sm,
  },
  toggleDaysBtnText: {
    fontSize: typography.fontSize.sm,
    fontWeight: '600',
  },
  upNextRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    gap: spacing.sm,
    backgroundColor: colors.accent + '14',
    borderRadius: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 2,
  },
  upNextLabel: {
    fontSize: typography.fontSize.xs,
    fontWeight: '700',
    color: colors.accent,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  upNextNameRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  upNextName: {
    fontSize: typography.fontSize.md, fontWeight: '700', color: colors.textPrimary, flexShrink: 1,
  },
  upNextMeta: { fontSize: typography.fontSize.xs, color: colors.textSecondary },
  logNextBtn: {
    backgroundColor: colors.save, borderRadius: spacing.xs,
    paddingHorizontal: spacing.md, paddingVertical: spacing.xs + 2,
  },
  allDoneRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    marginBottom: spacing.xs,
    backgroundColor: colors.save + '14',
    borderRadius: spacing.xs,
    paddingHorizontal: spacing.sm, paddingVertical: spacing.xs + 2,
  },
  allDoneText: { flex: 1, fontSize: typography.fontSize.sm, fontWeight: '600', color: colors.textPrimary },
  dayRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: spacing.xs, borderTopWidth: 1, borderTopColor: colors.border,
  },
  daysList: { paddingTop: spacing.xs },
  dayLabelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dayLabel: { fontSize: typography.fontSize.md, color: colors.textPrimary, flexShrink: 1 },
  dayLabelDone: { color: colors.textSecondary },
  dayExCount: { fontSize: typography.fontSize.xs, color: colors.textSecondary, marginTop: 1 },
  // Tinted, not solid: Up Next's Log is the card's one filled button
  logDayBtn: {
    backgroundColor: colors.accentTint, borderRadius: spacing.xs,
    paddingHorizontal: spacing.md, paddingVertical: spacing.xs,
  },
  logDayBtnDone: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.border },
  logDayBtnText: { color: colors.accentText, fontWeight: '600', fontSize: typography.fontSize.sm },
  logDayOutlineText: { color: colors.save, fontWeight: '700', fontSize: typography.fontSize.sm },

  // Workout cards
  workoutCard: {
    backgroundColor: colors.surface,
    borderRadius: spacing.sm,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  workoutName: { fontSize: typography.fontSize.md, fontWeight: '700', color: colors.textPrimary, flex: 1 },
  prRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginLeft: spacing.sm },
  prText: { fontSize: typography.fontSize.xs, fontWeight: '700', color: colors.prGold },
  workoutDate: { fontSize: typography.fontSize.sm, color: colors.textSecondary, marginBottom: spacing.sm },
  statPills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.xs },
  pill: {
    backgroundColor: colors.background, borderRadius: 10,
    paddingHorizontal: spacing.sm, paddingVertical: 3,
    borderWidth: 1, borderColor: colors.border,
  },
  pillText: { fontSize: 12, fontWeight: '500', color: colors.textSecondary },
  muscles: { fontSize: 12, color: colors.textSecondary, marginTop: 2, fontStyle: 'italic' },
  emptyText: { fontSize: typography.fontSize.sm, color: colors.textSecondary, fontStyle: 'italic' },
  emptyCard: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
    borderRadius: spacing.sm,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
  },
  emptyTitle: { fontSize: typography.fontSize.md, fontWeight: '700', color: colors.textPrimary },
  emptyBody: { fontSize: typography.fontSize.sm, color: colors.textSecondary, textAlign: 'center', lineHeight: 19 },

  // Plain text, not a chip: the surface card and flame read as another
  // action competing with Log Workout
  // Sits with the greeting's first line rather than centred against the
  // two-line block, which left it floating low in the row
  // Pulled above the greeting's first line; centre-aligned so the flame sits
  // with the number rather than on the text baseline
  streakBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  streakCount: { fontSize: typography.fontSize.md, fontWeight: '800', color: colors.textPrimary },
  streakLabel: { fontSize: typography.fontSize.sm, fontWeight: '600', color: colors.textSecondary },

  streakOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  streakModalBox: {
    backgroundColor: colors.surface, borderRadius: spacing.md,
    padding: spacing.lg, width: '100%',
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 12, elevation: 10,
    borderWidth: 1, borderColor: colors.border,
  },
  streakModalTitle: { fontSize: typography.fontSize.md, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.md },
  streakRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingVertical: spacing.sm, borderRadius: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  streakRowActive: { backgroundColor: colors.accent + '18' },
  streakRowIcon: { width: 28, alignItems: 'center' },
  streakRowLabel: { fontSize: typography.fontSize.md, fontWeight: '600', color: colors.textPrimary },
  streakRowSub: { fontSize: typography.fontSize.sm, color: colors.textSecondary, marginTop: 1 },
  streakRowValue: { fontSize: typography.fontSize.md, fontWeight: '700', color: colors.textSecondary, minWidth: 40, textAlign: 'right' },
  streakModalDone: {
    marginTop: spacing.md, backgroundColor: colors.save,
    borderRadius: spacing.sm, padding: spacing.sm, alignItems: 'center',
  },
  streakModalDoneText: { color: colors.accentText, fontWeight: '700', fontSize: typography.fontSize.sm },
});
