import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, StyleSheet, Animated } from 'react-native';
import Reanimated, {
  Easing, useAnimatedProps, withDelay, withTiming, type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { typography } from '../theme/typography';
import { reduceMotion } from '../utils/motion';

const AnimatedCircle = Reanimated.createAnimatedComponent(Circle);
// A Text can't take new content from the UI thread; a read-only TextInput can
const AnimatedNumber = Reanimated.createAnimatedComponent(TextInput);

const RING_SIZE = 108;
/** How long sweepRing takes to reach its target. */
export const SWEEP_DURATION_MS = 1000;

/**
 * Sweeps a ring to `target` (0..1) on the UI thread, so a screen mounting a heavy
 * breakdown on the JS thread meanwhile doesn't freeze it. Jumps there under Reduce Motion.
 */
export function sweepRing(progress: SharedValue<number>, target: number, { delay = 0, duration = SWEEP_DURATION_MS } = {}) {
  if (reduceMotion()) {
    progress.set(target);
    return;
  }
  progress.set(withDelay(delay, withTiming(target, { duration, easing: Easing.bezier(0.23, 1, 0.32, 1) })));
}

/**
 * A count-up numeral driven by an RN Animated.Value, inline inside a Text. Runs on
 * the JS thread, so its own leaf component keeps the per-frame re-render from
 * cascading into the screen that owns the animation.
 */
export function AnimatedPercentText({ anim, style }: { anim: Animated.Value; style: any }) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    const id = anim.addListener(({ value }) => setDisplay(Math.round(value * 100)));
    return () => anim.removeListener(id);
  }, [anim]);
  return <Text style={style}>{display}</Text>;
}

type Props = {
  /** Drives both the arc sweep and the numeral, over 0..1. Animate it with sweepRing. */
  progress: SharedValue<number>;
  /** Rank color for the arc, and the numeral unless textColor is given. */
  color: string;
  /** The numeral's color, where the arc's color is too faint as text (light mode). */
  textColor?: string;
  /** Unfilled track behind the arc. */
  trackColor: string;
  /** Diameter; the score screens use the default, the Progress overview a smaller ring. */
  size?: number;
};

/** Hero percentile ring shared by the Strength and Endurance score screens,
 *  which are meant to read as the same screen for two different metrics. */
export default function ScoreRing({ progress, color, textColor, trackColor, size = RING_SIZE }: Props) {
  const stroke = Math.round(size * 10 / RING_SIZE);
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const small = size < RING_SIZE;
  const arcProps = useAnimatedProps(() => ({ strokeDashoffset: circumference * (1 - progress.get()) }));
  const numberProps = useAnimatedProps(() => ({ text: String(Math.round(progress.get() * 100)) }) as any);
  return (
    <View style={[styles.ringWrap, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle
          cx={size / 2} cy={size / 2} r={r}
          stroke={trackColor} strokeWidth={stroke} fill="none"
        />
        <AnimatedCircle
          cx={size / 2} cy={size / 2} r={r}
          stroke={color} strokeWidth={stroke} fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          animatedProps={arcProps}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {/* Fixed width, centred: a value set from the UI thread doesn't re-measure the
          input, so it is sized for "100" up front. pointerEvents none so a tap
          still reaches whatever card the ring sits in */}
      <View style={styles.ringCenter} pointerEvents="none">
        <AnimatedNumber
          editable={false}
          caretHidden
          contextMenuHidden
          scrollEnabled={false}
          accessible={false}
          underlineColorAndroid="transparent"
          defaultValue={String(Math.round(progress.get() * 100))}
          animatedProps={numberProps}
          style={[styles.ringNum, small && styles.ringNumSmall, { width: size - stroke * 2, color: textColor ?? color }]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ringWrap: { alignItems: 'center', justifyContent: 'center' },
  ringCenter: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  ringNum: { fontSize: typography.fontSize.xxl, fontWeight: '800', textAlign: 'center', padding: 0, margin: 0 },
  ringNumSmall: { fontSize: typography.fontSize.xl },
});
