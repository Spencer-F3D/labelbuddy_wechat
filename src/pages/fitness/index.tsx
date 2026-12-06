import { useMemo, useState } from 'react';
import { Input, Text, View } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../platform/i18n';
import { evaluateHealthAlerts, getLatestHealthSnapshot } from '../../services/healthKit';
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
  const { language } = useI18n();
  const en = language === 'en';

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
    if (!name) return;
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
    if (!label) return;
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
          {en ? 'Fitness Zone' : '健身專區'}
        </Text>
        <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600`}>
          {en
            ? 'Training plan, workout logs & estimated macros (stored locally)'
            : '個人化課表、訓練紀錄與熱量蛋白估算（全部存在本機）'}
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
                {en ? 'Workout Safety Alert' : '藍牙健康監測運動提醒'}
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
              onClick={() => Taro.navigateTo({ url: '/pages/health/index' })}
            >
              {en ? 'Measure' : '重新量測'}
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
              ? en
                ? `Detected elevated temperature or low SpO2 (${healthAlerts.summaryForPrompt}). Rest and hydrate instead of exercising today.`
                : `偵測到體溫偏高或血氧偏低（${healthAlerts.summaryForPrompt}），建議今日先暫停訓練、充分休息與補水。`
              : en
                ? `Recent blood pressure is elevated (${healthAlerts.summaryForPrompt}). Avoid heavy straining and stick to light walking or stretching.`
                : `近期血壓偏高（${healthAlerts.summaryForPrompt}），建議避免高強度閉氣用力，改做輕鬆散步或伸展。`}
          </Text>
        </View>
      ) : healthAlerts.summaryForPrompt ? (
        <View
          className="rounded-[14px] border-[1.5px] px-[14px] py-[10px] flex flex-row items-center justify-between gap-[8px]"
          style={{ backgroundColor: TONES.safe.bg, borderColor: TONES.safe.border }}
          onClick={() => Taro.navigateTo({ url: '/pages/health/index' })}
        >
          <View className="flex flex-row items-center gap-[8px] flex-1 min-w-0">
            <Icon name="heart-pulse" size={20} style={{ color: TONES.safe.solid }} />
            <Text className={`${TYPE.body} ${WEIGHT.strong} flex-1 min-w-0`} style={{ color: TONES.safe.text }}>
              {en
                ? `Vitals OK (${healthAlerts.summaryForPrompt})`
                : `生理指標正常（${healthAlerts.summaryForPrompt}），可安心訓練`}
            </Text>
          </View>
          <Icon name="arrow-right" size={18} style={{ color: TONES.safe.solid }} />
        </View>
      ) : (
        <View
          className="rounded-[14px] border-[1.5px] border-blue-200 bg-blue-50 px-[14px] py-[10px] flex flex-row items-center justify-between gap-[8px]"
          onClick={() => Taro.navigateTo({ url: '/pages/health/index' })}
        >
          <View className="flex flex-row items-center gap-[8px] flex-1 min-w-0">
            <Icon name="heart-pulse" size={20} style={{ color: '#185FA5' }} />
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#0C447C] flex-1 min-w-0`}>
              {en ? 'Check vitals via Bluetooth before workout' : '運動前先透過藍牙量測血壓／血氧／體溫'}
            </Text>
          </View>
          <Icon name="arrow-right" size={18} style={{ color: '#185FA5' }} />
        </View>
      )}

      {/* ── 分頁切換 ─────────────────────────────────────────── */}
      <View className="flex flex-row gap-[8px]">
        {(
          [
            { id: 'plan', label: en ? 'Plan' : '課表', icon: 'calendar-range' as const },
            { id: 'logs', label: en ? 'Workouts' : '訓練紀錄', icon: 'dumbbell' as const },
            { id: 'nutrition', label: en ? 'Macros' : '飲食熱量', icon: 'flame' as const },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <View
              key={item.id}
              className={`flex-1 min-h-[52px] rounded-[12px] border-[2px] flex flex-row items-center justify-center gap-[6px] ${
                active ? 'bg-[#185FA5] border-[#0C447C]' : 'bg-white border-slate-300'
              }`}
              onClick={() => setTab(item.id)}
            >
              <Icon
                name={item.icon}
                size={20}
                style={{ color: active ? '#ffffff' : '#334155' }}
              />
              <Text
                className={`${TYPE.body} ${WEIGHT.strong} ${
                  active ? 'text-white' : 'text-slate-800'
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
              {en ? 'Goal & Weekly Days' : '訓練目標與每週天數'}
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
                      {en ? `${d}d` : `${d}天`}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>

          {plan.map((session, idx) => (
            <View key={idx} className={`${CARD_BASE} p-[16px] flex flex-col gap-[10px]`}>
              <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-950`}>
                {en ? `Day ${idx + 1}: ` : `第 ${idx + 1} 天：`}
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
          <View className={`${CARD_BASE} p-[16px] flex flex-col gap-[10px]`}>
            <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>
              {en ? 'Log a set' : '新增訓練紀錄'}
            </Text>
            <Input
              className="box-border w-full max-w-full min-w-0 h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
              value={exerciseName}
              onInput={(e) => setExerciseName(e.detail.value)}
              placeholder={en ? 'Exercise (e.g. Bench press)' : '動作名稱（如：啞鈴臥推）'}
            />
            <View className="flex flex-row flex-wrap gap-[8px]">
              <Input
                type="digit"
                className="box-border flex-1 min-w-[90px] h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
                value={weightInput}
                onInput={(e) => setWeightInput(e.detail.value)}
                placeholder={en ? 'kg' : '重量 kg'}
              />
              <Input
                type="number"
                className="box-border flex-1 min-w-[80px] h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
                value={setsInput}
                onInput={(e) => setSetsInput(e.detail.value)}
                placeholder={en ? 'Sets' : '組數'}
              />
              <Input
                type="number"
                className="box-border flex-1 min-w-[80px] h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
                value={repsInput}
                onInput={(e) => setRepsInput(e.detail.value)}
                placeholder={en ? 'Reps' : '次數'}
              />
            </View>
            <View
              className="min-h-[52px] rounded-[12px] bg-[#185FA5] flex flex-row items-center justify-center gap-[6px]"
              onClick={addWorkout}
            >
              <Icon name="plus" size={20} style={{ color: '#ffffff' }} />
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-white`}>
                {en ? 'Save workout' : '記錄這一項'}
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
              {en ? 'Body stats (for macro estimate)' : '身體數值（估算每日目標）'}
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
                placeholder={en ? 'Weight kg' : '體重 kg'}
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
                placeholder={en ? 'Height cm' : '身高 cm'}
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
                placeholder={en ? 'Age' : '年齡'}
              />
            </View>

            {macros ? (
              <View
                className="rounded-[12px] border p-[12px] flex flex-col gap-[4px]"
                style={{ backgroundColor: TONES.action.bg, borderColor: TONES.action.border }}
              >
                <Text className={`${TYPE.body} ${WEIGHT.strong}`} style={{ color: TONES.action.text }}>
                  {en
                    ? `Daily target (estimate): ${macros.target} kcal`
                    : `每日估算目標：${macros.target} 大卡`}
                </Text>
                <Text className={`${TYPE.body} ${WEIGHT.normal}`} style={{ color: TONES.action.textMuted }}>
                  {en
                    ? `Protein ${macros.proteinG}g · Carbs ${macros.carbG}g · Fat ${macros.fatG}g`
                    : `蛋白質 ${macros.proteinG}g · 碳水 ${macros.carbG}g · 脂肪 ${macros.fatG}g`}
                </Text>
              </View>
            ) : null}
          </View>

          <View className={`${CARD_BASE} p-[16px] flex flex-col gap-[10px]`}>
            <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>
              {en
                ? `Today's meals (${todayKcal} kcal · ${todayProtein}g protein)`
                : `今日飲食（${todayKcal} 大卡 · 蛋白質 ${todayProtein}g）`}
            </Text>
            <Input
              className="box-border w-full max-w-full min-w-0 h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
              value={mealLabel}
              onInput={(e) => setMealLabel(e.detail.value)}
              placeholder={en ? 'Meal name' : '餐點名稱（如：雞胸肉便當）'}
            />
            <View className="flex flex-row flex-wrap gap-[8px]">
              <Input
                type="number"
                className="box-border flex-1 min-w-[110px] h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
                value={mealKcal}
                onInput={(e) => setMealKcal(e.detail.value)}
                placeholder={en ? 'kcal' : '熱量 大卡'}
              />
              <Input
                type="digit"
                className="box-border flex-1 min-w-[110px] h-[48px] rounded-[10px] border border-slate-300 bg-slate-50 px-[12px] text-[16px]"
                value={mealProtein}
                onInput={(e) => setMealProtein(e.detail.value)}
                placeholder={en ? 'Protein g' : '蛋白質 g'}
              />
            </View>
            <View
              className="min-h-[52px] rounded-[12px] bg-[#185FA5] flex flex-row items-center justify-center gap-[6px]"
              onClick={addMeal}
            >
              <Icon name="plus" size={20} style={{ color: '#ffffff' }} />
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-white`}>
                {en ? 'Add meal' : '記錄飲食'}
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
                  {meal.kcal} {en ? 'kcal' : '大卡'} · {en ? 'Protein' : '蛋白質'} {meal.proteinG}g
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
