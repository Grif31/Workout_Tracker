import React, { memo } from 'react';
import Svg, { Defs, G, LinearGradient, Path, RadialGradient, Stop, Text as SvgText } from 'react-native-svg';
import {
  BADGE_ART, BADGE_METALS, GLINT_STOPS, GLOSS_STOPS, LEAP_PEG, MARBLE_VEINS, PLATE_BARS, ROUND_CROWN,
  type BadgeArtKey, type BadgeMetal, type GradientStop,
} from '../../constants/badgeArt';
import { bandLayout, parseDash } from '../../utils/badgeBand';
import {
  MARBLE_VEIN, RELIEF_CUT, RELIEF_FACE, RELIEF_RAISED, UNFOUND_HIDDEN, badgeLook, type BadgeLook,
} from '../../constants/achievements';
import OliveCrown from './OliveCrown';

// Every badge is a 64-unit enamel pin drawn in this box (design/achievements, Badges.dc.html)
export const BADGE_VIEWBOX = '-8 -8 80 80';
const SHADOW = 'rgba(0,0,0,0.45)';
const EDGE = 'rgba(0,0,0,0.55)';
const LIGHT = 'rgba(255,255,255,0.3)';
const STAMP_FONT = { fontSize: 9, fontWeight: '800' as const };

/**
 * The key band inset from the rim: solid, or blocks laid out side by side
 * with a stud at each corner (utils/badgeBand) where a dash pattern folded
 * blocks over the corners
 */
export function KeyBand({ artKey, d, width, pattern, paint, transform }: {
  artKey: BadgeArtKey; d: string; width: number; pattern: string; paint: string; transform?: string;
}) {
  const dash = parseDash(pattern);
  if (!dash) return <Path d={d} fill="none" stroke={paint} strokeWidth={width} transform={transform} />;
  return <Path d={bandLayout(artKey, d, dash[0], dash[1], width)} fill={paint} transform={transform} />;
}

/** A gradient's children must be Stop elements themselves, not a component wrapping them */
export function gradientStops(stops: GradientStop[]) {
  return stops.map(([offset, color, opacity], i) => (
    <Stop key={i} offset={offset} stopColor={color} stopOpacity={opacity ?? 1} />
  ));
}

const flat = (color: string, opacity = 1): GradientStop[] => [[0, color, opacity], [1, color, opacity]];

/**
 * The metal's gradients, shared by the face and the back. With `relief`, the
 * relief map's codes instead (RELIEF_* in constants/achievements): every metal
 * part raised, the face enamel, the painted light gone
 */
export function MetalDefs({ metal, relief = false }: { metal: BadgeMetal; relief?: boolean }) {
  const m = BADGE_METALS[metal];
  const raised = flat(RELIEF_RAISED);
  const none = flat('#000', 0);
  return (
    <Defs>
      <RadialGradient id="face" cx="38%" cy="30%" r="85%">{gradientStops(relief ? flat(RELIEF_FACE) : m.face)}</RadialGradient>
      <LinearGradient id="rim" x1="0" y1="0" x2="1" y2="1">{gradientStops(relief ? raised : m.rim)}</LinearGradient>
      <LinearGradient id="ink" gradientUnits="userSpaceOnUse" x1="0" y1="4" x2="0" y2="60">{gradientStops(relief ? raised : m.ink)}</LinearGradient>
      <LinearGradient id="iconInk" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="24">{gradientStops(relief ? raised : m.iconInk)}</LinearGradient>
      <LinearGradient id="gloss" x1="0" y1="0" x2="0" y2="1">{gradientStops(relief ? none : GLOSS_STOPS)}</LinearGradient>
      <LinearGradient id="glint" x1="0" y1="0" x2="1" y2="1">{gradientStops(relief ? none : GLINT_STOPS)}</LinearGradient>
    </Defs>
  );
}

interface Props {
  /** A server badge key (`workouts_5`, `feat_nostos`, `hidden_pi`); omit for an unfound hidden badge */
  badgeKey?: string;
  size: number;
  /** The rung's threshold, from the server; ladders stamp it on the base */
  threshold?: number;
  weightUnit?: string;
  locked?: boolean;
  accessibilityLabel?: string;
  /** The 3D badge's relief map, not the badge (see MetalDefs) */
  relief?: boolean;
}

function AchievementBadge({ badgeKey, size, threshold, weightUnit, locked, accessibilityLabel, relief = false }: Props) {
  const look: BadgeLook = badgeKey
    ? badgeLook(badgeKey, { threshold, weightUnit, locked })
    : { art: UNFOUND_HIDDEN, metal: 'locked', stamp: '', top: false };
  const art = BADGE_ART[look.art];
  const { band } = BADGE_METALS[look.metal];
  const crown = look.top && look.metal === 'marble' ? (art.crown ?? ROUND_CROWN) : null;
  const unfound = look.art === UNFOUND_HIDDEN;
  const bar = look.plates ? PLATE_BARS[look.plates - 1] : look.art === 'h_emb' ? LEAP_PEG : null;
  // Never left unset: react-native-svg keeps a G's old transform when the prop
  // goes away, so a badge redrawn as one with no icon move (the plate's bar)
  // kept the last one's and the bar drew off to the side
  const iconT = art.iconT ? `translate(${art.iconT[0]} ${art.iconT[1]}) scale(${art.iconT[2]})` : 'translate(0 0)';
  // Painted light and shade: the relief map is lit by the 3D scene instead
  const lit = !relief;

  return (
    <Svg
      width={size}
      height={size}
      viewBox={BADGE_VIEWBOX}
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
    >
      <MetalDefs metal={look.metal} relief={relief} />
      {lit && crown && <OliveCrown d={crown} />}
      {lit && <Path d={art.shape} fill={SHADOW} transform="translate(0.8 1.6)" />}
      {lit && <Path d={art.shape} fill="none" stroke={EDGE} strokeWidth={4.4} strokeLinejoin="round" />}
      <Path d={art.shape} fill="url(#face)" stroke="url(#rim)" strokeWidth={3} strokeLinejoin="round" />
      <Path d={art.shape} fill="url(#glint)" />
      <Path d={art.shape} fill="url(#gloss)" />
      {lit && look.metal === 'marble' && (
        <Path d={MARBLE_VEINS} fill="none" stroke={MARBLE_VEIN} strokeWidth={0.6} opacity={0.6} />
      )}
      {band[0] > 0 && !!art.band && (
        <>
          {/* Raised like the rim: its shadow falls below and right */}
          {lit && <KeyBand artKey={look.art} d={art.band} width={band[0]} pattern={band[1]} paint={EDGE} transform="translate(0.4 0.55)" />}
          <KeyBand artKey={look.art} d={art.band} width={band[0]} pattern={band[1]} paint="url(#rim)" />
        </>
      )}
      {!!art.extra && (
        <Path d={art.extra} fill="none" stroke="url(#rim)" strokeWidth={2.4} strokeLinecap="round" />
      )}
      {!!art.detail && (
        <>
          {/* Cut in: the wall away from the light in shadow, the near one lit */}
          {lit && <Path d={art.detail} fill="none" stroke={EDGE} strokeWidth={0.85} strokeLinecap="round" transform="translate(-0.15 -0.15)" />}
          {lit && <Path d={art.detail} fill="none" stroke={LIGHT} strokeWidth={0.85} strokeLinecap="round" transform="translate(0.15 0.15)" />}
          <Path d={art.detail} fill="none" stroke={lit ? 'url(#ink)' : RELIEF_CUT} strokeWidth={0.85} strokeLinecap="round" opacity={lit ? 0.8 : 1} />
        </>
      )}
      {!!art.icon && (
        <G transform={iconT}>
          {/* Raised: dark below-right, light above-left, then the icon */}
          {lit && <Path d={art.icon} fill="none" stroke={EDGE} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" transform="translate(0.6 0.8)" />}
          {lit && <Path d={art.icon} fill="none" stroke={LIGHT} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" transform="translate(-0.4 -0.5)" />}
          <Path d={art.icon} fill="none" stroke="url(#iconInk)" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
        </G>
      )}
      {bar && (
        <>
          {lit && <Path d={bar} fill="rgba(0,0,0,0.5)" transform="translate(0.5 0.6)" />}
          {lit && <Path d={bar} fill={LIGHT} transform="translate(-0.3 -0.35)" />}
          <Path d={bar} fill="url(#ink)" />
        </>
      )}
      {unfound && (
        <SvgText x={32} y={36} fill="url(#ink)" textAnchor="middle" {...STAMP_FONT}>?</SvgText>
      )}
      {!!look.label && (
        <>
          {lit && (
            <SvgText x={32.35} y={23.95} fill={EDGE} textAnchor="middle" fontSize={5.4} fontWeight="800" letterSpacing={0.8}>
              {look.label}
            </SvgText>
          )}
          {lit && (
            <SvgText x={31.8} y={23.25} fill={LIGHT} textAnchor="middle" fontSize={5.4} fontWeight="800" letterSpacing={0.8}>
              {look.label}
            </SvgText>
          )}
          <SvgText x={32} y={23.5} fill="url(#ink)" textAnchor="middle" fontSize={5.4} fontWeight="800" letterSpacing={0.8}>
            {look.label}
          </SvgText>
        </>
      )}
      {!!look.stamp && (
        <>
          {/* Struck up: dark below and right, lit above and left */}
          {lit && <SvgText x={32.4} y={art.stampY + 0.6} fill={EDGE} textAnchor="middle" {...STAMP_FONT}>{look.stamp}</SvgText>}
          {lit && <SvgText x={31.7} y={art.stampY - 0.35} fill={LIGHT} textAnchor="middle" {...STAMP_FONT}>{look.stamp}</SvgText>}
          <SvgText x={32} y={art.stampY} fill="url(#ink)" textAnchor="middle" {...STAMP_FONT}>{look.stamp}</SvgText>
        </>
      )}
    </Svg>
  );
}

export default memo(AchievementBadge);
