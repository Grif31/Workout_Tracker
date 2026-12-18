/**
 * Lays a badge's key band out as separate blocks instead of a dashed stroke.
 * A dash pattern runs on round the outline regardless of its shape, so blocks
 * folded over corners (a bent diamond at each notch of the plate) and the
 * last one, where the pattern met its start, came out a different length.
 * Here each stretch between corners gets a whole number of evenly spaced
 * straight blocks, and each corner a round stud.
 */

type Pt = [number, number];

/** Blocks and corner studs as one path to fill. One path, so a gradient
 * sized to its bounding box spans the whole band: a path of one stud alone
 * has an empty box, and SVG draws nothing filled by such a gradient */
export type BandLayout = string;

// How far either side of a point the outline's turn is measured, in badge
// units: wide enough that a tight arc made of many short segments counts as
// one corner, as it reads
const TURN_SPAN = 3;
// A turn sharper than this over TURN_SPAN either side is a corner
const CORNER_DEG = 35;
// Spacing of the points the turn is measured at, in badge units
const SAMPLE_STEP = 0.25;

function parse(d: string): Pt[] {
  const nums = d.match(/-?\d*\.?\d+/g)?.map(Number) ?? [];
  const pts: Pt[] = [];
  for (let i = 0; i + 1 < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
  // A closing point that repeats the first would be a zero-length segment
  const [a, b] = [pts[0], pts[pts.length - 1]];
  if (pts.length > 1 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) pts.pop();
  return pts;
}

const fmt = (n: number) => (Math.round(n * 100) / 100).toString();

/**
 * Lays out the band path `d` (a closed polyline) with blocks `dash` long,
 * `width` wide and `gap` apart, and a stud `width` across at each corner
 */
export function layoutBand(d: string, dash: number, gap: number, width: number): BandLayout {
  const pts = parse(d);
  const n = pts.length;
  if (n < 3) return '';

  // Arc length at each vertex, round the closed loop
  const at: number[] = [0];
  for (let i = 1; i <= n; i++) {
    const [p, q] = [pts[i - 1], pts[i % n]];
    at.push(at[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  const total = at[n];

  const pointAt = (s: number): Pt => {
    const t = ((s % total) + total) % total;
    let i = 0;
    while (i < n - 1 && at[i + 1] < t) i++;
    const [p, q] = [pts[i], pts[(i + 1) % n]];
    const len = at[i + 1] - at[i] || 1;
    const f = (t - at[i]) / len;
    return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
  };

  // How sharply the outline turns at evenly spaced points along it. Sampled
  // by distance, not at the path's own vertices: a straight side is one long
  // segment, so the vertices either side of it are neighbours in the list and
  // grouped by index the corners at its two ends ran together
  const period = dash + gap;
  const samples = Math.ceil(total / SAMPLE_STEP);
  const step = total / samples;
  const turn = Array.from({ length: samples }, (_, k) => {
    const s = k * step;
    const [a, p, b] = [pointAt(s - TURN_SPAN), pointAt(s), pointAt(s + TURN_SPAN)];
    const din = Math.atan2(p[1] - a[1], p[0] - a[0]);
    const dout = Math.atan2(b[1] - p[1], b[0] - p[0]);
    let diff = Math.abs(dout - din) * (180 / Math.PI);
    if (diff > 180) diff = 360 - diff;
    return diff;
  });

  // Each run of sharp samples is one corner, studded at its middle weighted
  // by how sharply each turns: on a rounded corner's centre line, the same on
  // mirrored corners
  const corners: number[] = [];
  const sharp = (k: number) => turn[((k % samples) + samples) % samples] >= CORNER_DEG;
  let first = 0;
  while (first < samples && sharp(first)) first++;
  if (first < samples) {
    for (let k = first; k < first + samples; k++) {
      if (!sharp(k) || sharp(k - 1)) continue;
      let weight = 0;
      let sum = 0;
      for (let j = k; sharp(j) && j < k + samples; j++) {
        const t = turn[j % samples];
        weight += t;
        sum += j * step * t;
      }
      corners.push((sum / weight) % total);
    }
    corners.sort((x, y) => x - y);
  }
  // Corners closer than a block's spacing are one corner
  const merged: number[] = [];
  for (const s of corners) {
    if (merged.length && s - merged[merged.length - 1] < period) {
      merged[merged.length - 1] = (merged[merged.length - 1] + s) / 2;
    } else merged.push(s);
  }
  if (merged.length > 1 && merged[0] + total - merged[merged.length - 1] < period) {
    merged[0] = ((merged[0] + merged[merged.length - 1] + total) / 2) % total;
    merged.pop();
  }

  const centres: number[] = [];
  if (merged.length === 0) {
    const count = Math.max(3, Math.round(total / period));
    for (let j = 0; j < count; j++) centres.push((total * j) / count);
  } else {
    for (let c = 0; c < merged.length; c++) {
      const from = merged[c];
      const to = c + 1 < merged.length ? merged[c + 1] : merged[0] + total;
      const span = to - from;
      // Blocks between two studs, the studs counting as places in the row
      const count = Math.max(0, Math.round(span / period) - 1);
      for (let j = 1; j <= count; j++) centres.push(from + (span * j) / (count + 1));
    }
  }

  const half = width / 2;
  const blocks = centres.map(s => {
    // Straight from end to end, so a block on a curve doesn't bend
    const [a, b] = [pointAt(s - dash / 2), pointAt(s + dash / 2)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, ny] = [(-(b[1] - a[1]) / len) * half, ((b[0] - a[0]) / len) * half];
    return `M${fmt(a[0] + nx)} ${fmt(a[1] + ny)} L${fmt(b[0] + nx)} ${fmt(b[1] + ny)} `
      + `L${fmt(b[0] - nx)} ${fmt(b[1] - ny)} L${fmt(a[0] - nx)} ${fmt(a[1] - ny)} Z`;
  });
  const studs = merged.map(s => {
    const [x, y] = pointAt(s);
    const r = fmt(half);
    return `M${fmt(x - half)} ${fmt(y)} a${r} ${r} 0 1 0 ${fmt(width)} 0 a${r} ${r} 0 1 0 ${fmt(-width)} 0 Z`;
  });
  return [...blocks, ...studs].join(' ');
}

const cache = new Map<string, BandLayout>();

/** layoutBand, worked out once per outline and pattern: the art never changes */
export function bandLayout(key: string, d: string, dash: number, gap: number, width: number): BandLayout {
  const id = `${key}|${dash}|${gap}|${width}`;
  let hit = cache.get(id);
  if (hit === undefined) {
    hit = layoutBand(d, dash, gap, width);
    cache.set(id, hit);
  }
  return hit;
}

/** "3 1.5" -> [3, 1.5]; null for a solid band */
export function parseDash(pattern: string): [number, number] | null {
  if (pattern === 'none') return null;
  const [dash, gap] = pattern.split(/[ ,]+/).map(Number);
  return dash > 0 && gap > 0 ? [dash, gap] : null;
}
