import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiFetch } from '../utils/api';
import { fetchAchievements } from '../utils/achievements';
import { showToast } from '../utils/toast';
import { navigationRef } from '../navigation/navigationRef';
import { playCelebration, sampleAchievements } from '../utils/devCelebrations';
import { GREEK_RANK_CACHED_KEY } from '../constants/storageKeys';

jest.mock('../utils/api', () => ({ apiFetch: jest.fn() }));
jest.mock('../utils/achievements', () => ({ fetchAchievements: jest.fn() }));
jest.mock('../utils/toast', () => ({ showToast: jest.fn() }));
jest.mock('../navigation/navigationRef', () => ({
  navigationRef: { isReady: jest.fn(() => true), navigate: jest.fn() },
}));

const ok = (body: unknown) => ({ ok: true, json: async () => body });
const WORKOUT = { id: 7, name: 'Push', volume: 5000, exercises: [{ sets: [{ reps: 5 }, { reps: 8 }] }] };

const badge = (key: string, earned: boolean, earned_at: string | null) =>
  ({ key, rung: 1, title: key, threshold: 1, earned, earned_at, workout_id: 1, workout_name: null, workout_cardio: false, seen: true });

const ACHIEVEMENTS = {
  tracks: [{
    track: 'workouts', label: 'Workouts', group: null, unit: 'any', value: 3, visible: true,
    earned_count: 2, total: 8,
    badges: [badge('w1', true, '2026-01-01'), badge('w2', true, '2026-03-01'), badge('w3', false, null)],
    next: { key: 'w3', title: 'w3', threshold: 10, remaining: 7 },
  }],
  feats: [{ ...badge('feat', true, '2026-02-01') }],
} as any;

function mockApi(rank = 'Hero') {
  (apiFetch as jest.Mock).mockImplementation(async (path: string) =>
    path.startsWith('/api/workouts') ? ok({ workouts: [WORKOUT] }) : ok({ greek_rank: rank }));
  (fetchAchievements as jest.Mock).mockResolvedValue(ACHIEVEMENTS);
}

const navigatedParams = () => (navigationRef.navigate as jest.Mock).mock.calls[0][1].params;

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
});

describe('sampleAchievements', () => {
  it('replays the latest earned badges, newest first, never unearned ones', () => {
    expect(sampleAchievements(ACHIEVEMENTS).map(a => a.key)).toEqual(['w2', 'feat', 'w1']);
    expect(sampleAchievements(ACHIEVEMENTS, 1).map(a => a.key)).toEqual(['w2']);
  });

  it('carries the ladder fields the unlock sheet draws', () => {
    expect(sampleAchievements(ACHIEVEMENTS)[0]).toMatchObject({
      kind: 'ladder', track: 'workouts', of: 8, next: { title: 'w3', threshold: 10 },
    });
  });
});

describe('playCelebration', () => {
  it('opens the summary on the latest workout, across tabs', async () => {
    mockApi();
    await playCelebration('prs');
    const [tab, args] = (navigationRef.navigate as jest.Mock).mock.calls[0];
    expect(tab).toBe('DashboardTab');
    expect(args).toMatchObject({ screen: 'WorkoutSummary', initial: false });
    expect(navigatedParams()).toMatchObject({ workoutId: 7, totalSets: 2, totalReps: 13, isFirstWorkout: false });
    expect(navigatedParams().prs.length).toBeGreaterThan(0);
    expect(navigatedParams().newAchievements).toEqual([]);
  });

  it('stages a rank-up by caching the rank below the live one', async () => {
    mockApi('Hero');
    await playCelebration('rankUp');
    expect(await AsyncStorage.getItem(GREEK_RANK_CACHED_KEY)).toBe('Athlete');
    expect(navigatedParams().prs).toEqual([]);
  });

  it('says so when there is no rank to come up from', async () => {
    mockApi('Neophyte');
    await playCelebration('rankUp');
    expect(navigationRef.navigate).not.toHaveBeenCalled();
    expect(showToast).toHaveBeenCalled();
  });

  it('plays everything at once', async () => {
    mockApi();
    await playCelebration('everything');
    expect(await AsyncStorage.getItem(GREEK_RANK_CACHED_KEY)).toBe('Athlete');
    expect(navigatedParams()).toMatchObject({ isBestVolume: true, isBestReps: true });
    expect(navigatedParams().newAchievements).toHaveLength(3);
  });

  it('needs a logged workout to open on', async () => {
    (apiFetch as jest.Mock).mockResolvedValue(ok({ workouts: [] }));
    await playCelebration('first');
    expect(navigationRef.navigate).not.toHaveBeenCalled();
    expect(showToast).toHaveBeenCalled();
  });
});
