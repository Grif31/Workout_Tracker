import * as THREE from 'three';
import { mapBadgeUVs, pathShapes } from '../components/achievements/badge3d/pathShapes';
import { HALF_THICKNESS, buildBadge } from '../components/achievements/badge3d/scene';
import { BADGE_ART, ROUND_CROWN, type BadgeArtKey } from '../constants/badgeArt';
import { LEAF_DOME, leafGeometry } from '../components/achievements/badge3d/leaves';
import { glintOffset } from '../components/achievements/badgeSpin';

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
    expect(crowned.group.children).toHaveLength(plain.group.children.length + 1);
    crowned.setFaces(new THREE.Texture(), new THREE.Texture());
    // Two faces, and a glint over each
    expect(crowned.group.children).toHaveLength(plain.group.children.length + 5);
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
    badge.setFaces(new THREE.Texture(), new THREE.Texture());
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
      // Two domed faces a leaf, 13 rows of 9 points each
      expect(geo.getAttribute('position').count).toBe(leaves * 2 * 13 * 9);
    }
  });

  it('domes each leaf out on both faces, sharp at its edges, base and tip', () => {
    const geo = leafGeometry(ROUND_CROWN.split(' M')[0]);
    const pos = geo.getAttribute('position');
    const zs = Array.from({ length: pos.count }, (_, k) => pos.getZ(k));
    expect(Math.max(...zs)).toBeCloseTo(LEAF_DOME, 1);
    expect(Math.min(...zs)).toBeCloseTo(-LEAF_DOME, 1);
    for (let k = 0; k < pos.count; k++) {
      const row = Math.floor((k % (13 * 9)) / 9);
      const col = k % 9;
      if (row === 0 || row === 12 || col === 0 || col === 8) expect(Math.abs(pos.getZ(k))).toBeLessThan(1e-6);
    }
  });

  it('keeps each leaf where the flat crown draws it', () => {
    const one = ROUND_CROWN.split(' M')[0];
    const box = new THREE.Box3().setFromBufferAttribute(leafGeometry(one).getAttribute('position') as THREE.BufferAttribute);
    // M20.01 61.67 ... tip 15.60 67.73, in scene units (x - 32, 32 - y)
    expect(box.max.x).toBeCloseTo(20.01 - 32, 1);
    expect(box.min.y).toBeLessThanOrEqual(32 - 67.73 + 0.01);
  });
});
