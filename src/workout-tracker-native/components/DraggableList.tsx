import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { unstable_batchedUpdates, AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import Reanimated, { Easing, SharedValue, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import * as Haptics from 'expo-haptics';
import { moveSlot, Positions, positionsFromKeys, slotForOffset } from '../utils/dragReorder';

// Long-press-drag reorder list for short, fixed-height rows (all `rowHeight`
// tall). No autoscroll yet (TODO §20 step 4): for lists that fit on screen.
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
  onReorder: (from: number, to: number) => void;
  rowHeight: number;
  gap?: number;
  /** Fires with true while a row is being dragged — use to disable outer scroll. */
  onDragActiveChange?: (active: boolean) => void;
  /**
   * Makes each row one VoiceOver element with this label and Move up / Move
   * down actions, the only way to reorder without dragging. Leave it out when
   * a row holds its own buttons, which a single element would hide.
   */
  rowAccessibilityLabel?: (item: T, index: number) => string;
};

const LONG_PRESS_MS = 300;
const LIFT_SCALE = 1.03;
// Autoscroll moves the row under a still finger, so slot ticks could come
// every frame: at most one selection haptic per this many ms
const TICK_MIN_MS = 60;
const SLIDE = { duration: 200, easing: Easing.bezier(0.23, 1, 0.32, 1) };
const LIFT_SPRING = { duration: 250, dampingRatio: 0.7 };
const SETTLE_SPRING = { duration: 250, dampingRatio: 1 };
const A11Y_MOVE_ACTIONS = { up: { name: 'moveUp', label: 'Move up' }, down: { name: 'moveDown', label: 'Move down' } };

type Shared = {
  positions: SharedValue<Positions>;
  /** Key of the lifted row, '' when none; cleared only once the drop has committed */
  activeKey: SharedValue<string>;
  /** The lifted row is springing into its slot: a second hold is ignored until it commits */
  dropping: SharedValue<boolean>;
  startSlot: SharedValue<number>;
  dragY: SharedValue<number>;
  lift: SharedValue<number>;
  lastTick: SharedValue<number>;
};

type JsCallbacks = {
  onLift: (key: string) => void;
  onTick: () => void;
  onCommit: (from: number, to: number) => void;
};

type RowProps<T> = {
  item: T;
  itemKey: string;
  index: number;
  count: number;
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
  item, itemKey, index, count, step, rowHeight, isActive, renderItem, a11yLabel, onAccessibilityAction, shared, js,
}: RowProps<T>) {
  const { positions, activeKey, dropping, startSlot, dragY, lift, lastTick } = shared;
  const { onLift, onTick, onCommit } = js;

  // Memoized: WorkoutLog re-renders every second for its clock, and a gesture
  // rebuilt mid-drag would reattach its handlers
  const gesture = useMemo(() => Gesture.Pan()
    .activateAfterLongPress(LONG_PRESS_MS)
    .enabled(count > 1)
    .onStart(() => {
      if (activeKey.get() !== '') return;
      const slot = positions.get()[itemKey] ?? index;
      activeKey.set(itemKey);
      startSlot.set(slot);
      dragY.set(slot * step);
      lift.set(withSpring(LIFT_SCALE, LIFT_SPRING));
      scheduleOnRN(onLift, itemKey);
    })
    .onUpdate(e => {
      if (activeKey.get() !== itemKey || dropping.get()) return;
      const start = startSlot.get() * step;
      const y = Math.max(0, Math.min((count - 1) * step, start + e.translationY));
      dragY.set(y);
      const map = positions.get();
      const from = map[itemKey];
      const to = slotForOffset(startSlot.get(), y - start, step, count);
      if (from === undefined || to === from) return;
      positions.set(moveSlot(map, from, to));
      const now = Date.now();
      if (now - lastTick.get() >= TICK_MIN_MS) {
        lastTick.set(now);
        scheduleOnRN(onTick);
      }
    })
    .onFinalize(e => {
      if (activeKey.get() !== itemKey || dropping.get()) return;
      dropping.set(true);
      const from = startSlot.get();
      const to = positions.get()[itemKey] ?? from;
      lift.set(withSpring(1, SETTLE_SPRING));
      // Commits even if interrupted, or the list would stay locked
      dragY.set(withSpring(to * step, { ...SETTLE_SPRING, velocity: e.velocityY }, () => {
        scheduleOnRN(onCommit, from, to);
      }));
    }),
  [itemKey, index, count, step, positions, activeKey, dropping, startSlot, dragY, lift, lastTick, onLift, onTick, onCommit]);

  const placed = useAnimatedStyle(() => {
    if (activeKey.get() === itemKey) {
      return { transform: [{ translateY: dragY.get() }, { scale: lift.get() }] };
    }
    const slot = positions.get()[itemKey] ?? index;
    return { transform: [{ translateY: withTiming(slot * step, SLIDE) }, { scale: 1 }] };
  });

  const a11y = a11yLabel === undefined ? undefined : {
    accessible: true,
    accessibilityLabel: a11yLabel,
    // VoiceOver's gesture; TalkBack lists the actions in its own menu
    accessibilityHint: Platform.OS === 'ios' && count > 1 ? 'Swipe up or down to move' : undefined,
    accessibilityActions: [
      ...(index > 0 ? [A11Y_MOVE_ACTIONS.up] : []),
      ...(index < count - 1 ? [A11Y_MOVE_ACTIONS.down] : []),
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
  data, keyExtractor, renderItem, onReorder, rowHeight, gap = 0, onDragActiveChange, rowAccessibilityLabel,
}: Props<T>) {
  const step = rowHeight + gap;
  const count = data.length;
  const keys = data.map(keyExtractor);
  const keyOrder = keys.join('|');

  const positions = useSharedValue<Positions>(positionsFromKeys(keys));
  const activeKey = useSharedValue('');
  const dropping = useSharedValue(false);
  const startSlot = useSharedValue(0);
  const dragY = useSharedValue(0);
  const lift = useSharedValue(1);
  const lastTick = useSharedValue(0);
  const shared = useMemo<Shared>(
    () => ({ positions, activeKey, dropping, startSlot, dragY, lift, lastTick }),
    [positions, activeKey, dropping, startSlot, dragY, lift, lastTick],
  );

  const [liftedKey, setLiftedKey] = useState<string | null>(null);

  // Callers pass inline handlers; the gestures read them through a ref so a
  // parent re-render never rebuilds a gesture
  const latest = useRef({ onReorder, onDragActiveChange });
  latest.current = { onReorder, onDragActiveChange };

  // After a drop has committed (the reordered data, or the same data if the
  // parent declined) and whenever rows come or go. Never mid-drag: the UI
  // thread owns the map then.
  useLayoutEffect(() => {
    if (liftedKey === null) positions.set(positionsFromKeys(keys));
  }, [keyOrder, liftedKey]);

  const onLift = useCallback((key: string) => {
    setLiftedKey(key);
    latest.current.onDragActiveChange?.(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, []);

  const onTick = useCallback(() => { Haptics.selectionAsync(); }, []);

  const onCommit = useCallback((from: number, to: number) => {
    unstable_batchedUpdates(() => {
      setLiftedKey(null);
      if (from !== to) latest.current.onReorder(from, to);
    });
    activeKey.set('');
    dropping.set(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
    latest.current.onDragActiveChange?.(false);
  }, [activeKey, dropping]);

  const js = useMemo<JsCallbacks>(() => ({ onLift, onTick, onCommit }), [onLift, onTick, onCommit]);

  const onAccessibilityAction = useCallback((index: number, action: string) => {
    const to = action === 'moveUp' ? index - 1 : action === 'moveDown' ? index + 1 : -1;
    if (to < 0 || to >= count) return;
    latest.current.onReorder(index, to);
    AccessibilityInfo.announceForAccessibility(`Moved to position ${to + 1} of ${count}`);
  }, [count]);

  return (
    <View style={{ height: count > 0 ? count * step - gap : 0 }}>
      {data.map((item, index) => (
        <DraggableRow
          key={keys[index]}
          item={item}
          itemKey={keys[index]}
          index={index}
          count={count}
          step={step}
          rowHeight={rowHeight}
          isActive={keys[index] === liftedKey}
          renderItem={renderItem}
          a11yLabel={rowAccessibilityLabel?.(item, index)}
          onAccessibilityAction={onAccessibilityAction}
          shared={shared}
          js={js}
        />
      ))}
    </View>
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
