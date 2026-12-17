import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { Animated, View } from 'react-native';
import { needsOnboarding as checkNeedsOnboarding } from '../utils/onboarding';
import { AppTabs } from './AppTabs';
import { AuthStackScreen } from './AuthStack';
import { WorkoutSessionProvider } from '../context/WorkoutSessionContext';
import { GpsRunProvider } from '../context/GpsRunContext';
import { navigationRef } from './navigationRef';
import { OnboardingStackParamsList, RootStackParamsList } from './types';
import OnboardingScreen from '../screens/Auth/OnboardingScreen';
import OnboardingAboutYouScreen from '../screens/Auth/OnboardingAboutYouScreen';
import PaywallScreen from '../screens/PaywallScreen';
import PreloadScreen from '../screens/PreloadScreen';
import SplashOverlay, { SPLASH_BG } from '../components/SplashOverlay';
import { appCache } from '../utils/appCache';

const OnboardingStack = createNativeStackNavigator<OnboardingStackParamsList>();
const RootStack = createNativeStackNavigator<RootStackParamsList>();

export default function RootNavigator() {
  const { user, loading } = useAuth();
  const { colors, mode } = useTheme();
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [preloaded, setPreloaded] = useState(false);
  const preloadProgress = useRef(new Animated.Value(0)).current;
  const prevUserId = useRef<number | null>(null);

  // Reset preload whenever a different user logs in
  useEffect(() => {
    if (user?.id !== prevUserId.current) {
      prevUserId.current = user?.id ?? null;
      // Also on logout, so the next account starts from the preload rather
      // than a render with the last account's preloaded flag still set
      setPreloaded(false);
      preloadProgress.setValue(0);
      if (!user) appCache.clear();
    }
  }, [user?.id]);

  // Decided after the preload, which fetches recent workouts: an account
  // that has logged some skips onboarding (utils/onboarding.ts)
  useEffect(() => {
    if (!user) {
      setOnboardingChecked(true);
      setNeedsOnboarding(false);
      return;
    }
    if (!preloaded) {
      setOnboardingChecked(false);
      return;
    }
    let cancelled = false;
    checkNeedsOnboarding(user.id, appCache.get('recent_workouts')).then(needs => {
      if (cancelled) return;
      setNeedsOnboarding(needs);
      setOnboardingChecked(true);
    });
    return () => { cancelled = true; };
  }, [user?.id, preloaded]);

  const handleOnboardingComplete = useCallback(() => {
    setNeedsOnboarding(false);
  }, []);

  // Every splash phase (auth load, preload, onboarding check) is one overlay,
  // mounted once, that zooms out when the last of them gives way. The phases
  // underneath draw only its background. A layout effect, so a later splash
  // (signing in) is up before the first frame of what's underneath.
  const splashUp = loading || (!!user && (!preloaded || !onboardingChecked));
  const [splashShown, setSplashShown] = useState(splashUp);
  const [splashExiting, setSplashExiting] = useState(false);
  useLayoutEffect(() => {
    if (splashUp) {
      setSplashShown(true);
      setSplashExiting(false);
    } else if (splashShown) {
      setSplashExiting(true);
    }
  }, [splashUp]);
  const endSplash = useCallback(() => {
    setSplashShown(false);
    setSplashExiting(false);
  }, []);
  const splash = splashShown && (
    <SplashOverlay progress={preloadProgress} exiting={splashExiting} onDone={endSplash} />
  );

  const navTheme = {
    dark: mode === 'dark',
    colors: {
      primary:      colors.accent,
      background:   colors.background,
      card:         colors.surface,
      text:         colors.textPrimary,
      border:       colors.border,
      notification: colors.accent,
    },
    fonts: { regular: { fontFamily: 'System', fontWeight: '400' as const }, medium: { fontFamily: 'System', fontWeight: '500' as const }, bold: { fontFamily: 'System', fontWeight: '700' as const }, heavy: { fontFamily: 'System', fontWeight: '800' as const } },
  };

  // One return, so the overlay keeps its place in the tree (and stays mounted)
  // when auth finishes loading
  return (
    <View style={{ flex: 1 }}>
    {loading ? <View style={{ flex: 1, backgroundColor: SPLASH_BG }} /> : (
    <NavigationContainer ref={navigationRef} theme={navTheme}>
      <WorkoutSessionProvider>
        <GpsRunProvider>
        {!user ? (
          <AuthStackScreen />
        ) : !preloaded ? (
          <PreloadScreen progress={preloadProgress} onComplete={() => setPreloaded(true)} />
        ) : !onboardingChecked ? (
          <View style={{ flex: 1, backgroundColor: SPLASH_BG }} />
        ) : needsOnboarding ? (
          <OnboardingStack.Navigator screenOptions={{ headerShown: false }}>
            <OnboardingStack.Screen name="OnboardingAboutYou" component={OnboardingAboutYouScreen} />
            <OnboardingStack.Screen
              name="Onboarding"
              children={(props) => (
                <OnboardingScreen {...props} onComplete={handleOnboardingComplete} />
              )}
            />
          </OnboardingStack.Navigator>
        ) : (
          <RootStack.Navigator screenOptions={{ headerShown: false }}>
            <RootStack.Screen name="AppTabs" component={AppTabs} />
            <RootStack.Screen
              name="Paywall"
              component={PaywallScreen}
              options={{ presentation: 'modal', headerShown: false }}
            />
          </RootStack.Navigator>
        )}
        </GpsRunProvider>
      </WorkoutSessionProvider>
    </NavigationContainer>
    )}
    {splash}
    </View>
  );
}
