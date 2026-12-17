import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import { spacing } from '../theme/spacing';

// Mirrors the native splash (app.config.js → Arete_splash.png, contain,
// #141416) so the handoff from the OS splash is seamless. Theme-independent,
// like the native splash, hence the fixed colors instead of theme tokens.
export const SPLASH_BG = '#141416';
const SPLASH_IMAGE = require('../assets/Arete_splash.png');

// The logo's centre in Arete_splash.png, as fractions of the image, so the
// zoom flies into the logo rather than the middle of the screen
const LOGO_X = 0.492;
const LOGO_Y = 0.469;
const IMAGE_ASPECT = 1284 / 2778;
const ZOOM = 8;
const DURATION_MS = 500;
// The overlay covers the whole app, so it goes after this even if the
// animation never reports finishing
const BACKSTOP_MS = 2000;

type Props = {
  /** 0 to 1: the launch's loading progress, drawn as a bar under the logo. */
  progress: Animated.Value;
  /** Set once loading is done: zooms into the logo while fading, then calls onDone. */
  exiting: boolean;
  onDone: () => void;
};

/**
 * The one splash screen, laid over the app from launch until it has zoomed
 * away. It stays mounted through every loading phase (auth, preload,
 * onboarding check) because each fresh <Image> draws blank until it decodes:
 * a splash per phase flashed an empty screen at every handoff. Scale and
 * opacity only, on the native driver, so the zoom stays smooth while the JS
 * thread is busy mounting the tabs. With Reduce Motion on it only fades.
 */
export default function SplashOverlay({ progress, exiting, onDone }: Props) {
  const { width, height } = useWindowDimensions();
  const exit = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const done = useRef(false);
  const finish = useRef(onDone);
  finish.current = () => {
    if (done.current) return;
    done.current = true;
    onDone();
  };

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then(reduce => { if (!cancelled) setReduceMotion(reduce); });
    return () => { cancelled = true; };
  }, []);

  // Loading again before the zoom ended (signing straight back in): back to
  // the whole splash
  useEffect(() => {
    if (exiting) return;
    exit.setValue(0);
    done.current = false;
  }, [exiting, exit]);

  useEffect(() => {
    if (!exiting) return;
    const timer = setTimeout(() => {
      if (__DEV__ && !done.current) console.warn('SplashOverlay: exit animation never finished, removed by the backstop');
      finish.current();
    }, BACKSTOP_MS);
    return () => clearTimeout(timer);
  }, [exiting]);

  useEffect(() => {
    if (!exiting || reduceMotion === null) return;
    const anim = Animated.timing(exit, {
      toValue: 1,
      duration: reduceMotion ? 250 : DURATION_MS,
      easing: reduceMotion ? Easing.linear : Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start(({ finished }) => { if (finished) finish.current(); });
    return () => anim.stop();
  }, [exiting, reduceMotion, exit]);

  // Where `contain` draws the image, to find the logo on any screen shape
  const imageW = width / height > IMAGE_ASPECT ? height * IMAGE_ASPECT : width;
  const imageH = width / height > IMAGE_ASPECT ? height : width / IMAGE_ASPECT;
  const dx = (LOGO_X - 0.5) * imageW;
  const dy = (LOGO_Y - 0.5) * imageH;

  const scale = exit.interpolate({ inputRange: [0, 1], outputRange: [1, reduceMotion ? 1 : ZOOM] });
  const opacity = exit.interpolate({ inputRange: [reduceMotion ? 0 : 0.35, 1], outputRange: [1, 0], extrapolate: 'clamp' });
  // The bar goes first, so the zoom is the logo alone
  const barOpacity = exit.interpolate({ inputRange: [0, 0.15], outputRange: [1, 0], extrapolate: 'clamp' });

  return (
    <Animated.View pointerEvents={exiting ? 'none' : 'auto'} style={[styles.overlay, { opacity }]}>
      <Animated.Image
        source={SPLASH_IMAGE}
        resizeMode="contain"
        fadeDuration={0}
        // Scale about the logo: move it to the origin, scale, move it back
        style={[styles.image, {
          transform: [{ translateX: dx }, { translateY: dy }, { scale }, { translateX: -dx }, { translateY: -dy }],
        }]}
      />
      <Animated.View style={[styles.footer, { opacity: barOpacity }]}>
        <View style={styles.barTrack}>
          <Animated.View
            style={[styles.barFill, {
              width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'], extrapolate: 'clamp' }),
            }]}
          />
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: SPLASH_BG },
  image: { ...StyleSheet.absoluteFill, width: '100%', height: '100%' },
  footer: {
    position: 'absolute',
    bottom: spacing.xl * 3,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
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
