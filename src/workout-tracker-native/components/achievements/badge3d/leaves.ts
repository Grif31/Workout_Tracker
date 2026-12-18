import * as THREE from 'three';
import { toScene } from './pathShapes';

// Each crown leaf is drawn base to tip along one curve and back along the
// other: "M base Q c1 tip Q c2 base Z". Leaves come in pairs off one base
const LEAF = /M(-?[\d.]+) (-?[\d.]+) Q(-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) Q(-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) Z/g;

// Rows from base to tip, and points across from one edge to the other
const ALONG = 12;
const ACROSS = 10;
// How far each face of a leaf domes out at its middle, in badge units
export const LEAF_DOME = 0.75;
// The fold down the middle: how deep, as a share of the dome, and how wide
const CREASE = 0.45;
const CREASE_WIDTH = 0.07;
// The tip lifting off the wreath and the edges cupping up, at most, in badge units
const CURL = 1.1;
const CUP = 0.35;
// Leaves a little lighter or darker than each other, at most this share
const SHADE_SPREAD = 0.14;
// The branch the leaves grow off
const STEM_RADIUS = 0.45;

const quad = (a: number, c: number, b: number, s: number) => (1 - s) * (1 - s) * a + 2 * (1 - s) * s * c + s * s * b;

/** The same every time for the same leaf, so a badge looks the same each time it's opened */
const jitter = (k: number, salt: number) => {
  const x = Math.sin(k * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

interface Leaf { base: [number, number]; c1: [number, number]; tip: [number, number]; c2: [number, number] }

function parseLeaves(d: string): Leaf[] {
  return [...d.matchAll(LEAF)].map(m => {
    const n = m.slice(1, 9).map(Number);
    return { base: [n[0], n[1]], c1: [n[2], n[3]], tip: [n[4], n[5]], c2: [n[6], n[7]] };
  });
}

/**
 * Every leaf of a crown as a solid that domes out on both faces, folded down
 * its middle and sharp at its edge, base and tip. Each curls and cups a little
 * differently and takes its own shade, so the wreath isn't stamped out. Carries
 * a colour per vertex: the material needs vertexColors.
 */
export function leafGeometry(d: string): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  parseLeaves(d).forEach((leaf, k) => {
    const curl = CURL * (0.4 + 0.6 * jitter(k, 1));
    const cup = CUP * (0.5 + 0.5 * jitter(k, 2));
    const shade = 1 + SHADE_SPREAD * (2 * jitter(k, 3) - 1);
    for (const side of [1, -1]) {
      const start = positions.length / 3;
      for (let i = 0; i <= ALONG; i++) {
        const s = i / ALONG;
        // One edge base to tip, and the other edge too (its curve runs tip to base)
        const e1 = toScene(quad(leaf.base[0], leaf.c1[0], leaf.tip[0], s), quad(leaf.base[1], leaf.c1[1], leaf.tip[1], s));
        const e2 = toScene(quad(leaf.tip[0], leaf.c2[0], leaf.base[0], 1 - s), quad(leaf.tip[1], leaf.c2[1], leaf.base[1], 1 - s));
        // Fuller toward the middle of its length, as a leaf is
        const swell = Math.sqrt(Math.sin(Math.PI * s));
        // The whole leaf bends: its tip lifts toward the viewer, its edges cup up
        const bend = curl * s * s;
        for (let j = 0; j <= ACROSS; j++) {
          const t = j / ACROSS;
          const fold = 1 - CREASE * Math.exp(-(((t - 0.5) / CREASE_WIDTH) ** 2));
          const thick = LEAF_DOME * swell * Math.sin(Math.PI * t) * fold;
          positions.push(
            e1[0] + (e2[0] - e1[0]) * t,
            e1[1] + (e2[1] - e1[1]) * t,
            bend + cup * swell * (2 * t - 1) ** 2 + side * thick,
          );
          colors.push(shade, shade, shade);
        }
      }
      for (let i = 0; i < ALONG; i++) {
        for (let j = 0; j < ACROSS; j++) {
          const a = start + i * (ACROSS + 1) + j;
          const b = a + ACROSS + 1;
          indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * The bases the leaves grow from, either side of the badge, in order along
 * the wreath: from the one nearest the bottom middle, each next the nearest
 * left. A crown's sides can run along the bottom first (the plate's), so
 * height alone doesn't order them.
 */
export function stemPaths(d: string): [number, number][][] {
  const bases = new Map<string, [number, number]>();
  for (const leaf of parseLeaves(d)) bases.set(leaf.base.join(','), leaf.base);
  const sides = [[...bases.values()].filter(b => b[0] < 32), [...bases.values()].filter(b => b[0] >= 32)];
  return sides.filter(side => side.length > 1).map(side => {
    const rest = [...side];
    // The bottom middle: lowest, then closest to the centre line
    rest.sort((a, b) => (b[1] - a[1]) || (Math.abs(a[0] - 32) - Math.abs(b[0] - 32)));
    const chain = [rest.shift()!];
    while (rest.length) {
      const last = chain[chain.length - 1];
      let best = 0;
      rest.forEach((p, k) => {
        if (Math.hypot(p[0] - last[0], p[1] - last[1]) < Math.hypot(rest[best][0] - last[0], rest[best][1] - last[1])) best = k;
      });
      chain.push(rest.splice(best, 1)[0]);
    }
    return chain;
  });
}

/** The branch: a thin stem through the leaf bases on each side */
export function stemGeometry(d: string): THREE.BufferGeometry[] {
  return stemPaths(d).map(chain => {
    const pts = chain.map(([x, y]) => new THREE.Vector3(...toScene(x, y), 0));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    return new THREE.TubeGeometry(curve, Math.max(16, chain.length * 10), STEM_RADIUS, 8, false);
  });
}
