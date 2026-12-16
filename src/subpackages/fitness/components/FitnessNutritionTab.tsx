import { Input, Text, View } from '@tarojs/components';
import { Icon } from '../../../components/Icon';
import { ValidationBanner } from '../../../components/ValidationBanner';
import { useI18n } from '../../../platform/i18n';
import { CARD_BASE, TONES, TYPE, WEIGHT } from '../../../lib/src/theme';
import type { FitnessState, MealLog } from '../types';

interface MacroTargets {
  target: number;
  proteinG: number;
  carbG: number;
  fatG: number;
}

interface FitnessNutritionTabProps {
  body: FitnessState['body'];
  macros: MacroTargets | null;
  todayKcal: number;
  todayProtein: number;
  mealLabel: string;
  mealKcal: string;
  mealProtein: string;
  mealError: string;
  mealErrorPulse: number;
  todayMeals: MealLog[];
  onUpdateBody: (patch: Partial<FitnessState['body']>) => void;
  onMealLabelChange: (val: string) => void;
  onMealKcalChange: (val: string) => void;
  onMealProteinChange: (val: string) => void;
  onAddMeal: () => void;
  onRemoveMeal: (id: string) => void;
}

export function FitnessNutritionTab({
  body,
  macros,
  todayKcal,
  todayProtein,
  mealLabel,
  mealKcal,
  mealProtein,
  mealError,
  mealErrorPulse,
  todayMeals,
  onUpdateBody,
  onMealLabelChange,
  onMealKcalChange,
  onMealProteinChange,
  onAddMeal,
  onRemoveMeal,
}: FitnessNutritionTabProps) {
  const { l } = useI18n();

  return (
    <>
      <View className={`${CARD_BASE} p-[16px] flex flex-col gap-[10px]`}>
        <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>
          {l('fitnessBodyStatsTitle')}
        </Text>
        <View className="flex flex-row flex-wrap gap-[8px]">
          <Input
            type="digit"
            className="box-border flex-1 min-w-[120px] h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
            value={body.weightKg ? String(body.weightKg) : ''}
            onInput={(e) => onUpdateBody({ weightKg: Number(e.detail.value) || 0 })}
            placeholder={l('fitnessWeightBodyPh')}
          />
          <Input
            type="digit"
            className="box-border flex-1 min-w-[120px] h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
            value={body.heightCm ? String(body.heightCm) : ''}
            onInput={(e) => onUpdateBody({ heightCm: Number(e.detail.value) || 0 })}
            placeholder={l('fitnessHeightPh')}
          />
          <Input
            type="number"
            className="box-border flex-1 min-w-[120px] h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
            value={body.age ? String(body.age) : ''}
            onInput={(e) => onUpdateBody({ age: Number(e.detail.value) || 0 })}
            placeholder={l('fitnessAgePh')}
          />
        </View>

        {macros ? (
          <View
            className="rounded-[12px] border p-[12px] flex flex-col gap-[4px]"
            style={{ backgroundColor: TONES.action.bg, borderColor: TONES.action.border }}
          >
            <Text className={`${TYPE.body} ${WEIGHT.strong}`} style={{ color: TONES.action.text }}>
              {l('fitnessDailyTarget', { k: macros.target })}
            </Text>
            <Text className={`${TYPE.body} ${WEIGHT.normal}`} style={{ color: TONES.action.textMuted }}>
              {l('fitnessMacrosLine', { p: macros.proteinG, c: macros.carbG, f: macros.fatG })}
            </Text>
          </View>
        ) : null}
      </View>

      <View id="fitness-meal-form" className={`${CARD_BASE} p-[16px] flex flex-col gap-[10px]`}>
        <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>
          {l('fitnessTodayMealsTitle', { k: todayKcal, p: todayProtein })}
        </Text>
        <Input
          className={`box-border w-full max-w-full min-w-0 h-[48px] rounded-[10px] px-[12px] text-[16px] ${
            mealError
              ? 'border-[2px] border-[#A32D2D] bg-[#FDF1F1]'
              : 'border border-slate-300 bg-slate-50'
          }`}
          value={mealLabel}
          onInput={(e) => onMealLabelChange(e.detail.value)}
          placeholder={l('fitnessMealNamePh')}
        />
        <ValidationBanner
          id="fitness-meal-error"
          message={mealError}
          pulseKey={mealErrorPulse}
        />
        <View className="flex flex-row flex-wrap gap-[8px]">
          <Input
            type="number"
            className="box-border flex-1 min-w-[110px] h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
            value={mealKcal}
            onInput={(e) => onMealKcalChange(e.detail.value)}
            placeholder={l('fitnessKcalPh')}
          />
          <Input
            type="digit"
            className="box-border flex-1 min-w-[110px] h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
            value={mealProtein}
            onInput={(e) => onMealProteinChange(e.detail.value)}
            placeholder={l('fitnessProteinPh')}
          />
        </View>
        <View
          className="min-h-[52px] px-[14px] py-[10px] rounded-[12px] bg-[#185FA5] flex flex-row items-center justify-center gap-[6px]"
          onClick={onAddMeal}
        >
          <Icon name="plus" size={20} style={{ color: '#ffffff' }} />
          <Text className={`${TYPE.body} ${WEIGHT.strong} text-white`}>
            {l('fitnessAddMealBtn')}
          </Text>
        </View>
      </View>

      {todayMeals.map((meal) => (
        <View
          key={meal.id}
          className={`${CARD_BASE} p-[14px] flex flex-row items-center justify-between gap-[10px]`}
        >
          <View className="flex flex-col flex-1 min-w-0 gap-[2px]">
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-900 leading-snug`}>{meal.label}</Text>
            <Text className="text-[14px] text-slate-500">
              {meal.kcal} {l('fitnessKcalUnit')} · {l('fitnessProteinLabel')} {meal.proteinG}g
            </Text>
          </View>
          <View className="p-[8px] shrink-0" onClick={() => onRemoveMeal(meal.id)}>
            <Icon name="trash-2" size={20} style={{ color: '#A32D2D' }} />
          </View>
        </View>
      ))}
    </>
  );
}
