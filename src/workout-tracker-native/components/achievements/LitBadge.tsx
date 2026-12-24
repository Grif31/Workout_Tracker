import React, { memo, useRef, useState } from 'react';
import { Image, PixelRatio, StyleSheet, View } from 'react-native';
import AchievementBadge from './AchievementBadge';
import { PAD } from './badge3d/frame';
import { SMALL_PX, snapshotName, snapshotUri, useBadgeSnapshot, type BadgePictures } from './badge3d/snapshots';

// Pictures already shown this session: decoded and cached, so they count as
// loaded straight away and whatever's `under` them never draws
const shown = new Set<string>();

/** The smaller picture whenever it's near enough the size it's drawn at */
export function pictureFor(pictures: BadgePictures, size: number): string {
  return size * (1 + 2 * PAD) * PixelRatio.get() <= SMALL_PX * 1.15 ? pictures.small : pictures.large;
}

/**
 * A saved 3D picture, sized to stand in for a `size` badge: the picture has
 * PAD of room a side, so it's drawn that much bigger and spills over. `under`
 * shows until the picture has loaded, so the swap never blinks.
 */
export function BadgePicture({ uri, size, under }: { uri: string; size: number; under: React.ReactNode }) {
  const [loaded, setLoaded] = useState(() => shown.has(uri));
  const full = size * (1 + 2 * PAD);
  return (
    <View style={{ width: size, height: size }}>
      {!loaded && under}
      <Image
        source={{ uri }}
        style={[styles.picture, { left: -size * PAD, top: -size * PAD, width: full, height: full }]}
        fadeDuration={0}
        onLoad={() => {
          shown.add(uri);
          setLoaded(true);
        }}
      />
    </View>
  );
}

interface Props {
  badgeKey?: string;
  size: number;
  threshold?: number;
  weightUnit?: string;
  locked?: boolean;
  accessibilityLabel?: string;
}

/**
 * AchievementBadge as the 3D badge looks at rest: its saved picture, if it
 * was there when the badge appeared. Otherwise flat, and it stays flat while
 * on screen: a picture arriving then was a flat badge turning into a 3D one
 * in front of you. It's asked for, and shows the next time the badge does
 * (most are drawn ahead, snapshots.ts drawBadgesAhead).
 */
function LitBadge(props: Props) {
  const { badgeKey, threshold, weightUnit, locked, size, accessibilityLabel } = props;
  const spec = { badgeKey, threshold, weightUnit, locked };
  const pictures = useBadgeSnapshot(spec);
  // Decided as each badge appears, for as long as it's shown: again if this
  // spot is given another badge
  const name = snapshotName(spec);
  const decided = useRef<{ name: string; lit: boolean } | null>(null);
  if (decided.current?.name !== name) decided.current = { name, lit: snapshotUri(spec) != null };
  if (!decided.current.lit || !pictures) return <AchievementBadge {...props} />;
  return (
    <View
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
    >
      {/* Nothing under it as it loads: a frame of the flat badge first was the same change, smaller */}
      <BadgePicture uri={pictureFor(pictures, size)} size={size} under={null} />
    </View>
  );
}

export default memo(LitBadge);

const styles = StyleSheet.create({
  picture: { position: 'absolute' },
});
