import { autoscrollStep, moveSlot, positionsFromKeys, slotForOffset } from '../utils/dragReorder';

const KEYS = ['a', 'b', 'c', 'd', 'e'];

// What the caller's onReorder does to its array
const splice = (keys: string[], from: number, to: number) => {
  const next = [...keys];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
};

describe('positionsFromKeys', () => {
  it('puts each key in its index', () => {
    expect(positionsFromKeys(['x', 'y', 'z'])).toEqual({ x: 0, y: 1, z: 2 });
  });

  it('is empty for no rows', () => {
    expect(positionsFromKeys([])).toEqual({});
  });
});

describe('slotForOffset', () => {
  const step = 64;

  it('stays put until the row is past halfway to the next slot', () => {
    expect(slotForOffset(2, 31, step, 5)).toBe(2);
    expect(slotForOffset(2, 33, step, 5)).toBe(3);
    expect(slotForOffset(2, -33, step, 5)).toBe(1);
  });

  it('counts whole steps', () => {
    expect(slotForOffset(0, step * 3, step, 5)).toBe(3);
    expect(slotForOffset(4, -step * 2, step, 5)).toBe(2);
  });

  it('clamps to the first and last slot', () => {
    expect(slotForOffset(1, -step * 9, step, 5)).toBe(0);
    expect(slotForOffset(3, step * 9, step, 5)).toBe(4);
  });
});

describe('moveSlot', () => {
  const start = positionsFromKeys(KEYS);

  it('moving down shifts the rows between up a slot', () => {
    expect(moveSlot(start, 1, 3)).toEqual({ a: 0, b: 3, c: 1, d: 2, e: 4 });
  });

  it('moving up shifts the rows between down a slot', () => {
    expect(moveSlot(start, 3, 0)).toEqual({ a: 1, b: 2, c: 3, d: 0, e: 4 });
  });

  it('returns the same map when nothing moves', () => {
    expect(moveSlot(start, 2, 2)).toBe(start);
  });

  it('does not touch the map it was given', () => {
    moveSlot(start, 0, 4);
    expect(start).toEqual({ a: 0, b: 1, c: 2, d: 3, e: 4 });
  });

  // The design rests on this: the map a drag leaves on screen is the map the
  // reordered data rebuilds, so a drop needs no reset.
  it('matches the reordered data for every move', () => {
    for (let from = 0; from < KEYS.length; from++) {
      for (let to = 0; to < KEYS.length; to++) {
        expect(moveSlot(start, from, to)).toEqual(positionsFromKeys(splice(KEYS, from, to)));
      }
    }
  });

  it('matches after a drag that wanders back and forth before the drop', () => {
    // The dragged row's slot as the finger moves: down past two rows, back up
    // past its start, then down again
    const path = [1, 2, 3, 2, 1, 0, 1, 2];
    let positions = start;
    let at = path[0];
    for (const slot of path.slice(1)) {
      positions = moveSlot(positions, at, slot);
      at = slot;
    }
    expect(positions).toEqual(positionsFromKeys(splice(KEYS, path[0], at)));
  });

  it('skips slots when the finger jumps several rows in one frame', () => {
    const positions = moveSlot(moveSlot(start, 0, 3), 3, 1);
    expect(positions).toEqual(positionsFromKeys(splice(KEYS, 0, 1)));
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
