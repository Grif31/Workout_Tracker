import '@testing-library/jest-native/extend-expect';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock')
);

// Keychain/keystore stand-in. Exposed as __store so a test can inspect what
// was persisted or seed it; utils/tokenStorage wipes it on a fresh install
// (no AsyncStorage marker), so tests that clear AsyncStorage start clean.
jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    __store: store,
    AFTER_FIRST_UNLOCK: 0,
    WHEN_UNLOCKED: 5,
    getItemAsync: jest.fn(async (k: string) => (store.has(k) ? store.get(k)! : null)),
    setItemAsync: jest.fn(async (k: string, v: string) => { store.set(k, v); }),
    deleteItemAsync: jest.fn(async (k: string) => { store.delete(k); }),
  };
});

jest.mock('@expo/vector-icons', () => ({
  Ionicons: 'Ionicons',
  MaterialIcons: 'MaterialIcons',
  FontAwesome: 'FontAwesome',
  FontAwesome5: 'FontAwesome5',
}));

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(() => Promise.resolve({ canceled: true })),
  MediaTypeOptions: { Images: 'Images' },
  requestMediaLibraryPermissionsAsync: jest.fn(() =>
    Promise.resolve({ status: 'granted' })
  ),
}));

jest.mock('expo-linear-gradient', () => ({
  LinearGradient: ({ children }: any) => children,
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: any) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('react-native-gifted-charts', () => ({
  BarChart: () => null,
  LineChart: () => null,
}));

jest.mock('@react-navigation/native', () => {
  const { useEffect } = require('react');
  const nav = {
    navigate: jest.fn(),
    goBack: jest.fn(),
    push: jest.fn(),
    replace: jest.fn(),
    setOptions: jest.fn(),
    addListener: jest.fn(() => jest.fn()),
    isFocused: jest.fn(() => true),
  };
  return {
    ...jest.requireActual('@react-navigation/native'),
    useFocusEffect: (cb: () => void) => { useEffect(() => { cb(); return () => {}; }, []); },
    useNavigation: () => nav,
    useRoute: () => ({ params: {} }),
    // Needs a real navigator otherwise; tests read its last call to check a
    // screen's unsaved-changes guard (utils/useDiscardGuard)
    usePreventRemove: jest.fn(),
  };
});

jest.mock('./context/AuthContext', () => {
  const loginFn = jest.fn();
  const logoutFn = jest.fn();
  const updateUserFn = jest.fn();
  return {
    useAuth: () => ({
      user: {
        id: 1, username: 'testuser', email: 'test@example.com',
        name: 'Test User', bio: null, bodyweight: 185,
        weight_unit: 'lbs', profile_pic_url: null, active_routine_id: null,
      },
      token: 'test-token',
      login: loginFn,
      logout: logoutFn,
      updateUser: updateUserFn,
      loading: false,
    }),
    AuthProvider: ({ children }: any) => children,
  };
});

jest.mock('./context/ThemeContext', () => ({
  useTheme: () => ({
    colors: {
      background: '#000', surface: '#1C1C1E', border: '#333', switchTrack: '#333', inputBorder: '#6E6E73', prGold: '#f9de73', prGoldBorder: '#f9de73',
      textPrimary: '#FFF', textSecondary: '#AAA', placeholder: '#666',
      accent: '#30D158', accentText: '#000', accentDark: '#30D158', save: '#30D158', danger: '#FF453A', dangerText: '#000000',
      warmup: '#FF9500', skeleton: '#3E3E41',
    },
    mode: 'dark',
    accentPreset: { name: 'Green', value: '#30D158', text: '#000' },
    toggleMode: jest.fn(),
    themePreference: 'system',
    setThemePreference: jest.fn(),
    setAccentPreset: jest.fn(),
  }),
  ThemeProvider: ({ children }: any) => children,
  ACCENT_PRESETS: [{ name: 'Green', value: '#30D158', text: '#000' }],
  KEY_ACCENT: '@theme_accent',
}));

jest.mock('./context/WorkoutSessionContext', () => ({
  useWorkoutSession: () => ({
    session: null,
    saveSession: jest.fn(),
    clearSession: jest.fn(),
    isWorkoutOpen: false,
    setWorkoutOpen: jest.fn(),
  }),
  WorkoutSessionProvider: ({ children }: any) => children,
  SESSION_KEY: 'minimized_workout_session',
}));

jest.mock('react-native-svg', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: View, Svg: View, Path: View, Circle: View, G: View,
    Rect: View, Line: View, Ellipse: View, Polygon: View, Polyline: View,
    Defs: View, LinearGradient: View, RadialGradient: View, Stop: View, Text: View, TSpan: View, ClipPath: View,
  };
});

jest.mock('react-native-body-highlighter', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('react-native-view-shot', () => ({
  captureRef: jest.fn(() => Promise.resolve('file://mock.png')),
  releaseCapture: jest.fn(),
}));

// No GL in jest: the 3D badge stays on its flat stand-in
jest.mock('expo-gl', () => ({
  GLView: Object.assign(() => null, {
    createContextAsync: jest.fn(() => Promise.reject(new Error('no GL in jest'))),
    destroyContextAsync: jest.fn(() => Promise.resolve(true)),
    takeSnapshotAsync: jest.fn(),
  }),
}));

jest.mock('expo-sharing', () => ({
  shareAsync: jest.fn(() => Promise.resolve()),
  isAvailableAsync: jest.fn(() => Promise.resolve(true)),
}));

// react-native-reanimated and worklets require native init — stub without importing real module
jest.mock('react-native-worklets', () => ({
  createSerializable: jest.fn((v: any) => v),
  makeShareable: jest.fn((v: any) => v),
  makeShareableCloneRecursive: jest.fn((v: any) => v),
  isShareableRef: jest.fn(() => false),
  runOnUI: jest.fn((fn: any) => fn),
  runOnJS: jest.fn((fn: any) => fn),
  scheduleOnRN: jest.fn((fn: any, ...args: any[]) => fn(...args)),
}));
jest.mock('react-native-reanimated', () => {
  const RN = require('react-native');
  // .get()/.set() are the compiler-safe accessors app code uses (set also takes an updater)
  const shared = (v: any) => {
    const s: any = { value: v };
    s.get = () => s.value;
    s.set = (n: any) => { s.value = typeof n === 'function' ? n(s.value) : n; };
    return s;
  };
  // Entering/exiting animations are builders: FadeInDown.delay(200).duration(400).
  // Every method returns the builder, so any chain the screens use resolves.
  const entering = () => {
    const builder: any = new Proxy({}, { get: () => () => builder });
    return builder;
  };
  return {
    __esModule: true,
    // Screens render <Animated.View entering={FadeInDown}> off the default export.
    default: {
      createAnimatedComponent: (c: any) => c,
      View: RN.View, Text: RN.Text, Image: RN.Image,
      ScrollView: RN.ScrollView, FlatList: RN.FlatList,
    },
    createAnimatedComponent: (c: any) => c,
    // Kept across renders, as the real one is
    useSharedValue: (v: any) => {
      const ref = require('react').useRef(null);
      if (ref.current === null) ref.current = shared(v);
      return ref.current;
    },
    useDerivedValue: (fn: any) => shared(fn()),
    useAnimatedStyle: (fn: any) => fn(),
    useAnimatedProps: (fn: any) => fn(),
    useAnimatedRef: () => ({ current: null }),
    useAnimatedScrollHandler: jest.fn(),
    useScrollOffset: () => shared(0),
    useFrameCallback: jest.fn(() => ({ setActive: jest.fn(), isActive: false, callbackId: 0 })),
    // Off the UI thread the real measure returns null
    measure: jest.fn(() => null),
    scrollTo: jest.fn(),
    useAnimatedReaction: jest.fn(),
    useAnimatedSensor: jest.fn(() => ({ sensor: shared({ x: 0, y: 0, z: 0 }), unregister: jest.fn(), isAvailable: false, config: {} })),
    SensorType: { ACCELEROMETER: 1, GYROSCOPE: 2, GRAVITY: 3, MAGNETIC_FIELD: 4, ROTATION: 5 },
    useAnimatedGestureHandler: jest.fn(),
    withTiming: (v: any) => v,
    withSpring: (v: any) => v,
    withDelay: (_: any, v: any) => v,
    withRepeat: (v: any) => v,
    withSequence: (...args: any[]) => args[args.length - 1],
    cancelAnimation: jest.fn(),
    runOnJS: (fn: any) => fn,
    runOnUI: (fn: any) => fn,
    interpolate: jest.fn((v: any) => v),
    interpolateColor: jest.fn((v: any) => v),
    Extrapolation: { CLAMP: 'clamp', EXTEND: 'extend', IDENTITY: 'identity' },
    Easing: { linear: (t: any) => t, ease: (t: any) => t, cubic: (t: any) => t, inOut: (f: any) => f, bezier: () => (t: any) => t },
    ReduceMotion: { System: 'system', Always: 'always', Never: 'never' },
    getUseOfValueInStyleWarning: jest.fn(),
    addWhitelistedNativeProps: jest.fn(),
    addWhitelistedUIProps: jest.fn(),
    FadeIn: entering(),
    FadeInDown: entering(),
    FadeInUp: entering(),
    FadeOut: entering(),
    ZoomIn: entering(),
    ZoomOut: entering(),
    Layout: entering(),
    LinearTransition: entering(),
    View: RN.View,
    Text: RN.Text,
    Image: RN.Image,
    ScrollView: RN.ScrollView,
    FlatList: RN.FlatList,
  };
});

// The rest of the library loads fine in Jest; only GestureDetector throws.
jest.mock('react-native-gesture-handler', () => ({
  ...jest.requireActual('react-native-gesture-handler'),
  ...require('./__tests__/testUtils').gestureHandlerStub(),
}));

jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  wrap: (c: any) => c,
  captureException: jest.fn(),
  setUser: jest.fn(),
}));

// react-native-purchases ships untransformable minified deps — never load real IAP in tests
jest.mock('react-native-purchases', () => ({
  __esModule: true,
  default: {
    configure: jest.fn(),
    logIn: jest.fn(() => Promise.resolve({ customerInfo: { entitlements: { active: {} } } })),
    logOut: jest.fn(() => Promise.resolve()),
    addCustomerInfoUpdateListener: jest.fn(),
    removeCustomerInfoUpdateListener: jest.fn(),
    getCustomerInfo: jest.fn(() => Promise.resolve({ entitlements: { active: {} } })),
    getOfferings: jest.fn(() => Promise.resolve({ current: null })),
    purchasePackage: jest.fn(),
    restorePurchases: jest.fn(() => Promise.resolve({ entitlements: { active: {} } })),
    checkTrialOrIntroductoryPriceEligibility: jest.fn(() => Promise.resolve({})),
  },
  INTRO_ELIGIBILITY_STATUS: { INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2 },
}));

jest.mock('./context/PurchaseContext', () => ({
  usePurchase: () => ({
    isPremium: true,
    offerings: null,
    subscription: null,
    offeringsState: 'ready',
    reloadOfferings: jest.fn(() => Promise.resolve()),
    checkTrialEligibility: jest.fn(() => Promise.resolve({})),
    purchasePackage: jest.fn(() => Promise.resolve('purchased')),
    restorePurchases: jest.fn(() => Promise.resolve('restored')),
    loading: false,
  }),
  PurchaseProvider: ({ children }: any) => children,
}));
