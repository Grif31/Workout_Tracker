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
import { PAD, RELIEF_PX, TEXTURE_PX } from './badge3d/frame';
import { BadgePicture } from './LitBadge';
import { badgeTiming, badgeWarn, keepBackArt, savedBackArt, type BackArt } from './badge3d/snapshots';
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
  /**
   * The front's art that picture was painted with (snapshots.ts): the live
   * badge paints its front from the same files, so the two faces are one
   */
  savedFront?: { face: string; relief: string } | null;
  onDragStart: () => void;
  onDragEnd: (flipped: boolean) => void;
  blocks?: Parameters<PanGesture['blocksExternalGesture']>[0];
  /** Can't be dragged round: the unlock sheet's badge, mid-fall */
  disabled?: boolean;
  /** Not tipped with the phone: held at rest, as its picture is (the badge debug screen) */
  still?: boolean;
  /**
   * Nothing 3D starts until this long after mounting: the page's opening
   * animation. The captures hold the UI thread and the uploads the JS thread,
   * and run during it they made it stutter. The saved picture shows meanwhile.
   */
  startAfterMs?: number;
}

const SETTLE = { duration: 500, dampingRatio: 0.8 };
const LIFT = 1.04;
const DRAG_SLOP = 8;
// How far the badge tips with the phone, in degrees per unit of gravity's
// change (about 0.4 is a 25 degree tilt), and at most
const LEAN_GAIN = 30;
const LEAN_MAX = 12;
// Let the offscreen faces draw before they're captured
const CAPTURE_DELAY_MS = 120;
// With no saved picture to swap from, the 3D badge fades in by itself
const FADE_IN_MS = 180;
// The least change worth drawing again: a 0.03 degree tip moves the edge of
// a 1250 pixel badge about a third of a pixel
const MIN_TURN_DEG = 0.01;
const MIN_TIP_DEG = 0.03;
// Not drawn by now (no 3D on this phone, or the faces never captured), the
// flat badge shows in its place rather than nothing
const FALLBACK_MS = 1500;
const SETTLE_IN_MS = 600;

export default function Badge3D({
  front, back, flipped, size, shape, metal, crown = false, picture, savedFront, onDragStart, onDragEnd, blocks,
  disabled = false, still = false, startAfterMs = 0,
}: Props) {
  const angle = useSharedValue(flipped ? 180 : 0);
  const rest = useSharedValue(flipped ? 180 : 0);
  const startAngle = useSharedValue(0);
  const lift = useSharedValue(1);
  const [ready, setReady] = useState(false);
  const [glReady, setGlReady] = useState(false);
  // The saved picture stays over the 3D badge until the badge has drawn with
  // its faces; the badge is hidden till then, or its bare metal shows
  const [covered, setCovered] = useState(true);
  const cover = useSharedValue(1);
  const shown = useSharedValue(0);
  const [faces, setFaces] = useState<{
    front: string; back: string; frontRelief: string; backRelief: string;
    /** Captured here, so deleted once uploaded: the saved front's files are the cache's */
    temporary: string[];
  } | null>(null);
  // Read when the capture runs: the saved files can arrive after the badge mounts
  const saved = useRef(savedFront);
  saved.current = savedFront;
  const frontRef = useRef<View>(null);
  const backRef = useRef<View>(null);
  const frontReliefRef = useRef<View>(null);
  const backReliefRef = useRef<View>(null);
  // How far the phone is tipped from how it's held, each way
  const lean = useSharedValue({ x: 0, y: 0 });
  // How much of that lean shows: none until the saved picture has faded off,
  // so the live badge takes over in the picture's pose, then eased in
  const settle = useSharedValue(0);
  // Each step's time on opening, logged once the faces are drawn (dev builds)
  const timing = useRef<{ start: number; steps: [string, number][] }>({ start: performance.now(), steps: [] });
  const step = (name: string, since: number) => { timing.current.steps.push([name, performance.now() - since]); };
  const [started, setStarted] = useState(startAfterMs <= 0);
  useEffect(() => {
    if (started) return;
    const timer = setTimeout(() => {
      step('waited', timing.current.start);
      timing.current.start = performance.now();
      setStarted(true);
    }, startAfterMs);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // What's written on the back decides its art: saved, it isn't captured again
  const backKey = useMemo(() => {
    const { size: _size, ...props } = back.props as Record<string, unknown>;
    return JSON.stringify([TEXTURE_PX, RELIEF_PX, props]);
  }, [back.props]);
  const [keptBack] = useState<BackArt | null>(() => savedBackArt(backKey));

  useEffect(() => {
    if (showsBack(rest.get()) === flipped) return;
    const to = rest.get() + (flipped ? 180 : -180);
    rest.set(to);
    angle.set(withSpring(to, SETTLE));
  }, [flipped, angle, rest]);

  // Capture the faces once they've drawn: the back always, the front only
  // when the saved picture's art isn't there to paint it from
  useEffect(() => {
    if (!started) return;
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const opts = (px: number) => ({ format: 'png' as const, result: 'tmpfile' as const, width: px, height: px });
        const kept = saved.current;
        const captureFrom = performance.now();
        const [b, br, f, fr] = await Promise.all([
          keptBack ? keptBack.face : captureRef(backRef, opts(TEXTURE_PX)),
          keptBack ? keptBack.relief : captureRef(backReliefRef, opts(RELIEF_PX)),
          kept ? kept.face : captureRef(frontRef, opts(TEXTURE_PX)),
          kept ? kept.relief : captureRef(frontReliefRef, opts(RELIEF_PX)),
        ]);
        const captured = [!keptBack && 'back', !kept && 'front'].filter(Boolean).join(' and ');
        if (captured) step(`capture ${captured}`, captureFrom);
        let back = { face: b, relief: br };
        let backTemporary = false;
        if (!keptBack) {
          const moved = await keepBackArt(backKey, back);
          if (moved) back = moved;
          else backTemporary = true;
        }
        const temporary = [...(backTemporary ? [b, br] : []), ...(kept ? [] : [f, fr])];
        if (live) setFaces({ front: f, back: back.face, frontRelief: fr, backRelief: back.relief, temporary });
        else temporary.forEach(releaseCapture);
      } catch (e) {
        badgeWarn('live badge capture failed', e);
      }
    }, CAPTURE_DELAY_MS);
    return () => { live = false; clearTimeout(timer); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started]);

  // The GL side: built when the context arrives, given faces when they're captured
  const gl = useRef<{
    context: ExpoWebGLRenderingContext; stage: BadgeStage;
    badge: ReturnType<typeof buildBadge>; textures: (() => void)[]; dirty: boolean; frame: number;
    /** Called once a frame with the faces on has been drawn */
    onDrawn: (() => void) | null;
  } | null>(null);
  // Read when the faces arrive: what's covering the badge then
  const swapFrom = useRef({ picture, flipped });
  swapFrom.current = { picture, flipped };
  const revealed = useRef(false);
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    if (!started) return;
    const timer = setTimeout(() => { if (!revealed.current) setFallback(true); }, FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [started]);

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
    const uploadFrom = performance.now();
    const uris = [faces.front, faces.back, faces.frontRelief, faces.backRelief];
    // expo-gl reads each file as it's uploaded: the captures can go straight after
    const [f, b, fr, br] = uris.map(uri => uploadTexture(g.context, uri));
    faces.temporary.forEach(releaseCapture);
    g.textures = [f, b, fr, br].map(t => t.release);
    g.badge.setFaces(f.texture, b.texture, fr.texture, br.texture);
    // The raw texture binds above went round three's state cache
    g.stage.renderer.resetState();
    g.dirty = true;
    step('upload', uploadFrom);
    setReady(true);
    g.onDrawn = () => {
      revealed.current = true;
      step('total', timing.current.start);
      badgeTiming(`opened ${shape} ${metal}`, timing.current.steps);
      // A frame more for the drawn frame to reach the screen
      requestAnimationFrame(() => {
        const { picture: pic, flipped: back } = swapFrom.current;
        const settleIn = () => {
          setCovered(false);
          settle.set(withTiming(1, { duration: SETTLE_IN_MS }));
        };
        if (pic && !back) {
          // The picture is this badge, drawn the same way at rest: shown under
          // it, then the picture taken away, there's nothing to see change
          shown.set(1);
          requestAnimationFrame(() => requestAnimationFrame(settleIn));
          return;
        }
        shown.set(withTiming(1, { duration: FADE_IN_MS }));
        cover.set(withTiming(0, { duration: FADE_IN_MS }, done => {
          if (done) scheduleOnRN(settleIn);
        }));
      });
    };
  }, [faces, glReady, ready, cover, settle, shown]);

  const onContextCreate = (context: ExpoWebGLRenderingContext) => {
    step('GL context', timing.current.start);
    let from = performance.now();
    const stage = createStage(context, context.drawingBufferWidth, context.drawingBufferHeight);
    step('lighting', from);
    const { renderer, scene, camera, room } = stage;
    from = performance.now();
    // SVG art centred on 32, 32: the scene's origin is the badge's centre
    const badge = buildBadge(shape, metal, crown);
    step('shape', from);
    scene.add(badge.group);
    if (room) badge.setEnvironment(room);

    const g = {
      context, stage, badge, textures: [] as (() => void)[], dirty: true, frame: 0, onDrawn: null as (() => void) | null,
    };
    gl.current = g;
    let last = { a: NaN, x: NaN, y: NaN };
    const draw = () => {
      if (gl.current !== g) return;
      const a = angle.get();
      const s = settle.get();
      const l = lean.get();
      const tip = (v: number) => s * Math.max(-LEAN_MAX, Math.min(LEAN_MAX, v * LEAN_GAIN));
      // Tipped toward the phone's low side, as a thing held up in it would
      const pose = { a, x: tip(-l.y), y: tip(l.x) };
      // Only for a change that shows. The phone's tilt comes in every 16ms,
      // never quite the same: compared as it came, the badge was drawn in
      // full every frame the page was open, held still or not
      const moved = Math.abs(pose.a - last.a) > MIN_TURN_DEG
        || Math.abs(pose.x - last.x) > MIN_TIP_DEG || Math.abs(pose.y - last.y) > MIN_TIP_DEG;
      if (moved || g.dirty || Number.isNaN(last.a)) {
        // The first draw, and the first with the faces on, set up the metal's shaders
        const timed = Number.isNaN(last.a) ? 'first draw' : g.onDrawn ? 'draw with faces' : null;
        const drawFrom = performance.now();
        badge.setTurn(pose.a, { x: pose.x, y: pose.y });
        renderer.render(scene, camera);
        context.endFrameEXP();
        if (timed) step(timed, drawFrom);
        last = pose;
        g.dirty = false;
        if (g.onDrawn) {
          const drawn = g.onDrawn;
          g.onDrawn = null;
          drawn();
        }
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
      .enabled(!disabled)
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
  }, [size, angle, rest, startAngle, lift, blocks, disabled]);

  const lifted = useAnimatedStyle(() => ({ transform: [{ scale: lift.get() }] }));
  const coverStyle = useAnimatedStyle(() => ({ opacity: cover.get() }));
  const glStyle = useAnimatedStyle(() => ({ opacity: shown.get() }));
  const texturePts = TEXTURE_PX / PixelRatio.get();
  const reliefPts = RELIEF_PX / PixelRatio.get();
  const glSize = size * (1 + 2 * PAD);

  return (
    <GestureDetector gesture={gesture}>
      <Reanimated.View style={[{ width: size, height: size }, lifted]} collapsable={false}>
        {!still && <PhoneTilt lean={lean} />}
        {/* Only the art that's captured: drawn at texture size, it's work too */}
        {started && (
          <View style={styles.offscreen} pointerEvents="none">
            {!savedFront && (
              <>
                <View ref={frontRef} collapsable={false} style={{ width: texturePts, height: texturePts }}>
                  {React.cloneElement(front, { size: texturePts })}
                </View>
                <View ref={frontReliefRef} collapsable={false} style={{ width: reliefPts, height: reliefPts }}>
                  {React.cloneElement(front, { size: reliefPts, relief: true })}
                </View>
              </>
            )}
            {!keptBack && (
              <>
                <View ref={backRef} collapsable={false} style={{ width: texturePts, height: texturePts }}>
                  {React.cloneElement(back, { size: texturePts, engraved: true })}
                </View>
                <View ref={backReliefRef} collapsable={false} style={{ width: reliefPts, height: reliefPts }}>
                  {React.cloneElement(back, { size: reliefPts, relief: true })}
                </View>
              </>
            )}
          </View>
        )}
        {started && (
          <Reanimated.View
            style={[{ position: 'absolute', left: -size * PAD, top: -size * PAD, width: glSize, height: glSize }, glStyle]}
            pointerEvents="none"
          >
            <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
          </Reanimated.View>
        )}
        {/* The saved picture until the 3D badge has drawn with its faces. With
            none, nothing: a flat badge giving way to the 3D one shows as a
            change. Only if the 3D badge is slow to come, or never does, the flat one */}
        {covered && (flipped || picture || fallback) && (
          <Reanimated.View style={[StyleSheet.absoluteFill, coverStyle]} pointerEvents="none">
            {flipped
              ? back
              : picture
                ? <BadgePicture uri={picture} size={size} under={fallback ? front : null} />
                : front}
          </Reanimated.View>
        )}
      </Reanimated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  offscreen: { position: 'absolute', left: -9999, top: -9999 },
});
