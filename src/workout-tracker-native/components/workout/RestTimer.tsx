import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Dimensions } from 'react-native';
import Reanimated, {
  Easing, FadeIn, FadeOut, ReduceMotion, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming,
  type EntryAnimationsValues, type ExitAnimationsValues, type LayoutAnimation, type SharedValue,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import * as Haptics from 'expo-haptics';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, type Colors } from '../../context/ThemeContext';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { reduceMotion } from '../../utils/motion';
import { fmtCountdown } from './types';
import { BUBBLE_SIZE, bubbleBounds, bubbleRestPoint, rubberBand } from './restBubble';

const AnimatedCircle = Reanimated.createAnimatedComponent(Circle);

const RING_SIZE = 200;
const RING_STROKE = 10;
// Minimized floating bubble
// Outer edge 31.5 from center, 3.5 inside the bubble's 35: an even gap to its border
const BUBBLE_RING_R = 29;
const BUBBLE_STROKE = 5;
const TAP_SLOP = 6;
const lightImpact = () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); };

// Reanimated's own Easing: these run in layout-animation worklets
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const EASE_MORPH = Easing.bezier(0.32, 0.72, 0, 1);
const OPEN_MS = 240;
const CLOSE_MS = 160;
const MORPH_MS = 320;
// Each second's step of the ring eases over this long, then rests: see ProgressRing
const TICK_MS = 220;
const BACKDROP_IN = FadeIn.duration(OPEN_MS);
const BACKDROP_OUT = FadeOut.duration(CLOSE_MS);

// With Reduce Motion the card and bubble only crossfade
const fadeOnly = (from: number, to: number, ms: number, delay = 0): LayoutAnimation => {
  'worklet';
  return {
    initialValues: { opacity: from },
    animations: { opacity: withDelay(delay, withTiming(to, { duration: ms, reduceMotion: ReduceMotion.Never })) },
  };
};

type Props = {
  /** Wall-clock finish while running; null while paused */
  endsAt: number | null;
  /** Seconds left while paused */
  pausedLeft: number;
  restTotal: number;
  restPaused: boolean;
  onStop: () => void;
  onPause: () => void;
  onResume: () => void;
  onAdjust: (delta: number) => void;
};

/**
 * Seconds left, re-rendering only this component: once at each second
 * boundary of the finish time, so the display turns over exactly when a
 * second ends rather than up to a second late.
 */
function useCountdown(endsAt: number | null, pausedLeft: number): number {
  const read = useCallback(
    () => (endsAt == null ? pausedLeft : Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))),
    [endsAt, pausedLeft],
  );
  const [left, setLeft] = useState(read);
  useEffect(() => {
    setLeft(read());
    if (endsAt == null) return;
    let id: ReturnType<typeof setTimeout>;
    const next = () => {
      const ms = (endsAt - Date.now()) % 1000;
      // A few ms past the boundary, so ceil has already turned over
      id = setTimeout(() => {
        setLeft(read());
        if (Date.now() < endsAt) next();
      }, (ms > 0 ? ms : 1000) + 10);
    };
    next();
    return () => clearTimeout(id);
  }, [endsAt, read]);
  return left;
}

export default function RestTimer({
  endsAt,
  pausedLeft,
  restTotal,
  restPaused,
  onStop,
  onPause,
  onResume,
  onAdjust,
}: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const restRemaining = useCountdown(endsAt, pausedLeft);
  const progress = restTotal > 0 ? Math.min(1, restRemaining / restTotal) : 0;

  const [minimized, setMinimized] = useState(false);

  // Bubble position lives here, not in RestBubble, so it survives expanding
  // and minimizing again during the same rest.
  const [bounds] = useState(() => {
    const { width, height } = Dimensions.get('window');
    return bubbleBounds(width, height);
  });
  const bubbleX = useSharedValue(bounds.maxX);
  const bubbleY = useSharedValue(Math.max(bounds.minY, bounds.maxY - 100));

  // Read by the card's and bubble's enter/exit worklets, which run after the
  // swap: whether the card is leaving for the bubble (or the bubble for the
  // card) rather than the whole timer closing, and whether the card is coming
  // back from the bubble rather than opening for the first time.
  const toBubble = useSharedValue(0);
  const fromBubble = useSharedValue(0);
  const minimize = useCallback(() => { toBubble.set(1); setMinimized(true); }, [toBubble]);
  const expand = useCallback(() => { toBubble.set(0); fromBubble.set(1); setMinimized(false); }, [toBubble, fromBubble]);

  const [fade] = useState(reduceMotion);
  const anim = useMemo(() => {
    // The card's center to the bubble's, and the card's scale at bubble size
    const toward = (x: number, y: number, w: number, h: number) => {
      'worklet';
      return {
        tx: bubbleX.get() + BUBBLE_SIZE / 2 - (x + w / 2),
        ty: bubbleY.get() + BUBBLE_SIZE / 2 - (y + h / 2),
        s: BUBBLE_SIZE / w,
      };
    };
    const morph = { duration: MORPH_MS, easing: EASE_MORPH };
    const cardIn = (v: EntryAnimationsValues): LayoutAnimation => {
      'worklet';
      if (fade) return fadeOnly(0, 1, OPEN_MS);
      if (fromBubble.get()) {
        const { tx, ty, s } = toward(v.targetOriginX, v.targetOriginY, v.targetWidth, v.targetHeight);
        return {
          initialValues: { opacity: 0, transform: [{ translateX: tx }, { translateY: ty }, { scale: s }] },
          animations: {
            opacity: withTiming(1, { duration: MORPH_MS * 0.6, easing: EASE_OUT }),
            transform: [{ translateX: withTiming(0, morph) }, { translateY: withTiming(0, morph) }, { scale: withTiming(1, morph) }],
          },
        };
      }
      return {
        initialValues: { opacity: 0, transform: [{ scale: 0.94 }] },
        animations: {
          opacity: withTiming(1, { duration: OPEN_MS, easing: EASE_OUT }),
          transform: [{ scale: withTiming(1, { duration: OPEN_MS, easing: EASE_OUT }) }],
        },
      };
    };
    const cardOut = (v: ExitAnimationsValues): LayoutAnimation => {
      'worklet';
      if (fade) return fadeOnly(1, 0, CLOSE_MS);
      if (toBubble.get()) {
        const { tx, ty, s } = toward(v.currentOriginX, v.currentOriginY, v.currentWidth, v.currentHeight);
        return {
          initialValues: { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] },
          animations: {
            opacity: withTiming(0, { duration: MORPH_MS * 0.8, easing: EASE_OUT }),
            transform: [
              { translateX: withTiming(tx, morph) },
              { translateY: withTiming(ty, morph) },
              { scale: withTiming(s, morph) },
            ],
          },
        };
      }
      return {
        initialValues: { opacity: 1, transform: [{ scale: 1 }] },
        animations: {
          opacity: withTiming(0, { duration: CLOSE_MS, easing: EASE_OUT }),
          transform: [{ scale: withTiming(0.96, { duration: CLOSE_MS, easing: EASE_OUT }) }],
        },
      };
    };
    // The bubble shows up as the shrinking card reaches it
    const bubbleIn = (): LayoutAnimation => {
      'worklet';
      if (fade) return fadeOnly(0, 1, CLOSE_MS);
      const delay = MORPH_MS * 0.45;
      const cfg = { duration: MORPH_MS * 0.55, easing: EASE_OUT };
      return {
        initialValues: { opacity: 0, transform: [{ scale: 0.85 }] },
        animations: {
          opacity: withDelay(delay, withTiming(1, cfg)),
          transform: [{ scale: withDelay(delay, withTiming(1, cfg)) }],
        },
      };
    };
    const bubbleOut = (): LayoutAnimation => {
      'worklet';
      if (fade) return fadeOnly(1, 0, CLOSE_MS);
      // Expanding: it swells into the card. Closing: it drops away
      const scale = toBubble.get() ? 0.8 : 1.25;
      const cfg = { duration: CLOSE_MS, easing: EASE_OUT };
      return {
        initialValues: { opacity: 1, transform: [{ scale: 1 }] },
        animations: { opacity: withTiming(0, cfg), transform: [{ scale: withTiming(scale, cfg) }] },
      };
    };
    return { cardIn, cardOut, bubbleIn, bubbleOut };
  }, [fade, bubbleX, bubbleY, toBubble, fromBubble]);

  const ringColor = restPaused ? colors.textSecondary : colors.accent;

  if (minimized) {
    return (
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <RestBubble
          x={bubbleX}
          y={bubbleY}
          bounds={bounds}
          onExpand={expand}
          accessibilityLabel={`Rest timer, ${fmtCountdown(restRemaining)} left${restPaused ? ', paused' : ''}. Expand`}
        >
          <Reanimated.View
            entering={anim.bubbleIn}
            exiting={anim.bubbleOut}
            style={[styles.bubble, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <ProgressRing
              size={BUBBLE_SIZE} r={BUBBLE_RING_R} stroke={BUBBLE_STROKE} progress={progress}
              color={ringColor} track={colors.border}
            />
            <Text style={[styles.bubbleTime, { color: colors.textPrimary }]}>
              {fmtCountdown(restRemaining)}
            </Text>
          </Reanimated.View>
        </RestBubble>
      </View>
    );
  }

  return (
    <View style={styles.restOverlay}>
      <Reanimated.View style={styles.restBackdrop} entering={BACKDROP_IN} exiting={BACKDROP_OUT} />
      <Reanimated.View
        style={[styles.restModal, { backgroundColor: colors.surface }]}
        entering={anim.cardIn}
        exiting={anim.cardOut}
      >
        <TouchableOpacity
          style={styles.restMinimizeBtn}
          onPress={minimize}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Minimize rest timer"
        >
          <Ionicons name="chevron-down" size={22} color={colors.textSecondary} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.restCloseBtn}
          onPress={onStop}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Stop rest timer"
        >
          <Ionicons name="close" size={22} color={colors.textSecondary} />
        </TouchableOpacity>

        <Text style={[styles.restLabel, { color: colors.textSecondary }]}>Rest</Text>

        <View style={styles.restCircleContainer}>
          <ProgressRing
            size={RING_SIZE} r={(RING_SIZE - RING_STROKE) / 2 - 10} stroke={RING_STROKE} progress={progress}
            color={ringColor} track={colors.border}
          />
          <View style={styles.restTimeCenter}>
            <Text style={[styles.restCountdown, { color: restPaused ? colors.textSecondary : colors.textPrimary }]}>
              {fmtCountdown(restRemaining)}
            </Text>
          </View>
        </View>

        <View style={styles.restControls}>
          <TouchableOpacity
            style={[styles.restAdjBtn, { backgroundColor: colors.background, borderColor: colors.border }]}
            onPress={() => onAdjust(-30)}
            accessibilityRole="button"
            accessibilityLabel="Subtract 30 seconds"
          >
            <Text style={[styles.restAdjText, { color: colors.textPrimary }]}>−30s</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.restPauseBtn, { backgroundColor: colors.accent }]}
            onPress={restPaused ? onResume : onPause}
            accessibilityRole="button"
            accessibilityLabel={restPaused ? 'Resume rest timer' : 'Pause rest timer'}
          >
            <Ionicons name={restPaused ? 'play' : 'pause'} size={26} color={colors.accentText} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.restAdjBtn, { backgroundColor: colors.background, borderColor: colors.border }]}
            onPress={() => onAdjust(30)}
            accessibilityRole="button"
            accessibilityLabel="Add 30 seconds"
          >
            <Text style={[styles.restAdjText, { color: colors.textPrimary }]}>+30s</Text>
          </TouchableOpacity>
        </View>
      </Reanimated.View>
    </View>
  );
}

// The countdown's ring. Each second's step eases over TICK_MS on the UI thread
// and then rests, rather than gliding continuously or jumping. A continuous
// glide was once a JS-driven Animated (SVG stroke can't use the native driver),
// and on Fabric every JS-driven frame committed and laid out the whole
// WorkoutLog tree: 57% CPU on an iPhone 13 in 1.1.8, and a main thread too busy
// to exit within 5s once backgrounded, so iOS killed it (0x8badf00d). This
// animates for about a fifth of each second, from the UI thread, and not at all
// in the background, where frames stop.
function ProgressRing({ size, r, stroke, progress, color, track }: {
  size: number; r: number; stroke: number; progress: number; color: string; track: string;
}) {
  const circumference = 2 * Math.PI * r;
  const shown = useSharedValue(progress);
  useEffect(() => {
    shown.set(withTiming(progress, { duration: TICK_MS, easing: EASE_OUT }));
  }, [progress, shown]);
  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: circumference * (1 - shown.get()) }));
  const c = size / 2;
  // Centered rather than pinned to a corner: inside the bubble's border an
  // absoluteFill corner sits 1px off, which set the ring off-center. The start
  // at 12 o'clock comes from turning the whole view, not an SVG transform on
  // the animated arc alone, so the track and the arc share one geometry.
  return (
    <View style={ringStyles.center} pointerEvents="none">
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={ringStyles.turned}>
        <Circle cx={c} cy={c} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={c} cy={c} r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          animatedProps={animatedProps}
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
}

const ringStyles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  turned: { transform: [{ rotate: '-90deg' }] },
});

// The minimized bubble. Drag runs on the UI thread, so it stays smooth while
// WorkoutLog re-renders every second for its clock. On release it springs to
// the side the flick was heading for, carrying the flick's speed; a tap
// expands it. withSpring follows the system Reduce Motion setting by default.
function RestBubble({ x, y, bounds, onExpand, accessibilityLabel, children }: {
  x: SharedValue<number>;
  y: SharedValue<number>;
  bounds: ReturnType<typeof bubbleBounds>;
  onExpand: () => void;
  accessibilityLabel: string;
  children: React.ReactNode;
}) {
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  // Memoized: the bubble re-renders every second as the countdown changes, and
  // a rebuilt gesture mid-drag would reattach its handlers.
  const gesture = useMemo(() => {
    const pan = Gesture.Pan()
      .minDistance(TAP_SLOP)
      .onStart(() => {
        startX.set(x.get());
        startY.set(y.get());
      })
      .onUpdate(e => {
        x.set(rubberBand(startX.get() + e.translationX, bounds.minX, bounds.maxX));
        y.set(rubberBand(startY.get() + e.translationY, bounds.minY, bounds.maxY));
      })
      .onEnd(e => {
        const to = bubbleRestPoint(x.get(), y.get(), e.velocityX, e.velocityY, bounds);
        x.set(withSpring(to.x, { duration: 400, dampingRatio: 0.8, velocity: e.velocityX }));
        y.set(withSpring(to.y, { duration: 400, dampingRatio: 0.8, velocity: e.velocityY }));
        scheduleOnRN(lightImpact);
      });
    const tap = Gesture.Tap()
      .maxDistance(TAP_SLOP)
      .onEnd((_e, success) => {
        if (success) scheduleOnRN(onExpand);
      });
    return Gesture.Race(pan, tap);
  }, [x, y, startX, startY, bounds, onExpand]);

  const position = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Reanimated.View
        style={[slotStyles.bubbleSlot, position]}
        accessible
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onAccessibilityTap={onExpand}
      >
        {children}
      </Reanimated.View>
    </GestureDetector>
  );
}

const slotStyles = StyleSheet.create({
  bubbleSlot: { position: 'absolute', width: BUBBLE_SIZE, height: BUBBLE_SIZE },
});

const createStyles = (colors: Colors) => StyleSheet.create({
  restOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  restBackdrop: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  restModal: {
    borderRadius: 24,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    width: 280,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 10,
  },
  restMinimizeBtn: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    padding: spacing.xs,
    zIndex: 1,
  },
  restCloseBtn: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    padding: spacing.xs,
  },
  restLabel: {
    fontSize: typography.fontSize.sm,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1.5,
    marginBottom: spacing.md,
  },
  restCircleContainer: {
    width: 200,
    height: 200,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  restTimeCenter: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
  },
  restCountdown: {
    fontSize: 48,
    fontWeight: '700',
    // Fixed-width digits, so the time doesn't shuffle sideways every second
    fontVariant: ['tabular-nums'],
    letterSpacing: -1,
  },
  restControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  restPauseBtn: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  restAdjBtn: {
    paddingHorizontal: spacing.sm,
    minWidth: 64,
    minHeight: 44,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restAdjText: {
    fontSize: typography.fontSize.sm,
    fontWeight: '700',
  },

  bubble: {
    width: BUBBLE_SIZE,
    height: BUBBLE_SIZE,
    borderRadius: BUBBLE_SIZE / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  bubbleTime: {
    fontSize: typography.fontSize.md,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
