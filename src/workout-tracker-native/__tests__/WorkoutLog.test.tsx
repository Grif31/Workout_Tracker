import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { mockFetch } from './testUtils';
import WorkoutLog from '../components/WorkoutLog';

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
jest.mock('../constants/muscleGroups', () => ({ muscleGroups: ['Chest', 'Back', 'Quads'] }));
jest.mock('../theme/spacing', () => ({ spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 }, radius: { sm: 8, md: 12, lg: 16, full: 9999 } }));
jest.mock('../theme/typography', () => ({ typography: { fontSize: { sm: 14, md: 16, lg: 20 }, fontWeight: { regular: '400', bold: 'bold' }, title: {}, body: {}, button: {} } }));

describe('WorkoutLog', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockFetch([]);
  });
  afterEach(() => jest.useRealTimers());

  it('renders without crashing', () => {
    render(<WorkoutLog onSubmit={jest.fn()} onCancel={jest.fn()} />);
  });

  it('shows the workout name input', () => {
    const { getByPlaceholderText } = render(<WorkoutLog onSubmit={jest.fn()} onCancel={jest.fn()} />);
    expect(getByPlaceholderText(/workout name/i)).toBeTruthy();
  });

  it('shows Add Exercise button', () => {
    const { getByText } = render(<WorkoutLog onSubmit={jest.fn()} onCancel={jest.fn()} />);
    expect(getByText(/add exercise/i)).toBeTruthy();
  });

  it('shows Finish / Submit button', () => {
    const { getByText } = render(<WorkoutLog onSubmit={jest.fn()} onCancel={jest.fn()} />);
    expect(getByText(/finish|submit|save/i)).toBeTruthy();
  });

  it('says under the name field, not in a pop-up, that a workout needs a name', () => {
    const { Alert } = require('react-native');
    const alert = jest.spyOn(Alert, 'alert');
    const onSubmit = jest.fn();
    const { getByText, queryByText, getByLabelText } = render(
      <WorkoutLog
        prefill={{ name: '', notes: '', exercises: [{ name: 'Bench Press', exercise_template_id: 7, sets: [{ reps: '5', weight: '100', set_type: 'N', done: true }] }] } as any}
        onSubmit={onSubmit}
        onCancel={jest.fn()}
      />,
    );
    fireEvent.press(getByText(/finish|submit|save/i));
    expect(getByText('Name this workout to save it.')).toBeTruthy();
    expect(alert).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.changeText(getByLabelText('Workout name'), 'Push');
    expect(queryByText('Name this workout to save it.')).toBeNull();
    alert.mockRestore();
  });

  it('shows a Cancel/Discard button', () => {
    const { getByText } = render(<WorkoutLog onSubmit={jest.fn()} onCancel={jest.fn()} />);
    expect(getByText(/cancel|discard/i)).toBeTruthy();
  });

  it('shows a near-PR hint while a set near the max-weight PR is focused', async () => {
    jest.useRealTimers();
    (global.fetch as jest.Mock) = jest.fn((url: any) =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve(
          String(url).includes('/api/personal-records')
            ? [{ id: 1, pr_type: 'max_weight', exercise_template_id: 7, value: 250, weight_context: null, achieved_at: '2026-08-01T00:00:00' }]
            : [],
        ),
      }),
    );
    const { getAllByPlaceholderText, getByText, queryByText } = render(
      <WorkoutLog
        prefill={{
          name: 'Push Day',
          notes: '',
          exercises: [{
            name: 'Bench Press',
            exercise_template_id: 7,
            sets: [{ reps: '5', weight: '', set_type: 'N' }],
          }],
        }}
        onSubmit={jest.fn()}
        onCancel={jest.fn()}
      />,
    );
    await waitFor(() => expect(getAllByPlaceholderText('—').length).toBeGreaterThanOrEqual(2));

    // [0] = reps input, [1] = weight input for the single set
    const weightInput = getAllByPlaceholderText('—')[1];
    fireEvent(weightInput, 'focus');
    fireEvent.changeText(weightInput, '245');
    await waitFor(() => expect(getByText('5 lbs from your 250 lbs PR')).toBeTruthy());

    fireEvent.changeText(weightInput, '255');
    await waitFor(() => expect(getByText('Beats your 250 lbs PR')).toBeTruthy());

    // Far from the PR — hint disappears
    fireEvent.changeText(weightInput, '200');
    await waitFor(() => expect(queryByText(/from your|Beats your|Ties your/)).toBeNull());
  });

  it('keeps the original workout date when editing', () => {
    const { getByText } = render(
      <WorkoutLog
        prefill={{ name: 'Push Day', notes: '', date: '2026-03-05T00:00:00', exercises: [] }}
        workoutId={1}
        editMode
        onSubmit={jest.fn()}
        onCancel={jest.fn()}
      />
    );
    const expected = new Date('2026-03-05T00:00:00').toLocaleDateString(undefined, {
      weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
    });
    expect(getByText(expected)).toBeTruthy();
  });

  it('prefills workout name from prefill prop', () => {
    const { getByDisplayValue } = render(
      <WorkoutLog
        prefill={{ name: 'Push Day', notes: '', exercises: [] }}
        onSubmit={jest.fn()}
        onCancel={jest.fn()}
      />
    );
    expect(getByDisplayValue('Push Day')).toBeTruthy();
  });

  it('hides the weight input for bodyweight exercises', () => {
    const { getAllByPlaceholderText } = render(
      <WorkoutLog
        prefill={{
          name: 'Pull Day', notes: '',
          exercises: [{
            name: 'Pull Up', exercise_template_id: 1, equipment: 'Bodyweight',
            sets: [{ reps: '10', weight: '0' }],
          }],
        }}
        onSubmit={jest.fn()}
        onCancel={jest.fn()}
      />
    );
    // One set row: reps input only — the weight input must not render
    expect(getAllByPlaceholderText('—')).toHaveLength(1);
  });

  it('shows the weight input for weighted exercises', () => {
    const { getAllByPlaceholderText } = render(
      <WorkoutLog
        prefill={{
          name: 'Bench Day', notes: '',
          exercises: [{
            name: 'Bench Press', exercise_template_id: 2, equipment: 'Barbell',
            sets: [{ reps: '5', weight: '135' }],
          }],
        }}
        onSubmit={jest.fn()}
        onCancel={jest.fn()}
      />
    );
    // One set row: reps + weight inputs
    expect(getAllByPlaceholderText('—')).toHaveLength(2);
  });

  it('calls onCancel when cancel button pressed', () => {
    const { Alert } = require('react-native');
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(((_title: string, _msg: string, buttons: any[]) => {
      const discard = buttons?.find((b: any) => b.style === 'destructive');
      discard?.onPress?.();
    }) as any);
    const onCancel = jest.fn();
    const { getByText } = render(<WorkoutLog onSubmit={jest.fn()} onCancel={onCancel} />);
    fireEvent.press(getByText(/discard/i));
    expect(onCancel).toHaveBeenCalled();
    alertSpy.mockRestore();
  });
});
