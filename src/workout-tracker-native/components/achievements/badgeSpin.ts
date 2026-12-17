// How far ahead of the finger a flick is read, in seconds
const FLICK_S = 0.2;
// A hard flick spins the badge at most once around past where it was let go
const MAX_FLICK_DEG = 360;

/** The angle a badge let go at `angle` comes to rest on: a whole number of half turns. */
export function badgeRestAngle(angle: number, degPerSecond: number): number {
  'worklet';
  const flick = Math.max(-MAX_FLICK_DEG, Math.min(MAX_FLICK_DEG, degPerSecond * FLICK_S));
  // + 0 so a small negative angle doesn't come out as -0
  return Math.round((angle + flick) / 180) * 180 + 0;
}

/** Whether a resting angle shows the back, whichever way it was turned */
export function showsBack(restAngle: number): boolean {
  'worklet';
  return Math.abs(Math.round(restAngle / 180)) % 2 === 1;
}

// The glint: a soft bright band, in badge units, that crosses the face
export const GLINT_WIDTH = 18;
const GLINT_PARK = 1.7;
export const GLINT_TILT = 20;
export const glintStrength = (locked: boolean) => (locked ? 0.22 : 0.55);

/**
 * Where the glint's middle sits across a face, in badge units from its
 * centre. `t` is how far the face has turned (the sine of its angle) plus the
 * phone's tilt: still, the glint rests off the face, and turning carries it
 * across from the side it tilts toward.
 */
export function glintOffset(t: number): number {
  'worklet';
  const at = t === 0 ? -GLINT_PARK : Math.sign(t) * (-GLINT_PARK + 2.8 * Math.min(1.25, Math.abs(t)));
  return at * 44;
}
