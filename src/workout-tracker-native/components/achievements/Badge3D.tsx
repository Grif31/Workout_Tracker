import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { captureRef } from 'react-native-view-shot';
import Reanimated, { cancelAnimation, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { Gesture, GestureDetector, type PanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import * as Haptics from 'expo-haptics';
import './badge3d/hermesGlobals';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { BadgeArtKey, BadgeMetal } from '../../constants/badgeArt';
import { badgeRestAngle, showsBack } from './badgeSpin';
import { buildBadge } from './badge3d/scene';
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
  back: React.ReactElement<{ size: number; relief?: boolean }>;
  flipped: boolean;
  size: number;
  shape: BadgeArtKey;
  metal: BadgeMetal;
  /** The top rung's olive crown */
  crown?: boolean;
  onDragStart: () => void;
  onDragEnd: (flipped: boolean) => void;
  blocks?: Parameters<PanGesture['blocksExternalGesture']>[0];
}

const SETTLE = { duration: 500, dampingRatio: 0.8 };
const LIFT = 1.04;
const DRAG_SLOP = 8;
// Room round the badge for its near side, drawn larger as it turns
const PAD = 0.08;
// Camera distance over the badge's width, as FlipBadge's 1400 perspective is at a ~240pt badge
const CAMERA_DISTANCE = 5.8;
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

// Tuning
const KEY = 1.4;
const FILL = 0.6;

// The faces are already-coloured pictures: no sRGB conversions in or out
THREE.ColorManagement.enabled = false;

/** A captured picture as a GL texture three can use as is */
function uploadTexture(gl: ExpoWebGLRenderingContext, uri: string): THREE.Texture {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  // expo-gl reads only file:// URIs, and loads nothing (silently) from a bare
  // path, which is what view-shot's tmpfile gives on iOS
  const fileUri = uri.startsWith('file://') ? uri : `file://${uri}`;
  // expo-gl takes a file in place of pixels. It loads the top row first and
  // can't flip it (no UNPACK_FLIP_Y_WEBGL): mapBadgeUVs puts the top at v 0
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, { localUri: fileUri } as unknown as ImageData);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return new THREE.ExternalTexture(tex);
}

export default function Badge3D({ front, back, flipped, size, shape, metal, crown = false, onDragStart, onDragEnd, blocks }: Props) {
  const angle = useSharedValue(flipped ? 180 : 0);
  const rest = useSharedValue(flipped ? 180 : 0);
  const startAngle = useSharedValue(0);
  const lift = useSharedValue(1);
  // The phone's tilt from how it's held, for the glint
  const phone = useSharedValue(0);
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
    context: ExpoWebGLRenderingContext; renderer: THREE.WebGLRenderer; scene: THREE.Scene;
    badge: ReturnType<typeof buildBadge>; dirty: boolean; frame: number;
  } | null>(null);

  useEffect(() => () => {
    const g = gl.current;
    if (!g) return;
    cancelAnimationFrame(g.frame);
    g.badge.dispose();
    g.renderer.dispose();
    gl.current = null;
  }, []);

  useEffect(() => {
    const g = gl.current;
    if (!g || !faces || ready) return;
    g.badge.setFaces(
      uploadTexture(g.context, faces.front), uploadTexture(g.context, faces.back),
      uploadTexture(g.context, faces.frontRelief), uploadTexture(g.context, faces.backRelief),
    );
    // The raw texture binds above went round three's state cache
    g.renderer.resetState();
    g.dirty = true;
    setReady(true);
    // A frame for the faces to draw under it, then fade the flat badge off
    cover.set(withTiming(0, { duration: HANDOVER_MS }, done => {
      if (done) scheduleOnRN(setCovered, false);
    }));
  }, [faces, glReady, ready, cover]);

  const onContextCreate = (context: ExpoWebGLRenderingContext) => {
    const width = context.drawingBufferWidth;
    const height = context.drawingBufferHeight;
    const canvas = {
      width, height, style: {}, clientWidth: width, clientHeight: height,
      addEventListener: () => {}, removeEventListener: () => {},
    } as unknown as HTMLCanvasElement;
    // three reads the drawing size off gl.canvas (resetState), which expo-gl's context lacks
    const glWithCanvas = context as unknown as { canvas?: HTMLCanvasElement };
    if (!glWithCanvas.canvas) glWithCanvas.canvas = canvas;
    const renderer = new THREE.WebGLRenderer({ canvas, context: context as unknown as WebGL2RenderingContext, alpha: true });
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

    const scene = new THREE.Scene();
    // The badge is 80 units across its viewBox; the view adds PAD a side
    const view = 80 * (1 + 2 * PAD);
    const distance = 80 * CAMERA_DISTANCE;
    const camera = new THREE.PerspectiveCamera((2 * Math.atan(view / 2 / distance) * 180) / Math.PI, width / height, distance / 4, distance * 4);
    camera.position.set(0, 0, distance);

    const key = new THREE.DirectionalLight(0xffffff, KEY);
    key.position.set(-0.6, 0.9, 1);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, FILL);
    fill.position.set(0.8, -0.3, 0.6);
    scene.add(fill);
    // SVG art centred on 32, 32: the scene's origin is the badge's centre
    const badge = buildBadge(shape, metal, crown);
    scene.add(badge.group);
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      badge.setEnvironment(pmrem.fromScene(new RoomEnvironment(), 0.04).texture);
      pmrem.dispose();
    } catch (e) {
      console.warn('Badge3D: no environment light', e);
    }

    const g = { context, renderer, scene, badge, dirty: true, frame: 0 };
    gl.current = g;
    let last = NaN;
    let lastPhone = NaN;
    let lastLean: { x: number; y: number } | null = null;
    const draw = () => {
      if (gl.current !== g) return;
      const a = angle.get();
      const p = phone.get();
      const l = lean.get();
      if (a !== last || p !== lastPhone || l !== lastLean || g.dirty) {
        const tip = (v: number) => Math.max(-LEAN_MAX, Math.min(LEAN_MAX, v * LEAN_GAIN));
        // Tipped toward the phone's low side, as a thing held up in it would
        badge.setTurn(a, p, { x: tip(-l.y), y: tip(l.x) });
        lastPhone = p;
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
        <PhoneTilt tilt={phone} lean={lean} />
        <View style={styles.offscreen} pointerEvents="none">
          <View ref={frontRef} collapsable={false} style={{ width: texturePts, height: texturePts }}>
            {React.cloneElement(front, { size: texturePts })}
          </View>
          <View ref={backRef} collapsable={false} style={{ width: texturePts, height: texturePts }}>
            {React.cloneElement(back, { size: texturePts })}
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
            {flipped ? back : front}
          </Reanimated.View>
        )}
      </Reanimated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  offscreen: { position: 'absolute', left: -9999, top: -9999 },
});
