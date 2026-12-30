import React, { memo, useMemo } from 'react';
import Svg, { Defs, G, LinearGradient, Line, Path, Stop, Text as SvgText } from 'react-native-svg';
import { BADGE_ART, BADGE_METALS, GLOSS_STOPS, ROUND_CROWN, type BadgeArtKey, type GradientStop } from '../../constants/badgeArt';
import {
  BACK_INK, BADGE_MEANINGS, RELIEF_BACK, RELIEF_ENGRAVED, RELIEF_RAISED, UNFOUND_HIDDEN, UNFOUND_HIDDEN_BACK, badgeLook,
} from '../../constants/achievements';
import { layoutBack, type BackLayout, type BackLineSpec } from '../../utils/badgeBackLayout';
import { BADGE_VIEWBOX, KeyBand, gradientStops } from './AchievementBadge';
import OliveCrown from './OliveCrown';

// An engraving's walls: the one facing away from the top-left light in shadow, the other catching it
const CUT_SHADOW = 'rgba(0,0,0,0.6)';
const CUT_LIGHT = 0.22;
const ENGRAVED_SHADE = 'rgba(0,0,0,0.38)';
const ENGRAVED_LIP = 0.45;

/** x mirrored about the badge's centre line: the outline as seen from behind */
export const BACK_MIRROR = 'translate(64 0) scale(-1 1)';

interface Props {
  /** Omit for an unfound hidden badge */
  badgeKey?: string;
  size: number;
  title: string;
  threshold?: number;
  weightUnit?: string;
  /** Earned: the date as shown, the workout's name (null once it's deleted) and which number it was */
  earned?: { date: string; workoutName?: string | null; countLine?: string | null };
  /** Locked: the plain threshold ("250 workouts"), "137 so far", "113 to go" */
  progress?: { goal: string; soFar?: string | null; toGo?: string | null };
  accessibilityLabel?: string;
  /** The 3D badge's relief map, not the back (see MetalDefs in AchievementBadge) */
  relief?: boolean;
  /**
   * The 3D badge's back: the lettering painted as the field in shadow, not
   * in bright ink, and the scene lights the cut (the relief map sinks it)
   */
  engraved?: boolean;
}

export function backLines(props: Pick<Props, 'badgeKey' | 'title' | 'earned' | 'progress'>): BackLineSpec[] {
  const { badgeKey, title, earned, progress } = props;
  // A long single word (DODEKATHEON) can't wrap, so the name may shrink further than the rest
  const name: BackLineSpec = { name: true, text: title.toUpperCase(), size: 4.6, floor: 0.62, weight: '800', spacing: 0.9, tone: 'strong', emboss: true, ruleAfter: true, maxLines: 2 };
  if (!badgeKey) {
    return [
      { ...name, text: 'HIDDEN', keep: 2 },
      { text: UNFOUND_HIDDEN_BACK, size: 3, weight: '500', tone: 'soft', italic: true, maxLines: 3 },
    ];
  }
  const meaning = BADGE_MEANINGS[badgeKey];
  const lines: BackLineSpec[] = [name];
  if (earned) {
    lines.push({ text: 'EARNED', label: true, size: 2.9, weight: '600', spacing: 0.5, tone: 'soft', keep: 1 });
    // On a narrow outline the date breaks after the day ("Sep 28," over "2026")
    lines.push({ text: earned.date, size: 4.4, weight: '800', tone: 'strong', emboss: true, maxLines: 2, keep: 2 });
    if (earned.workoutName) lines.push({ text: earned.workoutName, size: 3.2, weight: '700', tone: 'strong', ellipsize: true });
    if (earned.countLine) lines.push({ text: earned.countLine, size: 3, weight: '500', tone: 'strong', maxLines: 2 });
  } else {
    lines.push({ text: 'NOT YET', label: true, size: 2.9, weight: '600', spacing: 0.5, tone: 'soft', keep: 2 });
    // A feat's goal is a sentence ("Deadlifted twice your bodyweight"), so it may wrap
    if (progress?.goal) lines.push({ text: progress.goal, size: 4.4, weight: '800', tone: 'strong', emboss: true, maxLines: 3, keep: 1 });
    if (progress?.soFar) lines.push({ text: progress.soFar, size: 3.2, weight: '700', tone: 'strong', maxLines: 2 });
    if (progress?.toGo) lines.push({ text: progress.toGo, size: 3, weight: '500', tone: 'strong', maxLines: 2 });
  }
  if (meaning) {
    lines[lines.length - 1] = { ...lines[lines.length - 1], ruleAfter: true };
    lines.push({ text: meaning, size: 2.5, weight: '500', italic: true, tone: 'soft', maxLines: 3, meaning: true });
  }
  return lines;
}

/** An outline's text rows seen from behind: the back is the face turned over, so its outline is mirrored */
export function backRowsFor(shape: BadgeArtKey): [number, number][] {
  return BADGE_ART[shape].backRows.map(([c, h]) => [64 - c, h]);
}

/** The lines a back had no room for, as plain text: the name as titled, a label run into its line */
export function underLines(under: BackLineSpec[], title: string): { text: string; kind: 'name' | 'line' | 'meaning' }[] {
  const out: { text: string; kind: 'name' | 'line' | 'meaning' }[] = [];
  let label = '';
  for (const l of under) {
    if (l.label) {
      if (label) out.push({ text: label, kind: 'line' });
      label = l.text.charAt(0) + l.text.slice(1).toLowerCase();
    } else if (l.name || l.meaning) {
      if (label) out.push({ text: label, kind: 'line' });
      label = '';
      out.push({ text: l.name ? title : l.text, kind: l.name ? 'name' : 'meaning' });
    } else {
      out.push({ text: label ? `${label}: ${l.text}` : l.text, kind: 'line' });
      label = '';
    }
  }
  if (label) out.push({ text: label, kind: 'line' });
  return out;
}

export interface FittedBack {
  layout: BackLayout;
  /** What the back had no room for, printed under the badge instead */
  under: BackLineSpec[];
}

/**
 * The back's layout on the badge's own outline: a badge turned over is the
 * same object. It gives up the meaning, then everything but the date earned
 * (or "Not yet" and the goal), then all but the date; what it gives up goes
 * under the badge. An outline with no room at all (the crescent) is left plain.
 */
export function fitBack(art: BadgeArtKey, specs: BackLineSpec[]): FittedBack {
  const rows = backRowsFor(art);
  const tries = [specs, specs.filter(s => !s.meaning), specs.filter(s => s.keep), specs.filter(s => s.keep === 2)];
  for (const lines of tries) {
    if (!lines.length) continue;
    const layout = layoutBack(rows, lines);
    if (layout) return { layout, under: specs.filter(s => !lines.includes(s)) };
  }
  return { layout: { lines: [], rules: [] }, under: specs };
}

function BadgeBack({ badgeKey, size, title, threshold, weightUnit, earned, progress, accessibilityLabel, relief = false, engraved = false }: Props) {
  const look = badgeKey
    ? badgeLook(badgeKey, { threshold, weightUnit, locked: !earned })
    : { art: UNFOUND_HIDDEN as BadgeArtKey, metal: 'locked' as const, top: false };
  const ink = BACK_INK[look.metal];
  const rim = BADGE_METALS[look.metal].rim;

  const fitted = useMemo(
    () => fitBack(look.art, backLines({ badgeKey, title, earned, progress })),
    [look.art, badgeKey, title, earned?.date, earned?.workoutName, earned?.countLine, progress?.goal, progress?.soFar, progress?.toGo],
  );
  const art = BADGE_ART[look.art];
  const crown = look.top && look.metal === 'marble' ? (art.crown ?? ROUND_CROWN) : null;
  // Painted light and shade: the 3D scene lights the relief map, and the engraving, instead
  const lit = !relief;
  const cutPainted = lit && !engraved;
  // Engraved, the field is bare metal in the rim's mid tone, as the rim is
  // in 3D: the scene's lights grade it, and the letters are cut into it
  const bare = rim.find(s => s[0] === 0.45)?.[1] ?? rim[0][1];
  const faceStops: GradientStop[] = relief
    ? [[0, RELIEF_BACK], [1, RELIEF_BACK]]
    : engraved
      ? [[0, bare], [1, bare]]
      : [[0, ink.faceTop], [0.6, ink.faceMid], [1, ink.faceEnd]];

  return (
    <Svg
      width={size}
      height={size}
      viewBox={BADGE_VIEWBOX}
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
    >
      <Defs>
        {/* Lit from the other side: the back is the face turned over. These sit
            inside the mirror, so x runs the other way to read as before */}
        <LinearGradient id="back" x1="0" y1="0" x2="1" y2="1">{gradientStops(faceStops)}</LinearGradient>
        <LinearGradient id="rim" x1="1" y1="0" x2="0" y2="1">
          {gradientStops(relief ? [[0, RELIEF_RAISED], [1, RELIEF_RAISED]] : rim)}
        </LinearGradient>
        <LinearGradient id="gloss" x1="0" y1="0" x2="0" y2="1">
          {gradientStops(relief || engraved ? [[0, '#000', 0], [1, '#000', 0]] : GLOSS_STOPS)}
        </LinearGradient>
      </Defs>
      {/* The outline turned over, fittings and all, so the badge is one object from either side */}
      {lit && <G transform={BACK_MIRROR}>{crown && <OliveCrown d={crown} mirrored />}</G>}
      {lit && (
        <G transform="translate(0.8 1.6)">
          <Path d={art.shape} fill="rgba(0,0,0,0.45)" transform={BACK_MIRROR} />
        </G>
      )}
      <G transform={BACK_MIRROR}>
        {/* Under the plate: only the parts outside the outline (a hanger, a finial) show from behind */}
        {!!art.extra && (
          <Path d={art.extra} fill="none" stroke="url(#rim)" strokeWidth={2.4} strokeLinecap="round" />
        )}
        {lit && <Path d={art.shape} fill="none" stroke="rgba(0,0,0,0.55)" strokeWidth={4.4} strokeLinejoin="round" />}
        <Path d={art.shape} fill="url(#back)" stroke="url(#rim)" strokeWidth={3} strokeLinejoin="round" />
        <Path d={art.shape} fill="url(#gloss)" />
        {/* Engraved, the border is cut in and shaded like the letters: raised in
            the field's own metal, it showed only by its shading, and the lit
            side's highlight matched the field, so half the border vanished */}
        {!!art.band && (
          <KeyBand
            artKey={look.art} d={art.band} width={1.2} pattern="1.2 1"
            paint={relief ? RELIEF_ENGRAVED : engraved ? ENGRAVED_SHADE : 'url(#rim)'}
          />
        )}
      </G>
      {fitted.layout.rules.map((r, i) => (
        <React.Fragment key={`r${i}`}>
          {cutPainted && <Line x1={r.x1} x2={r.x2} y1={r.y - 0.12} y2={r.y - 0.12} stroke={CUT_SHADOW} strokeWidth={0.4} />}
          {cutPainted && <Line x1={r.x1} x2={r.x2} y1={r.y + 0.12} y2={r.y + 0.12} stroke={ink.strong} strokeWidth={0.4} opacity={CUT_LIGHT} />}
          <Line
            x1={r.x1} x2={r.x2} y1={r.y} y2={r.y} strokeWidth={0.4}
            stroke={relief ? RELIEF_ENGRAVED : engraved ? ENGRAVED_SHADE : ink.rule} opacity={cutPainted ? 0.7 : 1}
          />
        </React.Fragment>
      ))}
      {fitted.layout.lines.map((l, i) => {
        const color = l.tone === 'strong' ? ink.strong : ink.soft;
        // The cut's walls: a hairline, about a device pixel. Wider, they read as
        // a raised letter's side rather than a cut
        const lip = l.emboss ? 0.14 : 0.1;
        const text = {
          textAnchor: 'middle' as const, fontSize: l.size, fontWeight: l.weight, letterSpacing: l.spacing,
          fontStyle: l.italic ? 'italic' as const : 'normal' as const,
        };
        if (relief) return <SvgText key={`l${i}`} x={l.x} y={l.y} fill={RELIEF_ENGRAVED} {...text}>{l.text}</SvgText>;
        if (engraved) {
          return (
            <React.Fragment key={`l${i}`}>
              {/* The cut's lower wall faces the light: a bright lip under the letter's shaded floor */}
              <SvgText x={l.x + lip * 1.4} y={l.y + lip * 1.4} fill="#fff" opacity={ENGRAVED_LIP} {...text}>{l.text}</SvgText>
              {/* Field under the floor, so the lip shows only past its edge */}
              <SvgText x={l.x} y={l.y} fill={bare} {...text}>{l.text}</SvgText>
              <SvgText x={l.x} y={l.y} fill={ENGRAVED_SHADE} {...text}>{l.text}</SvgText>
            </React.Fragment>
          );
        }
        return (
          <React.Fragment key={`l${i}`}>
            <Defs>
              {/* A V-cut lit from the top left: the upper wall faces away, the lower one catches the light */}
              <LinearGradient id={`cut${i}`} gradientUnits="userSpaceOnUse" x1="0" y1={l.y - l.size * 0.75} x2="0" y2={l.y}>
                <Stop offset={0} stopColor={color} stopOpacity={0.5} />
                <Stop offset={0.55} stopColor={color} stopOpacity={0.85} />
                <Stop offset={1} stopColor={color} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <SvgText x={l.x - lip} y={l.y - lip} fill={CUT_SHADOW} {...text}>{l.text}</SvgText>
            <SvgText x={l.x + lip} y={l.y + lip} fill={ink.strong} opacity={CUT_LIGHT} {...text}>{l.text}</SvgText>
            <SvgText x={l.x} y={l.y} fill={ink.faceEnd} {...text}>{l.text}</SvgText>
            <SvgText x={l.x} y={l.y} fill={`url(#cut${i})`} {...text}>{l.text}</SvgText>
          </React.Fragment>
        );
      })}
    </Svg>
  );
}

export default memo(BadgeBack);
