import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, FlatList, SectionList, ScrollView, Animated,
  TouchableOpacity, StyleSheet, ActivityIndicator, TextInput,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LaurelBranch } from '../../components/LaurelWreath';
import GoldSectionRule from '../../components/GoldSectionRule';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { useTheme, type Colors } from '../../context/ThemeContext';
import { ProfileStackParamsList } from '../../navigation/types';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { apiFetch } from '../../utils/api';
import { fmtHold } from '../../components/workout/types';
import { GPS_DISTANCE_UNIT_KEY, elevationLabel, toDisplayDistance, toDisplayElevation } from '../../utils/units';
import { usePurchase } from '../../context/PurchaseContext';
import { SCORE_RANK_COLORS, scoreRankTextColor } from '../../constants/strengthRanks';
import { fmtOrdinal, fmtMinSec } from '../../utils/prFormat';
import Collapsible, { useCollapseAnim } from '../../components/Collapsible';
import SegmentedControl from '../../components/SegmentedControl';

type Props = NativeStackScreenProps<ProfileStackParamsList, 'PersonalRecords'>;

export type PR = {
  id: number;
  exercise_template_id: number;
  exercise_name: string;
  equipment?: string | null;
  pr_type: 'max_weight' | 'max_reps' | 'estimated_1rm' | 'best_time' | 'best_distance' | 'max_duration' | 'longest_distance' | 'max_elevation';
  pr_label: string;
  value: number;
  weight_context: number | null;
  achieved_at: string;
  muscle_group: string;
  reps?: number | null;
  /** The value this PR beat, from its latest PR event; null for a first PR */
  previous_value?: number | null;
  /** The lift's entry in /api/stats/strength-score; null when it has no standards */
  standards_key?: string | null;
};

type LiftScore = { percentile: number; rank: string };

const TABS = [
  { key: 'max_weight' as const, label: 'Max Weight' },
  { key: 'max_reps'   as const, label: 'Max Reps'   },
  { key: 'cardio'     as const, label: 'Cardio & Holds' },
];

type RepsEntry = { weight: number; reps: number; achieved_at: string };
type RepsSection = {
  title: string;
  equipment?: string | null;
  exercise_template_id: number;
  muscle_group: string;
  data: RepsEntry[];
};

type CardioEntry =
  | { kind: 'time'; label: string; time_min: number; achieved_at: string; weight_context: number | null }
  | { kind: 'distance'; label: string; distance_km: number; achieved_at: string; weight_context: number | null }
  | { kind: 'hold'; label: string; time_min: number; achieved_at: string; weight_context: number | null }
  | { kind: 'longest'; label: string; distance_km: number; achieved_at: string; weight_context: number | null }
  | { kind: 'elevation'; label: string; metres: number; achieved_at: string; weight_context: number | null };
type CardioSection = { title: string; exercise_template_id: number; data: CardioEntry[] };

const CARDIO_KIND_PR_TYPE = {
  time: 'best_time', distance: 'best_distance', hold: 'max_duration',
  longest: 'longest_distance', elevation: 'max_elevation',
} as const;


function RepsAccordion({ expanded, onToggle, header, children, styles, colors }: {
  expanded: boolean;
  onToggle: () => void;
  header: React.ReactNode;
  children: React.ReactNode;
  styles: ReturnType<typeof createStyles>;
  colors: Colors;
}) {
  const progress = useCollapseAnim(expanded);
  return (
    <View style={[styles.accordionCard, { backgroundColor: colors.surface }]}>
      <TouchableOpacity style={styles.accordionHeader} onPress={onToggle} activeOpacity={0.7} accessibilityRole="button" accessibilityState={{ expanded }}>
        {header}
        <Animated.View style={{ transform: [{ rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }}>
          <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
        </Animated.View>
      </TouchableOpacity>
      <Collapsible progress={progress} expanded={expanded}>{children}</Collapsible>
    </View>
  );
}

export default function PersonalRecordsScreen({ navigation }: Props) {
  const { user } = useAuth();
  const { colors, mode } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const unit = user?.weight_unit || 'lbs';

  const [prs, setPrs]             = useState<PR[]>([]);
  const [loading, setLoading]     = useState(true);
  const [activeTab, setActiveTab] = useState<'max_weight' | 'max_reps' | 'cardio'>('max_weight');
  // Max Weight: 'default' = heaviest first; Max Reps: 'default' = A-Z.
  // 'recent' is Max Weight only.
  const [sortBy, setSortBy]       = useState<'default' | 'recent' | 'muscle'>('default');
  const { isPremium } = usePurchase();
  // Strength Score percentile per lift, keyed by standards_key. Premium only,
  // like Strength Score itself; empty when the score can't be computed (no
  // gender or bodyweight on the profile), which just means no pills.
  const [liftScores, setLiftScores] = useState<Record<string, LiftScore>>({});
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery]           = useState('');
  const [distanceUnit, setDistanceUnit] = useState<'km' | 'mi'>('mi');
  const searchRef = useRef<TextInput>(null);

  useEffect(() => {
    if (!user?.id) return;
    AsyncStorage.getItem(`${GPS_DISTANCE_UNIT_KEY}_${user.id}`).then(v => {
      setDistanceUnit(v === 'km' ? 'km' : 'mi');
    });
  }, [user?.id]);

  const toggleSearch = () => {
    if (searchOpen) {
      setQuery('');
      setSearchOpen(false);
    } else {
      setSearchOpen(true);
      setTimeout(() => searchRef.current?.focus(), 50);
    }
  };

  const toggleExpanded = (id: number) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  useFocusEffect(useCallback(() => {
    let alive = true;
    (async () => {
      try {
        const res = await apiFetch('/api/personal-records');
        if (res.ok && alive) setPrs(await res.json());
      } catch {}
      if (alive) setLoading(false);
    })();
    // Fetched for free accounts too: they see which lifts have a rank, locked
    {
      (async () => {
        try {
          const res = await apiFetch('/api/stats/strength-score');
          if (!res.ok || !alive) return;
          const data = await res.json();
          const map: Record<string, LiftScore> = {};
          for (const lift of [...(data.big6 ?? []), ...(data.supplemental ?? [])]) {
            if (lift.percentile != null && lift.rank?.label) {
              map[lift.exercise] = { percentile: lift.percentile, rank: lift.rank.label };
            }
          }
          if (alive) setLiftScores(map);
        } catch {}
      })();
    }
    return () => { alive = false; };
  }, [isPremium]));

  // ── Max Weight ─────────────────────────────────────────────────────────────
  const weightRows = useMemo(() =>
    prs.filter(p => p.pr_type === 'max_weight').sort((a, b) => b.value - a.value),
    [prs],
  );

  const weightByMuscle = useMemo(() => {
    const map = new Map<string, PR[]>();
    weightRows.forEach(pr => {
      const m = pr.muscle_group || 'Other';
      if (!map.has(m)) map.set(m, []);
      map.get(m)!.push(pr);
    });
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([title, data]) => ({ title, data }));
  }, [weightRows]);

  const est1rmMap = useMemo(() => {
    const m: Record<number, number> = {};
    prs.filter(p => p.pr_type === 'estimated_1rm').forEach(p => { m[p.exercise_template_id] = p.value; });
    return m;
  }, [prs]);

  // ── Max Reps ───────────────────────────────────────────────────────────────
  const repsSections: RepsSection[] = useMemo(() => {
    const map = new Map<number, RepsSection>();
    prs
      .filter(p => p.pr_type === 'max_reps' && p.weight_context != null)
      .forEach(p => {
        if (!map.has(p.exercise_template_id)) {
          map.set(p.exercise_template_id, {
            title: p.exercise_name,
            equipment: p.equipment,
            exercise_template_id: p.exercise_template_id,
            muscle_group: p.muscle_group || 'Other',
            data: [],
          });
        }
        map.get(p.exercise_template_id)!.data.push({
          weight: p.weight_context!,
          reps:   p.value,
          achieved_at: p.achieved_at,
        });
      });
    return [...map.values()]
      .sort((a, b) => a.title.localeCompare(b.title))
      .map(s => ({ ...s, data: s.data.sort((a, b) => b.weight - a.weight) }));
  }, [prs]);

  const repsByMuscle = useMemo(() => {
    const map = new Map<string, RepsSection[]>();
    repsSections.forEach(s => {
      const m = s.muscle_group || 'Other';
      if (!map.has(m)) map.set(m, []);
      map.get(m)!.push(s);
    });
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([muscle, sections]) => ({ muscle, sections }));
  }, [repsSections]);

  // ── Cardio ─────────────────────────────────────────────────────────────────
  const cardioSections: CardioSection[] = useMemo(() => {
    const map = new Map<number, CardioSection>();
    prs
      .filter(p => p.pr_type === 'best_time' || p.pr_type === 'best_distance' || p.pr_type === 'max_duration'
        || p.pr_type === 'longest_distance' || p.pr_type === 'max_elevation')
      .forEach(p => {
        const key = p.exercise_template_id;
        if (!map.has(key)) map.set(key, { title: p.exercise_name, exercise_template_id: key, data: [] });
        if (p.pr_type === 'best_time') {
          map.get(key)!.data.push({ kind: 'time', label: p.pr_label.replace(' Best Time', ''), time_min: p.value, achieved_at: p.achieved_at, weight_context: p.weight_context });
        } else if (p.pr_type === 'best_distance') {
          map.get(key)!.data.push({ kind: 'distance', label: p.pr_label.replace(' Best Distance', ''), distance_km: p.value, achieved_at: p.achieved_at, weight_context: p.weight_context });
        } else if (p.pr_type === 'longest_distance') {
          map.get(key)!.data.push({ kind: 'longest', label: 'Longest Ride', distance_km: p.value, achieved_at: p.achieved_at, weight_context: p.weight_context });
        } else if (p.pr_type === 'max_elevation') {
          map.get(key)!.data.push({ kind: 'elevation', label: 'Most Elevation', metres: p.value, achieved_at: p.achieved_at, weight_context: p.weight_context });
        } else {
          map.get(key)!.data.push({ kind: 'hold', label: 'Longest Hold', time_min: p.value, achieved_at: p.achieved_at, weight_context: p.weight_context });
        }
      });
    // A ride's whole-ride records lead its section, ahead of the milestones
    const kindOrder = { longest: 0, elevation: 1, time: 2, distance: 3, hold: 4 } as const;
    return [...map.values()]
      .sort((a, b) => a.title.localeCompare(b.title))
      .map(sec => ({
        ...sec,
        data: [...sec.data].sort((a, b) =>
          kindOrder[a.kind] - kindOrder[b.kind] || (a.weight_context ?? 0) - (b.weight_context ?? 0)),
      }));
  }, [prs]);

  const filteredWeightRows = useMemo(() => {
    const rows = sortBy === 'recent'
      ? [...weightRows].sort((a, b) => b.achieved_at.localeCompare(a.achieved_at))
      : weightRows;
    if (!query) return rows;
    const q = query.toLowerCase();
    return rows.filter(p => p.exercise_name.toLowerCase().includes(q));
  }, [weightRows, query, sortBy]);

  const filteredWeightByMuscle = useMemo(() => {
    if (!query) return weightByMuscle;
    const q = query.toLowerCase();
    return weightByMuscle
      .map(s => ({ ...s, data: s.data.filter(p => p.exercise_name.toLowerCase().includes(q)) }))
      .filter(s => s.data.length > 0);
  }, [weightByMuscle, query]);

  const filteredRepsSections = useMemo(() => {
    if (!query) return repsSections;
    const q = query.toLowerCase();
    return repsSections.filter(s => s.title.toLowerCase().includes(q));
  }, [repsSections, query]);

  const filteredRepsByMuscle = useMemo(() => {
    if (!query) return repsByMuscle;
    const q = query.toLowerCase();
    return repsByMuscle
      .map(m => ({ ...m, sections: m.sections.filter(s => s.title.toLowerCase().includes(q)) }))
      .filter(m => m.sections.length > 0);
  }, [repsByMuscle, query]);

  const filteredCardioSections = useMemo(() => {
    if (!query) return cardioSections;
    const q = query.toLowerCase();
    return cardioSections.filter(s => s.title.toLowerCase().includes(q));
  }, [cardioSections, query]);

  // distance_km is always true km — convert to the user's preferred unit for display.
  const fmtDistance = (km: number) => {
    const val = toDisplayDistance(km, distanceUnit);
    return `${val.toFixed(2)} ${distanceUnit}`;
  };

  const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

  const openProgression = (
    exerciseTemplateId: number,
    exerciseName: string,
    prType?: PR['pr_type'],
    weightContext?: number | null,
  ) => navigation.navigate('PRProgression', { exerciseTemplateId, exerciseName, prType, weightContext });

  const renderAccordionExercise = (section: RepsSection) => {
    // The heaviest weight with a rep record, not a judgment of which set is
    // best: this tab is a plain record of max reps at each weight
    const heaviest = section.data[0];
    return (
      <RepsAccordion
        key={section.exercise_template_id}
        expanded={expandedIds.has(section.exercise_template_id)}
        onToggle={() => toggleExpanded(section.exercise_template_id)}
        styles={styles}
        colors={colors}
        header={
          <View style={styles.rowInfo}>
            <Text style={[styles.rowName, { color: colors.textPrimary }]}>
              {section.title}
              {section.equipment && section.equipment !== 'Bodyweight' && (
                <Text style={styles.rowEquipment}> · {section.equipment}</Text>
              )}
            </Text>
            <Text style={styles.rowDate}>
              Heaviest: {heaviest.weight === 0 ? `${heaviest.reps} reps at bodyweight` : `${heaviest.reps} × ${heaviest.weight} ${unit}`}
            </Text>
          </View>
        }
      >
        {section.data.map((item, index) => {
          const isTop = index === 0;
          return (
            <TouchableOpacity
              key={`${item.weight}-${index}`}
              style={[styles.repsRow, { borderTopColor: colors.border }]}
              onPress={() => openProgression(section.exercise_template_id, section.title, 'max_reps', item.weight)}
              activeOpacity={0.7}
            >
              <View style={styles.rowInfo}>
                <Text style={[styles.repsWeight, { color: colors.textSecondary }]}>
                  {item.weight === 0 ? 'Bodyweight' : `${item.weight} ${unit}`}
                </Text>
                <Text style={styles.rowDate}>{fmtDate(item.achieved_at)}</Text>
              </View>
              <View style={styles.rowRight}>
                {isTop ? (
                  <View style={styles.topValueRow}>
                    <LaurelBranch height={18} color={colors.prGoldBorder} />
                    <Text style={[styles.rowValue, { color: colors.prGold }]}>{item.reps} reps</Text>
                    <LaurelBranch side="right" height={18} color={colors.prGoldBorder} />
                  </View>
                ) : (
                  <Text style={styles.rowValue}>{item.reps} reps</Text>
                )}
              </View>
            </TouchableOpacity>
          );
        })}
      </RepsAccordion>
    );
  };

  // "72nd · Advanced" in the rank's color; opens Strength Score
  const renderStrengthPill = (item: PR) => {
    const score = item.standards_key ? liftScores[item.standards_key] : undefined;
    if (!score) return null;
    if (!isPremium) {
      return (
        <TouchableOpacity
          style={[styles.strengthPill, styles.strengthPillLocked, { borderColor: colors.border }]}
          onPress={() => (navigation as any).navigate('ProgressTab', { screen: 'StrengthScore', initial: false })}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Strength rank, premium"
        >
          <Ionicons name="lock-closed" size={10} color={colors.textSecondary} />
          <Text style={[styles.strengthPillText, { color: colors.textSecondary }]}>Rank</Text>
        </TouchableOpacity>
      );
    }
    const color = SCORE_RANK_COLORS[score.rank] ?? colors.accent;
    // The bright tier colors are 1.3-2.6:1 as text on their own tint in light mode
    const text = scoreRankTextColor(score.rank, mode, colors.accent);
    return (
      <TouchableOpacity
        style={[styles.strengthPill, { borderColor: color, backgroundColor: color + '1F' }]}
        onPress={() => (navigation as any).navigate('ProgressTab', { screen: 'StrengthScore', initial: false })}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`Strength Score ${fmtOrdinal(score.percentile)} percentile, ${score.rank}`}
      >
        <Text style={[styles.strengthPillText, { color: text }]}>{fmtOrdinal(score.percentile)} · {score.rank}</Text>
      </TouchableOpacity>
    );
  };

  const noMatches = query ? <Text style={styles.empty}>No PRs match "{query}"</Text> : null;

  const showSortToggle = activeTab !== 'cardio';

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} hitSlop={8} accessibilityRole="button" accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Personal Records</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Tab bar */}
      <View style={[styles.tabBar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        {TABS.map(tab => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tab, active && { borderBottomColor: colors.accent, borderBottomWidth: 2 }]}
              onPress={() => {
                setActiveTab(tab.key);
                if (tab.key !== 'max_weight') setSortBy(prev => (prev === 'recent' ? 'default' : prev));
              }}
            >
              <Text style={[styles.tabText, { color: active ? colors.accent : colors.textSecondary }]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Sort + Search bar */}
      <View style={[styles.sortBar, { borderBottomColor: colors.border }]}>
        {showSortToggle && (
          <SegmentedControl
            options={[
              { key: 'default', label: activeTab === 'max_weight' ? 'Heaviest' : 'A–Z' },
              ...(activeTab === 'max_weight' ? [{ key: 'recent' as const, label: 'Recent' }] : []),
              { key: 'muscle', label: 'By Muscle', icon: 'body-outline' },
            ]}
            value={sortBy}
            onChange={setSortBy}
            style={styles.sortControl}
          />
        )}
        <TouchableOpacity
          style={[styles.searchIconBtn, searchOpen && { backgroundColor: colors.accent + '20' }]}
          onPress={toggleSearch}
          accessibilityRole="button"
          accessibilityLabel={searchOpen ? 'Close search' : 'Search PRs'}
        >
          <Ionicons
            name={searchOpen ? 'close' : 'search'}
            size={18}
            color={searchOpen ? colors.accent : colors.textSecondary}
          />
        </TouchableOpacity>
      </View>

      {/* Search input */}
      {searchOpen && (
        <View style={[styles.searchRow, { borderBottomColor: colors.border, backgroundColor: colors.surface }]}>
          <Ionicons name="search" size={16} color={colors.textSecondary} />
          <TextInput
            ref={searchRef}
            style={[styles.searchInput, { color: colors.textPrimary }]}
            placeholder="Search exercises…"
            placeholderTextColor={colors.textSecondary}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            returnKeyType="search"
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={16} color={colors.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
      )}

      {loading ? (
        <ActivityIndicator size="large" color={colors.accent} style={{ marginTop: spacing.xl }} />
      ) : activeTab === 'max_weight' ? (
        sortBy === 'muscle' ? (
          /* Max Weight — grouped by muscle */
          <SectionList
            sections={filteredWeightByMuscle}
            keyExtractor={item => item.id.toString()}
            contentContainerStyle={styles.list}
            ListEmptyComponent={noMatches ?? <Text style={styles.empty}>No max weight PRs yet. Log a strength workout to set your first.</Text>}
            renderSectionHeader={({ section }) => (
              <GoldSectionRule icon="body-outline" label={section.title} style={[styles.sectionHeaderRow, { backgroundColor: colors.background }]} />
            )}
            renderItem={({ item, index }) => (
              <TouchableOpacity
                style={[styles.row, { backgroundColor: colors.surface }]}
                onPress={() => openProgression(item.exercise_template_id, item.exercise_name, item.pr_type, item.weight_context)}
                activeOpacity={0.7}
              >
                <View style={styles.rowInfo}>
                  <Text style={[styles.rowName, { color: colors.textPrimary }]}>
                    {item.exercise_name}
                    {item.equipment && item.equipment !== 'Bodyweight' && (
                      <Text style={styles.rowEquipment}> · {item.equipment}</Text>
                    )}
                  </Text>
                  <Text style={styles.rowDate}>
                    {item.reps ? `For ${item.reps} ${item.reps === 1 ? 'rep' : 'reps'} · ${fmtDate(item.achieved_at)}` : fmtDate(item.achieved_at)}
                  </Text>
                  {est1rmMap[item.exercise_template_id] != null && (
                    <Text style={styles.est1rm}>Est. 1RM · {est1rmMap[item.exercise_template_id].toFixed(1)} {unit}</Text>
                  )}
                  {renderStrengthPill(item)}
                </View>
                <View style={styles.rowRight}>
                  {index === 0 ? (
                    <View style={styles.topValueRow}>
                      <LaurelBranch height={18} color={colors.prGoldBorder} />
                      <Text style={[styles.rowValue, { color: colors.prGold }]}>{item.value} {unit}</Text>
                      <LaurelBranch side="right" height={18} color={colors.prGoldBorder} />
                    </View>
                  ) : (
                    <Text style={styles.rowValue}>{item.value} {unit}</Text>
                  )}
                </View>
              </TouchableOpacity>
            )}
          />
        ) : (
          /* Max Weight — by value with rank */
          <FlatList
            data={filteredWeightRows}
            keyExtractor={item => item.id.toString()}
            contentContainerStyle={styles.list}
            ListEmptyComponent={noMatches ?? <Text style={styles.empty}>No max weight PRs yet. Log a strength workout to set your first.</Text>}
            renderItem={({ item, index }) => (
              <TouchableOpacity
                style={[styles.row, { backgroundColor: colors.surface }]}
                onPress={() => openProgression(item.exercise_template_id, item.exercise_name, item.pr_type, item.weight_context)}
                activeOpacity={0.7}
              >
                {sortBy !== 'recent' && (
                  <Text style={[styles.rank, index < 3 && { color: colors.accent }]}>#{index + 1}</Text>
                )}
                <View style={styles.rowInfo}>
                  <Text style={[styles.rowName, { color: colors.textPrimary }]}>
                    {item.exercise_name}
                    {item.equipment && item.equipment !== 'Bodyweight' && (
                      <Text style={styles.rowEquipment}> · {item.equipment}</Text>
                    )}
                  </Text>
                  <Text style={styles.rowDate}>
                    {item.reps ? `For ${item.reps} ${item.reps === 1 ? 'rep' : 'reps'} · ${fmtDate(item.achieved_at)}` : fmtDate(item.achieved_at)}
                  </Text>
                  {est1rmMap[item.exercise_template_id] != null && (
                    <Text style={styles.est1rm}>Est. 1RM · {est1rmMap[item.exercise_template_id].toFixed(1)} {unit}</Text>
                  )}
                  {renderStrengthPill(item)}
                </View>
                <View style={styles.rowRight}>
                  {index === 0 && sortBy !== 'recent' ? (
                    <View style={styles.topValueRow}>
                      <LaurelBranch height={18} color={colors.prGoldBorder} />
                      <Text style={[styles.rowValue, { color: colors.prGold }]}>{item.value} {unit}</Text>
                      <LaurelBranch side="right" height={18} color={colors.prGoldBorder} />
                    </View>
                  ) : (
                    <Text style={styles.rowValue}>{item.value} {unit}</Text>
                  )}
                </View>
              </TouchableOpacity>
            )}
          />
        )
      ) : activeTab === 'max_reps' ? (
        /* Max Reps — accordion per exercise, optional muscle grouping */
        <ScrollView contentContainerStyle={styles.list}>
          {repsSections.length === 0 ? (
            <Text style={styles.empty}>No per-weight rep records yet.{'\n'}Log some workouts to build your records.</Text>
          ) : filteredRepsSections.length === 0 && noMatches}
          {sortBy === 'muscle'
            ? filteredRepsByMuscle.map(({ muscle, sections }) => (
                <View key={muscle}>
                  <GoldSectionRule icon="body-outline" label={muscle} style={[styles.sectionHeaderRow, { backgroundColor: colors.background }]} />
                  {sections.map(renderAccordionExercise)}
                </View>
              ))
            : filteredRepsSections.map(renderAccordionExercise)
          }
        </ScrollView>
      ) : (
        /* Cardio */
        <SectionList
          sections={filteredCardioSections}
          keyExtractor={(item, i) => `cardio-${i}`}
          contentContainerStyle={styles.list}
          ListEmptyComponent={noMatches ?? (
            <Text style={styles.empty}>No cardio or hold records yet.{'\n'}Log a run, ride, or timed hold to see your bests.</Text>
          )}
          renderSectionHeader={({ section }) => (
            <GoldSectionRule icon="stopwatch-outline" label={section.title} style={[styles.sectionHeaderRow, { backgroundColor: colors.background }]} />
          )}
          renderItem={({ item, index, section }) => {
            const isLast = index === section.data.length - 1;
            return (
              <TouchableOpacity
                style={[
                  styles.repsRow,
                  { backgroundColor: colors.surface, borderTopColor: colors.border },
                  isLast && styles.repsRowLast,
                ]}
                onPress={() => openProgression(
                  section.exercise_template_id,
                  section.title,
                  CARDIO_KIND_PR_TYPE[item.kind],
                  item.weight_context,
                )}
                activeOpacity={0.7}
              >
                <View style={styles.rowInfo}>
                  <Text style={[styles.repsWeight, { color: colors.textSecondary }]}>{item.label}</Text>
                  <Text style={styles.rowDate}>{fmtDate(item.achieved_at)}</Text>
                </View>
                <View style={styles.rowRight}>
                  <Text style={[styles.rowValue, { color: colors.prGold }]}>
                    {item.kind === 'time' ? fmtMinSec(item.time_min)
                      : item.kind === 'hold' ? fmtHold(item.time_min)
                        : item.kind === 'elevation' ? `${Math.round(toDisplayElevation(item.metres, distanceUnit))} ${elevationLabel(distanceUnit)}`
                          : fmtDistance(item.distance_km)}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  strengthPill: {
    alignSelf: 'flex-start',
    marginTop: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  strengthPillLocked: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  strengthPillText: { fontSize: typography.fontSize.xs, fontWeight: '700' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backBtn: { width: 40, alignItems: 'flex-start' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabText: { fontSize: 15, fontWeight: '600' },
  sortBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sortControl: { flex: 1 },
  searchIconBtn: {
    marginLeft: 'auto',
    padding: spacing.xs + 2,
    borderRadius: 20,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    gap: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: spacing.xs,
  },
  list: { padding: spacing.md, gap: spacing.sm },
  empty: {
    textAlign: 'center',
    color: colors.textSecondary,
    marginTop: spacing.xl,
    lineHeight: 22,
    paddingHorizontal: spacing.lg,
  },

  // Max weight flat row
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    padding: spacing.md,
    gap: spacing.sm,
  },
  rank: { width: 30, fontSize: 13, fontWeight: '700', color: colors.textSecondary },
  rowInfo: { flex: 1 },
  rowName: { fontSize: 15, fontWeight: '600', marginBottom: 2 },
  rowEquipment: { fontSize: 12, fontWeight: '400', color: colors.textSecondary },
  rowDate: { fontSize: 12, color: colors.textSecondary },
  est1rm: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  rowRight: { alignItems: 'flex-end' },
  rowValue: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  topValueRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },

  // Accordion (max reps)
  accordionCard: {
    borderRadius: 10,
    overflow: 'hidden',
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    gap: spacing.sm,
  },

  // Reps rows inside accordion + cardio section rows
  repsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  repsRowLast: {
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
  },
  repsWeight: { fontSize: typography.fontSize.sm, fontWeight: '600', marginBottom: 2 },

  // Section headers (muscle groups + cardio exercises) — icon/label styling
  // lives in the shared GoldSectionRule component now.
  sectionHeaderRow: {
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
  },
});
