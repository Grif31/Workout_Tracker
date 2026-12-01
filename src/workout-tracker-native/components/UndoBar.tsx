import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { useTheme, type Colors } from '../context/ThemeContext';
import { spacing, radius } from '../theme/spacing';
import { typography } from '../theme/typography';
import { motionTiming } from '../utils/motion';

type Props = {
  visible: boolean;
  /** Identifies what is being undone: two removals can share a message, and the second needs its own full window. */
  undoKey?: unknown;
  message: string;
  onUndo: () => void;
  onDismiss: () => void;
  /** Text of the action button; defaults to "Undo". */
  actionLabel?: string;
  /** Larger text and padding, for a bar asking a question rather than offering an undo. */
  prominent?: boolean;
  /** Height of any bar the UndoBar must float above (e.g. a bottom action bar). */
  bottomOffset?: number;
};

const AUTO_DISMISS_MS = 4000;

export default function UndoBar({ visible, undoKey, message, onUndo, onDismiss, actionLabel = 'Undo', prominent = false, bottomOffset = 0 }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const anim = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (visible) {
      anim.setValue(0);
      motionTiming(anim, { toValue: 1, duration: 180, useNativeDriver: true }).start();
      timer.current = setTimeout(() => onDismissRef.current(), AUTO_DISMISS_MS);
    }
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [visible, message, undoKey]);

  if (!visible) return null;

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        {
          bottom: bottomOffset + spacing.md,
          opacity: anim,
          transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
        },
      ]}
    >
      <View style={[styles.pill, prominent && styles.pillProminent]} accessibilityLiveRegion="polite">
        <Text style={[styles.message, prominent && styles.messageProminent]} numberOfLines={1}>{message}</Text>
        <View style={styles.divider} />
        <TouchableOpacity onPress={onUndo} hitSlop={12} accessibilityRole="button">
          <Text style={[styles.action, prominent && styles.actionProminent]}>{actionLabel}</Text>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
}

// Inverted (dark pill in light mode, light pill in dark) so it reads as floating above
// the cards without a border. The action stays in the pill's own text color: the accent
// on the inverted fill drops to ~3.6:1 for some presets in dark mode.
const createStyles = (colors: Colors) => StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    alignItems: 'center',
  },
  pill: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.textPrimary,
    borderRadius: radius.full,
    paddingLeft: spacing.md + 2,
    paddingRight: spacing.md + 2,
    paddingVertical: spacing.sm + 4,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
  },
  pillProminent: {
    paddingLeft: spacing.lg,
    paddingRight: spacing.lg,
    paddingVertical: spacing.md,
  },
  message: {
    flexShrink: 1,
    fontSize: typography.fontSize.sm,
    fontWeight: '500',
    color: colors.surface,
  },
  messageProminent: {
    fontSize: typography.fontSize.md,
    fontWeight: '600',
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    marginHorizontal: spacing.md,
    backgroundColor: colors.textSecondary,
  },
  action: {
    fontSize: typography.fontSize.sm,
    fontWeight: '700',
    color: colors.surface,
  },
  actionProminent: {
    fontSize: typography.fontSize.md,
  },
});
