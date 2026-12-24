import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiFetch } from './api';
import { fetchAchievements, type AchievementsData, type NewAchievement } from './achievements';
import { showToast } from './toast';
import { navigationRef } from '../navigation/navigationRef';
import { GREEK_RANKS } from '../constants/greekRanks';
import { GREEK_RANK_CACHED_KEY } from '../constants/storageKeys';
import type { WorkoutSummaryParams } from '../navigation/types';

// Dev build only: opens the post-workout summary, where every celebration
// lives (confetti, PR trophies, rank-up, badge unlock), on your latest real
// workout with made-up PRs and badges. Nothing is saved.

export type CelebrationScenario = 'everything' | 'prs' | 'first' | 'rankUp' | 'badges';

const SAMPLE_PRS: WorkoutSummaryParams['prs'] = [
  { exercise_name: 'Bench Press', pr_type: 'max_weight', value: 225, scored: true },
  { exercise_name: 'Squat', pr_type: 'max_reps', value: 8, weight_context: 275 },
];

// The latest badges actually earned, replayed as if this save earned them,
// so the sheet draws real badge art.
export function sampleAchievements(data: AchievementsData | null, max = 3): NewAchievement[] {
  if (!data) return [];
  const ladder: NewAchievement[] = data.tracks.flatMap(t => t.badges
    .filter(b => b.earned)
    .map(b => ({
      key: b.key, kind: 'ladder' as const, title: b.title,
      earned_at: b.earned_at ?? '', workout_id: b.workout_id,
      track: t.track, rung: b.rung, of: t.total, threshold: b.threshold, unit: t.unit,
      next: t.next ? { title: t.next.title, threshold: t.next.threshold } : null,
    })));
  const feats: NewAchievement[] = data.feats.filter(f => f.earned).map(f => ({
    key: f.key, kind: 'feat' as const, title: f.title, earned_at: f.earned_at ?? '', workout_id: f.workout_id,
  }));
  return [...ladder, ...feats]
    .sort((a, b) => b.earned_at.localeCompare(a.earned_at))
    .slice(0, max);
}

// The summary calls it a promotion when the cached rank is below the live
// one, so caching the rank below the live one stages a rank-up.
async function stageRankUp(): Promise<boolean> {
  const res = await apiFetch('/api/stats/greek-rank');
  if (!res.ok) return false;
  const { greek_rank } = await res.json();
  const index = GREEK_RANKS.findIndex(r => r.name === greek_rank);
  if (index <= 0) return false;
  await AsyncStorage.setItem(GREEK_RANK_CACHED_KEY, GREEK_RANKS[index - 1].name);
  return true;
}

export async function playCelebration(scenario: CelebrationScenario): Promise<void> {
  if (!navigationRef.isReady()) return;
  try {
    const res = await apiFetch('/api/workouts?page=1&per_page=1&include_exercises=true');
    const workout = res.ok ? (await res.json()).workouts?.[0] : null;
    if (!workout) {
      showToast('Log a workout first: the summary opens on your latest one.');
      return;
    }

    const all = scenario === 'everything';
    if ((all || scenario === 'rankUp') && !(await stageRankUp()) && scenario === 'rankUp') {
      showToast('No rank-up to show: your rank is the lowest, or the rank failed to load.');
      return;
    }
    const newAchievements = all || scenario === 'badges' ? sampleAchievements(await fetchAchievements()) : [];
    if (scenario === 'badges' && newAchievements.length === 0) {
      showToast('No badges earned yet to replay.');
      return;
    }

    const sets = (workout.exercises ?? []).flatMap((e: { sets?: { reps?: number }[] }) => e.sets ?? []);
    navigationRef.navigate('DashboardTab', {
      screen: 'WorkoutSummary',
      initial: false,
      params: {
        workoutId: workout.id,
        workoutName: workout.name ?? 'Workout',
        prs: all || scenario === 'prs' ? SAMPLE_PRS : [],
        totalVolume: workout.volume ?? 0,
        totalReps: sets.reduce((sum: number, s: { reps?: number }) => sum + (s.reps ?? 0), 0),
        totalSets: sets.length,
        muscles: [],
        isFirstWorkout: scenario === 'first',
        isBestVolume: all,
        isBestReps: all,
        newAchievements,
      },
    });
  } catch {}
}
