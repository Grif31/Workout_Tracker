import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Animated,
  Alert,
  Image,
  Dimensions,
  PanResponder,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LineChart, BarChart } from 'react-native-gifted-charts';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../../context/AuthContext';
import { apiFetch, resolveMediaUrl, isNetworkError } from '../../utils/api';
import { ExerciseDetailParams } from '../../navigation/types';
import { useTheme, type Colors } from '../../context/ThemeContext';
import { spacing, radius } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { toDisplayWeight, toDisplayVolume, convertWeight, WeightUnit, GPS_DISTANCE_UNIT_KEY, toDisplayDistance, toDisplayPace, toKm } from '../../utils/units';
import { computeChartYAxisRange, computeBarChartMax, computeChartXFit, showChartXLabel, CHART_X_LABEL_WIDTH, fmtMinSec } from '../../utils/prFormat';
import { fmtHold, fmtMinutes } from '../../components/workout/types';
import { fmtPaceValue } from '../../utils/cardioFormat';
import { isCycling, speedLabel } from '../../utils/gpsMetrics';
import { parseApiDate } from '../../utils/date';
import MuscleDiagram from '../../components/MuscleDiagram';
import { SCORE_RANK_COLORS, SCORE_RANK_ICONS } from '../../constants/strengthRanks';
import ProgressRateCard from '../../components/ProgressRateCard';
import LiftDetailModal, { type LiftEntry } from '../../components/LiftDetailModal';
import SegmentedControl from '../../components/SegmentedControl';
import { usePurchase } from '../../context/PurchaseContext';
import { EASE_IN_OUT, motionTiming, reduceMotion } from '../../utils/motion';
import NewExerciseForm, { type NewExerciseType } from '../../components/NewExerciseForm';
import { muscleGroups as MUSCLE_GROUPS } from '../../constants/muscleGroups';

const RANGE_SEGMENTS = (['1M', '3M', '6M', 'All'] as const).map(r => ({ key: r, label: r }));

const SCREEN_WIDTH  = Dimensions.get('window').width;
const CHART_WIDTH   = SCREEN_WIDTH - spacing.md * 4;
// gifted-charts draws the y-axis gutter in addition to `width`, so the plot
// gets CHART_WIDTH minus the gutter or it overflows the card's right edge
const CHART_Y_LABEL_W = 40;
// Room past the first and last points for the latest value's label, which
// the library draws starting just left of its point
const CHART_EDGE_SPACING = 20;
const BAR_Y_LABEL_W = 36;
const BAR_EDGE_SPACING = 10;


type Props = {
  route: { params: ExerciseDetailParams };
  navigation: { goBack: () => void; navigate: (...args: any[]) => void; setParams: (params: Partial<ExerciseDetailParams>) => void };
};

// Contrast-safe text color for a solid rank-color background — most rank colors
// are dark/mid-tone (safe with white text) except Legend's bright gold.
function contrastTextColor(hex: string): string {
  const c = hex.replace('#', '');
  const r = parseInt(c.substring(0, 2), 16);
  const g = parseInt(c.substring(2, 4), 16);
  const b = parseInt(c.substring(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '#1a1a1a' : '#fff';
}

type ExerciseStats = {
  estimatedOneRepMax: number;
  totalSets: number;
  workoutCount: number;
  totalReps: number;
  maxWeight: number;
  maxReps: number;
  maxVolume: number;
};

type HistorySession = {
  date: string;
  workoutName: string;
  sets: { reps: number; weight: number; set_type?: string }[];
  best1rm: number;
  bestWeight: number;
  volume: number;
  notes?: string;
};

type ChartPoint = { value: number; dataPointText: string; date: string };

type CardioStats = {
  total_distance: number;
  total_duration: number;
  session_count: number;
  avg_pace: number | null;
};

type CardioBout = {
  cardio_duration: number;
  distance: number;
  distance_unit: string;
  intensity: number | null;
};

type CardioSession = {
  date: string;
  workout_name: string;
  bouts: CardioBout[];
  /** Session totals for the charts: true km, and min/km over the bouts with a distance */
  distance_km?: number | null;
  pace?: number | null;
};

type HoldStats = { longestHold: number; totalMinutes: number; totalSets: number; workouts: number };
type HoldSession = { date: string; workout_name: string; sets: { cardio_duration: number | null; set_type: string }[] };

/** How a chart writes its values: axis/tooltip text, unit, and which way is better */
type ChartSpec = { suffix: string; fmt: (v: number) => string; lowerIsBetter?: boolean };


const exerciseDescriptions: Record<string, string> = {
  Chest:
    'Lie back on a bench or floor with a stable grip. Press the weight up in a controlled motion and lower back slowly to feel the chest contract.',
  Back:
    'Pull the weight toward your body while keeping your shoulders back. Focus on squeezing the shoulder blades and controlling the negative motion.',
  Biceps:
    'Curl the weight with a tight elbow position. Keep your wrists neutral and avoid swinging to isolate the biceps.',
  Triceps:
    'Push the weight down or away with the elbows close to your body. Keep the motion steady and focus on the back of the arm.',
  Shoulders:
    'Lift the weight with the shoulders active and avoid shrugging. Keep your core tight and move through a controlled arc.',
  Quads:
    'Drive through your heels and keep your knees aligned with your toes. Lower with control and extend fully through the movement.',
  Hamstrings:
    'Hinge through the hips and feel the hamstrings stretch before returning to the start. Keep your spine neutral throughout.',
  Calves:
    'Raise your heels smoothly and lower with control. Keep the legs straight or slightly bent depending on the variation.',
  Core:
    'Brace the midsection and perform the movement with a steady, controlled tempo. Focus on spinal stability and breathing.',
};

const defaultDescription =
  'Use a controlled tempo, keep good posture, and focus on the muscle while performing each repetition. Start light and increase load as form stays solid.';

type TabKey = 'overview' | 'charts' | 'history';

export default function ExerciseDetailScreen({ route, navigation }: Props) {
  const { user } = useAuth();
  const { colors } = useTheme();
  const { isPremium } = usePurchase();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const weightUnit: WeightUnit = (user?.weight_unit as WeightUnit) || 'lbs';
  const {
    exerciseId,
    exerciseName,
    equipment,
    muscleGroup,
    description,
    imageUrl,
    isCustom,
    initialTab,
  } = route.params;

  const [activeTab, setActiveTab] = useState<TabKey>(initialTab ?? 'overview');
  // Held only for the duration of a tab transition — the outgoing tab renders
  // as an absolutely-positioned overlay fading out while the incoming tab
  // fades in underneath, so both are visible mid-crossfade instead of a
  // fade-to-black-then-back-in.
  const [prevTab, setPrevTab] = useState<TabKey | null>(null);
  // A tab stays mounted once opened, hidden while another shows. Mounted fresh
  // on every switch, the Charts tab redrew all three charts each time, and
  // again inside the fading copy of the tab being left
  const [visited, setVisited] = useState<ReadonlySet<TabKey>>(() => new Set([initialTab ?? 'overview']));
  const [loading, setLoading] = useState(true);
  const [exerciseType, setExerciseType] = useState<'strength' | 'cardio' | 'duration'>(route.params.exerciseType ?? 'strength');
  const [holdStats, setHoldStats] = useState<HoldStats | null>(null);
  const [holdHistory, setHoldHistory] = useState<HoldSession[]>([]);
  const [distanceUnit, setDistanceUnit] = useState<'km' | 'mi'>('mi');
  const [stats, setStats] = useState<ExerciseStats>({
    estimatedOneRepMax: 0,
    totalSets: 0,
    workoutCount: 0,
    totalReps: 0,
    maxWeight: 0,
    maxReps: 0,
    maxVolume: 0,
  });
  const [cardioStats, setCardioStats] = useState<CardioStats | null>(null);
  const [historySessions, setHistorySessions] = useState<HistorySession[]>([]);
  const [cardioHistory, setCardioHistory] = useState<CardioSession[]>([]);
  const [chart1RM, setChart1RM] = useState<ChartPoint[]>([]);
  const [chartMaxWeight, setChartMaxWeight] = useState<ChartPoint[]>([]);
  const [chartVolume, setChartVolume] = useState<ChartPoint[]>([]);
  const [chartDistance, setChartDistance] = useState<ChartPoint[]>([]);
  const [chartPace, setChartPace] = useState<ChartPoint[]>([]);
  const [hasChartData, setHasChartData] = useState({ oneRm: false, maxW: false, vol: false });
  const [hasCardioCharts, setHasCardioCharts] = useState({ distance: false, pace: false });
  const [chartRange, setChartRange] = useState<'1M' | '3M' | '6M' | 'All'>('3M');
  const [templateDescription, setTemplateDescription] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [editVisible, setEditVisible] = useState(false);
  const [scoreEntry, setScoreEntry] = useState<LiftEntry | null>(null);
  const [liftModalVisible, setLiftModalVisible] = useState(false);

  const handleDelete = () => {
    Alert.alert(
      'Delete Exercise',
      `Delete "${exerciseName}"? This won't remove it from past workouts.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              const res = await apiFetch(`/api/exercises/${exerciseId}`, { method: 'DELETE' });
              if (res.ok) {
                navigation.goBack();
              } else {
                const data = await res.json();
                Alert.alert("Couldn't Delete Exercise", data.message || 'Try again in a moment.');
              }
            } catch (err) {
              if (!isNetworkError(err)) Alert.alert("Couldn't Delete Exercise", 'Try again in a moment.');
            } finally {
              setDeleting(false);
            }
          },
        },
      ],
    );
  };

  const handleEdit = async (name: string, muscle: string, equip: string, formType: NewExerciseType) => {
    setEditVisible(false);
    try {
      const res = await apiFetch(`/api/exercises/${exerciseId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, muscle_group: muscle, equipment: equip, exercise_type: formType === 'distance' ? 'cardio' : formType }),
      });
      const data = await res.json();
      if (!res.ok) {
        Alert.alert("Couldn't Save Exercise", data.message || 'Try again in a moment.');
        return;
      }
      const ex = data.exercise;
      if (ex.exercise_type !== exerciseType) setExerciseType(ex.exercise_type);
      // New params re-render the title and muscles, and a new name refetches the stats
      navigation.setParams({
        exerciseName: ex.name,
        equipment: ex.equipment ?? undefined,
        muscleGroup: ex.exercise_type === 'cardio' ? 'Cardio' : ex.muscle_group,
        exerciseType: ex.exercise_type,
      });
    } catch (err) {
      if (!isNetworkError(err)) Alert.alert("Couldn't Save Exercise", 'Try again in a moment.');
    }
  };

  const tabAnimRef = useRef(new Animated.Value(0)).current;
  const contentFadeAnim = useRef(new Animated.Value(1)).current;
  const prevFadeAnim = useRef(new Animated.Value(0)).current;
  const statAnims = useRef(Array.from({ length: 7 }, () => new Animated.Value(0))).current;
  const histAnims = useRef<Animated.Value[]>([]);
  // Entrances play on a tab's first showing only: it stays mounted after that
  const statsShown = useRef(false);
  const historyShown = useRef(false);

  // Charts tab only exists once there's enough data for at least one chart
  const hasAnyChart = exerciseType === 'cardio'
    ? hasCardioCharts.distance || hasCardioCharts.pace
    : exerciseType === 'strength' && (hasChartData.oneRm || hasChartData.maxW || hasChartData.vol);
  const visibleTabs = useMemo(() => {
    const tabs: Array<{ key: TabKey; label: string }> = [
      { key: 'overview', label: 'Overview' },
    ];
    if (hasAnyChart) tabs.push({ key: 'charts', label: 'Charts' });
    tabs.push({ key: 'history', label: 'History' });
    return tabs;
  }, [exerciseType, hasAnyChart]);

  // The underline starts wherever the screen opened (initialTab: 'charts' from
  // the Coach's plateau card), and jumps when Charts appears once its data loads,
  // shifting the tabs after it. Hidden while the open tab isn't listed yet.
  const activeTabIndex = visibleTabs.findIndex(t => t.key === activeTab);
  useEffect(() => {
    if (activeTabIndex >= 0) tabAnimRef.setValue(activeTabIndex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleTabs]);

  const tabSlideWidth = (SCREEN_WIDTH - spacing.md * 2) / visibleTabs.length;
  const sliderX = tabAnimRef.interpolate({
    inputRange: visibleTabs.map((_, i) => i),
    outputRange: visibleTabs.map((_, i) => tabSlideWidth * i),
  });

  const handleTabChange = (tab: TabKey) => {
    if (tab === activeTab) return;
    const idx = visibleTabs.findIndex(t => t.key === tab);
    motionTiming(tabAnimRef, { toValue: idx, duration: 200, easing: EASE_IN_OUT, useNativeDriver: true }).start();

    setPrevTab(activeTab);
    setVisited(v => (v.has(tab) ? v : new Set(v).add(tab)));
    contentFadeAnim.setValue(0);
    prevFadeAnim.setValue(1);
    setActiveTab(tab);

    Animated.parallel([
      motionTiming(contentFadeAnim, { toValue: 1, duration: 220, useNativeDriver: true }),
      motionTiming(prevFadeAnim, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start(() => setPrevTab(null));
  };

  // Horizontal swipe between tabs — only claims the gesture once the drag is
  // clearly more horizontal than vertical, so vertical scrolling of the
  // ScrollView (and any nested chart touch handling) is left alone.
  const swipeResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) =>
      Math.abs(gesture.dx) > 16 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 2,
    onPanResponderRelease: (_, gesture) => {
      const idx = visibleTabs.findIndex(t => t.key === activeTab);
      const SWIPE_THRESHOLD = 60;
      if (gesture.dx <= -SWIPE_THRESHOLD && idx < visibleTabs.length - 1) {
        handleTabChange(visibleTabs[idx + 1].key);
      } else if (gesture.dx >= SWIPE_THRESHOLD && idx > 0) {
        handleTabChange(visibleTabs[idx - 1].key);
      }
    },
  }), [activeTab, visibleTabs]);

  const fetchExerciseData = useCallback(async () => {
    if (!exerciseName) return;
    setLoading(true);
    try {
      const res = await apiFetch(`/api/stats/exercise?name=${encodeURIComponent(exerciseName)}&exercise_template_id=${exerciseId}`);
      if (!res.ok) return;
      const data = await res.json();
      setTemplateDescription(data.description || null);

      if (data.exercise_type === 'cardio') {
        setExerciseType('cardio');
        setCardioStats({
          total_distance: data.totals?.total_distance ?? 0,
          total_duration: data.totals?.total_duration ?? 0,
          session_count: data.totals?.session_count ?? 0,
          avg_pace: data.avg_pace ?? null,
        });
        setCardioHistory(data.history ?? []);
        return;
      }

      if (data.exercise_type === 'duration') {
        setExerciseType('duration');
        setHoldStats({
          longestHold: data.personal_bests?.longest_hold ?? 0,
          totalMinutes: data.totals?.total_duration ?? 0,
          totalSets: data.totals?.total_sets ?? 0,
          workouts: data.totals?.total_workouts ?? 0,
        });
        setHoldHistory(data.history ?? []);
        return;
      }

      // An unlogged exercise's response has no type: keep the one it opened with
      if (data.exercise_type) setExerciseType('strength');
      const sessions: HistorySession[] = (data.history ?? []).map((item: any) => ({
        date: item.date,
        workoutName: item.workout_name || 'Workout',
        sets: item.sets ?? [],
        best1rm: item.best_1rm ?? 0,
        bestWeight: item.best_set?.weight ?? 0,
        volume: item.volume ?? 0,
        notes: item.notes || undefined,
      }));

      setHistorySessions(sessions);
      setStats({
        estimatedOneRepMax: data.personal_bests?.estimated_1rm ?? 0,
        maxWeight: data.personal_bests?.max_weight ?? 0,
        maxReps: data.personal_bests?.most_reps ?? 0,
        totalSets: data.totals?.total_sets ?? 0,
        totalReps: data.totals?.total_reps ?? 0,
        workoutCount: data.totals?.total_workouts ?? 0,
        maxVolume: data.personal_bests?.max_set_volume ?? 0,
      });
    } catch {
    } finally {
      setLoading(false);
    }
  }, [exerciseId, exerciseName, weightUnit]);

  const rangeCutoff = useMemo(() => {
    if (chartRange === 'All') return null;
    const d = new Date();
    d.setMonth(d.getMonth() - (chartRange === '1M' ? 1 : chartRange === '3M' ? 3 : 6));
    return d;
  }, [chartRange]);

  // Oldest-first points for a series; only the peak and latest points carry a
  // value label. X labels are picked at render time, from the fitted spacing
  const toPoints = (rows: { date: string; value: number }[], fmt: (v: number) => string, lowerIsBetter = false): ChartPoint[] => {
    const pts = rows.map(r => {
      const d = parseApiDate(r.date);
      return { value: r.value, date: `${d.getMonth() + 1}/${d.getDate()}` };
    });
    let bestIdx = 0;
    pts.forEach((p, i) => {
      if (lowerIsBetter ? p.value < pts[bestIdx].value : p.value > pts[bestIdx].value) bestIdx = i;
    });
    return pts.map((p, i) => ({
      ...p,
      dataPointText: i === bestIdx || i === pts.length - 1 ? fmt(p.value) : '',
    }));
  };

  // The library boxes each date to the point (or bar) slot, which truncates it
  // to "5..." once points crowd; draw shown dates a full label wide, centered
  const withDateLabels = (points: ChartPoint[], slot: number, labelEvery: number) =>
    points.map((p, i) => ({
      ...p,
      labelComponent: showChartXLabel(i, points.length, labelEvery)
        ? () => (
          <Text numberOfLines={1} style={[styles.axisLabel, styles.xAxisDate, { marginLeft: (slot - CHART_X_LABEL_WIDTH) / 2 }]}>
            {p.date}
          </Text>
        )
        : undefined,
    }));

  useEffect(() => {
    if (historySessions.length === 0) return;
    const chrono = [...historySessions].reverse();
    const inRange = chrono.filter(s => !rangeCutoff || parseApiDate(s.date) >= rangeCutoff);
    const series = (getter: (s: HistorySession) => number) => toPoints(
      inRange.filter(s => getter(s) > 0).map(s => ({ date: s.date, value: parseFloat(convertWeight(getter(s), weightUnit).toFixed(1)) })),
      v => `${Math.round(v)}`,
    );

    // Range-independent counts decide whether a chart exists at all vs is just
    // empty for the selected range
    setHasChartData({
      oneRm: chrono.filter(s => s.best1rm > 0).length >= 2,
      maxW: chrono.filter(s => s.bestWeight > 0).length >= 2,
      vol: chrono.filter(s => s.volume > 0).length >= 2,
    });
    setChart1RM(series(s => s.best1rm));
    setChartMaxWeight(series(s => s.bestWeight));
    setChartVolume(series(s => s.volume));
  }, [historySessions, rangeCutoff, weightUnit]);

  // Rides read speed wherever runs read pace. The stored pace is the same either way.
  const cycling = isCycling(exerciseName);
  const speedUnit = speedLabel(distanceUnit);
  const toSpeed = (paceInUnit: number) => 60 / paceInUnit;

  // Cardio: distance and pace (or speed) per session, in the user's mi/km
  useEffect(() => {
    if (cardioHistory.length === 0) return;
    const chrono = [...cardioHistory].reverse();
    const inRange = chrono.filter(s => !rangeCutoff || parseApiDate(s.date) >= rangeCutoff);
    setHasCardioCharts({
      distance: chrono.filter(s => (s.distance_km ?? 0) > 0).length >= 2,
      pace: chrono.filter(s => (s.pace ?? 0) > 0).length >= 2,
    });
    setChartDistance(toPoints(
      inRange.filter(s => (s.distance_km ?? 0) > 0)
        .map(s => ({ date: s.date, value: Math.round(toDisplayDistance(s.distance_km!, distanceUnit) * 100) / 100 })),
      v => v.toFixed(1),
    ));
    const paced = inRange.filter(s => (s.pace ?? 0) > 0);
    setChartPace(cycling
      ? toPoints(paced.map(s => ({ date: s.date, value: toSpeed(toDisplayPace(s.pace!, distanceUnit)) })), v => v.toFixed(1))
      : toPoints(paced.map(s => ({ date: s.date, value: toDisplayPace(s.pace!, distanceUnit) })), v => fmtMinSec(v), true));
  }, [cardioHistory, rangeCutoff, distanceUnit, cycling]);

  useEffect(() => {
    if (activeTab !== 'overview' || stats.totalSets === 0 || statsShown.current) return;
    statsShown.current = true;
    statAnims.forEach(a => a.setValue(0));
    Animated.stagger(50, statAnims.map(a =>
      motionTiming(a, { toValue: 1, duration: 260, useNativeDriver: true })
    )).start();
  }, [activeTab, stats.totalSets]);

  useEffect(() => {
    if (activeTab !== 'history') return;
    const count = exerciseType === 'cardio' ? cardioHistory.length
      : exerciseType === 'duration' ? holdHistory.length
      : historySessions.length;
    if (count === 0) return;
    // Rows added after the first showing (an edited workout) appear as they are
    const first = !historyShown.current;
    while (histAnims.current.length < count) histAnims.current.push(new Animated.Value(first ? 0 : 1));
    if (!first) return;
    historyShown.current = true;
    histAnims.current.slice(0, count).forEach(a => a.setValue(0));
    Animated.stagger(60, histAnims.current.slice(0, count).map(a =>
      motionTiming(a, { toValue: 1, duration: 260, useNativeDriver: true })
    )).start();
  }, [activeTab, historySessions.length, cardioHistory.length, holdHistory.length]);

  useEffect(() => {
    fetchExerciseData();
  }, [fetchExerciseData]);

  useEffect(() => {
    if (!user?.id) return;
    AsyncStorage.getItem(`${GPS_DISTANCE_UNIT_KEY}_${user.id}`).then(v => {
      setDistanceUnit(v === 'km' ? 'km' : 'mi');
    });
  }, [user?.id]);

  const isCardio = muscleGroup === 'Cardio';
  const muscles = isCardio ? [] : (muscleGroup?.split(',').map((m: string) => m.trim()).filter(Boolean) ?? []);
  const primaryMuscle = muscles[0] ?? muscleGroup ?? '';
  const secondaryMuscles = muscles.slice(1);

  // Strength Score badge — silently absent for cardio, untracked lifts, or a
  // user missing gender/bodyweight (a 422 here just means res.ok is false).
  useEffect(() => {
    if (isCardio || !exerciseId) { setScoreEntry(null); return; }
    apiFetch(`/api/stats/strength-score/exercise?exercise_template_id=${exerciseId}`)
      .then(res => (res.ok ? res.json() : null))
      .then(data => setScoreEntry(data?.has_data ? data : null))
      .catch(() => setScoreEntry(null));
  }, [isCardio, exerciseId]);

  // templateDescription is the hand-curated per-exercise text (null for custom
  // exercises, which have no seeded entry) — fall back to the generic
  // per-muscle-group blurb, then the fully generic default.
  const exerciseDescription =
    templateDescription || description || (primaryMuscle ? exerciseDescriptions[primaryMuscle] : null) || defaultDescription;

  const fmtK = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : `${Math.round(v)}`);

  const weightSpec: ChartSpec = { suffix: weightUnit, fmt: fmtK };

  const renderDelta = (points: ChartPoint[], spec: ChartSpec) => {
    const delta = points[points.length - 1].value - points[0].value;
    // Nothing to show when the change rounds away in the chart's own format
    if (spec.fmt(Math.abs(delta)) === spec.fmt(0)) return null;
    const up = delta > 0;
    const better = spec.lowerIsBetter ? !up : up;
    const deltaColor = better ? colors.save : colors.danger;
    return (
      <View style={styles.deltaRow}>
        <Ionicons name={up ? 'trending-up' : 'trending-down'} size={12} color={deltaColor} />
        <Text style={[styles.deltaText, { color: deltaColor }]}>
          {up ? '+' : '−'}{spec.fmt(Math.abs(delta))} {spec.suffix}
        </Text>
      </View>
    );
  };

  const renderTooltipBubble = (item: ChartPoint, spec: ChartSpec) => (
    <View style={styles.tooltipBubble}>
      <Text style={styles.tooltipDate}>{item.date}</Text>
      <Text style={styles.tooltipValue}>{spec.fmt(item.value)} {spec.suffix}</Text>
    </View>
  );

  const renderChart = (points: ChartPoint[], title: string, color: string, hasAny: boolean, spec: ChartSpec = weightSpec) => {
    if (!hasAny) return null;
    if (points.length < 2) {
      return (
        <View style={styles.chartCard}>
          <Text style={styles.chartTitle}>{title}</Text>
          <Text style={styles.chartEmptyNote}>Not enough data in this range</Text>
        </View>
      );
    }
    // Snapped to whole, evenly spaced ticks (CLAUDE.md, Charts): padding raw
    // min/max let adjacent tick labels round to the same number
    const { maxValue, yAxisOffset } = computeChartYAxisRange(points.map(p => p.value), 3);
    const fit = computeChartXFit(points.length, CHART_WIDTH, CHART_Y_LABEL_W, CHART_EDGE_SPACING);
    return (
      <View style={styles.chartCard}>
        <View style={styles.chartHeaderRow}>
          <Text style={styles.chartTitle}>{title}</Text>
          {renderDelta(points, spec)}
        </View>
        <LineChart
          data={withDateLabels(points, fit.spacing, fit.labelEvery)}
          width={fit.plotWidth}
          height={150}
          spacing={fit.spacing}
          disableScroll
          overflowTop={16}
          color={color}
          thickness={2}
          dataPointsColor={color}
          dataPointsRadius={3.5}
          startFillColor={color}
          endFillColor={colors.background}
          startOpacity={0.16}
          endOpacity={0}
          areaChart
          rulesType="dashed"
          rulesColor={colors.border}
          rulesThickness={1}
          yAxisTextStyle={styles.axisLabel}
          yAxisLabelWidth={CHART_Y_LABEL_W}
          formatYLabel={(label: string) => spec.fmt(Number(label))}
          xAxisLabelTextStyle={styles.axisLabel}
          noOfSections={3}
          maxValue={maxValue}
          yAxisOffset={yAxisOffset}
          initialSpacing={CHART_EDGE_SPACING}
          endSpacing={CHART_EDGE_SPACING}
          textShiftY={-8}
          textFontSize={10}
          textColor={colors.textSecondary}
          xAxisThickness={1}
          xAxisColor={colors.border}
          yAxisThickness={0}
          isAnimated={!reduceMotion()}
          pointerConfig={{
            activatePointersOnLongPress: true,
            pointerStripColor: colors.border,
            pointerStripWidth: 1,
            pointerStripUptoDataPoint: true,
            pointerColor: color,
            radius: 5,
            pointerLabelWidth: 96,
            pointerLabelHeight: 44,
            autoAdjustPointerLabelPosition: true,
            pointerLabelComponent: (items: ChartPoint[]) => renderTooltipBubble(items[0], spec),
          }}
        />
      </View>
    );
  };

  const renderBarChart = (points: ChartPoint[], title: string, hasAny: boolean, spec: ChartSpec = weightSpec) => {
    if (!hasAny) return null;
    if (points.length < 2) {
      return (
        <View style={styles.chartCard}>
          <Text style={styles.chartTitle}>{title}</Text>
          <Text style={styles.chartEmptyNote}>Not enough data in this range</Text>
        </View>
      );
    }
    const maxVal = Math.max(...points.map(p => p.value));
    const plotWidth = CHART_WIDTH - BAR_Y_LABEL_W;
    // Each bar takes barWidth + spacing; no floor on either, so a long range
    // narrows the bars instead of running past the card
    const slot = (plotWidth - BAR_EDGE_SPACING * 2) / points.length;
    const barSpacing = Math.min(slot * 0.3, slot - 2);
    const barWidth = Math.min(26, slot - barSpacing);
    const labelSlot = barWidth + barSpacing;
    const labelEvery = Math.max(points.length <= 6 ? 1 : Math.ceil(points.length / 5), Math.ceil(CHART_X_LABEL_WIDTH / labelSlot));
    return (
      <View style={styles.chartCard}>
        <View style={styles.chartHeaderRow}>
          <Text style={styles.chartTitle}>{title}</Text>
          {renderDelta(points, spec)}
        </View>
        <BarChart
          data={withDateLabels(points, labelSlot, labelEvery)}
          width={plotWidth}
          height={150}
          barWidth={barWidth}
          spacing={barSpacing}
          disableScroll
          frontColor={colors.accent}
          barBorderTopLeftRadius={3}
          barBorderTopRightRadius={3}
          rulesType="dashed"
          rulesColor={colors.border}
          rulesThickness={1}
          yAxisTextStyle={styles.axisLabel}
          yAxisLabelWidth={BAR_Y_LABEL_W}
          formatYLabel={(label: string) => spec.fmt(Number(label))}
          xAxisLabelTextStyle={styles.axisLabel}
          noOfSections={3}
          maxValue={computeBarChartMax(maxVal * 1.1, 3)}
          initialSpacing={BAR_EDGE_SPACING}
          endSpacing={BAR_EDGE_SPACING}
          xAxisThickness={1}
          xAxisColor={colors.border}
          yAxisThickness={0}
          isAnimated={!reduceMotion()}
          renderTooltip={(item: ChartPoint) => renderTooltipBubble(item, spec)}
        />
      </View>
    );
  };

  const fmtPace = (pace: number, unit: string) =>
    (cycling ? `${toSpeed(pace).toFixed(1)} ${speedUnit}` : `${fmtPaceValue(pace)} /${unit}`);

  const renderCardioStats = () => {
    if (loading) return <ActivityIndicator size="large" color={colors.save} />;
    if (!cardioStats || cardioStats.session_count === 0) {
      return null;
    }
    // cardioStats comes from the backend always normalized to km/min-per-km —
    // convert to the user's preferred unit before display.
    const { total_distance, total_duration, session_count, avg_pace } = cardioStats;
    const distDisplay = toDisplayDistance(total_distance, distanceUnit);
    const paceDisplay = avg_pace != null ? toDisplayPace(avg_pace, distanceUnit) : null;
    return (
      <View style={styles.statsGrid}>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Sessions</Text>
          <Text style={styles.statValue}>{session_count}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Total Distance</Text>
          <Text style={styles.statValue}>{distDisplay.toFixed(2)} {distanceUnit}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Total Time</Text>
          <Text style={styles.statValue}>{fmtMinutes(total_duration)}</Text>
        </View>
        {paceDisplay != null && (
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>{cycling ? 'Avg Speed' : 'Avg Pace'}</Text>
            <Text style={styles.statValue}>{fmtPace(paceDisplay, distanceUnit)}</Text>
          </View>
        )}
      </View>
    );
  };

  const renderCardioHistory = () => {
    if (loading) return <ActivityIndicator size="large" color={colors.save} />;
    if (cardioHistory.length === 0) {
      return <Text style={styles.emptyText}>No recorded sessions for this exercise yet.</Text>;
    }
    return cardioHistory.map((session, i) => {
      const anim = histAnims.current[i] ?? new Animated.Value(1);
      return (
        <Animated.View key={i} style={{ opacity: anim, transform: [{ translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] }}>
          <View style={styles.historySession}>
            <View style={styles.historyMeta}>
              <Text style={styles.historyLabel}>{session.workout_name}</Text>
              <Text style={styles.historyDate}>{parseApiDate(session.date).toLocaleDateString()}</Text>
            </View>
            {session.bouts.map((bout, j) => {
              const parts: string[] = [];
              if (bout.cardio_duration) parts.push(`${Math.round(bout.cardio_duration)} min`);
              const loggedUnit = bout.distance_unit === 'mi' ? 'mi' : 'km';
              if (bout.distance) parts.push(`${toDisplayDistance(toKm(bout.distance, loggedUnit), distanceUnit).toFixed(2)} ${distanceUnit}`);
              // intensity is a pace in the bout's own unit (min per mi or km)
              if (bout.intensity) {
                const minPerKm = loggedUnit === 'mi' ? bout.intensity / toKm(1, 'mi') : bout.intensity;
                parts.push(`@ ${fmtPace(toDisplayPace(minPerKm, distanceUnit), distanceUnit)}`);
              }
              return (
                <View key={j} style={styles.historySetRow}>
                  <View style={styles.historySetBadge}>
                    <Text style={styles.historySetBadgeText}>{j + 1}</Text>
                  </View>
                  <Text style={styles.historySetReps}>{parts.join(' · ')}</Text>
                </View>
              );
            })}
          </View>
        </Animated.View>
      );
    });
  };

  const renderHoldStats = () => {
    if (loading) return <ActivityIndicator size="large" color={colors.save} />;
    if (!holdStats || holdStats.totalSets === 0) return null;
    return (
      <View style={styles.statsGrid}>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Longest Hold</Text>
          <Text style={styles.statValue}>{holdStats.longestHold ? fmtHold(holdStats.longestHold) : '—'}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Workouts</Text>
          <Text style={styles.statValue}>{holdStats.workouts}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Total Sets</Text>
          <Text style={styles.statValue}>{holdStats.totalSets}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Total Time</Text>
          <Text style={styles.statValue}>{holdStats.totalMinutes < 60 ? fmtHold(holdStats.totalMinutes) : fmtMinutes(holdStats.totalMinutes)}</Text>
        </View>
      </View>
    );
  };

  // Set rows shared by strength and holds: warm-ups get a "W" badge and
  // working sets are numbered on their own, as in the workout log
  const renderSetRows = <T extends { set_type?: string }>(sets: T[], body: (set: T) => React.ReactNode) => {
    let working = 0;
    return sets.map((set, j) => {
      const warmup = set.set_type === 'W';
      if (!warmup) working += 1;
      return (
        <View key={j} style={styles.historySetRow}>
          <View style={[styles.historySetBadge, warmup && { borderColor: colors.warmup }]}>
            <Text style={[styles.historySetBadgeText, warmup && { color: colors.warmup }]}>{warmup ? 'W' : working}</Text>
          </View>
          {body(set)}
        </View>
      );
    });
  };

  const renderHoldHistory = () => {
    if (loading) return <ActivityIndicator size="large" color={colors.save} />;
    if (holdHistory.length === 0) return <Text style={styles.emptyText}>No recorded holds for this exercise yet.</Text>;
    return holdHistory.map((session, i) => {
      const anim = histAnims.current[i] ?? new Animated.Value(1);
      return (
        <Animated.View key={i} style={{ opacity: anim, transform: [{ translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] }}>
          <View style={styles.historySession}>
            <View style={styles.historyMeta}>
              <Text style={styles.historyLabel}>{session.workout_name || 'Workout'}</Text>
              <Text style={styles.historyDate}>{parseApiDate(session.date).toLocaleDateString()}</Text>
            </View>
            {renderSetRows(session.sets, set => (
              <Text style={styles.historySetReps}>{set.cardio_duration ? fmtHold(set.cardio_duration) : '—'}</Text>
            ))}
          </View>
        </Animated.View>
      );
    });
  };

  const renderStats = () => {
    if (exerciseType === 'cardio') return renderCardioStats();
    if (exerciseType === 'duration') return renderHoldStats();
    if (loading) return <ActivityIndicator size="large" color={colors.save} />;
    if (stats.totalSets === 0) {
      return null;
    }
    const lifetimeStatData = [
      { label: 'Workouts',   value: String(stats.workoutCount) },
      { label: 'Total Sets', value: String(stats.totalSets) },
      { label: 'Total Reps', value: String(stats.totalReps) },
    ];
    const prStatData = [
      { label: 'Estimated 1RM', value: stats.estimatedOneRepMax ? toDisplayWeight(stats.estimatedOneRepMax, weightUnit) : '—' },
      { label: 'Max Weight',    value: stats.maxWeight ? toDisplayWeight(stats.maxWeight, weightUnit) : '—' },
      { label: 'Max Reps',      value: String(stats.maxReps || '—') },
      { label: 'Max Vol / Set', value: stats.maxVolume ? toDisplayVolume(stats.maxVolume, weightUnit) : '—' },
    ];
    const renderGrid = (data: { label: string; value: string }[], animOffset: number) => (
      <View style={styles.statsGrid}>
        {data.map((s, i) => (
          <Animated.View
            key={s.label}
            style={[styles.statCard, {
              opacity: statAnims[animOffset + i],
              transform: [{ scale: statAnims[animOffset + i].interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] }) }],
            }]}
          >
            <Text style={styles.statLabel}>{s.label}</Text>
            <Text style={styles.statValue}>{s.value}</Text>
          </Animated.View>
        ))}
      </View>
    );
    const renderLifetimeBox = (data: { label: string; value: string }[], animOffset: number) => (
      <View style={styles.lifetimeBox}>
        {data.map((s, i) => (
          <React.Fragment key={s.label}>
            {i > 0 && <View style={styles.lifetimeDivider} />}
            <Animated.View
              style={[styles.lifetimeCell, {
                opacity: statAnims[animOffset + i],
                transform: [{ scale: statAnims[animOffset + i].interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] }) }],
              }]}
            >
              <Text style={styles.statLabel}>{s.label}</Text>
              <Text style={styles.statValue}>{s.value}</Text>
            </Animated.View>
          </React.Fragment>
        ))}
      </View>
    );
    return (
      <>
        <Text style={styles.sectionTitle}>Lifetime Stats</Text>
        {renderLifetimeBox(lifetimeStatData, 0)}
        <Text style={styles.sectionTitle}>Personal Records</Text>
        {renderGrid(prStatData, lifetimeStatData.length)}
      </>
    );
  };

  const renderOverview = () => (
    <>
      {!isCardio && (
        <>
          <Text style={styles.sectionTitle}>Muscle Breakdown</Text>
          <View style={styles.diagramCard}>
            <MuscleDiagram
              muscles={muscles}
              scale={0.85}
              muscleColors={Object.fromEntries([
                ...(primaryMuscle ? [[primaryMuscle, colors.accent]] : []),
                ...secondaryMuscles.map(m => [m, colors.accent + '80']),
              ])}
            />
          </View>
        </>
      )}

      {/* Primary / secondary muscles */}
      {!isCardio && (primaryMuscle || secondaryMuscles.length > 0) && (
        <View style={styles.muscleRow}>
          {primaryMuscle ? (
            <View style={styles.musclePill}>
              <View style={styles.musclePillLabelRow}>
                <View style={[styles.muscleSwatch, { backgroundColor: colors.accent }]} />
                <Text style={styles.musclePillLabel}>Primary</Text>
              </View>
              <Text style={styles.musclePillValue}>{primaryMuscle}</Text>
            </View>
          ) : null}
          {secondaryMuscles.length > 0 && (
            <View style={styles.musclePill}>
              <View style={styles.musclePillLabelRow}>
                <View style={[styles.muscleSwatch, { backgroundColor: colors.accent + '80' }]} />
                <Text style={styles.musclePillLabel}>Secondary</Text>
              </View>
              <Text style={styles.musclePillValue}>{secondaryMuscles.join(', ')}</Text>
            </View>
          )}
        </View>
      )}

      {scoreEntry?.rank && !isPremium && (
        // The rank itself is premium; a free account sees that this lift has one
        <TouchableOpacity
          style={[styles.scoreCard, styles.scoreCardLocked]}
          activeOpacity={0.8}
          onPress={() => (navigation as any).navigate('ProgressTab', { screen: 'StrengthScore', initial: false })}
          accessibilityRole="button"
          accessibilityLabel="Strength Score rank, premium"
        >
          <View style={[styles.scoreCircle, { borderColor: colors.border }]}>
            <Ionicons name="lock-closed" size={16} color={colors.textSecondary} />
          </View>
          <View style={styles.scoreCardTextCol}>
            <Text style={[styles.scoreCardLabel, { color: colors.textPrimary }]}>Strength Score</Text>
            <Text style={[styles.scoreCardRank, { color: colors.textSecondary }]}>See how this lift ranks</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
        </TouchableOpacity>
      )}

      {scoreEntry?.rank && isPremium && (() => {
        const rankColor = SCORE_RANK_COLORS[scoreEntry.rank.label] ?? colors.accent;
        const textColor = contrastTextColor(rankColor);
        const pct = scoreEntry.percentile ?? 0;
        return (
          <TouchableOpacity
            style={[styles.scoreCard, { backgroundColor: rankColor }]}
            activeOpacity={0.8}
            onPress={() => setLiftModalVisible(true)}
          >
            <View style={[styles.scoreCircle, { borderColor: textColor }]}>
              <Text style={[styles.scoreCircleText, { color: textColor }]}>{Math.round(pct)}</Text>
            </View>
            <View style={styles.scoreCardTextCol}>
              <Text style={[styles.scoreCardLabel, { color: textColor }]}>Strength Score</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name={SCORE_RANK_ICONS[scoreEntry.rank.label] ?? 'ellipse-outline'} size={13} color={textColor} />
                <Text style={[styles.scoreCardRank, { color: textColor }]}>{scoreEntry.rank.display}</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={16} color={textColor} />
          </TouchableOpacity>
        );
      })()}

      {!isCardio && !!exerciseId && (
        <ProgressRateCard
          exerciseId={exerciseId}
          weightUnit={weightUnit}
          isPremium={isPremium}
          onUnlock={() => (navigation as any).navigate('Paywall', { source: 'pr_velocity' })}
        />
      )}

      {renderStats()}

      <View style={styles.howToSection}>
        <Text style={styles.sectionTitle}>How to perform</Text>
        <Text style={styles.body}>{exerciseDescription}</Text>
      </View>

      {isCustom && (
        <TouchableOpacity style={styles.editBtn} onPress={() => setEditVisible(true)} activeOpacity={0.7}>
          <Ionicons name="create-outline" size={16} color={colors.accent} />
          <Text style={[styles.deleteBtnText, { color: colors.accent }]}>Edit Exercise</Text>
        </TouchableOpacity>
      )}

      {isCustom && (
        <TouchableOpacity
          style={styles.deleteBtn}
          onPress={handleDelete}
          disabled={deleting}
          activeOpacity={0.7}
        >
          {deleting
            ? <ActivityIndicator size="small" color={colors.danger} />
            : <Text style={[styles.deleteBtnText, { color: colors.danger }]}>Delete Exercise</Text>
          }
        </TouchableOpacity>
      )}
    </>
  );

  const renderTabContent = (tab: TabKey) => {
    switch (tab) {
      case 'overview': return renderOverview();
      case 'charts': return renderCharts();
      case 'history': return renderHistory();
    }
  };

  const renderCharts = () => {
    if (loading) return <ActivityIndicator size="large" color={colors.save} />;
    return (
      <View>
        <View style={styles.progressHeaderRow}>
          <Text style={styles.progressLabel}>Progress</Text>
          <SegmentedControl options={RANGE_SEGMENTS} value={chartRange} onChange={setChartRange} style={styles.rangeToggle} />
        </View>
        {exerciseType === 'cardio' ? (
          <>
            {renderBarChart(chartDistance, `Distance (${distanceUnit})`, hasCardioCharts.distance, { suffix: distanceUnit, fmt: v => (Number.isInteger(v) ? String(v) : v.toFixed(1)) })}
            {cycling
              ? renderChart(chartPace, `Speed (${speedUnit})`, colors.accent, hasCardioCharts.pace, { suffix: speedUnit, fmt: v => v.toFixed(1) })
              : renderChart(chartPace, `Pace (/${distanceUnit})`, colors.accent, hasCardioCharts.pace, { suffix: `/${distanceUnit}`, fmt: v => fmtMinSec(v), lowerIsBetter: true })}
          </>
        ) : (
          <>
            {renderChart(chart1RM, `Estimated 1RM (${weightUnit})`, colors.accent, hasChartData.oneRm)}
            {renderChart(chartMaxWeight, `Max weight (${weightUnit})`, colors.save, hasChartData.maxW)}
            {renderBarChart(chartVolume, `Session volume (${weightUnit})`, hasChartData.vol)}
          </>
        )}
      </View>
    );
  };

  const renderHistory = () => {
    if (exerciseType === 'cardio') return renderCardioHistory();
    if (exerciseType === 'duration') return renderHoldHistory();
    if (loading) return <ActivityIndicator size="large" color={colors.save} />;
    if (historySessions.length === 0) {
      return <Text style={styles.emptyText}>No recorded sets for this exercise yet.</Text>;
    }
    return historySessions.map((session, i) => {
      const anim = histAnims.current[i] ?? new Animated.Value(1);
      return (
        <Animated.View key={i} style={{ opacity: anim, transform: [{ translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] }}>
          <View style={styles.historySession}>
            <View style={styles.historyMeta}>
              <Text style={styles.historyLabel}>{session.workoutName}</Text>
              <Text style={styles.historyDate}>{parseApiDate(session.date).toLocaleDateString()}</Text>
            </View>
            {session.notes ? (
              <Text style={styles.historyNotes}>{session.notes}</Text>
            ) : null}
            {renderSetRows(session.sets, set => (
              <>
                <Text style={styles.historySetReps}>{set.reps} reps</Text>
                {set.weight ? <Text style={styles.historySetWeight}>{toDisplayWeight(set.weight, weightUnit)}</Text> : null}
              </>
            ))}
          </View>
        </Animated.View>
      );
    });
  };

  return (
    <View style={styles.container}>
      {/* Close button — fixed overlay, always visible */}
      <TouchableOpacity style={styles.closeBtn} onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Close">
        <Ionicons name="close" size={18} color="#fff" />
      </TouchableOpacity>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Hero image — only shown when an image exists */}
        {imageUrl ? (
          <View style={styles.heroContainer}>
            <Image source={{ uri: resolveMediaUrl(imageUrl) }} style={styles.heroImage} resizeMode="cover" />
          </View>
        ) : null}
        <View style={styles.content}>
        {/* Title + equipment in parentheses */}
        <Text style={styles.title}>
          {exerciseName}
          {equipment ? <Text style={styles.titleEquipment}> ({equipment})</Text> : null}
        </Text>

        {/* Animated tab bar */}
        <View style={styles.tabBar}>
          {visibleTabs.map((tab, idx) => (
            <React.Fragment key={tab.key}>
              {idx > 0 && <View style={styles.tabDivider} />}
              <TouchableOpacity
                style={styles.tabItem}
                onPress={() => handleTabChange(tab.key)}
                activeOpacity={0.7}
              >
                <Text style={[styles.tabText, activeTab === tab.key && { color: colors.accent, fontWeight: '700' }]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            </React.Fragment>
          ))}
          <Animated.View testID="tab-slider" style={[styles.tabSlider, { backgroundColor: colors.accent, width: tabSlideWidth, opacity: activeTabIndex >= 0 ? 1 : 0, transform: [{ translateX: sliderX }] }]} />
        </View>

        <View style={styles.crossfadeContainer} {...swipeResponder.panHandlers}>
          {/* Keyed, so a tab keeps its place in the tree as it goes from showing
              to fading out to hidden, and nothing in it remounts */}
          {visibleTabs.filter(t => visited.has(t.key)).map(({ key }) => (
            <Animated.View
              key={key}
              style={
                key === activeTab ? [styles.section, { opacity: contentFadeAnim }]
                  : key === prevTab ? [styles.section, styles.crossfadeOverlay, { opacity: prevFadeAnim }]
                  : styles.hiddenTab
              }
              pointerEvents={key === activeTab ? 'auto' : 'none'}
            >
              {renderTabContent(key)}
            </Animated.View>
          ))}
        </View>
        </View>
      </ScrollView>

      {isCustom && (
        <NewExerciseForm
          visible={editVisible}
          onClose={() => setEditVisible(false)}
          onSave={handleEdit}
          muscleGroups={MUSCLE_GROUPS}
          initial={{ name: exerciseName, muscleGroup: isCardio ? '' : muscleGroup, equipment, exerciseType }}
          lockType={historySessions.length + cardioHistory.length + holdHistory.length > 0}
        />
      )}

      <LiftDetailModal
        visible={liftModalVisible}
        onClose={() => setLiftModalVisible(false)}
        lift={scoreEntry}
        weightUnit={weightUnit}
      />
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  // Hero
  heroContainer: {
    height: 280,
    width: '100%',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  closeBtn: {
    position: 'absolute',
    zIndex: 10,
    top: 52,
    right: spacing.md,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  content: {
    padding: spacing.md,
    paddingBottom: spacing.lg,
  },
  title: {
    fontSize: typography.fontSize.lg,
    color: colors.textPrimary,
    fontWeight: '700',
    marginBottom: spacing.md,
  },
  titleEquipment: {
    fontSize: typography.fontSize.lg,
    color: colors.textSecondary,
    fontWeight: '400',
  },

  // Animated tab bar
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    marginBottom: spacing.md,
    height: 44,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabDivider: {
    width: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.sm,
  },
  tabText: {
    fontSize: typography.fontSize.sm,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  tabSlider: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    height: 2,
  },

  // Primary / secondary pills (About tab)
  muscleRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  musclePill: {
    flex: 1,
  },
  musclePillLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: spacing.xs,
  },
  muscleSwatch: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  musclePillLabel: {
    fontSize: typography.fontSize.sm,
    color: colors.textSecondary,
    textTransform: 'uppercase',
  },
  musclePillValue: {
    fontSize: typography.fontSize.md,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  section: {
    marginBottom: spacing.lg,
  },
  crossfadeContainer: {
    position: 'relative',
  },
  crossfadeOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  hiddenTab: {
    display: 'none',
  },
  sectionTitle: {
    fontSize: typography.fontSize.md,
    color: colors.textPrimary,
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  howToSection: {
    marginBottom: spacing.md,
  },
  diagramCard: {
    marginBottom: spacing.md,
  },
  scoreCardLocked: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  scoreCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.lg,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
  },
  scoreCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreCircleText: {
    fontSize: typography.fontSize.sm,
    fontWeight: '800',
  },
  scoreCardTextCol: {
    flex: 1,
  },
  scoreCardLabel: {
    fontSize: typography.fontSize.xs,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  scoreCardRank: {
    fontSize: typography.fontSize.sm,
    fontWeight: '600',
    marginTop: 2,
  },
  body: {
    fontSize: typography.fontSize.sm,
    color: colors.textPrimary,
    lineHeight: 22,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  lifetimeBox: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  lifetimeCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
  },
  lifetimeDivider: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  statCard: {
    flexBasis: '47%',
    flexGrow: 0,
    backgroundColor: colors.surface,
    borderTopWidth: 2,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderLeftWidth: 1,
    borderTopColor: colors.accent,
    borderRightColor: colors.border,
    borderBottomColor: colors.border,
    borderLeftColor: colors.border,
    borderRadius: 12,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
  },
  statLabel: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.xs,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: spacing.xs,
    textAlign: 'center',
  },
  statValue: {
    fontSize: typography.fontSize.lg,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  emptyText: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
  },
  historySession: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  historyMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  historyLabel: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  historyDate: {
    color: colors.textSecondary,
    fontSize: typography.fontSize.sm,
  },
  historyNotes: {
    fontSize: typography.fontSize.sm,
    color: colors.textSecondary,
    fontStyle: 'italic',
    marginBottom: spacing.xs,
  },
  historySetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    gap: spacing.sm,
  },
  historySetBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historySetBadgeText: { fontSize: typography.fontSize.xs, fontWeight: '700', color: colors.textSecondary },
  historySetReps: { flex: 1, fontSize: typography.fontSize.sm, color: colors.textPrimary, fontWeight: '500' },
  historySetWeight: { fontSize: typography.fontSize.sm, fontWeight: '700', color: colors.textPrimary },
  progressHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
  },
  progressLabel: {
    fontSize: typography.fontSize.xs,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  rangeToggle: { width: 172, backgroundColor: colors.surface },
  chartCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  chartHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  chartTitle: {
    fontSize: typography.fontSize.sm,
    fontWeight: '600',
    color: colors.textSecondary,
    flexShrink: 1,
  },
  chartEmptyNote: {
    fontSize: typography.fontSize.sm,
    color: colors.textSecondary,
    paddingVertical: spacing.md,
    textAlign: 'center',
  },
  deltaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  deltaText: {
    fontSize: typography.fontSize.xs,
    fontWeight: '700',
  },
  tooltipBubble: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    alignItems: 'center',
  },
  tooltipDate: {
    fontSize: 10,
    color: colors.textSecondary,
  },
  tooltipValue: {
    fontSize: typography.fontSize.sm,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  axisLabel: { fontSize: 9, color: colors.textSecondary },
  xAxisDate: { width: CHART_X_LABEL_WIDTH, textAlign: 'center' },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
    marginTop: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  deleteBtn: {
    alignItems: 'center',
    paddingVertical: spacing.md,
    marginTop: spacing.sm,
  },
  deleteBtnText: {
    fontSize: typography.fontSize.sm,
    fontWeight: '600',
  },
});
