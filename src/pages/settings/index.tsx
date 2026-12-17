/**
 * 設定頁 —— 慢性病勾選、身分切換、分析方式、字體大小、語言、清除資料。
 * 所有設定欄目預設全部收起，點擊標題展開、再次點擊收起。
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Slider, Text, Textarea, View } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../platform/i18n';
import { navigateSmooth, navigateToPage } from '../../platform/navigation';
import { useApp } from '../../store/AppStore';
import { pick, customConditionPlaceholder, type LocalKey } from '../../i18n/local';
import { speakText, stopSpeech } from '../../services/tts';
import { getPrivacyPolicy } from '../../data/privacyPolicy';
import { CARD_SHADOW, UI } from '../../styles/ui';
import { TYPE, WEIGHT } from '../../lib/src/theme';
import { PHYSICAL_INDICATORS, CONDITION_CATEGORIES } from '../../lib/src/data/conditions';
import { getAllLearnerProfiles, getLearnerProfile } from '../../lib/src/data/learnerProfiles';
import {
  conditionName as localizedConditionName,
  profileDisplayName,
  categoryName,
} from '../../i18n/bilingual';
import type { AnalysisMode } from '../../lib/src/types';
import type { FontSizeOption } from '../../data/settings';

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

type SectionKey = 'profile' | 'conditions' | 'mode' | 'fontSize' | 'volume' | 'language' | 'legal';

function conditionsByCategory(category: string) {
  return PHYSICAL_INDICATORS.filter((c) => c.category === category);
}

function CollapsibleSection({
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <View className={UI.card} style={CARD_SHADOW}>
      <View
        className="w-full flex flex-row items-center justify-between gap-[10px]"
        hoverClass="lb-press"
        hoverStayTime={100}
        onClick={onToggle}
      >
        <View className="flex flex-col gap-[2px] flex-1 min-w-0">
          <Text className={`${TYPE.title} ${WEIGHT.strong} text-[#1C2421]`}>{title}</Text>
          {!open ? (
            <Text className={`block ${TYPE.body} ${WEIGHT.normal} text-[#5C6661] truncate`}>
              {summary}
            </Text>
          ) : null}
        </View>
        <Icon
          name={open ? 'chevron-up' : 'chevron-down'}
          size={22}
          style={{ color: '#5C6661' }}
        />
      </View>
      {open ? <View className="flex flex-col gap-[12px] pt-[6px] border-t border-[#E5E0D5]">{children}</View> : null}
    </View>
  );
}

export default function SettingsPage() {
  const { t, l, language, setLanguage } = useI18n();
  const {
    settings,
    setConditions,
    setCustomCondition,
    setProfileId,
    setAnalysisMode,
    setFontSize,
    setVoiceVolume,
    clearAllData,
  } = useApp();

  const [speakingTest, setSpeakingTest] = useState(false);

  const [openMap, setOpenMap] = useState<Record<SectionKey, boolean>>({
    profile: false,
    conditions: false,
    mode: false,
    fontSize: false,
    volume: false,
    language: false,
    legal: false,
  });

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  const toggleSection = (key: SectionKey) => {
    setOpenMap((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const selected = settings.selectedConditions;
  const hasOther = selected.includes('other');
  const profile = getLearnerProfile(settings.profileId);
  const profiles = useMemo(() => getAllLearnerProfiles(), []);
  const policy = useMemo(() => getPrivacyPolicy(language), [language]);

  const toggleCondition = (id: string) => {
    setConditions(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  };

  const onClear = async () => {
    const res = await Taro.showModal({
      title: pick(language, 'settingsClear'),
      content: pick(language, 'settingsClearConfirm'),
      confirmText: pick(language, 'confirm'),
      cancelText: pick(language, 'cancel'),
      confirmColor: '#A32D2D',
    });
    if (!res.confirm) return;
    clearAllData();
    Taro.showToast({ title: pick(language, 'done'), icon: 'success' });
    setTimeout(() => navigateSmooth('/pages/onboarding/index', { mode: 'relaunch' }), 350);
  };

  const fontLabelKey: Record<FontSizeOption, 'settings.fontSize.small' | 'settings.fontSize.normal' | 'settings.fontSize.large'> = {
    small: 'settings.fontSize.small',
    normal: 'settings.fontSize.normal',
    large: 'settings.fontSize.large',
  };

  const conditionCount = selected.filter((x) => x !== 'other').length + (hasOther && settings.customCondition.trim() ? 1 : 0);

  return (
    <Page>
      <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-slate-950`}>
        {t('settings.title')}
      </Text>

      {/* ══ 身分 ═════════════════════════════════════════════════ */}
      <CollapsibleSection
        title={l('settingsProfileTitle')}
        summary={`${profile.emoji} ${profileDisplayName(profile.id, profile.name, language)}`}
        open={openMap.profile}
        onToggle={() => toggleSection('profile')}
      >
        <View className="flex flex-col gap-[8px]">
          {profiles.map((p) => {
            const active = p.id === profile.id;
            return (
              <View
                key={p.id}
                className={`min-h-[58px] rounded-[12px] border-[2px] px-[14px] py-[8px] flex flex-row items-center gap-[10px] ${active ? 'border-[#185FA5] bg-[#E6F1FB]' : 'border-slate-300 bg-slate-50'}`}
                onClick={() => setProfileId(p.id)}
              >
                <Text className="text-[20px] shrink-0">{p.emoji}</Text>
                <Text className={`${TYPE.emphasis} ${WEIGHT.strong} flex-1 min-w-0 leading-snug ${active ? 'text-[#042C53]' : 'text-slate-900'}`}>
                  {profileDisplayName(p.id, p.name, language)}
                </Text>
                {p.id === 'fitness' ? (
                  <Text
                    className={`text-[12px] font-bold leading-tight text-right px-[8px] py-[3px] rounded-[8px] shrink-0 max-w-[46%] ${
                      active
                        ? 'bg-white/80 text-[#0C447C] border border-[#93C5FD]'
                        : 'bg-[#EDF4FB] text-[#15528C] border border-[#BFD6EE]'
                    }`}
                  >
                    {l('profileFitnessSpecialHint')}
                  </Text>
                ) : null}
                {active ? <Icon name="check" size={26} style={{ color: '#185FA5' }} /> : null}
              </View>
            );
          })}
        </View>
      </CollapsibleSection>

      {/* ══ 慢性病與過敏原 ═══════════════════════════════════════ */}
      <CollapsibleSection
        title={t('settings.conditions.title')}
        summary={
          conditionCount > 0
            ? t('settings.selectedCount', { n: conditionCount })
            : t('settings.notSet')
        }
        open={openMap.conditions}
        onToggle={() => toggleSection('conditions')}
      >
        {CONDITION_CATEGORIES.filter((cat) => cat.id !== 'all' && cat.id !== 'other').map((cat) => {
          const items = conditionsByCategory(cat.id);
          if (items.length === 0) return null;
          return (
            <View key={cat.id} className="flex flex-col gap-[6px]">
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-500`}>
                {cat.icon} {categoryName(cat.id, cat.name, language)}
              </Text>
              <View className="flex flex-row flex-wrap gap-[8px]">
                {items.map((c) => {
                  const active = selected.includes(c.id);
                  return (
                    <View
                      key={c.id}
                      className={`max-w-full min-h-[48px] px-[14px] py-[8px] rounded-[18px] border-[2px] flex items-center justify-center ${active ? 'bg-[#185FA5] border-[#0C447C]' : 'bg-slate-50 border-slate-300'}`}
                      onClick={() => toggleCondition(c.id)}
                    >
                      <Text className={`${TYPE.body} ${WEIGHT.strong} text-center leading-snug ${active ? 'text-white' : 'text-slate-700'}`}>
                        {localizedConditionName(c.id, c.name, language)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })}

        {/* 其他（自填） */}
        <View className="flex flex-col gap-[8px] border-t border-slate-200 pt-[12px]">
          <View
            className={`max-w-full min-h-[48px] px-[14px] py-[8px] rounded-[18px] border-[2px] flex items-center justify-center self-start ${hasOther ? 'bg-[#185FA5] border-[#0C447C]' : 'bg-slate-50 border-slate-300'}`}
            onClick={() => toggleCondition('other')}
          >
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-center leading-snug ${hasOther ? 'text-white' : 'text-slate-700'}`}>
              ➕ {t('onboard.conditionsOther')}
            </Text>
          </View>
          {hasOther ? (
            <>
              <Textarea
                className={`box-border w-full max-w-full min-w-0 ${TYPE.body} ${WEIGHT.normal} text-slate-900 bg-slate-50 border-[2px] border-slate-300 rounded-[12px] p-[12px]`}
                style={{ minHeight: '120px', boxSizing: 'border-box' }}
                placeholder={customConditionPlaceholder(language)}
                placeholderClass="text-[16px] text-slate-400"
                maxlength={-1}
                disableDefaultPadding
                value={settings.customCondition}
                onInput={(e) => setCustomCondition(e.detail.value)}
              />
              <Text className={`${TYPE.body} ${WEIGHT.normal} text-amber-700 leading-snug`}>
                {t('onboard.conditionsOtherSelected', { n: selected.length })}
              </Text>
            </>
          ) : null}
        </View>
      </CollapsibleSection>

      {/* ══ 分析方式 ═════════════════════════════════════════════ */}
      <CollapsibleSection
        title={t('mode.currentLabel')}
        summary={pick(language, MODE_LABEL[settings.analysisMode])}
        open={openMap.mode}
        onToggle={() => toggleSection('mode')}
      >
        {MODES.map((m) => {
          const active = settings.analysisMode === m;
          return (
            <View
              key={m}
              className={`rounded-[12px] border-[2px] p-[14px] flex flex-col gap-[6px] ${active ? 'border-[#185FA5] bg-[#E6F1FB]' : 'border-slate-300 bg-slate-50'}`}
              onClick={() => setAnalysisMode(m)}
            >
              <View className="flex flex-row items-center gap-[8px]">
                {active ? (
                  <Icon name="check-circle-2" size={26} style={{ color: '#185FA5' }} />
                ) : (
                  <View className="w-[26px] h-[26px] rounded-full border-[2px] border-slate-400 shrink-0" />
                )}
                <Text className={`${TYPE.emphasis} ${WEIGHT.strong} flex-1 min-w-0 ${active ? 'text-[#042C53]' : 'text-slate-900'}`}>
                  {pick(language, MODE_LABEL[m])}
                </Text>
              </View>
              <Text className={`${TYPE.body} ${WEIGHT.normal} ${active ? 'text-[#0C447C]' : 'text-slate-600'} leading-snug`}>
                {pick(language, MODE_NOTE[m])}
              </Text>
            </View>
          );
        })}

        <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-500 leading-snug`}>
          {t('mode.changeLater')}
        </Text>
      </CollapsibleSection>

      {/* ══ 字體大小 ═════════════════════════════════════════════ */}
      <CollapsibleSection
        title={t('settings.fontSize.title')}
        summary={t(fontLabelKey[settings.fontSize])}
        open={openMap.fontSize}
        onToggle={() => toggleSection('fontSize')}
      >
        <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600 leading-snug`}>
          {t('settings.fontSize.desc')}
        </Text>
        <View className="flex flex-row gap-[10px]">
          {(
            [
              { id: 'small', key: 'settings.fontSize.small' },
              { id: 'normal', key: 'settings.fontSize.normal' },
              { id: 'large', key: 'settings.fontSize.large' },
            ] as Array<{ id: FontSizeOption; key: 'settings.fontSize.small' | 'settings.fontSize.normal' | 'settings.fontSize.large' }>
          ).map((opt) => {
            const active = settings.fontSize === opt.id;
            return (
              <View
                key={opt.id}
                className={`flex-1 min-w-0 min-h-[56px] px-[6px] py-[8px] rounded-[12px] border-[2px] flex items-center justify-center ${
                  active ? 'bg-[#185FA5] border-[#0C447C]' : 'bg-slate-50 border-slate-300'
                }`}
                onClick={() => setFontSize(opt.id)}
              >
                <Text
                  className={`${TYPE.emphasis} ${WEIGHT.strong} text-center leading-tight ${
                    active ? 'text-white' : 'text-slate-700'
                  }`}
                >
                  {t(opt.key)}
                </Text>
              </View>
            );
          })}
        </View>
        <View className="rounded-[12px] bg-slate-50 border border-slate-200 p-[12px] flex flex-col gap-[4px]">
          <Text className="text-[14px] font-bold text-slate-500">
            {t('settings.fontSize.preview')}
          </Text>
          <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-900 leading-snug`}>
            {t('settings.fontSize.sample')}
          </Text>
        </View>
      </CollapsibleSection>

      {/* ══ 語音音量 ═════════════════════════════════════════════ */}
      <CollapsibleSection
        title={l('settingsVolumeTitle')}
        summary={
          settings.voiceVolume === 0
            ? l('settingsVolumeMuted')
            : `${settings.voiceVolume}%`
        }
        open={openMap.volume}
        onToggle={() => toggleSection('volume')}
      >
        <View className="flex flex-row items-center justify-between gap-[10px]">
          <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600 flex-1 min-w-0 leading-snug`}>
            {l('settingsVolumeLangHint')}
          </Text>
          <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-[#15528C] shrink-0`}>
            {settings.voiceVolume === 0 ? l('settingsVolumeMuted') : `${settings.voiceVolume}%`}
          </Text>
        </View>

        <View className="px-[2px]">
          <Slider
            min={0}
            max={100}
            step={1}
            value={settings.voiceVolume}
            activeColor="#185FA5"
            backgroundColor="#CBD5E1"
            blockSize={22}
            onChanging={(e) => setVoiceVolume(Number(e.detail.value))}
            onChange={(e) => setVoiceVolume(Number(e.detail.value))}
          />
        </View>

        <View className="flex flex-row items-center gap-[8px]">
          <View
            className="min-h-[44px] px-[14px] rounded-[12px] border border-slate-300 bg-slate-50 flex items-center justify-center shrink-0"
            hoverClass="lb-press"
            onClick={() => setVoiceVolume(settings.voiceVolume - 1)}
          >
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-800`}>-1%</Text>
          </View>
          <View
            className="min-h-[44px] px-[14px] rounded-[12px] border border-slate-300 bg-slate-50 flex items-center justify-center shrink-0"
            hoverClass="lb-press"
            onClick={() => setVoiceVolume(settings.voiceVolume + 1)}
          >
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-800`}>+1%</Text>
          </View>
          <View
            className={`flex-1 min-w-0 min-h-[44px] px-[12px] rounded-[12px] border flex flex-row items-center justify-center gap-[6px] ${
              speakingTest
                ? 'bg-[#15528C] border-[#15528C]'
                : 'bg-[#EDF4FB] border-[#BFD6EE]'
            }`}
            hoverClass="lb-press"
            onClick={() => {
              if (speakingTest) {
                stopSpeech();
                setSpeakingTest(false);
                return;
              }
              const started = speakText(l('settingsVolumeSample'), language, {
                volume: settings.voiceVolume,
                onStart: () => setSpeakingTest(true),
                onEnd: () => setSpeakingTest(false),
                onError: () => setSpeakingTest(false),
                onMuted: () => {
                  Taro.showToast({ title: l('settingsVolumeMutedToast'), icon: 'none' });
                },
              });
              if (!started) setSpeakingTest(false);
            }}
          >
            <Icon
              name={speakingTest ? 'volume-x' : 'volume-2'}
              size={18}
              style={{ color: speakingTest ? '#ffffff' : '#15528C' }}
            />
            <Text className={`${TYPE.body} ${WEIGHT.strong} ${speakingTest ? 'text-white' : 'text-[#15528C]'}`}>
              {speakingTest ? l('settingsVolumeStopBtn') : l('settingsVolumeTestBtn')}
            </Text>
          </View>
        </View>
      </CollapsibleSection>

      {/* ══ 介面語言 ═════════════════════════════════════════════ */}
      <CollapsibleSection
        title={t('settings.language.title')}
        summary={
          language === 'zh-TW'
            ? t('settings.language.zh')
            : language === 'pt'
              ? 'Português'
              : t('settings.language.en')
        }
        open={openMap.language}
        onToggle={() => toggleSection('language')}
      >
        <View className="flex flex-row gap-[8px]">
          {(['zh-TW', 'en', 'pt'] as const).map((lang) => {
            const active = language === lang;
            const label =
              lang === 'zh-TW'
                ? t('settings.language.zh')
                : lang === 'pt'
                  ? 'Português'
                  : t('settings.language.en');
            return (
              <View
                key={lang}
                className={`flex-1 min-w-0 min-h-[64px] px-[8px] py-[8px] rounded-[12px] border-[2px] flex items-center justify-center ${active ? 'bg-[#185FA5] border-[#0C447C]' : 'bg-slate-50 border-slate-300'}`}
                onClick={() => {
                  setSpeakingTest(false);
                  setLanguage(lang);
                }}
              >
                <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-center leading-tight ${active ? 'text-white' : 'text-slate-700'}`}>
                  {label}
                </Text>
              </View>
            );
          })}
        </View>
      </CollapsibleSection>

      {/* ══ 私隱條款與法律聲明 ═══════════════════════════════════ */}
      <CollapsibleSection
        title={l('settingsPrivacyTitle')}
        summary={`${policy.version} · ${policy.updatedAt}`}
        open={openMap.legal}
        onToggle={() => toggleSection('legal')}
      >
        <View className={`${UI.inset} flex flex-col gap-[6px]`}>
          {policy.summaryPoints.map((pt, idx) => (
            <Text key={idx} className={`${TYPE.body} ${WEIGHT.normal} text-[#3D4742] leading-snug`}>
              • {pt}
            </Text>
          ))}
          <Text className="text-[13px] font-bold text-[#5C6661] pt-[2px]">
            {l('privacyApplicableLaw')}
            {policy.jurisdictionLabel}
          </Text>
        </View>
        <View
          className={UI.btnSecondary}
          hoverClass="lb-press"
          onClick={() => navigateToPage('/subpackages/privacy/index')}
        >
          <Icon name="file-text" size={18} style={{ color: '#15528C' }} />
          <Text className="text-[15px] font-bold text-[#15528C] flex-1 min-w-0 leading-snug">
            {l('onboardPrivacyReadBtn', { v: policy.version })}
          </Text>
        </View>
      </CollapsibleSection>

      {/* ══ 清除資料 ═════════════════════════════════════════════ */}
      <View
        className="w-full min-h-[64px] px-[16px] py-[10px] rounded-[16px] border-[2px] border-[#A32D2D] bg-white flex flex-row items-center justify-center gap-[8px]"
        onClick={onClear}
      >
        <Icon name="trash-2" size={26} style={{ color: '#A32D2D' }} />
        <Text className={`${TYPE.emphasis} ${WEIGHT.strong}`} style={{ color: '#A32D2D' }}>
          {pick(language, 'settingsClear')}
        </Text>
      </View>
    </Page>
  );
}
