import { rungProgress, towardNext, type Track } from './achievements';

/** Where the user stands on a ladder: 0 at the start, 3 on its third badge, 3.5 halfway to the fourth */
export function climbPosition(track: Track): number {
  // A streak stands where its run going now reaches, not on the badges a longer past run earned
  if (track.current != null) return positionOf(track, track.current);
  if (!track.next) return track.badges.length;
  const next = track.badges.findIndex(b => b.key === track.next!.key);
  return next + rungProgress(track);
}

/**
 * The count shown while the climb passes `position`, so the number and the
 * line pass each badge together. Never above the user's own total.
 */
export function climbValue(track: Track, position: number): number {
  const total = towardNext(track);
  const top = track.badges.length;
  const i = Math.min(Math.floor(position), top - 1);
  const floor = i > 0 ? track.badges[i - 1].threshold : 0;
  // A finished ladder's last stretch runs on to the total, past the top badge
  const ceiling = !track.next && i === top - 1 ? Math.max(total, track.badges[i].threshold) : track.badges[i].threshold;
  return Math.min(total, floor + (ceiling - floor) * (position - i));
}

/** The position `amount` reaches on the ladder, by threshold alone */
function positionOf(track: Track, amount: number): number {
  const reached = track.badges.filter(b => b.threshold <= amount).length;
  if (reached === track.badges.length) return reached;
  const floor = reached > 0 ? track.badges[reached - 1].threshold : 0;
  const span = track.badges[reached].threshold - floor;
  return reached + (span > 0 ? (amount - floor) / span : 0);
}
