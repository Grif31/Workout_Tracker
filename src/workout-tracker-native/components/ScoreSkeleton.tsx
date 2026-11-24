import React, { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import { useTheme, type Colors } from '../context/ThemeContext';
import { spacing } from '../theme/spacing';
import { SkeletonPulse, Bone } from './Skeleton';

const RING = 108; // ScoreRing's default size
const ROWS = 5;

/** The Strength and Endurance score screens' first load: hero card, then a card of ranked rows. */
export default function ScoreSkeleton({ label }: { label: string }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <SkeletonPulse label={label} style={styles.scroll}>
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <Bone on="card" width={RING} height={RING} radius={RING / 2} />
          <View style={styles.heroTextCol}>
            <Bone on="card" width={84} height={22} />
            <Bone on="card" width="90%" height={18} />
            <Bone on="card" width="60%" height={18} />
          </View>
        </View>
        <Bone on="card" width="75%" height={12} />
      </View>

      <Bone width={140} height={14} style={styles.sectionLabel} />
      <View style={styles.card}>
        {Array.from({ length: ROWS }, (_, i) => (
          <View key={i} style={[styles.row, i > 0 && styles.rowDivider]}>
            <View style={styles.rowLeft}>
              <Bone on="card" width="45%" height={14} />
              <Bone on="card" height={4} radius={2} />
            </View>
            <Bone on="card" width={64} height={20} />
          </View>
        ))}
      </View>
    </SkeletonPulse>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  scroll: { padding: spacing.md, gap: spacing.md },
  heroCard: { backgroundColor: colors.surface, borderRadius: 14, padding: spacing.md, gap: spacing.md },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  heroTextCol: { flex: 1, gap: spacing.sm },
  sectionLabel: { alignSelf: 'center', marginTop: spacing.sm },
  card: { backgroundColor: colors.surface, borderRadius: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.md },
  rowDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  rowLeft: { flex: 1, gap: spacing.sm },
});
