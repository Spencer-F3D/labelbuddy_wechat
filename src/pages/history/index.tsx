/**
 * 飲食健康紀錄頁。
 *
 * 涵蓋過去 7 天飲食 A/B/C 評級與三色圓環圖、飲食與藍牙健康監測多日對照、
 * 依風險燈號篩選、展開詳情、複製健康週報、轉發給家人及清除飲食紀錄。
 *
 * ⚠️ 評分規則：沒有紀錄時**不給分**，避免新使用者一打開就看到不實的滿分評價。
 */

import { useMemo, useRef, useState } from 'react';
import { Text, View } from '@tarojs/components';
import Taro, { useDidShow, useShareAppMessage } from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { WeeklyOverviewCard } from './components/WeeklyOverviewCard';
import { WeeklyTrendCard } from './components/WeeklyTrendCard';
import { MultiDayComparisonCard } from './components/MultiDayComparisonCard';
import { useI18n } from '../../platform/i18n';
import { navigateToPage } from '../../platform/navigation';
import { useApp } from '../../store/AppStore';
import { pick } from '../../i18n/local';
import { CARD_SHADOW } from '../../styles/ui';
import {
  evaluateHealthTrends,
  getHealthRecordsVersion,
  getLatestHealthSnapshot,
  loadHealthRecords,
} from '../../services/healthKit';
import { buildWeeklyHealthReport } from '../../services/weeklyReport';
import {
  buildSevenDayComparison,
  buildSevenDayTrend,
  buildWeekOverWeekComparison,
} from '../../services/weeklyComparison';
import { RISK_TONE, TONES, TYPE, WEIGHT, barWidth } from '../../lib/src/theme';
import { localizeDietRecord } from '../../lib/src/data/bilingualContent';
import type { RiskLevel } from '../../lib/src/types';
import type { TranslationKey } from '../../lib/src/i18n/translations';

type GradeFilter = 'all' | RiskLevel;

const FILTER_ORDER: GradeFilter[] = ['all', 'green', 'yellow', 'red'];

const FILTER_LABEL_KEY: Record<GradeFilter, TranslationKey> = {
  all: 'history.filterAll',
  green: 'history.filterGreen',
  yellow: 'history.filterYellow',
  red: 'history.filterRed',
};

const FILTER_TONE: Record<GradeFilter, 'neutral' | 'safe' | 'caution' | 'danger'> = {
  all: 'neutral',
  green: 'safe',
  yellow: 'caution',
  red: 'danger',
};

export default function HistoryPage() {
  const { t, l, language } = useI18n();
  const { dietRecords, clearDietRecords } = useApp();

  const [filter, setFilter] = useState<GradeFilter>('all');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [healthRecords, setHealthRecords] = useState(() => loadHealthRecords());
  const healthVersionRef = useRef(getHealthRecordsVersion());
  const healthSnapshot = useMemo(() => getLatestHealthSnapshot(healthRecords), [healthRecords]);

  useDidShow(() => {
    const nextVersion = getHealthRecordsVersion();
    if (nextVersion !== healthVersionRef.current) {
      healthVersionRef.current = nextVersion;
      setHealthRecords(loadHealthRecords());
    }
  });

  const comparisonRows = useMemo(
    () => buildSevenDayComparison(dietRecords, healthRecords, language),
    [dietRecords, healthRecords, language],
  );

  const healthTrends = useMemo(
    () => evaluateHealthTrends(healthRecords, language),
    [healthRecords, language],
  );

  const trendPoints = useMemo(
    () => buildSevenDayTrend(dietRecords, language),
    [dietRecords, language],
  );

  const weekOverWeek = useMemo(
    () => buildWeekOverWeekComparison(dietRecords, language),
    [dietRecords, language],
  );

  useShareAppMessage(() => ({
    title: l('historyShareTitle'),
    path: '/pages/index/index',
  }));

  /**
   * 只取最近七天。
   *
   * ⚠️ 語言轉換在 useMemo 裡做、**不要轉完存回 state** ——
   *    存回 state 之後切換介面語言，已存的紀錄不會跟著變。
   */
  const pastWeek = useMemo(() => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return dietRecords
      .filter((r) => r.timestamp >= sevenDaysAgo)
      .map((r) => localizeDietRecord(r, language));
  }, [dietRecords, language]);

  /**
   * 綜合評分：綠燈 100 分、黃燈 60 分、紅燈 0 分。
   * 紅燈 >= 3 直接 C、>= 1 直接 B —— 不能讓「很多綠燈」稀釋掉少數紅燈，
   * 那正是使用者最需要被提醒的東西。
   */
  const stats = useMemo(() => {
    const total = pastWeek.length;
    const greenCount = pastWeek.filter((r) => r.risk_level === 'green').length;
    const yellowCount = pastWeek.filter((r) => r.risk_level === 'yellow').length;
    const redCount = pastWeek.filter((r) => r.risk_level === 'red').length;

    const hasData = total > 0;
    const score = hasData ? Math.round((greenCount * 100 + yellowCount * 60) / total) : 0;

    let letter: 'A' | 'B' | 'C' = 'A';
    let titleKey: TranslationKey = 'history.gradeA';
    let tone: 'safe' | 'caution' | 'danger' = 'safe';

    if (score < 60 || redCount >= 3) {
      letter = 'C';
      titleKey = 'history.gradeC';
      tone = 'danger';
    } else if (score < 80 || redCount >= 1) {
      letter = 'B';
      titleKey = 'history.gradeB';
      tone = 'caution';
    }

    const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

    return {
      hasData,
      total,
      greenCount,
      yellowCount,
      redCount,
      greenPercent: pct(greenCount),
      yellowPercent: pct(yellowCount),
      redPercent: pct(redCount),
      score,
      letter,
      titleKey,
      tone,
    };
  }, [pastWeek]);

  const filtered = useMemo(
    () => (filter === 'all' ? pastWeek : pastWeek.filter((r) => r.risk_level === filter)),
    [pastWeek, filter],
  );

  const onClear = async () => {
    const res = await Taro.showModal({
      title: t('history.clearConfirm'),
      // ⚠️ 這裡必須用 `pick()` 而不是 `t()`：
      //    confirm / cancel / done 是小程序專屬文字，只存在於
      //    `src/i18n/local.ts` 的 DICT，上游 `TRANSLATIONS` 沒有這三個鍵。
      //    用 `t()` 會走「找不到鍵就回傳鍵名」的退路，按鈕變成
      //    字面的 "confirm" / "cancel"，提示變成 "done"。
      content: pick(language, 'historyClearBody'),
      confirmText: pick(language, 'confirm'),
      cancelText: pick(language, 'cancel'),
      confirmColor: '#A32D2D',
    });
    if (!res.confirm) return;
    clearDietRecords();
    Taro.showToast({ title: pick(language, 'done'), icon: 'success' });
  };

  const onCopyWeeklyReport = () => {
    const reportText = buildWeeklyHealthReport({
      records: pastWeek,
      stats,
      healthSnapshot,
      language,
      weekOverWeek,
    });
    Taro.setClipboardData({
      data: reportText,
      success: () => {
        Taro.showToast({
          title: l('historyReportCopied'),
          icon: 'success',
        });
      },
    });
  };

  return (
    <Page>
      {/* ══ 標題 ═════════════════════════════════════════════════ */}
      <View className="flex flex-col gap-[4px] px-[2px]">
        <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-[#1C2421]`}>
          {t('history.title')}
        </Text>
        <Text className={`${TYPE.body} ${WEIGHT.normal} text-[#5C6661]`}>
          {t('history.subtitle')}
        </Text>
      </View>

      {/* ══ 七天總覽 ═════════════════════════════════════════════ */}
      <WeeklyOverviewCard
        stats={stats}
        healthSnapshot={healthSnapshot}
        onCopyWeeklyReport={onCopyWeeklyReport}
      />

      {/* ══ 週對週進步對比與 7 日趨勢圖 ═══════════════════════════ */}
      <WeeklyTrendCard
        hasCurrentStats={stats.hasData}
        weekOverWeek={weekOverWeek}
        trendPoints={trendPoints}
      />

      {/* ══ 飲食與血壓／體溫多日對照 ══════════════════════════════ */}
      <MultiDayComparisonCard
        healthTrends={healthTrends}
        comparisonRows={comparisonRows}
        onOpenHealth={() => navigateToPage('/subpackages/health/index')}
      />

      {/* ══ 篩選 ═════════════════════════════════════════════════ */}
      {stats.hasData ? (
        <View className="flex flex-row gap-[8px] flex-wrap">
          {FILTER_ORDER.map((f) => {
            const active = filter === f;
            const tone = TONES[FILTER_TONE[f]];
            return (
              <View
                key={f}
                className={`min-h-[52px] px-[16px] py-[8px] rounded-full border-[2px] flex items-center justify-center ${active ? '' : 'bg-white border-slate-300'}`}
                style={active ? { backgroundColor: tone.solid, borderColor: tone.border } : undefined}
                onClick={() => setFilter(f)}
              >
                <Text
                  className={`${TYPE.body} ${WEIGHT.strong}`}
                  style={{ color: active ? '#ffffff' : '#334155' }}
                >
                  {t(FILTER_LABEL_KEY[f], {
                    n:
                      f === 'all'
                        ? stats.total
                        : f === 'green'
                          ? stats.greenCount
                          : f === 'yellow'
                            ? stats.yellowCount
                            : stats.redCount,
                  })}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}

      {/* ══ 紀錄清單 ═════════════════════════════════════════════ */}
      {filtered.length === 0 && stats.hasData ? (
        <View className="bg-white rounded-[16px] border-[1.5px] border-slate-300 p-[24px] flex items-center justify-center">
          <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-500`}>
            {t('history.emptyFilter')}
          </Text>
        </View>
      ) : null}

      {filtered.map((r) => {
        const tone = TONES[RISK_TONE[r.risk_level]];
        const isOpen = !!expanded[r.id];
        return (
          <View
            key={r.id}
            className="bg-white rounded-[16px] border-[1.5px] border-slate-300 p-[16px] flex flex-col gap-[10px]"
          >
            {/* 摘要列 —— 點整列展開 */}
            <View className="flex flex-row items-start gap-[10px]" onClick={() => setExpanded((p) => ({ ...p, [r.id]: !p[r.id] }))}>
              <View
                className="w-[12px] h-[12px] rounded-full shrink-0"
                style={{ backgroundColor: tone.solid, marginTop: 8 }}
              />
              <View className="flex flex-col gap-[3px] flex-1 min-w-0">
                <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-slate-950`}>{r.foodName}</Text>
                <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-500`}>{r.dateString}</Text>
                <Text className={`${TYPE.body} ${WEIGHT.normal} leading-snug`} style={{ color: tone.textMuted }}>
                  {r.warning_title}
                </Text>
              </View>
              <Icon name={isOpen ? 'chevron-up' : 'chevron-down'} size={24} style={{ color: '#94a3b8' }} />
            </View>

            {isOpen ? (
              <View className="flex flex-col gap-[8px] border-t border-slate-200 pt-[10px]">
                <View className="flex flex-col gap-[2px]">
                  {/*
                   * ⚠️ 不用上游的 `history.plainLabel`（「💬 長者白話說明：」）——
                   *    本版有 8 種身分、預設不是長者，青年看到「長者白話說明」
                   *    會以為這段是寫給別人看的。改印身分中立的版本。
                   */}
                  <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-700`}>
                    {pick(language, 'historyPlainLabel')}
                  </Text>
                  <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-700 leading-snug`}>
                    {r.plain_summary}
                  </Text>
                </View>
                {r.alternative_advice ? (
                  <View className="flex flex-col gap-[2px]">
                    <Text className={`${TYPE.body} ${WEIGHT.strong} text-emerald-800`}>{t('history.altLabel')}</Text>
                    <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-700 leading-snug`}>
                      {r.alternative_advice}
                    </Text>
                  </View>
                ) : null}
                {r.matched_conditions && r.matched_conditions.length > 0 ? (
                  <View className="flex flex-row flex-wrap gap-[6px]">
                    {r.matched_conditions.map((c) => (
                      <Text
                        key={c}
                        className={`${TYPE.body} font-black px-[8px] py-[3px] rounded-full border bg-slate-50 text-slate-700 border-slate-300`}
                      >
                        {c}
                      </Text>
                    ))}
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        );
      })}

      {/* ══ 清除全部 ═════════════════════════════════════════════ */}
      {dietRecords.length > 0 ? (
        <View
          className="w-full min-h-[64px] px-[16px] py-[10px] rounded-[16px] border-[2px] border-[#A32D2D] bg-white flex flex-row items-center justify-center gap-[8px]"
          onClick={onClear}
        >
          <Icon name="trash-2" size={26} style={{ color: '#A32D2D' }} />
          <Text className={`${TYPE.emphasis} ${WEIGHT.strong}`} style={{ color: '#A32D2D' }}>
            {t('history.clear')}
          </Text>
        </View>
      ) : null}
    </Page>
  );
}
