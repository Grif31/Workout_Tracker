import React, { useEffect, useRef, useState } from 'react';
import { InteractionManager, PixelRatio, StyleSheet, View } from 'react-native';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import * as ImageManipulator from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import AchievementBadge from '../AchievementBadge';
import { buildBadge } from './scene';
import { createStage, snapshotTarget, uploadTexture, type BadgeStage } from './stage';
import { RELIEF_PX, TEXTURE_PX, largePicturePx } from './frame';
import {
  SMALL_PX, badge3dLook, badgeTiming, badgeWarn, fileUri, finishSnapshot, noteDraw, nextSnapshotJob, onSnapshotWork, pruneSnapshots,
  type BadgePictures, type SnapshotJob,
} from './snapshots';

// Drawn at twice the large picture and scaled down, for edges as smooth as the
// live GLView's multisampling, which a picture's target can't have (stage.ts)
const SUPERSAMPLE = 2;
// Between pictures drawn ahead, which nobody is waiting on
const AHEAD_GAP_MS = 300;

// A face captured before its art drew is a blank PNG of a few KB; a drawn one,
// all gradients, is well over a hundred
const MIN_FACE_BYTES = 20_000;
const CAPTURE_TRIES = 5;
const CAPTURE_RETRY_MS = 150;

function captureIsEmpty(uri: string): boolean {
  try {
    return (new File(fileUri(uri)).size ?? 0) < MIN_FACE_BYTES;
  } catch {
    return false;
  }
}

/**
 * Draws each badge asked for, face up and at rest, and saves it as a picture
 * (see snapshots.ts). Its 3D context is headless: no view, which Android
 * wouldn't give a surface to off screen. Only the art it captures is mounted,
 * off screen. Mounted once, by BadgeSnapshotHost, the first time a badge asks.
 */
export default function SnapshotRenderer() {
  const [job, setJob] = useState<SnapshotJob | null>(null);
  const gl = useRef<{ context: ExpoWebGLRenderingContext; stage: BadgeStage; largePx: number } | null>(null);
  const busy = useRef(false);
  const frontRef = useRef<View>(null);
  const reliefRef = useRef<View>(null);

  const pump = () => {
    if (busy.current || !gl.current) return;
    const next = nextSnapshotJob();
    if (!next) return;
    busy.current = true;
    setJob(next);
  };
  const pumpRef = useRef(pump);
  pumpRef.current = pump;

  useEffect(() => {
    let live = true;
    pruneSnapshots();
    GLView.createContextAsync()
      .then(context => {
        if (!live) {
          GLView.destroyContextAsync(context);
          return;
        }
        const largePx = largePicturePx();
        const drawPx = largePx * SUPERSAMPLE;
        gl.current = { context, stage: createStage(context, drawPx, drawPx), largePx };
        pumpRef.current();
      })
      .catch(e => badgeWarn('no GL for pictures', e));
    const off = onSnapshotWork(() => pumpRef.current());
    return () => {
      live = false;
      off();
      const g = gl.current;
      gl.current = null;
      if (!g) return;
      g.stage.dispose();
      GLView.destroyContextAsync(g.context);
    };
  }, []);

  useEffect(() => {
    if (!job) return;
    let live = true;
    const run = async () => {
      let drawn: BadgePictures | null = null;
      try {
        drawn = await draw(job);
      } catch (e) {
        badgeWarn(`picture not drawn for ${job.name}`, e);
      }
      await finishSnapshot(job.name, drawn);
      if (!live) return;
      busy.current = false;
      setJob(null);
      pumpRef.current();
    };
    // Two frames for the art to mount and draw before it's captured
    let frame = 0;
    const start = () => { frame = requestAnimationFrame(() => { frame = requestAnimationFrame(run); }); };
    // Nobody's waiting on a picture drawn ahead: only once the app is idle,
    // and spaced out, as the capture runs on the UI thread
    let gap: ReturnType<typeof setTimeout> | undefined;
    const idle = job.priority === 'ahead'
      ? InteractionManager.runAfterInteractions(() => { gap = setTimeout(start, AHEAD_GAP_MS); })
      : null;
    if (!idle) start();
    return () => {
      live = false;
      idle?.cancel();
      clearTimeout(gap);
      cancelAnimationFrame(frame);
    };
  }, [job]);

  const draw = async (j: SnapshotJob): Promise<BadgePictures | null> => {
    const g = gl.current;
    if (!g) return null;
    const opts = (px: number) => ({ format: 'png' as const, result: 'tmpfile' as const, width: px, height: px });
    const capture = () => Promise.all([captureRef(frontRef, opts(TEXTURE_PX)), captureRef(reliefRef, opts(RELIEF_PX))]);
    const steps: [string, number][] = [];
    let from = performance.now();
    const step = (name: string) => { steps.push([name, performance.now() - from]); from = performance.now(); };
    let [face, relief] = await capture();
    // With the screen busy (a list of badges mounting) the art can still be
    // undrawn two frames on: captured, it's empty, and the picture was bare metal
    let retries = 0;
    for (let tries = 0; captureIsEmpty(face); tries++) {
      releaseCapture(face);
      releaseCapture(relief);
      if (tries === CAPTURE_TRIES) {
        badgeWarn(`art never drew for ${j.name}, after ${CAPTURE_TRIES} retries`);
        return null;
      }
      await new Promise(resolve => setTimeout(resolve, CAPTURE_RETRY_MS));
      [face, relief] = await capture();
      retries = tries + 1;
    }
    if (retries) badgeWarn(`${j.name}: art captured blank ${retries} time${retries > 1 ? 's' : ''} first`);
    step(retries ? `capture (${retries} retries)` : 'capture');
    const { context, largePx, stage: { renderer, scene, camera, room } } = g;
    const drawPx = largePx * SUPERSAMPLE;
    const look = badge3dLook(j.spec);
    const badge = buildBadge(look.shape, look.metal, look.crown);
    step('shape');
    // The captures are kept (snapshots.ts): the live badge paints its front from them
    const faceTex = uploadTexture(context, face);
    const reliefTex = uploadTexture(context, relief);
    step('upload');
    // Made for each picture and let go after: held, it was ~50 MB of GPU memory all session
    const target = snapshotTarget(drawPx);
    let drawn: string | null = null;
    try {
      // The back is never seen face up: it takes the front's pictures
      badge.setFaces(faceTex.texture, faceTex.texture, reliefTex.texture, reliefTex.texture);
      if (room) badge.setEnvironment(room);
      // At rest and the phone level: the glint is parked off the face
      badge.setTurn(0);
      scene.add(badge.group);
      // The raw texture binds above went round three's state cache
      renderer.resetState();
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      // Hands the drawing to the GL thread without waiting on it. The snapshot
      // only runs work already handed over, and the drawing sat queued (the
      // picture came out bare metal); a pixel read fixed that but held JS
      // until the GPU was done, ~240ms a picture, stuttering whatever was
      // animating. Queued after it on the same thread, the snapshot's own
      // read waits for the drawing there instead
      context.endFrameEXP();
      step('draw');
      const framebuffer = (renderer.properties.get(target) as { __webglFramebuffer?: WebGLFramebuffer }).__webglFramebuffer;
      const snap = await GLView.takeSnapshotAsync(context, {
        framebuffer, rect: { x: 0, y: 0, width: drawPx, height: drawPx }, format: 'png',
      });
      if (typeof snap.uri === 'string') drawn = fileUri(snap.uri);
      step('save');
    } finally {
      renderer.setRenderTarget(null);
      target.dispose();
      scene.remove(badge.group);
      badge.dispose();
      faceTex.release();
      reliefTex.release();
      renderer.resetState();
    }
    if (!drawn) {
      releaseCapture(face);
      releaseCapture(relief);
      return null;
    }
    // Both scaled down from the drawing, not drawn at size: their edges come out smooth
    const scaled = (px: number) => ImageManipulator.manipulateAsync(
      drawn!, [{ resize: { width: px, height: px } }], { format: ImageManipulator.SaveFormat.PNG },
    );
    const [large, small] = await Promise.all([scaled(largePx), scaled(SMALL_PX)]);
    step('scale');
    badgeTiming(`picture ${j.name}`, steps);
    try { new File(drawn).delete(); } catch { /* a temporary file: cleared with the cache */ }
    noteDraw(j.name, retries);
    return { large: fileUri(large.uri), small: fileUri(small.uri), face: fileUri(face), relief: fileUri(relief) };
  };

  const texturePts = TEXTURE_PX / PixelRatio.get();
  const reliefPts = RELIEF_PX / PixelRatio.get();

  return (
    <View style={styles.offscreen} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {job && (
        // Keyed: each badge's art mounts fresh rather than as the last one's, redrawn
        <React.Fragment key={job.name}>
          <View ref={frontRef} collapsable={false} style={{ width: texturePts, height: texturePts }}>
            <AchievementBadge {...job.spec} size={texturePts} />
          </View>
          <View ref={reliefRef} collapsable={false} style={{ width: reliefPts, height: reliefPts }}>
            <AchievementBadge {...job.spec} size={reliefPts} relief />
          </View>
        </React.Fragment>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  offscreen: { position: 'absolute', left: -9999, top: -9999 },
});
