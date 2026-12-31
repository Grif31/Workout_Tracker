import { useEffect, useMemo, useState } from 'react';
import { Directory, File, Paths } from 'expo-file-system';
import { UNFOUND_HIDDEN, badgeLook } from '../../../constants/achievements';
import type { BadgeArtKey, BadgeMetal } from '../../../constants/badgeArt';
import type { AchievementsData } from '../../../utils/achievements';

/**
 * Saved pictures of the 3D badge, face up and at rest, so lists and grids
 * show it lit without running a 3D view each. SnapshotRenderer draws them,
 * one at a time, as badges ask for them; they're kept in the cache folder.
 */

// Bump when the 3D badge's look changes: older pictures are then never shown,
// and the renderer deletes them
export const SNAPSHOT_VERSION = 12;
const PREFIX = `v${SNAPSHOT_VERSION}_`;

/** The lists' picture size in pixels, padding included (the large one's is frame.ts's largePicturePx) */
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

/**
 * A badge's saved pictures: the detail card's and the lists'. And the front's
 * art they were painted with, kept so the live badge paints its front from the
 * same files: captured again, the faces could differ by a pixel at the handover
 */
export interface BadgePictures {
  large: string;
  small: string;
  /** AchievementBadge at TEXTURE_PX, and in relief at RELIEF_PX (frame.ts) */
  face: string;
  relief: string;
}

/**
 * Who's waiting on a picture: a badge opened (`urgent`), one on screen
 * (`shown`), or nobody yet: drawn ahead (`ahead`), so it's there the first
 * time a list shows it. Drawn in that order.
 */
export type SnapshotPriority = 'urgent' | 'shown' | 'ahead';
const RANK: Record<SnapshotPriority, number> = { urgent: 0, shown: 1, ahead: 2 };

export interface SnapshotJob {
  name: string;
  spec: BadgeSpec;
  priority: SnapshotPriority;
}

/** The 3D badge's outline, metal and whether it wears the olive crown */
export function badge3dLook(spec: BadgeSpec): { shape: BadgeArtKey; metal: BadgeMetal; crown: boolean } {
  if (!spec.badgeKey) return { shape: UNFOUND_HIDDEN, metal: 'locked', crown: false };
  const look = badgeLook(spec.badgeKey, { threshold: spec.threshold, weightUnit: spec.weightUnit, locked: spec.locked });
  return { shape: look.art, metal: look.metal, crown: !!look.top && look.metal === 'marble' };
}

/**
 * The pictures' shared name: one per look, safe in a file name. Named by
 * what's drawn, not the props asked with: screens pass the same badge with
 * and without a weight unit or threshold it doesn't use, and each spelling
 * was drawn and kept again
 */
export function snapshotName(spec: BadgeSpec): string {
  const look = spec.badgeKey
    ? badgeLook(spec.badgeKey, { threshold: spec.threshold, weightUnit: spec.weightUnit, locked: spec.locked })
    : { art: UNFOUND_HIDDEN, metal: 'locked', stamp: '', top: false, label: undefined, plates: undefined };
  const parts = [look.art, look.metal, look.stamp, look.label ?? '', look.plates ?? '', look.top ? 'top' : ''];
  return `${PREFIX}${parts.join('_').replace(/[^A-Za-z0-9_.-]/g, '-')}`;
}

const fileNames = (name: string): BadgePictures => ({
  large: `${name}.png`, small: `${name}.small.png`, face: `${name}.face.png`, relief: `${name}.relief.png`,
});
const KINDS = ['large', 'small', 'face', 'relief'] as const;

const saved = new Map<string, BadgePictures>();
const asked = new Set<string>();
const queue: SnapshotJob[] = [];
const waiting = new Map<string, Set<(pictures: BadgePictures) => void>>();
let onWork: (() => void) | null = null;
let holds = 0;

/** view-shot's captures are bare paths on iOS; the file API wants a file:// URI */
export const fileUri = (uri: string) => (uri.startsWith('/') ? `file://${uri}` : uri);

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
    const found = KINDS.map(kind => new File(folder(), files[kind]));
    if (found.every(f => f.exists)) {
      const [large, small, face, relief] = found.map(f => f.uri);
      const pictures = { large, small, face, relief };
      saved.set(name, pictures);
      return pictures;
    }
  } catch { /* no pictures: they're drawn */ }
  return null;
}

/** In line behind everything asked for as soon or sooner; an urgent one goes first */
function enqueue(job: SnapshotJob): void {
  if (job.priority === 'urgent') {
    queue.unshift(job);
    return;
  }
  const at = queue.findIndex(j => RANK[j.priority] > RANK[job.priority]);
  if (at < 0) queue.push(job);
  else queue.splice(at, 0, job);
}

/**
 * Ask for a badge's pictures: queued once, drawn when the renderer gets to
 * them, sooner the more is waiting on them (SnapshotPriority). Asked for again
 * more urgently, they move up.
 */
export function requestSnapshot(spec: BadgeSpec, priority: SnapshotPriority = 'shown'): void {
  const name = snapshotName(spec);
  if (snapshotUri(spec)) return;
  if (asked.has(name)) {
    const at = queue.findIndex(j => j.name === name);
    if (at < 0) return;
    const job = queue[at];
    if (priority !== 'urgent' && RANK[priority] >= RANK[job.priority]) return;
    queue.splice(at, 1);
    enqueue({ ...job, priority });
    return;
  }
  asked.add(name);
  enqueue({ name, spec, priority });
  onWork?.();
}

/** Every badge the Trophy Hall can show, as it shows them: each earned or locked rung, feat and hidden badge */
export function trophyHallSpecs(data: AchievementsData): BadgeSpec[] {
  const weightUnit = data.weight_unit;
  const specs: BadgeSpec[] = [];
  for (const track of data.tracks) {
    // "Still to discover" shows a track not trained yet as its first badge, locked
    if (!track.visible) specs.push({ badgeKey: `${track.track}_1`, locked: true });
    for (const b of track.badges) specs.push({ badgeKey: b.key, threshold: b.threshold, weightUnit, locked: !b.earned });
  }
  for (const f of data.feats) specs.push({ badgeKey: f.key, weightUnit, locked: !f.earned });
  for (const h of data.hidden) if (h.earned) specs.push({ badgeKey: h.key, weightUnit });
  if (data.hidden_remaining > 0) specs.push({});
  return specs;
}

/**
 * Every badge the Trophy Hall can show, drawn ahead while the app is idle:
 * a list shows a badge flat until its picture exists, and never swaps one in
 * while it's on screen (LitBadge), so pictures drawn ahead are the ones a
 * list ever shows in 3D the first time.
 */
export function drawBadgesAhead(data: AchievementsData): void {
  for (const spec of trophyHallSpecs(data)) requestSnapshot(spec, 'ahead');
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
 * they couldn't be drawn: the badge stays flat, and asks again when next shown.
 */
export async function finishSnapshot(name: string, drawn: BadgePictures | null): Promise<void> {
  if (!drawn) {
    // Asked for again the next time a badge showing it mounts
    asked.delete(name);
    return;
  }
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
    const [large, small, face, relief] = await Promise.all(KINDS.map(kind => keep(drawn[kind], files[kind])));
    const pictures = { large, small, face, relief };
    saved.set(name, pictures);
    waiting.get(name)?.forEach(fn => fn(pictures));
    waiting.delete(name);
  } catch (e) {
    badgeWarn('picture not saved', e);
  }
}

// ── The back's art, for the live badge ──

/**
 * The back's art, saved: the live badge captured it on every open, and
 * the capture holds the UI thread (about 160ms on an iPhone). Keyed by what's
 * written on it, so a back whose words change (progress so far) is captured
 * again; the oldest are let go past BACK_KEEP.
 */
export interface BackArt { face: string; relief: string }
const BACK_KEEP = 60;
const savedBacks = new Map<string, BackArt>();

/** FNV-1a: a short, stable file name for what's on the back */
function backName(key: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${PREFIX}back_${(h >>> 0).toString(36)}_${key.length.toString(36)}`;
}

export function savedBackArt(key: string): BackArt | null {
  const name = backName(key);
  const known = savedBacks.get(name);
  if (known) return known;
  try {
    const face = new File(folder(), `${name}.png`);
    const relief = new File(folder(), `${name}.relief.png`);
    if (face.exists && relief.exists) {
      const art = { face: face.uri, relief: relief.uri };
      savedBacks.set(name, art);
      return art;
    }
  } catch { /* none: it's captured */ }
  return null;
}

/** Moves the captured back art into the cache; null if it couldn't be kept (the captures are left where they were) */
export async function keepBackArt(key: string, captured: BackArt): Promise<BackArt | null> {
  const name = backName(key);
  try {
    const dir = folder();
    dir.create({ intermediates: true, idempotent: true });
    const face = new File(dir, `${name}.png`);
    const relief = new File(dir, `${name}.relief.png`);
    if (face.exists) face.delete();
    if (relief.exists) relief.delete();
    await new File(fileUri(captured.face)).move(face);
    await new File(fileUri(captured.relief)).move(relief);
    const art = { face: face.uri, relief: relief.uri };
    savedBacks.set(name, art);
    pruneBacks(dir);
    return art;
  } catch (e) {
    badgeWarn('back art not saved', e);
    return null;
  }
}

function pruneBacks(dir: Directory): void {
  const backs = dir.list()
    .filter((f): f is File => f instanceof File && f.name.startsWith(`${PREFIX}back_`) && !f.name.endsWith('.relief.png'))
    .sort((a, b) => (b.modificationTime ?? 0) - (a.modificationTime ?? 0));
  for (const face of backs.slice(BACK_KEEP)) {
    const name = face.name.slice(0, -'.png'.length);
    for (const [k, v] of savedBacks) if (v.face === face.uri) savedBacks.delete(k);
    face.delete();
    const relief = new File(dir, `${name}.relief.png`);
    if (relief.exists) relief.delete();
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
    requestSnapshot(spec, urgent ? 'urgent' : 'shown');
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

// ── For the badge debug screen (dev builds): what went wrong, and starting over ──

export interface BadgeLogEntry { at: number; message: string }
const LOG_SIZE = 40;
const log: BadgeLogEntry[] = [];
const logListeners = new Set<() => void>();
/** When each picture was drawn this session, and how many captures came out blank first */
const draws = new Map<string, { at: number; retries: number }>();

/**
 * A badge warning: to the console as before, and kept for the debug screen,
 * so a problem on the phone shows without the dev server's log
 */
export function badgeWarn(message: string, error?: unknown): void {
  console.warn(`Badge3D: ${message}`, ...(error === undefined ? [] : [error]));
  const detail = error instanceof Error ? error.message : error === undefined ? '' : String(error);
  keep(detail ? `${message}: ${detail}` : message);
}

/**
 * How long a badge took, step by step, in dev builds: a log line, not a
 * warning, so opening a badge doesn't raise a yellow box
 */
export function badgeTiming(what: string, steps: [string, number][]): void {
  if (!__DEV__) return;
  const message = `${what}: ${steps.map(([step, ms]) => `${step} ${Math.round(ms)}ms`).join(' · ')}`;
  console.log(`Badge3D: ${message}`);
  keep(message);
}

function keep(message: string): void {
  log.unshift({ at: Date.now(), message });
  log.length = Math.min(log.length, LOG_SIZE);
  logListeners.forEach(fn => fn());
}

export function badgeLog(): readonly BadgeLogEntry[] {
  return log;
}

export function onBadgeLog(listener: () => void): () => void {
  logListeners.add(listener);
  return () => { logListeners.delete(listener); };
}

/** The renderer noting a picture it drew */
export function noteDraw(name: string, retries: number): void {
  draws.set(name, { at: Date.now(), retries });
}

export function drawInfo(name: string): { at: number; retries: number } | undefined {
  return draws.get(name);
}

/** The saved files' sizes in bytes, or null for one that isn't there */
export function snapshotFileSizes(spec: BadgeSpec): Record<keyof BadgePictures, number | null> {
  const files = fileNames(snapshotName(spec));
  const out = {} as Record<keyof BadgePictures, number | null>;
  for (const kind of KINDS) {
    try {
      const f = new File(folder(), files[kind]);
      out[kind] = f.exists ? (f.size ?? null) : null;
    } catch {
      out[kind] = null;
    }
  }
  return out;
}

/** Delete a badge's pictures and forget them, so the next ask draws them again */
export function forgetSnapshot(spec: BadgeSpec): void {
  const name = snapshotName(spec);
  const files = fileNames(name);
  for (const kind of KINDS) {
    try {
      const f = new File(folder(), files[kind]);
      if (f.exists) f.delete();
    } catch { /* gone already */ }
  }
  saved.delete(name);
  asked.delete(name);
  draws.delete(name);
  const at = queue.findIndex(j => j.name === name);
  if (at >= 0) queue.splice(at, 1);
}

/** Delete every picture: the app as on its first run, or after the look changed */
export function forgetAllSnapshots(): void {
  try {
    const dir = folder();
    if (dir.exists) dir.delete();
  } catch { /* left for next time */ }
  saved.clear();
  savedBacks.clear();
  asked.clear();
  draws.clear();
  queue.length = 0;
}

/** Forget everything in memory (tests) */
export function resetSnapshotsForTest(): void {
  log.length = 0;
  draws.clear();
  saved.clear();
  asked.clear();
  queue.length = 0;
  waiting.clear();
  onWork = null;
  holds = 0;
}
