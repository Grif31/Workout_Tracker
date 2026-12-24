import  { StatusBar }  from 'expo-status-bar';
import React, { JSX, useEffect } from 'react';
import { AppState, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import NetInfo from '@react-native-community/netinfo';
import { dismissDeliveredRestTimerAlerts, setUpLiveWorkoutCategory } from './utils/notifications';
import { announceFlushResult, flushQueue, initPendingCount } from './utils/offlineQueue';
import  RootNav  from '../workout-tracker-native/navigation/RootNav'
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { PurchaseProvider } from './context/PurchaseContext';
import { ActionSheetProvider } from '@expo/react-native-action-sheet';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastBanner } from './components/ToastBanner';
import { DevSettingsGate, DevTools } from './components/DevTools';
import { navigationRef } from './navigation/navigationRef';
import Purchases, { LOG_LEVEL } from 'react-native-purchases';
import * as Sentry from '@sentry/react-native';

// No-op until EXPO_PUBLIC_SENTRY_DSN is set (create the project at sentry.io);
// disabled in dev so local red-boxes don't pollute production issues.
Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  enabled: !!process.env.EXPO_PUBLIC_SENTRY_DSN && !__DEV__,
  sendDefaultPii: false,
});

Purchases.setLogLevel(LOG_LEVEL.DEBUG);

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    // The rest timer already has its own in-app banner + vibration
    // (WorkoutLog's rest interval) while the app is foregrounded — the OS
    // notification is crash/background insurance only, scheduled up front
    // since JS timers freeze once backgrounded. Showing its system banner
    // too while the app is already open is a jarring duplicate, so suppress
    // it here; backgrounded delivery is unaffected since this handler only
    // runs while the app is active. Nor list it: it would sit in Notification
    // Center after the rest it announced was over.
    const isRestTimer = (notification.request.content.data as any)?.type === 'rest_timer';
    return {
      shouldShowBanner: !isRestTimer,
      shouldShowList: !isRestTimer,
      shouldPlaySound: !isRestTimer,
      shouldSetBadge: false,
    };
  },
});

// The app can pin a mode the phone isn't in, so the bar must follow the app, not the system.
// Auth screens mount their own light-content bar, which stacks over this one.
function ThemedStatusBar() {
  const { mode } = useTheme();
  return <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />;
}

function App(): JSX.Element {
  useEffect(() => {
    initPendingCount();
    const netUnsub = NetInfo.addEventListener(async (state) => {
      if (state.isConnected && state.isInternetReachable !== false) {
        announceFlushResult(await flushQueue());
      }
    });
    return () => netUnsub();
  }, []);

  useEffect(() => {
    dismissDeliveredRestTimerAlerts();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') dismissDeliveredRestTimerAlerts();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    setUpLiveWorkoutCategory();

    const navigateToWorkoutLog = () => {
      // No `params` — passing `params: {}` replaces WorkoutLog's existing route
      // params, dropping `prefill` and making WorkoutLog treat it as a param
      // change. We only want to surface the already-open screen.
      (navigationRef as any).navigate('DashboardTab', { screen: 'WorkoutLog', initial: false });
    };

    const isWorkoutNotification = (response: Notifications.NotificationResponse) => {
      const data = response.notification.request.content.data as any;
      return data?.type === 'live_workout' || response.actionIdentifier === 'resume_workout';
    };

    // Warm launch: app was in background and user tapped the notification
    const sub = Notifications.addNotificationResponseReceivedListener(response => {
      if (isWorkoutNotification(response) && navigationRef.isReady()) {
        navigateToWorkoutLog();
      }
    });

    // Cold launch: app was killed — getLastNotificationResponseAsync retrieves
    // the tapped notification after the app has fully mounted and nav is ready.
    // The 600ms delay gives AsyncStorage time to restore the session first.
    Notifications.getLastNotificationResponseAsync().then(response => {
      if (!response || !isWorkoutNotification(response)) return;
      const attempt = () => {
        if (navigationRef.isReady()) {
          navigateToWorkoutLog();
        } else {
          setTimeout(attempt, 100);
        }
      };
      setTimeout(attempt, 600);
    });

    return () => sub.remove();
  }, []);

  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <ThemeProvider>
          <ThemedStatusBar />
          <ActionSheetProvider>
            <GestureHandlerRootView style={{ flex: 1 }}>
              <AuthProvider>
                <PurchaseProvider>
                  <View style={{ flex: 1 }}>
                    <RootNav />
                    <ToastBanner />
                    {__DEV__ && <DevTools />}
                  </View>
                </PurchaseProvider>
              </AuthProvider>
            </GestureHandlerRootView>
          </ActionSheetProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}

// The gate sits outside App: App's own effects send requests (the offline
// queue flush) that must already go to the dev build's chosen server.
function Root(): JSX.Element {
  return (
    <DevSettingsGate>
      <App />
    </DevSettingsGate>
  );
}

export default Sentry.wrap(Root);
