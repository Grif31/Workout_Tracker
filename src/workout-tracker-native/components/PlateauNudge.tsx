import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme, type Colors } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../utils/api';
import { appCache } from '../utils/appCache';
import type { LiftVelocity } from './ProgressRateCard';
import { spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

// Per user: `${PLATEAU_DISMISSED_KEY}_${userId}`. JSON { [exerciseTemplateId]: dismissedAtMs }.
// A dismissed lift stays quiet for REMIND_AFTER_DAYS, then is flagged again if it is still flat.
export const PLATEAU_DISMISSED_KEY = 'plateau_dismissed';
export const REMIND_AFTER_DAYS = 28;
const DAY_MS = 24 * 60 * 60 * 1000;

export type PlateauLift = {
  exerciseId: number;
  exerciseName: string;
  equipment?: string;
  muscleGroup?: string;
  imageUrl?: string;
  isCustom?: boolean;
};

type Props = {
  isPremium: boolean;
  onOpenLift: (lift: PlateauLift) => void;
};

/** A dismissible card naming the most-trained lift that has stopped gaining. Premium only. */
export default function PlateauNudge({ isPremium, onOpenLift }: Props) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const storageKey = `${PLATEAU_DISMISSED_KEY}_${user?.id}`;
  // The Coach segment unmounts this on every switch to Plans. Starting from the last
  // answer keeps the card from popping in a beat late and shoving the page down.
  const cacheKey = `plateau_lift_${user?.id}`;
  const [lift, setLiftState] = useState<LiftVelocity | null>(() => appCache.get<LiftVelocity>(cacheKey));
  const setLift = useCallback((next: LiftVelocity | null) => {
    appCache.set(cacheKey, next);
    setLiftState(next);
  }, [cacheKey]);

  // A dismissal whose write to storage may not have landed when the list is read
  const justDismissed = useRef(new Set<number>());

  useEffect(() => {
    if (!isPremium || !user?.id) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch('/api/stats/pr-velocity');
        if (!res.ok || cancelled) return;
        const data = await res.json();
        // Read last: the cached card can be dismissed while the request is out
        const raw = await AsyncStorage.getItem(storageKey);
        let dismissed: Record<string, number> = {};
        try { dismissed = raw ? JSON.parse(raw) : {}; } catch { }
        const next = (data.exercises as LiftVelocity[] | undefined)?.find(e =>
          e.status === 'plateau' && e.exercise_name && !justDismissed.current.has(e.exercise_template_id)
          && Date.now() - (dismissed[String(e.exercise_template_id)] ?? 0) > REMIND_AFTER_DAYS * DAY_MS);
        if (!cancelled) setLift(next ?? null);
      } catch { }
    })();
    return () => { cancelled = true; };
  }, [isPremium, user?.id, storageKey, setLift]);

  const dismiss = useCallback(async () => {
    if (!lift) return;
    justDismissed.current.add(lift.exercise_template_id);
    setLift(null);
    try {
      const raw = await AsyncStorage.getItem(storageKey);
      const dismissed = raw ? JSON.parse(raw) : {};
      dismissed[String(lift.exercise_template_id)] = Date.now();
      await AsyncStorage.setItem(storageKey, JSON.stringify(dismissed));
    } catch { }
  }, [lift, storageKey, setLift]);

  if (!isPremium || !lift) return null;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Ionicons name="pause-circle-outline" size={20} color={colors.warmup} />
        <Text style={styles.title}>{lift.exercise_name} has plateaued</Text>
      </View>
      {!!lift.equipment && <Text style={styles.equipment}>{lift.equipment}</Text>}
      <Text style={styles.body}>
        No gain in 8 weeks. Try a lighter week, then a new rep range.
      </Text>
      <View style={styles.actions}>
        <TouchableOpacity onPress={dismiss} accessibilityRole="button" hitSlop={8}>
          <Text style={styles.secondary}>Not now</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => onOpenLift({
            exerciseId: lift.exercise_template_id,
            exerciseName: lift.exercise_name!,
            equipment: lift.equipment ?? undefined,
            muscleGroup: lift.muscle_group ?? undefined,
            imageUrl: lift.image_url ?? undefined,
            isCustom: !!lift.is_custom,
          })}
          accessibilityRole="button"
          hitSlop={8}
        >
          <Text style={styles.primary}>See the lift</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  card: {
    backgroundColor: colors.surface, borderRadius: spacing.sm + 4, padding: spacing.md, gap: spacing.sm,
    borderWidth: 1, borderColor: colors.border, borderLeftWidth: 3, borderLeftColor: colors.warmup,
    marginBottom: spacing.md,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flex: 1, fontSize: typography.fontSize.md, fontWeight: '700', color: colors.textPrimary },
  // Under the title, lined up with its text rather than the icon
  equipment: { fontSize: typography.fontSize.sm, color: colors.textSecondary, marginTop: -spacing.xs, marginLeft: 20 + spacing.sm },
  body: { fontSize: typography.fontSize.sm, color: colors.textSecondary, lineHeight: 18 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: spacing.lg },
  secondary: { fontSize: typography.fontSize.sm, fontWeight: '600', color: colors.textSecondary },
  primary: { fontSize: typography.fontSize.sm, fontWeight: '700', color: colors.accent },
});
