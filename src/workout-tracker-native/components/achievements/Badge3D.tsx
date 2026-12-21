import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import Reanimated, { cancelAnimation, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { Gesture, GestureDetector, type PanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import * as Haptics from 'expo-haptics';
import type { BadgeArtKey, BadgeMetal } from '../../constants/badgeArt';
import { badgeRestAngle, showsBack } from './badgeSpin';
import { buildBadge } from './badge3d/scene';
import { createStage, uploadTexture, type BadgeStage } from './badge3d/stage';
import { PAD } from './badge3d/frame';
import { BadgePicture } from './LitBadge';
import { PhoneTilt } from './FlipBadge';

/**
 * SPIKE: the badge as a real 3D object (three.js on expo-gl), in place of
 * FlipBadge's stacked slices. The faces are pictures of AchievementBadge and
 * BadgeBack, captured offscreen; the rim is an extruded, bevelled outline in
 * lit metal. Same props and gestures as FlipBadge, so the two swap.
 */
interface Props {
  /** AchievementBadge and BadgeBack: drawn again at texture size, and in relief */
  front: React.ReactElement<{ size: number; relief?: boolean }>;
  back: React.ReactElement<{ size: number; relief?: boolean; engraved?: boolean }>;
  flipped: boolean;
  size: number;
  shape: BadgeArtKey;
  metal: BadgeMetal;
  /** The top rung's olive crown */
  crown?: boolean;
  /** The badge's saved 3D picture (snapshots.ts): stands in for the front until the live badge is ready, so the handover doesn't show */
  picture?: string | null;
  onDragStart: () => void;
  onDragEnd: (flipped: boolean) => void;
  blocks?: Parameters<PanGesture['blocksExternalGesture']>[0];
}

const SETTLE = { duration: 500, dampingRatio: 0.8 };
const LIFT = 1.04;
const DRAG_SLOP = 8;
// The captured faces, in pixels
const TEXTURE_PX = 1024;
// The relief maps, coarser: the blur of a small picture stretched gives raised
// edges a slope to catch the light, where full size they were a hairline
const RELIEF_PX = 320;
// How far the badge tips with the phone, in degrees per unit of gravity's
// change (about 0.4 is a 25 degree tilt), and at most
const LEAN_GAIN = 30;
const LEAN_MAX = 12;
// Let the offscreen faces draw before they're captured
const CAPTURE_DELAY_MS = 120;
// The flat badge fading off the 3D one once it has its faces
const HANDOVER_MS = 220;
const SETTLE_IN_MS = 600;

export default function Badge3D({ front, back, flipped, size, shape, metal, crown = false, picture, onDragStart, onDragEnd, blocks }: Props) {
  const angle = useSharedValue(flipped ? 180 : 0);
  const rest = useSharedValue(flipped ? 180 : 0);
  const startAngle = useSharedValue(0);
  const lift = useSharedValue(1);
  const [ready, setReady] = useState(false);
  const [glReady, setGlReady] = useState(false);
  // The flat badge stays over the 3D one until it has faded off
  const [covered, setCovered] = useState(true);
  const cover = useSharedValue(1);
  const [faces, setFaces] = useState<{ front: string; back: string; frontRelief: string; backRelief: string } | null>(null);
  const frontRef = useRef<View>(null);
  const backRef = useRef<View>(null);
  const frontReliefRef = useRef<View>(null);
  const backReliefRef = useRef<View>(null);
  // How far the phone is tipped from how it's held, each way
  const lean = useSharedValue({ x: 0, y: 0 });
  // How much of that lean shows: none until the saved picture has faded off,
  // so the live badge takes over in the picture's pose, then eased in
  const settle = useSharedValue(0);

  useEffect(() => {
    if (showsBack(rest.get()) === flipped) return;
    const to = rest.get() + (flipped ? 180 : -180);
    rest.set(to);
    angle.set(withSpring(to, SETTLE));
  }, [flipped, angle, rest]);

  // Capture both faces once they've drawn
  useEffect(() => {
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const opts = (px: number) => ({ format: 'png' as const, result: 'tmpfile' as const, width: px, height: px });
        const [f, b, fr, br] = await Promise.all([
          captureRef(frontRef, opts(TEXTURE_PX)), captureRef(backRef, opts(TEXTURE_PX)),
          captureRef(frontReliefRef, opts(RELIEF_PX)), captureRef(backReliefRef, opts(RELIEF_PX)),
        ]);
        if (live) setFaces({ front: f, back: b, frontRelief: fr, backRelief: br });
      } catch (e) {
        console.warn('Badge3D: capture failed', e);
      }
    }, CAPTURE_DELAY_MS);
    return () => { live = false; clearTimeout(timer); };
  }, []);

  // The GL side: built when the context arrives, given faces when they're captured
  const gl = useRef<{
    context: ExpoWebGLRenderingContext; stage: BadgeStage;
    badge: ReturnType<typeof buildBadge>; textures: (() => void)[]; dirty: boolean; frame: number;
  } | null>(null);

  useEffect(() => () => {
    const g = gl.current;
    if (!g) return;
    cancelAnimationFrame(g.frame);
    g.badge.dispose();
    g.textures.forEach(release => release());
    g.stage.dispose();
    gl.current = null;
  }, []);

  useEffect(() => {
    const g = gl.current;
    if (!g || !faces || ready) return;
    const uris = [faces.front, faces.back, faces.frontRelief, faces.backRelief];
    // expo-gl reads each file as it's uploaded: the captures can go straight after
    const [f, b, fr, br] = uris.map(uri => uploadTexture(g.context, uri));
    uris.forEach(releaseCapture);
    g.textures = [f, b, fr, br].map(t => t.release);
    g.badge.setFaces(f.texture, b.texture, fr.texture, br.texture);
    // The raw texture binds above went round three's state cache
    g.stage.renderer.resetState();
    g.dirty = true;
    setReady(true);
    // A frame for the faces to draw under it, then fade the flat badge off
    cover.set(withTiming(0, { duration: HANDOVER_MS }, done => {
      if (!done) return;
      scheduleOnRN(setCovered, false);
      settle.set(withTiming(1, { duration: SETTLE_IN_MS }));
    }));
  }, [faces, glReady, ready, cover, settle]);

  const onContextCreate = (context: ExpoWebGLRenderingContext) => {
    const stage = createStage(context, context.drawingBufferWidth, context.drawingBufferHeight);
    const { renderer, scene, camera, room } = stage;
    // SVG art centred on 32, 32: the scene's origin is the badge's centre
    const badge = buildBadge(shape, metal, crown);
    scene.add(badge.group);
    if (room) badge.setEnvironment(room);

    const g = { context, stage, badge, textures: [] as (() => void)[], dirty: true, frame: 0 };
    gl.current = g;
    let last = NaN;
    let lastSettle = NaN;
    let lastLean: { x: number; y: number } | null = null;
    const draw = () => {
      if (gl.current !== g) return;
      const a = angle.get();
      const s = settle.get();
      const l = lean.get();
      if (a !== last || s !== lastSettle || l !== lastLean || g.dirty) {
        const tip = (v: number) => s * Math.max(-LEAN_MAX, Math.min(LEAN_MAX, v * LEAN_GAIN));
        // Tipped toward the phone's low side, as a thing held up in it would
        badge.setTurn(a, { x: tip(-l.y), y: tip(l.x) });
        lastSettle = s;
        lastLean = l;
        renderer.render(scene, camera);
        context.endFrameEXP();
        last = a;
        g.dirty = false;
      }
      g.frame = requestAnimationFrame(draw);
    };
    draw();
    setGlReady(true);
  };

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
  }, [size, angle, rest, startAngle, lift, blocks]);

  const lifted = useAnimatedStyle(() => ({ transform: [{ scale: lift.get() }] }));
  const coverStyle = useAnimatedStyle(() => ({ opacity: cover.get() }));
  const texturePts = TEXTURE_PX / PixelRatio.get();
  const reliefPts = RELIEF_PX / PixelRatio.get();
  const glSize = size * (1 + 2 * PAD);

  return (
    <GestureDetector gesture={gesture}>
      <Reanimated.View style={[{ width: size, height: size }, lifted]} collapsable={false}>
        <PhoneTilt lean={lean} />
        <View style={styles.offscreen} pointerEvents="none">
          <View ref={frontRef} collapsable={false} style={{ width: texturePts, height: texturePts }}>
            {React.cloneElement(front, { size: texturePts })}
          </View>
          <View ref={backRef} collapsable={false} style={{ width: texturePts, height: texturePts }}>
            {React.cloneElement(back, { size: texturePts, engraved: true })}
          </View>
          <View ref={frontReliefRef} collapsable={false} style={{ width: reliefPts, height: reliefPts }}>
            {React.cloneElement(front, { size: reliefPts, relief: true })}
          </View>
          <View ref={backReliefRef} collapsable={false} style={{ width: reliefPts, height: reliefPts }}>
            {React.cloneElement(back, { size: reliefPts, relief: true })}
          </View>
        </View>
        <GLView
          style={{ position: 'absolute', left: -size * PAD, top: -size * PAD, width: glSize, height: glSize }}
          onContextCreate={onContextCreate}
          pointerEvents="none"
        />
        {/* The flat badge until the 3D one has its faces, then faded off it */}
        {covered && (
          <Reanimated.View style={[StyleSheet.absoluteFill, coverStyle]} pointerEvents="none">
            {flipped ? back : picture ? <BadgePicture uri={picture} size={size} under={front} /> : front}
          </Reanimated.View>
        )}
      </Reanimated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  offscreen: { position: 'absolute', left: -9999, top: -9999 },
});
