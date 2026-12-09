import React, { useEffect, useMemo, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, type Colors } from '../../context/ThemeContext';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { type WorkoutSet, type PreviousSet, colStyles, fmtHold } from './types';
import { motionTiming } from '../../utils/motion';
import SwipeToDelete from './SwipeToDelete';

// Timed-hold sets (planks, wall sits): SET | PREVIOUS | SECONDS | ✓, drawn like
// SetRow so a hold sits in a workout like any other lift.
// The UI works in seconds; WorkoutLog converts to minutes for the payload.
type Props = {
  set: WorkoutSet;
  setIndex: number;
  prevSet?: PreviousSet;
  onChangeSeconds: (value: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  onToggleDone: () => void;
  onDelete: () => void;
  /** Copies the Prev column into this set; absent when there's nothing to copy */
  onCopyPrevious?: () => void;
  /** Lets a superset partner's check-off scroll this set into view */
  registerInputRef?: (ref: TextInput | null) => void;
};

function DurationSetRow({
  set, setIndex, prevSet, onChangeSeconds, onFocus, onBlur, onToggleDone, onDelete, onCopyPrevious, registerInputRef,
}: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const isDone = set.done ?? false;

  const prevMinutes = prevSet?.cardio_duration ? parseFloat(prevSet.cardio_duration) : NaN;
  const hasPrev = !isNaN(prevMinutes) && prevMinutes > 0;
  const prevText = hasPrev ? fmtHold(prevMinutes) : '—';
  const canCopyPrevious = hasPrev && !isDone && !!onCopyPrevious;

  // Same check-off settle as SetRow
  const checkScale = useRef(new Animated.Value(1)).current;
  const wasDone = useRef(isDone);
  useEffect(() => {
    if (isDone && !wasDone.current) {
      checkScale.setValue(0.85);
      motionTiming(checkScale, { toValue: 1, duration: 150, useNativeDriver: true }).start();
    }
    wasDone.current = isDone;
  }, [isDone, checkScale]);

  return (
    <SwipeToDelete onDelete={onDelete} deleteLabel={`Delete set ${setIndex + 1}`}>
      <View style={[styles.setRow, isDone && styles.setRowDone]}>
        <View style={[styles.setBadge, colStyles.setType]}>
          <Text style={styles.setBadgeNum}>{setIndex + 1}</Text>
        </View>

        <TouchableOpacity
          style={colStyles.prev}
          onPress={onCopyPrevious}
          disabled={!canCopyPrevious}
          accessibilityRole={canCopyPrevious ? 'button' : undefined}
          accessibilityLabel={canCopyPrevious ? `Use previous: ${prevText}` : undefined}
          hitSlop={4}
        >
          <Text style={[styles.prevCellText, canCopyPrevious && styles.prevCellTappable]}>{prevText}</Text>
        </TouchableOpacity>

        <TextInput
          ref={registerInputRef}
          style={[styles.setInput, colStyles.input, isDone && styles.setInputDone]}
          placeholder="—"
          placeholderTextColor={colors.placeholder}
          keyboardType="numeric"
          accessibilityLabel={`Set ${setIndex + 1} hold, seconds`}
          editable={!isDone}
          value={set.cardio_duration ?? ''}
          onChangeText={onChangeSeconds}
          onFocus={onFocus}
          onBlur={onBlur}
        />

        <TouchableOpacity
          style={[styles.checkBtn, colStyles.check]}
          onPress={onToggleDone}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: isDone }}
          accessibilityLabel={`Set ${setIndex + 1} done`}
        >
          <Animated.View style={{ transform: [{ scale: checkScale }] }}>
            <Ionicons
              name={isDone ? 'checkmark-circle' : 'ellipse-outline'}
              size={30}
              color={isDone ? colors.save : colors.textSecondary}
            />
          </Animated.View>
        </TouchableOpacity>
      </View>
    </SwipeToDelete>
  );
}

export default React.memo(DurationSetRow);

const createStyles = (colors: Colors) => StyleSheet.create({
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
    paddingHorizontal: 2,
    borderRadius: spacing.xs,
  },
  setRowDone: { backgroundColor: colors.save + '14' },
  // SetRow's bordered number, minus the set-type colour: holds have no set types
  setBadge: {
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: 4,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  setBadgeNum: { fontSize: 12, fontWeight: '700', lineHeight: 14, color: colors.textSecondary },
  prevCellText: {
    fontSize: typography.fontSize.xs,
    color: colors.textSecondary,
    textAlign: 'center',
    marginHorizontal: spacing.xs,
  },
  prevCellTappable: {
    color: colors.textPrimary,
  },
  setInput: {
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: spacing.xs,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    textAlign: 'center',
    fontSize: typography.fontSize.md,
    fontWeight: '600',
    color: colors.textPrimary,
    backgroundColor: colors.background,
    height: 44,
  },
  setInputDone: { opacity: 0.5 },
  checkBtn: { alignItems: 'center', justifyContent: 'center' },
});
