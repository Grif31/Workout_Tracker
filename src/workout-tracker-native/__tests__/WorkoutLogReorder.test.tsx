/**
 * WorkoutLog's Reorder mode: the VoiceOver Move up / Move down actions,
 * Cancel putting back the order (and any superset a move broke up), and
 * Android back closing the overlay rather than the workout.
 */
import React from 'react';
import { BackHandler } from 'react-native';
import { render, fireEvent, act } from '@testing-library/react-native';
import WorkoutLog from '../components/WorkoutLog';
import ExerciseReorderRow from '../components/workout/ExerciseReorderRow';

jest.mock('react-native-gesture-handler', () => {
  const { View, ScrollView } = require('react-native');
  return {
    ...require('./testUtils').gestureHandlerStub(),
    ScrollView,
    Swipeable: ({ children }: any) => <View>{children}</View>,
    GestureHandlerRootView: ({ children }: any) => children,
    PanGestureHandler: ({ children }: any) => <View>{children}</View>,
  };
});
jest.mock('@react-native-community/datetimepicker', () => 'DateTimePicker');
jest.mock('../components/ExerciseList', () => () => null);
jest.mock('../components/NewExerciseForm', () => () => null);
jest.mock('../utils/layoutAnimation', () => ({ animateNextRowChange: jest.fn(), animateNextLayout: jest.fn() }));
jest.mock('constants/muscleGroups', () => ({ muscleGroups: ['Chest', 'Back', 'Quads'] }), { virtual: true });
jest.mock('../theme/spacing', () => ({ spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 }, radius: { sm: 8, md: 12, lg: 16, full: 9999 } }));
jest.mock('../theme/typography', () => ({ typography: { fontSize: { xs: 11, sm: 14, md: 16, lg: 20 }, fontWeight: { regular: '400', bold: 'bold' }, title: {}, body: {}, button: {} } }));
// The props WorkoutLog last gave the rest timer, for driving its handlers
const mockRestProps: { current: any } = { current: null };
jest.mock('../components/workout/RestTimer', () => {
  const { View } = require('react-native');
  return (props: any) => {
    mockRestProps.current = props;
    return <View testID="rest-timer" accessibilityLabel={`rest ${props.restTotal}`} />;
  };
});
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    fetch: () => Promise.resolve({ isConnected: true, isInternetReachable: true }),
    addEventListener: () => () => {},
  },
}));
jest.mock('../utils/offlineQueue', () => ({ enqueueWorkout: jest.fn(() => Promise.resolve()) }));
jest.mock('../utils/toast', () => ({ showToast: jest.fn() }));
jest.mock('../utils/notifications', () => ({
  scheduleRestTimerAlert: jest.fn(),
  cancelRestTimerAlert: jest.fn(),
  postLiveWorkoutNotification: jest.fn(),
  cancelLiveWorkoutNotification: jest.fn(),
}));
jest.mock('../utils/healthKit', () => ({ syncWorkoutToHealthKit: jest.fn() }));
jest.mock('../utils/healthConnect', () => ({ syncWorkoutToHealthConnect: jest.fn() }));

const strength = (name: string, id: number, superset_group: number | null = null, sets = 2) => ({
  name, exercise_template_id: id, exercise_type: 'strength', equipment: 'Barbell', superset_group,
  sets: Array.from({ length: sets }, () => ({ reps: '8', weight: '100', set_type: 'N' })),
});

const prefill = (...exercises: any[]) => ({ name: 'Push Day', notes: '', exercises });

function mockServer() {
  (global.fetch as jest.Mock) = jest.fn(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]) }));
}

const NAME = /^(Bench Press|Squat|Barbell Row)$/;
const order = (getAllByText: any) => getAllByText(NAME).map((n: any) => n.props.children);
// Called directly, as VoiceOver delivers them: the rows are gesture-handler
// views, which take no Testing Library touch events
const a11yMove = (el: any, actionName: 'moveUp' | 'moveDown') =>
  act(() => { el.props.onAccessibilityAction({ nativeEvent: { actionName } }); });

function renderLog(...exercises: any[]) {
  return render(<WorkoutLog prefill={prefill(...exercises) as any} onSubmit={jest.fn()} onCancel={jest.fn()} />);
}

describe('WorkoutLog reorder mode', () => {
  beforeEach(() => { jest.useFakeTimers(); mockServer(); jest.clearAllMocks(); });
  afterEach(() => jest.useRealTimers());

  it('moves an exercise with the VoiceOver actions and keeps it on Done', () => {
    const { getByText, getByLabelText, getAllByText, queryByText } = renderLog(
      strength('Bench Press', 1), strength('Squat', 2), strength('Barbell Row', 3),
    );
    fireEvent.press(getByText('Reorder'));
    const bench = getByLabelText('Bench Press, 2 sets');
    expect(bench.props.accessibilityActions.map((a: any) => a.name)).toEqual(['moveDown']);
    a11yMove(bench, 'moveDown');
    a11yMove(getByLabelText('Bench Press, 2 sets'), 'moveDown');
    expect(getByLabelText('Bench Press, 2 sets').props.accessibilityActions.map((a: any) => a.name)).toEqual(['moveUp']);

    fireEvent.press(getByText('Done'));
    expect(queryByText('Reorder Exercises')).toBeNull();
    expect(order(getAllByText)).toEqual(['Squat', 'Barbell Row', 'Bench Press']);
  });

  it('moves a superset as one, and Cancel restores the order', () => {
    const { getByText, getByLabelText, getAllByText, queryByText, UNSAFE_getAllByType } = renderLog(
      strength('Bench Press', 1, 1), strength('Barbell Row', 3, 1), strength('Squat', 2),
    );
    fireEvent.press(getByText('Reorder'));
    // Moving A2 down carries A1 with it past Squat, still a pair
    a11yMove(getByLabelText('Superset A2, Barbell Row, 2 sets'), 'moveDown');
    expect(UNSAFE_getAllByType(ExerciseReorderRow).map((r: any) => r.props.name)).toEqual(['Squat', 'Bench Press', 'Barbell Row']);
    expect(getByLabelText('Superset A1, Bench Press, 2 sets')).toBeTruthy();
    expect(getByLabelText('Superset A2, Barbell Row, 2 sets')).toBeTruthy();

    fireEvent.press(getByText('Cancel'));
    expect(queryByText('Reorder Exercises')).toBeNull();
    expect(order(getAllByText)).toEqual(['Bench Press', 'Barbell Row', 'Squat']);
    expect(getByText('A1')).toBeTruthy();
    expect(getByText('A2')).toBeTruthy();
  });

  it("an exercise menu's Reorder opens reorder mode with that exercise outlined", () => {
    const { getAllByText, getByTestId, getByText, queryByText, UNSAFE_getAllByType } = renderLog(
      strength('Bench Press', 1), strength('Squat', 2), strength('Barbell Row', 3),
    );
    fireEvent.press(getByTestId('exercise-menu-1'), { nativeEvent: { pageX: 300, pageY: 200 } });
    expect(queryByText('Move Up')).toBeNull();
    expect(queryByText('Move Down')).toBeNull();
    // The header's button comes first; the menu's item is rendered after it
    const items = getAllByText('Reorder');
    fireEvent.press(items[items.length - 1]);

    expect(getByText('Reorder Exercises')).toBeTruthy();
    const rows = UNSAFE_getAllByType(ExerciseReorderRow);
    expect(rows.map((r: any) => [r.props.name, !!r.props.highlighted])).toEqual([
      ['Bench Press', false], ['Squat', true], ['Barbell Row', false],
    ]);

    // The header's Reorder outlines nothing
    fireEvent.press(getByText('Done'));
    // Let the menu finish closing, or its Reorder is still on screen
    act(() => { jest.advanceTimersByTime(200); });
    act(() => { jest.advanceTimersByTime(600); });
    fireEvent.press(getByText('Reorder'));
    expect(UNSAFE_getAllByType(ExerciseReorderRow).some((r: any) => r.props.highlighted)).toBe(false);
  });

  it('Android back closes the overlay, keeps the order and leaves the workout open', () => {
    const handlers: (() => boolean)[] = [];
    const remove = jest.fn();
    const spy = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e: any, h: any) => {
      handlers.push(h);
      return { remove } as any;
    });
    const onCancel = jest.fn();
    const { getByText, getByLabelText, getAllByText, queryByText } = render(
      <WorkoutLog prefill={prefill(strength('Bench Press', 1), strength('Squat', 2)) as any}
        onSubmit={jest.fn()} onCancel={onCancel} />,
    );
    fireEvent.press(getByText('Reorder'));
    a11yMove(getByLabelText('Squat, 2 sets'), 'moveUp');

    let handled = false;
    act(() => { handled = handlers[handlers.length - 1](); });
    expect(handled).toBe(true);
    expect(queryByText('Reorder Exercises')).toBeNull();
    expect(order(getAllByText)).toEqual(['Squat', 'Bench Press']);
    expect(remove).toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
