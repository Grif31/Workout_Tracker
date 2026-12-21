import React, { memo, useEffect, useMemo, useRef } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { LinearGradient as RimGradient } from 'expo-linear-gradient';
import Reanimated, {
  Easing, ReduceMotion, SensorType, cancelAnimation, useAnimatedProps, useAnimatedReaction,
  useAnimatedSensor, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { Gesture, GestureDetector, type PanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import * as Haptics from 'expo-haptics';
import Svg, { ClipPath, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { BADGE_ART, BADGE_METALS, type BadgeArtKey, type BadgeMetal, type GradientStop } from '../../constants/badgeArt';
import { reduceMotion } from '../../utils/motion';
import { BADGE_VIEWBOX, gradientStops } from './AchievementBadge';
import { BACK_MIRROR } from './BadgeBack';
import { GLINT_TILT, GLINT_WIDTH, badgeRestAngle, glintOffset, glintStrength, showsBack } from './badgeSpin';

interface Props {
  front: React.ReactNode;
  back: React.ReactNode;
  flipped: boolean;
  size: number;
  /** The outline and metal, for the edge and the light */
  shape: BadgeArtKey;
  metal: BadgeMetal;
  onDragStart: () => void;
  /** A drag came to rest: whether the back is showing */
  onDragEnd: (flipped: boolean) => void;
  /** A scroll view the badge sits in, held off while a drag on the badge turns it (the unlock sheet's pager) */
  blocks?: Parameters<PanGesture['blocksExternalGesture']>[0];
}

const FADE_MS = 200;
// A tap's turn settles like a drag let go, so the two feel like the same object
const SETTLE = { duration: 500, dampingRatio: 0.8 };
// Picked up under the finger
const LIFT = 1.04;
// Deep enough that a slice's near side, drawn larger, doesn't overshoot the
// outline much: at 800 it reached ~16% past it on a turned badge
const PERSPECTIVE = 1400;
const THICKNESS = 0.045;
// One slice of the edge about every this many screen pixels through the
// thickness. Spaced in points (1.25) they were near 4 pixels apart on a 3x
// screen, and each step showed along the slanted sides of the rim
const SLICE_DEVICE_PX = 2;
const MAX_SLICES = 24;
// The band shows under the slices this close to side on (cos 0.03 is about
// 1.7 degrees), filling the gaps between slices of thin fittings (a hanger's
// ring) that are already showing there. Any wider and iOS draws it through the
// face as a stripe down the middle
const BAND_COS = 0.03;
// Past a tap's wobble, so a tap still flips
const DRAG_SLOP = 8;
// Tilting the phone about 25 degrees from how it's held carries the glint across
const PHONE_GAIN = 2.8;
// How fast "how it's held" catches up with the phone, per reading every
// PHONE_MS: held still, the glint slides off the face in a second or two
const PHONE_MS = 16;
const PHONE_SETTLE = 0.012;
// How dark a face gets turned side on, away from the light
const SHADE = 0.55;
// How dark the edge gets where it meets a face: the rim is rounded, so it
// turns from the light toward either face. Slices and the band share it, so
// the edge doesn't change as the band takes over side on
const EDGE_ROUND = 0.5;
const edgeShade = (t: number) => EDGE_ROUND * t * t;
const BAND_ROUND = [0, 0.25, 0.5, 0.75, 1] as const;

const AnimatedRect = Reanimated.createAnimatedComponent(Rect);

// RN has no translateZ, so a layer's depth is faked by moving it sideways by
// depth * sin(angle).
const sinOf = (deg: number) => {
  'worklet';
  return Math.sin((deg * Math.PI) / 180);
};

/** A face: drawn only while it faces the viewer */
function Face({ angle, turned, depth, children }: {
  angle: SharedValue<number>; turned: number; depth: number; children: React.ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    const deg = angle.get() + turned;
    return {
      opacity: Math.cos((deg * Math.PI) / 180) > 0 ? 1 : 0,
      transform: [{ perspective: PERSPECTIVE }, { translateX: depth * sinOf(deg) }, { rotateY: `${deg}deg` }],
    };
  });
  return <Reanimated.View style={[styles.face, style]} pointerEvents="none">{children}</Reanimated.View>;
}

/**
 * A slice of the edge. Seen from either side, so the edge is solid all the way
 * round. Nothing of it shows face on, nor within `hideCos` of side on, where
 * the band takes over: there each slice is a hairline whose near end, drawn
 * larger, stuck out past the band top and bottom.
 */
function Slice({ angle, depth, hideCos, children }: {
  angle: SharedValue<number>; depth: number; hideCos: number; children: React.ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    const sin = sinOf(angle.get());
    const sideOn = Math.abs(Math.cos((angle.get() * Math.PI) / 180)) < hideCos;
    return {
      opacity: Math.abs(sin) > 0.02 && !sideOn ? 1 : 0,
      transform: [{ perspective: PERSPECTIVE }, { translateX: depth * sin }, { rotateY: `${angle.get()}deg` }],
    };
  });
  return <Reanimated.View style={[styles.face, style]} pointerEvents="none">{children}</Reanimated.View>;
}

/**
 * The edge as seen side on: flat slices are only lines there, so this band,
 * square to the faces, fills the thickness. Side on, any outline is its
 * thickness by its height. Only within a degree or two of side on: iOS draws
 * it through the face where they cross, as a stripe down the middle, and
 * until then the slices fill the edge by themselves.
 */
function EdgeBand({ angle, size, top, height, radius, rim }: {
  angle: SharedValue<number>; size: number; top: number; height: number; radius: number; rim: GradientStop[];
}) {
  const width = size * THICKNESS;
  // Top to bottom as every slice grades, and dark toward both faces as the slices are
  const colors = useMemo(() => rim.map(st => st[1]) as [string, string, ...string[]], [rim]);
  const locations = useMemo(() => rim.map(st => st[0]) as [number, number, ...number[]], [rim]);
  const round = useMemo(
    () => BAND_ROUND.map(x => `rgba(0,0,0,${edgeShade(Math.abs(2 * x - 1)).toFixed(3)})`) as [string, string, ...string[]],
    [],
  );
  const style = useAnimatedStyle(() => ({
    opacity: Math.abs(Math.cos((angle.get() * Math.PI) / 180)) < BAND_COS ? 1 : 0,
    transform: [{ perspective: PERSPECTIVE }, { rotateY: `${angle.get() + 90}deg` }],
  }));
  return (
    <Reanimated.View
      style={[styles.band, { left: (size - width) / 2, top, width, height, borderRadius: radius }, style]}
      pointerEvents="none"
    >
      <RimGradient colors={colors} locations={locations} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} />
      <RimGradient colors={round} locations={BAND_ROUND as unknown as [number, number, ...number[]]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
    </Reanimated.View>
  );
}

/**
 * One slice: the outline and its fittings in the rim's metal, graded top to
 * bottom over the outline's whole height, as the band is: seen nearly side on
 * a slice squeezes to a column, and any grade across it would change as the
 * band takes over. `shade` darkens slices toward the faces, the same either
 * side, so the order they stack in doesn't show.
 */
const Silhouette = memo(function Silhouette({ shape, metal, size, shade }: {
  shape: BadgeArtKey; metal: BadgeMetal; size: number; shade: number;
}) {
  const art = BADGE_ART[shape];
  const [top, bottom] = art.span;
  return (
    <Svg width={size} height={size} viewBox={BADGE_VIEWBOX}>
      <Defs>
        <LinearGradient id="edge" gradientUnits="userSpaceOnUse" x1="0" y1={top - 1.5} x2="0" y2={bottom + 1.5}>
          {gradientStops(BADGE_METALS[metal].rim)}
        </LinearGradient>
      </Defs>
      {!!art.extra && <Path d={art.extra} fill="none" stroke="url(#edge)" strokeWidth={2.4} strokeLinecap="round" />}
      <Path d={art.shape} fill="url(#edge)" stroke="url(#edge)" strokeWidth={3} strokeLinejoin="round" />
      {shade > 0.005 && (
        <G opacity={shade}>
          {!!art.extra && <Path d={art.extra} fill="none" stroke="#000" strokeWidth={2.4} strokeLinecap="round" />}
          <Path d={art.shape} fill="#000" stroke="#000" strokeWidth={3} strokeLinejoin="round" />
        </G>
      )}
    </Svg>
  );
});

/** Darkens the face as it turns away from the light */
function Shade({ angle, turned, shape, size, mirrored }: {
  angle: SharedValue<number>; turned: number; shape: BadgeArtKey; size: number; mirrored: boolean;
}) {
  const style = useAnimatedStyle(() => ({
    opacity: SHADE * (1 - Math.abs(Math.cos(((angle.get() + turned) * Math.PI) / 180))),
  }));
  return (
    <Reanimated.View style={[styles.face, style]} pointerEvents="none">
      <Svg width={size} height={size} viewBox={BADGE_VIEWBOX}>
        <Path d={BADGE_ART[shape].shape} fill="#000" stroke="#000" strokeWidth={3} strokeLinejoin="round" transform={mirrored ? BACK_MIRROR : undefined} />
      </Svg>
    </Reanimated.View>
  );
}

/**
 * Writes how far the phone is tilted from how it's being held, so the glint
 * moves when the phone does. Mounted only without Reduce Motion: unmounting
 * stops the sensor.
 */
export function PhoneTilt({ tilt, lean }: {
  /** The glint's offset, from the side to side tilt (the 3D badge has no painted glint) */
  tilt?: SharedValue<number>;
  /** Also how far it's tipped each way from how it's held (gravity's change, x and y) */
  lean?: SharedValue<{ x: number; y: number }>;
}) {
  const gravity = useAnimatedSensor(SensorType.GRAVITY, { interval: PHONE_MS });
  const held = useSharedValue<{ x: number; y: number } | null>(null);
  useAnimatedReaction(() => gravity.sensor.get(), g => {
    const len = Math.hypot(g.x, g.y, g.z);
    if (!len) return;
    const x = g.x / len;
    const y = g.y / len;
    const h = held.get();
    if (!h) { held.set({ x, y }); return; }
    const next = { x: h.x + (x - h.x) * PHONE_SETTLE, y: h.y + (y - h.y) * PHONE_SETTLE };
    held.set(next);
    // Side to side, and a little of toward and away
    tilt?.set(PHONE_GAIN * ((x - next.x) + 0.5 * (y - next.y)));
    lean?.set({ x: x - next.x, y: y - next.y });
  });
  return null;
}

/**
 * The glint: a bright band across the metal, clipped to the outline. Turning
 * the badge or tilting the phone carries it across, from the side it tilts
 * toward; still, it rests off the face.
 */
function Glint({ angle, turned, phone, shape, size, mirrored, strength }: {
  angle: SharedValue<number>; turned: number; phone: SharedValue<number>;
  shape: BadgeArtKey; size: number; mirrored: boolean; strength: number;
}) {
  const props = useAnimatedProps(() => {
    return { x: 32 + glintOffset(sinOf(angle.get() + turned) + phone.get()) - GLINT_WIDTH / 2 };
  });
  return (
    <View style={styles.face} pointerEvents="none">
      <Svg width={size} height={size} viewBox={BADGE_VIEWBOX}>
        <Defs>
          <ClipPath id="outline">
            <Path d={BADGE_ART[shape].shape} strokeWidth={3} transform={mirrored ? BACK_MIRROR : undefined} />
          </ClipPath>
          <LinearGradient id="glint" x1="0" y1="0" x2="1" y2="0">
            <Stop offset={0} stopColor="#fff" stopOpacity={0} />
            <Stop offset={0.5} stopColor="#fff" stopOpacity={strength} />
            <Stop offset={1} stopColor="#fff" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <G clipPath="url(#outline)">
          <G transform={`rotate(${GLINT_TILT} 32 32)`}>
            <AnimatedRect y={-40} width={GLINT_WIDTH} height={150} fill="url(#glint)" animatedProps={props} />
          </G>
        </G>
      </Svg>
    </View>
  );
}

function Side({ angle, turned, phone, shape, size, mirrored, strength, children }: {
  angle: SharedValue<number>; turned: number; phone: SharedValue<number>; shape: BadgeArtKey; size: number;
  mirrored: boolean; strength: number; children: React.ReactNode;
}) {
  return (
    <Face angle={angle} turned={turned} depth={(size * THICKNESS) / 2}>
      {children}
      <Shade angle={angle} turned={turned} shape={shape} size={size} mirrored={mirrored} />
      <Glint angle={angle} turned={turned} phone={phone} shape={shape} size={size} mirrored={mirrored} strength={strength} />
    </Face>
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
export default function FlipBadge({ front, back, flipped, size, shape, metal, onDragStart, onDragEnd, blocks }: Props) {
  const fade = useRef(reduceMotion()).current;
  const angle = useSharedValue(flipped ? 180 : 0);
  // Where the badge rests, or is heading: a drag can leave it any number of turns round
  const rest = useSharedValue(flipped ? 180 : 0);
  const startAngle = useSharedValue(0);
  const lift = useSharedValue(1);
  // The phone's tilt from how it's held, for the glint
  const phone = useSharedValue(0);

  useEffect(() => {
    if (showsBack(rest.get()) === flipped) return;
    const to = rest.get() + (flipped ? 180 : -180);
    rest.set(to);
    angle.set(fade
      // The fade is the Reduce Motion version, so it must not be skipped by it
      ? withTiming(to, { duration: FADE_MS, easing: Easing.inOut(Easing.cubic), reduceMotion: ReduceMotion.Never })
      : withSpring(to, SETTLE));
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
    const pan = Gesture.Pan()
      .enabled(!fade)
      .activeOffsetX([-DRAG_SLOP, DRAG_SLOP])
      .onStart(() => {
        cancelAnimation(angle);
        startAngle.set(angle.get());
        lift.set(withSpring(LIFT, { duration: 250, dampingRatio: 1 }));
        scheduleOnRN(started);
      })
      .onUpdate(e => {
        angle.set(startAngle.get() + e.translationX * degPerPx);
      })
      .onEnd(e => {
        const to = badgeRestAngle(angle.get(), e.velocityX * degPerPx);
        rest.set(to);
        angle.set(withSpring(to, { ...SETTLE, velocity: e.velocityX * degPerPx }));
        scheduleOnRN(ended, showsBack(to));
      })
      .onFinalize(() => {
        lift.set(withSpring(1, SETTLE));
      });
    return blocks ? pan.blocksExternalGesture(blocks) : pan;
  }, [size, fade, angle, rest, startAngle, lift, blocks]);

  const half = (size * THICKNESS) / 2;
  const slices = Math.min(MAX_SLICES, Math.max(3, Math.ceil((half * 2 * PixelRatio.get()) / SLICE_DEVICE_PX)));
  // The slices give way to the band only once they'd stop overlapping: where
  // the badge's own width, turned, is down to a slice's spacing. Handed over
  // at a fixed 1.7 degrees the badge dropped the far side of its edge and
  // looked to shrink for a frame
  const sliceGap = (half * 2) / slices;
  const hideCos = Math.min(BAND_COS, sliceGap / size);
  // Side on, the edge spans the taller outline, its stroke included
  const unit = size / 80;
  const spanTop = BADGE_ART[shape].span[0] - 1.5;
  const spanBottom = BADGE_ART[shape].span[1] + 1.5;
  const strength = glintStrength(metal === 'locked');

  const lifted = useAnimatedStyle(() => ({ transform: [{ scale: lift.get() }] }));

  const faceProps = (hidden: boolean) => ({
    style: { width: size, height: size },
    importantForAccessibility: hidden ? 'no-hide-descendants' as const : 'auto' as const,
    accessibilityElementsHidden: hidden,
  });
  const frontFace = <View {...faceProps(flipped)}>{front}</View>;
  const backFace = <View {...faceProps(!flipped)}>{back}</View>;

  return (
    <GestureDetector gesture={gesture}>
      <Reanimated.View style={[{ width: size, height: size }, lifted]} collapsable={false}>
        {fade ? (
          <>
            <Faded angle={angle} back={false}>{frontFace}</Faded>
            <Faded angle={angle} back>{backFace}</Faded>
          </>
        ) : (
          <>
            <PhoneTilt tilt={phone} />
            <EdgeBand
              angle={angle} size={size} rim={BADGE_METALS[metal].rim} radius={0.5 * unit}
              top={(spanTop + 8) * unit} height={(spanBottom - spanTop) * unit}
            />
            {Array.from({ length: slices }, (_, i) => {
              const at = (i + 0.5) / slices;
              return (
                <Slice key={i} angle={angle} depth={-half + at * 2 * half} hideCos={hideCos}>
                  <Silhouette shape={shape} metal={metal} size={size} shade={edgeShade(Math.abs(2 * at - 1))} />
                </Slice>
              );
            })}
            <Side angle={angle} turned={0} phone={phone} shape={shape} size={size} mirrored={false} strength={strength}>
              {frontFace}
            </Side>
            <Side angle={angle} turned={180} phone={phone} shape={shape} size={size} mirrored strength={strength}>
              {backFace}
            </Side>
          </>
        )}
      </Reanimated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  face: { ...StyleSheet.absoluteFill },
  band: { position: 'absolute', overflow: 'hidden' },
});
