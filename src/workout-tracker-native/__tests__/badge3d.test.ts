import * as THREE from 'three';
import { mapBadgeUVs, pathShapes } from '../components/achievements/badge3d/pathShapes';
import { HALF_THICKNESS, buildBadge } from '../components/achievements/badge3d/scene';
import { BADGE_ART, ROUND_CROWN, type BadgeArtKey } from '../constants/badgeArt';
import { LEAF_DOME, leafGeometry, stemGeometry, stemPaths } from '../components/achievements/badge3d/leaves';
import { glintOffset } from '../components/achievements/badgeSpin';
import { wearPlacement } from '../components/achievements/badge3d/surface';

const bounds = (shape: THREE.Shape) => {
  const box = new THREE.Box2();
  shape.getPoints(12).forEach(p => box.expandByPoint(p));
  return box;
};

describe('badge outline to three shapes', () => {
  it('reads the plate as one rounded rectangle, centred, y up', () => {
    const shapes = pathShapes(BADGE_ART.plate.shape);
    expect(shapes).toHaveLength(1);
    const box = bounds(shapes[0]);
    // x 2..62, y 12..52 in SVG units
    expect(box.min.x).toBeCloseTo(-30);
    expect(box.max.x).toBeCloseTo(30);
    expect(box.max.y).toBeCloseTo(20);
    expect(box.min.y).toBeCloseTo(-20);
    // Rounded: the corner point itself is cut off
    expect(shapes[0].getPoints(12).some(p => Math.abs(p.x) > 29.9 && Math.abs(p.y) > 19.9)).toBe(false);
  });

  it('ends a closed outline on its start exactly, so three drops the repeat', () => {
    const pts = pathShapes(BADGE_ART.plate.shape)[0].getPoints(12);
    expect(pts[pts.length - 1].equals(pts[0])).toBe(true);
  });

  it('reads every outline into non-empty shapes', () => {
    for (const key of Object.keys(BADGE_ART) as BadgeArtKey[]) {
      const shapes = pathShapes(BADGE_ART[key].shape);
      expect(shapes.length).toBeGreaterThan(0);
      expect(Math.abs(THREE.ShapeUtils.area(shapes[0].getPoints(12)))).toBeGreaterThan(100);
    }
  });

  it('maps the face picture onto the outline, the back mirrored', () => {
    const geo = new THREE.ShapeGeometry(pathShapes(BADGE_ART.plate.shape));
    mapBadgeUVs(geo, false);
    const uv = geo.getAttribute('uv');
    const pos = geo.getAttribute('position');
    for (let k = 0; k < pos.count; k++) {
      // Back in SVG units, the viewBox runs -8..72
      expect(uv.getX(k) * 80 - 8).toBeCloseTo(pos.getX(k) + 32);
      expect(uv.getY(k) * 80 - 8).toBeCloseTo(32 - pos.getY(k));
    }
    mapBadgeUVs(geo, true);
    expect(geo.getAttribute('uv').getX(0)).toBeCloseTo(1 - uv.getX(0));
  });
});

describe('the badge mesh', () => {
  it('builds a bevelled body as thick as the faces sit apart', () => {
    const badge = buildBadge('plate', 'gold', false);
    const body = badge.group.children[0] as THREE.Mesh;
    body.geometry.computeBoundingBox();
    const box = body.geometry.boundingBox!;
    expect(box.max.z).toBeCloseTo(HALF_THICKNESS);
    expect(box.min.z).toBeCloseTo(-HALF_THICKNESS);
    // The bevel rounds out past the outline as far as the rim's stroke reaches
    expect(box.max.x).toBeCloseTo(31.5);
    badge.dispose();
  });

  it('adds the crown only when asked, and both faces once given pictures', () => {
    const plain = buildBadge('plate', 'marble', false);
    const crowned = buildBadge('plate', 'marble', true);
    expect(crowned.group.children).toHaveLength(plain.group.children.length + 3); // leaves, and a branch either side
    crowned.setFaces(new THREE.Texture(), new THREE.Texture(), new THREE.Texture(), new THREE.Texture());
    // Two faces, and a glint over each
    expect(crowned.group.children).toHaveLength(plain.group.children.length + 7);
    const faces = crowned.group.children.slice(-4, -2) as THREE.Mesh[];
    const zs = faces.map(m => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox!.max.z; });
    expect(zs[0]).toBeGreaterThan(HALF_THICKNESS);
    expect(zs[1]).toBeLessThan(-HALF_THICKNESS);
    // The back faces outward
    expect((faces[1].geometry.getAttribute('normal') as THREE.BufferAttribute).getZ(0)).toBe(-1);
    plain.dispose();
    crowned.dispose();
  });
});

describe('every badge in 3D', () => {
  it('builds each shape, with its fittings as metal tubes', () => {
    for (const key of Object.keys(BADGE_ART) as BadgeArtKey[]) {
      const badge = buildBadge(key, 'silver', false);
      const meshes = badge.group.children as THREE.Mesh[];
      const tubes = meshes.filter(m => m.geometry instanceof THREE.TubeGeometry);
      expect(tubes.length).toBe(BADGE_ART[key].extra ? (BADGE_ART[key].extra.match(/M/g) ?? []).length : 0);
      for (const m of meshes) {
        m.geometry.computeBoundingBox();
        const box = m.geometry.boundingBox!;
        // Nothing NaN, and nothing past the art's 80-unit viewBox
        expect(Number.isFinite(box.min.x + box.max.x + box.min.y + box.max.y)).toBe(true);
        expect(Math.max(-box.min.x, box.max.x, -box.min.y, box.max.y)).toBeLessThanOrEqual(40);
      }
      badge.dispose();
    }
  });

  it('carries the glint across the face as FlipBadge does, mirrored on the back', () => {
    const badge = buildBadge('plate', 'gold', false);
    badge.setFaces(new THREE.Texture(), new THREE.Texture(), new THREE.Texture(), new THREE.Texture());
    const glints = (badge.group.children as THREE.Mesh[])
      .map(m => m.material)
      .filter((m): m is THREE.ShaderMaterial => m instanceof THREE.ShaderMaterial);
    expect(glints).toHaveLength(2);
    badge.setTurn(0, 0);
    // Face on and still, it rests off the face
    expect(glints[0].uniforms.center.value).toBeCloseTo(glintOffset(0));
    expect(Math.abs(glints[0].uniforms.center.value)).toBeGreaterThan(40);
    badge.setTurn(20, 0.1);
    const sin = Math.sin((20 * Math.PI) / 180);
    expect(glints[0].uniforms.center.value).toBeCloseTo(glintOffset(sin + 0.1));
    expect(glints[1].uniforms.center.value).toBeCloseTo(glintOffset(-sin + 0.1));
    expect(glints[1].uniforms.mirror.value).toBe(-1);
    badge.dispose();
  });
});

describe('the olive crown in 3D', () => {
  const crowns = [ROUND_CROWN, ...Object.values(BADGE_ART).map(a => a.crown).filter((c): c is string => !!c)];

  it('builds every leaf of every crown', () => {
    for (const crown of crowns) {
      const leaves = (crown.match(/M/g) ?? []).length;
      const geo = leafGeometry(crown);
      // Two domed faces a leaf, 13 rows of 11 points each
      expect(geo.getAttribute('position').count).toBe(leaves * 2 * 13 * 11);
      expect(geo.getAttribute('color').count).toBe(geo.getAttribute('position').count);
    }
  });

  it('domes each leaf out on both faces, folded down its middle, closed at its edge, base and tip', () => {
    const geo = leafGeometry(ROUND_CROWN.split(' M')[0]);
    const pos = geo.getAttribute('position');
    const face = 13 * 11;
    const z = (side: number, row: number, col: number) => pos.getZ(side * face + row * 11 + col);
    for (let row = 0; row <= 12; row++) {
      for (let col = 0; col <= 10; col++) {
        const gap = z(0, row, col) - z(1, row, col);
        if (row === 0 || row === 12 || col === 0 || col === 10) expect(Math.abs(gap)).toBeLessThan(1e-5);
        else expect(gap).toBeGreaterThan(0);
      }
    }
    // Thickest either side of the fold, thinner on it
    const mid = 6;
    const thick = (col: number) => z(0, mid, col) - z(1, mid, col);
    expect(thick(5)).toBeLessThan(thick(3));
    expect(thick(3)).toBeLessThanOrEqual(2 * LEAF_DOME + 1e-6);
  });

  it('shades and curls each leaf its own way, the same every time', () => {
    const colors = (g: THREE.BufferGeometry) => Array.from(g.getAttribute('color').array as Float32Array);
    const a = colors(leafGeometry(ROUND_CROWN));
    expect(a).toEqual(colors(leafGeometry(ROUND_CROWN)));
    const perLeaf = new Set(a.filter((_, k) => k % (2 * 13 * 11 * 3) === 0).map(v => v.toFixed(3)));
    expect(perLeaf.size).toBeGreaterThan(10);
  });

  it('grows the leaves off a branch either side, through every base in order', () => {
    for (const crown of crowns) {
      const paths = stemPaths(crown);
      expect(paths).toHaveLength(2);
      const bases = new Set([...crown.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)].map(m => `${Number(m[1])},${Number(m[2])}`));
      expect(paths.flat().length).toBe(bases.size);
      for (const path of paths) {
        // Each step to a neighbouring base, never across the wreath
        for (let k = 1; k < path.length; k++) {
          expect(Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1])).toBeLessThan(16);
        }
      }
    }
    const geos = stemGeometry(ROUND_CROWN);
    expect(geos).toHaveLength(2);
    geos.forEach(g => g.dispose());
  });

  it('keeps each leaf where the flat crown draws it', () => {
    const one = ROUND_CROWN.split(' M')[0];
    const box = new THREE.Box3().setFromBufferAttribute(leafGeometry(one).getAttribute('position') as THREE.BufferAttribute);
    // M20.01 61.67 ... tip 15.60 67.73, in scene units (x - 32, 32 - y)
    expect(box.max.x).toBeCloseTo(20.01 - 32, 1);
    expect(box.min.y).toBeLessThanOrEqual(32 - 67.73 + 0.01);
  });
});

describe('the faces in relief', () => {
  it('lights each face as metal and enamel from its relief map', () => {
    const badge = buildBadge('plate', 'gold', false);
    const [front, back, frontRelief, backRelief] = [0, 1, 2, 3].map(() => new THREE.Texture());
    badge.setFaces(front, back, frontRelief, backRelief);
    const faces = (badge.group.children as THREE.Mesh[])
      .map(m => m.material)
      .filter((m): m is THREE.MeshStandardMaterial => m instanceof THREE.MeshStandardMaterial && !!m.map);
    expect(faces.map(m => m.map)).toEqual([front, back]);
    for (const [m, relief] of [[faces[0], frontRelief], [faces[1], backRelief]] as const) {
      expect(m.bumpMap).toBe(relief);
      expect(m.roughnessMap).toBe(relief);
      expect(m.metalnessMap).toBe(relief);
    }
    // A room given before the faces still reaches them, and one given after
    const room = new THREE.Texture();
    badge.setEnvironment(room);
    expect(faces.every(m => m.envMap === room)).toBe(true);
    badge.dispose();
  });

  it('tips with the phone without changing which way it has turned', () => {
    const badge = buildBadge('plate', 'gold', false);
    badge.setTurn(180, 0, { x: 5, y: -8 });
    expect(badge.group.rotation.x).toBeCloseTo((5 * Math.PI) / 180);
    expect(badge.group.rotation.y).toBeCloseTo(Math.PI - (8 * Math.PI) / 180);
    badge.setTurn(0, 0);
    expect(badge.group.rotation.x).toBe(0);
    badge.dispose();
  });
});

describe('the faces\' grain and wear', () => {
  const patched = (m: THREE.MeshStandardMaterial) => {
    const shader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: '',
      fragmentShader: '#include <common>\nvoid main() {\n#include <normal_fragment_maps>\n}',
    };
    m.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
    return shader;
  };
  const faceMaterials = (badge: ReturnType<typeof buildBadge>) => (badge.group.children as THREE.Mesh[])
    .map(m => m.material)
    .filter((m): m is THREE.MeshStandardMaterial => m instanceof THREE.MeshStandardMaterial && !!m.map);

  it('places each badge\'s grain and wear its own way, the same every time', () => {
    expect(wearPlacement('plate-gold')).toEqual(wearPlacement('plate-gold'));
    expect(wearPlacement('plate-gold')).not.toEqual(wearPlacement('plate-silver'));
    const [x, y, turn] = wearPlacement('work-bronze');
    expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
    expect(turn).toBeGreaterThanOrEqual(0);
    expect(turn).toBeLessThan(Math.PI * 2);
  });

  it('grains and wears the faces in their shader, and keeps them part lit, part mirror', () => {
    const badge = buildBadge('plate', 'gold', false);
    badge.setFaces(new THREE.Texture(), new THREE.Texture(), new THREE.Texture(), new THREE.Texture());
    const faces = faceMaterials(badge);
    expect(faces).toHaveLength(2);
    for (const m of faces) {
      expect(m.metalness).toBeGreaterThan(0.3);
      expect(m.metalness).toBeLessThan(1);
      const shader = patched(m);
      const main = shader.fragmentShader.slice(shader.fragmentShader.indexOf('void main'));
      // After the relief's own bump, and before the lights read the roughness
      expect(main.indexOf('sPerturb')).toBeGreaterThan(main.indexOf('<normal_fragment_maps>'));
      expect(main).toContain('roughnessFactor = clamp');
      expect(main).toContain('sScratches');
      expect(shader.uniforms.faceMetal.value).toBe(m.metalness);
      expect(shader.uniforms.wearPlace.value).toBeInstanceOf(THREE.Vector3);
    }
    // One shared program for every badge's faces
    expect(faces[0].customProgramCacheKey()).toBe(faces[1].customProgramCacheKey());
    badge.dispose();
  });

  it('writes shader code GLSL ES 3 accepts: balanced, and no reserved words as names', () => {
    const badge = buildBadge('plate', 'gold', false);
    badge.setFaces(new THREE.Texture(), new THREE.Texture(), new THREE.Texture(), new THREE.Texture());
    const code = patched(faceMaterials(badge)[0]).fragmentShader;
    const count = (ch: string) => code.split(ch).length - 1;
    expect(count('{')).toBe(count('}'));
    expect(count('(')).toBe(count(')'));
    expect(code).not.toMatch(/\b(half|fixed|input|output|filter|sample|common|partition|active)\s*[=;,)]/);
    badge.dispose();
  });
});
