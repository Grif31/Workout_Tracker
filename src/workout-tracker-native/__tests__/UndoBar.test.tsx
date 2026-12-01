import React from 'react';
import { act, render } from '@testing-library/react-native';
import UndoBar from '../components/UndoBar';

describe('UndoBar', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('gives a second removal with the same message its own full window', () => {
    const onDismiss = jest.fn();
    const bar = (undoKey: object) => (
      <UndoBar visible undoKey={undoKey} message="Set 2 removed from Bench Press" onUndo={jest.fn()} onDismiss={onDismiss} />
    );
    const r = render(bar({}));
    act(() => { jest.advanceTimersByTime(3500); });
    r.rerender(bar({}));
    act(() => { jest.advanceTimersByTime(3500); });
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => { jest.advanceTimersByTime(500); });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('does not restart when the screen re-renders', () => {
    const onDismiss = jest.fn();
    const key = {};
    const bar = () => <UndoBar visible undoKey={key} message="Removed Squat" onUndo={jest.fn()} onDismiss={onDismiss} />;
    const r = render(bar());
    act(() => { jest.advanceTimersByTime(3500); });
    r.rerender(bar());
    act(() => { jest.advanceTimersByTime(500); });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
