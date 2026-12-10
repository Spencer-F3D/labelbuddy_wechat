import type { FitnessGoal } from '../../lib/src/data/fitnessContent';

export type FitnessTab = 'plan' | 'logs' | 'nutrition';
export type BodySex = 'male' | 'female' | 'unspecified';

export interface WorkoutLog {
  id: string;
  date: string;
  sessionName: string;
  exerciseName: string;
  weightKg: number;
  sets: number;
  reps: number;
}

export interface MealLog {
  id: string;
  date: string;
  label: string;
  kcal: number;
  proteinG: number;
  carbG: number;
  fatG: number;
}

export interface FitnessState {
  goal: FitnessGoal;
  daysPerWeek: number;
  body: {
    weightKg: number;
    heightCm: number;
    age: number;
    sex: BodySex;
  };
  logs: WorkoutLog[];
  meals: MealLog[];
}
