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

function renderList(
  names = NAMES, onReorder = jest.fn(), onDragActiveChange = jest.fn(), scroll?: any, blockOf?: (n: string) => number | null,
) {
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
      scroll={scroll}
      blockOf={blockOf}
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
    expect(onReorder).toHaveBeenCalledWith(0, 2, 1);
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
    expect(onReorder).toHaveBeenCalledWith(2, 0, 1);
  });

  it('commits the slot it finally rests in after crossing back', () => {
    const { drag, release, onReorder } = renderList();
    drag('Bench', STEP * 1.6, STEP * 0.8);
    release('Bench');
    expect(onReorder).toHaveBeenCalledWith(0, 1, 1);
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
    expect(onReorder).toHaveBeenCalledWith(0, 2, 1);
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
    expect(onReorder).toHaveBeenCalledWith(0, 2, 1);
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
    expect(onReorder).toHaveBeenCalledWith(1, 0, 1);
    expect(announce).toHaveBeenCalledWith('Moved to position 1 of 3');
  });
});

describe('DraggableList blocks (supersets)', () => {
  // Bench and Row are a superset; Squat and Curl stand alone
  const LIST = ['Bench', 'Row', 'Squat', 'Curl'];
  const blockOf = (n: string) => (n === 'Bench' || n === 'Row' ? 1 : null);
  const renderBlocks = (onReorder = jest.fn()) => renderList(LIST, onReorder, jest.fn(), undefined, blockOf);
  const zIndex = (u: ReturnType<typeof renderBlocks>, name: string) => StyleSheet.flatten(u.row(name).props.style).zIndex;

  it('holding any member lifts the whole superset, drawn above the rest', () => {
    const u = renderBlocks();
    u.drag('Row', 2 * STEP);
    u.restyle();
    expect(LIST.map(u.translateY)).toEqual([2 * STEP, 3 * STEP, 0, STEP]);
    expect([zIndex(u, 'Bench'), zIndex(u, 'Row')]).toEqual([100, 100]);
    expect(zIndex(u, 'Squat')).toBeUndefined();
    u.release('Row');
    expect(u.onReorder).toHaveBeenCalledWith(0, 2, 2);
  });

  it('a single row never lands inside a superset', () => {
    const u = renderBlocks();
    // Squat dragged up a row would sit between Bench and Row: it stays put
    u.drag('Squat', -STEP);
    u.release('Squat');
    expect(u.onReorder).not.toHaveBeenCalled();
    // Past half the pair, it goes above it
    u.drag('Squat', -1.1 * STEP);
    u.release('Squat');
    expect(u.onReorder).toHaveBeenCalledWith(2, 0, 1);
  });

  it('Move up / Move down step the whole superset past its neighbour', () => {
    const onReorder = jest.fn();
    const u = renderBlocks(onReorder);
    const { AccessibilityInfo } = require('react-native');
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    expect(u.row('Row').props.accessibilityActions.map((a: any) => a.name)).toEqual(['moveDown']);
    act(() => { u.row('Row').props.onAccessibilityAction({ nativeEvent: { actionName: 'moveDown' } }); });
    expect(onReorder).toHaveBeenLastCalledWith(0, 1, 2);
    expect(announce).toHaveBeenLastCalledWith('Moved to position 2 of 3');
    act(() => { u.row('Squat').props.onAccessibilityAction({ nativeEvent: { actionName: 'moveUp' } }); });
    expect(onReorder).toHaveBeenLastCalledWith(2, 0, 1);
  });

  it('a list that is one superset does not drag', () => {
    const u = renderList(['Bench', 'Row'], jest.fn(), jest.fn(), undefined, blockOf);
    expect(u.row('Bench').props.testGesture.handlers.enabled).toBe(false);
  });
});

describe('DraggableList autoscroll', () => {
  // A 300 pt viewport at page y 100, the list at the top of its content
  const VIEW_TOP = 100;
  const VIEW_H = 300;
  const NAMES_10 = Array.from({ length: 10 }, (_, i) => `Ex ${i}`);
  const LIST_H = 10 * STEP - GAP;
  let frames: { setActive: jest.Mock };
  let offset: any;
  let scroll: any;

  beforeEach(() => {
    frames = { setActive: jest.fn() };
    jest.spyOn(Reanimated, 'useFrameCallback').mockReturnValue(frames as any);
    offset = { value: 0, get: () => offset.value, set: (v: number) => { offset.value = v; } };
    scroll = { ref: { scrollView: true }, offset };
    jest.spyOn(Reanimated, 'measure').mockImplementation(((ref: any) => (ref === scroll.ref
      ? { x: 0, y: 0, width: 390, height: VIEW_H, pageX: 0, pageY: VIEW_TOP }
      : { x: 0, y: 0, width: 390, height: LIST_H, pageX: 0, pageY: VIEW_TOP - offset.value })) as any);
  });

  const frame = (n = 1, ms = 1000 / 60) => act(() => {
    const cb = (Reanimated.useFrameCallback as unknown as jest.Mock).mock.calls.at(-1)![0];
    for (let i = 0; i < n; i++) cb({ timeSincePreviousFrame: ms, timestamp: 0, timeSinceFirstFrame: 0 });
  });
  const scrolls = () => (Reanimated.scrollTo as jest.Mock).mock.calls.map(c => c[2]);

  // Lifts the first row with the finger at page y 125, then moves the finger to `pageY`
  function holdAt(utils: ReturnType<typeof renderList>, pageY: number) {
    act(() => {
      utils.handlers('Ex 0').onStart({ absoluteY: 125 });
      utils.handlers('Ex 0').onUpdate({ translationY: pageY - 125, absoluteY: pageY });
    });
  }

  it('runs only while a row is held', () => {
    const utils = renderList(NAMES_10, jest.fn(), jest.fn(), scroll);
    expect(Reanimated.useFrameCallback).toHaveBeenLastCalledWith(expect.any(Function), false);
    holdAt(utils, 200);
    expect(frames.setActive).toHaveBeenLastCalledWith(true);
    utils.release('Ex 0');
    expect(frames.setActive).toHaveBeenLastCalledWith(false);
  });

  it('a finger deep in the bottom edge scrolls down and carries the row with it', () => {
    const utils = renderList(NAMES_10, jest.fn(), jest.fn(), scroll);
    // 290 pt into a 300 pt view: 50 of the 60 pt edge, so 10 pt a frame
    holdAt(utils, VIEW_TOP + 290);
    frame(10);
    expect(scrolls()).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
    expect(Reanimated.scrollTo).toHaveBeenLastCalledWith(scroll.ref, 0, 100, false);
    utils.release('Ex 0');
    // 265 pt of finger travel + 100 scrolled = 365 pt, past halfway into slot 6
    expect(utils.onReorder).toHaveBeenCalledWith(0, 6, 1);
  });

  it('scrolls at the same speed on a 120 Hz screen', () => {
    const utils = renderList(NAMES_10, jest.fn(), jest.fn(), scroll);
    holdAt(utils, VIEW_TOP + 290);
    frame(2, 1000 / 120);
    expect(scrolls()).toEqual([5, 10]);
  });

  it('stops once the end of the list is in view, with the row in the last slot', () => {
    const utils = renderList(NAMES_10, jest.fn(), jest.fn(), scroll);
    holdAt(utils, VIEW_TOP + VIEW_H + 40);
    frame(100);
    expect(Math.max(...scrolls())).toBe(LIST_H - VIEW_H);
    expect(scrolls().filter(p => p === LIST_H - VIEW_H)).toHaveLength(1);
    utils.release('Ex 0');
    expect(utils.onReorder).toHaveBeenCalledWith(0, 9, 1);
  });

  it('does not scroll above the top of the content', () => {
    const utils = renderList(NAMES_10, jest.fn(), jest.fn(), scroll);
    holdAt(utils, VIEW_TOP + 5);
    frame(5);
    expect(Reanimated.scrollTo).not.toHaveBeenCalled();
  });

  it('scrolls back up from partway down, as far as the top of the list', () => {
    offset.value = 120;
    const utils = renderList(NAMES_10, jest.fn(), jest.fn(), scroll);
    act(() => {
      utils.handlers('Ex 3').onStart({ absoluteY: VIEW_TOP + 80 });
      utils.handlers('Ex 3').onUpdate({ translationY: -70, absoluteY: VIEW_TOP + 10 });
    });
    frame(30);
    expect(scrolls()[0]).toBe(110);
    expect(Math.min(...scrolls())).toBe(0);
    utils.release('Ex 3');
    expect(utils.onReorder).toHaveBeenCalledWith(3, 0, 1);
  });

  it('a finger away from the edges does not scroll', () => {
    const utils = renderList(NAMES_10, jest.fn(), jest.fn(), scroll);
    holdAt(utils, VIEW_TOP + 150);
    frame(5);
    expect(Reanimated.scrollTo).not.toHaveBeenCalled();
  });

  it('a row lifted and held still mid-view does not scroll', () => {
    offset.value = 120;
    const utils = renderList(NAMES_10, jest.fn(), jest.fn(), scroll);
    act(() => { utils.handlers('Ex 4').onStart({ absoluteY: VIEW_TOP + 150 }); });
    frame(3);
    expect(Reanimated.scrollTo).not.toHaveBeenCalled();
  });

  it('without a scroll view the frame callback never starts', () => {
    const utils = renderList(NAMES_10);
    holdAt(utils, VIEW_TOP + 290);
    frame(3);
    expect(frames.setActive).not.toHaveBeenCalled();
    expect(Reanimated.scrollTo).not.toHaveBeenCalled();
  });
});
