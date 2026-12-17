import { useMemo, useRef, useState } from 'react';
import { Text, View } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { FitnessPlanTab } from './components/FitnessPlanTab';
import { FitnessLogsTab } from './components/FitnessLogsTab';
import { FitnessNutritionTab } from './components/FitnessNutritionTab';
import type { FitnessState, FitnessTab, MealLog, WorkoutLog } from './types';
import { useI18n } from '../../platform/i18n';
import { revealValidationTarget } from '../../platform/feedback';
import { navigateToPage } from '../../platform/navigation';
import { evaluateHealthAlerts, getHealthRecordsVersion, getLatestHealthSnapshot } from '../../services/healthKit';
import { CARD_SHADOW, UI } from '../../styles/ui';
import { getItem, setItem } from '../../lib/src/data/storage';
import {
  DAYS_OPTIONS,
  FITNESS_GOALS,
  buildPlan,
  calcMacros,
} from '../../lib/src/data/fitnessContent';
import { pickFitnessText as pickBi } from '../../i18n/ptFitness';
import { TONES, TYPE, WEIGHT } from '../../lib/src/theme';

export const FITNESS_STORAGE_KEY = 'labelbuddy_fitness_v1';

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
  const healthVersionRef = useRef(getHealthRecordsVersion());

  useDidShow(() => {
    const nextVersion = getHealthRecordsVersion();
    if (nextVersion !== healthVersionRef.current) {
      healthVersionRef.current = nextVersion;
      setHealthSnapshot(getLatestHealthSnapshot());
    }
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
          <View className="flex flex-row flex-wrap items-center justify-between gap-[8px]">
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
                className={`${TYPE.body} ${WEIGHT.strong} flex-1 min-w-0 leading-snug`}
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
              onClick={() => navigateToPage('/subpackages/health/index')}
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
          onClick={() => navigateToPage('/subpackages/health/index')}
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
          onClick={() => navigateToPage('/subpackages/health/index')}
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
              className={`${UI.tabItem} flex-col gap-[2px] px-[4px] py-[8px] ${active ? UI.tabItemActive : UI.tabItemIdle}`}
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
                className={`text-[13px] font-bold text-center leading-tight whitespace-nowrap ${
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
        <FitnessPlanTab
          goal={state.goal}
          daysPerWeek={state.daysPerWeek}
          currentGoalHint={currentGoal.hint}
          plan={plan}
          onSelectGoal={(goal) => updateState((p) => ({ ...p, goal }))}
          onSelectDays={(daysPerWeek) => updateState((p) => ({ ...p, daysPerWeek }))}
        />
      ) : null}

      {/* ══ ② 訓練紀錄 ══════════════════════════════════════════ */}
      {tab === 'logs' ? (
        <FitnessLogsTab
          exerciseName={exerciseName}
          weightInput={weightInput}
          setsInput={setsInput}
          repsInput={repsInput}
          workoutError={workoutError}
          workoutErrorPulse={workoutErrorPulse}
          logs={state.logs}
          onExerciseNameChange={(val) => {
            setExerciseName(val);
            if (val.trim()) setWorkoutError('');
          }}
          onWeightChange={setWeightInput}
          onSetsChange={setSetsInput}
          onRepsChange={setRepsInput}
          onAddWorkout={addWorkout}
          onRemoveWorkout={(id) =>
            updateState((p) => ({ ...p, logs: p.logs.filter((x) => x.id !== id) }))
          }
        />
      ) : null}

      {/* ══ ③ 飲食與熱量 ════════════════════════════════════════ */}
      {tab === 'nutrition' ? (
        <FitnessNutritionTab
          body={state.body}
          macros={macros}
          todayKcal={todayKcal}
          todayProtein={todayProtein}
          mealLabel={mealLabel}
          mealKcal={mealKcal}
          mealProtein={mealProtein}
          mealError={mealError}
          mealErrorPulse={mealErrorPulse}
          todayMeals={todayMeals}
          onUpdateBody={(patch) => updateState((p) => ({ ...p, body: { ...p.body, ...patch } }))}
          onMealLabelChange={(val) => {
            setMealLabel(val);
            if (val.trim()) setMealError('');
          }}
          onMealKcalChange={setMealKcal}
          onMealProteinChange={setMealProtein}
          onAddMeal={addMeal}
          onRemoveMeal={(id) =>
            updateState((p) => ({ ...p, meals: p.meals.filter((x) => x.id !== id) }))
          }
        />
      ) : null}
    </Page>
  );
}
