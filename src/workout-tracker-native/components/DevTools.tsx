import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DevSettings, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { registerDevMenuItems } from 'expo-dev-client';
import { useActionSheet } from '@expo/react-native-action-sheet';
import { useAuth } from '../context/AuthContext';
import { Colors, useTheme } from '../context/ThemeContext';
import { spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { PAYWALL_PREVIEW, FORCE_ONBOARDING } from '../constants/featureFlags';
import { expireAccessTokenForDev } from '../utils/api';
import { DevSettings as DevSettingsState, devSettings, loadDevSettings, localApiHost, updateDevSettings } from '../utils/devSettings';
import { purchasesEnabled } from '../utils/paywallPreview';
import { showToast } from '../utils/toast';
import { CelebrationScenario, playCelebration } from '../utils/devCelebrations';

const CELEBRATIONS: { label: string; scenario: CelebrationScenario }[] = [
  { label: 'Everything: PRs, rank-up, badges', scenario: 'everything' },
  { label: 'PRs', scenario: 'prs' },
  { label: 'First workout', scenario: 'first' },
  { label: 'Rank-up', scenario: 'rankUp' },
  { label: 'Badge unlock', scenario: 'badges' },
];

// Holds the app back until the dev settings are read, so the first request
// already goes to the chosen server and the first date is already shifted.
export function DevSettingsGate({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(!__DEV__);
  useEffect(() => {
    if (__DEV__) loadDevSettings().finally(() => setReady(true));
  }, []);
  return ready ? <>{children}</> : null;
}

const apply = async (patch: Partial<DevSettingsState>) => {
  await updateDevSettings(patch);
  DevSettings.reload();
};

// Dev build only: custom entries in the dev menu (shake, or `m` in Metro),
// and a banner whenever the app isn't on production or today's real date.
export function DevTools() {
  const { logout } = useAuth();
  // The menu is registered once; this keeps its callbacks on the current logout.
  const logoutRef = useRef(logout);
  logoutRef.current = logout;
  const { showActionSheetWithOptions } = useActionSheet();
  const sheetRef = useRef(showActionSheetWithOptions);
  sheetRef.current = showActionSheetWithOptions;

  useEffect(() => {
    if (!__DEV__) return;
    const s = devSettings();
    const host = localApiHost();
    // Each server has its own accounts, so a token from one is useless on the other.
    const switchServer = async (api: DevSettingsState['api']) => {
      await logoutRef.current();
      await apply({ api });
    };
    const paywallOn = s.paywallPreview ?? PAYWALL_PREVIEW;
    const onboardingOn = s.forceOnboarding ?? FORCE_ONBOARDING;

    const pickCelebration = () => {
      const options = [...CELEBRATIONS.map(c => c.label), 'Launch splash', 'Cancel'];
      sheetRef.current(
        { title: 'Play an animation', options, cancelButtonIndex: options.length - 1 },
        index => {
          if (index == null || index === options.length - 1) return;
          if (index === CELEBRATIONS.length) DevSettings.reload();
          else playCelebration(CELEBRATIONS[index].scenario);
        },
      );
    };

    const items = [
      { name: 'Play an animation…', callback: pickCelebration },
      s.api === 'local'
        ? { name: 'Server: switch to production', callback: () => switchServer('prod') }
        : host && { name: `Server: switch to this computer (${host})`, callback: () => switchServer('local') },
      { name: `Date: +1 day (now ${dayLabel(s.dayOffset)})`, callback: () => apply({ dayOffset: s.dayOffset + 1 }) },
      { name: 'Date: +7 days', callback: () => apply({ dayOffset: s.dayOffset + 7 }) },
      s.dayOffset !== 0 && { name: 'Date: back to today', callback: () => apply({ dayOffset: 0 }) },
      !purchasesEnabled() && {
        name: `Paywall preview: turn ${paywallOn ? 'off' : 'on'}`,
        callback: () => apply({ paywallPreview: !paywallOn }),
      },
      {
        name: `Onboarding on every launch: turn ${onboardingOn ? 'off' : 'on'}`,
        callback: () => apply({ forceOnboarding: !onboardingOn }),
      },
      {
        name: 'Expire access token',
        callback: () => {
          expireAccessTokenForDev();
          showToast('Access token expired. The next request refreshes it.');
        },
      },
      {
        name: 'Clear local storage and sign out',
        callback: async () => {
          await logoutRef.current();
          await AsyncStorage.clear();
          DevSettings.reload();
        },
      },
    ].filter(Boolean) as { name: string; callback: () => void }[];

    registerDevMenuItems(items.map(item => ({ ...item, shouldCollapse: true }))).catch(() => {});
  }, []);

  return __DEV__ ? <DevBanner /> : null;
}

function dayLabel(offset: number): string {
  if (offset === 0) return 'today';
  return `+${offset} ${offset === 1 ? 'day' : 'days'}`;
}

function DevBanner() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const s = devSettings();

  const parts: string[] = [];
  if (s.api === 'local') parts.push(`Local server ${localApiHost() ?? ''}`);
  if (s.dayOffset !== 0) {
    parts.push(`${new Date().toDateString()} (${dayLabel(s.dayOffset)})`);
  }
  if (parts.length === 0) return null;

  return (
    <View pointerEvents="none" style={[styles.banner, { top: insets.top }]}>
      <Text style={styles.text} numberOfLines={1}>{parts.join(' · ')}</Text>
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  banner: {
    position: 'absolute',
    alignSelf: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: spacing.sm,
    backgroundColor: colors.info,
    opacity: 0.9,
  },
  text: {
    color: '#fff',
    fontSize: typography.fontSize.xs,
    fontWeight: '600',
  },
});
