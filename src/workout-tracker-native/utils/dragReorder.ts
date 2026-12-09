// Slot math for DraggableList's drag (TODO §20). Worklets, so the gesture can
// call them on the UI thread; plain functions to everything else.
//
// Rows are placed by slot, not by array order: `positions` maps each row's key
// to the slot it is drawn in. A drag only edits this map, and the map rebuilt
// from the reordered data matches what is already on screen, so a drop leaves
// nothing to reset.

export type Positions = Record<string, number>;

export function positionsFromKeys(keys: string[]): Positions {
  'worklet';
  const out: Positions = {};
  for (let i = 0; i < keys.length; i++) out[keys[i]] = i;
  return out;
}

/** The slot a dragged row is over: it takes a slot once it is past halfway. */
export function slotForOffset(startSlot: number, dy: number, step: number, count: number): number {
  'worklet';
  return Math.max(0, Math.min(count - 1, startSlot + Math.round(dy / step)));
}

/** Puts the row in slot `from` into slot `to`; the rows between shift one slot toward `from`. */
export function moveSlot(positions: Positions, from: number, to: number): Positions {
  'worklet';
  if (from === to) return positions;
  const out: Positions = {};
  const keys = Object.keys(positions);
  for (let i = 0; i < keys.length; i++) {
    const s = positions[keys[i]];
    let next = s;
    if (s === from) next = to;
    else if (from < to && s > from && s <= to) next = s - 1;
    else if (to < from && s >= to && s < from) next = s + 1;
    out[keys[i]] = next;
  }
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
