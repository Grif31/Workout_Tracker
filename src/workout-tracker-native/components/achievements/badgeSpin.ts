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
