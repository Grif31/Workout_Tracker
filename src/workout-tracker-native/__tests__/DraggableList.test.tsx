/**
 * DraggableList's drag, driven through the pan callbacks each row hands its
 * GestureDetector: lift, slot changes, drop, and the commit to onReorder.
 * Jest runs the worklets as plain functions on the JS thread.
 */
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, render } from '@testing-library/react-native';
import * as Reanimated from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import DraggableList from '../components/DraggableList';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Soft: 'soft' },
}));

// Each Pan() records its callbacks; the detector hands the gesture to its row
jest.mock('react-native-gesture-handler', () => {
  const R = require('react');
  const pan = () => {
    const handlers: Record<string, any> = {};
    const builder: any = new Proxy({}, {
      get: (_t, name: string) => (name === 'handlers' ? handlers : (arg: any) => { handlers[name] = arg; return builder; }),
    });
    return builder;
  };
  return {
    Gesture: { Pan: pan },
    GestureDetector: ({ gesture, children }: any) => R.cloneElement(children, { testGesture: gesture }),
  };
});

const ROW = 50;
const GAP = 10;
const STEP = ROW + GAP;
const NAMES = ['Bench', 'Squat', 'Row'];

// Springs settle at once, so a drop commits inside the release
let holdDrop: (() => void) | null = null;
let deferDrop = false;
beforeEach(() => {
  jest.clearAllMocks();
  deferDrop = false;
  holdDrop = null;
  jest.spyOn(Reanimated, 'withSpring').mockImplementation(((v: any, _c: any, cb?: (f: boolean) => void) => {
    if (cb) {
      if (deferDrop) holdDrop = () => cb(true);
      else cb(true);
    }
    return v;
  }) as any);
});
afterEach(() => jest.restoreAllMocks());

function renderList(names = NAMES, onReorder = jest.fn(), onDragActiveChange = jest.fn()) {
  const list = () => (
    <DraggableList
      data={names}
      keyExtractor={n => n}
      rowHeight={ROW}
      gap={GAP}
      onReorder={onReorder}
      onDragActiveChange={onDragActiveChange}
      rowAccessibilityLabel={n => n}
      renderItem={n => <Text>{n}</Text>}
    />
  );
  const utils = render(list());
  // The stubbed useAnimatedStyle runs only on render; Reanimated's would react to the map
  const restyle = () => utils.rerender(list());
  const row = (name: string) => utils.getByLabelText(name);
  const handlers = (name: string) => row(name).props.testGesture.handlers;
  const drag = (name: string, ...dys: number[]) => act(() => {
    handlers(name).onStart({});
    dys.forEach(dy => handlers(name).onUpdate({ translationY: dy }));
  });
  const release = (name: string) => act(() => { handlers(name).onFinalize({ velocityY: 0 }); });
  const translateY = (name: string) => StyleSheet.flatten(row(name).props.style).transform[0].translateY;
  return { ...utils, row, handlers, drag, release, translateY, restyle, onReorder, onDragActiveChange };
}

describe('DraggableList', () => {
  it('lays rows out by slot and holds them in data order', () => {
    const { translateY, getAllByText } = renderList();
    expect(NAMES.map(translateY)).toEqual([0, STEP, 2 * STEP]);
    expect(getAllByText(/./).map(n => n.props.children)).toEqual(NAMES);
  });

  it('a hold lifts the row: haptic, drag-active, drawn above its neighbours', () => {
    const { drag, row, onDragActiveChange } = renderList();
    drag('Bench');
    expect(onDragActiveChange).toHaveBeenLastCalledWith(true);
    expect(Haptics.impactAsync).toHaveBeenCalledWith('light');
    expect(StyleSheet.flatten(row('Bench').props.style).zIndex).toBe(100);
    expect(StyleSheet.flatten(row('Squat').props.style).zIndex).toBeUndefined();
  });

  it('a drag past halfway into the last slot reorders on drop', () => {
    const { drag, release, row, onReorder, onDragActiveChange } = renderList();
    drag('Bench', STEP * 0.6, STEP * 1.6);
    expect(Haptics.selectionAsync).toHaveBeenCalled();
    release('Bench');
    expect(onReorder).toHaveBeenCalledWith(0, 2);
    expect(onDragActiveChange).toHaveBeenLastCalledWith(false);
    expect(Haptics.impactAsync).toHaveBeenLastCalledWith('soft');
    expect(StyleSheet.flatten(row('Bench').props.style).zIndex).toBeUndefined();
  });

  it('a drag short of halfway drops back without reordering', () => {
    const { drag, release, onReorder, onDragActiveChange } = renderList();
    drag('Squat', STEP * 0.4);
    release('Squat');
    expect(onReorder).not.toHaveBeenCalled();
    expect(onDragActiveChange).toHaveBeenLastCalledWith(false);
  });

  it('clamps a drag beyond the list ends', () => {
    const { drag, release, onReorder } = renderList();
    drag('Row', -STEP * 10);
    release('Row');
    expect(onReorder).toHaveBeenCalledWith(2, 0);
  });

  it('commits the slot it finally rests in after crossing back', () => {
    const { drag, release, onReorder } = renderList();
    drag('Bench', STEP * 1.6, STEP * 0.8);
    release('Bench');
    expect(onReorder).toHaveBeenCalledWith(0, 1);
  });

  it('a reorder leaves every row in its new slot, rendered in the new data order', () => {
    function Parent() {
      const [names, setNames] = React.useState(NAMES);
      return (
        <DraggableList data={names} keyExtractor={n => n} rowHeight={ROW} gap={GAP}
          onReorder={(from, to) => setNames(prev => {
            const next = [...prev];
            next.splice(to, 0, next.splice(from, 1)[0]);
            return next;
          })}
          rowAccessibilityLabel={n => n} renderItem={n => <Text>{n}</Text>} />
      );
    }
    const { getByLabelText, getAllByText } = render(<Parent />);
    const handlers = (n: string) => getByLabelText(n).props.testGesture.handlers;
    act(() => { handlers('Bench').onStart({}); handlers('Bench').onUpdate({ translationY: STEP * 1.6 }); });
    act(() => { handlers('Bench').onFinalize({ velocityY: 0 }); });
    const y = (n: string) => StyleSheet.flatten(getByLabelText(n).props.style).transform[0].translateY;
    expect(getAllByText(/./).map(n => n.props.children)).toEqual(['Squat', 'Row', 'Bench']);
    expect(['Squat', 'Row', 'Bench'].map(y)).toEqual([0, STEP, 2 * STEP]);
  });

  it('a declined reorder puts every row back', () => {
    const { drag, release, translateY, restyle, onReorder } = renderList();
    drag('Bench', STEP * 1.6);
    restyle();
    // The held row stays under the finger; its neighbours have moved up
    expect(NAMES.map(translateY)).toEqual([STEP * 1.6, 0, STEP]);
    release('Bench');
    expect(onReorder).toHaveBeenCalledWith(0, 2);
    restyle();
    expect(NAMES.map(translateY)).toEqual([0, STEP, 2 * STEP]);
  });

  it('ignores a second hold while the drop is still settling', () => {
    deferDrop = true;
    const { drag, release, handlers, onReorder, onDragActiveChange } = renderList();
    drag('Bench', STEP * 1.6);
    release('Bench');
    expect(onReorder).not.toHaveBeenCalled();

    drag('Row', -STEP * 2);
    act(() => { handlers('Row').onFinalize({ velocityY: 0 }); });
    expect(onDragActiveChange).toHaveBeenCalledTimes(1);

    act(() => holdDrop!());
    expect(onReorder).toHaveBeenCalledTimes(1);
    expect(onReorder).toHaveBeenCalledWith(0, 2);
    expect(onDragActiveChange).toHaveBeenLastCalledWith(false);
  });

  it('a tap that never lifts does nothing on release', () => {
    const { release, onReorder, onDragActiveChange } = renderList();
    release('Squat');
    expect(onReorder).not.toHaveBeenCalled();
    expect(onDragActiveChange).not.toHaveBeenCalled();
  });

  it('a one-row list does not drag', () => {
    const { row } = renderList(['Bench']);
    const g = row('Bench').props.testGesture;
    expect(g.handlers.enabled).toBe(false);
  });

  it('Move up / Move down reorder and announce the new position', () => {
    const onReorder = jest.fn();
    const { row } = renderList(NAMES, onReorder);
    const { AccessibilityInfo } = require('react-native');
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    expect(row('Bench').props.accessibilityActions.map((a: any) => a.name)).toEqual(['moveDown']);
    act(() => { row('Squat').props.onAccessibilityAction({ nativeEvent: { actionName: 'moveUp' } }); });
    expect(onReorder).toHaveBeenCalledWith(1, 0);
    expect(announce).toHaveBeenCalledWith('Moved to position 1 of 3');
  });
});
