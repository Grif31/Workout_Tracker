import AsyncStorage from '@react-native-async-storage/async-storage';
import { WEIGHT_STEPS_KEY } from '../components/workout/types';

export type StepGroup = 'barbell' | 'dumbbell' | 'machine';
export type StepUnit = 'lbs' | 'kg';
export type WeightSteps = Record<StepGroup, number>;

export const STEP_GROUPS: readonly { key: StepGroup; label: string }[] = [
  { key: 'barbell', label: 'Barbell' },
  { key: 'dumbbell', label: 'Dumbbells' },
  { key: 'machine', label: 'Machines and Cables' },
];

export const STEP_OPTIONS: Record<StepUnit, Record<StepGroup, number[]>> = {
  lbs: { barbell: [1, 2.5, 5, 10], dumbbell: [1, 2.5, 5, 10], machine: [2.5, 5, 10, 15, 20] },
  kg: { barbell: [0.5, 1, 2.5, 5], dumbbell: [0.5, 1, 2, 2.5, 5], machine: [1, 2.5, 5, 7.5, 10] },
};

const DEFAULT_STEP: Record<StepUnit, number> = { lbs: 5, kg: 2.5 };

const GROUP_BY_EQUIPMENT: Record<string, StepGroup> = {
  barbell: 'barbell', 'ez bar': 'barbell', 'smith machine': 'barbell',
  // Added load on a belt or vest is plates
  weighted: 'barbell',
  dumbbell: 'dumbbell', kettlebell: 'dumbbell',
  machine: 'machine', cable: 'machine',
};

export const defaultSteps = (unit: StepUnit): WeightSteps =>
  ({ barbell: DEFAULT_STEP[unit], dumbbell: DEFAULT_STEP[unit], machine: DEFAULT_STEP[unit] });

/** The jump for an exercise; equipment outside the three groups keeps the default. */
export function stepFor(equipment: string | null | undefined, steps: WeightSteps, unit: StepUnit): number {
  const group = GROUP_BY_EQUIPMENT[(equipment ?? '').trim().toLowerCase()];
  return group ? steps[group] : DEFAULT_STEP[unit];
}

type Stored = Partial<Record<StepUnit, Partial<WeightSteps>>>;

const keyFor = (userId: number | string) => `${WEIGHT_STEPS_KEY}_${userId}`;

async function readStored(userId: number | string): Promise<Stored> {
  try {
    const parsed = JSON.parse((await AsyncStorage.getItem(keyFor(userId))) ?? '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function resolve(stored: Stored, unit: StepUnit): WeightSteps {
  const steps = defaultSteps(unit);
  for (const { key } of STEP_GROUPS) {
    const saved = stored[unit]?.[key];
    if (saved != null && STEP_OPTIONS[unit][key].includes(saved)) steps[key] = saved;
  }
  return steps;
}

export async function loadWeightSteps(userId: number | string | undefined, unit: StepUnit): Promise<WeightSteps> {
  return userId == null ? defaultSteps(unit) : resolve(await readStored(userId), unit);
}

// Kept per unit: a gym's kg jumps aren't its lbs jumps converted, so switching
// units and back must not lose or rescale either.
export async function saveWeightSteps(userId: number | string | undefined, unit: StepUnit, steps: WeightSteps): Promise<void> {
  if (userId == null) return;
  const stored = await readStored(userId);
  await AsyncStorage.setItem(keyFor(userId), JSON.stringify({ ...stored, [unit]: steps }));
}

/** What the AI Coach is sent: nothing until the user has chosen jumps in this unit. */
export async function weightStepsForCoach(
  userId: number | string | undefined, unit: StepUnit,
): Promise<{ weight_steps?: WeightSteps & { unit: StepUnit } }> {
  if (userId == null) return {};
  const stored = await readStored(userId);
  return stored[unit] ? { weight_steps: { ...resolve(stored, unit), unit } } : {};
}
