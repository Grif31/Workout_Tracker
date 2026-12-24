import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PR_GOLD, PR_GOLD_ON_LIGHT, PR_GOLD_BORDER_ON_LIGHT } from '../constants/prColors';

// ── Accent presets ────────────────────────────────────────────────────────────

export type AccentPreset = {
  name: string;
  value: string;     // dark-mode accent
  text: string;      // text color to use ON the dark-mode accent
  light: string;     // light-mode accent; the bright values fail WCAG contrast on light backgrounds
  lightText: string; // text color to use ON the light-mode accent
};

// No Yellow preset: it matched the Aretē rank gold (#FFD700) in dark mode, and a
// yellow dark enough to read in light mode lands on PR gold's hue. Gold means achievement.
export const ACCENT_PRESETS: AccentPreset[] = [
  { name: 'Green',  value: '#30D158', text: '#000000', light: '#1C7F35', lightText: '#FFFFFF' },
  { name: 'Blue',   value: '#0A84FF', text: '#000000', light: '#006BE0', lightText: '#FFFFFF' },
  { name: 'Purple', value: '#BF5AF2', text: '#000000', light: '#A922EE', lightText: '#FFFFFF' },
  { name: 'Orange', value: '#FF9F0A', text: '#000000', light: '#C93400', lightText: '#FFFFFF' },
  { name: 'Red',    value: '#FF453A', text: '#000000', light: '#D70015', lightText: '#FFFFFF' },
  { name: 'Pink',   value: '#FF375F', text: '#000000', light: '#D30F45', lightText: '#FFFFFF' },
  { name: 'Teal',   value: '#5AC8FA', text: '#000000', light: '#0576AA', lightText: '#FFFFFF' },
  { name: 'Indigo', value: '#7D7AFF', text: '#000000', light: '#5E5CE6', lightText: '#FFFFFF' },
];

// ── Color type ────────────────────────────────────────────────────────────────

export type Colors = {
  background: string;
  surface: string;
  border: string;
  inputBorder: string; // edge of a text field; border is too faint to find a field by
  switchTrack: string; // off-state switch track; border is too faint against a white thumb in light mode
  textPrimary: string;
  textSecondary: string;
  placeholder: string;
  accent: string;     // primary action / highlight color
  accentText: string; // text on an accent-colored background
  accentDark: string; // accent for surfaces that stay dark in both themes (share cards)
  save: string;       // alias for accent (backwards compat)
  accentTint: string; // pale accent fill for a secondary button with accent text; mixed per theme to keep that text at 4.5:1
  skeleton: string;   // loading-placeholder blocks, on the page or a card; border and surface both vanish on the page
  danger: string;
  dangerText: string; // text on a danger-colored background; accentText follows the accent, and some presets' fail on red
  warmup: string;     // warm-up set indicator
  dropset: string;    // drop set indicator
  info: string;       // a neutral blue that doesn't follow the accent (Coach's "next week", insight tags)
  prGold: string;       // PR text and icons on themed surfaces
  prGoldBorder: string; // PR card borders, laurels and glows on themed surfaces
};

// ── Base palettes (no accent) ─────────────────────────────────────────────────

export const LIGHT_BASE = {
  background:    '#F2F2F7',
  surface:       '#FFFFFF',
  border:        '#E5E5EA',
  inputBorder:   '#8E8E93', // 3.3:1 on white; a text field's only edge needs 3:1
  switchTrack:   '#8E8E93',
  textPrimary:   '#000000',
  textSecondary: '#6C6C70',
  placeholder:   '#6E6E73', // 4.5:1 on the page; #AEAEB2 was 2:1 and also labels empty pickers
  prGold:        PR_GOLD_ON_LIGHT,
  prGoldBorder:  PR_GOLD_BORDER_ON_LIGHT,
  danger:        '#D70015', // iOS's #FF3B30 is 3.5:1 on white, too faint for error text
  dangerText:    '#FFFFFF', // 5.4:1 on danger
  warmup:        '#B25000', // 5.2:1 on white; #FF9500 is 2.2:1, and warm-up tags are text
  dropset:       '#9A3FC7', // 5.4:1 on white; #AF52DE is 4.1:1
  info:          '#006BE0', // 5.0:1 on white; #0A84FF is 3.6:1
};

export const DARK_BASE = {
  background:    '#141416',
  surface:       '#1C1C1E',
  border:        '#38383A',
  inputBorder:   '#6E6E73', // 3.4:1 on #1C1C1E
  switchTrack:   '#6E6E73', // 3.4:1 on surface; border's #38383A was 1.45:1
  textPrimary:   '#FFFFFF',
  textSecondary: '#8E8E93',
  placeholder:   '#848488', // 4.6:1 on the surface; #636366 was 2.8:1
  prGold:        PR_GOLD,
  prGoldBorder:  PR_GOLD,
  danger:        '#FF453A',
  dangerText:    '#000000', // 6.2:1 on danger; white is 3.4:1
  warmup:        '#FF9500',
  dropset:       '#BF7FF0', // 6.1:1 on surface; #AF52DE is 4.1:1
  info:          '#0A84FF',
};

// An opaque blend of two #RRGGBB colors, `amount` of the way from `base` to `over`
function mixHex(base: string, over: string, amount: number): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2]
    .map(i => Math.round(ch(base, i) * (1 - amount) + ch(over, i) * amount).toString(16).padStart(2, '0'))
    .join('');
}

export function buildColors(mode: 'light' | 'dark', preset: AccentPreset): Colors {
  const base = mode === 'light' ? LIGHT_BASE : DARK_BASE;
  const accent = mode === 'light' ? preset.light : preset.value;
  return {
    ...base,
    accent,
    accentText: mode === 'light' ? preset.lightText : preset.text,
    accentDark: preset.value,
    save:       accent,
    // The most tint every preset's accent text survives at 4.5:1: 6% over the white card
    // in light (worst 4.62, Blue), 10% over the darker background in dark (worst 4.55, Blue),
    // which also keeps the fill from washing the text out against the card
    accentTint: mode === 'light' ? mixHex(base.surface, accent, 0.06) : mixHex(base.background, accent, 0.10),
    skeleton:   mixHex(mode === 'light' ? base.background : base.surface, base.textSecondary, 0.30),
  };
}


// ── Context ───────────────────────────────────────────────────────────────────

export type ThemePreference = 'system' | 'light' | 'dark';

type ThemeContextType = {
  colors:            Colors;
  mode:              'light' | 'dark';
  accentPreset:      AccentPreset;
  accentPresets:     AccentPreset[];
  toggleMode:        () => void;
  // 'system' follows the phone's light/dark setting; the others pin a mode
  themePreference:   ThemePreference;
  setThemePreference: (pref: ThemePreference) => void;
  setAccentPreset:   (preset: AccentPreset) => void;
  resetAccent:       () => void;
  loadAccentForUser: (userId: number | string) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextType>(null!);

const KEY_MODE   = '@theme_mode';
export const KEY_ACCENT = '@theme_accent';

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode]               = useState<'light' | 'dark'>('light');
  const [accentPreset, setAccentState] = useState<AccentPreset>(ACCENT_PRESETS[0]);
  const [ready, setReady]             = useState(false);
  // null = user has never explicitly chosen; follow system. 'light'|'dark' = pinned.
  const [pinnedMode, setPinnedMode]   = useState<'light' | 'dark' | null>(null);

  // Load persisted preferences on mount
  useEffect(() => {
    (async () => {
      const [savedMode, savedAccent] = await Promise.all([
        AsyncStorage.getItem(KEY_MODE),
        AsyncStorage.getItem(KEY_ACCENT),
      ]);
      if (savedMode === 'light' || savedMode === 'dark') {
        setPinnedMode(savedMode);
        setMode(savedMode);
      } else {
        // No saved preference — use the system setting
        const system = Appearance.getColorScheme();
        setMode(system === 'dark' ? 'dark' : 'light');
      }
      if (savedAccent) {
        const found = ACCENT_PRESETS.find(p => p.name === savedAccent);
        if (found) setAccentState(found);
      }
      setReady(true);
    })();
  }, []);

  // Follow system changes only when the user hasn't pinned a preference
  useEffect(() => {
    const sub = Appearance.addChangeListener(({ colorScheme }) => {
      if (pinnedMode === null) {
        setMode(colorScheme === 'dark' ? 'dark' : 'light');
      }
    });
    return () => sub.remove();
  }, [pinnedMode]);

  const toggleMode = useCallback(() => {
    const next = mode === 'light' ? 'dark' : 'light';
    setMode(next);
    setPinnedMode(next);
    AsyncStorage.setItem(KEY_MODE, next);
  }, [mode]);

  const setThemePreference = useCallback((pref: ThemePreference) => {
    if (pref === 'system') {
      setPinnedMode(null);
      setMode(Appearance.getColorScheme() === 'dark' ? 'dark' : 'light');
      AsyncStorage.removeItem(KEY_MODE);
    } else {
      setPinnedMode(pref);
      setMode(pref);
      AsyncStorage.setItem(KEY_MODE, pref);
    }
  }, []);

  const setAccentPreset = useCallback((preset: AccentPreset) => {
    setAccentState(preset);
    AsyncStorage.setItem(KEY_ACCENT, preset.name);
  }, []);

  const resetAccent = useCallback(() => {
    setAccentState(ACCENT_PRESETS[0]);
    AsyncStorage.removeItem(KEY_ACCENT);
  }, []);

  const loadAccentForUser = useCallback(async (userId: number | string) => {
    const saved = await AsyncStorage.getItem(`${KEY_ACCENT}_${userId}`);
    if (saved) {
      const found = ACCENT_PRESETS.find(p => p.name === saved);
      if (found) {
        setAccentState(found);
        return;
      }
    }
    // No saved preference for this user — use default
    setAccentState(ACCENT_PRESETS[0]);
  }, []);

  const colors = useMemo(() => buildColors(mode, accentPreset), [mode, accentPreset]);

  // Memoized so consumers (nearly every screen/component in the app) don't
  // re-render on every ThemeProvider render — only when something about the
  // theme actually changes.
  const value = useMemo<ThemeContextType>(() => ({
    colors, mode, accentPreset, accentPresets: ACCENT_PRESETS,
    toggleMode, themePreference: pinnedMode ?? 'system', setThemePreference,
    setAccentPreset, resetAccent, loadAccentForUser,
  }), [colors, mode, accentPreset, toggleMode, pinnedMode, setThemePreference, setAccentPreset, resetAccent, loadAccentForUser]);

  // Don't render until we've loaded saved preferences to avoid a flash
  if (!ready) return null;

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
