import { useEffect, useMemo, useState } from 'react';
import { Directory, File, Paths } from 'expo-file-system';
import { UNFOUND_HIDDEN, badgeLook } from '../../../constants/achievements';
import type { BadgeArtKey, BadgeMetal } from '../../../constants/badgeArt';

/**
 * Saved pictures of the 3D badge, face up and at rest, so lists and grids
 * show it lit without running a 3D view each. SnapshotRenderer draws them,
 * one at a time, as badges ask for them; they're kept in the cache folder.
 */

// Bump when the 3D badge's look changes: older pictures are then never shown,
// and the renderer deletes them
export const SNAPSHOT_VERSION = 6;
const PREFIX = `v${SNAPSHOT_VERSION}_`;

/** The pictures' sizes in pixels, padding included */
export const LARGE_PX = 1024;
// Enough for a 76pt tile at 3x: a list holding 80 decodes 80 of these, so
// they're kept small (768 square is 2.4 MB decoded, this 0.3)
export const SMALL_PX = 288;

/** What decides a badge's picture: AchievementBadge's props, less its size */
export interface BadgeSpec {
  badgeKey?: string;
  threshold?: number;
  weightUnit?: string;
  locked?: boolean;
}

/** A badge's two saved pictures: the detail card's and the lists' */
export interface BadgePictures {
  large: string;
  small: string;
}

export interface SnapshotJob {
  name: string;
  spec: BadgeSpec;
}

/** The 3D badge's outline, metal and whether it wears the olive crown */
export function badge3dLook(spec: BadgeSpec): { shape: BadgeArtKey; metal: BadgeMetal; crown: boolean } {
  if (!spec.badgeKey) return { shape: UNFOUND_HIDDEN, metal: 'locked', crown: false };
  const look = badgeLook(spec.badgeKey, { threshold: spec.threshold, weightUnit: spec.weightUnit, locked: spec.locked });
  return { shape: look.art, metal: look.metal, crown: !!look.top && look.metal === 'marble' };
}

/** The pictures' shared name: one per look, safe in a file name */
export function snapshotName(spec: BadgeSpec): string {
  const parts = [spec.badgeKey ?? 'unfound', spec.threshold ?? '', spec.weightUnit ?? '', spec.locked ? 'locked' : 'earned'];
  return `${PREFIX}${parts.join('_').replace(/[^A-Za-z0-9_.-]/g, '-')}`;
}

const fileNames = (name: string) => ({ large: `${name}.png`, small: `${name}.small.png` });

const saved = new Map<string, BadgePictures>();
const asked = new Set<string>();
const queue: SnapshotJob[] = [];
const waiting = new Map<string, Set<(pictures: BadgePictures) => void>>();
let onWork: (() => void) | null = null;
let holds = 0;

function folder(): Directory {
  return new Directory(Paths.cache, 'badge3d');
}

/** The saved pictures, if there are any */
export function snapshotUri(spec: BadgeSpec): BadgePictures | null {
  const name = snapshotName(spec);
  const known = saved.get(name);
  if (known) return known;
  if (asked.has(name)) return null;
  try {
    const files = fileNames(name);
    const large = new File(folder(), files.large);
    const small = new File(folder(), files.small);
    if (large.exists && small.exists) {
      const pictures = { large: large.uri, small: small.uri };
      saved.set(name, pictures);
      return pictures;
    }
  } catch { /* no pictures: they're drawn */ }
  return null;
}

/**
 * Ask for a badge's pictures: queued once, drawn when the renderer gets to
 * them. `urgent` puts them first, ahead of ones asked for earlier.
 */
export function requestSnapshot(spec: BadgeSpec, urgent = false): void {
  const name = snapshotName(spec);
  if (snapshotUri(spec)) return;
  if (asked.has(name)) {
    const at = queue.findIndex(j => j.name === name);
    if (urgent && at > 0) queue.unshift(...queue.splice(at, 1));
    return;
  }
  asked.add(name);
  if (urgent) queue.unshift({ name, spec });
  else queue.push({ name, spec });
  onWork?.();
}

/** The next pictures to draw, or none while anything holds the renderer */
export function nextSnapshotJob(): SnapshotJob | undefined {
  return holds ? undefined : queue.shift();
}

/**
 * Hold off drawing, while the screen is busy (a list scrolling, a badge open):
 * drawing captures the art on the UI thread. Returns the release.
 */
export function holdSnapshots(): () => void {
  holds += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds -= 1;
    if (!holds && queue.length) onWork?.();
  };
}

/** The renderer listening for asks; returns its unsubscribe */
export function onSnapshotWork(listener: () => void): () => void {
  onWork = listener;
  if (queue.length) listener();
  return () => { if (onWork === listener) onWork = null; };
}

/**
 * Keep drawn pictures, from the temporary files they were drawn to. Null when
 * they couldn't be drawn: the badge stays flat until the app next starts.
 */
export async function finishSnapshot(name: string, drawn: BadgePictures | null): Promise<void> {
  if (!drawn) return;
  try {
    const dir = folder();
    dir.create({ intermediates: true, idempotent: true });
    const files = fileNames(name);
    const keep = async (from: string, to: string) => {
      const dest = new File(dir, to);
      if (dest.exists) dest.delete();
      await new File(from).move(dest);
      return dest.uri;
    };
    const pictures = { large: await keep(drawn.large, files.large), small: await keep(drawn.small, files.small) };
    saved.set(name, pictures);
    waiting.get(name)?.forEach(fn => fn(pictures));
    waiting.delete(name);
  } catch (e) {
    console.warn('Badge3D: picture not saved', e);
  }
}

/** Delete pictures an older version of the badge drew */
export function pruneSnapshots(): void {
  try {
    const dir = folder();
    if (!dir.exists) return;
    for (const entry of dir.list()) {
      if (!entry.name.startsWith(PREFIX)) entry.delete();
    }
  } catch { /* left for next time */ }
}

/**
 * The badge's saved pictures, asked for if there aren't any yet: null until
 * they're drawn, or with no spec. `urgent` puts them first in line.
 */
export function useBadgeSnapshot(spec: BadgeSpec | null, urgent = false): BadgePictures | null {
  const name = spec && snapshotName(spec);
  const [pictures, setPictures] = useState(() => (spec ? snapshotUri(spec) : null));
  useEffect(() => {
    const now = spec ? snapshotUri(spec) : null;
    setPictures(now);
    if (!spec || !name || now) return;
    const listeners = waiting.get(name) ?? new Set();
    waiting.set(name, listeners);
    listeners.add(setPictures);
    requestSnapshot(spec, urgent);
    return () => { listeners.delete(setPictures); };
    // The name stands for the spec
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);
  return pictures;
}

/**
 * Scroll view props that hold the renderer while a list moves, so drawing
 * never competes with scrolling: from the finger down until it comes to rest.
 */
export function useHoldSnapshotsWhileScrolling() {
  const hold = useMemo(() => {
    let release: (() => void) | null = null;
    let settle: ReturnType<typeof setTimeout> | null = null;
    const stop = () => {
      if (settle) clearTimeout(settle);
      settle = null;
      release?.();
      release = null;
    };
    return {
      stop,
      props: {
        onScrollBeginDrag: () => {
          if (settle) clearTimeout(settle);
          if (!release) release = holdSnapshots();
        },
        // Lifted with no fling: momentum events never come
        onScrollEndDrag: () => { settle = setTimeout(stop, 150); },
        onMomentumScrollBegin: () => { if (settle) clearTimeout(settle); },
        onMomentumScrollEnd: stop,
      },
    };
  }, []);
  // Left mid-scroll: never leave the renderer held
  useEffect(() => hold.stop, [hold]);
  return hold.props;
}

/** Forget everything in memory (tests) */
export function resetSnapshotsForTest(): void {
  saved.clear();
  asked.clear();
  queue.length = 0;
  waiting.clear();
  onWork = null;
  holds = 0;
}
