import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, type Colors } from '../context/ThemeContext';
import { spacing, radius } from '../theme/spacing';
import { typography } from '../theme/typography';
import { STRENGTH_TIERS, SCORE_RANK_COLORS, SCORE_RANK_ICONS, scoreRankTextColor } from '../constants/strengthRanks';
import SectionRule from './SectionRule';

export type LiftEntry = {
  exercise: string;
  percentile: number | null;
  rank: { label: string; tier: number; display: string } | null;
  /** The best 1RM: a logged single when there is one, else an Epley estimate. */
  estimated_1rm?: number | null;
  /** True when estimated_1rm is a logged single rather than an estimate. */
  is_true_1rm?: boolean;
  thresholds?: { percentile: number; rank: string; weight: number }[];
  has_data: boolean;
};

type Props = {
  visible: boolean;
  onClose: () => void;
  lift: LiftEntry | null;
  weightUnit: string;
};

// Shared between StrengthScoreScreen (tap a lift row) and ExerciseDetailScreen
// (tap the inline Strength Score card) — same percentile/rank breakdown either way.
export default function LiftDetailModal({ visible, onClose, lift, weightUnit }: Props) {
  const { colors, mode } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={onClose}>
        <View style={styles.modalSheet} onStartShouldSetResponder={() => true}>
          {lift?.has_data && (() => {
            const liftColor = lift.rank ? (SCORE_RANK_COLORS[lift.rank.label] ?? colors.accent) : colors.accent;
            // The bright tier colors are 1.4-2.6:1 as text on a light sheet
            const liftText = scoreRankTextColor(lift.rank?.label, mode, colors.accent);
            const pct = lift.percentile ?? 0;
            const TIERS = STRENGTH_TIERS;
            // modalSheet has paddingHorizontal: spacing.lg on each side
            const BAR_W = Dimensions.get('window').width - spacing.lg * 2;

            // Most motivating number in this whole screen: the exact weight
            // away from the next tier, not just "here's the full tier chart,
            // go figure it out yourself." thresholds is sorted by percentile
            // (see _compute_thresholds in strength_score_routes.py).
            const nextThreshold = lift.thresholds?.find(t => t.percentile > pct) ?? null;
            const lbsToNext = nextThreshold && lift.estimated_1rm != null
              ? Math.round((nextThreshold.weight - lift.estimated_1rm) * 10) / 10
              : null;

            return (
              <>
                <View style={styles.modalHandle} />
                <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>{lift.exercise}</Text>

                {/* Hero stat */}
                <View style={styles.liftHero}>
                  <Text style={[styles.liftPercentileText, { color: liftText }]}>
                    {pct < 10 ? '< 10th percentile' : `Stronger than ${Math.round(pct)}%`}
                  </Text>
                  {pct >= 10 && (
                    <Text style={styles.liftPercentileSub}>of all lifters</Text>
                  )}
                  {lift.rank && (
                    <View style={[styles.miniRankBadge, { backgroundColor: liftColor + '22', borderColor: liftColor, alignSelf: 'center', marginTop: spacing.xs }]}>
                      <Ionicons name={SCORE_RANK_ICONS[lift.rank.label] ?? 'ellipse-outline'} size={11} color={liftText} />
                      <Text style={[styles.miniRankText, { color: liftText }]}>{lift.rank.display}</Text>
                    </View>
                  )}
                  {lift.estimated_1rm != null && (
                    <Text style={styles.liftOneRM}>{lift.is_true_1rm ? '1RM' : 'Est. 1RM'}: {lift.estimated_1rm} {weightUnit}</Text>
                  )}
                  {nextThreshold && lbsToNext != null && lbsToNext > 0 && (
                    <Text style={[styles.nextRankText, { color: colors.textPrimary }]}>
                      <Text style={{ fontWeight: '800' }}>{lbsToNext} {weightUnit}</Text> to {nextThreshold.rank}
                    </Text>
                  )}
                </View>

                {/* Rank tier distribution bar */}
                <SectionRule label="Where You Rank" style={{ marginTop: spacing.sm }} />
                <View style={{ marginTop: spacing.xs }}>
                  {/* Marker line */}
                  <View style={{ height: 12, position: 'relative', marginBottom: 2 }}>
                    <View style={[styles.markerTriangle, { left: (pct / 100) * BAR_W - 6 }]} />
                  </View>
                  {/* Segmented bar */}
                  <View style={{ flexDirection: 'row', height: 18, borderRadius: 9, overflow: 'hidden' }}>
                    {TIERS.map(tier => (
                      <View
                        key={tier.label}
                        style={{ flex: tier.high - tier.low, backgroundColor: tier.color, opacity: pct >= tier.low ? 1 : 0.25 }}
                      />
                    ))}
                  </View>
                  {/* Names only: the weights get their own readable list below
                      instead of 7px text under slices as narrow as Legend's 5% */}
                  <View style={{ flexDirection: 'row', marginTop: spacing.xs }}>
                    {TIERS.map(tier => (
                      <View key={tier.label} style={{ flex: tier.high - tier.low, alignItems: 'center' }}>
                        <Text style={[styles.tierBarLabel, { color: pct >= tier.low ? scoreRankTextColor(tier.label, mode, tier.color) : colors.textSecondary }]} numberOfLines={1}>
                          {tier.label}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>

                {/* Every rank and the estimated 1RM it takes */}
                {!!lift.thresholds?.length && (
                  <>
                    <SectionRule label="Weight By Rank" style={{ marginTop: spacing.sm }} />
                    <View>
                      {TIERS.map(tier => {
                        const threshold = lift.thresholds?.find(t => t.rank === tier.label);
                        // Novice has no lower boundary: it's anything below Beginner
                        const beginner = lift.thresholds?.find(t => t.rank === 'Beginner');
                        const reached = pct >= tier.low;
                        const isCurrent = tier.label === lift.rank?.label;
                        return (
                          <View
                            key={tier.label}
                            testID={`lift-tier-${tier.label}${isCurrent ? '-current' : ''}`}
                            style={[styles.tierListRow, isCurrent && { backgroundColor: tier.color + '1F' }]}
                          >
                            <Ionicons
                              name={reached ? (SCORE_RANK_ICONS[tier.label] ?? 'ellipse-outline') : 'lock-closed'}
                              size={14}
                              color={reached ? scoreRankTextColor(tier.label, mode, tier.color) : colors.textSecondary}
                            />
                            <Text style={[styles.tierListName, { color: reached ? scoreRankTextColor(tier.label, mode, tier.color) : colors.textSecondary }, isCurrent && styles.tierListCurrent]}>
                              {tier.label}
                            </Text>
                            {threshold ? (
                              <Text style={[styles.tierListWeight, isCurrent && styles.tierListCurrent]}>
                                {threshold.weight} {weightUnit}
                              </Text>
                            ) : beginner ? (
                              <Text style={styles.tierListNote}>Below {beginner.weight} {weightUnit}</Text>
                            ) : null}
                          </View>
                        );
                      })}
                    </View>
                  </>
                )}

                {/* Tier sub-rank dots */}
                {lift.rank && (
                  <View style={[styles.tierRow, { marginTop: spacing.md }]}>
                    {[1, 2, 3].map(t => (
                      <View key={t} style={[styles.tierDot, { backgroundColor: t <= lift.rank!.tier ? liftText : colors.border }]} />
                    ))}
                    <Text style={[styles.tierLabel, { color: colors.textSecondary }]}>
                      Tier {lift.rank.tier}/3 within {lift.rank.label}
                    </Text>
                  </View>
                )}
              </>
            );
          })()}
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20,
    paddingBottom: spacing.xl * 2, paddingTop: spacing.sm, paddingHorizontal: spacing.lg, gap: spacing.sm,
  },
  modalHandle: {
    width: 40, height: 4, backgroundColor: colors.border,
    borderRadius: 2, alignSelf: 'center', marginBottom: spacing.sm,
  },
  modalTitle: { fontSize: typography.fontSize.lg, fontWeight: '800', textAlign: 'center' },
  tierRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  tierDot: { width: 12, height: 12, borderRadius: 6 },
  tierLabel: { fontSize: typography.fontSize.sm, marginLeft: spacing.xs },
  liftHero: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.sm },
  liftPercentileText: { fontSize: 36, fontWeight: '800' },
  liftPercentileSub: { fontSize: typography.fontSize.sm, color: colors.textSecondary },
  liftOneRM: { fontSize: typography.fontSize.sm, color: colors.textSecondary, marginTop: spacing.xs },
  nextRankText: { fontSize: typography.fontSize.sm, marginTop: 2 },
  markerTriangle: {
    position: 'absolute',
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 10,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: colors.textPrimary,
    top: 2,
  },
  tierBarLabel: { fontSize: 8, fontWeight: '600', textAlign: 'center' },
  tierListRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingVertical: 6, paddingHorizontal: spacing.sm, borderRadius: radius.sm,
  },
  tierListName: { fontSize: typography.fontSize.sm, fontWeight: '600', flex: 1 },
  tierListWeight: { fontSize: typography.fontSize.sm, fontWeight: '600', color: colors.textPrimary },
  tierListNote: { fontSize: typography.fontSize.xs, color: colors.textSecondary },
  tierListCurrent: { fontWeight: '800' },
  miniRankBadge: {
    borderRadius: 6, borderWidth: 1, paddingHorizontal: spacing.sm, paddingVertical: 2,
    flexDirection: 'row', alignItems: 'center', gap: 3,
  },
  miniRankText: { fontSize: typography.fontSize.sm, fontWeight: '700' },
});
