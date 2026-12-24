import { Dimensions, PixelRatio } from 'react-native';
import { spacing } from '../../../theme/spacing';

// How the 3D badge is framed and sized, shared by the live view and its saved
// pictures so the two are the same object. Kept apart from the GL code so a
// screen showing pictures never loads three.

/** Room round the badge, a fraction of its size a side, for its near side as it turns */
export const PAD = 0.08;
/** Camera distance over the badge's width, as FlipBadge's 1400 perspective is at a ~240pt badge */
export const CAMERA_DISTANCE = 5.8;

/** The face art captured to paint the faces, in pixels: one size for the live badge and the pictures */
export const TEXTURE_PX = 1024;
// The relief maps, coarser: the blur of a small picture stretched gives raised
// edges a slope to catch the light, where full size they were a hairline
export const RELIEF_PX = 320;

const MAX_DETAIL_BADGE = 360;

/** The badge's size on its detail page, in points: the room left on a short phone for what's under it */
export function detailBadgeSize(width: number, height: number): number {
  return Math.min(MAX_DETAIL_BADGE, width - spacing.lg * 2, Math.round(height * 0.45));
}

/**
 * The large picture's size in pixels: the live view's own drawing size on
 * this phone, so the picture it hands over to is drawn 1:1, not scaled up
 */
export function largePicturePx(): number {
  const { width, height } = Dimensions.get('window');
  return Math.round(detailBadgeSize(width, height) * (1 + 2 * PAD) * PixelRatio.get());
}
