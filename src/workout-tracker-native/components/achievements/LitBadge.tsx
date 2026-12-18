import React, { memo, useState } from 'react';
import { Image, PixelRatio, StyleSheet, View } from 'react-native';
import AchievementBadge from './AchievementBadge';
import { PAD } from './badge3d/frame';
import { SMALL_PX, useBadgeSnapshot, type BadgePictures } from './badge3d/snapshots';

// Pictures already shown this session: decoded and cached, so they need no
// flat badge under them while they load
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
 * AchievementBadge as the 3D badge looks at rest: its saved picture once
 * drawn (the first time a badge is shown, then from the cache), flat until then.
 */
function LitBadge(props: Props) {
  const { badgeKey, threshold, weightUnit, locked, size, accessibilityLabel } = props;
  const pictures = useBadgeSnapshot({ badgeKey, threshold, weightUnit, locked });
  if (!pictures) return <AchievementBadge {...props} />;
  return (
    <View
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
    >
      <BadgePicture uri={pictureFor(pictures, size)} size={size} under={<AchievementBadge {...props} accessibilityLabel={undefined} />} />
    </View>
  );
}

export default memo(LitBadge);

const styles = StyleSheet.create({
  picture: { position: 'absolute' },
});
