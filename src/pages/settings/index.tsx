/**
 * 設定頁 —— 慢性病勾選、身分切換、分析方式、語言、清除資料。
 *
 * 移植自上游 `SettingsSection.tsx`(137) + `AnalysisModePicker.tsx`(115)
 * + `ClearAllDataSection.tsx`(209) + `LearnerProfilePicker.tsx`(203)
 * 四支元件的可合併部分。
 *
 * 【為什麼合併成單頁】
 *   上游這四支都是「設定分頁裡的一張卡」，各自帶自己的標題與邊框。
 *   小程序沒有側邊選單，設定是從首頁點進來的**獨立頁面**，
 *   四張各自帶標題的卡疊在一起會有四個 `<h2>` 搶視覺焦點。
 *   改成一個頁面標題 + 分節標題。
 *
 * 【分析方式只留兩種】
 *   上游有三種（雲端辨識／只送文字／只在本機）。小程序的
 *   `cloud_image` 一定失敗（後端回 400 OCR_NOT_AVAILABLE），
 *   留著它只會讓使用者選到一個必然報錯的選項。
 *   **不顯示不等於偷偷改掉** —— 掃描頁與結果頁都會說明為什麼。
 */

import { Text, Textarea, View } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../platform/i18n';
import { useApp } from '../../store/AppStore';
import { pick, customConditionPlaceholder, profileSummary, type LocalKey } from '../../i18n/local';
import { TYPE, WEIGHT, TONES } from '../../lib/src/theme';
import { PHYSICAL_INDICATORS, CONDITION_CATEGORIES } from '../../lib/src/data/conditions';
import { getAllLearnerProfiles, getLearnerProfile } from '../../lib/src/data/learnerProfiles';
import { conditionName as localizedConditionName } from '../../lib/src/data/bilingual';
import { profileDisplayName } from '../../lib/src/data/bilingualContent';
import type { AnalysisMode } from '../../lib/src/types';

/** 小程序支援的兩種分析方式（順序＝顯示順序） */
type UsableMode = Exclude<AnalysisMode, 'cloud_image'>;
const MODES: UsableMode[] = ['cloud_text', 'local_only'];

/*
 * ⚠️ 不用上游的 `mode.cloudText` / `mode.cloudTextNote` / `mode.localOnlyNote`。
 *   那三個鍵描述的是「有 OCR 的版本」：手機把照片讀成文字、第一次要下載 6 MB 引擎。
 *   本版沒有照片辨識，規則引擎也直接打包在主程式碼裡，沒有任何下載行為。
 *   設定頁若照抄，使用者會以為自己漏了下載、或以為要開相機才有用。
 *   改用 src/i18n/local.ts 覆寫的 modeTextOnly / modeLocal*（與引導頁同一套文案）。
 */
const MODE_LABEL: Record<UsableMode, LocalKey> = {
  cloud_text: 'modeTextOnly',
  local_only: 'modeLocalLabel',
};

const MODE_NOTE: Record<UsableMode, LocalKey> = {
  cloud_text: 'modeTextOnlyNote',
  local_only: 'modeLocalNote',
};

/** 分類 → 該類的病症。`all` 與 `other` 不在此表（前者是全部、後者是自填） */
function conditionsByCategory(category: string) {
  return PHYSICAL_INDICATORS.filter((c) => c.category === category);
}

export default function SettingsPage() {
  const { t, language, setLanguage } = useI18n();
  const { settings, setConditions, setCustomCondition, setProfileId, setAnalysisMode, clearAllData } =
    useApp();

  const selected = settings.selectedConditions;
  const hasOther = selected.includes('other');
  const profile = getLearnerProfile(settings.profileId);
  /** 依年齡排序（長者→兒童→青少年→學生→青年→健身→…），與上游選單一致 */
  const profiles = getAllLearnerProfiles();

  const toggleCondition = (id: string) => {
    setConditions(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  };

  const onClear = async () => {
    const res = await Taro.showModal({
      title: pick(language, 'settingsClear'),
      content: pick(language, 'settingsClearConfirm'),
      // ⚠️ 同 history 頁：confirm / cancel / done 只在 local DICT 裡，
      //    用 `t()` 會顯示字面鍵名。
      confirmText: pick(language, 'confirm'),
      cancelText: pick(language, 'cancel'),
      confirmColor: '#A32D2D',
    });
    if (!res.confirm) return;
    clearAllData();
    Taro.showToast({ title: pick(language, 'done'), icon: 'success' });
    // 引導狀態被重置，回首頁會自動帶去引導頁
    setTimeout(() => Taro.reLaunch({ url: '/pages/index/index' }), 600);
  };

  return (
    <Page>
      <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-slate-950`}>
        {t('settings.title')}
      </Text>

      {/* ══ 身分 ═════════════════════════════════════════════════ */}
      <View className="bg-white rounded-[16px] border-[1.5px] border-slate-300 p-[16px] flex flex-col gap-[12px]">
        <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>
          {t('settings.profile.title')}
        </Text>
        <View className="flex flex-col gap-[8px]">
          {profiles.map((p) => {
            const active = p.id === profile.id;
            return (
              <View
                key={p.id}
                className={`min-h-[64px] rounded-[12px] border-[2px] px-[14px] flex flex-row items-center gap-[10px] ${active ? 'border-[#185FA5] bg-[#E6F1FB]' : 'border-slate-300 bg-slate-50'}`}
                onClick={() => setProfileId(p.id)}
              >
                <Text className="text-[20px]">{p.emoji}</Text>
                <View className="flex flex-col gap-[2px] flex-1">
                  <Text className={`${TYPE.body} ${WEIGHT.strong} ${active ? 'text-[#042C53]' : 'text-slate-900'}`}>
                    {profileDisplayName(p.id, p.name, language)}
                  </Text>
                  <Text className={`${TYPE.body} ${WEIGHT.normal} ${active ? 'text-[#0C447C]' : 'text-slate-500'} leading-snug`}>
                    {profileSummary(language, p.id, p.focusSummary)}
                  </Text>
                </View>
                {active ? <Icon name="check" size={26} style={{ color: '#185FA5' }} /> : null}
              </View>
            );
          })}
        </View>
      </View>

      {/* ══ 慢性病與過敏原 ═══════════════════════════════════════ */}
      <View className="bg-white rounded-[16px] border-[1.5px] border-slate-300 p-[16px] flex flex-col gap-[12px]">
        <View className="flex flex-row items-center justify-between gap-[8px]">
          <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>
            {t('settings.conditions.title')}
          </Text>
          <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-500 shrink-0`}>
            {selected.filter((x) => x !== 'other').length}/{PHYSICAL_INDICATORS.length}
          </Text>
        </View>

        {CONDITION_CATEGORIES.filter((cat) => cat.id !== 'all' && cat.id !== 'other').map((cat) => {
          const items = conditionsByCategory(cat.id);
          if (items.length === 0) return null;
          return (
            <View key={cat.id} className="flex flex-col gap-[6px]">
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-500`}>
                {cat.icon} {cat.name}
              </Text>
              <View className="flex flex-row flex-wrap gap-[8px]">
                {items.map((c) => {
                  const active = selected.includes(c.id);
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
          );
        })}

        {/* 其他（自填） */}
        <View className="flex flex-col gap-[8px] border-t border-slate-200 pt-[12px]">
          <View
            className={`min-h-[52px] px-[14px] rounded-full border-[2px] flex items-center justify-center self-start ${hasOther ? 'bg-[#185FA5] border-[#0C447C]' : 'bg-slate-50 border-slate-300'}`}
            onClick={() => toggleCondition('other')}
          >
            <Text className={`${TYPE.body} ${WEIGHT.strong} ${hasOther ? 'text-white' : 'text-slate-700'}`}>
              ➕ {t('onboard.conditionsOther')}
            </Text>
          </View>
          {hasOther ? (
            <>
              <Textarea
                className={`w-full ${TYPE.body} ${WEIGHT.normal} text-slate-900 bg-slate-50 border-[2px] border-slate-300 rounded-[12px] p-[12px]`}
                style={{ minHeight: '120px', width: '100%' }}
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
      </View>

      {/* ══ 分析方式 ═════════════════════════════════════════════ */}
      <View className="bg-white rounded-[16px] border-[1.5px] border-slate-300 p-[16px] flex flex-col gap-[12px]">
        <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>{t('mode.currentLabel')}</Text>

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
                  <View className="w-[26px] h-[26px] rounded-full border-[2px] border-slate-400" />
                )}
                <Text className={`${TYPE.emphasis} ${WEIGHT.strong} ${active ? 'text-[#042C53]' : 'text-slate-900'}`}>
                  {pick(language, MODE_LABEL[m])}
                </Text>
              </View>
              <Text className={`${TYPE.body} ${WEIGHT.normal} ${active ? 'text-[#0C447C]' : 'text-slate-600'} leading-snug`}>
                {pick(language, MODE_NOTE[m])}
              </Text>
            </View>
          );
        })}

        {/* 誠實說明為什麼少了「雲端辨識」 */}
        <View
          className="rounded-[12px] border-[1.5px] p-[12px] flex flex-row gap-[8px]"
          style={{ backgroundColor: TONES.caution.bg, borderColor: TONES.caution.border }}
        >
          <Icon name="info" size={24} style={{ color: TONES.caution.solid }} />
          <Text
            className={`${TYPE.body} ${WEIGHT.normal} leading-snug flex-1`}
            style={{ color: TONES.caution.text }}
          >
            {pick(language, 'modeUnavailable')}
          </Text>
        </View>
      </View>

      {/* ══ 介面語言 ═════════════════════════════════════════════ */}
      <View className="bg-white rounded-[16px] border-[1.5px] border-slate-300 p-[16px] flex flex-col gap-[12px]">
        <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>{t('settings.language.title')}</Text>
        <View className="flex flex-row gap-[10px]">
          {(['zh-TW', 'en'] as const).map((lang) => {
            const active = language === lang;
            return (
              <View
                key={lang}
                className={`flex-1 min-h-[64px] rounded-[12px] border-[2px] flex items-center justify-center ${active ? 'bg-[#185FA5] border-[#0C447C]' : 'bg-slate-50 border-slate-300'}`}
                onClick={() => setLanguage(lang)}
              >
                <Text className={`${TYPE.emphasis} ${WEIGHT.strong} ${active ? 'text-white' : 'text-slate-700'}`}>
                  {t(lang === 'zh-TW' ? 'settings.language.zh' : 'settings.language.en')}
                </Text>
              </View>
            );
          })}
        </View>
      </View>

      {/* ══ 清除資料 ═════════════════════════════════════════════ */}
      <View
        className="w-full min-h-[64px] rounded-[16px] border-[2px] border-[#A32D2D] bg-white flex flex-row items-center justify-center gap-[8px]"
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
