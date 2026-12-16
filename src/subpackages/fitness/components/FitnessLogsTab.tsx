import { Input, Text, View } from '@tarojs/components';
import { Icon } from '../../../components/Icon';
import { ValidationBanner } from '../../../components/ValidationBanner';
import { useI18n } from '../../../platform/i18n';
import { CARD_BASE, TYPE, WEIGHT } from '../../../lib/src/theme';
import type { WorkoutLog } from '../types';

interface FitnessLogsTabProps {
  exerciseName: string;
  weightInput: string;
  setsInput: string;
  repsInput: string;
  workoutError: string;
  workoutErrorPulse: number;
  logs: WorkoutLog[];
  onExerciseNameChange: (val: string) => void;
  onWeightChange: (val: string) => void;
  onSetsChange: (val: string) => void;
  onRepsChange: (val: string) => void;
  onAddWorkout: () => void;
  onRemoveWorkout: (id: string) => void;
}

export function FitnessLogsTab({
  exerciseName,
  weightInput,
  setsInput,
  repsInput,
  workoutError,
  workoutErrorPulse,
  logs,
  onExerciseNameChange,
  onWeightChange,
  onSetsChange,
  onRepsChange,
  onAddWorkout,
  onRemoveWorkout,
}: FitnessLogsTabProps) {
  const { l } = useI18n();

  return (
    <>
      <View id="fitness-workout-form" className={`${CARD_BASE} p-[16px] flex flex-col gap-[10px]`}>
        <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>
          {l('fitnessLogSetTitle')}
        </Text>
        <Input
          className={`box-border w-full max-w-full min-w-0 h-[48px] rounded-[10px] px-[12px] text-[16px] ${
            workoutError
              ? 'border-[2px] border-[#A32D2D] bg-[#FDF1F1]'
              : 'border border-slate-300 bg-slate-50'
          }`}
          value={exerciseName}
          onInput={(e) => onExerciseNameChange(e.detail.value)}
          placeholder={l('fitnessExercisePh')}
        />
        <ValidationBanner
          id="fitness-workout-error"
          message={workoutError}
          pulseKey={workoutErrorPulse}
        />
        <View className="flex flex-row flex-wrap gap-[8px]">
          <Input
            type="digit"
            className="box-border flex-1 min-w-[96px] h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
            value={weightInput}
            onInput={(e) => onWeightChange(e.detail.value)}
            placeholder={l('fitnessWeightPh')}
          />
          <Input
            type="number"
            className="box-border flex-1 min-w-[96px] h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
            value={setsInput}
            onInput={(e) => onSetsChange(e.detail.value)}
            placeholder={l('fitnessSetsPh')}
          />
          <Input
            type="number"
            className="box-border flex-1 min-w-[96px] h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
            value={repsInput}
            onInput={(e) => onRepsChange(e.detail.value)}
            placeholder={l('fitnessRepsPh')}
          />
        </View>
        <View
          className="min-h-[52px] px-[14px] py-[10px] rounded-[12px] bg-[#185FA5] flex flex-row items-center justify-center gap-[6px]"
          onClick={onAddWorkout}
        >
          <Icon name="plus" size={20} style={{ color: '#ffffff' }} />
          <Text className={`${TYPE.body} ${WEIGHT.strong} text-white`}>
            {l('fitnessSaveWorkoutBtn')}
          </Text>
        </View>
      </View>

      {logs.map((log) => (
        <View
          key={log.id}
          className={`${CARD_BASE} p-[14px] flex flex-row items-center justify-between gap-[10px]`}
        >
          <View className="flex flex-col flex-1 min-w-0 gap-[2px]">
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-900 leading-snug`}>
              {log.exerciseName}
            </Text>
            <Text className="text-[14px] text-slate-500">
              {log.date} · {log.weightKg} kg · {log.sets} × {log.reps}
            </Text>
          </View>
          <View className="p-[8px] shrink-0" onClick={() => onRemoveWorkout(log.id)}>
            <Icon name="trash-2" size={20} style={{ color: '#A32D2D' }} />
          </View>
        </View>
      ))}
    </>
  );
}
