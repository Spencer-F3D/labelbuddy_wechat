/**
 * 首頁 —— 進來第一眼要知道的三件事：
 *   ① 我是誰（目前身分，點一下能改）
 *   ② 我要做什麼（大大一顆「貼上標籤看結論」）
 *   ③ 我目前把關了什麼（本週紀錄數、勾了幾項病症）
 *
 * 【為什麼主按鈕不是「拍照」】
 *   上游首頁最大的按鈕是相機。小程序這個版本沒有 OCR，
 *   按下去只會跳出「照片辨識還在開發中」——一進門就給人一個
 *   按了會失望的按鈕，是很差的第一次體驗。
 *   所以主按鈕改成「貼上標籤看結論」，直接走到真正能完成的事。
 *   相機入口仍然留著（掃描頁裡有），只是不在首頁當主角。
 *
 * 【為什麼進來要分流到引導頁】
 *   上游用 `onboarded` 旗標決定要不要蓋一層引導。小程序沒有
 *   「單頁內切換」的餘地 —— 第一次啟動必須用 `reLaunch` 換頁，
 *   否則使用者按返回會退回一個空的首頁。
 */

import { useEffect } from 'react';
import { Text, View } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../platform/i18n';
import { useApp } from '../../store/AppStore';
import { pick } from '../../i18n/local';
import { TYPE, WEIGHT, TONES } from '../../lib/src/theme';
import { getLearnerProfile } from '../../lib/src/data/learnerProfiles';
import { profileDisplayName } from '../../lib/src/data/bilingualContent';
import { conditionName as localizedConditionName } from '../../lib/src/data/bilingual';
import { PHYSICAL_INDICATORS } from '../../lib/src/data/conditions';

export default function HomePage() {
  const { t, language } = useI18n();
  const { ready, settings, dietRecords } = useApp();

  /**
   * 尚未完成引導 → 換到引導頁。
   *
   * ⚠️ 用 `reLaunch` 而不是 `navigateTo`：引導完成後會 `reLaunch`
   *    回首頁，若這裡用 `navigateTo` 會讓頁面堆疊成
   *    首頁 → 引導 → 首頁 → 引導…，使用者按返回會一直往回彈。
   */
  useEffect(() => {
    if (ready && !settings.onboarded) {
      Taro.reLaunch({ url: '/pages/onboarding/index' });
    }
  }, [ready, settings.onboarded]);

  const profile = getLearnerProfile(settings.profileId);
  const profileName = profileDisplayName(profile.id, profile.name, language);

  const conditionNames = settings.selectedConditions
    .filter((id) => id !== 'other')
    .map((id) => {
      const zh = PHYSICAL_INDICATORS.find((c) => c.id === id)?.name ?? id;
      return localizedConditionName(id, zh, language);
    });
  const hasOther = settings.selectedConditions.includes('other') && settings.customCondition.trim();
  const allConditionNames = hasOther ? [...conditionNames, settings.customCondition.trim()] : conditionNames;

  const weekCount = dietRecords.filter((r) => r.timestamp >= Date.now() - 7 * 24 * 60 * 60 * 1000).length;

  // 還沒讀完存檔時先不畫 —— 否則會閃一下「未勾病症」再跳成真實資料
  if (!ready) {
    return (
      <Page>
        <View className="flex-1 flex items-center justify-center py-[64px]">
          <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-500`}>{t('loading.typical')}</Text>
        </View>
      </Page>
    );
  }

  return (
    <Page>
      {/* ══ 問候 ═════════════════════════════════════════════════ */}
      <View className="bg-white rounded-[16px] border-[3px] border-blue-900 p-[20px] flex flex-col gap-[6px] shadow-sm">
        <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-slate-950`}>
          {t('home.greeting')} 👋
        </Text>
        <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-700 leading-snug`}>
          {pick(language, 'homeSubtitle')}
        </Text>
      </View>

      {/* ══ 主行動 ═══════════════════════════════════════════════ */}
      <View
        className="w-full min-h-[120px] rounded-[16px] bg-blue-900 border-[3px] border-blue-950 shadow-md flex flex-col items-center justify-center gap-[6px]"
        onClick={() => Taro.navigateTo({ url: '/pages/scan/index' })}
      >
        <Icon name="file-text" size={44} style={{ color: '#ffffff' }} />
        <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-white`}>
          {pick(language, 'homeScanCta')}
        </Text>
        <Text className={`${TYPE.body} ${WEIGHT.strong} text-blue-200`}>
          {pick(language, 'homeScanHint')}
        </Text>
      </View>

      {/* ══ 我的把關 ═════════════════════════════════════════════ */}
      <View className="bg-white rounded-[16px] border-[3px] border-slate-300 p-[16px] flex flex-col gap-[12px] shadow-sm">
        <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>{t('home.summaryTitle')}</Text>

        <View className="flex flex-row gap-[10px]">
          <View
            className="flex-1 min-h-[84px] rounded-[14px] bg-slate-50 border-[2px] border-slate-300 flex flex-col items-center justify-center gap-[2px]"
            onClick={() => Taro.navigateTo({ url: '/pages/history/index' })}
          >
            <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-blue-800`}>{weekCount}</Text>
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-600`}>{t('home.recordCount')}</Text>
          </View>

          <View
            className="flex-1 min-h-[84px] rounded-[14px] bg-slate-50 border-[2px] border-slate-300 flex flex-col items-center justify-center gap-[2px]"
            onClick={() => Taro.navigateTo({ url: '/pages/settings/index' })}
          >
            <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-rose-700`}>
              {allConditionNames.length}
            </Text>
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-600`}>{t('home.conditionCount')}</Text>
          </View>
        </View>

        {/* 目前身分 */}
        <View
          className="w-full min-h-[64px] rounded-[14px] bg-slate-50 border-[2px] border-slate-300 px-[14px] flex flex-row items-center gap-[10px]"
          onClick={() => Taro.navigateTo({ url: '/pages/settings/index' })}
        >
          <Text className="text-[20px]">{profile.emoji}</Text>
          <View className="flex flex-col gap-[1px] flex-1">
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-600`}>{t('home.currentProfile')}</Text>
            <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-950`}>{profileName}</Text>
          </View>
          <Icon name="arrow-right" size={24} style={{ color: '#94a3b8' }} />
        </View>

        {/* 目前把關的病症 —— 沒勾時要說清楚「這樣結論會很一般」 */}
        {allConditionNames.length > 0 ? (
          <View className="flex flex-row flex-wrap gap-[6px]">
            {allConditionNames.map((n) => (
              <Text
                key={n}
                className={`${TYPE.body} font-black px-[8px] py-[3px] rounded-full border bg-rose-50 text-rose-800 border-rose-300`}
              >
                {n}
              </Text>
            ))}
          </View>
        ) : (
          <View
            className="rounded-[12px] border-[1.5px] p-[12px] flex flex-row gap-[8px]"
            style={{ backgroundColor: TONES.caution.bg, borderColor: TONES.caution.border }}
          >
            <Icon name="info" size={24} style={{ color: TONES.caution.solid }} />
            <Text className={`${TYPE.body} ${WEIGHT.normal} leading-snug flex-1`} style={{ color: TONES.caution.text }}>
              {t('common.noConditions')}
            </Text>
          </View>
        )}
      </View>

      {/* ══ 次要入口 ═════════════════════════════════════════════ */}
      <View className="flex flex-row gap-[10px]">
        <View
          className="flex-1 min-h-[64px] rounded-[14px] bg-white border-[2px] border-slate-300 flex flex-col items-center justify-center gap-[2px]"
          onClick={() => Taro.navigateTo({ url: '/pages/classroom/index' })}
        >
          <Icon name="graduation-cap" size={26} style={{ color: '#185FA5' }} />
          <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-700`}>{t('menu.classroom')}</Text>
        </View>

        <View
          className="flex-1 min-h-[64px] rounded-[14px] bg-white border-[2px] border-slate-300 flex flex-col items-center justify-center gap-[2px]"
          onClick={() => Taro.navigateTo({ url: '/pages/qa/index' })}
        >
          <Icon name="message-circle-question" size={26} style={{ color: '#185FA5' }} />
          <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-700`}>{t('menu.qa')}</Text>
        </View>
      </View>

      {profile.id === 'fitness' ? (
        <View
          className="w-full min-h-[64px] rounded-[14px] bg-white border-[2px] border-[#185FA5] px-[16px] flex flex-row items-center justify-between"
          onClick={() => Taro.navigateTo({ url: '/pages/fitness/index' })}
        >
          <View className="flex flex-row items-center gap-[10px]">
            <Icon name="dumbbell" size={26} style={{ color: '#185FA5' }} />
            <Text className={`${TYPE.title} ${WEIGHT.strong} text-[#0C447C]`}>
              {language === 'en' ? 'Fitness Zone' : '健身專區'}
            </Text>
          </View>
          <Icon name="arrow-right" size={22} style={{ color: '#185FA5' }} />
        </View>
      ) : null}

      <View className="flex flex-row gap-[10px]">
        <View
          className="flex-1 min-h-[64px] rounded-[14px] bg-white border-[2px] border-slate-300 flex flex-col items-center justify-center gap-[2px]"
          onClick={() => Taro.navigateTo({ url: '/pages/history/index' })}
        >
          <Icon name="clock" size={26} style={{ color: '#475569' }} />
          <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-700`}>{t('menu.history')}</Text>
        </View>

        <View
          className="flex-1 min-h-[64px] rounded-[14px] bg-white border-[2px] border-slate-300 flex flex-col items-center justify-center gap-[2px]"
          onClick={() => Taro.navigateTo({ url: '/pages/settings/index' })}
        >
          <Icon name="sliders-horizontal" size={26} style={{ color: '#475569' }} />
          <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-700`}>{t('settings.title')}</Text>
        </View>
      </View>
    </Page>
  );
}
