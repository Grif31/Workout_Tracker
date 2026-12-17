import * as THREE from 'three';

/**
 * SVG path data to three.js shapes, one per subpath. three's own SVGLoader
 * parses a whole document through DOMParser, which React Native lacks; the
 * badge art is only path strings, so this reads those directly. Arcs are
 * sampled into short lines.
 *
 * Badge units are SVG's: y down, the pin centred on (32, 32). Shapes come out
 * centred on the origin with y up, as three expects.
 */
export const toScene = (x: number, y: number): [number, number] => [x - 32, 32 - y];

const TOKEN = /[MmLlHhVvAaQqCcZz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g;

/** Endpoint-form arc to points along it (SVG spec, appendix F.6.5), excluding the start */
function arcPoints(
  x1: number, y1: number, rx: number, ry: number, phiDeg: number,
  large: boolean, sweep: boolean, x2: number, y2: number,
): [number, number][] {
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  if (!rx || !ry) return [[x2, y2]];
  const phi = (phiDeg * Math.PI) / 180;
  const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const x1p = cos * dx + sin * dy;
  const y1p = -sin * dx + cos * dy;
  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
  const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  let co = Math.sqrt(Math.max(0, num / den));
  if (large === sweep) co = -co;
  const cxp = (co * rx * y1p) / ry;
  const cyp = (-co * ry * x1p) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2;
  const cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const angle = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = angle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dt = angle((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  else if (sweep && dt < 0) dt += 2 * Math.PI;
  const steps = Math.max(4, Math.ceil(Math.abs(dt) / (Math.PI / 24)));
  const out: [number, number][] = [];
  // The endpoint exactly, not recomputed: three drops a closing point only if it equals the start
  for (let k = 1; k < steps; k++) {
    const t = t1 + (dt * k) / steps;
    out.push([
      cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin,
      cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos,
    ]);
  }
  out.push([x2, y2]);
  return out;
}

export function pathShapes(d: string): THREE.Shape[] {
  const tokens = d.match(TOKEN) ?? [];
  const shapes: THREE.Shape[] = [];
  let shape: THREE.Shape | null = null;
  let [cx, cy, sx, sy] = [0, 0, 0, 0];
  let cmd = '';
  let i = 0;
  const isCmd = (t: string | undefined) => !!t && /^[A-Za-z]$/.test(t);
  const num = () => Number(tokens[i++]);
  const line = (x: number, y: number) => {
    shape?.lineTo(...toScene(x, y));
    [cx, cy] = [x, y];
  };

  while (i < tokens.length) {
    if (isCmd(tokens[i])) cmd = tokens[i++];
    else if (!cmd) break;
    const rel = cmd !== cmd.toUpperCase();
    const ox = rel ? cx : 0;
    const oy = rel ? cy : 0;
    switch (cmd.toUpperCase()) {
      case 'M': {
        const [x, y] = [num() + ox, num() + oy];
        shape = new THREE.Shape();
        shapes.push(shape);
        shape.moveTo(...toScene(x, y));
        [cx, cy, sx, sy] = [x, y, x, y];
        // Further pairs after a moveto are linetos
        cmd = rel ? 'l' : 'L';
        break;
      }
      case 'L': line(num() + ox, num() + oy); break;
      case 'H': line(num() + ox, cy); break;
      case 'V': line(cx, num() + oy); break;
      case 'Q': {
        const [x1, y1, x, y] = [num() + ox, num() + oy, num() + ox, num() + oy];
        shape?.quadraticCurveTo(...toScene(x1, y1), ...toScene(x, y));
        [cx, cy] = [x, y];
        break;
      }
      case 'C': {
        const [x1, y1, x2, y2, x, y] = [num() + ox, num() + oy, num() + ox, num() + oy, num() + ox, num() + oy];
        shape?.bezierCurveTo(...toScene(x1, y1), ...toScene(x2, y2), ...toScene(x, y));
        [cx, cy] = [x, y];
        break;
      }
      case 'A': {
        const [rx, ry, rot, large, sweep] = [num(), num(), num(), num(), num()];
        const [x, y] = [num() + ox, num() + oy];
        for (const [px, py] of arcPoints(cx, cy, rx, ry, rot, !!large, !!sweep, x, y)) shape?.lineTo(...toScene(px, py));
        [cx, cy] = [x, y];
        break;
      }
      case 'Z':
        shape?.closePath();
        [cx, cy] = [sx, sy];
        // A number straight after Z isn't valid path data: stop rather than loop on it
        if (i < tokens.length && !isCmd(tokens[i])) i = tokens.length;
        break;
      default:
        i = tokens.length;
    }
  }
  return shapes;
}

/**
 * Texture coordinates for a face made from badge shapes, matching a capture
 * of the badge's SVG (viewBox -8 -8 80 80). `mirrored` for the back, which
 * faces the other way: seen from behind, x runs the other way.
 */
export function mapBadgeUVs(geometry: THREE.BufferGeometry, mirrored: boolean) {
  const pos = geometry.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  for (let k = 0; k < pos.count; k++) {
    const [x, y] = [pos.getX(k), pos.getY(k)];
    uv[k * 2] = mirrored ? (40 - x) / 80 : (x + 40) / 80;
    // v runs down the picture, top row first, as expo-gl loads it
    uv[k * 2 + 1] = (40 - y) / 80;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
