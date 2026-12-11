import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, type Colors } from '../../context/ThemeContext';
import { spacing, radius } from '../../theme/spacing';
import { typography } from '../../theme/typography';

// Rows are fixed-height so DraggableList can compute drag slots — same
// contract as components/ExerciseEditRow.tsx, which this mirrors.
export const EXERCISE_REORDER_ROW_HEIGHT = 56;

type Props = {
  name: string;
  muscleGroup?: string;
  setCount: number;
  exerciseType?: 'strength' | 'cardio' | 'duration';
  /** "A1" when in a superset */
  supersetLabel?: string;
  /** The exercise reorder mode was opened from */
  highlighted?: boolean;
};

export function exerciseReorderRowLabel({ name, setCount, exerciseType, supersetLabel }: Props): string {
  return [supersetLabel && `Superset ${supersetLabel}`, name, setsLabel(setCount, exerciseType)].filter(Boolean).join(', ');
}

function setsLabel(setCount: number, exerciseType: Props['exerciseType']) {
  const setNoun = exerciseType === 'cardio' ? 'bout' : exerciseType === 'duration' ? 'hold' : 'set';
  return `${setCount} ${setNoun}${setCount === 1 ? '' : 's'}`;
}

export default function ExerciseReorderRow({ name, muscleGroup, setCount, exerciseType, supersetLabel, highlighted }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const subtitle = [muscleGroup, setsLabel(setCount, exerciseType)].filter(Boolean).join('  ·  ');

  return (
    <View style={[styles.row, highlighted && styles.highlightedRow, !!supersetLabel && styles.supersetRow]}>
      <View style={styles.info}>
        <View style={styles.nameLine}>
          {!!supersetLabel && (
            <View style={styles.supersetChip}>
              <Text style={styles.supersetChipText}>{supersetLabel}</Text>
            </View>
          )}
          <Text style={styles.name} numberOfLines={1}>{name}</Text>
        </View>
        <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text>
      </View>
      <Ionicons name="reorder-three-outline" size={20} color={colors.textSecondary} />
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    height: EXERCISE_REORDER_ROW_HEIGHT,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  highlightedRow: { borderWidth: 2, borderColor: colors.accent },
  // Same rail and chip as ExerciseEditRow and the log's ExerciseBlock
  supersetRow: { borderLeftWidth: 3, borderLeftColor: colors.accent },
  supersetChip: { backgroundColor: colors.accent, borderRadius: radius.sm, paddingHorizontal: 5 },
  supersetChipText: { fontSize: typography.fontSize.xs, fontWeight: '700', color: colors.accentText },
  info: { flex: 1 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  name: { fontSize: typography.fontSize.md, fontWeight: '600', color: colors.textPrimary, flexShrink: 1 },
  subtitle: { fontSize: typography.fontSize.sm, color: colors.textSecondary, marginTop: 2 },
});
