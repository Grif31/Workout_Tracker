import React, { useMemo } from 'react';
import { Text, StyleSheet, type StyleProp, type TextStyle } from 'react-native';
import { useTheme, type Colors } from '../context/ThemeContext';
import { spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

/** A validation message placed directly under the field it's about, instead of an Alert. */
export default function FieldError({ message, style }: { message?: string | null; style?: StyleProp<TextStyle> }) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  if (!message) return null;
  return <Text style={[styles.text, style]} accessibilityLiveRegion="polite">{message}</Text>;
}

const createStyles = (colors: Colors) => StyleSheet.create({
  text: { fontSize: typography.fontSize.sm, color: colors.danger, marginTop: spacing.xs, marginBottom: spacing.xs },
});
