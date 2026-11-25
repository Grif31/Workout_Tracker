import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Image,
  Modal,
  Pressable,
  Alert,
  ScrollView,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../../context/AuthContext';
import { ProfileStackParamsList } from '../../navigation/types';
import { useFocusEffect } from '@react-navigation/native';
import { typography } from '../../theme/typography';
import { useTheme, type Colors } from '../../context/ThemeContext';
import { spacing } from '../../theme/spacing';
import type { PR } from './PersonalRecordsScreen';
import { toDisplayVolume, roundTenth, type WeightUnit, GPS_DISTANCE_UNIT_KEY, toDisplayDistance, toDisplayElevation, elevationLabel, toKm } from '../../utils/units';
import PressableScale from '../../components/PressableScale';
import { fmtDuration } from '../../utils/cardioFormat';
import { GREEK_RANK_CACHED_KEY, WEEKLY_GOAL_KEY, PROFILE_FRAME_RANK_KEY } from '../../constants/storageKeys';
import type { GreekRankData } from '../../utils/greekRank';
import { apiFetch, resolveMediaUrl } from '../../utils/api';
import { appCache } from '../../utils/appCache';
import ProfileAvatarFrame, { GREEK_RANK_COLORS, frameOverflow } from '../../components/ProfileAvatarFrame';
import { rankTextColor } from '../../constants/greekRanks';
import { LaurelBranch } from '../../components/LaurelWreath';
import { fmtHold } from '../../components/workout/types';
import WorkoutCalendar, { type CalView } from '../../components/WorkoutCalendar';
import SegmentedControl from '../../components/SegmentedControl';
import SectionRule from '../../components/SectionRule';
import { writeWidgetGreekRank } from '../../utils/widgetData';
import {
  ACHIEVEMENTS_CACHE_KEY, fetchAchievements, showcaseBadges, type AchievementsData,
} from '../../utils/achievements';
import AchievementBadge from '../../components/achievements/AchievementBadge';
import {
  MAX_PROFILE_PINS as MAX_PINS, PR_PINS_BASE, type Pin, type ServerPin,
  samePin, defaultPins, parseStoredPins, resolvePin, recentPrChange, toServerPin, fromServerPin,
} from '../../utils/profilePins';

const PAGE_SIZE = 20;
const HISTORY_VIEW_BASE = 'profile_history_view';

type HistoryView = 'list' | CalView;
const HISTORY_VIEWS: readonly { key: HistoryView; label: string }[] = [
  { key: 'list', label: 'List' },
  { key: 'month', label: 'Month' },
  { key: 'year', label: 'Year' },
  { key: 'multiyear', label: 'All Years' },
];

// Profile's pinned badges, under the name
const PINNED_BADGE = 48;
const PINNED_SLOT = 52;

type Props = NativeStackScreenProps<ProfileStackParamsList, 'ProfileHome'>;

type Workout = {
  id: number;
  name: string;
  date: string;
  notes?: string;
  duration?: number;
  volume?: number;
  workout_type?: string;
  cardio_duration?: number | null;
  distance?: number;
  distance_unit?: string;
  pr_count?: number;
  num_exercises?: number;
};

type ProfileStats = {
  total_workouts: number;
  longest_streak: number;
  current_streak: number;
  total_volume: number;
  cardio_activities: number;
  cardio_distance_km: number;
  cardio_minutes: number;
};

// Unique exercises that have at least one PR record
type ExerciseOption = { exercise_template_id: number; exercise_name: string; equipment?: string | null; muscle_group?: string };
type EditStep = 'closed' | 'list' | 'exercise' | 'type';

export default function ProfileScreen({ navigation }: Props) {
  const { user } = useAuth();
  const { colors, mode } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const unit = user?.weight_unit || 'lbs';
  const prPinsKey = `${PR_PINS_BASE}_${user?.id}`;
  const weeklyGoalKey = `${WEEKLY_GOAL_KEY}_${user?.id}`;

  const [selectedFrame, setSelectedFrame] = useState('Neophyte');
  const [distanceUnit, setDistanceUnit] = useState<'km' | 'mi'>('mi');

  useEffect(() => {
    if (!user?.id) return;
    AsyncStorage.getItem(`${GPS_DISTANCE_UNIT_KEY}_${user.id}`).then(v => {
      setDistanceUnit(v === 'km' ? 'km' : 'mi');
    });
  }, [user?.id]);
  const [greekRank, setGreekRank]         = useState<string | null>(null);

  const historyViewKey = `${HISTORY_VIEW_BASE}_${user?.id}`;
  const [historyView, setHistoryView] = useState<HistoryView>('list');
  // Bumped with every fetchAll so the calendar refetches its logged days alongside the list
  const [historyRefresh, setHistoryRefresh] = useState(0);

  useEffect(() => {
    if (!user?.id) return;
    AsyncStorage.getItem(historyViewKey).then(v => {
      if (HISTORY_VIEWS.some(o => o.key === v)) setHistoryView(v as HistoryView);
    });
  }, [user?.id]);

  const changeHistoryView = (v: HistoryView) => {
    setHistoryView(v);
    AsyncStorage.setItem(historyViewKey, v);
  };

  const [workouts, setWorkouts]     = useState<Workout[]>([]);
  const [page, setPage]             = useState(1);
  const [hasMore, setHasMore]       = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const loadingMoreRef              = useRef(false);
  const [stats, setStats]           = useState<ProfileStats | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [prs, setPrs]               = useState<PR[]>([]);
  // null until the user chooses, and the card shows defaults worked out from their PRs
  const [savedPins, setSavedPins]     = useState<Pin[] | null>(null);
  const [editStep, setEditStep]       = useState<EditStep>('closed');
  // Exercise chosen in the editor, waiting for its PR type pick
  const [pendingExercise, setPendingExercise] = useState<{ id: number; name: string } | null>(null);
  const [prSearch, setPrSearch]       = useState('');
  const [prMuscle, setPrMuscle]       = useState<string | null>(null);

  const displayName = user?.name?.trim() || user?.username;
  const weightUnit: WeightUnit = user?.weight_unit === 'kg' ? 'kg' : 'lbs';

  const avatarSource = useMemo(() =>
    user?.profile_pic_url
      ? { uri: resolveMediaUrl(user.profile_pic_url) }
      : require('../../assets/profile-placeholder.png'),
  [user?.profile_pic_url]);

  // Populate from preload cache instantly on mount
  useEffect(() => {
    const pw = appCache.get<{ workouts: Workout[]; total: number; has_more: boolean }>('profile_workouts');
    const ps = appCache.get<ProfileStats>('profile_stats');
    const cachedPrs = appCache.get<PR[]>('prs');
    // greek-rank, not strength-score: it needs no gender, so every user has one
    const greek = appCache.get<GreekRankData>('greek_rank');
    if (pw) {
      setWorkouts(pw.workouts ?? []);
      setHasMore(pw.has_more);
    }
    if (ps) setStats(ps);
    if (cachedPrs) setPrs(cachedPrs);
    if (greek?.greek_rank) {
      setGreekRank(greek.greek_rank);
      AsyncStorage.setItem(GREEK_RANK_CACHED_KEY, greek.greek_rank);
    }
  }, []);

  // Load saved pins + profile frame + cached Greek rank from AsyncStorage once on mount
  useEffect(() => {
    AsyncStorage.multiGet([prPinsKey, `${PROFILE_FRAME_RANK_KEY}_${user?.id}`, GREEK_RANK_CACHED_KEY]).then(pairs => {
      const [pinsRaw, frameRaw, rankRaw] = pairs.map(p => p[1]);
      setSavedPins(prev => prev ?? parseStoredPins(pinsRaw));
      if (frameRaw) setSelectedFrame(frameRaw);
      if (rankRaw) setGreekRank(rankRaw);
    });
  }, []);


  const cachePins = (next: Pin[] | null) =>
    next ? AsyncStorage.setItem(prPinsKey, JSON.stringify(next)) : AsyncStorage.removeItem(prPinsKey);

  const putPins = (next: Pin[]) =>
    apiFetch('/api/personal-records/pins', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pins: next.map(toServerPin) }),
    });

  // Optimistic, put back if the server refuses
  const savePins = async (next: Pin[]) => {
    const prev = savedPins;
    setSavedPins(next);
    cachePins(next);
    let ok = false;
    try { ok = (await putPins(next)).ok; } catch {}
    if (!ok) {
      setSavedPins(prev);
      cachePins(prev);
      Alert.alert("Couldn't save your PRs", 'Check your connection and try again.');
    }
  };

  // The server holds the choice. A phone that chose before it did (the cache
  // only) hands its choice up the first time the server says it has none.
  const syncPins = async (data: { saved?: boolean; pins?: ServerPin[] }) => {
    if (data.saved) {
      const next = (data.pins ?? []).map(fromServerPin);
      setSavedPins(next);
      cachePins(next);
      return;
    }
    const local = parseStoredPins(await AsyncStorage.getItem(prPinsKey));
    setSavedPins(local);
    if (local) putPins(local).catch(() => {});
  };

  const fetchAll = async () => {
    setHistoryRefresh(n => n + 1);
    try {
      const goalRaw = await AsyncStorage.getItem(weeklyGoalKey);
      const weeklyGoal = goalRaw ? (parseInt(goalRaw, 10) || 3) : 3;

      const [workoutsRes, statsRes, prsRes, scoreRes, pinsRes] = await Promise.all([
        apiFetch(`/api/workouts?page=1&per_page=${PAGE_SIZE}`),
        apiFetch(`/api/stats/profile?weekly_goal=${weeklyGoal}`),
        apiFetch('/api/personal-records'),
        apiFetch('/api/stats/greek-rank'),
        apiFetch('/api/personal-records/pins'),
      ]);
      if (workoutsRes.ok) {
        const data = await workoutsRes.json();
        setWorkouts(data.workouts);
        setHasMore(data.has_more);
        setPage(1);
      }
      if (statsRes.ok) setStats(await statsRes.json());
      if (scoreRes.ok) {
        const d = await scoreRes.json();
        if (d.greek_rank) {
          setGreekRank(d.greek_rank);
          AsyncStorage.setItem(GREEK_RANK_CACHED_KEY, d.greek_rank);
          writeWidgetGreekRank(user?.id, d);
        }
      }
      if (prsRes.ok) {
        const data: PR[] = await prsRes.json();
        setPrs(data);
      }
      // Offline keeps the phone's cached choice
      if (pinsRes.ok) await syncPins(await pinsRes.json());
    } catch {
    } finally {
      setRefreshing(false);
    }
  };

  const fetchMoreWorkouts = async () => {
    if (loadingMoreRef.current || !hasMore) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const res = await apiFetch(`/api/workouts?page=${nextPage}&per_page=${PAGE_SIZE}`);
      if (res.ok) {
        const data = await res.json();
        setWorkouts(prev => [...prev, ...data.workouts]);
        setHasMore(data.has_more);
        setPage(nextPage);
      }
    } catch {
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  };

  const [badgeData, setBadgeData] = useState<AchievementsData | null>(() => appCache.get<AchievementsData>(ACHIEVEMENTS_CACHE_KEY));

  useFocusEffect(useCallback(() => {

    fetchAll();
    // The cache holds a pin choice made in the Trophy Hall, before the fetch lands
    const cachedBadges = appCache.get<AchievementsData>(ACHIEVEMENTS_CACHE_KEY);
    if (cachedBadges) setBadgeData(cachedBadges);
    fetchAchievements().then(fresh => { if (fresh) setBadgeData(fresh); });
    AsyncStorage.getItem(`${PROFILE_FRAME_RANK_KEY}_${user?.id}`).then(val => {
      if (val) setSelectedFrame(val);
    });
  }, []));

  const handleRefresh = () => { setRefreshing(true); fetchAll(); };

  // Stable, so the memoized calendar skips the screen's unrelated re-renders
  const handleSelectCalendarWorkout = useCallback((workout: { id: number; workout_type?: string }) => {
    workout.workout_type === 'cardio'
      ? navigation.navigate('CardioDetails', { workoutId: workout.id })
      : navigation.navigate('WorkoutDetails', { workoutId: workout.id });
  }, [navigation]);

  const fmtVolume = (v: number) => {
    if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
    if (v >= 1_000) return `${(v / 1_000).toFixed(1)}k`;
    return String(v);
  };

  const fmtTime = (min: number) =>
    `${Math.floor(min)}:${String(Math.round((min % 1) * 60)).padStart(2, '0')}`;

  // What the card shows, each with its record. A pin whose PR is gone drops
  // out here, and with it from the next save, so it never holds a slot.
  const shownPins = useMemo(() =>
    (savedPins ?? defaultPins(prs))
      .map(pin => ({ pin, pr: resolvePin(prs, pin) }))
      .filter((s): s is { pin: Pin; pr: PR } => s.pr != null),
  [savedPins, prs]);
  const pins = useMemo(() => shownPins.map(s => s.pin), [shownPins]);

  // Unique exercises available to pin
  const exerciseOptions: ExerciseOption[] = useMemo(() => {
    const seen = new Set<number>();
    const out: ExerciseOption[] = [];
    for (const p of prs) {
      if (!seen.has(p.exercise_template_id)) {
        seen.add(p.exercise_template_id);
        out.push({ exercise_template_id: p.exercise_template_id, exercise_name: p.exercise_name, equipment: p.equipment, muscle_group: p.muscle_group });
      }
    }
    return out.sort((a, b) => a.exercise_name.localeCompare(b.exercise_name));
  }, [prs]);

  const prMuscleOptions: string[] = useMemo(() => {
    const muscles = new Set(exerciseOptions.map(e => e.muscle_group ?? 'Other'));
    return Array.from(muscles).sort();
  }, [exerciseOptions]);

  const filteredExerciseOptions = useMemo(() => {
    const q = prSearch.trim().toLowerCase();
    return exerciseOptions.filter(e =>
      (!q || e.exercise_name.toLowerCase().includes(q)) &&
      (!prMuscle || e.muscle_group === prMuscle)
    );
  }, [exerciseOptions, prSearch, prMuscle]);

  const closeEditor = () => {
    setEditStep('closed');
    setPendingExercise(null);
    setPrSearch('');
    setPrMuscle(null);
  };

  const handleAddPin = (pin: Pin) => {
    if (pins.length >= MAX_PINS || pins.some(p => samePin(p, pin))) return;
    savePins([...pins, pin]);
    setPendingExercise(null);
    setPrSearch('');
    setPrMuscle(null);
    setEditStep('list');
  };

  const handleRemovePin = (index: number) => savePins(pins.filter((_, i) => i !== index));

  const handleMovePin = (index: number, by: -1 | 1) => {
    const to = index + by;
    if (to < 0 || to >= pins.length) return;
    const next = [...pins];
    [next[index], next[to]] = [next[to], next[index]];
    savePins(next);
  };

  const prValueText = (pr: PR) =>
    pr.pr_type === 'max_weight' ? `${pr.value} ${unit}`
      : pr.pr_type === 'max_reps' ? `${pr.value} reps`
      : pr.pr_type === 'best_time' ? fmtTime(pr.value)
      : pr.pr_type === 'max_duration' ? fmtHold(pr.value)
      : pr.pr_type === 'max_elevation' ? `${Math.round(toDisplayElevation(pr.value, distanceUnit))} ${elevationLabel(distanceUnit)}`
      : `${toDisplayDistance(pr.value, distanceUnit).toFixed(1)} ${distanceUnit}`;

  // The PR picker's rows, grouped so an exercise's many rep records read as
  // one table (weight on the left, reps on the right) instead of a stack of
  // identical "Max Reps" rows. One-off records come first, without a heading.
  const prPickerSections = (exerciseId: number) => {
    type Option = { title: string; value: string; prType: PR['pr_type']; context: number | null; sort: number };
    const groups: Record<'top' | 'reps' | 'times' | 'distances', Option[]> = { top: [], reps: [], times: [], distances: [] };
    const seen = new Set<string>();
    for (const p of prs) {
      // Estimated 1RM is a trend metric, never shown as a PR.
      if (p.exercise_template_id !== exerciseId || p.pr_type === 'estimated_1rm') continue;
      const key = `${p.pr_type}:${p.weight_context ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const context = p.weight_context ?? null;
      const base = { prType: p.pr_type, context, value: prValueText(p), sort: context ?? 0 };
      switch (p.pr_type) {
        case 'max_reps':
          groups.reps.push({ ...base, title: context ? `${context} ${unit}` : 'Bodyweight', sort: -(context ?? 0) });
          break;
        case 'best_time':
          groups.times.push({ ...base, title: p.pr_label.replace(/ Best Time$/, '') });
          break;
        case 'best_distance':
          groups.distances.push({ ...base, title: p.pr_label.replace(/ Best Distance$/, '') });
          break;
        default:
          groups.top.push({ ...base, title: p.pr_type === 'max_weight' ? 'Max Weight' : p.pr_label });
      }
    }
    const bySort = (a: Option, b: Option) => a.sort - b.sort;
    return [
      { key: 'top', title: null, options: groups.top },
      { key: 'reps', title: 'Most reps at a weight', options: groups.reps.sort(bySort) },
      { key: 'times', title: 'Fastest time', options: groups.times.sort(bySort) },
      { key: 'distances', title: 'Farthest distance', options: groups.distances.sort(bySort) },
    ].filter(s => s.options.length > 0);
  };

  const prTypeText = (pr: PR) =>
    pr.pr_type === 'max_weight' ? 'Max Weight'
      : pr.pr_type === 'max_reps' ? (pr.weight_context != null ? `@ ${pr.weight_context} ${unit}` : 'Max Reps')
      : pr.pr_label;

  // Only for a PR from the last two weeks: what it beat by, or that it's a first
  const prChangeText = (pr: PR): string | null => {
    const change = recentPrChange(pr, new Date());
    if (change === null) return null;
    if (change === 'new') return 'New PR';
    switch (pr.pr_type) {
      case 'max_weight':  return `+${roundTenth(change)} ${unit}`;
      case 'max_reps':    return `+${change} rep${change === 1 ? '' : 's'}`;
      case 'best_time':   return `${fmtTime(change)} faster`;
      case 'max_duration': return `+${fmtHold(change)}`;
      case 'max_elevation': return `+${Math.round(toDisplayElevation(change, distanceUnit))} ${elevationLabel(distanceUnit)}`;
      case 'best_distance':
      case 'longest_distance': return `+${toDisplayDistance(change, distanceUnit).toFixed(1)} ${distanceUnit}`;
      default: return null;
    }
  };

  const openProgression = (pr: PR) => navigation.navigate('PRProgression', {
    exerciseTemplateId: pr.exercise_template_id,
    exerciseName: pr.exercise_name,
    prType: pr.pr_type,
    weightContext: pr.weight_context,
  });

  // Each card opens its own progression; the title and "See all" open the
  // dashboard. Separate touchables rather than one around the box: an
  // accessible wrapper hides the cards and the pencil from VoiceOver.
  const renderPRBar = () => {
    if (prs.length === 0) return null;
    // Fewer PRs get bigger cards, so one or two don't sit small in an empty box
    const size = shownPins.length >= 3 ? 'sm' : shownPins.length === 2 ? 'md' : 'lg';
    const openDashboard = () => navigation.navigate('PRDashboard');
    return (
      <View style={styles.prSectionBox}>
        <View style={styles.prSectionHeader}>
          <View style={styles.prEditSpacer} />
          <TouchableOpacity
            style={styles.prSectionTitleRow}
            onPress={openDashboard}
            accessibilityRole="button"
            accessibilityLabel="Personal Records, see all"
          >
            <LaurelBranch height={16} color={colors.prGoldBorder} />
            <Text style={styles.prSectionTitle}>Personal Records</Text>
            <LaurelBranch side="right" height={16} color={colors.prGoldBorder} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.prEditBtn}
            onPress={() => setEditStep('list')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Edit displayed PRs"
          >
            <Ionicons name="pencil" size={14} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={styles.prCards} testID={`pr-cards-${size}`}>
          {shownPins.map(({ pr }, i) => {
            const change = prChangeText(pr);
            const text = (
              <>
                <Text
                  style={[styles.prCardName, size === 'md' && styles.prCardNameMd, size === 'lg' && styles.prCardNameLg]}
                  numberOfLines={2}
                >
                  {pr.exercise_name}
                </Text>
                <Text style={[styles.prCardValue, size === 'md' && styles.prCardValueMd, size === 'lg' && styles.prCardValueLg]}>
                  {prValueText(pr)}
                </Text>
                <Text style={[styles.prCardType, size === 'lg' && styles.prCardTypeLg]}>
                  {prTypeText(pr)}
                </Text>
                {change && <Text style={styles.prCardChange} numberOfLines={1}>{change}</Text>}
              </>
            );
            return (
              <PressableScale
                key={`${pr.exercise_template_id}:${pr.pr_type}:${pr.weight_context ?? ''}:${i}`}
                style={[styles.prCard, size === 'lg' && styles.prCardLg]}
                onPress={() => openProgression(pr)}
                accessibilityRole="button"
                accessibilityLabel={[pr.exercise_name, prTypeText(pr), prValueText(pr), change].filter(Boolean).join(', ')}
              >
                <Ionicons
                  name="trophy"
                  size={size === 'lg' ? 34 : size === 'md' ? 26 : 22}
                  color={colors.prGold}
                  style={size === 'lg' ? styles.trophyIconLg : styles.trophyIcon}
                />
                {/* One PR has the whole width: trophy beside the text, not above it */}
                {size === 'lg' ? <View style={styles.prCardTextLg}>{text}</View> : text}
              </PressableScale>
            );
          })}
        </View>

        <TouchableOpacity style={styles.prSeeAll} onPress={openDashboard} accessibilityRole="button">
          <Text style={styles.prSeeAllText}>See all PRs</Text>
          <Ionicons name="chevron-forward" size={14} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>
    );
  };

  const avatarBleed = frameOverflow(selectedFrame, 72, 64);
  // The pinned badges, or the finest three until the user picks (TODO §27 Phase 4)
  const pinnedBadges = useMemo(() => (badgeData ? showcaseBadges(badgeData) : []), [badgeData]);

  // Memoized as an element (not a function ref) so FlatList never remounts it
  // and the Image never reloads between tab visits.
  const compactPRs = prs.length > 0 && shownPins.length === 0;
  const listHeader = useMemo(() => (
    <View>
      <View style={styles.titleRow}>
        <View style={{ width: 24 }} />
        <View style={{ alignItems: 'center' }}>
          {greekRank ? (
            <TouchableOpacity
              onPress={() => navigation.navigate('GreekRank')}
              accessibilityRole="button"
              accessibilityLabel={`Greek Rank: ${greekRank}`}
              style={[styles.rankBadgePill, { backgroundColor: (GREEK_RANK_COLORS[greekRank] ?? GREEK_RANK_COLORS.Neophyte) + '22', borderColor: GREEK_RANK_COLORS[greekRank] ?? GREEK_RANK_COLORS.Neophyte }]}
            >
              <Text style={[styles.rankBadgeText, { color: rankTextColor(greekRank, GREEK_RANK_COLORS.Neophyte, mode) }]}>
                {greekRank}
              </Text>
            </TouchableOpacity>
          ) : (
            <Text style={[styles.title, typography.title]}>Profile</Text>
          )}
        </View>
        <TouchableOpacity onPress={() => navigation.navigate('Settings')} accessibilityRole="button" accessibilityLabel="Settings">
          <Ionicons name="settings-outline" size={24} color={colors.textSecondary} />
        </TouchableOpacity>
      </View>

      <PressableScale
        accessibilityRole="button"
        style={[styles.card, { backgroundColor: colors.surface, padding: spacing.md }]}
        onPress={() => navigation.navigate('EditProfile')}
      >
        {/* The frame's ornaments draw past its box: room on every side so they clear the card edge */}
        <View style={[styles.avatarContainer, { margin: avatarBleed, marginRight: avatarBleed + spacing.md }]}>
          <Image
            source={avatarSource}
            style={styles.image}
          />
          <ProfileAvatarFrame rankName={selectedFrame} size={72} avatarSize={64} />
        </View>
        <View style={styles.userInfo}>
          <Text style={[styles.value, { color: colors.textPrimary }]}>
            {displayName || '—'}
          </Text>
          {!!user?.bio && (
            <Text style={styles.workoutCount} numberOfLines={2}>{user.bio}</Text>
          )}
          {pinnedBadges.length > 0 && (
            <TouchableOpacity
              style={styles.pinnedBadges} onPress={() => navigation.navigate('Achievements')}
              accessibilityRole="button"
              accessibilityLabel={`Pinned badges: ${pinnedBadges.map(b => b.title).join(', ')}. Opens the Trophy Hall`}
            >
              {pinnedBadges.map(b => (
                // Equal slots, centred: the outlines differ (plaque, octagon, compass), so a plain gap looks uneven
                <View key={b.key} style={styles.pinnedSlot} accessible={false} importantForAccessibility="no-hide-descendants">
                  <AchievementBadge badgeKey={b.key} threshold={b.threshold} weightUnit={badgeData!.weight_unit} size={PINNED_BADGE} />
                </View>
              ))}
            </TouchableOpacity>
          )}
        </View>
      </PressableScale>

      {/* Stats: one card, with the cardio totals as a second row when there are any */}
      <View
        testID="profile-stats-card"
        style={styles.statsCard}
      >
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Workouts</Text>
            <Text style={styles.statValue}>{stats?.total_workouts ?? '—'}</Text>
          </View>
          <View style={[styles.statBox, styles.statBoxDivider]}>
            <Text style={styles.statLabel}>Longest Streak</Text>
            <Text style={styles.statValue}>{stats ? `${stats.longest_streak}w` : '—'}</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Total Volume</Text>
            <Text style={styles.statValue}>{stats ? `${fmtVolume(stats.total_volume)} ${unit}` : '—'}</Text>
          </View>
        </View>

        {/* Cardio totals, the runner's counterpart to Total Volume. Hidden for
            lifters: nothing to show until an activity is logged. */}
        {!!stats?.cardio_activities && (
          <View style={[styles.statsRow, styles.statsRowDivider]}>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Activities</Text>
              <Text style={styles.statValue}>{stats.cardio_activities}</Text>
            </View>
            <View style={[styles.statBox, styles.statBoxDivider]}>
              {/* Machine cardio is often logged as time with no distance, which
                  would read "0 mi" — show what they actually logged */}
              <Text style={styles.statLabel}>{stats.cardio_distance_km > 0 ? 'Total Distance' : 'Total Time'}</Text>
              <Text style={styles.statValue}>
                {stats.cardio_distance_km > 0
                  ? `${roundTenth(toDisplayDistance(stats.cardio_distance_km, distanceUnit)).toLocaleString()} ${distanceUnit}`
                  : fmtDuration(stats.cardio_minutes)}
              </Text>
            </View>
          </View>
        )}
      </View>

      {(() => {
        const measurements = (
          <TouchableOpacity
            style={[styles.weightRow, compactPRs && styles.compactCard]}
            onPress={() => navigation.navigate('Measurements')}
          >
            <View style={styles.compactText}>
              <Text style={styles.weightRowLabel} numberOfLines={1}>Measurements</Text>
              <Text style={styles.weightRowValue}>
                {user?.bodyweight ? `${roundTenth(user.bodyweight)} ${unit}` : 'Tap to track'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
        );
        // No PRs chosen for display: a full-width empty box wastes the space, so
        // the PR entry shrinks to a card beside Measurements
        if (!compactPRs) return <>{measurements}{renderPRBar()}</>;
        return (
          <View style={styles.compactRow}>
            {measurements}
            <View style={[styles.weightRow, styles.compactCard, styles.prCompactCard]}>
              <TouchableOpacity
                style={styles.compactText}
                onPress={() => navigation.navigate('PRDashboard')}
                accessibilityRole="button"
                accessibilityLabel="Personal Records, see all"
              >
                <Text style={[styles.weightRowLabel, styles.prCompactLabel]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                  Personal Records
                </Text>
                <Text style={styles.weightRowValue}>See all {prs.length}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.prEditBtn}
                onPress={() => setEditStep('list')}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Edit displayed PRs"
              >
                <Ionicons name="pencil" size={14} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>
        );
      })()}

      <View style={styles.historyHeader}>
        <SectionRule label="Workout History" />
        <SegmentedControl options={HISTORY_VIEWS} value={historyView} onChange={changeHistoryView} style={styles.historyViewSwitch} size="md" />
      </View>
    </View>
  ), [styles, avatarSource, selectedFrame, displayName, user, stats, greekRank, prs, shownPins, weightUnit, unit, distanceUnit, colors, historyView, pinnedBadges, badgeData]);

  const showList = historyView === 'list';

  return (
    <>
      <FlatList
        style={styles.container}
        data={showList ? workouts : []}
        keyExtractor={(item) => item.id.toString()}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={showList
          ? <Text style={styles.emptyText}>No workouts logged yet</Text>
          // Drilling in moves the switch but isn't saved: the view picked by hand stays the one Profile opens on
          : <WorkoutCalendar view={historyView} refreshKey={historyRefresh} onSelectWorkout={handleSelectCalendarWorkout} onChangeView={setHistoryView} />
        }
        ListFooterComponent={showList && loadingMore ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.md }} /> : null}
        refreshing={refreshing}
        onRefresh={handleRefresh}
        onEndReached={showList ? fetchMoreWorkouts : undefined}
        onEndReachedThreshold={0.3}
        renderItem={({ item }) => (
          <PressableScale
            style={styles.workoutCard}
            onPress={() =>
              item.workout_type === 'cardio'
                ? navigation.navigate('CardioDetails', { workoutId: item.id })
                : navigation.navigate('WorkoutDetails', { workoutId: item.id })
            }
          >
            <View style={styles.cardHeader}>
              <Text style={styles.workoutName} numberOfLines={1}>{item.name}</Text>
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
            {(() => {
              // Plain middot-joined text rather than pills — the bubbles read as
              // tappable chips on a card that is itself the tap target.
              const parts = item.workout_type === 'cardio'
                ? [
                    // cardio_duration is the time logged; duration is only the
                    // logging screen's timer, ~0 for a run entered afterwards
                    (item.cardio_duration ?? item.duration) != null
                      ? `${Math.round(item.cardio_duration ?? item.duration ?? 0)} min`
                      : null,
                    item.distance != null && item.distance > 0
                      ? `${toDisplayDistance(toKm(item.distance, item.distance_unit === 'mi' ? 'mi' : 'km'), distanceUnit).toFixed(2)} ${distanceUnit}`
                      : null,
                  ]
                : [
                    item.num_exercises
                      ? `${item.num_exercises} exercise${item.num_exercises !== 1 ? 's' : ''}`
                      : null,
                    item.volume != null && item.volume > 0
                      ? toDisplayVolume(item.volume, weightUnit)
                      : null,
                  ];
              const line = parts.filter(Boolean).join('  ·  ');
              return line ? <Text style={styles.workoutMeta}>{line}</Text> : null;
            })()}
          </PressableScale>
        )}
      />

      {/* Editor for the PRs shown on the Personal Records card */}
      <Modal
        visible={editStep !== 'closed'}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={closeEditor}
      >
        <View style={[styles.modalContainer, { backgroundColor: colors.background }]}>
          {editStep === 'list' ? (
            <>
              <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
                <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Displayed PRs</Text>
                <TouchableOpacity onPress={closeEditor} hitSlop={8} accessibilityRole="button" accessibilityLabel="Done">
                  <Text style={[styles.modalDone, { color: colors.accent }]}>Done</Text>
                </TouchableOpacity>
              </View>
              <ScrollView contentContainerStyle={{ padding: spacing.md, gap: spacing.sm }}>
                <Text style={styles.editHint}>
                  Pick up to {MAX_PINS} to show on your profile. {pins.length} of {MAX_PINS} chosen.
                </Text>
                {shownPins.map(({ pin, pr }, i) => (
                  <View
                    key={`${pin.exerciseId}:${pin.prType}:${pin.context ?? ''}`}
                    style={[styles.optionRow, { backgroundColor: colors.surface, borderColor: 'transparent' }]}
                  >
                    <View style={styles.editRowText}>
                      <Text style={[styles.optionName, { color: colors.textPrimary }]} numberOfLines={1}>
                        {pr.exercise_name}
                      </Text>
                      <Text style={[styles.optionEquipment, { color: colors.textSecondary }]}>
                        {prValueText(pr)}  ·  {prTypeText(pr)}
                      </Text>
                    </View>
                    <View style={styles.editRowActions}>
                      <TouchableOpacity
                        onPress={() => handleMovePin(i, -1)}
                        disabled={i === 0}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel={`Move ${pr.exercise_name} up`}
                        accessibilityState={{ disabled: i === 0 }}
                      >
                        <Ionicons name="chevron-up" size={20} color={i === 0 ? colors.border : colors.textSecondary} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleMovePin(i, 1)}
                        disabled={i === shownPins.length - 1}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel={`Move ${pr.exercise_name} down`}
                        accessibilityState={{ disabled: i === shownPins.length - 1 }}
                      >
                        <Ionicons name="chevron-down" size={20} color={i === shownPins.length - 1 ? colors.border : colors.textSecondary} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleRemovePin(i)}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${pr.exercise_name}`}
                      >
                        <Ionicons name="remove-circle-outline" size={22} color={colors.textSecondary} />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
                {pins.length < MAX_PINS && (
                  <Pressable
                    style={[styles.optionRow, styles.addRow, { borderColor: colors.border }]}
                    onPress={() => setEditStep('exercise')}
                    accessibilityRole="button"
                  >
                    <Ionicons name="add" size={20} color={colors.accent} />
                    <Text style={[styles.optionName, { color: colors.accent }]}>Add a PR</Text>
                  </Pressable>
                )}
              </ScrollView>
            </>
          ) : editStep === 'type' && pendingExercise ? (
            /* ── Pick PR type ── */
            <>
              <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
                <TouchableOpacity onPress={() => { setPendingExercise(null); setEditStep('exercise'); }} hitSlop={8}>
                  <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
                </TouchableOpacity>
                <Text style={[styles.modalTitle, { color: colors.textPrimary }]} numberOfLines={1}>
                  {pendingExercise.name}
                </Text>
                <TouchableOpacity onPress={closeEditor} hitSlop={8}>
                  <Ionicons name="close" size={24} color={colors.textPrimary} />
                </TouchableOpacity>
              </View>
              {(() => {
                const sections = prPickerSections(pendingExercise.id);
                if (sections.length === 0) {
                  return <Text style={styles.pickEmpty}>No PR data for this exercise</Text>;
                }
                return (
                  <ScrollView contentContainerStyle={styles.pickContent}>
                    <Text style={styles.editHint}>Choose a record to show on your profile.</Text>
                    {sections.map(section => (
                      <View key={section.key}>
                        {section.title && <Text style={styles.pickSectionTitle}>{section.title}</Text>}
                        <View style={styles.pickCard}>
                          {section.options.map((item, i) => {
                            const pin: Pin = { exerciseId: pendingExercise.id, prType: item.prType, context: item.context };
                            // Already on the card: shown checked, and can't be added twice
                            const selected = pins.some(p => samePin(p, pin));
                            return (
                              <Pressable
                                key={`${item.prType}:${item.context}`}
                                style={({ pressed }) => [
                                  styles.pickRow,
                                  i > 0 && styles.pickRowDivider,
                                  (pressed || selected) && { backgroundColor: colors.accent + '1A' },
                                ]}
                                disabled={selected}
                                onPress={() => handleAddPin(pin)}
                                accessibilityRole="button"
                                accessibilityLabel={`${section.title ? `${section.title}, ` : ''}${item.title}: ${item.value}`}
                                accessibilityState={{ selected, disabled: selected }}
                              >
                                <Text style={styles.pickTitle} numberOfLines={1}>{item.title}</Text>
                                <Text style={styles.pickValue}>{item.value}</Text>
                                <Ionicons
                                  name={selected ? 'checkmark-circle' : 'add-circle-outline'}
                                  size={22}
                                  color={selected ? colors.accent : colors.textSecondary}
                                />
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    ))}
                  </ScrollView>
                );
              })()}
            </>
          ) : (
            /* ── Pick exercise ── */
            <>
              <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
                <TouchableOpacity onPress={() => { setPrSearch(''); setPrMuscle(null); setEditStep('list'); }} hitSlop={8} accessibilityLabel="Back">
                  <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
                </TouchableOpacity>
                <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Choose Exercise</Text>
                <TouchableOpacity onPress={closeEditor} hitSlop={8}>
                  <Ionicons name="close" size={24} color={colors.textPrimary} />
                </TouchableOpacity>
              </View>

              <View style={[styles.prSearchRow, { backgroundColor: colors.surface, borderColor: colors.inputBorder }]}>
                <Ionicons name="search-outline" size={16} color={colors.textSecondary} />
                <TextInput
                  style={[styles.prSearchInput, { color: colors.textPrimary }]}
                  value={prSearch}
                  onChangeText={setPrSearch}
                  placeholder="Search exercises…"
                  placeholderTextColor={colors.placeholder}
                  autoCorrect={false}
                  clearButtonMode="while-editing"
                />
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.prChipRow}>
                <TouchableOpacity
                  style={[styles.prChip, !prMuscle && { backgroundColor: colors.accent }]}
                  onPress={() => setPrMuscle(null)}
                >
                  <Text style={[styles.prChipText, { color: !prMuscle ? colors.accentText : colors.textSecondary }]}>All</Text>
                </TouchableOpacity>
                {prMuscleOptions.map(m => (
                  <TouchableOpacity
                    key={m}
                    style={[styles.prChip, prMuscle === m && { backgroundColor: colors.accent }]}
                    onPress={() => setPrMuscle(prMuscle === m ? null : m)}
                  >
                    <Text style={[styles.prChipText, { color: prMuscle === m ? colors.accentText : colors.textSecondary }]}>{m}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <FlatList
                data={filteredExerciseOptions}
                keyExtractor={item => item.exercise_template_id.toString()}
                style={{ flex: 1 }}
                contentContainerStyle={{ padding: spacing.md, gap: spacing.sm }}
                ListEmptyComponent={
                  <Text style={{ color: colors.textSecondary, textAlign: 'center', marginTop: spacing.lg }}>No exercises found</Text>
                }
                renderItem={({ item }) => {
                  const selected = pins.some(p => p.exerciseId === item.exercise_template_id);
                  return (
                    <Pressable
                      style={[styles.optionRow, {
                        backgroundColor: selected ? colors.accent + '22' : colors.surface,
                        borderColor: selected ? colors.accent : 'transparent',
                      }]}
                      onPress={() => { setPendingExercise({ id: item.exercise_template_id, name: item.exercise_name }); setEditStep('type'); }}
                    >
                      <View>
                        <Text style={[styles.optionName, { color: colors.textPrimary }]}>
                          {item.exercise_name}
                          {item.equipment && item.equipment !== 'Bodyweight' && (
                            <Text style={styles.optionEquipment}> · {item.equipment}</Text>
                          )}
                        </Text>
                        {item.muscle_group && (
                          <Text style={[styles.optionEquipment, { color: colors.textSecondary }]}>{item.muscle_group}</Text>
                        )}
                      </View>
                      {selected && <Ionicons name="checkmark-circle" size={20} color={colors.accent} />}
                    </Pressable>
                  );
                }}
              />
            </>
          )}
        </View>
      </Modal>
    </>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    paddingBottom: 0,
  },
  title: { fontWeight: 'bold', color: colors.textPrimary },

  card: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: spacing.md,
    borderRadius: spacing.sm,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  avatarContainer: {
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.border,
  },
  rankBadgePill: {
    borderRadius: 20,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderWidth: 1.5,
  },
  rankBadgeText: { fontSize: typography.fontSize.sm, fontWeight: '700', letterSpacing: 0.5 },
  userInfo: { flex: 1 },
  pinnedBadges: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.sm, alignSelf: 'flex-start', minHeight: 44, alignItems: 'center' },
  pinnedSlot: { width: PINNED_SLOT, height: PINNED_SLOT, alignItems: 'center', justifyContent: 'center' },
  value: { fontSize: typography.fontSize.md, fontWeight: '600', marginBottom: spacing.xs },
  workoutCount: { fontSize: typography.fontSize.sm, color: colors.textSecondary },
  emptyText: {
    textAlign: 'center',
    color: colors.textSecondary,
    marginTop: spacing.lg,
  },
  workoutCard: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    padding: spacing.sm + 4,
    borderRadius: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  workoutName: { fontSize: typography.fontSize.sm, fontWeight: '700', color: colors.textPrimary, flex: 1 },
  prRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginLeft: spacing.sm },
  prText: { fontSize: typography.fontSize.xs, fontWeight: '700', color: colors.prGold },
  workoutDate: { fontSize: 12, color: colors.textSecondary, marginBottom: spacing.xs },
  workoutMeta: { fontSize: typography.fontSize.xs, fontWeight: '500', color: colors.textSecondary },
  weightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: spacing.sm,
    padding: spacing.md,
  },
  weightRowLabel: {
    fontSize: 13,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  weightRowValue: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  compactRow: { flexDirection: 'row', gap: spacing.sm, marginHorizontal: spacing.md, marginBottom: spacing.sm },
  compactCard: { flex: 1, marginHorizontal: 0, marginBottom: 0, gap: spacing.xs },
  compactText: { flex: 1 },
  // Border inset so its 1.5 doesn't make it taller than the Measurements card
  prCompactCard: { borderWidth: 1.5, borderColor: colors.prGoldBorder, padding: spacing.md - 1.5 },
  prCompactLabel: { color: colors.prGold },
  statsCard: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: spacing.sm,
    overflow: 'hidden',
  },
  statsRow: { flexDirection: 'row' },
  // Between the lifting row and the cardio row, matching the column dividers.
  statsRowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  statBox: {
    flex: 1,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.xs,
    alignItems: 'center',
  },
  statBoxDivider: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderLeftColor: colors.border,
    borderRightColor: colors.border,
  },
  statValue: {
    fontSize: typography.fontSize.md,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  statLabel: {
    fontSize: typography.fontSize.xs,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    textAlign: 'center',
  },

  // PR section — the whole box is tappable, entry point into the PR Dashboard
  prSectionBox: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.prGoldBorder,
    borderRadius: 14,
    padding: spacing.sm,
  },
  prSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
    paddingBottom: spacing.sm,
  },
  prSectionTitleRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  prSectionTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: typography.fontSize.sm,
    fontWeight: '700',
    color: colors.prGold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  prCards: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  // The spacer matches the pencil's width so the title stays centred
  prEditSpacer: { width: 22 },
  prEditBtn: { width: 22, alignItems: 'center', justifyContent: 'center' },
  prCard: {
    flex: 1,
    borderRadius: 10,
    padding: spacing.sm,
    alignItems: 'center',
    minHeight: 110,
    backgroundColor: colors.surface,
  },
  prCardLg: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 0,
    padding: spacing.md,
    gap: spacing.md,
  },
  prCardTextLg: { flex: 1, alignItems: 'flex-start' },
  trophyIcon: { marginBottom: spacing.xs },
  trophyIconLg: { marginLeft: spacing.sm },
  prCardName: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: spacing.xs,
    color: colors.textPrimary,
  },
  prCardNameMd: { fontSize: 13 },
  prCardNameLg: { fontSize: 15, textAlign: 'left' },
  prCardValue: {
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
    color: colors.prGold,
  },
  prCardValueMd: { fontSize: 19 },
  prCardValueLg: { fontSize: 24, textAlign: 'left' },
  prCardType: {
    fontSize: 10,
    fontWeight: '500',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  prCardTypeLg: { fontSize: typography.fontSize.xs, textAlign: 'left' },
  prCardChange: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.prGold,
    marginTop: spacing.xs,
  },
  prSeeAll: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  prSeeAllText: { fontSize: typography.fontSize.xs, fontWeight: '600', color: colors.textSecondary },
  editRowText: { flex: 1 },
  editRowActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginLeft: spacing.sm },
  modalDone: { fontSize: typography.fontSize.md, fontWeight: '600' },
  editHint: { fontSize: typography.fontSize.sm, color: colors.textSecondary, marginBottom: spacing.xs },
  addRow: { justifyContent: 'center', gap: spacing.xs, borderStyle: 'dashed' },

  // PR picker: grouped cards, record value right-aligned
  pickContent: { padding: spacing.md, gap: spacing.md },
  pickEmpty: { color: colors.textSecondary, textAlign: 'center', marginTop: spacing.lg },
  pickSectionTitle: {
    fontSize: typography.fontSize.xs,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: spacing.xs,
    marginLeft: spacing.xs,
  },
  pickCard: { backgroundColor: colors.surface, borderRadius: 10, overflow: 'hidden' },
  pickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    minHeight: 52,
  },
  pickRowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pickTitle: { flex: 1, fontSize: 15, fontWeight: '500', color: colors.textPrimary },
  pickValue: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, fontVariant: ['tabular-nums'] },

  // Modal
  modalContainer: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderRadius: 10,
    borderWidth: 1,
  },
  optionName: { fontSize: 15, fontWeight: '500' },
  optionEquipment: { fontSize: 12, fontWeight: '400', color: colors.textSecondary },

  prSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginHorizontal: spacing.md,
    marginTop: spacing.sm,
    borderRadius: spacing.sm,
    borderWidth: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  prSearchInput: { flex: 1, fontSize: typography.fontSize.sm, paddingVertical: spacing.xs },
  prChipRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  prChip: {
    height: 30,
    minWidth: 64,
    borderRadius: 20,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prChipText: { fontSize: typography.fontSize.xs, fontWeight: '600' },

  historyHeader: { paddingHorizontal: spacing.md },
  historyViewSwitch: { marginTop: spacing.md, marginBottom: spacing.md },
});
