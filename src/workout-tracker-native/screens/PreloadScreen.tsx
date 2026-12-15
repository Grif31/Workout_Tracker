import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { WEEKLY_GOAL_KEY } from '../constants/storageKeys';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../utils/api';
import { appCache } from '../utils/appCache';
import { toLocalDateStr } from '../utils/date';
import { writeWidgetGreekRank, writeWidgetSnapshot, writeWidgetWeek } from '../utils/widgetData';
import { buildScores } from '../utils/widgetSnapshot';
import SplashView from '../components/SplashView';

type Props = { onComplete: () => void };

// apiFetch has no timeout, so one stalled request on a bad connection would
// hold the splash until the OS gives up. Past this the app opens anyway: every
// screen fetches what it didn't find in the cache.
export const PRELOAD_MAX_WAIT_MS = 8000;

function buildCalls() {
  const now = new Date();
  const localDate = toLocalDateStr(now);
  return [
    { key: 'me',               url: '/api/me' },
    { key: 'recent_workouts',  url: '/api/workouts/recent' },
    { key: 'workout_dates',    url: '/api/workouts/dates' },
    { key: 'profile_workouts', url: '/api/workouts?page=1&per_page=20' },
    { key: 'prs',              url: '/api/personal-records' },
    { key: 'strength_score',   url: '/api/stats/strength-score' },
    { key: 'endurance_score',  url: '/api/stats/endurance-score' },
    { key: 'greek_rank',       url: '/api/stats/greek-rank' },
    { key: 'templates',        url: '/api/workout-templates' },
    { key: 'routines',         url: '/api/routines' },
    { key: 'progress',         url: '/api/stats/progress?range=30d' },
    { key: 'muscle_volume',    url: `/api/stats/muscle-volume?local_date=${localDate}` },
  ];
}

// Every app open fetches what the widgets show, so this is the write that
// keeps them current. A call that failed leaves its section as it was rather
// than blanking it: a widget showing yesterday's rank beats one showing none.
function writeWidgetsFromPreload(userId: number | undefined) {
  writeWidgetWeek(userId, {
    profileStats: appCache.get('profile_stats'),
    allWorkoutDates: appCache.get<{ dates: string[] }>('workout_dates')?.dates ?? null,
  });
  writeWidgetGreekRank(userId, appCache.get('greek_rank'));
  // strength-score answers 422 without a gender, which is a real "no score"
  if (appCache.has('strength_score') || appCache.has('endurance_score')) {
    writeWidgetSnapshot(userId, {
      scores: buildScores(appCache.get('strength_score'), appCache.get('endurance_score')),
    });
  }
}

export default function PreloadScreen({ onComplete }: Props) {
  const { user } = useAuth();
  const progress = useRef(new Animated.Value(0)).current;
  const completed = useRef(0);
  const finished = useRef(false);
  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    onComplete();
  };
  const CALLS = buildCalls();
  const total = CALLS.length + 1; // +1 for profile_stats (needs weekly goal from AsyncStorage)

  const tick = () => {
    completed.current += 1;
    Animated.timing(progress, {
      toValue: completed.current / total,
      duration: 120,
      useNativeDriver: false,
    }).start();
    if (completed.current >= total) {
      setTimeout(finish, 150);
    }
  };

  const fetchOne = async (key: string, url: string) => {
    try {
      const res = await apiFetch(url);
      if (res.ok) appCache.set(key, await res.json());
    } catch {}
    tick();
  };

  useEffect(() => {
    const run = async () => {
      // Fetch weekly goal from AsyncStorage first so profile_stats is accurate
      const goalRaw = await AsyncStorage.getItem(`${WEEKLY_GOAL_KEY}_${user?.id}`);
      const weeklyGoal = goalRaw ? (parseInt(goalRaw, 10) || 3) : 3;
      appCache.set('weekly_goal', weeklyGoal);

      // All calls in parallel
      await Promise.all([
        ...CALLS.map(({ key, url }) => fetchOne(key, url)),
        fetchOne('profile_stats', `/api/stats/profile?weekly_goal=${weeklyGoal}`),
      ]);
      writeWidgetsFromPreload(user?.id);
    };
    run();
    const giveUp = setTimeout(finish, PRELOAD_MAX_WAIT_MS);
    return () => clearTimeout(giveUp);
  }, []);

  return (
    <SplashView>
      {/* Bar sits on the fixed splash background — fixed white, not theme tokens */}
      <View style={styles.barTrack}>
        <Animated.View
          style={[
            styles.barFill,
            {
              width: progress.interpolate({
                inputRange: [0, 1],
                outputRange: ['0%', '100%'],
              }),
            },
          ]}
        />
      </View>
    </SplashView>
  );
}

const styles = StyleSheet.create({
  barTrack: {
    width: '50%',
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  barFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: '#fff',
  },
});
