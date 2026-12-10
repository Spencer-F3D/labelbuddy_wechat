/**
 * 引導流程 —— 首次啟動時的設定。
 *
 * 「中英文語言選擇 → 介紹 → 身分 → 病症 → 使用教學 → 分析方式 → 同意條款」主線。
 *
 * 【設計重點】
 *   ① 語言選擇頁不計入步數，採中英文對照，且與「介紹」頁皆固定使用中（normal）字體。
 *   ② 步數固定 6 步，並保留 `Math.min(step, steps.length - 1)` 夾取防呆。
 *   ③ 分析方式預設 `cloud_text`（僅上傳文字，照片留在本機）。
 *
 * 【未勾同意不能完成】
 *   隱私條款那頁的勾選框 `agreed` 預設 false，沒勾就按「開始使用」
 *   會出現紅字提示而不是直接放行 —— 這是法務上的必要條件。
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Text, Textarea, View } from '@tarojs/components';
import { useDidHide, useDidShow } from '@tarojs/taro';
import { Icon } from '../../components/Icon';
import type { IconName } from '../../components/Icon';
import { ValidationBanner } from '../../components/ValidationBanner';
import { useI18n } from '../../platform/i18n';
import { revealValidationTarget } from '../../platform/feedback';
import {
  consumePageEnterDirection,
  getCurrentRoutePath,
  navigateToHome,
  navigateToPage,
  subscribePageTransition,
  type PageTransitionDirection,
} from '../../platform/navigation';
import { useApp } from '../../store/AppStore';
import {
  conditionsToggleLabel,
  customConditionPlaceholder,
  pick,
  type LocalKey,
} from '../../i18n/local';
import { TYPE, WEIGHT, TONES } from '../../lib/src/theme';
import { TRANSLATIONS } from '../../lib/src/i18n/translations';
import { defaultFontSizeForProfile, type FontSizeOption } from '../../data/settings';
import { getPrivacyPolicy } from '../../data/privacyPolicy';
import { CARD_SHADOW, UI } from '../../styles/ui';
import { PHYSICAL_INDICATORS, CONDITION_CATEGORIES } from '../../lib/src/data/conditions';
import { DEFAULT_PROFILE_ID, getAllLearnerProfiles } from '../../lib/src/data/learnerProfiles';
import { profileDisplayName, categoryName } from '../../lib/src/data/bilingualContent';
import { conditionName as localizedConditionName } from '../../lib/src/data/bilingual';
import type { AnalysisMode } from '../../lib/src/types';

type StepId = 'intro' | 'profile' | 'conditions' | 'how' | 'mode' | 'privacy';

/**
 * 固定 6 步（intro → profile → conditions → how → mode → privacy）。
 * 參數保留是為了呼叫端簽名穩定（日後若需依身分分支不必改呼叫點）。
 */
function buildSteps(_profileId: string | null): StepId[] {
  const base: StepId[] = ['intro', 'profile', 'conditions'];
  const tail: StepId[] = ['mode', 'privacy'];
  return [...base, 'how', ...tail];
}

const MODES: AnalysisMode[] = ['cloud_image', 'cloud_text', 'local_only'];

const MODE_LABEL: Record<AnalysisMode, LocalKey> = {
  cloud_image: 'modeImageLabel',
  cloud_text: 'modeTextOnly',
  local_only: 'modeLocalLabel',
};

const MODE_NOTE: Record<AnalysisMode, LocalKey> = {
  cloud_image: 'modeImageNote',
  cloud_text: 'modeTextOnlyNote',
  local_only: 'modeLocalNote',
};

const FEAT_ITEMS: Array<{ n: number; titleKey: LocalKey; bodyKey: LocalKey }> = [
  { n: 1, titleKey: 'feat1Title', bodyKey: 'feat1Body' },
  { n: 2, titleKey: 'feat2Title', bodyKey: 'feat2Body' },
  { n: 3, titleKey: 'feat3Title', bodyKey: 'feat3Body' },
  { n: 4, titleKey: 'feat4Title', bodyKey: 'feat4Body' },
  { n: 5, titleKey: 'feat5Title', bodyKey: 'feat5Body' },
  { n: 6, titleKey: 'feat6Title', bodyKey: 'feat6Body' },
];

const HOW_ITEMS: Array<{ titleKey: LocalKey; bodyKey: LocalKey; icon: IconName; tone: string }> = [
  { titleKey: 'how1Title', bodyKey: 'how1Body', icon: 'file-text', tone: '#1e40af' },
  { titleKey: 'how2Title', bodyKey: 'how2Body', icon: 'shield-check', tone: '#047857' },
  { titleKey: 'how3Title', bodyKey: 'how3Body', icon: 'wifi-off', tone: '#b45309' },
];

export default function OnboardingPage() {
  const { t, language, setLanguage } = useI18n();
  const { completeOnboarding } = useApp();

  const [languageChosen, setLanguageChosen] = useState(false);
  const [step, setStep] = useState(0);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [conditionIds, setConditionIds] = useState<string[]>([]);
  const [customCondition, setCustomCondition] = useState('');
  const [analysisMode, setAnalysisMode] = useState<AnalysisMode>('cloud_text');
  const [agreed, setAgreed] = useState(false);
  const [showAgreeWarning, setShowAgreeWarning] = useState(false);
  const [showProfileWarning, setShowProfileWarning] = useState(false);
  const [errorPulse, setErrorPulse] = useState(0);
  const [enterAnim, setEnterAnim] = useState<{ dir: PageTransitionDirection; seq: number }>(() => ({
    dir: consumePageEnterDirection('forward'),
    seq: 0,
  }));
  const [leaveDir, setLeaveDir] = useState<PageTransitionDirection | null>(null);
  const currentPathRef = useRef(getCurrentRoutePath());
  const wasHiddenRef = useRef(false);
  const leaveResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearLeaveResetTimer = () => {
    if (leaveResetTimerRef.current !== null) {
      clearTimeout(leaveResetTimerRef.current);
      leaveResetTimerRef.current = null;
    }
  };

  useEffect(() => {
    const unsubscribe = subscribePageTransition((ev) => {
      if (wasHiddenRef.current) return;
      if (ev.fromRoute && currentPathRef.current && ev.fromRoute !== currentPathRef.current) {
        return;
      }
      clearLeaveResetTimer();
      setLeaveDir(ev.direction);
      leaveResetTimerRef.current = setTimeout(() => {
        leaveResetTimerRef.current = null;
        setLeaveDir(null);
      }, 380);
    });
    return () => {
      unsubscribe();
      clearLeaveResetTimer();
    };
  }, []);

  useDidShow(() => {
    clearLeaveResetTimer();
    setLeaveDir(null);
    const nextPath = getCurrentRoutePath();
    if (nextPath) currentPathRef.current = nextPath;
    if (wasHiddenRef.current) {
      wasHiddenRef.current = false;
      const dir = consumePageEnterDirection('back');
      setEnterAnim((prev) => ({ dir, seq: prev.seq + 1 }));
    }
  });

  useDidHide(() => {
    clearLeaveResetTimer();
    wasHiddenRef.current = true;
    setLeaveDir(null);
  });

  /** 實測展開全部病症時該頁高 1996px／640px＝3.1 個螢幕，預設收起 */
  const [showAllConditions, setShowAllConditions] = useState(false);

  /** 依年齡排序，與上游選單一致 */
  const profiles = getAllLearnerProfiles();

  const steps = useMemo(() => buildSteps(profileId), [profileId]);
  const current = Math.min(step, steps.length - 1);
  const stepId = steps[current];
  const isLast = current === steps.length - 1;
  const onboardingFontSize: FontSizeOption =
    !languageChosen || stepId === 'intro' ? 'normal' : defaultFontSizeForProfile(profileId);

  const hasOther = conditionIds.includes('other');
  const toggleCondition = (id: string) => {
    setConditionIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const next = () => {
    if (stepId === 'profile' && !profileId) {
      setShowProfileWarning(true);
      setErrorPulse((n) => n + 1);
      revealValidationTarget({
        selector: '#onboard-profile-error',
        message: pick(language, 'onboardProfileRequired'),
      });
      return;
    }
    if (isLast) {
      if (!agreed) {
        setShowAgreeWarning(true);
        setErrorPulse((n) => n + 1);
        revealValidationTarget({
          selector: '#onboard-agree-box',
          message: t('legal.agreeRequired'),
          offsetTop: -120,
        });
        return;
      }
      completeOnboarding({
        profileId: profileId || DEFAULT_PROFILE_ID,
        analysisMode,
        conditionIds,
        customCondition,
      });
      navigateToHome({ forceReLaunch: true });
      return;
    }
    setEnterAnim((prev) => ({ dir: 'forward', seq: prev.seq + 1 }));
    setStep((s) => Math.min(s + 1, steps.length - 1));
  };

  const back = () => {
    if (current === 0) return;
    setShowProfileWarning(false);
    setShowAgreeWarning(false);
    setEnterAnim((prev) => ({ dir: 'back', seq: prev.seq + 1 }));
    setStep((s) => Math.max(s - 1, 0));
  };

  const animSlot = enterAnim.seq % 2 === 0 ? 'a' : 'b';
  const pageAnimClass = leaveDir
    ? leaveDir === 'back'
      ? 'lb-page-leave-back'
      : 'lb-page-leave-fwd'
    : enterAnim.dir === 'back'
      ? `lb-page-enter-back-${animSlot}`
      : `lb-page-enter-fwd-${animSlot}`;
  const footerAnimClass = leaveDir ? 'lb-footer-leave' : `lb-footer-enter-${animSlot}`;

  // ══ 語言未選：先擋在這裡（中英文對照，字體固定為中 normal） ═══════════════════
  if (!languageChosen) {
    const zhDict = TRANSLATIONS['zh-TW'];
    const enDict = TRANSLATIONS['en'];
    const langOptions = [
      {
        lang: 'zh-TW' as const,
        primary: '繁體中文',
        secondary: 'Traditional Chinese',
      },
      {
        lang: 'en' as const,
        primary: 'English',
        secondary: '英文',
      },
    ];

    return (
      <View className={`min-h-screen bg-[#F7F5F0] flex flex-col justify-center p-[20px] gap-[24px] ${pageAnimClass} lb-font-${onboardingFontSize}`}>
        <View className="flex flex-col items-center gap-[10px]">
          <View className="w-[88px] h-[88px] rounded-full bg-[#185FA5] flex items-center justify-center">
            <Icon name="sparkles" size={44} style={{ color: '#ffffff' }} />
          </View>
          <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-slate-950 text-center`}>
            {zhDict['app.nameZh']} · {enDict['app.name']}
          </Text>
          <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600 text-center leading-snug`}>
            {zhDict['app.tagline']}
          </Text>
          <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-500 text-center leading-snug`}>
            {enDict['app.tagline']}
          </Text>
        </View>

        <View className="flex flex-col gap-[12px]">
          <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-slate-900 text-center`}>
            選擇語言 / Choose Language
          </Text>
          {langOptions.map((opt) => (
            <View
              key={opt.lang}
              className="min-h-[72px] rounded-[16px] border-[2px] border-slate-300 bg-white px-[16px] py-[12px] flex flex-col items-center justify-center gap-[2px]"
              hoverClass="lb-press"
              onClick={() => {
                setLanguage(opt.lang);
                setEnterAnim((prev) => ({ dir: 'forward', seq: prev.seq + 1 }));
                setLanguageChosen(true);
              }}
            >
              <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-slate-900`}>
                {opt.primary}
              </Text>
              <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-500`}>
                {opt.secondary}
              </Text>
            </View>
          ))}
        </View>
      </View>
    );
  }

  return (
    <View className={`min-h-screen w-full overflow-x-hidden bg-[#F7F5F0] flex flex-col lb-font-${onboardingFontSize}`}>
      {/* ══ 進度條 ═══════════════════════════════════════════════ */}
      <View className="w-full max-w-[760px] mx-auto px-[16px] pt-[16px] pb-[8px] flex flex-col gap-[6px]">
        <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-500`}>
          {t('onboard.stepOf', { n: current + 1, total: steps.length })}
        </Text>
        <View className="w-full h-[8px] rounded-full bg-slate-300 overflow-hidden">
          <View
            className="h-[8px] rounded-full bg-[#185FA5]"
            style={{ width: `${Math.round(((current + 1) / steps.length) * 100)}%` }}
          />
        </View>
      </View>

      {/* ══ 內容 ═════════════════════════════════════════════════ */}
      <View
        key={stepId}
        className={`w-full max-w-[760px] mx-auto flex-1 flex flex-col p-[16px] gap-[16px] ${pageAnimClass}`}
        style={{ paddingBottom: 'calc(112px + env(safe-area-inset-bottom))' }}
      >
        {/* ── intro ─────────────────────────────────────────── */}
        {stepId === 'intro' ? (
          <>
            <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-slate-950`}>
              {pick(language, 'introTitle')}
            </Text>
            <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-700 leading-relaxed`}>
              {pick(language, 'introBody')}
            </Text>

            <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-slate-900`}>
              {pick(language, 'featListTitle')}
            </Text>
            {/*
             * 只列這個版本真的做得到的 4 條。
             * 上游是 6 條，多出來的第 4 條（食育學堂）與第 5 條（健康問答）
             * 在本地沒有對應頁面，列出來就是承諾一個點不進去的功能。
             * 文案與理由見 `src/i18n/local.ts` 的 introTitle 區塊註解。
             */}
            {FEAT_ITEMS.map(({ n, titleKey, bodyKey }) => (
              <View key={n} className="bg-white rounded-[16px] border-[1.5px] border-slate-300 p-[14px] flex flex-row gap-[10px]">
                <View className="w-[32px] h-[32px] rounded-full bg-[#E6F1FB] border-[2px] border-[#185FA5] flex items-center justify-center shrink-0">
                  <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#042C53]`}>{n}</Text>
                </View>
                <View className="flex flex-col gap-[2px] flex-1">
                  <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-950`}>
                    {pick(language, titleKey)}
                  </Text>
                  <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600 leading-snug`}>
                    {pick(language, bodyKey)}
                  </Text>
                </View>
              </View>
            ))}
          </>
        ) : null}

        {/* ── profile ───────────────────────────────────────── */}
        {stepId === 'profile' ? (
          <>
            <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-slate-950`}>
              {t('onboard.identityTitle')}
            </Text>
            <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-700 leading-relaxed`}>
              {t('onboard.identityBody')}
            </Text>
            <ValidationBanner
              id="onboard-profile-error"
              message={showProfileWarning && !profileId ? pick(language, 'onboardProfileRequired') : ''}
              pulseKey={errorPulse}
            />
            {profiles.map((p) => {
              const active = profileId === p.id;
              return (
                <View
                  key={p.id}
                  className={`min-h-[64px] rounded-[16px] border-[2px] px-[14px] py-[10px] flex flex-row items-center gap-[10px] ${active ? 'border-[#185FA5] bg-[#E6F1FB]' : 'border-slate-300 bg-white'}`}
                  onClick={() => {
                    setProfileId(p.id);
                    setShowProfileWarning(false);
                  }}
                >
                  <Text className="text-[24px]">{p.emoji}</Text>
                  <Text className={`${TYPE.emphasis} ${WEIGHT.strong} flex-1 ${active ? 'text-[#042C53]' : 'text-slate-950'}`}>
                    {profileDisplayName(p.id, p.name, language)}
                  </Text>
                  {active ? <Icon name="check-circle-2" size={26} style={{ color: '#185FA5' }} /> : null}
                </View>
              );
            })}
          </>
        ) : null}

        {/* ── conditions ────────────────────────────────────── */}
        {stepId === 'conditions' ? (
          <>
            <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-slate-950`}>
              {t('onboard.conditionsTitle')}
            </Text>
            <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-700 leading-relaxed`}>
              {t('onboard.conditionsBody')}
            </Text>

            {/*
              先前兩類（心血管、血糖代謝）直接展開，其餘收起。
              收起的原因是實測：全部展開讓這頁變成 3.1 個螢幕高，
              長者要滑很久才看得到「下一步」。
            */}
            {CONDITION_CATEGORIES.filter((c) => c.id === 'cardio' || c.id === 'metabolic').map((cat) => (
              <View key={cat.id} className="bg-white rounded-[16px] border-[2px] border-slate-300 p-[14px] flex flex-col gap-[10px]">
                <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-slate-950`}>
                  {cat.icon} {categoryName(cat.id, cat.name, language)}
                </Text>
                <View className="flex flex-row flex-wrap gap-[8px]">
                  {PHYSICAL_INDICATORS.filter((c) => c.category === cat.id).map((c) => {
                    const active = conditionIds.includes(c.id);
                    return (
                      <View
                        key={c.id}
                        className={`min-h-[52px] px-[14px] rounded-full border-[2px] flex items-center justify-center ${active ? 'bg-[#185FA5] border-[#0C447C]' : 'bg-slate-50 border-slate-300'}`}
                        onClick={() => toggleCondition(c.id)}
                      >
                        <Text className={`${TYPE.body} ${WEIGHT.strong} ${active ? 'text-white' : 'text-slate-700'}`}>
                          {localizedConditionName(c.id, c.name, language)}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            ))}

            {showAllConditions
              ? CONDITION_CATEGORIES.filter(
                  (c) => c.id !== 'all' && c.id !== 'other' && c.id !== 'cardio' && c.id !== 'metabolic',
                ).map((cat) => (
                  <View key={cat.id} className="bg-white rounded-[16px] border-[2px] border-slate-300 p-[14px] flex flex-col gap-[10px]">
                    <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-slate-950`}>
                      {cat.icon} {cat.name}
                    </Text>
                    <View className="flex flex-row flex-wrap gap-[8px]">
                      {PHYSICAL_INDICATORS.filter((c) => c.category === cat.id).map((c) => {
                        const active = conditionIds.includes(c.id);
                        return (
                          <View
                            key={c.id}
                            className={`min-h-[52px] px-[14px] rounded-full border-[2px] flex items-center justify-center ${active ? 'bg-[#185FA5] border-[#0C447C]' : 'bg-slate-50 border-slate-300'}`}
                            onClick={() => toggleCondition(c.id)}
                          >
                            <Text className={`${TYPE.body} ${WEIGHT.strong} ${active ? 'text-white' : 'text-slate-700'}`}>
                              {localizedConditionName(c.id, c.name, language)}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  </View>
                ))
              : null}

            <View
              className="min-h-[56px] rounded-[12px] border-[2px] border-dashed border-slate-400 flex items-center justify-center"
              onClick={() => setShowAllConditions((v) => !v)}
            >
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-700`}>
                {/*
                  * ⚠️ 不用上游的 `onboard.conditionsMore` / `common.close`：
                  *    前者是一句說明（「請選上面的其他」），不是展開指令，
                  *    而且它指的方向是錯的（「其他」chip 在下面）；後者是
                  *    「關閉選單」，這裡不是選單。改用 src/i18n/local.ts 的
                  *    conditionsToggleLabel()，收合／展開各自有正確的動作詞。
                  */}
                {conditionsToggleLabel(language, showAllConditions)}
              </Text>
            </View>

            {/* 自填 */}
            <View className="bg-white rounded-[16px] border-[2px] border-slate-300 p-[14px] flex flex-col gap-[10px]">
              <View
                className={`min-h-[52px] px-[14px] rounded-full border-[2px] flex items-center justify-center self-start ${hasOther ? 'bg-[#185FA5] border-[#0C447C]' : 'bg-slate-50 border-slate-300'}`}
                onClick={() => toggleCondition('other')}
              >
                <Text className={`${TYPE.body} ${WEIGHT.strong} ${hasOther ? 'text-white' : 'text-slate-700'}`}>
                  ➕ {t('onboard.conditionsOther')}
                </Text>
              </View>
              {hasOther ? (
                <Textarea
                  className={`box-border w-full max-w-full min-w-0 ${TYPE.body} ${WEIGHT.normal} text-slate-900 bg-slate-50 border-[2px] border-slate-300 rounded-[12px] p-[12px]`}
                  style={{ minHeight: '120px', boxSizing: 'border-box' }}
                  placeholder={customConditionPlaceholder(language)}
                  placeholderClass="text-[16px] text-slate-400"
                  maxlength={-1}
                  disableDefaultPadding
                  value={customCondition}
                  onInput={(e) => setCustomCondition(e.detail.value)}
                />
              ) : null}
            </View>
          </>
        ) : null}

        {/* ── how ───────────────────────────────────────────── */}
        {stepId === 'how' ? (
          <>
            <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-slate-950`}>
              {t('onboard.howTitle')}
            </Text>
            {HOW_ITEMS.map(({ titleKey, bodyKey, icon, tone }) => (
              <View key={titleKey} className="bg-white rounded-[16px] border-[2px] border-slate-300 p-[16px] flex flex-row gap-[12px]">
                <Icon name={icon} size={28} style={{ color: tone }} />
                <View className="flex flex-col gap-[3px] flex-1">
                  <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-slate-950`}>
                    {pick(language, titleKey)}
                  </Text>
                  <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-800 leading-relaxed`}>
                    {pick(language, bodyKey)}
                  </Text>
                </View>
              </View>
            ))}
          </>
        ) : null}

        {/* ── mode ──────────────────────────────────────────── */}
        {stepId === 'mode' ? (
          <>
            <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-slate-950`}>
              {t('mode.currentLabel')}
            </Text>
            {MODES.map((m) => {
              const active = analysisMode === m;
              return (
                <View
                  key={m}
                  className={`rounded-[16px] border-[2px] p-[14px] flex flex-col gap-[6px] ${active ? 'border-[#185FA5] bg-[#E6F1FB]' : 'border-slate-300 bg-white'}`}
                  onClick={() => setAnalysisMode(m)}
                >
                  <View className="flex flex-row items-center gap-[8px]">
                    {active ? (
                      <Icon name="check-circle-2" size={26} style={{ color: '#185FA5' }} />
                    ) : (
                      <View className="w-[26px] h-[26px] rounded-full border-[2px] border-slate-400" />
                    )}
                    <Text className={`${TYPE.emphasis} ${WEIGHT.strong} ${active ? 'text-[#042C53]' : 'text-slate-900'}`}>
                      {pick(language, MODE_LABEL[m])}
                    </Text>
                  </View>
                  <Text className={`${TYPE.body} ${WEIGHT.normal} leading-snug ${active ? 'text-[#0C447C]' : 'text-slate-600'}`}>
                    {pick(language, MODE_NOTE[m])}
                  </Text>
                </View>
              );
            })}
            <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-500 leading-snug`}>
              {t('mode.changeLater')}
            </Text>
          </>
        ) : null}

        {/* ── privacy ───────────────────────────────────────── */}
        {stepId === 'privacy' ? (
          <>
            <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-[#1C2421]`}>
              {t('onboard.privacyTitle')}
            </Text>
            {(() => {
              const policy = getPrivacyPolicy(language);
              return (
                <>
                  <View
                    className="rounded-[18px] border p-[16px] flex flex-col gap-[10px]"
                    style={{ backgroundColor: TONES.safe.bg, borderColor: TONES.safe.border }}
                  >
                    <View className="flex flex-row items-center justify-between gap-[8px]">
                      <Text className={`${TYPE.emphasis} ${WEIGHT.strong}`} style={{ color: TONES.safe.text }}>
                        {t('onboard.privacyPromiseTitle')}
                      </Text>
                      <Text className="text-[12px] font-bold px-[8px] py-[2px] rounded-full bg-white/75" style={{ color: TONES.safe.text }}>
                        {policy.version}
                      </Text>
                    </View>
                    {policy.summaryPoints.map((pt, idx) => (
                      <Text key={idx} className={`${TYPE.body} ${WEIGHT.normal} leading-relaxed`} style={{ color: TONES.safe.textMuted }}>
                        • {pt}
                      </Text>
                    ))}
                  </View>

                  <View
                    className={UI.btnSecondary}
                    style={CARD_SHADOW}
                    hoverClass="lb-press"
                    onClick={() => navigateToPage('/subpackages/privacy/index')}
                  >
                    <Icon name="file-text" size={18} style={{ color: '#15528C' }} />
                    <Text className="text-[15px] font-bold text-[#15528C]">
                      {pick(language, 'onboardPrivacyReadBtn', { v: policy.version })}
                    </Text>
                  </View>
                </>
              );
            })()}

            <View
              id="onboard-agree-box"
              className={`flex flex-row items-start gap-[10px] min-h-[56px] rounded-[14px] p-[12px] ${
                showAgreeWarning && !agreed
                  ? 'bg-[#FDF1F1] border-[2px] border-[#A32D2D]'
                  : 'bg-white border border-[#E5E0D5]'
              }`}
              style={CARD_SHADOW}
              onClick={() => {
                setAgreed((v) => !v);
                setShowAgreeWarning(false);
              }}
            >
              <View
                className={`w-[30px] h-[30px] rounded-[8px] border-[2px] flex items-center justify-center shrink-0 ${agreed ? 'bg-[#15528C] border-[#15528C]' : 'bg-white border-slate-400'}`}
              >
                {agreed ? <Icon name="check" size={20} style={{ color: '#ffffff' }} /> : null}
              </View>
              <Text className={`${TYPE.body} ${WEIGHT.normal} text-[#1C2421] leading-snug flex-1`}>
                {pick(language, 'onboardPrivacyAgreeText', { v: getPrivacyPolicy(language).version })}
              </Text>
            </View>

            <ValidationBanner
              id="onboard-agree-error"
              message={showAgreeWarning && !agreed ? t('legal.agreeRequired') : ''}
              pulseKey={errorPulse}
            />
          </>
        ) : null}
      </View>

      {/* ══ 底部按鈕 ═════════════════════════════════════════════ */}
      <View
        className={`fixed bottom-0 left-0 right-0 z-30 w-full p-[8px] bg-white border-t-4 border-blue-900 flex flex-row gap-[8px] ${footerAnimClass}`}
        style={{ paddingBottom: 'calc(8px + env(safe-area-inset-bottom))' }}
      >
        {current > 0 ? (
          <View
            className="shrink-0 min-h-[72px] px-[16px] rounded-2xl bg-white border-4 border-blue-900 flex items-center justify-center"
            onClick={back}
          >
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-blue-950`}>{t('onboard.back')}</Text>
          </View>
        ) : null}

        <View
          className="flex-1 min-h-[72px] rounded-2xl bg-blue-900 border-4 border-blue-700 flex items-center justify-center"
          onClick={next}
        >
          <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-white`}>
            {isLast ? t('onboard.start') : t('onboard.next')}
          </Text>
        </View>
      </View>
    </View>
  );
}
