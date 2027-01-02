import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, type Colors } from '../../context/ThemeContext';
import { spacing, radius } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { amountText, badgeDate, goalText, rungProgress, towardNext, type LadderBadge, type Track } from '../../utils/achievements';
import { climbPosition, climbValue } from '../../utils/achievementClimb';
import { holdSnapshots } from './badge3d/snapshots';
import { motionTiming, reduceMotion } from '../../utils/motion';
import { badgeAccessibilityLabel } from '../../constants/achievements';
import type { DistanceUnit } from '../../utils/units';
import LitBadge from './LitBadge';
import BadgeRing from './BadgeRing';

interface Props {
  track: Track;
  weightUnit: string;
  distanceUnit: DistanceUnit;
  note?: string;
  onOpen: (badge: LadderBadge) => void;
}

const ROW_HEIGHT = 92;
const ROW_BADGE = 64;
const RAIL_WIDTH = 44;
const LINE = 4;
const DOT = 12;
const MARKER_HEIGHT = 22;
const START_DELAY_MS = 200;
// Paced by the rungs climbed, so one rung doesn't crawl and a long ladder doesn't drag
const CLIMB_BASE_MS = 500;
const CLIMB_PER_RUNG_MS = 160;
const CLIMB_MAX_MS = 1600;
// Gentler than EASE_IN_OUT, whose slow first quarter read as a stall after the delay
const CLIMB_EASE = Easing.bezier(0.4, 0, 0.2, 1);

/** Split out so the count can tick without re-rendering the ladder */
function ClimbCount({ progress, track, unit, distanceUnit, style }: {
  progress: Animated.Value; track: Track; unit: string; distanceUnit: DistanceUnit; style: object;
}) {
  const [at, setAt] = useState(reduceMotion() ? 1 : 0);
  useEffect(() => {
    const id = progress.addListener(({ value }) => setAt(value));
    return () => progress.removeListener(id);
  }, [progress]);
  const total = towardNext(track);
  const shown = at >= 1 ? total : Math.round(climbValue(track, climbPosition(track) * at));
  return (
    <Text style={style} accessibilityLabel={amountText(track.track, total, unit, distanceUnit)} numberOfLines={1} adjustsFontSizeToFit>
      {amountText(track.track, shown, unit, distanceUnit)}
    </Text>
  );
}

/**
 * A track's ladder, climbed from the bottom: the line rises past each badge
 * earned to where the user is now, the count at the top rising with it.
 */
export default function AchievementClimb({ track, weightUnit, distanceUnit, note, onOpen }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const progress = useRef(new Animated.Value(reduceMotion() ? 1 : 0)).current;
  const scrollRef = useRef<ScrollView>(null);
  const layout = useRef({ viewport: 0, content: 0 });
  const [ready, setReady] = useState(false);
  const following = useRef(true);
  const [away, setAway] = useState(false);

  const position = climbPosition(track);
  // A badge sits at the middle of its row and the start one row below the first badge
  const ladderHeight = track.badges.length * ROW_HEIGHT + ROW_HEIGHT / 2;
  const climbed = position * ROW_HEIGHT;
  const climbedRef = useRef(climbed);
  climbedRef.current = climbed;
  const climbMs = Math.min(CLIMB_MAX_MS, CLIMB_BASE_MS + position * CLIMB_PER_RUNG_MS);
  const climbMsRef = useRef(climbMs);
  climbMsRef.current = climbMs;

  const scrollFor = (p: number) => {
    const { viewport, content } = layout.current;
    const markerY = content - styles.scroll.paddingBottom - climbedRef.current * p;
    return Math.max(0, Math.min(content - viewport, markerY - viewport / 2));
  };
  const scrollForRef = useRef(scrollFor);
  scrollForRef.current = scrollFor;

  // No badge pictures drawn while the screen slides in and climbs: each one
  // takes the JS thread the climb runs on, and it stuttered
  const releasePictures = useRef<(() => void) | null>(null);
  useEffect(() => {
    releasePictures.current = holdSnapshots();
    return () => releasePictures.current?.();
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (reduceMotion()) {
      scrollRef.current?.scrollTo({ y: scrollForRef.current(1), animated: false });
      following.current = false;
      releasePictures.current?.();
      return;
    }
    scrollRef.current?.scrollTo({ y: scrollForRef.current(0), animated: false });
    const id = progress.addListener(({ value }) => {
      if (following.current) scrollRef.current?.scrollTo({ y: scrollForRef.current(value), animated: false });
    });
    // Not the native driver: the count and the scroll read every frame in JS, and the line must match them
    const anim = motionTiming(progress, {
      toValue: 1, duration: climbMsRef.current, delay: START_DELAY_MS, easing: CLIMB_EASE, useNativeDriver: false,
    });
    anim.start(({ finished }) => {
      if (finished) following.current = false;
      releasePictures.current?.();
    });
    return () => { anim.stop(); progress.removeListener(id); };
  }, [ready, progress]);

  const measured = (part: Partial<typeof layout.current>) => {
    Object.assign(layout.current, part);
    if (layout.current.viewport > 0 && layout.current.content > 0) setReady(true);
  };

  const onScroll = (y: number) => {
    if (following.current) return;
    setAway(Math.abs(y - scrollFor(1)) > layout.current.viewport / 2);
  };

  return (
    <View style={styles.container}>
      <View style={styles.top}>
        <ClimbCount progress={progress} track={track} unit={track.unit} distanceUnit={distanceUnit} style={styles.count} />
        {!!note && <Text style={styles.muted}>{note}</Text>}
      </View>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        onLayout={e => measured({ viewport: e.nativeEvent.layout.height })}
        onContentSizeChange={(_w, h) => measured({ content: h })}
        onScrollBeginDrag={() => { following.current = false; }}
        onScroll={e => onScroll(e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={32}
      >
        <View style={{ height: ladderHeight }}>
          <View style={[styles.line, { height: track.badges.length * ROW_HEIGHT, backgroundColor: colors.border }]} />
          <Animated.View
            style={[styles.line, styles.fill, { height: climbed, transform: [{ scaleY: progress }] }]}
          />
          {[...track.badges].reverse().map(b => (
            <Row
              key={b.key} badge={b} track={track} progress={progress} position={position}
              weightUnit={weightUnit} distanceUnit={distanceUnit} styles={styles} onOpen={onOpen}
            />
          ))}
          <Animated.View
            pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
            style={[styles.marker, {
              transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, -climbed] }) }],
            }]}
          >
            <Text style={styles.markerText} maxFontSizeMultiplier={1}>YOU</Text>
          </Animated.View>
        </View>
      </ScrollView>
      {away && (
        <TouchableOpacity
          style={styles.backToYou} accessibilityRole="button"
          onPress={() => scrollRef.current?.scrollTo({ y: scrollFor(1), animated: !reduceMotion() })}
        >
          <Ionicons name="locate-outline" size={16} color={colors.accentText} />
          <Text style={styles.backToYouText}>Back to you</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

function Row({ badge: b, track, progress, position, weightUnit, distanceUnit, styles, onOpen }: {
  badge: LadderBadge; track: Track; progress: Animated.Value; position: number; weightUnit: string;
  distanceUnit: DistanceUnit; styles: ReturnType<typeof createStyles>; onOpen: (b: LadderBadge) => void;
}) {
  const isNext = track.next?.key === b.key;
  // The point in the climb when the line reaches this badge; never, for one above the user
  const reachedAt = position > 0 && b.rung <= position ? b.rung / position : null;
  const lit = reachedAt == null ? 0
    : progress.interpolate({ inputRange: [reachedAt - 0.02, reachedAt], outputRange: [0, 1], extrapolate: 'clamp' });
  const scale = reachedAt == null ? 1 : progress.interpolate({
    inputRange: [reachedAt - 0.1, reachedAt - 0.04, reachedAt], outputRange: [1, 1.12, 1], extrapolate: 'clamp',
  });
  const goal = goalText(track.track, b.threshold, track.unit, distanceUnit);

  return (
    <TouchableOpacity
      style={styles.row} onPress={() => onOpen(b)} accessibilityRole="button"
      accessibilityLabel={`${badgeAccessibilityLabel(b.title, {
        earnedAt: b.earned_at, value: track.value, threshold: b.threshold,
      })}, ${goal}${isNext ? `, next, ${amountText(track.track, track.next!.remaining, track.unit, distanceUnit)} to go` : ''}`}
    >
      <View style={styles.rail}>
        <View style={styles.dot} />
        <Animated.View style={[styles.dot, styles.dotLit, { opacity: lit }]} />
      </View>
      <Animated.View style={{ transform: [{ scale }] }}>
        {isNext
          ? <BadgeRing badgeKey={b.key} threshold={b.threshold} weightUnit={weightUnit} progress={rungProgress(track)} size={ROW_BADGE} />
          : <LitBadge badgeKey={b.key} threshold={b.threshold} weightUnit={weightUnit} size={ROW_BADGE} locked={!b.earned} />}
      </Animated.View>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>{b.title}</Text>
        <Text style={styles.muted} numberOfLines={1}>{goal}</Text>
        {isNext && (
          <Text style={styles.toGo} numberOfLines={1}>
            {amountText(track.track, track.next!.remaining, track.unit, distanceUnit)} to go
          </Text>
        )}
        {b.earned && !!b.earned_at && <Text style={styles.muted} numberOfLines={1}>{badgeDate(b.earned_at)}</Text>}
      </View>
    </TouchableOpacity>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  container: { flex: 1 },
  top: { paddingHorizontal: spacing.md, paddingBottom: spacing.sm, gap: spacing.xs },
  count: { fontSize: typography.fontSize.xxl, fontWeight: '800', color: colors.textPrimary, fontVariant: ['tabular-nums'] },
  muted: { fontSize: typography.fontSize.xs + 1, color: colors.textSecondary },
  scroll: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  line: { position: 'absolute', bottom: 0, left: (RAIL_WIDTH - LINE) / 2, width: LINE, borderRadius: LINE / 2 },
  fill: { backgroundColor: colors.accent, transformOrigin: 'bottom' },
  row: { flexDirection: 'row', alignItems: 'center', height: ROW_HEIGHT },
  rail: { width: RAIL_WIDTH, alignItems: 'center', justifyContent: 'center' },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: colors.background, borderWidth: 2, borderColor: colors.border },
  dotLit: { position: 'absolute', backgroundColor: colors.accent, borderColor: colors.accent },
  marker: {
    position: 'absolute', left: 0, bottom: -MARKER_HEIGHT / 2, width: RAIL_WIDTH, height: MARKER_HEIGHT,
    borderRadius: radius.full, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center',
  },
  markerText: { fontSize: typography.fontSize.xs, fontWeight: '800', color: colors.accentText },
  rowText: { flex: 1, gap: 2, marginLeft: spacing.sm + 4 },
  rowTitle: { fontSize: typography.fontSize.md, fontWeight: '700', color: colors.textPrimary },
  toGo: { fontSize: typography.fontSize.sm, fontWeight: '600', color: colors.accent },
  backToYou: {
    position: 'absolute', bottom: spacing.lg, alignSelf: 'center', minHeight: 44, flexDirection: 'row', alignItems: 'center',
    gap: spacing.xs, paddingHorizontal: spacing.md, borderRadius: radius.full, backgroundColor: colors.accent,
  },
  backToYouText: { fontSize: typography.fontSize.sm, fontWeight: '700', color: colors.accentText },
});
