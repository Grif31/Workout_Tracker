// How the 3D badge is framed, shared by the live view and its saved pictures.
// Kept apart from the GL code so a screen showing pictures never loads three.

/** Room round the badge, a fraction of its size a side, for its near side as it turns */
export const PAD = 0.08;
/** Camera distance over the badge's width, as FlipBadge's 1400 perspective is at a ~240pt badge */
export const CAMERA_DISTANCE = 5.8;
