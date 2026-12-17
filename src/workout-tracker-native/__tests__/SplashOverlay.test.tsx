/**
 * The splash laid over the app from launch: it must stay up while loading,
 * then hand back (onDone) once the zoom has played, with or without Reduce
 * Motion, or the overlay would sit over the app for good.
 */
import React from 'react';
import { AccessibilityInfo, Animated } from 'react-native';
import { render, act } from '@testing-library/react-native';
import SplashOverlay from '../components/SplashOverlay';

jest.mock('theme/spacing', () => ({ spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } }));

describe('SplashOverlay', () => {
  afterEach(() => jest.restoreAllMocks());

  it.each([false, true])('stays while loading, then calls onDone once the zoom ends (reduce motion %s)', async reduce => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduce);
    const onDone = jest.fn();
    const progress = new Animated.Value(0);
    const r = render(<SplashOverlay progress={progress} exiting={false} onDone={onDone} />);
    await act(async () => { await Promise.resolve(); });
    act(() => { jest.advanceTimersByTime(5000); });
    expect(onDone).not.toHaveBeenCalled();

    r.rerender(<SplashOverlay progress={progress} exiting onDone={onDone} />);
    expect(onDone).not.toHaveBeenCalled();
    act(() => { jest.advanceTimersByTime(1000); });
    expect(onDone).toHaveBeenCalledTimes(1);
    act(() => { jest.advanceTimersByTime(2000); });
    expect(onDone).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });

  it('removes itself on the backstop when the zoom never starts', () => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise(() => {}));
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    const onDone = jest.fn();
    render(<SplashOverlay progress={new Animated.Value(0)} exiting onDone={onDone} />);
    act(() => { jest.advanceTimersByTime(1999); });
    expect(onDone).not.toHaveBeenCalled();
    act(() => { jest.advanceTimersByTime(1); });
    expect(onDone).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });
});
