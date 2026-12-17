import React from 'react';
import { render, fireEvent, act, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Keyboard, TextInput } from 'react-native';
import { createMockNavigation, createMockRoute } from './testUtils';
import {
  STEP_GROUPS, STEP_OPTIONS, defaultSteps, loadWeightSteps, saveWeightSteps, stepFor, weightStepsForCoach,
} from '../utils/weightSteps';
import { equipmentTypes } from '../constants/equipmentTypes';
import WorkoutSettingsScreen from '../screens/ProfileTab/WorkoutSettingsScreen';
import WorkoutLog from '../components/WorkoutLog';

jest.mock('../context/PurchaseContext', () => ({ usePurchase: () => ({ isPremium: true }) }));
jest.mock('../components/ExerciseList', () => () => null);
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
jest.mock('../components/NewExerciseForm', () => () => null);

const KEY = 'workout_weight_steps_1';

beforeEach(async () => {
  await AsyncStorage.clear();
  (global.fetch as jest.Mock) = jest.fn(async () => ({ ok: true, status: 200, json: () => Promise.resolve([]) }));
});

describe('weight steps', () => {
  it('keeps 5 lbs and 2.5 kg until something is chosen, and offers both as options', async () => {
    expect(await loadWeightSteps(1, 'lbs')).toEqual({ barbell: 5, dumbbell: 5, machine: 5 });
    expect(await loadWeightSteps(1, 'kg')).toEqual({ barbell: 2.5, dumbbell: 2.5, machine: 2.5 });
    for (const unit of ['lbs', 'kg'] as const) {
      for (const { key } of STEP_GROUPS) expect(STEP_OPTIONS[unit][key]).toContain(defaultSteps(unit)[key]);
    }
  });

  it('keeps each unit and each account apart', async () => {
    await saveWeightSteps(1, 'lbs', { barbell: 10, dumbbell: 2.5, machine: 15 });
    await saveWeightSteps(1, 'kg', { barbell: 1, dumbbell: 2, machine: 7.5 });
    expect((await loadWeightSteps(1, 'lbs')).machine).toBe(15);
    expect((await loadWeightSteps(1, 'kg')).machine).toBe(7.5);
    expect((await loadWeightSteps(2, 'lbs')).machine).toBe(5);
  });

  it.each(['not json', 'null', '"x"', '{"lbs":{"barbell":"5","machine":-3}}'])('falls back on a bad stored value: %s', async raw => {
    await AsyncStorage.setItem(KEY, raw);
    expect(await loadWeightSteps(1, 'lbs')).toEqual(defaultSteps('lbs'));
  });

  it('maps every equipment type', () => {
    const steps = { barbell: 1, dumbbell: 2.5, machine: 20 };
    expect(Object.fromEntries(equipmentTypes.map(e => [e, stepFor(e, steps, 'lbs')]))).toEqual({
      Barbell: 1, 'EZ Bar': 1, 'Smith Machine': 1, Weighted: 1, Dumbbell: 2.5, Kettlebell: 2.5,
      Cable: 20, Machine: 20, Bodyweight: 5, Other: 5,
    });
  });

  it('sends the Coach nothing until jumps are chosen in that unit', async () => {
    expect(await weightStepsForCoach(1, 'lbs')).toEqual({});
    await saveWeightSteps(1, 'lbs', { barbell: 5, dumbbell: 5, machine: 10 });
    expect(await weightStepsForCoach(1, 'lbs')).toEqual({ weight_steps: { barbell: 5, dumbbell: 5, machine: 10, unit: 'lbs' } });
    expect(await weightStepsForCoach(1, 'kg')).toEqual({});
  });
});

it('Workout Settings saves the machine jump and leaves the others and the rest timer alone', async () => {
  const r = render(<WorkoutSettingsScreen navigation={createMockNavigation() as any} route={createMockRoute('WorkoutSettings') as any} />);
  fireEvent.press(r.getByLabelText('Machines and Cables weight jump, 5 lbs'));
  fireEvent.press(r.getByText('15 lbs'));
  await waitFor(() => expect(r.getByLabelText('Machines and Cables weight jump, 15 lbs')).toBeTruthy());
  expect(await loadWeightSteps(1, 'lbs')).toEqual({ barbell: 5, dumbbell: 5, machine: 15 });
  expect(await AsyncStorage.getItem('default_rest_timer_1')).toBeNull();
});

it("the keyboard's buttons move by the focused exercise's jump", async () => {
  await saveWeightSteps(1, 'lbs', { barbell: 2.5, dumbbell: 5, machine: 15 });
  const listeners: Record<string, (e: any) => void> = {};
  jest.spyOn(Keyboard, 'addListener').mockImplementation(((name: string, cb: any) => {
    listeners[name] = cb;
    return { remove: jest.fn() };
  }) as any);
  const ex = (name: string, id: number, equipment: string, weight: string) =>
    ({ name, exercise_template_id: id, exercise_type: 'strength', equipment, sets: [{ reps: '8', weight }] });
  const r = render(
    <WorkoutLog
      prefill={{ name: 'Push', notes: '', exercises: [ex('Bench Press', 11, 'Barbell', '135'), ex('Cable Fly', 12, 'Cable', '40')] } as any}
      onSubmit={jest.fn()} onCancel={jest.fn()}
    />,
  );
  await act(async () => {});
  act(() => Object.entries(listeners).forEach(([name, cb]) => {
    if (/Show$/.test(name)) cb({ endCoordinates: { screenY: 500, height: 300 }, duration: 0 });
  }));

  fireEvent(r.getByDisplayValue('40'), 'focus');
  fireEvent.press(r.getByText('+15'));
  expect(r.getByDisplayValue('55')).toBeTruthy();
  fireEvent(r.getByDisplayValue('135'), 'focus');
  fireEvent.press(r.getByText('-2.5'));
  expect(r.getByDisplayValue('132.5')).toBeTruthy();
});

it('drops its pending keyboard scroll when the log closes', async () => {
  const listeners: Record<string, (e: any) => void> = {};
  jest.spyOn(Keyboard, 'addListener').mockImplementation(((name: string, cb: any) => {
    listeners[name] = cb;
    return { remove: jest.fn() };
  }) as any);
  const originalState = (TextInput as any).State;
  const currentlyFocusedInput = jest.fn(() => null);
  (TextInput as any).State = { ...originalState, currentlyFocusedInput };
  try {
    const r = render(
      <WorkoutLog
        prefill={{ name: 'Push', notes: '', exercises: [{ name: 'Bench Press', exercise_template_id: 11, exercise_type: 'strength', equipment: 'Barbell', sets: [{ reps: '8', weight: '135' }] }] } as any}
        onSubmit={jest.fn()} onCancel={jest.fn()}
      />,
    );
    await act(async () => {});
    act(() => Object.entries(listeners).forEach(([name, cb]) => {
      if (/Show$/.test(name)) cb({ endCoordinates: { screenY: 500, height: 300 }, duration: 0 });
    }));
    fireEvent(r.getByDisplayValue('135'), 'focus');
    r.unmount();
    await new Promise(resolve => setTimeout(resolve, 150));
    expect(currentlyFocusedInput).not.toHaveBeenCalled();
  } finally {
    (TextInput as any).State = originalState;
  }
});
