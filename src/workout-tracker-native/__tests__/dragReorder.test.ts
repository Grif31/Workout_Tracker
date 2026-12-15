import { autoscrollStep, placeUnit, positionsFromKeys, unitsFromKeys } from '../utils/dragReorder';

const KEYS = ['a', 'b', 'c', 'd', 'e'];

// What the caller's onReorder(from, to, count) does to its array
const splice = (keys: string[], from: number, to: number, count = 1) => {
  const next = [...keys];
  const moved = next.splice(from, count);
  next.splice(to, 0, ...moved);
  return next;
};
const singles = (keys: string[]) => unitsFromKeys(keys);
// The slot a single row at `start` lands in after moving dy at this step
const landing = (start: number, dy: number, step: number) =>
  placeUnit(singles(KEYS), start, start + dy / step)[KEYS[start]];

describe('positionsFromKeys', () => {
  it('puts each key in its index', () => {
    expect(positionsFromKeys(['x', 'y', 'z'])).toEqual({ x: 0, y: 1, z: 2 });
  });

  it('is empty for no rows', () => {
    expect(positionsFromKeys([])).toEqual({});
  });
});

describe('unitsFromKeys', () => {
  it('makes every row its own unit with no blocks', () => {
    expect(unitsFromKeys(['a', 'b'])).toEqual([['a'], ['b']]);
  });

  it('joins neighbouring rows with the same block id', () => {
    expect(unitsFromKeys(KEYS, [null, 1, 1, 2, 2])).toEqual([['a'], ['b', 'c'], ['d', 'e']]);
  });

  it('keeps rows with no block apart, and splits a block id that is not contiguous', () => {
    expect(unitsFromKeys(KEYS, [null, null, 1, null, 1])).toEqual([['a'], ['b'], ['c'], ['d'], ['e']]);
  });
});

describe('placeUnit with single rows', () => {
  const step = 64;

  it('stays put until the row is past halfway to the next slot', () => {
    expect(landing(2, 31, step)).toBe(2);
    expect(landing(2, 33, step)).toBe(3);
    expect(landing(2, -33, step)).toBe(1);
  });

  it('counts whole steps', () => {
    expect(landing(0, step * 3, step)).toBe(3);
    expect(landing(4, -step * 2, step)).toBe(2);
  });

  it('clamps to the first and last slot', () => {
    expect(landing(1, -step * 9, step)).toBe(0);
    expect(landing(3, step * 9, step)).toBe(4);
  });

  it('shifts the rows between toward where the row came from', () => {
    expect(placeUnit(singles(KEYS), 1, 3)).toEqual({ a: 0, b: 3, c: 1, d: 2, e: 4 });
    expect(placeUnit(singles(KEYS), 3, 0)).toEqual({ a: 1, b: 2, c: 3, d: 0, e: 4 });
  });

  it('leaves the map as the data has it at the starting slot', () => {
    expect(placeUnit(singles(KEYS), 2, 2)).toEqual(positionsFromKeys(KEYS));
  });
});

describe('placeUnit with blocks', () => {
  // a, [b c], d, [e f g], h
  const keys = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const units = unitsFromKeys(keys, [null, 1, 1, null, 2, 2, 2, null]);

  it('moves a block as one, its rows kept in order', () => {
    // [b c] dragged down past d
    expect(placeUnit(units, 1, 2)).toEqual(positionsFromKeys(['a', 'd', 'b', 'c', 'e', 'f', 'g', 'h']));
  });

  it('passes a block once past half of it', () => {
    // d (slot 3) over the three-row block below: 1.5 rows to pass it
    expect(placeUnit(units, 2, 3 + 1.4)['d']).toBe(3);
    expect(placeUnit(units, 2, 3 + 1.6)['d']).toBe(6);
  });

  it('never lands a row inside a block', () => {
    for (let top = -1; top <= keys.length; top += 0.25) {
      const map = placeUnit(units, 0, top);
      expect([0, 2, 3, 6, 7]).toContain(map['a']);
    }
  });

  // The design rests on this: the map a drag leaves on screen is the map the
  // reordered data rebuilds, so a drop needs no reset
  it('matches the reordered data for every unit and every drop point', () => {
    units.forEach((unit, u) => {
      const from = keys.indexOf(unit[0]);
      for (let top = -2; top <= keys.length + 2; top += 0.25) {
        const map = placeUnit(units, u, top);
        expect(map).toEqual(positionsFromKeys(splice(keys, from, map[unit[0]], unit.length)));
      }
    });
  });

  it('only ever depends on where the unit is now, so a wandering drag ends where it is dropped', () => {
    const path = [4, 6, 1, 0, 5, 2];
    const end = path.reduce((_m, top) => placeUnit(units, 3, top), positionsFromKeys(keys));
    expect(end).toEqual(placeUnit(units, 3, 2));
  });
});

describe('autoscrollStep', () => {
  // Visible area from y=100 to y=700, 60pt edge zones, 12pt per frame at most
  const step = (y: number) => autoscrollStep(y, 100, 700, 60, 12);

  it('does not scroll away from the edges', () => {
    expect(step(160)).toBe(0);
    expect(step(400)).toBe(0);
    expect(step(640)).toBe(0);
  });

  it('scrolls up near the top, faster the deeper into the zone', () => {
    expect(step(130)).toBe(-6);
    expect(step(100)).toBe(-12);
  });

  it('scrolls down near the bottom, faster the deeper into the zone', () => {
    expect(step(670)).toBe(6);
    expect(step(700)).toBe(12);
  });

  it('holds at full speed past the visible area', () => {
    expect(step(40)).toBe(-12);
    expect(step(800)).toBe(12);
  });

  it('lets the top win in a view shorter than two edge zones', () => {
    expect(autoscrollStep(140, 100, 200, 60, 12)).toBeLessThan(0);
  });
});
