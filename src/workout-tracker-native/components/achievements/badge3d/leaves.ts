import * as THREE from 'three';
import { toScene } from './pathShapes';

// Each crown leaf is drawn base to tip along one curve and back along the
// other: "M base Q c1 tip Q c2 base Z"
const LEAF = /M(-?[\d.]+) (-?[\d.]+) Q(-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) Q(-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) Z/g;

// Rows from base to tip, and points across from one edge to the other
const ALONG = 12;
const ACROSS = 8;
// How far each face of a leaf domes out at its middle, in badge units
export const LEAF_DOME = 0.75;

const quad = (a: number, c: number, b: number, s: number) => (1 - s) * (1 - s) * a + 2 * (1 - s) * s * c + s * s * b;

/**
 * Every leaf of a crown as a solid that domes out on both faces: thickest
 * along its middle, thinning to a sharp edge and to its base and tip. Flat
 * cut-outs with depth read as stamped tin, not leaves.
 */
export function leafGeometry(d: string): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const m of d.matchAll(LEAF)) {
    const [ax, ay, c1x, c1y, bx, by, c2x, c2y] = m.slice(1, 9).map(Number);
    for (const side of [1, -1]) {
      const start = positions.length / 3;
      for (let i = 0; i <= ALONG; i++) {
        const s = i / ALONG;
        // One edge base to tip, and the other edge too (its curve runs tip to base)
        const e1 = toScene(quad(ax, c1x, bx, s), quad(ay, c1y, by, s));
        const e2 = toScene(quad(bx, c2x, ax, 1 - s), quad(by, c2y, ay, 1 - s));
        // Fuller toward the middle of its length, as a leaf is
        const swell = Math.sqrt(Math.sin(Math.PI * s));
        for (let j = 0; j <= ACROSS; j++) {
          const t = j / ACROSS;
          positions.push(
            e1[0] + (e2[0] - e1[0]) * t,
            e1[1] + (e2[1] - e1[1]) * t,
            side * LEAF_DOME * swell * Math.sin(Math.PI * t),
          );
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
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
