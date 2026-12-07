/**
 * 飲食健康紀錄頁。
 *
 * 移植自上游 `src/components/DietHealthHistory.tsx`（850 行）的
 * 「過去七天 + 分級評分 + 篩選 + 摺疊卡片」核心，削掉三類東西：
 *
 *   ① 語音朗讀（`speakWeekly` / `speakThis`）—— 小程序沒有
 *      `speechSynthesis`。強行留一顆按了沒反應的喇叭是最糟的選擇，
 *      所以連按鈕一起拿掉。
 *   ② 匯出分享視窗 —— 依賴 `navigator.clipboard` 與 `navigator.share`，
 *      小程序兩者都沒有。改留「清除全部紀錄」。
 *   ③ 焦點鎖（`useDialogFocusTrap`）—— 那是給 DOM 與螢幕閱讀器的，
 *      小程序用不到。
 *
 * ⚠️ 保留下來的是**評分邏輯本身**，而且刻意保留上游那條註解講的教訓：
 *    沒有紀錄時**不給分**。上游曾經在 0 筆時回 85 分 → 顯示「Grade A」，
 *    那是在「一定有 6 筆示範紀錄」的年代寫的預設值。
 *    示範資料拿掉之後，新使用者一打開就看到「Grade A (Excellent)」，
 *    而他一筆都沒掃過 —— 那是假的評價。
 */

import { useMemo, useState } from 'react';
import { Button, Text, View } from '@tarojs/components';
import Taro, { useDidShow, useShareAppMessage } from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../platform/i18n';
import { useApp } from '../../store/AppStore';
import { pick } from '../../i18n/local';
import { CARD_SHADOW, UI } from '../../styles/ui';
import { getLatestHealthSnapshot, loadHealthRecords } from '../../services/healthKit';
import { buildWeeklyHealthReport } from '../../services/weeklyReport';
import { buildSevenDayComparison } from '../../services/weeklyComparison';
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
  const { t, language } = useI18n();
  const { dietRecords, clearDietRecords } = useApp();

  const [filter, setFilter] = useState<GradeFilter>('all');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [healthRecords, setHealthRecords] = useState(() => loadHealthRecords());
  const healthSnapshot = useMemo(() => getLatestHealthSnapshot(healthRecords), [healthRecords]);

  useDidShow(() => {
    setHealthRecords(loadHealthRecords());
  });

  const comparisonRows = useMemo(
    () => buildSevenDayComparison(dietRecords, healthRecords, language),
    [dietRecords, healthRecords, language],
  );

  useShareAppMessage(() => ({
    title:
      language === 'en'
        ? 'Check out my weekly food & health report on LabelBuddy AI'
        : '我在營養放大鏡的本週飲食與健康週報',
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
    });
    Taro.setClipboardData({
      data: reportText,
      success: () => {
        Taro.showToast({
          title: language === 'en' ? 'Weekly report copied' : '已複製本週健康週報',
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
      <View className={UI.card} style={CARD_SHADOW}>
        <View className="flex flex-row items-center justify-between gap-[8px]">
          <View className="flex flex-row items-center gap-[8px]">
            <Icon name="calendar-range" size={26} style={{ color: '#334155' }} />
            <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>
              {t('history.sevenDays')}
            </Text>
          </View>
          <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-500 shrink-0`}>
            {stats.total} {t('history.timesUnit')}
          </Text>
        </View>

        {/*
          沒有資料時**不顯示評級**。
          顯示「Grade A」會讓一次都沒掃過的使用者以為自己吃得很好。
        */}
        {stats.hasData ? (
          <View
            className="flex flex-row items-center gap-[12px] rounded-[12px] border-[2px] p-[12px]"
            style={{
              backgroundColor: TONES[stats.tone].bg,
              borderColor: TONES[stats.tone].border,
            }}
          >
            <View
              className="w-[56px] h-[56px] rounded-full flex items-center justify-center shrink-0"
              style={{ backgroundColor: TONES[stats.tone].solid }}
            >
              <Text className="text-[24px] font-black" style={{ color: '#ffffff' }}>
                {stats.letter}
              </Text>
            </View>
            <View className="flex flex-col gap-[2px] flex-1">
              <Text className={`${TYPE.emphasis} ${WEIGHT.strong}`} style={{ color: TONES[stats.tone].text }}>
                {t(stats.titleKey)}
              </Text>
              <Text className={`${TYPE.body} ${WEIGHT.normal}`} style={{ color: TONES[stats.tone].textMuted }}>
                {t('history.gradeBadge', { letter: stats.letter, title: t(stats.titleKey) })}
              </Text>
            </View>
          </View>
        ) : (
          <View className="flex flex-col items-center gap-[10px] py-[24px]">
            <Icon name="file-text" size={40} style={{ color: '#94a3b8' }} />
            <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-slate-700`}>
              {pick(language, 'historyEmptyTitle')}
            </Text>
            <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-500 text-center leading-snug`}>
              {pick(language, 'historyEmptyBody')}
            </Text>
          </View>
        )}

        {/* 三色圓形分佈圖表 */}
        {stats.hasData ? (
          (() => {
            const gDeg = Math.round((stats.greenPercent / 100) * 360);
            const yEndDeg = Math.round(((stats.greenPercent + stats.yellowPercent) / 100) * 360);
            const gColor = TONES[RISK_TONE.green].solid;
            const yColor = TONES[RISK_TONE.yellow].solid;
            const rColor = TONES[RISK_TONE.red].solid;
            return (
              <View className="w-full rounded-[14px] bg-[#F3F0E8] p-[12px] flex flex-row items-center gap-[14px]">
                <View
                  className="w-[80px] h-[80px] rounded-full p-[10px] flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: rColor,
                    backgroundImage: `conic-gradient(${gColor} 0deg ${gDeg}deg, ${yColor} ${gDeg}deg ${yEndDeg}deg, ${rColor} ${yEndDeg}deg 360deg)`,
                  }}
                >
                  <View className="w-full h-full rounded-full bg-white flex flex-col items-center justify-center">
                    <Text className="text-[18px] font-black text-[#1C2421] leading-none">
                      {stats.score}
                    </Text>
                    <Text className="text-[11px] font-bold text-[#5C6661]">
                      {language === 'en' ? 'pts' : '分'}
                    </Text>
                  </View>
                </View>

                <View className="flex flex-col gap-[6px] flex-1 min-w-0">
                  {(['green', 'yellow', 'red'] as const).map((k) => {
                    const pct =
                      k === 'green'
                        ? stats.greenPercent
                        : k === 'yellow'
                          ? stats.yellowPercent
                          : stats.redPercent;
                    return (
                      <View key={k} className="flex flex-row items-center gap-[8px]">
                        <View
                          className="w-[10px] h-[10px] rounded-full shrink-0"
                          style={{ backgroundColor: TONES[RISK_TONE[k]].solid }}
                        />
                        <Text
                          className={`${TYPE.body} ${WEIGHT.strong}`}
                          style={{ color: TONES[RISK_TONE[k]].text }}
                        >
                          {t(`history.bar${k === 'green' ? 'Green' : k === 'yellow' ? 'Yellow' : 'Red'}` as TranslationKey, {
                            n: pct,
                          })}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            );
          })()
        ) : null}

        {/* 匯出／分享本週健康週報 */}
        {stats.hasData ||
        healthSnapshot.bloodPressure ||
        healthSnapshot.oximeter ||
        healthSnapshot.thermometer ? (
          <View className="flex flex-row gap-[8px] pt-[4px]">
            <View
              className={`flex-1 ${UI.btnSecondary}`}
              hoverClass="lb-press"
              onClick={onCopyWeeklyReport}
            >
              <Icon name="copy" size={18} style={{ color: '#15528C' }} />
              <Text className="text-[14px] font-bold text-[#15528C]">
                {language === 'en' ? 'Copy Report' : '複製週報'}
              </Text>
            </View>
            <Button
              openType="share"
              hoverClass="lb-press"
              className="flex-1 min-h-[46px] rounded-[14px] border border-[#B7DEC7] bg-[#EAF6EF] px-[10px] flex flex-row items-center justify-center gap-[6px] m-0 leading-normal after:border-none"
            >
              <Icon name="share-2" size={18} style={{ color: '#1E6B43' }} />
              <Text className="text-[14px] font-bold text-[#1E6B43]">
                {language === 'en' ? 'Share' : '轉發給家人'}
              </Text>
            </Button>
          </View>
        ) : null}
      </View>

      {/* ══ 飲食與血壓／體溫多日對照 ══════════════════════════════ */}
      <View className={UI.card} style={CARD_SHADOW}>
        <View className="flex flex-row items-center justify-between gap-[8px]">
          <View className="flex flex-row items-center gap-[8px]">
            <Icon name="heart-pulse" size={22} style={{ color: '#15528C' }} />
            <Text className={`${TYPE.title} ${WEIGHT.strong} text-[#1C2421]`}>
              {language === 'en' ? '7-Day Diet & Vitals' : '飲食與生理指標多日對照'}
            </Text>
          </View>
          <Text
            className="text-[13px] font-bold text-[#15528C] shrink-0"
            onClick={() => Taro.navigateTo({ url: '/pages/health/index' })}
          >
            {language === 'en' ? 'Measure' : '去量測'}
          </Text>
        </View>

        {comparisonRows.length === 0 ? (
          <View
            className={`${UI.inset} flex flex-row items-center justify-between gap-[8px]`}
            hoverClass="lb-press"
            onClick={() => Taro.navigateTo({ url: '/pages/health/index' })}
          >
            <Text className={`${TYPE.body} ${WEIGHT.normal} text-[#5C6661] flex-1`}>
              {language === 'en'
                ? 'Scan food or take Bluetooth BP/temperature readings to compare daily trends.'
                : '掃描食品或透過藍牙量測血壓／體溫後，這裡會依日期並排顯示對照趨勢。'}
            </Text>
            <Icon name="arrow-right" size={18} style={{ color: '#15528C' }} />
          </View>
        ) : (
          <View className="flex flex-col gap-[8px]">
            {comparisonRows.map((row) => (
              <View
                key={row.dateKey}
                className="rounded-[14px] bg-[#F3F0E8] px-[12px] py-[10px] flex flex-col gap-[6px]"
              >
                <View className="flex flex-row items-center justify-between gap-[8px] flex-wrap">
                  <View className="flex flex-row items-center gap-[8px]">
                    <Text
                      className={`text-[14px] font-black px-[8px] py-[2px] rounded-full ${
                        row.isToday ? 'bg-[#15528C] text-white' : 'bg-white text-[#1C2421]'
                      }`}
                    >
                      {row.label}
                    </Text>
                    <Text className="text-[14px] font-bold text-[#3D4742]">
                      {row.greenCount + row.yellowCount + row.redCount > 0
                        ? `🟢${row.greenCount} 🟡${row.yellowCount} 🔴${row.redCount}`
                        : language === 'en'
                          ? 'No scans'
                          : '無掃描'}
                    </Text>
                  </View>

                  <View className="flex flex-row flex-wrap items-center gap-[8px]">
                    {row.latestBp ? (
                      <Text
                        className="text-[14px] font-black px-[8px] py-[2px] rounded-full"
                        style={{
                          backgroundColor: row.latestBp.elevated ? TONES.danger.bg : '#FFFFFF',
                          color: row.latestBp.elevated ? TONES.danger.text : '#1C2421',
                        }}
                      >
                        🩺 {row.latestBp.systolic}/{row.latestBp.diastolic}
                      </Text>
                    ) : null}
                    {row.latestTemp ? (
                      <Text
                        className="text-[14px] font-black px-[8px] py-[2px] rounded-full"
                        style={{
                          backgroundColor: row.latestTemp.fever ? TONES.danger.bg : '#FFFFFF',
                          color: row.latestTemp.fever ? TONES.danger.text : '#1C2421',
                        }}
                      >
                        🌡️ {row.latestTemp.value}°C
                      </Text>
                    ) : null}
                    {row.latestSpo2 ? (
                      <Text
                        className="text-[14px] font-black px-[8px] py-[2px] rounded-full"
                        style={{
                          backgroundColor: row.latestSpo2.low ? TONES.caution.bg : '#FFFFFF',
                          color: row.latestSpo2.low ? TONES.caution.text : '#1C2421',
                        }}
                      >
                        🫁 {row.latestSpo2.value}%
                      </Text>
                    ) : null}
                    {!row.latestBp && !row.latestTemp && !row.latestSpo2 ? (
                      <Text className="text-[13px] font-bold text-[#6E7873]">
                        {language === 'en' ? 'No vitals' : '未量測'}
                      </Text>
                    ) : null}
                  </View>
                </View>

                {row.correlationHint ? (
                  <Text className="text-[13px] font-bold text-[#854F0B] leading-snug">
                    ⚠️ {row.correlationHint}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        )}
      </View>

      {/* ══ 篩選 ═════════════════════════════════════════════════ */}
      {stats.hasData ? (
        <View className="flex flex-row gap-[8px] flex-wrap">
          {FILTER_ORDER.map((f) => {
            const active = filter === f;
            const tone = TONES[FILTER_TONE[f]];
            return (
              <View
                key={f}
                className={`min-h-[52px] px-[16px] rounded-full border-[2px] flex items-center justify-center ${active ? '' : 'bg-white border-slate-300'}`}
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
              <View className="flex flex-col gap-[3px] flex-1">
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
          className="w-full min-h-[64px] rounded-[16px] border-[2px] border-[#A32D2D] bg-white flex flex-row items-center justify-center gap-[8px]"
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
