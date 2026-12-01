import React, { memo, useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Reanimated, {
  Easing, ReduceMotion, cancelAnimation, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import * as Haptics from 'expo-haptics';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { BADGE_ART, BADGE_METALS, type BadgeArtKey, type BadgeMetal } from '../../constants/badgeArt';
import { reduceMotion } from '../../utils/motion';
import { BADGE_VIEWBOX } from './AchievementBadge';
import { badgeRestAngle, showsBack } from './badgeSpin';

interface Props {
  front: React.ReactNode;
  back: React.ReactNode;
  flipped: boolean;
  size: number;
  /** The outlines and metal, for the edge and the light; they can differ (BadgeBack's round plate) */
  frontShape: BadgeArtKey;
  backShape: BadgeArtKey;
  metal: BadgeMetal;
  onDragStart: () => void;
  /** A drag came to rest: whether the back is showing */
  onDragEnd: (flipped: boolean) => void;
}

const FLIP_MS = 420;
const FADE_MS = 200;
const PERSPECTIVE = 800;
const EDGE_LAYERS = 5;
const THICKNESS = 0.045;
// Past a tap's wobble, so a tap still flips
const DRAG_SLOP = 8;

// RN has no translateZ, so a layer's depth is faked by moving it sideways by
// depth * sin(angle). Layers behind the face show past its side as the edge.
function Layer({ angle, turned, depth, edge, children }: {
  angle: SharedValue<number>; turned: number; depth: number;
  edge?: boolean; children: React.ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    const deg = angle.get() + turned;
    const rad = (deg * Math.PI) / 180;
    const sin = Math.sin(rad);
    const facing = Math.cos(rad) > 0;
    return {
      // Nothing of the edge shows face on, so it isn't drawn at rest
      opacity: facing && !(edge && Math.abs(sin) < 0.02) ? 1 : 0,
      transform: [{ perspective: PERSPECTIVE }, { translateX: depth * sin }, { rotateY: `${deg}deg` }],
    };
  });
  return <Reanimated.View style={[styles.face, style]} pointerEvents="none">{children}</Reanimated.View>;
}

/** Brightens as the badge turns one way. Inside the face's layer: a sibling in the same plane could flicker against it. */
function Lit({ angle, turned, sign, children }: { angle: SharedValue<number>; turned: number; sign: 1 | -1; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => ({
    opacity: Math.max(0, sign * Math.sin(((angle.get() + turned) * Math.PI) / 180)),
  }));
  return <Reanimated.View style={[styles.face, style]} pointerEvents="none">{children}</Reanimated.View>;
}

const Silhouette = memo(function Silhouette({ shape, color, size }: { shape: BadgeArtKey; color: string; size: number }) {
  return (
    <Svg width={size} height={size} viewBox={BADGE_VIEWBOX}>
      <Path d={BADGE_ART[shape].shape} fill={color} stroke={color} strokeWidth={3} strokeLinejoin="round" />
    </Svg>
  );
});

const Light = memo(function Light({ shape, size, fromLeft }: { shape: BadgeArtKey; size: number; fromLeft: boolean }) {
  return (
    <Svg width={size} height={size} viewBox={BADGE_VIEWBOX}>
      <Defs>
        <LinearGradient id="light" x1={fromLeft ? '0' : '1'} y1="0" x2={fromLeft ? '1' : '0'} y2="0.35">
          <Stop offset={0} stopColor="#fff" stopOpacity={0} />
          <Stop offset={0.3} stopColor="#fff" stopOpacity={0.4} />
          <Stop offset={0.6} stopColor="#fff" stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d={BADGE_ART[shape].shape} fill="url(#light)" />
    </Svg>
  );
});

function Side({ angle, turned, shape, metal, size, children }: {
  angle: SharedValue<number>; turned: number; shape: BadgeArtKey; metal: BadgeMetal; size: number; children: React.ReactNode;
}) {
  const half = (size * THICKNESS) / 2;
  const rim = BADGE_METALS[metal].rim;
  return (
    <>
      {Array.from({ length: EDGE_LAYERS }, (_, i) => (
        // The far side first, in the rim's darkest tone so the edge reads against the face
        <Layer key={i} angle={angle} turned={turned} edge depth={-half + (i * 2 * half) / EDGE_LAYERS}>
          <Silhouette shape={shape} color={rim[i === 0 ? 1 : 2][1]} size={size} />
        </Layer>
      ))}
      <Layer angle={angle} turned={turned} depth={half}>
        {children}
        <Lit angle={angle} turned={turned} sign={1}><Light shape={shape} size={size} fromLeft /></Lit>
        <Lit angle={angle} turned={turned} sign={-1}><Light shape={shape} size={size} fromLeft={false} /></Lit>
      </Layer>
    </>
  );
}

function Faded({ angle, back, children }: { angle: SharedValue<number>; back: boolean; children: React.ReactNode }) {
  const style = useAnimatedStyle(() => {
    const p = angle.get() / 180;
    return { opacity: back ? p : 1 - p };
  });
  return <Reanimated.View style={[styles.face, style]}>{children}</Reanimated.View>;
}

/**
 * A badge that turns over to its engraved back: by itself when `flipped`
 * changes, or under the finger. With Reduce Motion on it crossfades and can't
 * be dragged.
 */
export default function FlipBadge({ front, back, flipped, size, frontShape, backShape, metal, onDragStart, onDragEnd }: Props) {
  const fade = useRef(reduceMotion()).current;
  const angle = useSharedValue(flipped ? 180 : 0);
  // Where the badge rests, or is heading: a drag can leave it any number of turns round
  const rest = useSharedValue(flipped ? 180 : 0);
  const startAngle = useSharedValue(0);

  useEffect(() => {
    if (showsBack(rest.get()) === flipped) return;
    const to = rest.get() + (flipped ? 180 : -180);
    rest.set(to);
    angle.set(withTiming(to, {
      duration: fade ? FADE_MS : FLIP_MS,
      easing: Easing.inOut(Easing.cubic),
      // The fade is the Reduce Motion version, so it must not be skipped by it
      reduceMotion: ReduceMotion.Never,
    }));
  }, [flipped, fade, angle, rest]);

  // Through a ref, so a parent's new closures don't rebuild the gesture mid-drag
  const handlers = useRef({ onDragStart, onDragEnd });
  handlers.current = { onDragStart, onDragEnd };

  const gesture = useMemo(() => {
    const degPerPx = 180 / size;
    const started = () => handlers.current.onDragStart();
    const ended = (isBack: boolean) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      handlers.current.onDragEnd(isBack);
    };
    return Gesture.Pan()
      .enabled(!fade)
      .activeOffsetX([-DRAG_SLOP, DRAG_SLOP])
      .onStart(() => {
        cancelAnimation(angle);
        startAngle.set(angle.get());
        scheduleOnRN(started);
      })
      .onUpdate(e => {
        angle.set(startAngle.get() + e.translationX * degPerPx);
      })
      .onEnd(e => {
        const to = badgeRestAngle(angle.get(), e.velocityX * degPerPx);
        rest.set(to);
        angle.set(withSpring(to, { duration: 500, dampingRatio: 0.8, velocity: e.velocityX * degPerPx }));
        scheduleOnRN(ended, showsBack(to));
      });
  }, [size, fade, angle, rest, startAngle]);

  const faceProps = (hidden: boolean) => ({
    style: { width: size, height: size },
    importantForAccessibility: hidden ? 'no-hide-descendants' as const : 'auto' as const,
    accessibilityElementsHidden: hidden,
  });
  const frontFace = <View {...faceProps(flipped)}>{front}</View>;
  const backFace = <View {...faceProps(!flipped)}>{back}</View>;

  return (
    <GestureDetector gesture={gesture}>
      <Reanimated.View style={{ width: size, height: size }} collapsable={false}>
        {fade ? (
          <>
            <Faded angle={angle} back={false}>{frontFace}</Faded>
            <Faded angle={angle} back>{backFace}</Faded>
          </>
        ) : (
          <>
            <Side angle={angle} turned={0} shape={frontShape} metal={metal} size={size}>{frontFace}</Side>
            <Side angle={angle} turned={180} shape={backShape} metal={metal} size={size}>{backFace}</Side>
          </>
        )}
      </Reanimated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  face: { ...StyleSheet.absoluteFill },
});
