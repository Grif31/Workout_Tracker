import * as THREE from 'three';
import { BADGE_ART, BADGE_METALS, ROUND_CROWN, type BadgeArtKey, type BadgeMetal } from '../../../constants/badgeArt';
import { OLIVE_LIGHT } from '../../../constants/achievements';
import { mapBadgeUVs, pathShapes } from './pathShapes';

// All in badge units: the face is 64 across, the art's viewBox 80.
// The metal between the faces; the rim's bevel adds BEVEL_DEPTH a side
export const CORE_DEPTH = 1.6;
const BEVEL_DEPTH = 1.1;
// The bevel reaches out this far past the outline: the rim's stroke is 3
// wide, centred on it, so its outer half is the rounded edge
const BEVEL_OUT = 1.5;
const BEVEL_STEPS = 5;
export const HALF_THICKNESS = CORE_DEPTH / 2 + BEVEL_DEPTH;
// Faces sit just proud of the metal caps, so they never fight them for depth
const FACE_LIFT = 0.04;
const CROWN_DEPTH = 0.9;

// Tuning
const RIM_ROUGHNESS = 0.28;
const LOCKED_ROUGHNESS = 0.6;
// How dark a face gets turned side on, as FlipBadge's faces do
const FACE_SHADE = 0.55;
// The crown is lit by the room as well as the lights. Its leaves face the
// viewer, where the room is brightest: at 0.45 they still came out near white
const CROWN_ENV = 0.15;

export interface BadgeMeshes {
  group: THREE.Group;
  /** Give the faces their pictures once captured */
  setFaces: (front: THREE.Texture, back: THREE.Texture) => void;
  /** Turn it, in degrees: 0 shows the front */
  setTurn: (deg: number) => void;
  dispose: () => void;
}

/** The rim colour at its mid tone: the lighting grades it, not a gradient */
const rimColor = (metal: BadgeMetal) => BADGE_METALS[metal].rim.find(s => s[0] === 0.45)?.[1] ?? BADGE_METALS[metal].rim[0][1];

function faceGeometry(shapes: THREE.Shape[], back: boolean): THREE.BufferGeometry {
  const geo = new THREE.ShapeGeometry(shapes, 12);
  mapBadgeUVs(geo, back);
  if (back) {
    // Facing away: wind it the other way round so its front side is outward
    const index = geo.getIndex()!;
    const a = index.array as Uint16Array | Uint32Array;
    for (let k = 0; k < a.length; k += 3) [a[k + 1], a[k + 2]] = [a[k + 2], a[k + 1]];
    index.needsUpdate = true;
    const n = geo.getAttribute('normal');
    for (let k = 0; k < n.count; k++) n.setZ(k, -1);
  }
  geo.translate(0, 0, back ? -(HALF_THICKNESS + FACE_LIFT) : HALF_THICKNESS + FACE_LIFT);
  return geo;
}

export function buildBadge(shape: BadgeArtKey, metal: BadgeMetal, crown: boolean): BadgeMeshes {
  const art = BADGE_ART[shape];
  const outline = pathShapes(art.shape);
  const group = new THREE.Group();
  const owned: { dispose: () => void }[] = [];

  const body = new THREE.ExtrudeGeometry(outline, {
    depth: CORE_DEPTH, bevelEnabled: true, bevelThickness: BEVEL_DEPTH, bevelSize: BEVEL_OUT,
    bevelSegments: BEVEL_STEPS, curveSegments: 12,
  });
  body.translate(0, 0, -CORE_DEPTH / 2);
  const rim = new THREE.MeshStandardMaterial({
    color: rimColor(metal), metalness: 1, roughness: metal === 'locked' ? LOCKED_ROUGHNESS : RIM_ROUGHNESS,
  });
  group.add(new THREE.Mesh(body, rim));
  owned.push(body, rim);

  if (crown) {
    const leaves = new THREE.ExtrudeGeometry(pathShapes(art.crown ?? ROUND_CROWN), {
      depth: CROWN_DEPTH, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.2, bevelSegments: 2, curveSegments: 6,
    });
    leaves.translate(0, 0, -CROWN_DEPTH / 2);
    const olive = new THREE.MeshStandardMaterial({ color: OLIVE_LIGHT, metalness: 0, roughness: 0.55, envMapIntensity: CROWN_ENV });
    group.add(new THREE.Mesh(leaves, olive));
    owned.push(leaves, olive);
  }

  const frontGeo = faceGeometry(outline, false);
  const backGeo = faceGeometry(outline, true);
  owned.push(frontGeo, backGeo);
  // The faces are pictures already drawn with their own light: shown as they
  // are, only darkened as they turn from the viewer. Lit, they came out washed
  // out, nearly white
  let faceMats: THREE.MeshBasicMaterial[] = [];

  return {
    group,
    setFaces(front, back) {
      faceMats.forEach(m => m.dispose());
      faceMats = [front, back].map(map => new THREE.MeshBasicMaterial({ map, toneMapped: false }));
      group.add(new THREE.Mesh(frontGeo, faceMats[0]));
      group.add(new THREE.Mesh(backGeo, faceMats[1]));
    },
    setTurn(deg) {
      group.rotation.y = (deg * Math.PI) / 180;
      const light = 1 - FACE_SHADE * (1 - Math.abs(Math.cos(group.rotation.y)));
      faceMats.forEach(m => m.color.setScalar(light));
    },
    dispose() {
      owned.forEach(o => o.dispose());
      faceMats.forEach(m => m.dispose());
    },
  };
}
