import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { unstable_batchedUpdates, AccessibilityInfo, Platform, StyleSheet } from 'react-native';
import Reanimated, {
  AnimatedRef, Easing, FrameInfo, measure, scrollTo, SharedValue, useAnimatedRef, useAnimatedStyle,
  useFrameCallback, useScrollOffset, useSharedValue, withSpring, withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import * as Haptics from 'expo-haptics';
import { autoscrollStep, placeUnit, Positions, positionsFromKeys, unitsFromKeys } from '../utils/dragReorder';

// Long-press-drag reorder list for fixed-height rows (all `rowHeight` tall).
// Neighbouring rows with the same `blockOf` id (a superset) lift and move as
// one block, and nothing can be dropped inside a block.
// In a scroll view, pass `scroll` from useDragScroll() and render a
// Reanimated.ScrollView with its ref: a row held near the visible top or
// bottom edge scrolls it. Without `scroll` the list must fit on screen.
// Callers turn off the outer scroll and any row swipe while
// onDragActiveChange reports a drag; that is what was tested on devices.
//
// Rows are placed by slot, not by array order. `positions` maps each key to
// the slot it is drawn in; every row sits at top 0 and is moved only by
// translateY. A drag edits only the map, on the UI thread. On drop the row
// springs to its slot, then the parent reorders, and the map rebuilt from the
// new data equals the one on screen, so nothing jumps and nothing needs
// resetting. A declined reorder rebuilds from unchanged data, so the rows
// slide back. Rows render in data order, which keeps VoiceOver order and the
// Move up / Move down actions right whatever is on screen.
//
// withSpring/withTiming follow the system Reduce Motion setting by default
// (the dragged row still follows the finger).

type Props<T> = {
  data: T[];
  keyExtractor: (item: T) => string;
  renderItem: (item: T, index: number) => React.ReactNode;
  /** Move `count` rows starting at `from` so the first lands at `to` (an index in the new order) */
  onReorder: (from: number, to: number, count: number) => void;
  /** Rows next to each other with the same id move as one block; null or undefined for a row on its own */
  blockOf?: (item: T) => string | number | null | undefined;
  rowHeight: number;
  gap?: number;
  /** Fires with true while a row is being dragged — use to disable outer scroll. */
  onDragActiveChange?: (active: boolean) => void;
  /**
   * Makes each row one VoiceOver element with this label and Move up / Move
   * down actions (a block's row moves its whole block), the only way to
   * reorder without dragging. Leave it out when
   * a row holds its own buttons, which a single element would hide.
   */
  rowAccessibilityLabel?: (item: T, index: number) => string;
  /** The scroll view the list sits in, from useDragScroll(); turns on autoscroll. */
  scroll?: DragScroll;
};

export type DragScroll = { ref: AnimatedRef<Reanimated.ScrollView>; offset: SharedValue<number> };

/** For a DraggableList in a scroll view: render a Reanimated.ScrollView with `ref`, pass the result as `scroll`. */
export function useDragScroll(): DragScroll {
  const ref = useAnimatedRef<Reanimated.ScrollView>();
  const offset = useScrollOffset(ref);
  return useMemo(() => ({ ref, offset }), [ref, offset]);
}

const LONG_PRESS_MS = 300;
const LIFT_SCALE = 1.03;
// Autoscroll moves the row under a still finger, so slot ticks could come
// every frame: at most one selection haptic per this many ms
const TICK_MIN_MS = 60;
const SLIDE = { duration: 200, easing: Easing.bezier(0.23, 1, 0.32, 1) };
const LIFT_SPRING = { duration: 250, dampingRatio: 0.7 };
const SETTLE_SPRING = { duration: 250, dampingRatio: 1 };
// Autoscroll: a finger within EDGE pt of the visible edge scrolls, faster
// the deeper it is, up to MAX_SCROLL pt per 60 Hz frame (scaled by frame
// time, so 120 Hz screens scroll at the same speed)
const EDGE = 60;
const MAX_SCROLL = 12;
const FRAME_MS = 1000 / 60;
const A11Y_MOVE_ACTIONS = { up: { name: 'moveUp', label: 'Move up' }, down: { name: 'moveDown', label: 'Move down' } };

type Shared = {
  positions: SharedValue<Positions>;
  /** What moves together, keys in data order; rebuilt with `positions` */
  units: SharedValue<string[][]>;
  /** Key of the held row, '' when none; cleared only once the drop has committed */
  activeKey: SharedValue<string>;
  /** The lifted unit's index in `units`, and each of its keys' row within it */
  liftedUnit: SharedValue<number>;
  liftedRows: SharedValue<Record<string, number>>;
  /** The lifted row is springing into its slot: a second hold is ignored until it commits */
  dropping: SharedValue<boolean>;
  /** The lifted unit's top slot at the lift */
  startSlot: SharedValue<number>;
  /** The lifted unit's top edge */
  dragY: SharedValue<number>;
  lift: SharedValue<number>;
  lastTick: SharedValue<number>;
  /** The pan's translation; the drag is that plus what autoscroll has added */
  translation: SharedValue<number>;
  scrolled: SharedValue<number>;
  /** The finger's page y, which autoscroll reads between pan events */
  fingerY: SharedValue<number>;
  auto: SharedValue<AutoState>;
};

/** Measured on autoscroll's first frame of a drag; `pos` is where it last scrolled to */
type AutoState = { ready: boolean; pos: number; viewTop: number; viewHeight: number; listTop: number };
const AUTO_IDLE: AutoState = { ready: false, pos: 0, viewTop: 0, viewHeight: 0, listTop: 0 };

/** Puts the lifted unit at its start + finger travel + autoscroll, and re-places it when it passes a neighbour. */
function dragTo(s: Shared, count: number, step: number, onTick: () => void) {
  'worklet';
  const units = s.units.get();
  const u = s.liftedUnit.get();
  const unit = units[u];
  if (!unit) return;
  const start = s.startSlot.get() * step;
  const y = Math.max(0, Math.min((count - unit.length) * step, start + s.translation.get() + s.scrolled.get()));
  s.dragY.set(y);
  const map = placeUnit(units, u, y / step);
  if (map[unit[0]] === s.positions.get()[unit[0]]) return;
  s.positions.set(map);
  const now = Date.now();
  if (now - s.lastTick.get() >= TICK_MIN_MS) {
    s.lastTick.set(now);
    scheduleOnRN(onTick);
  }
}

type JsCallbacks = {
  onLift: (key: string) => void;
  onTick: () => void;
  onCommit: (from: number, to: number, count: number) => void;
};

type RowProps<T> = {
  item: T;
  itemKey: string;
  index: number;
  count: number;
  /** Units in the list, and which one this row is in: Move up / down and dragging go by unit */
  unitCount: number;
  unitIndex: number;
  step: number;
  rowHeight: number;
  isActive: boolean;
  renderItem: (item: T, index: number) => React.ReactNode;
  a11yLabel?: string;
  onAccessibilityAction: (index: number, action: string) => void;
  shared: Shared;
  js: JsCallbacks;
};

function DraggableRowInner<T>({
  item, itemKey, index, count, unitCount, unitIndex, step, rowHeight, isActive, renderItem, a11yLabel, onAccessibilityAction,
  shared, js,
}: RowProps<T>) {
  const {
    positions, units, activeKey, liftedUnit, liftedRows, dropping, startSlot, dragY, lift, translation, scrolled, fingerY, auto,
  } = shared;
  const { onLift, onTick, onCommit } = js;

  // Memoized: WorkoutLog re-renders every second for its clock, and a gesture
  // rebuilt mid-drag would reattach its handlers
  const gesture = useMemo(() => Gesture.Pan()
    .activateAfterLongPress(LONG_PRESS_MS)
    .enabled(unitCount > 1)
    .onStart(e => {
      if (activeKey.get() !== '') return;
      const all = units.get();
      let u = 0;
      while (u < all.length && all[u].indexOf(itemKey) < 0) u++;
      if (u === all.length) return;
      const unit = all[u];
      const rows: Record<string, number> = {};
      for (let k = 0; k < unit.length; k++) rows[unit[k]] = k;
      const slot = positions.get()[unit[0]] ?? index - rows[itemKey];
      activeKey.set(itemKey);
      liftedUnit.set(u);
      liftedRows.set(rows);
      startSlot.set(slot);
      dragY.set(slot * step);
      translation.set(0);
      fingerY.set(e.absoluteY);
      scrolled.set(0);
      auto.set(AUTO_IDLE);
      lift.set(withSpring(LIFT_SCALE, LIFT_SPRING));
      scheduleOnRN(onLift, itemKey);
    })
    .onUpdate(e => {
      if (activeKey.get() !== itemKey || dropping.get()) return;
      translation.set(e.translationY);
      fingerY.set(e.absoluteY);
      dragTo(shared, count, step, onTick);
    })
    .onFinalize(e => {
      if (activeKey.get() !== itemKey || dropping.get()) return;
      dropping.set(true);
      const unit = units.get()[liftedUnit.get()] ?? [itemKey];
      const from = startSlot.get();
      const to = positions.get()[unit[0]] ?? from;
      lift.set(withSpring(1, SETTLE_SPRING));
      // Commits even if interrupted, or the list would stay locked
      dragY.set(withSpring(to * step, { ...SETTLE_SPRING, velocity: e.velocityY }, () => {
        scheduleOnRN(onCommit, from, to, unit.length);
      }));
    }),
  [itemKey, index, count, unitCount, step, shared, positions, units, activeKey, liftedUnit, liftedRows, dropping, startSlot,
    dragY, lift, translation, scrolled, auto, fingerY, onLift, onTick, onCommit]);

  const placed = useAnimatedStyle(() => {
    const row = liftedRows.get()[itemKey];
    if (row !== undefined) {
      return { transform: [{ translateY: dragY.get() + row * step }, { scale: lift.get() }] };
    }
    const slot = positions.get()[itemKey] ?? index;
    return { transform: [{ translateY: withTiming(slot * step, SLIDE) }, { scale: 1 }] };
  });

  const a11y = a11yLabel === undefined ? undefined : {
    accessible: true,
    accessibilityLabel: a11yLabel,
    // VoiceOver's gesture; TalkBack lists the actions in its own menu
    accessibilityHint: Platform.OS === 'ios' && unitCount > 1 ? 'Swipe up or down to move' : undefined,
    accessibilityActions: [
      ...(unitIndex > 0 ? [A11Y_MOVE_ACTIONS.up] : []),
      ...(unitIndex < unitCount - 1 ? [A11Y_MOVE_ACTIONS.down] : []),
    ],
    onAccessibilityAction: (e: { nativeEvent: { actionName: string } }) => onAccessibilityAction(index, e.nativeEvent.actionName),
  };

  return (
    <GestureDetector gesture={gesture}>
      <Reanimated.View
        {...a11y}
        // zIndex/elevation from React state, not the animated style, so
        // Android draws the lifted row above its neighbours
        style={[styles.row, { height: rowHeight }, isActive && styles.rowActive, placed]}
      >
        {renderItem(item, index)}
      </Reanimated.View>
    </GestureDetector>
  );
}

const DraggableRow = React.memo(DraggableRowInner) as typeof DraggableRowInner;

function DraggableList<T>({
  data, keyExtractor, renderItem, onReorder, blockOf, rowHeight, gap = 0, onDragActiveChange, rowAccessibilityLabel, scroll,
}: Props<T>) {
  const step = rowHeight + gap;
  const count = data.length;
  const listHeight = count > 0 ? count * step - gap : 0;
  const keys = data.map(keyExtractor);
  const blockIds = blockOf ? data.map(blockOf) : undefined;
  const keyOrder = keys.join('|') + '#' + (blockIds?.join('|') ?? '');
  const unitList = useMemo(() => unitsFromKeys(keys, blockIds), [keyOrder]);
  // Per row: its unit's index, and where that unit starts in the data
  const unitAt = useMemo(() => {
    const out: { unit: number; start: number; size: number }[] = [];
    let start = 0;
    unitList.forEach((unit, u) => {
      unit.forEach(() => out.push({ unit: u, start, size: unit.length }));
      start += unit.length;
    });
    return out;
  }, [unitList]);

  const positions = useSharedValue<Positions>(positionsFromKeys(keys));
  const units = useSharedValue<string[][]>(unitList);
  const activeKey = useSharedValue('');
  const liftedUnit = useSharedValue(-1);
  const liftedRows = useSharedValue<Record<string, number>>({});
  const dropping = useSharedValue(false);
  const startSlot = useSharedValue(0);
  const dragY = useSharedValue(0);
  const lift = useSharedValue(1);
  const lastTick = useSharedValue(0);
  const translation = useSharedValue(0);
  const scrolled = useSharedValue(0);
  const fingerY = useSharedValue(0);
  const auto = useSharedValue<AutoState>(AUTO_IDLE);
  const shared = useMemo<Shared>(
    () => ({
      positions, units, activeKey, liftedUnit, liftedRows, dropping, startSlot, dragY, lift, lastTick, translation, scrolled,
      fingerY, auto,
    }),
    [positions, units, activeKey, liftedUnit, liftedRows, dropping, startSlot, dragY, lift, lastTick, translation, scrolled,
      fingerY, auto],
  );
  const listRef = useAnimatedRef<Reanimated.View>();

  const [liftedKey, setLiftedKey] = useState<string | null>(null);

  // Callers pass inline handlers; the gestures read them through a ref so a
  // parent re-render never rebuilds a gesture
  const latest = useRef({ onReorder, onDragActiveChange, scroll });
  latest.current = { onReorder, onDragActiveChange, scroll };

  // After a drop has committed (the reordered data, or the same data if the
  // parent declined) and whenever rows come or go. Never mid-drag: the UI
  // thread owns the map then.
  useLayoutEffect(() => {
    if (liftedKey !== null) return;
    positions.set(positionsFromKeys(keys));
    units.set(unitList);
  }, [keyOrder, liftedKey]);

  const onTick = useCallback(() => { Haptics.selectionAsync(); }, []);

  // Runs every frame of a drag, and only then: switched on at the lift and
  // off at the commit. Scrolls by what the finger's depth into an edge zone
  // asks for, never past the list's own ends (so never past the content),
  // and moves the row by the same amount so it stays under the finger.
  const autoscroll = useCallback((frame: FrameInfo) => {
    'worklet';
    const key = activeKey.get();
    if (!scroll || key === '' || dropping.get()) return;
    let a = auto.get();
    if (!a.ready) {
      const view = measure(scroll.ref);
      const list = measure(listRef);
      if (!view || !list) return;
      const pos = scroll.offset.get();
      a = { ready: true, pos, viewTop: view.pageY, viewHeight: view.height, listTop: list.pageY - view.pageY + pos };
      auto.set(a);
    }
    const dt = Math.min(frame.timeSincePreviousFrame ?? FRAME_MS, 3 * FRAME_MS);
    const speed = autoscrollStep(fingerY.get() - a.viewTop, 0, a.viewHeight, EDGE, MAX_SCROLL) * (dt / FRAME_MS);
    if (speed === 0) return;
    const lo = Math.min(a.pos, Math.max(0, a.listTop));
    const hi = Math.max(a.pos, a.listTop + listHeight - a.viewHeight);
    const pos = Math.max(lo, Math.min(hi, a.pos + speed));
    if (pos === a.pos) return;
    scrollTo(scroll.ref, 0, pos, false);
    scrolled.set(scrolled.get() + pos - a.pos);
    auto.set({ ...a, pos });
    dragTo(shared, count, step, onTick);
  }, [scroll, shared, activeKey, dropping, auto, fingerY, scrolled, listRef, listHeight, count, step, onTick]);
  const autoscrollFrames = useFrameCallback(autoscroll, false);

  const onLift = useCallback((key: string) => {
    setLiftedKey(key);
    if (latest.current.scroll) autoscrollFrames.setActive(true);
    latest.current.onDragActiveChange?.(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, [autoscrollFrames]);

  const onCommit = useCallback((from: number, to: number, count: number) => {
    unstable_batchedUpdates(() => {
      setLiftedKey(null);
      if (from !== to) latest.current.onReorder(from, to, count);
    });
    autoscrollFrames.setActive(false);
    activeKey.set('');
    liftedUnit.set(-1);
    liftedRows.set({});
    dropping.set(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
    latest.current.onDragActiveChange?.(false);
  }, [activeKey, liftedUnit, liftedRows, dropping, autoscrollFrames]);

  const js = useMemo<JsCallbacks>(() => ({ onLift, onTick, onCommit }), [onLift, onTick, onCommit]);

  // Steps the row's whole unit past the neighbouring unit
  const onAccessibilityAction = useCallback((index: number, action: string) => {
    const at = unitAt[index];
    if (!at) return;
    const up = action === 'moveUp';
    if (!up && action !== 'moveDown') return;
    const other = unitAt[up ? at.start - 1 : at.start + at.size];
    if (!other) return;
    latest.current.onReorder(at.start, up ? other.start : at.start + other.size, at.size);
    AccessibilityInfo.announceForAccessibility(`Moved to position ${other.unit + 1} of ${unitList.length}`);
  }, [unitAt, unitList]);

  const liftedSet = liftedKey === null ? null : unitList.find(unit => unit.includes(liftedKey)) ?? [liftedKey];

  return (
    // collapsable={false}: Android would flatten a style-only view, and autoscroll measures it
    <Reanimated.View ref={listRef} collapsable={false} style={{ height: listHeight }}>
      {data.map((item, index) => (
        <DraggableRow
          key={keys[index]}
          item={item}
          itemKey={keys[index]}
          index={index}
          count={count}
          unitCount={unitList.length}
          unitIndex={unitAt[index]?.unit ?? index}
          step={step}
          rowHeight={rowHeight}
          isActive={!!liftedSet?.includes(keys[index])}
          renderItem={renderItem}
          a11yLabel={rowAccessibilityLabel?.(item, index)}
          onAccessibilityAction={onAccessibilityAction}
          shared={shared}
          js={js}
        />
      ))}
    </Reanimated.View>
  );
}

// Memoized so DraggableList re-renders only when its own props change;
// callers that pass stable (useCallback'd) keyExtractor/renderItem/onReorder
// get the benefit, see WorkoutLog.tsx.
export default React.memo(DraggableList) as <T>(props: Props<T>) => React.ReactElement | null;

const styles = StyleSheet.create({
  row: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
  },
  rowActive: {
    zIndex: 100,
    elevation: 8,
    shadowOpacity: 0.25,
  },
});
