import React, { useEffect, useRef, useState } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import * as ImageManipulator from 'expo-image-manipulator';
import * as THREE from 'three';
import AchievementBadge from '../AchievementBadge';
import { buildBadge } from './scene';
import { createStage, uploadTexture, type BadgeStage } from './stage';
import { PAD } from './frame';
import {
  LARGE_PX, SMALL_PX, badge3dLook, finishSnapshot, nextSnapshotJob, onSnapshotWork, pruneSnapshots,
  type BadgePictures, type SnapshotJob,
} from './snapshots';

// The face picture the badge is painted with: the face fills LARGE_PX less
// its padding, so it's drawn about 1:1
const TEXTURE_PX = Math.round(LARGE_PX / (1 + 2 * PAD) / 32) * 32;
const RELIEF_PX = 320;

const fileUri = (uri: string) => (uri.startsWith('/') ? `file://${uri}` : uri);

/**
 * Draws each badge asked for, face up and at rest, and saves it as a picture
 * (see snapshots.ts). Its 3D context is headless: no view, which Android
 * wouldn't give a surface to off screen. Only the art it captures is mounted,
 * off screen. Mounted once, by BadgeSnapshotHost, the first time a badge asks.
 */
export default function SnapshotRenderer() {
  const [job, setJob] = useState<SnapshotJob | null>(null);
  const gl = useRef<{ context: ExpoWebGLRenderingContext; stage: BadgeStage; target: THREE.WebGLRenderTarget } | null>(null);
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
        // Antialiased as the live GLView is: without, the picture's edges were
        // rougher and the handover to the live badge showed. three resolves
        // the samples into the framebuffer read below as it finishes a render
        const target = new THREE.WebGLRenderTarget(LARGE_PX, LARGE_PX, { samples: 4 });
        // three tone maps only what's drawn to the screen (or an XR target):
        // flagged as one, the pictures get the live view's highlight roll-off
        (target as { isXRRenderTarget?: boolean }).isXRRenderTarget = true;
        gl.current = { context, stage: createStage(context, LARGE_PX, LARGE_PX), target };
        pumpRef.current();
      })
      .catch(e => console.warn('Badge3D: no GL for pictures', e));
    const off = onSnapshotWork(() => pumpRef.current());
    return () => {
      live = false;
      off();
      const g = gl.current;
      gl.current = null;
      if (!g) return;
      g.target.dispose();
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
        console.warn('Badge3D: picture not drawn', e);
      }
      await finishSnapshot(job.name, drawn);
      if (!live) return;
      busy.current = false;
      setJob(null);
      pumpRef.current();
    };
    // Two frames for the art to mount and draw before it's captured
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(run); });
    return () => { live = false; cancelAnimationFrame(frame); };
  }, [job]);

  const draw = async (j: SnapshotJob): Promise<BadgePictures | null> => {
    const g = gl.current;
    if (!g) return null;
    const opts = (px: number) => ({ format: 'png' as const, result: 'tmpfile' as const, width: px, height: px });
    const [face, relief] = await Promise.all([captureRef(frontRef, opts(TEXTURE_PX)), captureRef(reliefRef, opts(RELIEF_PX))]);
    const { context, target, stage: { renderer, scene, camera, room } } = g;
    const look = badge3dLook(j.spec);
    const badge = buildBadge(look.shape, look.metal, look.crown);
    // expo-gl reads each file as it's uploaded: the captures can go straight after
    const faceTex = uploadTexture(context, face);
    const reliefTex = uploadTexture(context, relief);
    releaseCapture(face);
    releaseCapture(relief);
    let large: string | null = null;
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
      const framebuffer = (renderer.properties.get(target) as { __webglFramebuffer?: WebGLFramebuffer }).__webglFramebuffer;
      const snap = await GLView.takeSnapshotAsync(context, {
        framebuffer, rect: { x: 0, y: 0, width: LARGE_PX, height: LARGE_PX }, format: 'png',
      });
      if (typeof snap.uri === 'string') large = fileUri(snap.uri);
    } finally {
      renderer.setRenderTarget(null);
      scene.remove(badge.group);
      badge.dispose();
      faceTex.release();
      reliefTex.release();
      renderer.resetState();
    }
    if (!large) return null;
    // Scaled down from the large picture, not drawn small: its edges come out smooth
    const small = await ImageManipulator.manipulateAsync(
      large, [{ resize: { width: SMALL_PX, height: SMALL_PX } }], { format: ImageManipulator.SaveFormat.PNG },
    );
    return { large, small: fileUri(small.uri) };
  };

  const texturePts = TEXTURE_PX / PixelRatio.get();
  const reliefPts = RELIEF_PX / PixelRatio.get();

  return (
    <View style={styles.offscreen} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {job && (
        <>
          <View ref={frontRef} collapsable={false} style={{ width: texturePts, height: texturePts }}>
            <AchievementBadge {...job.spec} size={texturePts} />
          </View>
          <View ref={reliefRef} collapsable={false} style={{ width: reliefPts, height: reliefPts }}>
            <AchievementBadge {...job.spec} size={reliefPts} relief />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  offscreen: { position: 'absolute', left: -9999, top: -9999 },
});
