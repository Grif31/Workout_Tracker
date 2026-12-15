// Slot math for DraggableList's drag (TODO §20). Worklets, so the gesture can
// call them on the UI thread; plain functions to everything else.
//
// Rows are placed by slot, not by array order: `positions` maps each row's key
// to the slot it is drawn in. A drag moves a unit (one row, or a superset's
// rows together) and only edits this map, and the map rebuilt
// from the reordered data matches what is already on screen, so a drop leaves
// nothing to reset.

export type Positions = Record<string, number>;

export function positionsFromKeys(keys: string[]): Positions {
  'worklet';
  const out: Positions = {};
  for (let i = 0; i < keys.length; i++) out[keys[i]] = i;
  return out;
}

/**
 * What moves together: runs of neighbouring rows that share a block id (a
 * superset), and every other row on its own. Keys in data order.
 */
export function unitsFromKeys(keys: string[], blocks?: (string | number | null | undefined)[]): string[][] {
  'worklet';
  const out: string[][] = [];
  for (let i = 0; i < keys.length; i++) {
    const b = blocks?.[i];
    if (i > 0 && b != null && b === blocks?.[i - 1]) out[out.length - 1].push(keys[i]);
    else out.push([keys[i]]);
  }
  return out;
}

/**
 * The map with unit `lifted` (a single row or a block) placed where its top
 * edge is, `top` in slots (fractional while dragging), and the other units
 * in their own order around it. The lifted unit passes a neighbour once it is
 * past halfway, and never lands inside another block.
 */
export function placeUnit(units: string[][], lifted: number, top: number): Positions {
  'worklet';
  let before = 0;
  let edge = 0;
  for (let i = 0; i < units.length; i++) {
    if (i === lifted) continue;
    const size = units[i].length;
    if (top < edge + size / 2) break;
    edge += size;
    before++;
  }
  const out: Positions = {};
  let slot = 0;
  let passed = 0;
  const place = (unit: string[]) => {
    for (let k = 0; k < unit.length; k++) out[unit[k]] = slot++;
  };
  for (let i = 0; i < units.length; i++) {
    if (i === lifted) continue;
    if (passed === before) place(units[lifted]);
    place(units[i]);
    passed++;
  }
  if (passed === before) place(units[lifted]);
  return out;
}

/**
 * Points to scroll this frame while dragging: negative near the top of the
 * visible area, positive near the bottom, zero between. Speed rises linearly
 * across the `edge` zone and holds at `maxSpeed` past the visible area's edge.
 * In a view shorter than two edge zones, the top wins.
 */
export function autoscrollStep(fingerY: number, viewTop: number, viewBottom: number, edge: number, maxSpeed: number): number {
  'worklet';
  const intoTop = viewTop + edge - fingerY;
  if (intoTop > 0) return -maxSpeed * Math.min(1, intoTop / edge);
  const intoBottom = fingerY - (viewBottom - edge);
  if (intoBottom > 0) return maxSpeed * Math.min(1, intoBottom / edge);
  return 0;
}
