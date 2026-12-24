import React, { useMemo, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import Swipeable from 'react-native-gesture-handler/Swipeable';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, type Colors } from '../context/ThemeContext';
import { spacing, radius } from '../theme/spacing';
import { typography } from '../theme/typography';

export type RowProgramming = { sets?: number | null; reps?: string | null; rpe?: number | null };

// Rows are fixed-height so DraggableList can compute drag slots
export const EXERCISE_ROW_HEIGHT = 56;

type Props = {
  name: string;
  muscleGroup?: string;
  equipment?: string;
  programming?: RowProgramming | null;
  onDelete: () => void;
  onSwitch: () => void;
  onEdit: () => void;
  /** Row background — defaults to surface; pass colors.background when the row sits on a surface card. */
  rowColor?: string;
  /** Disable swipe while a drag is active — the swipe handler otherwise steals the touch natively mid-drag. */
  swipeEnabled?: boolean;
  /** Adds a Superset swipe action */
  onSuperset?: () => void;
  /** "A1" when the exercise is in a superset: shown as a chip with an accent rail */
  supersetLabel?: string | null;
};

const ACTION_WIDTH = 64;

function prescriptionText(programming?: RowProgramming | null) {
  return programming?.sets
    ? `${programming.sets} × ${programming.reps || '?'}${programming.rpe != null ? `  @ RPE ${programming.rpe}` : ''}`
    : null;
}

/** The row's VoiceOver label, for DraggableList's rowAccessibilityLabel */
export function exerciseEditRowLabel(
  { name, programming, supersetLabel }: Pick<Props, 'name' | 'programming' | 'supersetLabel'>,
): string {
  return [supersetLabel && `Superset ${supersetLabel}`, name, prescriptionText(programming)].filter(Boolean).join(', ');
}

export default function ExerciseEditRow({
  name, muscleGroup, equipment, programming, onDelete, onSwitch, onEdit, rowColor, swipeEnabled = true,
  onSuperset, supersetLabel,
}: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const swipeRef = useRef<Swipeable>(null);

  const closeThen = (fn: () => void) => () => {
    swipeRef.current?.close();
    fn();
  };

  const prescription = prescriptionText(programming);

  return (
    <Swipeable
      ref={swipeRef}
      enabled={swipeEnabled}
      renderRightActions={(progress) => {
        const translateX = progress.interpolate({
          inputRange: [0, 1],
          outputRange: [ACTION_WIDTH * (onSuperset ? 4 : 3), 0],
        });
        return (
          <Animated.View style={[styles.actionsRow, { transform: [{ translateX }] }]}>
            {onSuperset && (
              <TouchableOpacity style={[styles.action, { backgroundColor: colors.accent }]} onPress={closeThen(onSuperset)}>
                <Ionicons name="link" size={18} color={colors.accentText} />
                <Text style={[styles.actionText, { color: colors.accentText }]}>Superset</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={[styles.action, { backgroundColor: colors.accent }]} onPress={closeThen(onEdit)}>
              <Ionicons name="create-outline" size={18} color={colors.accentText} />
              <Text style={[styles.actionText, { color: colors.accentText }]}>Edit</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.action, { backgroundColor: colors.save }]} onPress={closeThen(onSwitch)}>
              <Ionicons name="swap-horizontal" size={18} color={colors.accentText} />
              <Text style={[styles.actionText, { color: colors.accentText }]}>Switch</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.action, styles.actionLast, { backgroundColor: colors.danger }]} onPress={closeThen(onDelete)}>
              <Ionicons name="trash-outline" size={18} color={colors.dangerText} />
              <Text style={[styles.actionText, { color: colors.dangerText }]}>Delete</Text>
            </TouchableOpacity>
          </Animated.View>
        );
      }}
    >
      <View style={[styles.row, !!supersetLabel && styles.supersetRow, { backgroundColor: rowColor ?? colors.surface }]}>
        {/* Equipment rides beside the name and the prescription never shrinks: on one
            line with the muscle group, a long muscle list cut off the sets and RPE */}
        <View style={styles.info}>
          <View style={styles.line}>
            {!!supersetLabel && (
              <View style={styles.supersetChip} accessibilityLabel={`Superset ${supersetLabel}`}>
                <Text style={styles.supersetChipText}>{supersetLabel}</Text>
              </View>
            )}
            <Text style={styles.name} numberOfLines={1}>{name}</Text>
            {!!equipment && <Text style={styles.equipment} numberOfLines={1}>{equipment}</Text>}
          </View>
          {(!!muscleGroup || !!prescription) && (
            <View style={[styles.line, styles.subtitleLine]}>
              {!!muscleGroup && <Text style={styles.muscle} numberOfLines={1}>{muscleGroup}</Text>}
              {!!muscleGroup && !!prescription && <Text style={styles.subtitle}>·</Text>}
              {!!prescription && <Text style={styles.prescription} numberOfLines={1}>{prescription}</Text>}
            </View>
          )}
        </View>
        <Ionicons name="reorder-three-outline" size={20} color={colors.textSecondary} />
      </View>
    </Swipeable>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    height: EXERCISE_ROW_HEIGHT,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    gap: spacing.sm,
  },
  info: { flex: 1 },
  supersetRow: { borderLeftWidth: 3, borderLeftColor: colors.accent },
  supersetChip: {
    backgroundColor: colors.accent, borderRadius: radius.sm, paddingHorizontal: 5, alignSelf: 'center',
  },
  supersetChipText: { fontSize: typography.fontSize.xs, fontWeight: '700', color: colors.accentText },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  subtitleLine: { marginTop: 2 },
  name: { fontSize: typography.fontSize.md, fontWeight: '600', color: colors.textPrimary, flexShrink: 1 },
  equipment: { fontSize: typography.fontSize.xs, color: colors.textSecondary, flexShrink: 0, maxWidth: '40%' },
  subtitle: { fontSize: typography.fontSize.sm, color: colors.textSecondary },
  muscle: { fontSize: typography.fontSize.sm, color: colors.textSecondary, flexShrink: 1 },
  prescription: { fontSize: typography.fontSize.sm, color: colors.textPrimary, fontWeight: '600', flexShrink: 0 },

  actionsRow: { flexDirection: 'row', marginLeft: spacing.xs, height: EXERCISE_ROW_HEIGHT },
  action: {
    width: ACTION_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  actionLast: {
    borderTopRightRadius: radius.sm,
    borderBottomRightRadius: radius.sm,
  },
  actionText: { color: '#fff', fontSize: 10, fontWeight: '700' },
});
