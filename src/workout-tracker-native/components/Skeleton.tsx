import React, { useEffect, useRef } from 'react';
import { Animated, View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { reduceMotion } from '../utils/motion';

// Lower and the blocks fade into the page at the bottom of each pulse
const PULSE_LOW = 0.7;

/**
 * A loading stand-in shaped like the screen it replaces, so the layout doesn't jump from a
 * lone spinner to a full page. The pulse is opacity only and doesn't start with Reduce Motion on.
 */
export function SkeletonPulse({ label, style, children }: { label: string; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const pulse = useRef(new Animated.Value(reduceMotion() ? 1 : PULSE_LOW)).current;
  useEffect(() => {
    if (reduceMotion()) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: PULSE_LOW, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <Animated.View style={[style, { opacity: pulse }]} accessible accessibilityLabel={label} testID="skeleton">
      {children}
    </Animated.View>
  );
}

type BoneProps = {
  width?: ViewStyle['width'];
  height: number;
  /** Corner radius; a circle when it's half the size */
  radius?: number;
  style?: StyleProp<ViewStyle>;
};

/** One grey block of a skeleton. */
export function Bone({ width = '100%', height, radius = 6, style }: BoneProps) {
  const { colors } = useTheme();
  return <View style={[styles.bone, { backgroundColor: colors.skeleton, width, height, borderRadius: radius }, style]} />;
}

const styles = StyleSheet.create({
  bone: { overflow: 'hidden' },
});
