import React from 'react';
import { Text } from 'react-native';
import { render } from '@testing-library/react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Reanimated, {
  measure, scrollTo, useAnimatedRef, useFrameCallback, useScrollOffset,
} from 'react-native-reanimated';

// No jest.mock here on purpose: this checks the jest.setup.ts stubs that the
// Reanimated DraggableList (TODO.md §20) will lean on in every screen test.

function DragRow() {
  const pan = React.useMemo(
    () => Gesture.Pan().activateAfterLongPress(300).onStart(() => {}).onUpdate(() => {}).onEnd(() => {}).onFinalize(() => {}),
    [],
  );
  return (
    <GestureDetector gesture={pan}>
      <Reanimated.View>
        <Text>Bench Press</Text>
      </Reanimated.View>
    </GestureDetector>
  );
}

function ScrollingList() {
  const ref = useAnimatedRef<any>();
  const offset = useScrollOffset(ref);
  const frame = useFrameCallback(() => {}, false);
  frame.setActive(true);
  scrollTo(ref, 0, offset.get() + 10, false);
  return <Text>{`offset ${offset.get()} measured ${measure(ref) === null ? 'null' : 'set'}`}</Text>;
}

describe('gesture and Reanimated stubs', () => {
  it('renders a GestureDetector with a long-press pan and its child', () => {
    const { getByText } = render(<DragRow />);
    expect(getByText('Bench Press')).toBeTruthy();
  });

  it('chains any gesture the library offers', () => {
    expect(() => Gesture.Simultaneous(Gesture.Tap().numberOfTaps(2), Gesture.LongPress().minDuration(500))).not.toThrow();
  });

  it('provides the autoscroll hooks: useScrollOffset, useFrameCallback, measure, scrollTo', () => {
    const { getByText } = render(<ScrollingList />);
    expect(getByText('offset 0 measured null')).toBeTruthy();
    expect(scrollTo).toHaveBeenCalledWith(expect.anything(), 0, 10, false);
  });
});
