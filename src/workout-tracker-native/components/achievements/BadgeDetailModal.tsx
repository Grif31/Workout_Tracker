import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, type Colors } from '../../context/ThemeContext';
import { spacing, radius } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import AchievementBadge from './AchievementBadge';
import BadgeBack, { backLines, fitBack, underLines } from './BadgeBack';
import FlipBadge from './FlipBadge';
import LitBadge, { BadgePicture } from './LitBadge';
import { badge3dLook, holdSnapshots, useBadgeSnapshot } from './badge3d/snapshots';
import { detailBadgeSize } from './badge3d/frame';
import { reduceMotion } from '../../utils/motion';
import AchievementShareCard from '../share/AchievementShareCard';
import { captureAndShare } from '../../utils/shareCapture';
import { amountText, badgeDate, badgeProgress, earnedLine, goalText, shareLine, type EarnedState, type LadderBadge, type Track } from '../../utils/achievements';
import { UNFOUND_HIDDEN, badgeAccessibilityLabel, badgeLook } from '../../constants/achievements';
import type { BadgeArtKey } from '../../constants/badgeArt';
import type { DistanceUnit } from '../../utils/units';

/** What a tap on any badge opens with */
export interface BadgeDetail {
  /** Omit for an unfound hidden badge */
  key?: string;
  title: string;
  threshold?: number;
  unit: string;
  /** The ladder's lifetime value, for "137 so far" on a locked rung */
  value?: number;
  state?: EarnedState;
  /** The badge's ladder, for the strip that steps through it */
  track?: Track;
}

interface Props {
  detail: BadgeDetail | null;
  weightUnit: string;
  distanceUnit: DistanceUnit;
  onClose: () => void;
  onViewWorkout?: (workoutId: number, cardio: boolean) => void;
}

const STRIP_BADGE = 48;
const STRIP_ITEM = STRIP_BADGE + spacing.sm;
/** A press this soon after a drag is the drag's own lift, not a tap */
const DRAG_PRESS_MS = 250;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const LIFT_IN = { duration: 280, easing: EASE_OUT };
const STEP_IN = { duration: 220, easing: EASE_OUT };
/** How far a badge stepped to from the strip slides in from, toward where it was picked */
const STEP_SHIFT = 28;

/** The page rises a little as it fades in: lifted, not dropped in place. Instant with Reduce Motion. */
function LiftIn({ children }: { children: React.ReactNode }) {
  const p = useSharedValue(0);
  useEffect(() => { p.set(withTiming(1, LIFT_IN)); }, [p]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - p.get()) * 16 }, { scale: 0.96 + p.get() * 0.04 }],
  }));
  return <Reanimated.View style={[liftStyles.stretch, style]}>{children}</Reanimated.View>;
}

/** A badge stepped to from the strip comes in from the side it sits on there */
function StepIn({ dir, children }: { dir: number; children: React.ReactNode }) {
  const p = useSharedValue(dir ? 0 : 1);
  useEffect(() => { if (dir) p.set(withTiming(1, STEP_IN)); }, [dir, p]);
  const style = useAnimatedStyle(() => ({
    opacity: p.get(),
    transform: [{ translateX: (1 - p.get()) * dir * STEP_SHIFT }],
  }));
  return <Reanimated.View style={style}>{children}</Reanimated.View>;
}

const UNDER_STYLE = { name: 'underName', date: 'underDate', line: 'underLine', meaning: 'underMeaning' } as const;

const liftStyles = StyleSheet.create({ stretch: { alignSelf: 'stretch' } });

/**
 * The badge on a page of its own, face up. Tapping it turns it over to its
 * engraved back, dragging spins it, the strip steps through its ladder; the
 * back arrow puts it away. Never a slide-up sheet (TODO §27).
 */
export default function BadgeDetailModal({ detail: opened, weightUnit, distanceUnit, onClose, onViewWorkout }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const inner = width - spacing.lg * 2;
  // Shared with the saved pictures, which are drawn at this size to hand over 1:1
  const size = detailBadgeSize(width, height);
  const [flipped, setFlipped] = useState(false);
  const shareRef = useRef<View>(null);
  const lastDrag = useRef(0);
  // The badge stepped to from the strip, in place of the one opened
  const [stepped, setStepped] = useState<LadderBadge | null>(null);
  // -1 or 1: the side of the current badge the strip's pick was on
  const [stepDir, setStepDir] = useState(0);
  const detail: BadgeDetail | null = opened && stepped
    ? { ...opened, key: stepped.key, title: stepped.title, threshold: stepped.threshold, value: opened.track?.value, state: stepped }
    : opened;
  const spec = detail ? { badgeKey: detail.key, threshold: detail.threshold, weightUnit, locked: !detail.state?.earned } : null;
  // The live 3D badge takes a moment to build: its saved picture stands in
  // until then. Not drawn yet, it's next in line for the next time it opens
  const pictures = useBadgeSnapshot(spec, true);
  // Drawing pictures meanwhile would compete with building the live badge
  useEffect(() => (opened ? holdSnapshots() : undefined), [opened]);

  // Face up until turned. Reset on close, not on open: this component
  // outlives the modal, and a reset on open let the next badge render back
  // side up for a frame first
  useEffect(() => {
    if (!opened) { setFlipped(false); setStepped(null); setStepDir(0); }
  }, [opened]);

  // Face up, and left there: someone stepping through is comparing the faces
  const step = (badge: LadderBadge) => {
    const badges = opened?.track?.badges ?? [];
    const from = badges.findIndex(b => b.key === (stepped ?? opened)?.key);
    setFlipped(false);
    setStepDir(badges.findIndex(b => b.key === badge.key) > from ? 1 : -1);
    setStepped(badge);
  };

  if (!detail) return null;

  const earned = !!detail.state?.earned;
  const track = detail.key ? detail.key.slice(0, detail.key.lastIndexOf('_')) : '';
  const isLadder = detail.threshold != null;
  const what = detail.key ? earnedLine(detail.key, detail.threshold, detail.unit, distanceUnit) : '';

  const earnedBack = earned && detail.state?.earned_at
    ? { date: badgeDate(detail.state.earned_at), workoutName: detail.state.workout_name, countLine: what || null }
    : undefined;
  const progress = !earned && detail.key
    ? isLadder
      ? {
        goal: goalText(track, detail.threshold!, detail.unit, distanceUnit),
        soFar: detail.value != null ? `${amountText(track, detail.value, detail.unit, distanceUnit)} so far` : null,
        toGo: detail.value != null
          ? `${amountText(track, Math.max(0, detail.threshold! - detail.value), detail.unit, distanceUnit)} to go`
          : null,
      }
      : { goal: what }
    : undefined;

  const label = badgeAccessibilityLabel(detail.title, {
    earnedAt: detail.state?.earned_at,
    value: detail.value, threshold: detail.threshold,
    hiddenUnfound: !detail.key,
  });
  const backLabel = [
    `Back of ${detail.key ? detail.title : 'a hidden badge'}`,
    earnedBack && `earned ${earnedBack.date}`,
    earnedBack?.workoutName && `on ${earnedBack.workoutName}`,
    earnedBack?.countLine,
    progress?.goal, progress?.soFar, progress?.toGo,
  ].filter(Boolean).join(', ');

  const workoutId = detail.state?.workout_id;
  const canShare = earned && !!detail.key;
  const look = detail.key
    ? badgeLook(detail.key, { threshold: detail.threshold, weightUnit, locked: !earned })
    : { art: UNFOUND_HIDDEN as BadgeArtKey, metal: 'locked' as const };
  const fittedBack = fitBack(look.art, backLines({ badgeKey: detail.key, title: detail.title, earned: earnedBack, progress }));
  // The title and date earned always show under the badge; the rest of the
  // back shows here only when the outline had no room for it
  const under = [
    { text: detail.title, kind: 'name' as const },
    ...(earnedBack ? [{ text: `Earned ${earnedBack.date}`, kind: 'date' as const }] : []),
    ...underLines(
      fittedBack.under.filter(l => !l.name && !(earnedBack && (l.text === 'EARNED' || l.text === earnedBack.date))),
      detail.title,
    ),
  ];
  const strip = opened?.track && opened.track.badges.length > 1 ? opened.track.badges : null;
  const toward = opened?.track && detail.key ? badgeProgress(opened.track, detail.key, distanceUnit) : null;
  const openedAt = strip ? strip.findIndex(b => b.key === opened!.key) : 0;
  // Clamped here: a native scroll view doesn't reliably clamp its initial offset
  const stripMax = strip ? Math.max(0, strip.length * STRIP_ITEM - inner) : 0;

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      {canShare && (
        // Off screen, for the capture. Inside the Modal, so it's mounted only while the badge is open
        <View style={styles.offscreen} collapsable={false} pointerEvents="none">
          <AchievementShareCard
            ref={shareRef}
            badgeKey={detail.key!}
            title={detail.title}
            threshold={detail.threshold}
            weightUnit={weightUnit}
            line={shareLine(detail.key!, detail.threshold, detail.unit, distanceUnit, detail.state?.earned_at ?? null)}
            accentColor={colors.accentDark}
          />
        </View>
      )}
      {/* A Modal is its own root on Android, outside the app's gesture root */}
      <GestureHandlerRootView style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.headerButton} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8}>
            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          {canShare && (
            <TouchableOpacity
              style={styles.headerButton}
              onPress={() => captureAndShare(shareRef, 'Share your badge')}
              accessibilityRole="button" accessibilityLabel="Share" hitSlop={8}
            >
              <Ionicons name="share-outline" size={22} color={colors.textPrimary} />
            </TouchableOpacity>
          )}
        </View>
        <ScrollView contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + spacing.lg }]} showsVerticalScrollIndicator={false}>
        <LiftIn>
        <View style={styles.content} accessibilityViewIsModal>
          <Pressable
            onPress={() => {
              if (Date.now() - lastDrag.current < DRAG_PRESS_MS) return;
              setFlipped(f => !f);
            }}
            accessibilityRole="button"
            accessibilityLabel={flipped ? backLabel : label}
            accessibilityHint={flipped ? 'Turns the badge back over' : 'Turns the badge over'}
          >
            <StepIn key={detail.key} dir={stepDir}>
            {(() => {
              const turning = {
                size,
                flipped,
                shape: look.art,
                metal: look.metal,
                onDragStart: () => { lastDrag.current = Date.now(); },
                onDragEnd: (isBack: boolean) => { lastDrag.current = Date.now(); setFlipped(isBack); },
                front: (
                  <AchievementBadge
                    badgeKey={detail.key} size={size} threshold={detail.threshold}
                    weightUnit={weightUnit} locked={!earned}
                  />
                ),
                back: (
                  <BadgeBack
                    badgeKey={detail.key} size={size} title={detail.title} threshold={detail.threshold}
                    weightUnit={weightUnit} earned={earnedBack} progress={progress}
                  />
                ),
              };
              // Reduce Motion keeps FlipBadge, which crossfades in place of turning:
              // from the 3D picture, as the Trophy Hall shows it
              if (reduceMotion()) {
                const front = pictures
                  ? <BadgePicture uri={pictures.large} size={size} under={turning.front} />
                  : turning.front;
                return <FlipBadge {...turning} front={front} />;
              }
              // Required here, not imported: it brings three, which would otherwise load at launch
              const Badge3D = (require('./Badge3D') as typeof import('./Badge3D')).default;
              return (
                <Badge3D
                  {...turning} crown={badge3dLook(spec!).crown} picture={pictures?.large}
                  savedFront={pictures && { face: pictures.face, relief: pictures.relief }}
                  // Built once the page has lifted in, or the badge stepped to has slid in
                  startAfterMs={(stepDir ? STEP_IN : LIFT_IN).duration}
                />
              );
            })()}
            </StepIn>
          </Pressable>
          <View style={styles.under} testID="badge-under">
            {under.map((l, i) => (
              <Text
                key={i}
                style={styles[UNDER_STYLE[l.kind]]}
                numberOfLines={l.kind === 'name' ? 2 : 3}
              >
                {l.text}
              </Text>
            ))}
          </View>
          <View style={styles.hint}>
            <Ionicons name="sync-outline" size={14} color={colors.textSecondary} />
            <Text style={styles.hintText}>{flipped ? 'Tap to flip back' : 'Tap to flip'}</Text>
          </View>
          {strip && (
            <ScrollView
              horizontal showsHorizontalScrollIndicator={false} style={styles.strip}
              contentContainerStyle={styles.stripContent}
              contentOffset={{ x: Math.min(stripMax, Math.max(0, (openedAt - 1.5) * STRIP_ITEM)), y: 0 }}
            >
              {strip.map(b => {
                const selected = b.key === detail.key;
                return (
                  <TouchableOpacity
                    key={b.key} onPress={() => step(b)} disabled={selected}
                    style={[styles.stripItem, selected && { borderColor: colors.accent }]}
                    accessibilityRole="button" accessibilityState={{ selected }}
                    accessibilityLabel={`Show ${b.title}, ${b.earned ? 'earned' : 'locked'}`}
                  >
                    <LitBadge badgeKey={b.key} threshold={b.threshold} weightUnit={weightUnit} size={STRIP_BADGE} locked={!b.earned} />
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
          {toward && (
            <View
              style={styles.progress} accessible
              accessibilityLabel={`Progress to ${toward.title}, ${toward.amounts}, ${toward.toGo}`}
            >
              <Text style={styles.progressLabel} numberOfLines={1}>Progress to {toward.title}</Text>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${toward.fraction * 100}%`, backgroundColor: colors.accent }]} />
              </View>
              <View style={styles.progressRow}>
                <Text style={styles.progressAmounts}>{toward.amounts}</Text>
                <Text style={styles.progressToGo}>{toward.toGo}</Text>
              </View>
            </View>
          )}
          {!!workoutId && onViewWorkout && (
            <TouchableOpacity
              style={[styles.button, styles.secondary]}
              onPress={() => onViewWorkout(workoutId, !!detail.state?.workout_cardio)}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryText}>View Workout</Text>
            </TouchableOpacity>
          )}
        </View>
        </LiftIn>
        </ScrollView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  page: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  content: { alignItems: 'center', gap: spacing.md },
  under: { alignItems: 'center', gap: 2 },
  underName: { fontSize: typography.fontSize.xxl, fontWeight: '800', color: colors.textPrimary, textAlign: 'center' },
  underDate: { fontSize: typography.fontSize.md, fontWeight: '600', color: colors.textSecondary, textAlign: 'center' },
  underLine: { fontSize: typography.fontSize.sm, color: colors.textSecondary, textAlign: 'center' },
  underMeaning: { fontSize: typography.fontSize.sm, fontStyle: 'italic', color: colors.textSecondary, textAlign: 'center' },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  hintText: { fontSize: typography.fontSize.xs + 2, color: colors.textSecondary },
  strip: { alignSelf: 'stretch', flexGrow: 0 },
  stripContent: { flexGrow: 1, justifyContent: 'center' },
  stripItem: { width: STRIP_ITEM, height: STRIP_ITEM, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, borderWidth: 1.5, borderColor: 'transparent' },
  button: {
    alignSelf: 'stretch',
    minHeight: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  offscreen: { position: 'absolute', left: -9999, top: -9999 },
  progress: {
    alignSelf: 'stretch', gap: spacing.sm, padding: spacing.md, borderRadius: 12,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  progressLabel: {
    fontSize: typography.fontSize.xs, fontWeight: '700', letterSpacing: 0.6,
    textTransform: 'uppercase', color: colors.textSecondary,
  },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3 },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  progressAmounts: { fontSize: typography.fontSize.sm, fontWeight: '600', color: colors.textPrimary },
  progressToGo: { fontSize: typography.fontSize.sm, color: colors.textSecondary },
  secondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  secondaryText: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
});
