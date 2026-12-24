import AsyncStorage from '@react-native-async-storage/async-storage';
import { USER_KEY } from '../constants/storageKeys';
import { saveTokenPair, saveAccessToken, clearStoredTokens } from './tokenStorage';
import { showToast } from './toast';
import { toLocalDateStr } from './date';
import { markDataChanged } from './appCache';

let BASE = process.env.EXPO_PUBLIC_API_URL ?? '';

// Dev build only: the dev menu's local server (utils/devSettings.ts), set
// before the first request.
export function setApiBase(url: string) {
  if (__DEV__) BASE = url;
}

// Converts a stored relative path (/static/...) to a full URL using the current API base.
// Passes through already-absolute URLs (http/https) and local file URIs unchanged.
// Safe to call on null/undefined — returns undefined so <Image source> is skipped.
export function resolveMediaUrl(path: string | null | undefined): string | undefined {
  if (!path) return undefined;
  if (path.startsWith('http') || path.startsWith('data:') || path.startsWith('file://') || path.startsWith('content://')) return path;
  return `${BASE}${path}`;
}
const NETWORK_ERROR_MSG = 'Network error. Check your connection and try again.';
// Marked by name, not a subclass: Babel-compiled classes extending Error can fail instanceof checks.
const NETWORK_ERROR_NAME = 'NetworkError';

function networkError(): Error {
  const err = new Error('Network request failed');
  err.name = NETWORK_ERROR_NAME;
  return err;
}

// apiFetch has already shown the network toast for these, so callers skip their own alert.
export function isNetworkError(err: unknown): boolean {
  return err instanceof Error && err.name === NETWORK_ERROR_NAME;
}

// Module-level token store — lives outside React so apiFetch can read the
// latest tokens without needing a context ref or prop drilling.
let _access = '';
let _refresh = '';

// Registered by AuthContext on mount. Called when the refresh token is expired
// or invalid so the context can clear user state and show the login screen.
let _onUnauthenticated: (() => void) | null = null;

// Called by AuthContext after login or on app start (restoring from secure storage).
export function setTokens(access: string, refresh: string) {
  _access = access;
  _refresh = refresh;
}

// For a mid-session token swap (change-password revokes every older token,
// then returns a fresh pair): persisted too, or the next cold start would
// restore the revoked pair and sign the user out.
export async function saveTokens(access: string, refresh: string) {
  setTokens(access, refresh);
  await saveTokenPair(access, refresh);
}

// Dev build only: the server answers 401 to a garbled token, the same as an
// expired one, so the next request goes through the refresh path.
export function expireAccessTokenForDev() {
  if (__DEV__ && _access) _access = `${_access}x`;
}

// Called by AuthContext on logout.
export function clearTokens() {
  _access = '';
  _refresh = '';
}

// Lets AuthContext register a callback that fires when the session is no longer
// recoverable (both access and refresh tokens are invalid/expired).
export function registerUnauthCallback(cb: () => void) {
  _onUnauthenticated = cb;
}

// Exchanges the refresh token for a new access token, updates the module store
// and secure storage. `invalid: true` means the server itself rejected the
// refresh token (401/422 — genuinely expired or malformed), which is the only
// case that should force a logout. A thrown network error or a server-side
// failure (5xx) doesn't tell us anything about whether the token is still
// good, so those come back as `invalid: false` — the caller should leave the
// session alone and let this one request fail instead of signing the user out
// (e.g. a phone reconnecting after being locked mid-workout must not be read
// as "session expired").
type RefreshOutcome = { ok: true; token: string } | { ok: false; invalid: boolean };

async function doRefresh(): Promise<RefreshOutcome> {
  if (!_refresh) return { ok: false, invalid: true };
  let res: Response;
  try {
    res = await fetch(`${BASE}/api/refresh`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${_refresh}` },
    });
  } catch {
    return { ok: false, invalid: false };
  }
  if (!res.ok) {
    return { ok: false, invalid: res.status === 401 || res.status === 422 };
  }
  try {
    const data = await res.json();
    const newAccess = data.access_token as string;
    _access = newAccess;
    if (data.refresh_token) {
      _refresh = data.refresh_token as string;
      await saveTokenPair(newAccess, _refresh);
    } else {
      await saveAccessToken(newAccess);
    }
    return { ok: true, token: newAccess };
  } catch {
    return { ok: false, invalid: false };
  }
}

/**
 * How long a workout save waits before giving up and going to the offline
 * queue. A save is small, so on a working connection it lands in a second or
 * two; past this the connection isn't working. Giving up early is safe: the
 * workout's client_id makes the server ignore it if it did land.
 */
export const SAVE_TIMEOUT_MS = 15_000;

// fetch with an optional deadline. A request past it is aborted and fails the
// same way a dropped connection does.
async function fetchWithin(url: string, init: RequestInit, timeoutMs?: number): Promise<Response> {
  if (!timeoutMs) return fetch(url, init);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// Drop-in replacement for fetch() that handles auth transparently:
//   • Injects the Authorization header automatically
//   • On 401: silently refreshes the access token and retries once
//   • If refresh fails: wipes tokens and fires the unauthenticated callback
//   • On network failure: shows a toast and throws (callers should catch)
//   • `timeoutMs`: gives up after that long, failing as a network failure
export async function apiFetch(path: string, options: RequestInit & { timeoutMs?: number } = {}): Promise<Response> {
  const { timeoutMs, ...init } = options;
  const headers = new Headers(init.headers as HeadersInit | undefined);
  if (_access) headers.set('Authorization', `Bearer ${_access}`);
  // The server runs on UTC; this lets "this week" stats and streaks roll over
  // at the user's midnight instead of the server's.
  headers.set('X-Local-Date', toLocalDateStr(new Date()));

  let res: Response;
  try {
    res = await fetchWithin(`${BASE}${path}`, { ...init, headers }, timeoutMs);
  } catch {
    // Network unreachable — no HTTP response at all.
    showToast(NETWORK_ERROR_MSG);
    throw networkError();
  }

  if (res.status === 401 && _refresh) {
    const outcome = await doRefresh();
    if (outcome.ok) {
      // Retry the original request with the refreshed token.
      headers.set('Authorization', `Bearer ${outcome.token}`);
      try {
        res = await fetchWithin(`${BASE}${path}`, { ...init, headers }, timeoutMs);
      } catch {
        showToast(NETWORK_ERROR_MSG);
        throw networkError();
      }
    } else if (outcome.invalid) {
      // Refresh token is expired or invalid — session is unrecoverable.
      // Wipe everything and send the user back to the login screen.
      clearTokens();
      await clearStoredTokens();
      await AsyncStorage.removeItem(USER_KEY);
      _onUnauthenticated?.();
    }
    // else: refresh failed for a transient reason (network/server trouble) —
    // leave tokens and session alone; this request just stays a 401 and the
    // caller's normal error handling applies. The user stays logged in and can
    // retry once connectivity is back.
  }

  const method = (init.method ?? 'GET').toUpperCase();
  if (res.ok && method !== 'GET' && method !== 'HEAD') markDataChanged();

  return res;
}
