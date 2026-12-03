import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { View } from 'react-native';
import RestTimer from '../components/workout/RestTimer';
import { BUBBLE_SIZE, bubbleBounds, bubbleRestPoint, rubberBand } from '../components/workout/restBubble';

// Gesture builders chain; the detector just renders its child.
jest.mock('react-native-gesture-handler', () => {
  const builder: any = new Proxy({}, { get: () => () => builder });
  return {
    Gesture: { Pan: () => builder, Tap: () => builder, Race: () => builder },
    GestureDetector: ({ children }: any) => children,
  };
});

jest.mock('../context/ThemeContext', () => ({
  useTheme: () => ({
    colors: {
      surface: '#1C1C1E', border: '#38383A', accent: '#30D158', accentText: '#000',
      textPrimary: '#FFF', textSecondary: '#8E8E93',
    },
  }),
}));

const props = {
  endsAt: null, pausedLeft: 90, restTotal: 120, restPaused: false,
  onStop: jest.fn(), onPause: jest.fn(), onResume: jest.fn(), onAdjust: jest.fn(),
};

describe('RestTimer bubble', () => {
  it('minimizes to a labelled bubble and expands again', () => {
    const { getByLabelText, queryByLabelText } = render(<RestTimer {...props} />);
    fireEvent.press(getByLabelText('Minimize rest timer'));
    expect(queryByLabelText('Stop rest timer')).toBeNull();

    const bubble = getByLabelText('Rest timer, 1:30 left. Expand');
    fireEvent(bubble, 'accessibilityTap');
    expect(getByLabelText('Stop rest timer')).toBeTruthy();
  });

  it('says when the rest is paused', () => {
    const { getByLabelText } = render(<RestTimer {...props} restPaused />);
    fireEvent.press(getByLabelText('Minimize rest timer'));
    expect(getByLabelText('Rest timer, 1:30 left, paused. Expand')).toBeTruthy();
  });
});

describe('RestTimer ring', () => {
  // The track and the arc must be one geometry: an SVG transform on the arc alone shifted it off the track
  const expectAligned = (found: any[]) => {
    // Every SVG element is a View in tests (jest.setup.ts): the circles are the ones with a radius
    const circles = found.filter(c => c.props.r != null);
    expect(circles).toHaveLength(2);
    const [track, arc] = circles.map(c => c.props);
    expect([arc.cx, arc.cy, arc.r]).toEqual([track.cx, track.cy, track.r]);
    expect(arc.transform).toBeUndefined();
    expect(track.transform).toBeUndefined();
  };

  it('draws the arc on the track, in the card and in the bubble', () => {
    const { UNSAFE_getAllByType, getByLabelText } = render(<RestTimer {...props} />);
    expectAligned(UNSAFE_getAllByType(View));
    fireEvent.press(getByLabelText('Minimize rest timer'));
    expectAligned(UNSAFE_getAllByType(View));
  });
});

describe('RestTimer countdown', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-03T12:00:00Z'));
  });
  afterEach(() => jest.useRealTimers());

  it('ticks itself from the finish time, turning over as each second ends', () => {
    const { getByText } = render(<RestTimer {...props} endsAt={Date.now() + 90_000} />);
    expect(getByText('1:30')).toBeTruthy();
    act(() => { jest.advanceTimersByTime(999); });
    expect(getByText('1:30')).toBeTruthy();
    act(() => { jest.advanceTimersByTime(20); });
    expect(getByText('1:29')).toBeTruthy();
    act(() => { jest.advanceTimersByTime(29_000); });
    expect(getByText('1:00')).toBeTruthy();
  });

  it('starts part way through a second without showing it late', () => {
    const { getByText } = render(<RestTimer {...props} endsAt={Date.now() + 60_400} />);
    expect(getByText('1:01')).toBeTruthy();
    act(() => { jest.advanceTimersByTime(420); });
    expect(getByText('1:00')).toBeTruthy();
  });

  it('holds still while paused and picks up from a new finish time', () => {
    const { getByText, rerender } = render(<RestTimer {...props} endsAt={null} pausedLeft={42} restPaused />);
    act(() => { jest.advanceTimersByTime(5000); });
    expect(getByText('0:42')).toBeTruthy();
    rerender(<RestTimer {...props} endsAt={Date.now() + 42_000} pausedLeft={42} />);
    act(() => { jest.advanceTimersByTime(2010); });
    expect(getByText('0:40')).toBeTruthy();
  });

  it('stops at zero', () => {
    const { getByText } = render(<RestTimer {...props} endsAt={Date.now() + 2000} />);
    act(() => { jest.advanceTimersByTime(10_000); });
    expect(getByText('0:00')).toBeTruthy();
    act(() => { jest.advanceTimersByTime(5000); });
    expect(getByText('0:00')).toBeTruthy();
  });
});

describe('bubble drag math', () => {
  const b = bubbleBounds(390, 844);

  it('follows the finger inside the bounds', () => {
    expect(rubberBand(150, b.minX, b.maxX)).toBe(150);
  });

  it('resists past an edge instead of stopping dead, more the further it goes', () => {
    const past40 = rubberBand(b.maxX + 40, b.minX, b.maxX);
    const past120 = rubberBand(b.maxX + 120, b.minX, b.maxX);
    expect(past40).toBeGreaterThan(b.maxX);
    expect(past40).toBeLessThan(b.maxX + 40);
    expect(past120 - b.maxX).toBeLessThan(120 * 0.5);
    expect(past120).toBeGreaterThan(past40);
    expect(rubberBand(b.minX - 40, b.minX, b.maxX)).toBeLessThan(b.minX);
  });

  it('rests on the side the bubble was dropped on', () => {
    expect(bubbleRestPoint(40, 300, 0, 0, b).x).toBe(b.minX);
    expect(bubbleRestPoint(300, 300, 0, 0, b).x).toBe(b.maxX);
  });

  it('crosses to the far side on a flick', () => {
    expect(bubbleRestPoint(40, 300, 1500, 0, b).x).toBe(b.maxX);
    expect(bubbleRestPoint(300, 300, -1500, 0, b).x).toBe(b.minX);
  });

  it('keeps its height, inside the vertical bounds', () => {
    expect(bubbleRestPoint(40, 300, 0, 0, b).y).toBe(300);
    expect(bubbleRestPoint(40, 20, 0, -2000, b).y).toBe(b.minY);
    expect(bubbleRestPoint(40, 900, 0, 2000, b).y).toBe(b.maxY);
    expect(b.maxX).toBe(390 - BUBBLE_SIZE - 8);
  });
});
