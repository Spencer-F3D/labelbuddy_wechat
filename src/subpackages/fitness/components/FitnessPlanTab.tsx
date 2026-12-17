import { Text, View } from '@tarojs/components';
import { useI18n } from '../../../platform/i18n';
import {
  CARDIO_ADVICE,
  DAYS_OPTIONS,
  FITNESS_GOALS,
  GROUP_LABEL,
  buildPlan,
  type FitnessGoal,
} from '../../../lib/src/data/fitnessContent';
import { pickFitnessText as pickBi } from '../../../i18n/ptFitness';
import { CARD_BASE, TONES, TYPE, WEIGHT } from '../../../lib/src/theme';

interface FitnessPlanTabProps {
  goal: FitnessGoal;
  daysPerWeek: number;
  currentGoalHint: { zh: string; en: string };
  plan: ReturnType<typeof buildPlan>;
  onSelectGoal: (goal: FitnessGoal) => void;
  onSelectDays: (days: number) => void;
}

export function FitnessPlanTab({
  goal,
  daysPerWeek,
  currentGoalHint,
  plan,
  onSelectGoal,
  onSelectDays,
}: FitnessPlanTabProps) {
  const { l, language } = useI18n();

  return (
    <>
      <View className={`${CARD_BASE} p-[16px] flex flex-col gap-[12px]`}>
        <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>
          {l('fitnessGoalDaysTitle')}
        </Text>
        <View className="flex flex-row flex-wrap gap-[8px]">
          {FITNESS_GOALS.map((g) => {
            const active = goal === g.id;
            return (
              <View
                key={g.id}
                className={`flex-1 min-w-[88px] min-h-[48px] px-[8px] py-[8px] rounded-[12px] border-[2px] flex items-center justify-center ${
                  active ? 'bg-[#185FA5] border-[#0C447C]' : 'bg-slate-50 border-slate-300'
                }`}
                onClick={() => onSelectGoal(g.id)}
              >
                <Text
                  className={`${TYPE.body} ${WEIGHT.strong} text-center leading-tight ${
                    active ? 'text-white' : 'text-slate-800'
                  }`}
                >
                  {pickBi(g.label, language)}
                </Text>
              </View>
            );
          })}
        </View>
        <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600 leading-snug`}>
          {pickBi(currentGoalHint, language)}
        </Text>

        <View className="flex flex-row gap-[6px]">
          {DAYS_OPTIONS.map((d) => {
            const active = daysPerWeek === d;
            return (
              <View
                key={d}
                className={`flex-1 min-w-0 min-h-[44px] px-[4px] py-[6px] rounded-[10px] border-[1.5px] flex items-center justify-center ${
                  active ? 'bg-[#E6F1FB] border-[#185FA5]' : 'bg-slate-50 border-slate-300'
                }`}
                onClick={() => onSelectDays(d)}
              >
                <Text
                  className={`${TYPE.body} ${WEIGHT.strong} text-center leading-tight ${
                    active ? 'text-[#0C447C]' : 'text-slate-700'
                  }`}
                >
                  {l('fitnessDaysUnit', { d })}
                </Text>
              </View>
            );
          })}
        </View>
      </View>

      {plan.map((session, idx) => (
        <View key={idx} className={`${CARD_BASE} p-[16px] flex flex-col gap-[10px]`}>
          <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-950`}>
            {l('fitnessDayPrefix', { n: idx + 1 })}
            {pickBi(session.name, language)}
          </Text>
          {session.items.map((item, j) => (
            <View
              key={j}
              className="flex flex-row flex-wrap items-center justify-between border-t border-slate-200 pt-[8px] gap-[8px]"
            >
              <View className="flex flex-col flex-1 min-w-0">
                <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-900 leading-snug`}>
                  {pickBi(item.exercise.name, language)}
                </Text>
                <Text className="text-[14px] text-slate-500">
                  {pickBi(GROUP_LABEL[item.exercise.group], language)}
                </Text>
              </View>
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#0C447C] shrink-0`}>
                {item.sets} × {item.reps} · {item.restSec}s
              </Text>
            </View>
          ))}
          {session.cardio && CARDIO_ADVICE[goal] ? (
            <View
              className="rounded-[10px] border p-[10px]"
              style={{
                backgroundColor: TONES.safe.bg,
                borderColor: TONES.safe.border,
              }}
            >
              <Text
                className={`${TYPE.body} ${WEIGHT.normal}`}
                style={{ color: TONES.safe.text }}
              >
                {pickBi(CARDIO_ADVICE[goal]!, language)}
              </Text>
            </View>
          ) : null}
        </View>
      ))}
    </>
  );
}
