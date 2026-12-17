import React from 'react';
import { Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';
import { OLIVE, OLIVE_DARK, OLIVE_LIGHT } from '../../constants/achievements';

/**
 * The top rung's olive crown, raised like the badge's icon and plate bars: a
 * shadow below and right, a lit edge above and left, and leaves that darken
 * away from the light. Flat in one green it read as a sticker beside the metal.
 * `mirrored`: drawn inside the back's mirror, where x runs the other way, so
 * the offsets flip to keep the light in the same place on screen.
 */
export default function OliveCrown({ d, mirrored = false }: { d: string; mirrored?: boolean }) {
  const x = mirrored ? -1 : 1;
  return (
    <G>
      <Defs>
        <LinearGradient id="olive" gradientUnits="userSpaceOnUse" x1="0" y1="-2" x2="0" y2="71">
          <Stop offset={0} stopColor={OLIVE_LIGHT} />
          <Stop offset={0.45} stopColor={OLIVE} />
          <Stop offset={1} stopColor={OLIVE_DARK} />
        </LinearGradient>
      </Defs>
      <Path d={d} fill="rgba(0,0,0,0.45)" transform={`translate(${0.7 * x} 1.1)`} />
      <Path d={d} fill="rgba(255,255,255,0.35)" transform={`translate(${-0.3 * x} -0.4)`} />
      <Path d={d} fill="url(#olive)" stroke="rgba(0,0,0,0.25)" strokeWidth={0.3} strokeLinejoin="round" />
    </G>
  );
}
