/**
 * 結果頁 —— 整條把關流程的終點。
 *
 * 【資訊層級與上游一致，一層一層回答使用者的問題】
 *   ① 結論卡：能不能買（紅／黃／綠，顏色 + 圖示 + 文字三重編碼，支援語音朗讀）
 *   ② 藍牙健康監測聯動提醒（血壓／血氧／體溫異常時顯示）
 *   ③ 判斷依據：為什麼（圓環營養素圖表 + 白話說明）
 *   ④ 食育三欄與「學一個小知識」互動卡
 *   ⑤ 慢性病提醒、替代建議、每日營養建議與長效習慣
 *   ⑥ 已存入紀錄
 *
 * 【為什麼結論卡要三重編碼】
 *   色盲者看不到紅綠差異，只看顏色會誤判。所以顏色之外，
 *   圖示（✕／⚠／✓）與標題文字都各自獨立表達同一件事。
 *
 * 【存檔時機】
 *   存檔在**本頁掛載時**完成，而非分析成功的回呼裡 ——
 *   小程序可能因記憶體壓力回收上一頁，寫在結果頁掛載時最保險。
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import type { IconName } from '../../components/Icon';
import { NutrientFactBars } from '../../components/NutrientFactBars';
import { LearnFromScanCard } from '../../components/LearnFromScanCard';
import { useI18n } from '../../platform/i18n';
import { navigateToHome, navigateToPage } from '../../platform/navigation';
import { useApp } from '../../store/AppStore';
import { pick } from '../../i18n/local';
import { CARD_SHADOW, UI } from '../../styles/ui';
import { buildConditionNames, buildDietRecord, extractRecordFoodName } from '../../services/analyze';
import {
  buildFavoriteFingerprint,
  canFavoriteResult,
  isFavoriteFingerprint,
} from '../../data/favorites';
import { evaluateHealthAlerts, getLatestHealthSnapshot } from '../../services/healthKit';
import { speakText, stopSpeech } from '../../services/tts';
import { RISK_ICON, RISK_TONE, TONES, TYPE, WEIGHT } from '../../lib/src/theme';
import { RISK_LABEL_EN } from '../../lib/src/data/bilingual';
import { profileDisplayName } from '../../lib/src/data/bilingualContent';
import { getLearnerProfile } from '../../lib/src/data/learnerProfiles';
import { stripLeadingEmoji } from '../../utils/text';
import { getDailyNutritionAdvice } from '../../services/advice';

/**
 * 風險圖示對照。
 *
 * ⚠️ `RISK_ICON` 給的是語意名（`'cross' | 'warning' | 'check'`），
 *    不是我們的 `IconName`。上游在元件裡用三元運算子對到 lucide 元件；
 *    這裡對到字型圖示的名字。**不要直接把 `RISK_ICON` 的值丟給 `<Icon name>`** ——
 *    我們的字型裡沒有叫 `cross` 的字形，會渲染成空白方塊且不會報錯。
 */
const RISK_ICON_NAME: Record<'red' | 'yellow' | 'green', IconName> = {
  red: 'x-circle',
  yellow: 'alert-triangle',
  green: 'check-circle-2',
};

export default function ResultPage() {
  const { t, language } = useI18n();
  const {
    settings,
    lastResult,
    lastOcrText,
    lastAnalysisId,
    lastResultRecorded,
    dietRecords,
    addDietRecord,
    markLastResultRecorded,
    favorites,
    addFavorite,
    removeFavorite,
  } = useApp();

  /** 依 lastAnalysisId 去重：同實例掃新商品不漏存、冷啟動恢復不重存 */
  const savedAnalysisIdRef = useRef<string | null>(null);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  useEffect(() => {
    if (!lastResult || lastResult.ocr_failed || lastResult.photo_issue) return;
    if (!lastAnalysisId || lastResultRecorded) return;
    if (savedAnalysisIdRef.current === lastAnalysisId) return;

    let flushed = false;
    const flushPersist = () => {
      if (flushed || savedAnalysisIdRef.current === lastAnalysisId) return;
      flushed = true;
      savedAnalysisIdRef.current = lastAnalysisId;
      const record = buildDietRecord(
        lastResult,
        lastOcrText,
        settings.selectedConditions,
        settings.customCondition,
        language,
        t,
      );
      addDietRecord(record);
      markLastResultRecorded(lastAnalysisId);
    };

    // 延後至原生滑入動畫結束後落盤與廣播，避免切頁 300ms 期間觸發跨頁 Context setData；卸載前確保必存
    const persistTimer = setTimeout(flushPersist, 320);
    return () => {
      clearTimeout(persistTimer);
      flushPersist();
    };
    // 只在該筆分析首次出現且未存檔時寫入；語言/設定變動不該重存
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastResult, lastAnalysisId, lastResultRecorded]);

  const profile = getLearnerProfile(
    lastResult?.learner_profile_id ?? settings.profileId,
  );
  const profileName = profileDisplayName(profile.id, profile.name, language);

  const adviceKeys = useMemo(
    () => (lastResult ? getDailyNutritionAdvice(lastResult) : null),
    [lastResult],
  );

  const healthAlerts = useMemo(
    () => evaluateHealthAlerts(getLatestHealthSnapshot(), language),
    [language],
  );

  const footer = (
    <View
      className="w-full min-h-[60px] px-[16px] py-[10px] rounded-[14px] bg-[#185FA5] flex flex-row items-center justify-center gap-[8px]"
      onClick={() => navigateToHome()}
    >
      <Icon name="home" size={24} style={{ color: '#ffffff' }} />
      <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-white`}>
        {pick(language, 'resultRescan')}
      </Text>
    </View>
  );

  if (!lastResult) {
    const latestRecord = dietRecords[0];
    const latestTone = latestRecord ? TONES[RISK_TONE[latestRecord.risk_level]] : null;
    const latestBadge =
      latestRecord &&
      (language === 'en'
        ? RISK_LABEL_EN[latestRecord.risk_level]
        : t(`risk.${latestRecord.risk_level}`));

    return (
      <Page>
        <View className={`${UI.card} py-[28px] items-center gap-[10px]`} style={CARD_SHADOW}>
          <Icon name="info" size={44} style={{ color: '#64748b' }} />
          <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900 text-center`}>
            {t('result.noConclusion')}
          </Text>
          <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600 text-center leading-snug`}>
            {pick(language, 'resultEmptyDesc')}
          </Text>
        </View>

        {latestRecord && latestTone ? (
          <View
            className={UI.card}
            style={CARD_SHADOW}
            hoverClass="lb-press"
            onClick={() => navigateToPage('/pages/history/index')}
          >
            <View className="flex flex-row items-center justify-between gap-[8px]">
              <Text className="text-[13px] font-bold text-[#5C6661]">
                {pick(language, 'resultEmptyRecentTitle')}
              </Text>
              <Text className="text-[12px] text-[#7A8480]">{latestRecord.dateString}</Text>
            </View>
            <View className="flex flex-row items-center justify-between gap-[10px]">
              <Text className={`block ${TYPE.emphasis} ${WEIGHT.strong} text-[#1C2421] flex-1 min-w-0 truncate`}>
                {latestRecord.foodName}
              </Text>
              <Text
                className="text-[13px] font-bold px-[10px] py-[3px] rounded-full shrink-0"
                style={{ backgroundColor: latestTone.bg, color: latestTone.text }}
              >
                {latestBadge}
              </Text>
            </View>
            {latestRecord.warning_title ? (
              <Text className={`${TYPE.body} ${WEIGHT.normal} text-[#4A5550] leading-snug`}>
                {latestRecord.warning_title}
              </Text>
            ) : null}
          </View>
        ) : null}

        <View className="flex flex-col gap-[10px]">
          {latestRecord ? (
            <View
              className={UI.btnSecondary}
              style={CARD_SHADOW}
              hoverClass="lb-press"
              onClick={() => navigateToPage('/pages/history/index')}
            >
              <Icon name="clock" size={20} style={{ color: '#15528C' }} />
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#15528C]`}>
                {pick(language, 'resultEmptyViewHistory')}
              </Text>
            </View>
          ) : null}

          <View
            className="w-full min-h-[56px] rounded-[14px] bg-[#15528C] flex flex-row items-center justify-center gap-[8px]"
            hoverClass="lb-press"
            onClick={() => navigateToPage('/pages/camera/index')}
          >
            <Icon name="camera" size={22} style={{ color: '#ffffff' }} />
            <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-white`}>
              {pick(language, 'resultEmptyScanNow')}
            </Text>
          </View>

          <View
            className="w-full min-h-[48px] rounded-[14px] border border-[#D9D3C7] bg-white flex flex-row items-center justify-center gap-[8px]"
            hoverClass="lb-press"
            onClick={() => navigateToHome()}
          >
            <Icon name="home" size={20} style={{ color: '#4A5550' }} />
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#4A5550]`}>
              {pick(language, 'resultEmptyBackHome')}
            </Text>
          </View>
        </View>
      </Page>
    );
  }

  /** ⚠️ 讀不到標籤數字時必須改顯示「請重測」，不可給風險結論 */
  if (lastResult.ocr_failed) {
    return (
      <Page footer={footer}>
        <View
          className="w-full rounded-[16px] border-[3px] p-[20px] flex flex-col items-center gap-[12px]"
          style={{ backgroundColor: TONES.caution.bg, borderColor: TONES.caution.border }}
        >
          <Icon name="alert-triangle" size={40} style={{ color: TONES.caution.solid }} />
          <Text
            className={`${TYPE.conclusion} ${WEIGHT.strong} text-center`}
            style={{ color: TONES.caution.text }}
          >
            {t('risk.unclearTitle')}
          </Text>
          <Text
            className={`${TYPE.body} ${WEIGHT.normal} text-center leading-snug`}
            style={{ color: TONES.caution.textMuted }}
          >
            {t('scan.errNoResult')}
          </Text>
        </View>
      </Page>
    );
  }

  const tone = TONES[RISK_TONE[lastResult.risk_level]];
  const riskHeadline =
    stripLeadingEmoji(lastResult.warning_title || '') ||
    pick(
      language,
      lastResult.risk_level === 'red'
        ? 'resultRiskRed'
        : lastResult.risk_level === 'yellow'
          ? 'resultRiskYellow'
          : 'resultRiskGreen',
    );
  const riskSubline =
    lastResult.risk_level === 'red'
      ? t('risk.red')
      : lastResult.risk_level === 'yellow'
        ? t('risk.yellow')
        : t('risk.green');

  const isCloud = lastResult.analysis_mode === 'cloud_ai';
  const hasEducation =
    lastResult.knowledge_point || lastResult.label_reading_tip || lastResult.daily_limit_context;

  const canFavorite = canFavoriteResult(lastResult);
  const favoriteFoodName = canFavorite
    ? extractRecordFoodName(lastResult, lastOcrText, t)
    : '';
  const favoriteFingerprint = canFavorite
    ? buildFavoriteFingerprint(favoriteFoodName, lastOcrText)
    : '';
  const isFavorited = Boolean(
    canFavorite && isFavoriteFingerprint(favorites, favoriteFingerprint),
  );

  const handleToggleFavorite = () => {
    if (!canFavorite || !lastResult) return;
    if (isFavorited) {
      removeFavorite(favoriteFingerprint);
      Taro.showToast({ title: pick(language, 'favRemovedToast'), icon: 'none' });
      return;
    }
    addFavorite({
      id: `fav-${Date.now()}`,
      fingerprint: favoriteFingerprint,
      foodName: favoriteFoodName,
      savedAt: Date.now(),
      warningTitle: riskHeadline,
      plainSummary: lastResult.plain_summary,
      alternativeAdvice: lastResult.alternative_advice,
      nutrientFacts: (lastResult.nutrient_facts ?? []).slice(0, 3),
      checkedConditions: buildConditionNames(settings.selectedConditions, settings.customCondition),
      ocrText: lastOcrText,
      lang: language,
    });
    Taro.showToast({ title: pick(language, 'favAddedToast'), icon: 'success' });
  };

  return (
    <Page footer={footer}>
      {/* ══ ① 結論卡 ═════════════════════════════════════════════ */}
      <View
        className="w-full rounded-[22px] border-[2px] p-[22px] flex flex-col items-center text-center gap-[12px]"
        style={{ backgroundColor: tone.bg, borderColor: tone.border, ...CARD_SHADOW }}
        aria-label={riskHeadline}
      >
        <View
          className="w-[64px] h-[64px] rounded-full flex items-center justify-center shrink-0"
          style={{ backgroundColor: tone.solid }}
        >
          <Icon name={RISK_ICON_NAME[lastResult.risk_level]} size={40} style={{ color: '#ffffff' }} />
        </View>
        <Text className={`${TYPE.conclusion} ${WEIGHT.strong} leading-tight`} style={{ color: tone.text }}>
          {riskHeadline}
        </Text>
        <Text
          className={`${TYPE.body} ${WEIGHT.normal} leading-snug`}
          style={{ color: tone.textMuted }}
        >
          {riskSubline}
        </Text>
        <View className="mt-[4px] flex flex-row flex-wrap items-center justify-center gap-[8px]">
          <View
            className="max-w-full px-[18px] py-[10px] rounded-full border-[1.5px] flex flex-row items-center justify-center gap-[8px]"
            hoverClass="lb-press"
            style={{
              backgroundColor: speaking ? tone.solid : '#ffffff',
              borderColor: tone.solid,
            }}
            onClick={() => {
              if (speaking) {
                stopSpeech();
                setSpeaking(false);
                return;
              }
              const textToSpeak = [
                riskHeadline,
                lastResult.plain_summary,
                lastResult.alternative_advice,
              ]
                .filter(Boolean)
                .join(pick(language, 'punctuationPeriod'));
              const started = speakText(textToSpeak, language, {
                volume: settings.voiceVolume,
                onStart: () => setSpeaking(true),
                onEnd: () => setSpeaking(false),
                onError: () => setSpeaking(false),
                onMuted: () => {
                  Taro.showToast({ title: pick(language, 'settingsVolumeMutedToast'), icon: 'none' });
                },
              });
              if (!started) setSpeaking(false);
            }}
          >
            <Icon
              name={speaking ? 'volume-x' : 'volume-2'}
              size={20}
              style={{ color: speaking ? '#ffffff' : tone.text }}
            />
            <Text
              className={`${TYPE.body} ${WEIGHT.strong} text-center leading-snug`}
              style={{ color: speaking ? '#ffffff' : tone.text }}
            >
              {speaking ? t('result.stopReading') : t('result.readToMe')}
            </Text>
          </View>

          {canFavorite ? (
            <View
              className="max-w-full px-[18px] py-[10px] rounded-full border-[1.5px] flex flex-row items-center justify-center gap-[8px]"
              hoverClass="lb-press"
              style={{
                backgroundColor: isFavorited ? TONES.safe.solid : '#ffffff',
                borderColor: TONES.safe.solid,
              }}
              onClick={handleToggleFavorite}
            >
              <Icon
                name="shield-check"
                size={20}
                style={{ color: isFavorited ? '#ffffff' : TONES.safe.text }}
              />
              <Text
                className={`${TYPE.body} ${WEIGHT.strong} text-center leading-snug`}
                style={{ color: isFavorited ? '#ffffff' : TONES.safe.text }}
              >
                {isFavorited ? pick(language, 'favAddedBtn') : pick(language, 'favAddBtn')}
              </Text>
            </View>
          ) : null}
        </View>

        {canFavorite && isFavorited ? (
          <View
            className="flex flex-row items-center gap-[4px] pt-[2px]"
            hoverClass="lb-press"
            onClick={() => navigateToPage('/pages/favorites/index')}
          >
            <Text className="text-[14px] font-bold underline" style={{ color: TONES.safe.text }}>
              {pick(language, 'favViewList')}
            </Text>
            <Icon name="arrow-right" size={16} style={{ color: TONES.safe.text }} />
          </View>
        ) : null}
      </View>

      {/* ══ 藍牙健康監測聯動提醒 ═══════════════════════════════════ */}
      {healthAlerts.alerts.length > 0 ? (
        <View
          className="w-full rounded-[16px] border-[2px] p-[14px] flex flex-col gap-[6px]"
          style={{ backgroundColor: TONES.caution.bg, borderColor: TONES.caution.border }}
        >
          <View className="flex flex-row items-center gap-[8px]">
            <Icon name="heart-pulse" size={22} style={{ color: TONES.caution.solid }} />
            <Text className={`${TYPE.body} ${WEIGHT.strong}`} style={{ color: TONES.caution.text }}>
              {pick(language, 'resultBleAlertTitle')}
            </Text>
          </View>
          {healthAlerts.alerts.map((msg, idx) => (
            <Text
              key={idx}
              className={`${TYPE.body} ${WEIGHT.normal} leading-snug`}
              style={{ color: TONES.caution.text }}
            >
              • {msg}
            </Text>
          ))}
        </View>
      ) : null}

      {/* ══ ② 判斷依據 ═══════════════════════════════════════════ */}
      <View className={UI.card} style={CARD_SHADOW}>
        <View className="flex flex-row flex-wrap items-center justify-between gap-[8px]">
          <View className="flex flex-row items-center gap-[8px] flex-1 min-w-0">
            <Icon name="bar-chart-3" size={26} style={{ color: '#334155' }} />
            <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900 flex-1 min-w-0 leading-snug`}>{t('result.why')}</Text>
          </View>
          <Text
            className={`${TYPE.body} font-black px-[8px] py-[3px] rounded-full border shrink-0 ${isCloud ? 'bg-emerald-50 text-emerald-800 border-emerald-400' : 'bg-amber-50 text-amber-800 border-amber-400'}`}
          >
            {isCloud ? t('mode.cloud') : t('mode.localBadge')}
          </Text>
        </View>

        <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-700 leading-snug`}>
          {lastResult.plain_summary}
        </Text>

        <NutrientFactBars facts={lastResult.nutrient_facts} profileName={profileName} />

        {lastResult.nutrition_concerns && lastResult.nutrition_concerns.length > 0 ? (
          <View className="flex flex-col gap-[6px] border-t border-slate-200 pt-[10px]">
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-900`}>
              {pick(language, 'resultConcerns')}
            </Text>
            {lastResult.nutrition_concerns.map((item, i) => (
              <Text
                key={`${item}-${i}`}
                className={`${TYPE.body} ${WEIGHT.normal} text-slate-600 leading-snug`}
              >
                • {item}
              </Text>
            ))}
          </View>
        ) : null}

        {lastResult.matched_conditions && lastResult.matched_conditions.length > 0 ? (
          <View className="flex flex-col gap-[6px] border-t border-slate-200 pt-[10px]">
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-900`}>
              {t('result.conditions')}
            </Text>
            {lastResult.matched_conditions.map((c) => (
              <Text
                key={c}
                className={`${TYPE.body} ${WEIGHT.normal} text-slate-600 leading-snug`}
              >
                • {c}
              </Text>
            ))}
          </View>
        ) : null}
      </View>

      {/* ══ ③ 食育三欄 ═══════════════════════════════════════════ */}
      {hasEducation ? (
        <View className="bg-white rounded-[16px] border-[1.5px] border-slate-300 p-[16px] flex flex-col gap-[12px]">
          <View className="flex flex-row items-center gap-[8px]">
            <Icon name="graduation-cap" size={26} style={{ color: '#334155' }} />
            <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>
              {t('result.learnConcept')}
            </Text>
          </View>

          {lastResult.knowledge_point ? (
            <View className="flex flex-col gap-[2px]">
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#0C447C]`}>
                {t('result.learnWhy')}
              </Text>
              <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-700 leading-snug`}>
                {lastResult.knowledge_point}
              </Text>
            </View>
          ) : null}

          {lastResult.label_reading_tip ? (
            <View className="flex flex-col gap-[2px]">
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#0C447C]`}>
                {t('result.learnHow')}
              </Text>
              <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-700 leading-snug`}>
                {lastResult.label_reading_tip}
              </Text>
            </View>
          ) : null}

          {lastResult.daily_limit_context ? (
            <View className="flex flex-col gap-[2px]">
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#0C447C]`}>
                {t('result.learnMeaning')}
              </Text>
              <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-700 leading-snug`}>
                {lastResult.daily_limit_context}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* ══ ④ 慢性病提醒 ═════════════════════════════════════════ */}
      {lastResult.condition_reminders && lastResult.condition_reminders.length > 0 ? (
        <View className="bg-white rounded-[16px] border-[1.5px] border-slate-300 p-[16px] flex flex-col gap-[10px]">
          <View className="flex flex-row items-center gap-[8px]">
            <Icon name="heart-pulse" size={26} style={{ color: '#be123c' }} />
            <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>
              {t('result.conditionReminders')}
            </Text>
          </View>
          {lastResult.condition_reminders.map((r, i) => (
            <View key={`${r.condition}-${i}`} className="flex flex-col gap-[2px]">
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-900`}>
                {r.icon} {r.condition}
              </Text>
              <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600 leading-snug`}>
                {r.advice}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {/* ══ ⑤ 替代建議 ═══════════════════════════════════════════ */}
      {lastResult.alternative_advice ? (
        <View
          className="w-full rounded-[16px] border-[1.5px] p-[16px] flex flex-col gap-[8px]"
          style={{ backgroundColor: TONES.safe.bg, borderColor: TONES.safe.border }}
        >
          <Text className={`${TYPE.title} ${WEIGHT.strong}`} style={{ color: TONES.safe.text }}>
            {t('result.alternatives')}
          </Text>
          <Text
            className={`${TYPE.body} ${WEIGHT.normal} leading-snug`}
            style={{ color: TONES.safe.textMuted }}
          >
            {lastResult.alternative_advice}
          </Text>
        </View>
      ) : null}

      {/* ══ ⑥ 每日營養建議 ═══════════════════════════════════════ */}
      {adviceKeys ? (
        <View
          className="w-full rounded-[16px] border-[1.5px] p-[16px] flex flex-col gap-[8px]"
          style={{ backgroundColor: TONES.caution.bg, borderColor: TONES.caution.border }}
        >
          <Text className={`${TYPE.title} ${WEIGHT.strong}`} style={{ color: TONES.caution.text }}>
            {t('result.dailyAdvice')}
          </Text>
          <Text
            className={`${TYPE.body} ${WEIGHT.strong} leading-snug`}
            style={{ color: TONES.caution.textMuted }}
          >
            {t(adviceKeys.badgeKey)}
          </Text>
          <Text
            className={`${TYPE.body} ${WEIGHT.normal} leading-snug`}
            style={{ color: TONES.caution.text }}
          >
            {t(adviceKeys.adviceKey)}
          </Text>
          <Text
            className={`${TYPE.body} ${WEIGHT.normal} leading-snug border-t pt-[8px]`}
            style={{ color: TONES.caution.textMuted, borderColor: TONES.caution.border }}
          >
            {t('result.habits')}
            {pick(language, 'punctuationColon')}
            {t(adviceKeys.habitKey)}
          </Text>
        </View>
      ) : null}

      {/* ══ ⑥-2 學一個小知識互動卡 ═════════════════════════════ */}
      <LearnFromScanCard
        result={lastResult}
        profileId={profile.id}
        analysisMode={settings.analysisMode}
        selectedConditions={settings.selectedConditions}
      />

      {/* ══ ⑥-3 帶著此食品去健康問答接著問 ══════════════════════ */}
      <View
        className="w-full rounded-[16px] border-[1.5px] border-[#BFD6EE] bg-[#EDF4FB] p-[16px] flex flex-row items-center gap-[12px]"
        hoverClass="lb-press"
        onClick={() => navigateToPage('/pages/qa/index')}
      >
        <Icon name="message-circle-question" size={26} style={{ color: '#15528C' }} />
        <View className="flex flex-col gap-[2px] flex-1 min-w-0">
          <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#0C447C]`}>
            {pick(language, 'resultAskQaTitle')}
          </Text>
          <Text className="text-[13px] text-[#3B5B7A] leading-snug">
            {pick(language, 'resultAskQaSubtitle')}
          </Text>
        </View>
        <Icon name="chevron-right" size={20} style={{ color: '#15528C' }} />
      </View>

      {/* ══ ⑦ 已存入紀錄 ═════════════════════════════════════════ */}
      <View
        className="w-full rounded-[16px] border-[1.5px] p-[16px] flex flex-row items-center gap-[10px]"
        style={{ backgroundColor: TONES.action.bg, borderColor: TONES.action.border }}
        onClick={() => navigateToPage('/pages/history/index')}
      >
        <Icon name="check" size={28} style={{ color: TONES.action.solid }} />
        <View className="flex flex-col gap-[2px] flex-1 min-w-0">
          <Text className={`${TYPE.body} ${WEIGHT.strong}`} style={{ color: TONES.action.text }}>
            {pick(language, 'resultSavedOk')}
          </Text>
          <Text className={`${TYPE.body} ${WEIGHT.strong}`} style={{ color: TONES.action.textMuted }}>
            {t('result.viewHistory')}
          </Text>
        </View>
      </View>
    </Page>
  );
}
