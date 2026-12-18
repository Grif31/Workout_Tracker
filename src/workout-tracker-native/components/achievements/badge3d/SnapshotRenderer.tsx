import React, { useEffect, useRef, useState } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { captureRef } from 'react-native-view-shot';
import AchievementBadge from '../AchievementBadge';
import { buildBadge } from './scene';
import { createStage, uploadTexture, type BadgeStage } from './stage';
import { badge3dLook, finishSnapshot, nextSnapshotJob, onSnapshotWork, pruneSnapshots, type SnapshotJob } from './snapshots';

// The saved picture, in pixels, padding included: sharp in a 100pt grid tile,
// and near enough in the 300pt detail card for the moment before its live badge
const SNAPSHOT_PX = 768;
// The face pictures the 3D badge is painted with: as the live view's
const TEXTURE_PX = 1024;
const RELIEF_PX = 320;
// Let the offscreen faces draw before they're captured
const CAPTURE_DELAY_MS = 120;

/**
 * One hidden 3D view that draws each badge asked for, face up and at rest,
 * and saves it as a picture (see snapshots.ts). Mounted once, by
 * BadgeSnapshotHost, the first time a badge asks.
 */
export default function SnapshotRenderer() {
  const [job, setJob] = useState<SnapshotJob | null>(null);
  const stage = useRef<{ context: ExpoWebGLRenderingContext; stage: BadgeStage } | null>(null);
  const busy = useRef(false);
  const frontRef = useRef<View>(null);
  const reliefRef = useRef<View>(null);

  const pump = () => {
    if (busy.current || !stage.current) return;
    const next = nextSnapshotJob();
    if (!next) return;
    busy.current = true;
    setJob(next);
  };
  const pumpRef = useRef(pump);
  pumpRef.current = pump;

  useEffect(() => {
    pruneSnapshots();
    const off = onSnapshotWork(() => pumpRef.current());
    return () => {
      off();
      stage.current?.stage.dispose();
      stage.current = null;
    };
  }, []);

  useEffect(() => {
    if (!job) return;
    let live = true;
    const timer = setTimeout(async () => {
      let drawn: string | null = null;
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
    }, CAPTURE_DELAY_MS);
    return () => { live = false; clearTimeout(timer); };
  }, [job]);

  const draw = async (j: SnapshotJob): Promise<string | null> => {
    const s = stage.current;
    if (!s) return null;
    const opts = (px: number) => ({ format: 'png' as const, result: 'tmpfile' as const, width: px, height: px });
    const [face, relief] = await Promise.all([captureRef(frontRef, opts(TEXTURE_PX)), captureRef(reliefRef, opts(RELIEF_PX))]);
    const { context, stage: { renderer, scene, camera, room } } = s;
    const look = badge3dLook(j.spec);
    const badge = buildBadge(look.shape, look.metal, look.crown);
    const faceTex = uploadTexture(context, face);
    const reliefTex = uploadTexture(context, relief);
    try {
      // The back is never seen face up: it takes the front's pictures
      badge.setFaces(faceTex.texture, faceTex.texture, reliefTex.texture, reliefTex.texture);
      if (room) badge.setEnvironment(room);
      // At rest and the phone level: the glint is parked off the face
      badge.setTurn(0, 0);
      scene.add(badge.group);
      // The raw texture binds above went round three's state cache
      renderer.resetState();
      renderer.render(scene, camera);
      const { uri } = await GLView.takeSnapshotAsync(context, { format: 'png' });
      return typeof uri === 'string' ? uri : null;
    } finally {
      scene.remove(badge.group);
      badge.dispose();
      faceTex.release();
      reliefTex.release();
      renderer.resetState();
    }
  };

  const onContextCreate = (context: ExpoWebGLRenderingContext) => {
    stage.current = { context, stage: createStage(context) };
    pumpRef.current();
  };

  const texturePts = TEXTURE_PX / PixelRatio.get();
  const reliefPts = RELIEF_PX / PixelRatio.get();
  const glPts = SNAPSHOT_PX / PixelRatio.get();

  return (
    <View style={styles.offscreen} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <GLView style={{ width: glPts, height: glPts }} onContextCreate={onContextCreate} />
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
