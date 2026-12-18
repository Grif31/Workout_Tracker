import { useEffect, useState } from 'react';
import { Directory, File, Paths } from 'expo-file-system';
import { UNFOUND_HIDDEN, badgeLook } from '../../../constants/achievements';
import type { BadgeArtKey, BadgeMetal } from '../../../constants/badgeArt';

/**
 * Saved pictures of the 3D badge, face up and at rest, so lists and grids
 * show it lit without running a 3D view each. BadgeSnapshotHost draws them,
 * one at a time, as badges ask for them; they're kept in the cache folder.
 */

// Bump when the 3D badge's look changes: older pictures are then never shown,
// and the host deletes them
export const SNAPSHOT_VERSION = 1;
const PREFIX = `v${SNAPSHOT_VERSION}_`;

/** What decides a badge's picture: AchievementBadge's props, less its size */
export interface BadgeSpec {
  badgeKey?: string;
  threshold?: number;
  weightUnit?: string;
  locked?: boolean;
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

/** The picture's file name: one per look, safe as a file name */
export function snapshotName(spec: BadgeSpec): string {
  const parts = [spec.badgeKey ?? 'unfound', spec.threshold ?? '', spec.weightUnit ?? '', spec.locked ? 'locked' : 'earned'];
  return `${PREFIX}${parts.join('_').replace(/[^A-Za-z0-9_.-]/g, '-')}.png`;
}

const saved = new Map<string, string>();
const asked = new Set<string>();
const queue: SnapshotJob[] = [];
const waiting = new Map<string, Set<(uri: string) => void>>();
let onWork: (() => void) | null = null;

function folder(): Directory {
  return new Directory(Paths.cache, 'badge3d');
}

/** The saved picture's URI, if there is one */
export function snapshotUri(spec: BadgeSpec): string | null {
  const name = snapshotName(spec);
  const known = saved.get(name);
  if (known) return known;
  if (asked.has(name)) return null;
  try {
    const file = new File(folder(), name);
    if (file.exists) {
      saved.set(name, file.uri);
      return file.uri;
    }
  } catch { /* no picture: it's drawn */ }
  return null;
}

/** Ask for a badge's picture: queued once, drawn when the host gets to it */
export function requestSnapshot(spec: BadgeSpec): void {
  const name = snapshotName(spec);
  if (asked.has(name) || snapshotUri(spec)) return;
  asked.add(name);
  queue.push({ name, spec });
  onWork?.();
}

/** The next picture to draw, oldest ask first */
export function nextSnapshotJob(): SnapshotJob | undefined {
  return queue.shift();
}

/** The host listening for asks; returns its unsubscribe */
export function onSnapshotWork(listener: () => void): () => void {
  onWork = listener;
  if (queue.length) listener();
  return () => { if (onWork === listener) onWork = null; };
}

/**
 * Keep a drawn picture, from the temporary file it was drawn to. Null when it
 * couldn't be drawn: the badge stays flat until the app next starts.
 */
export async function finishSnapshot(name: string, drawn: string | null): Promise<void> {
  if (!drawn) return;
  try {
    const dir = folder();
    dir.create({ intermediates: true, idempotent: true });
    const dest = new File(dir, name);
    if (dest.exists) dest.delete();
    await new File(drawn).move(dest);
    saved.set(name, dest.uri);
    waiting.get(name)?.forEach(fn => fn(dest.uri));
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

/** The badge's saved picture, asked for if there isn't one yet: null until it's drawn, or with no spec */
export function useBadgeSnapshot(spec: BadgeSpec | null): string | null {
  const name = spec && snapshotName(spec);
  const [uri, setUri] = useState(() => (spec ? snapshotUri(spec) : null));
  useEffect(() => {
    const now = spec ? snapshotUri(spec) : null;
    setUri(now);
    if (!spec || !name || now) return;
    const listeners = waiting.get(name) ?? new Set();
    waiting.set(name, listeners);
    listeners.add(setUri);
    requestSnapshot(spec);
    return () => { listeners.delete(setUri); };
    // The name stands for the spec
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);
  return uri;
}

/** Forget everything in memory (tests) */
export function resetSnapshotsForTest(): void {
  saved.clear();
  asked.clear();
  queue.length = 0;
  waiting.clear();
  onWork = null;
}
