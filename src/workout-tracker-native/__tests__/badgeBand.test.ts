import { BADGE_ART, BADGE_METALS } from '../constants/badgeArt';
import { layoutBand, parseDash } from '../utils/badgeBand';

// A stud is two half-circle arcs; a block is four corners
const studs = (d: string) => (d.match(/ a/g) ?? []).length / 2;
const blocks = (d: string) => (d.match(/M/g) ?? []).length - studs(d);
const studCentres = (d: string) =>
  [...d.matchAll(/M(-?[\d.]+) (-?[\d.]+) a([\d.]+)/g)].map(m => [Number(m[1]) + Number(m[3]), Number(m[2])]);

describe('layoutBand', () => {
  it('studs every corner of a rectangle and nothing else', () => {
    expect(studs(layoutBand('M10 10 L54 10 L54 54 L10 54 Z', 3, 1.5, 3))).toBe(4);
  });

  it('puts the studs on the corners themselves', () => {
    const centres = studCentres(layoutBand('M10 10 L54 10 L54 54 L10 54 Z', 3, 1.5, 3));
    const corners = [[10, 10], [54, 10], [54, 54], [10, 54]];
    for (const [cx, cy] of corners) {
      expect(centres.some(([x, y]) => Math.hypot(x - cx, y - cy) < 0.05)).toBe(true);
    }
  });

  it('spaces a side evenly between its corner studs', () => {
    // 44 long at a 4.5 period: 10 even steps from stud to stud, 9 blocks between
    const d = layoutBand('M10 10 L54 10 L54 54 L10 54 Z', 3, 1.5, 3);
    expect(blocks(d)).toBe(4 * 9);
  });

  it('gives a round badge evenly spaced blocks and no studs', () => {
    const d = layoutBand(BADGE_ART.work.band, 3, 1.5, 3);
    expect(studs(d)).toBe(0);
    expect(blocks(d)).toBeGreaterThan(20);
  });

  it('studs both sides of every notch on the plate, mirrored', () => {
    const centres = studCentres(layoutBand(BADGE_ART.plate.band, 3, 1.5, 3));
    expect(centres).toHaveLength(8);
    for (const [x, y] of centres) {
      expect(centres.some(([mx, my]) => Math.abs(mx - (64 - x)) < 0.3 && Math.abs(my - y) < 0.3)).toBe(true);
    }
  });

  it('lays out every badge outline', () => {
    for (const art of Object.values(BADGE_ART)) {
      if (!art.band) continue;
      expect(blocks(layoutBand(art.band, 3, 1.5, 3))).toBeGreaterThan(0);
    }
  });
});

describe('parseDash', () => {
  it('reads a dash pattern and treats none as solid', () => {
    expect(parseDash('3 1.5')).toEqual([3, 1.5]);
    expect(parseDash('none')).toBeNull();
  });
});

describe('the front key band', () => {
  it('is one solid line on every metal, never dashes', () => {
    for (const [metal, { band }] of Object.entries(BADGE_METALS)) {
      expect([metal, parseDash(band[1])]).toEqual([metal, null]);
    }
  });
});
