import { useMemo, useState } from 'react';
import { Input, Text, View } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { ValidationBanner } from '../../components/ValidationBanner';
import { useI18n } from '../../platform/i18n';
import { revealValidationTarget } from '../../platform/feedback';
import { evaluateHealthAlerts, getLatestHealthSnapshot } from '../../services/healthKit';
import { CARD_SHADOW, UI } from '../../styles/ui';
import { getItem, setItem } from '../../lib/src/data/storage';
import {
  CARDIO_ADVICE,
  DAYS_OPTIONS,
  FITNESS_GOALS,
  GROUP_LABEL,
  buildPlan,
  calcMacros,
  pick as pickBi,
  type FitnessGoal,
} from '../../lib/src/data/fitnessContent';
import { CARD_BASE, TONES, TYPE, WEIGHT } from '../../lib/src/theme';

export const FITNESS_STORAGE_KEY = 'labelbuddy_fitness_v1';

type FitnessTab = 'plan' | 'logs' | 'nutrition';
type BodySex = 'male' | 'female' | 'unspecified';

interface WorkoutLog {
  id: string;
  date: string;
  sessionName: string;
  exerciseName: string;
  weightKg: number;
  sets: number;
  reps: number;
}

interface MealLog {
  id: string;
  date: string;
  label: string;
  kcal: number;
  proteinG: number;
  carbG: number;
  fatG: number;
}

interface FitnessState {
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

const DEFAULT_STATE: FitnessState = {
  goal: 'muscle',
  daysPerWeek: 3,
  body: { weightKg: 0, heightCm: 0, age: 0, sex: 'unspecified' },
  logs: [],
  meals: [],
};

function todayKey(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function loadState(): FitnessState {
  try {
    const raw = getItem(FITNESS_STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw);
    return {
      goal: FITNESS_GOALS.some((g) => g.id === parsed?.goal) ? parsed.goal : DEFAULT_STATE.goal,
      daysPerWeek: (DAYS_OPTIONS as readonly number[]).includes(parsed?.daysPerWeek)
        ? parsed.daysPerWeek
        : DEFAULT_STATE.daysPerWeek,
      body: { ...DEFAULT_STATE.body, ...(parsed?.body || {}) },
      logs: Array.isArray(parsed?.logs) ? parsed.logs : [],
      meals: Array.isArray(parsed?.meals) ? parsed.meals : [],
    };
  } catch {
    return DEFAULT_STATE;
  }
}

function saveState(next: FitnessState): void {
  try {
    setItem(FITNESS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* 靜默失敗 */
  }
}

export default function FitnessPage() {
  const { l, language } = useI18n();

  const [tab, setTab] = useState<FitnessTab>('plan');
  const [state, setState] = useState<FitnessState>(loadState);
  const [healthSnapshot, setHealthSnapshot] = useState(() => getLatestHealthSnapshot());

  useDidShow(() => {
    setHealthSnapshot(getLatestHealthSnapshot());
  });

  const healthAlerts = useMemo(
    () => evaluateHealthAlerts(healthSnapshot, language),
    [healthSnapshot, language],
  );

  const [exerciseName, setExerciseName] = useState('');
  const [weightInput, setWeightInput] = useState('');
  const [setsInput, setSetsInput] = useState('3');
  const [repsInput, setRepsInput] = useState('10');

  const [mealLabel, setMealLabel] = useState('');
  const [mealKcal, setMealKcal] = useState('');
  const [mealProtein, setMealProtein] = useState('');
  const [workoutError, setWorkoutError] = useState('');
  const [workoutErrorPulse, setWorkoutErrorPulse] = useState(0);
  const [mealError, setMealError] = useState('');
  const [mealErrorPulse, setMealErrorPulse] = useState(0);

  const updateState = (updater: (prev: FitnessState) => FitnessState) => {
    setState((prev) => {
      const next = updater(prev);
      saveState(next);
      return next;
    });
  };

  const plan = useMemo(
    () => buildPlan(state.goal, state.daysPerWeek),
    [state.goal, state.daysPerWeek],
  );
  const currentGoal = FITNESS_GOALS.find((g) => g.id === state.goal) ?? FITNESS_GOALS[0];

  const macros = useMemo(() => {
    const { weightKg, heightCm, age, sex } = state.body;
    if (weightKg <= 0 || heightCm <= 0 || age <= 0) return null;
    return calcMacros({
      weightKg,
      heightCm,
      age,
      sex,
      daysPerWeek: state.daysPerWeek,
      goal: state.goal,
    });
  }, [state.body, state.daysPerWeek, state.goal]);

  const today = todayKey();
  const todayMeals = state.meals.filter((m) => m.date === today);
  const todayKcal = todayMeals.reduce((acc, m) => acc + m.kcal, 0);
  const todayProtein = todayMeals.reduce((acc, m) => acc + m.proteinG, 0);

  const addWorkout = () => {
    const name = exerciseName.trim();
    if (!name) {
      const msg = l('fitnessWorkoutNameRequired');
      setWorkoutError(msg);
      setWorkoutErrorPulse((n) => n + 1);
      revealValidationTarget({
        selector: '#fitness-workout-form',
        message: msg,
        offsetTop: -88,
      });
      return;
    }
    setWorkoutError('');
    const item: WorkoutLog = {
      id: `wk-${Date.now()}`,
      date: today,
      sessionName: pickBi(currentGoal.label, language),
      exerciseName: name,
      weightKg: Math.max(0, Number(weightInput) || 0),
      sets: Math.max(1, Number(setsInput) || 1),
      reps: Math.max(1, Number(repsInput) || 1),
    };
    updateState((prev) => ({ ...prev, logs: [item, ...prev.logs] }));
    setExerciseName('');
    setWeightInput('');
  };

  const addMeal = () => {
    const label = mealLabel.trim();
    if (!label) {
      const msg = l('fitnessMealLabelRequired');
      setMealError(msg);
      setMealErrorPulse((n) => n + 1);
      revealValidationTarget({
        selector: '#fitness-meal-form',
        message: msg,
        offsetTop: -88,
      });
      return;
    }
    setMealError('');
    const item: MealLog = {
      id: `ml-${Date.now()}`,
      date: today,
      label,
      kcal: Math.max(0, Number(mealKcal) || 0),
      proteinG: Math.max(0, Number(mealProtein) || 0),
      carbG: 0,
      fatG: 0,
    };
    updateState((prev) => ({ ...prev, meals: [item, ...prev.meals] }));
    setMealLabel('');
    setMealKcal('');
    setMealProtein('');
  };

  return (
    <Page>
      {/* ── 頁首 ─────────────────────────────────────────────── */}
      <View className="flex flex-col gap-[4px]">
        <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-slate-950`}>
          {l('fitnessTitle')}
        </Text>
        <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600`}>
          {l('fitnessSubtitle')}
        </Text>
      </View>

      {/* ── 藍牙健康監測運動安全聯動 ───────────────────────────── */}
      {healthAlerts.hasFever || healthAlerts.hasLowSpo2 || healthAlerts.hasHighBp ? (
        <View
          className="rounded-[16px] border-[2px] p-[14px] flex flex-col gap-[8px]"
          style={{
            backgroundColor:
              healthAlerts.hasFever || healthAlerts.hasLowSpo2 ? TONES.danger.bg : TONES.caution.bg,
            borderColor:
              healthAlerts.hasFever || healthAlerts.hasLowSpo2
                ? TONES.danger.border
                : TONES.caution.border,
          }}
        >
          <View className="flex flex-row items-center justify-between gap-[8px]">
            <View className="flex flex-row items-center gap-[8px] flex-1 min-w-0">
              <Icon
                name="heart-pulse"
                size={22}
                style={{
                  color:
                    healthAlerts.hasFever || healthAlerts.hasLowSpo2
                      ? TONES.danger.solid
                      : TONES.caution.solid,
                }}
              />
              <Text
                className={`${TYPE.body} ${WEIGHT.strong}`}
                style={{
                  color:
                    healthAlerts.hasFever || healthAlerts.hasLowSpo2
                      ? TONES.danger.text
                      : TONES.caution.text,
                }}
              >
                {l('fitnessSafetyAlertTitle')}
              </Text>
            </View>
            <Text
              className="text-[13px] font-bold underline shrink-0"
              style={{
                color:
                  healthAlerts.hasFever || healthAlerts.hasLowSpo2
                    ? TONES.danger.text
                    : TONES.caution.text,
              }}
              onClick={() => Taro.navigateTo({ url: '/subpackages/health/index' })}
            >
              {l('fitnessRemeasure')}
            </Text>
          </View>
          <Text
            className={`${TYPE.body} ${WEIGHT.normal} leading-snug`}
            style={{
              color:
                healthAlerts.hasFever || healthAlerts.hasLowSpo2
                  ? TONES.danger.text
                  : TONES.caution.text,
            }}
          >
            {healthAlerts.hasFever || healthAlerts.hasLowSpo2
              ? l('fitnessFeverSpo2Alert', { s: healthAlerts.summaryForPrompt })
              : l('fitnessBpAlert', { s: healthAlerts.summaryForPrompt })}
          </Text>
        </View>
      ) : healthAlerts.summaryForPrompt ? (
        <View
          className="rounded-[14px] border-[1.5px] px-[14px] py-[10px] flex flex-row items-center justify-between gap-[8px]"
          style={{ backgroundColor: TONES.safe.bg, borderColor: TONES.safe.border }}
          onClick={() => Taro.navigateTo({ url: '/subpackages/health/index' })}
        >
          <View className="flex flex-row items-center gap-[8px] flex-1 min-w-0">
            <Icon name="heart-pulse" size={20} style={{ color: TONES.safe.solid }} />
            <Text className={`${TYPE.body} ${WEIGHT.strong} flex-1 min-w-0`} style={{ color: TONES.safe.text }}>
              {l('fitnessVitalsOk', { s: healthAlerts.summaryForPrompt })}
            </Text>
          </View>
          <Icon name="arrow-right" size={18} style={{ color: TONES.safe.solid }} />
        </View>
      ) : (
        <View
          className="rounded-[14px] border-[1.5px] border-blue-200 bg-blue-50 px-[14px] py-[10px] flex flex-row items-center justify-between gap-[8px]"
          onClick={() => Taro.navigateTo({ url: '/subpackages/health/index' })}
        >
          <View className="flex flex-row items-center gap-[8px] flex-1 min-w-0">
            <Icon name="heart-pulse" size={20} style={{ color: '#185FA5' }} />
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#0C447C] flex-1 min-w-0`}>
              {l('fitnessCheckVitalsPrompt')}
            </Text>
          </View>
          <Icon name="arrow-right" size={18} style={{ color: '#185FA5' }} />
        </View>
      )}

      {/* ── 分頁切換（統一分段膠囊） ─────────────────────────────── */}
      <View className={UI.tabGroup}>
        {(
          [
            { id: 'plan', label: l('fitnessTabPlan'), icon: 'calendar-range' as const },
            { id: 'logs', label: l('fitnessTabLogs'), icon: 'dumbbell' as const },
            { id: 'nutrition', label: l('fitnessTabMacros'), icon: 'flame' as const },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <View
              key={item.id}
              className={`${UI.tabItem} ${active ? UI.tabItemActive : UI.tabItemIdle}`}
              style={active ? CARD_SHADOW : undefined}
              hoverClass="lb-press"
              onClick={() => {
                setWorkoutError('');
                setMealError('');
                setTab(item.id);
              }}
            >
              <Icon
                name={item.icon}
                size={18}
                style={{ color: active ? '#15528C' : '#5C6661' }}
              />
              <Text
                className={`text-[15px] font-bold ${
                  active ? 'text-[#15528C]' : 'text-[#5C6661]'
                }`}
              >
                {item.label}
              </Text>
            </View>
          );
        })}
      </View>

      {/* ══ ① 課表 ══════════════════════════════════════════════ */}
      {tab === 'plan' ? (
        <>
          <View className={`${CARD_BASE} p-[16px] flex flex-col gap-[12px]`}>
            <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>
              {l('fitnessGoalDaysTitle')}
            </Text>
            <View className="flex flex-row gap-[8px]">
              {FITNESS_GOALS.map((g) => {
                const active = state.goal === g.id;
                return (
                  <View
                    key={g.id}
                    className={`flex-1 min-h-[48px] rounded-[12px] border-[2px] flex items-center justify-center ${
                      active ? 'bg-[#185FA5] border-[#0C447C]' : 'bg-slate-50 border-slate-300'
                    }`}
                    onClick={() => updateState((p) => ({ ...p, goal: g.id }))}
                  >
                    <Text
                      className={`${TYPE.body} ${WEIGHT.strong} ${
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
              {pickBi(currentGoal.hint, language)}
            </Text>

            <View className="flex flex-row gap-[8px]">
              {DAYS_OPTIONS.map((d) => {
                const active = state.daysPerWeek === d;
                return (
                  <View
                    key={d}
                    className={`flex-1 min-h-[44px] rounded-[10px] border-[1.5px] flex items-center justify-center ${
                      active ? 'bg-[#E6F1FB] border-[#185FA5]' : 'bg-slate-50 border-slate-300'
                    }`}
                    onClick={() => updateState((p) => ({ ...p, daysPerWeek: d }))}
                  >
                    <Text
                      className={`${TYPE.body} ${WEIGHT.strong} ${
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
                  className="flex flex-row items-center justify-between border-t border-slate-200 pt-[8px] gap-[8px]"
                >
                  <View className="flex flex-col flex-1">
                    <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-900`}>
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
              {session.cardio && CARDIO_ADVICE[state.goal] ? (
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
                    {pickBi(CARDIO_ADVICE[state.goal]!, language)}
                  </Text>
                </View>
              ) : null}
            </View>
          ))}
        </>
      ) : null}

      {/* ══ ② 訓練紀錄 ══════════════════════════════════════════ */}
      {tab === 'logs' ? (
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
              onInput={(e) => {
                const val = e.detail.value;
                setExerciseName(val);
                if (val.trim()) setWorkoutError('');
              }}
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
                className="box-border flex-1 min-w-[90px] h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
                value={weightInput}
                onInput={(e) => setWeightInput(e.detail.value)}
                placeholder={l('fitnessWeightPh')}
              />
              <Input
                type="number"
                className="box-border flex-1 min-w-[80px] h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
                value={setsInput}
                onInput={(e) => setSetsInput(e.detail.value)}
                placeholder={l('fitnessSetsPh')}
              />
              <Input
                type="number"
                className="box-border flex-1 min-w-[80px] h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
                value={repsInput}
                onInput={(e) => setRepsInput(e.detail.value)}
                placeholder={l('fitnessRepsPh')}
              />
            </View>
            <View
              className="min-h-[52px] rounded-[12px] bg-[#185FA5] flex flex-row items-center justify-center gap-[6px]"
              onClick={addWorkout}
            >
              <Icon name="plus" size={20} style={{ color: '#ffffff' }} />
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-white`}>
                {l('fitnessSaveWorkoutBtn')}
              </Text>
            </View>
          </View>

          {state.logs.map((log) => (
            <View
              key={log.id}
              className={`${CARD_BASE} p-[14px] flex flex-row items-center justify-between gap-[10px]`}
            >
              <View className="flex flex-col flex-1 gap-[2px]">
                <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-900`}>
                  {log.exerciseName}
                </Text>
                <Text className="text-[14px] text-slate-500">
                  {log.date} · {log.weightKg} kg · {log.sets} × {log.reps}
                </Text>
              </View>
              <View
                className="p-[8px]"
                onClick={() =>
                  updateState((p) => ({ ...p, logs: p.logs.filter((x) => x.id !== log.id) }))
                }
              >
                <Icon name="trash-2" size={20} style={{ color: '#A32D2D' }} />
              </View>
            </View>
          ))}
        </>
      ) : null}

      {/* ══ ③ 飲食與熱量 ════════════════════════════════════════ */}
      {tab === 'nutrition' ? (
        <>
          <View className={`${CARD_BASE} p-[16px] flex flex-col gap-[10px]`}>
            <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>
              {l('fitnessBodyStatsTitle')}
            </Text>
            <View className="flex flex-row flex-wrap gap-[8px]">
              <Input
                type="digit"
                className="box-border flex-1 min-w-[90px] h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
                value={state.body.weightKg ? String(state.body.weightKg) : ''}
                onInput={(e) =>
                  updateState((p) => ({
                    ...p,
                    body: { ...p.body, weightKg: Number(e.detail.value) || 0 },
                  }))
                }
                placeholder={l('fitnessWeightBodyPh')}
              />
              <Input
                type="digit"
                className="box-border flex-1 min-w-[90px] h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
                value={state.body.heightCm ? String(state.body.heightCm) : ''}
                onInput={(e) =>
                  updateState((p) => ({
                    ...p,
                    body: { ...p.body, heightCm: Number(e.detail.value) || 0 },
                  }))
                }
                placeholder={l('fitnessHeightPh')}
              />
              <Input
                type="number"
                className="box-border flex-1 min-w-[80px] h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
                value={state.body.age ? String(state.body.age) : ''}
                onInput={(e) =>
                  updateState((p) => ({
                    ...p,
                    body: { ...p.body, age: Number(e.detail.value) || 0 },
                  }))
                }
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
              onInput={(e) => {
                const val = e.detail.value;
                setMealLabel(val);
                if (val.trim()) setMealError('');
              }}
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
                onInput={(e) => setMealKcal(e.detail.value)}
                placeholder={l('fitnessKcalPh')}
              />
              <Input
                type="digit"
                className="box-border flex-1 min-w-[110px] h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
                value={mealProtein}
                onInput={(e) => setMealProtein(e.detail.value)}
                placeholder={l('fitnessProteinPh')}
              />
            </View>
            <View
              className="min-h-[52px] rounded-[12px] bg-[#185FA5] flex flex-row items-center justify-center gap-[6px]"
              onClick={addMeal}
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
              <View className="flex flex-col flex-1 gap-[2px]">
                <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-900`}>{meal.label}</Text>
                <Text className="text-[14px] text-slate-500">
                  {meal.kcal} {l('fitnessKcalUnit')} · {l('fitnessProteinLabel')} {meal.proteinG}g
                </Text>
              </View>
              <View
                className="p-[8px]"
                onClick={() =>
                  updateState((p) => ({ ...p, meals: p.meals.filter((x) => x.id !== meal.id) }))
                }
              >
                <Icon name="trash-2" size={20} style={{ color: '#A32D2D' }} />
              </View>
            </View>
          ))}
        </>
      ) : null}
    </Page>
  );
}
