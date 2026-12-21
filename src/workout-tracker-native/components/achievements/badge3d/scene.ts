import * as THREE from 'three';
import { BADGE_ART, BADGE_METALS, ROUND_CROWN, type BadgeArtKey, type BadgeMetal } from '../../../constants/badgeArt';
import { OLIVE, OLIVE_DARK } from '../../../constants/achievements';
import { GLINT_TILT, GLINT_WIDTH, glintOffset, glintStrength } from '../badgeSpin';
import { leafGeometry, stemGeometry } from './leaves';
import { addSurface } from './surface';
import { mapBadgeUVs, pathShapes } from './pathShapes';

// All in badge units: the face is 64 across, the art's viewBox 80.
// The metal between the faces; the rim's bevel adds BEVEL_DEPTH a side
export const CORE_DEPTH = 1.6;
const BEVEL_DEPTH = 1.1;
// The bevel reaches out this far past the outline: the rim's stroke is 3
// wide, centred on it, so its outer half is the rounded edge
const BEVEL_OUT = 1.5;
const BEVEL_STEPS = 5;
// Steps along each curve of the outline: at 12 the flame's rounded side showed
// its straight runs where the light caught the rim
const CURVE_STEPS = 32;
export const HALF_THICKNESS = CORE_DEPTH / 2 + BEVEL_DEPTH;
// Faces sit just proud of the metal caps, so they never fight them for depth
const FACE_LIFT = 0.04;
// Fittings (rings, finials) are stroked 2.4 wide in the art: tubes that thick
const FITTING_RADIUS = 1.2;

// Tuning
const RIM_ROUGHNESS = 0.28;
const LOCKED_ROUGHNESS = 0.6;
// The faces are lit metal and enamel now: how much of the room they catch,
// and how steep the relief map's edges read (its codes are 1 raised, 0.5 the
// enamel, 0 cut in)
const FACE_ENV = 0.55;
const RELIEF_BUMP = 0.3;
// The face's metal at most this metallic: all mirror, it was only what it
// reflected, burnt white face on and dull grey turned. Part of it is lit
// as a surface instead, so it holds its tone at every angle
const FACE_METAL = 0.6;
// The hammered grain, front and back: as on a struck medal, the front's metal
// is near smooth and the back's field carries the texture (at full, the
// front's lettering and border read as rough plaster)
const FRONT_GRAIN = 0.25;
const BACK_GRAIN = 1;
// How much of the room's light each catches. Each material carries the room
// itself: three gives any that doesn't the scene's one strength, whatever its
// own (which left the crown at full strength, burnt out white)
const RIM_ENV = 0.9;
const CROWN_ENV = 0.25;

export interface BadgeMeshes {
  group: THREE.Group;
  /**
   * Give the faces their pictures once captured, and their relief maps
   * (AchievementBadge's `relief`): height, roughness and metalness
   */
  setFaces: (front: THREE.Texture, back: THREE.Texture, frontRelief: THREE.Texture, backRelief: THREE.Texture) => void;
  /** The room the metal reflects and the crown is lit by */
  setEnvironment: (room: THREE.Texture) => void;
  /**
   * Turn it, in degrees (0 shows the front), with the phone's tilt for the
   * glint and `lean`, degrees it tips with the phone (about x, about y)
   */
  setTurn: (deg: number, phone: number, lean?: { x: number; y: number }) => void;
  dispose: () => void;
}

/** The rim colour at its mid tone: the lighting grades it, not a gradient */
const rimColor = (metal: BadgeMetal) => BADGE_METALS[metal].rim.find(s => s[0] === 0.45)?.[1] ?? BADGE_METALS[metal].rim[0][1];

function faceGeometry(shapes: THREE.Shape[], back: boolean): THREE.BufferGeometry {
  const geo = new THREE.ShapeGeometry(shapes, CURVE_STEPS);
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

/** Each stroked subpath as a tube, round at the ends as the art's linecap is */
function fittingGeometries(d: string): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (const path of pathShapes(d)) {
    const pts = path.getPoints(8)
      .filter((p, k, all) => k === 0 || p.distanceTo(all[k - 1]) > 1e-3)
      .map(p => new THREE.Vector3(p.x, p.y, 0));
    if (pts.length < 2) continue;
    const curve = pts.length === 2 ? new THREE.LineCurve3(pts[0], pts[1]) : new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const segments = Math.max(4, Math.ceil(curve.getLength() * 2));
    out.push(new THREE.TubeGeometry(curve, segments, FITTING_RADIUS, 10, false));
    for (const end of [pts[0], pts[pts.length - 1]]) {
      out.push(new THREE.SphereGeometry(FITTING_RADIUS, 10, 8).translate(end.x, end.y, end.z));
    }
  }
  return out;
}

// The glint as FlipBadge draws it: a band GLINT_WIDTH wide, tilted GLINT_TILT
// degrees, fading in and out across its width. `mirror` -1 for the back, whose
// x runs the other way as the viewer sees it
const GLINT_VERTEX = `
varying vec2 vPos;
void main() {
  vPos = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const GLINT_FRAGMENT = `
uniform float center;
uniform float strength;
uniform float mirror;
varying vec2 vPos;
void main() {
  // Across the band: the art's rotate(tilt) about the centre, undone, with y up
  float u = mirror * vPos.x * ${Math.cos((GLINT_TILT * Math.PI) / 180).toFixed(5)} - vPos.y * ${Math.sin((GLINT_TILT * Math.PI) / 180).toFixed(5)};
  float a = strength * max(0.0, 1.0 - abs(u - center) / ${(GLINT_WIDTH / 2).toFixed(1)});
  gl_FragColor = vec4(1.0, 1.0, 1.0, a);
}`;

function glintMaterial(strength: number, mirror: number) {
  return new THREE.ShaderMaterial({
    vertexShader: GLINT_VERTEX,
    fragmentShader: GLINT_FRAGMENT,
    uniforms: { center: { value: 0 }, strength: { value: strength }, mirror: { value: mirror } },
    transparent: true,
    depthWrite: false,
    // Drawn over the face on the very same triangles
    depthFunc: THREE.LessEqualDepth,
  });
}

export function buildBadge(shape: BadgeArtKey, metal: BadgeMetal, crown: boolean): BadgeMeshes {
  const art = BADGE_ART[shape];
  const outline = pathShapes(art.shape);
  const group = new THREE.Group();
  const owned: { dispose: () => void }[] = [];

  const body = new THREE.ExtrudeGeometry(outline, {
    depth: CORE_DEPTH, bevelEnabled: true, bevelThickness: BEVEL_DEPTH, bevelSize: BEVEL_OUT,
    bevelSegments: BEVEL_STEPS, curveSegments: CURVE_STEPS,
  });
  body.translate(0, 0, -CORE_DEPTH / 2);
  const rim = new THREE.MeshStandardMaterial({
    color: rimColor(metal), metalness: 1, roughness: metal === 'locked' ? LOCKED_ROUGHNESS : RIM_ROUGHNESS, envMapIntensity: RIM_ENV,
  });
  group.add(new THREE.Mesh(body, rim));
  owned.push(body, rim);

  if (art.extra) {
    for (const geo of fittingGeometries(art.extra)) {
      group.add(new THREE.Mesh(geo, rim));
      owned.push(geo);
    }
  }

  let olive: THREE.MeshStandardMaterial | null = null;
  let stem: THREE.MeshStandardMaterial | null = null;
  if (crown) {
    const leaves = leafGeometry(art.crown ?? ROUND_CROWN);
    olive = new THREE.MeshStandardMaterial({ color: OLIVE, metalness: 0, roughness: 0.55, envMapIntensity: CROWN_ENV,
      // Each leaf's two faces are wound alike: lit by whichever faces the viewer
      side: THREE.DoubleSide,
      // Each leaf's own shade
      vertexColors: true,
    });
    group.add(new THREE.Mesh(leaves, olive));
    owned.push(leaves, olive);
    stem = new THREE.MeshStandardMaterial({ color: OLIVE_DARK, metalness: 0, roughness: 0.7, envMapIntensity: CROWN_ENV });
    owned.push(stem);
    for (const geo of stemGeometry(art.crown ?? ROUND_CROWN)) {
      group.add(new THREE.Mesh(geo, stem));
      owned.push(geo);
    }
  }

  const frontGeo = faceGeometry(outline, false);
  const backGeo = faceGeometry(outline, true);
  owned.push(frontGeo, backGeo);
  // The pictures colour the faces; the relief maps raise the metal, cut the
  // engraving in, and say which parts are metal (shiny) or enamel (matte)
  let faceMats: THREE.MeshStandardMaterial[] = [];
  let room: THREE.Texture | null = null;
  const strength = glintStrength(metal === 'locked');
  const glints = [glintMaterial(strength, 1), glintMaterial(strength, -1)];
  owned.push(...glints);

  return {
    group,
    setFaces(front, back, frontRelief, backRelief) {
      faceMats.forEach(m => m.dispose());
      faceMats = [[front, frontRelief], [back, backRelief]].map(([map, relief]) => new THREE.MeshStandardMaterial({
        map,
        bumpMap: relief, bumpScale: RELIEF_BUMP,
        // Read from the relief map's green and blue, so roughness here is full scale
        roughnessMap: relief, roughness: 1,
        metalnessMap: relief, metalness: FACE_METAL,
        envMap: room, envMapIntensity: FACE_ENV,
      }));
      faceMats.forEach((m, k) => addSurface(m, FACE_METAL, `${shape}-${metal}`, k ? BACK_GRAIN : FRONT_GRAIN));
      group.add(new THREE.Mesh(frontGeo, faceMats[0]));
      group.add(new THREE.Mesh(backGeo, faceMats[1]));
      glints.forEach((material, k) => {
        const glint = new THREE.Mesh(k ? backGeo : frontGeo, material);
        glint.renderOrder = 1;
        group.add(glint);
      });
    },
    setEnvironment(env) {
      room = env;
      for (const m of [rim, olive, stem, ...faceMats]) {
        if (!m) continue;
        m.envMap = env;
        m.needsUpdate = true;
      }
    },
    setTurn(deg, phone, lean = { x: 0, y: 0 }) {
      const turn = (deg * Math.PI) / 180;
      group.rotation.set((lean.x * Math.PI) / 180, turn + (lean.y * Math.PI) / 180, 0);
      const sin = Math.sin(turn);
      // The back is turned a half turn further: its sine is the front's, negated
      glints[0].uniforms.center.value = glintOffset(sin + phone);
      glints[1].uniforms.center.value = glintOffset(-sin + phone);
    },
    dispose() {
      owned.forEach(o => o.dispose());
      faceMats.forEach(m => m.dispose());
    },
  };
}
