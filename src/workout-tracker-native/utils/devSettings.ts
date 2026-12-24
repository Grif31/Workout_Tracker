import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { setApiBase } from './api';

// Dev build only: switches set from the dev menu (components/DevTools.tsx).
// Read once at launch, before anything renders, and every change reloads the
// app, so nothing has to react to them changing mid-session.
const DEV_SETTINGS_KEY = 'dev_settings';

export type ApiTarget = 'prod' | 'local';

export type DevSettings = {
  api: ApiTarget;
  dayOffset: number;
  // Unset means the default in constants/featureFlags.ts.
  paywallPreview?: boolean;
  forceOnboarding?: boolean;
};

const DEFAULTS: DevSettings = { api: 'prod', dayOffset: 0 };
let current: DevSettings = DEFAULTS;

export const devSettings = (): DevSettings => current;

const LOCAL_API_PORT = 5000;

// The computer running Metro, which is where `flask run --host 0.0.0.0` runs
// too. Null when the bundle didn't come from a dev server.
export function localApiHost(): string | null {
  const hostUri = Constants.expoConfig?.hostUri;
  if (!hostUri) return null;
  return `${hostUri.split(':')[0]}:${LOCAL_API_PORT}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const RealDate = Date;

// Moves every `new Date()` and `Date.now()` by whole days, so "today" can be
// any day without touching the phone's clock. A plain function, not a class
// extending Date: it keeps `Date()` callable without `new`, and sharing the
// real prototype keeps `instanceof Date` true for both kinds of date.
function shiftClock(days: number) {
  if (!days) return;
  const offset = days * DAY_MS;
  function ShiftedDate(this: unknown, ...args: unknown[]) {
    if (!(this instanceof ShiftedDate)) return new RealDate(RealDate.now() + offset).toString();
    return args.length === 0
      ? new RealDate(RealDate.now() + offset)
      : new (RealDate as unknown as new (...a: unknown[]) => Date)(...args);
  }
  ShiftedDate.prototype = RealDate.prototype;
  ShiftedDate.now = () => RealDate.now() + offset;
  ShiftedDate.parse = RealDate.parse;
  ShiftedDate.UTC = RealDate.UTC;
  (globalThis as { Date: unknown }).Date = ShiftedDate;
}

export async function loadDevSettings(): Promise<void> {
  if (!__DEV__) return;
  try {
    const raw = await AsyncStorage.getItem(DEV_SETTINGS_KEY);
    if (raw) current = { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {}
  const host = localApiHost();
  if (current.api === 'local' && host) setApiBase(`http://${host}`);
  shiftClock(current.dayOffset);
}

export async function updateDevSettings(patch: Partial<DevSettings>): Promise<void> {
  current = { ...current, ...patch };
  await AsyncStorage.setItem(DEV_SETTINGS_KEY, JSON.stringify(current));
}
