import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, type Colors } from '../../context/ThemeContext';
import { spacing, radius } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import AchievementBadge from './AchievementBadge';
import BadgeBack, { backLines, fitBack, underLines } from './BadgeBack';
import FlipBadge from './FlipBadge';
import LitBadge from './LitBadge';
import { badge3dLook, holdSnapshots, useBadgeSnapshot } from './badge3d/snapshots';
import { reduceMotion } from '../../utils/motion';
import AchievementShareCard from '../share/AchievementShareCard';
import { captureAndShare } from '../../utils/shareCapture';
import { amountText, badgeDate, earnedLine, goalText, shareLine, type EarnedState, type LadderBadge, type Track } from '../../utils/achievements';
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

const MAX_BADGE = 300;
/** The fade-in, then a moment on the front */
const FLIP_DELAY_MS = 600;
const STRIP_BADGE = 48;
const STRIP_ITEM = STRIP_BADGE + spacing.sm;
/** A press this soon after a drag is the drag's own lift, not a tap */
const DRAG_PRESS_MS = 250;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const LIFT_IN = { duration: 280, easing: EASE_OUT };
const STEP_IN = { duration: 220, easing: EASE_OUT };
/** How far a badge stepped to from the strip slides in from, toward where it was picked */
const STEP_SHIFT = 28;

/** The card rises a little as the modal fades in: lifted, not dropped in place. Instant with Reduce Motion. */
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

const liftStyles = StyleSheet.create({ stretch: { alignSelf: 'stretch' } });

/**
 * The badge lifted onto a card over the backdrop, then turned over to its
 * engraved back. Tapping it turns it again, dragging spins it, the strip steps
 * through its ladder; Close puts it away. Never a slide-up sheet (TODO §27).
 */
export default function BadgeDetailModal({ detail: opened, weightUnit, distanceUnit, onClose, onViewWorkout }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { width, height } = useWindowDimensions();
  const cardInner = width - spacing.md * 2 - spacing.lg * 2;
  // Room left on a short phone for the lines under the badge, the strip and the buttons
  const size = Math.min(MAX_BADGE, cardInner, Math.round(height * 0.4));
  const [flipped, setFlipped] = useState(false);
  const shareRef = useRef<View>(null);
  const flipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopFlipTimer = () => { if (flipTimer.current) clearTimeout(flipTimer.current); };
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

  // Lifted face up, then turned over once it's been seen: the modal's fade
  // takes about 300 ms, and turning sooner hid the front entirely
  useEffect(() => {
    // Reset on close, not on open: this component outlives the modal, and a
    // reset on open let the next badge render back side up for a frame first
    if (!opened) { setFlipped(false); setStepped(null); setStepDir(0); return; }
    flipTimer.current = setTimeout(() => setFlipped(true), FLIP_DELAY_MS);
    return stopFlipTimer;
  }, [opened]);

  // Face up, and left there: someone stepping through is comparing the faces
  const step = (badge: LadderBadge) => {
    const badges = opened?.track?.badges ?? [];
    const from = badges.findIndex(b => b.key === (stepped ?? opened)?.key);
    stopFlipTimer();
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
  const under = underLines(fittedBack.under, detail.title);
  const strip = opened?.track && opened.track.badges.length > 1 ? opened.track.badges : null;
  const openedAt = strip ? strip.findIndex(b => b.key === opened!.key) : 0;
  // Clamped here: a native scroll view doesn't reliably clamp its initial offset
  const stripMax = strip ? Math.max(0, strip.length * STRIP_ITEM - cardInner) : 0;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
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
      <GestureHandlerRootView style={styles.root}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button">
        <LiftIn>
        <Pressable style={styles.card} onPress={() => {}} accessibilityViewIsModal>
          <Pressable
            onPress={() => {
              if (Date.now() - lastDrag.current < DRAG_PRESS_MS) return;
              stopFlipTimer();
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
                onDragStart: () => { lastDrag.current = Date.now(); stopFlipTimer(); },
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
              // Reduce Motion keeps FlipBadge, which crossfades in place of turning
              if (reduceMotion()) return <FlipBadge {...turning} />;
              // Required here, not imported: it brings three, which would otherwise load at launch
              const Badge3D = (require('./Badge3D') as typeof import('./Badge3D')).default;
              return <Badge3D {...turning} crown={badge3dLook(spec!).crown} picture={pictures?.large} />;
            })()}
            </StepIn>
          </Pressable>
          {under.length > 0 && (
            <View style={styles.under}>
              {under.map((l, i) => (
                <Text
                  key={i}
                  style={l.kind === 'name' ? styles.underName : l.kind === 'meaning' ? styles.underMeaning : styles.underLine}
                  numberOfLines={l.kind === 'name' ? 2 : 3}
                >
                  {l.text}
                </Text>
              ))}
            </View>
          )}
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
          {earned && (
            <View style={styles.row}>
              {!!workoutId && onViewWorkout && (
                <TouchableOpacity
                  style={[styles.button, styles.secondary]}
                  onPress={() => onViewWorkout(workoutId, !!detail.state?.workout_cardio)}
                  accessibilityRole="button"
                >
                  <Text style={styles.secondaryText}>View Workout</Text>
                </TouchableOpacity>
              )}
              {canShare && (
                <TouchableOpacity
                  style={[styles.button, { backgroundColor: colors.accent }]}
                  onPress={() => captureAndShare(shareRef, 'Share your badge')}
                  accessibilityRole="button"
                >
                  <Text style={[styles.primaryText, { color: colors.accentText }]}>Share</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
          <TouchableOpacity style={[styles.button, styles.secondary, styles.close]} onPress={onClose} accessibilityRole="button">
            <Text style={styles.secondaryText}>Close</Text>
          </TouchableOpacity>
        </Pressable>
        </LiftIn>
      </Pressable>
      </GestureHandlerRootView>
    </Modal>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  root: { flex: 1 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  card: {
    alignSelf: 'stretch',
    backgroundColor: colors.surface,
    borderRadius: 24,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    alignItems: 'center',
    gap: spacing.md,
  },
  under: { alignItems: 'center', gap: 2 },
  underName: { fontSize: typography.fontSize.lg, fontWeight: '800', color: colors.textPrimary, textAlign: 'center' },
  underLine: { fontSize: typography.fontSize.sm, color: colors.textSecondary, textAlign: 'center' },
  underMeaning: { fontSize: typography.fontSize.sm, fontStyle: 'italic', color: colors.textSecondary, textAlign: 'center' },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  hintText: { fontSize: typography.fontSize.xs + 2, color: colors.textSecondary },
  strip: { alignSelf: 'stretch', flexGrow: 0 },
  stripContent: { flexGrow: 1, justifyContent: 'center' },
  stripItem: { width: STRIP_ITEM, height: STRIP_ITEM, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, borderWidth: 1.5, borderColor: 'transparent' },
  row: { flexDirection: 'row', alignSelf: 'stretch', gap: spacing.sm + 2 },
  button: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  offscreen: { position: 'absolute', left: -9999, top: -9999 },
  secondary: { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border },
  close: { flex: 0, alignSelf: 'stretch' },
  secondaryText: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
  primaryText: { fontSize: 15, fontWeight: '700' },
});
