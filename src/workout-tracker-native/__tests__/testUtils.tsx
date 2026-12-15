/**
 * Shared test helpers: mock values, navigation factories, and fetch stubs.
 * No jest.mock() calls here — keep this side-effect free so it can be
 * imported without surprising hoisting behaviour.
 */

// ── Mock user / auth context values ──────────────────────────────────────────

export const mockUser = {
  id: 1,
  username: 'testuser',
  email: 'test@example.com',
  name: 'Test User',
  bio: null,
  bodyweight: 185,
  height: null,
  weight_unit: 'lbs',
  profile_pic_url: null,
  active_routine_id: null,
};

export const mockAuthContext = {
  user: mockUser,
  token: 'test-token',
  login: jest.fn(),
  logout: jest.fn(),
  updateUser: jest.fn(),
  loading: false,
};

export const mockThemeColors = {
  background: '#000000',
  surface: '#1C1C1E',
  border: '#3A3A3C',
  switchTrack: '#3A3A3C',
  inputBorder: '#6E6E73',
  prGold: '#f9de73',
  prGoldBorder: '#f9de73',
  textPrimary: '#FFFFFF',
  textSecondary: '#AEAEB2',
  placeholder: '#636366',
  accent: '#30D158',
  accentText: '#000000',
  accentDark: '#30D158',
  save: '#30D158',
  danger: '#FF453A',
  dangerText: '#000000',
};

export const mockThemeContext = {
  colors: mockThemeColors,
  scheme: 'dark' as const,
  mode: 'dark' as const,
  accent: { name: 'Green', value: '#30D158', text: '#000000' },
  accentPreset: { name: 'Green', value: '#30D158', text: '#000000' },
  setAccent: jest.fn(),
  toggleMode: jest.fn(),
  themePreference: 'system',
  setThemePreference: jest.fn(),
  setAccentPreset: jest.fn(),
};

export const mockWorkoutSession = {
  session: null,
  saveSession: jest.fn(),
  clearSession: jest.fn(),
};

// ── Gesture handler stub ──────────────────────────────────────────────────────

// A real GestureDetector throws in Jest (Reanimated.useEvent is not a function).
// jest.setup.ts lays this over the real module; a test file that mocks
// react-native-gesture-handler wholesale spreads it in jest.mock (require it
// inside the factory, which can't close over imports) and adds its extras.
// Every builder method returns the builder, so any chain resolves.
export function gestureHandlerStub() {
  const builder: any = new Proxy({}, { get: () => () => builder });
  return {
    Gesture: new Proxy({}, { get: () => () => builder }),
    GestureDetector: ({ children }: any) => children,
    // The real one installs the native module on first render, which Jest doesn't have
    GestureHandlerRootView: require('react-native').View,
  };
}

// ── Mock navigation ────────────────────────────────────────────────────────────

export function createMockNavigation(overrides = {}) {
  return {
    navigate: jest.fn(),
    goBack: jest.fn(),
    push: jest.fn(),
    pop: jest.fn(),
    replace: jest.fn(),
    setOptions: jest.fn(),
    setParams: jest.fn(),
    addListener: jest.fn(() => jest.fn()),
    removeListener: jest.fn(),
    isFocused: jest.fn(() => true),
    canGoBack: jest.fn(() => false),
    popTo: jest.fn(),
    ...overrides,
  };
}

export function createMockRoute(name: string, params: Record<string, any> = {}) {
  return { key: name, name, params };
}

// ── Fetch stub ────────────────────────────────────────────────────────────────

export function mockFetch(responseData: any, ok = true, status = 200) {
  (global.fetch as jest.Mock) = jest.fn(() =>
    Promise.resolve({
      ok,
      status,
      json: () => Promise.resolve(responseData),
    })
  );
}

export function mockFetchSequence(responses: Array<{ data: any; ok?: boolean }>) {
  let call = 0;
  (global.fetch as jest.Mock) = jest.fn(() => {
    const r = responses[Math.min(call++, responses.length - 1)];
    return Promise.resolve({
      ok: r.ok !== false,
      status: r.ok === false ? 400 : 200,
      json: () => Promise.resolve(r.data),
    });
  });
}
