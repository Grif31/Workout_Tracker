import * as THREE from 'three';
import { mapBadgeUVs, pathShapes } from '../components/achievements/badge3d/pathShapes';
import { HALF_THICKNESS, buildBadge } from '../components/achievements/badge3d/scene';
import { BADGE_ART, type BadgeArtKey } from '../constants/badgeArt';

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
      expect((1 - uv.getY(k)) * 80 - 8).toBeCloseTo(32 - pos.getY(k));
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
    expect(crowned.group.children).toHaveLength(plain.group.children.length + 3);
    const faces = crowned.group.children.slice(-2) as THREE.Mesh[];
    const zs = faces.map(m => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox!.max.z; });
    expect(zs[0]).toBeGreaterThan(HALF_THICKNESS);
    expect(zs[1]).toBeLessThan(-HALF_THICKNESS);
    // The back faces outward
    expect((faces[1].geometry.getAttribute('normal') as THREE.BufferAttribute).getZ(0)).toBe(-1);
    plain.dispose();
    crowned.dispose();
  });
});
