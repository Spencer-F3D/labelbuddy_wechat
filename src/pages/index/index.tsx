/**
 * 首頁 —— 進來第一眼要知道的事：
 *   ① 置頂藍牙健康裝置連線狀態（血壓計／血氧儀／體溫計）
 *   ② 主行動按鈕「看營養標籤」（前往拍照 OCR 或貼上標籤）
 *   ③ 我的把關（本週紀錄數、目前身分、已勾選病症總覽）
 *
 * 【為什麼進來要分流到引導頁】
 *   第一次啟動必須用 `reLaunch` 換到引導頁，否則使用者按返回會退回空首頁。
 */

import { useEffect, useMemo, useState } from 'react';
import { Text, View } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../platform/i18n';
import { useApp } from '../../store/AppStore';
import { pick } from '../../i18n/local';
import { evaluateHealthTrends, loadHealthRecords } from '../../services/healthKit';
import { healthKitBleManager, subscribeBleState } from '../../services/healthKitBle';
import { CARD_SHADOW, HERO_SHADOW, UI } from '../../styles/ui';
import { TYPE, WEIGHT, TONES } from '../../lib/src/theme';
import { getLearnerProfile } from '../../lib/src/data/learnerProfiles';
import { profileDisplayName } from '../../lib/src/data/bilingualContent';
import { conditionName as localizedConditionName } from '../../lib/src/data/bilingual';
import { PHYSICAL_INDICATORS } from '../../lib/src/data/conditions';

export default function HomePage() {
  const { t, language } = useI18n();
  const { ready, settings, dietRecords, favorites } = useApp();
  const [, setBleTick] = useState(0);
  const [healthRecords, setHealthRecords] = useState(() => loadHealthRecords());

  useDidShow(() => {
    setBleTick((n) => n + 1);
    setHealthRecords(loadHealthRecords());
  });

  useEffect(() => subscribeBleState(() => setBleTick((n) => n + 1)), []);

  const healthTrends = useMemo(
    () => evaluateHealthTrends(healthRecords, language),
    [healthRecords, language],
  );

  const bleDevices = [
    {
      key: 'bp',
      emoji: '🩺',
      zh: '血壓計',
      en: 'BP Monitor',
      state: healthKitBleManager.bloodPressureMonitorData?.state,
    },
    {
      key: 'ox',
      emoji: '🫁',
      zh: '血氧儀',
      en: 'Oximeter',
      state: healthKitBleManager.oximeterData?.state,
    },
    {
      key: 'temp',
      emoji: '🌡️',
      zh: '體溫計',
      en: 'Thermometer',
      state: healthKitBleManager.thermometerData?.state,
    },
  ];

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
      {/* ══ 藍牙健康裝置連線狀態（置頂） ═══════════════════════════ */}
      <View
        className={UI.card}
        style={CARD_SHADOW}
        hoverClass="lb-press"
        onClick={() => Taro.navigateTo({ url: '/subpackages/health/index' })}
      >
        <View className="flex flex-row items-center justify-between gap-[8px]">
          <View className="flex flex-row items-center gap-[8px]">
            <Icon name="heart-pulse" size={20} style={{ color: '#15528C' }} />
            <Text className={`${TYPE.title} ${WEIGHT.strong} text-[#1C2421]`}>
              {language === 'en' ? 'Bluetooth Health Devices' : '藍牙健康裝置'}
            </Text>
          </View>
          <View className="flex flex-row items-center gap-[4px] shrink-0">
            <Text className="text-[13px] font-bold text-[#15528C]">
              {language === 'en' ? 'Manage' : '前往連線'}
            </Text>
            <Icon name="arrow-right" size={16} style={{ color: '#15528C' }} />
          </View>
        </View>

        <View className="flex flex-row gap-[8px]">
          {bleDevices.map((d) => {
            const connected = Boolean(d.state?.isConnected);
            const paired = Boolean(d.state?.isPaired);
            const dotColor = connected ? '#1E6B43' : '#94A3B8';
            const statusText = connected
              ? language === 'en'
                ? 'Connected'
                : '已連線'
              : paired
                ? language === 'en'
                  ? 'Paired·Off'
                  : '已配對·離線'
                : language === 'en'
                  ? 'Offline'
                  : '未連線';
            const statusColor = connected ? '#1E6B43' : '#5C6661';

            return (
              <View
                key={d.key}
                className="flex-1 rounded-[14px] bg-[#F3F0E8] px-[8px] py-[10px] flex flex-col items-center gap-[4px]"
              >
                <Text className="text-[18px]">{d.emoji}</Text>
                <Text className="text-[14px] font-black text-[#1C2421] text-center">
                  {language === 'en' ? d.en : d.zh}
                </Text>
                <View className="flex flex-row items-center gap-[4px]">
                  <View
                    className="w-[7px] h-[7px] rounded-full shrink-0"
                    style={{ backgroundColor: dotColor }}
                  />
                  <Text className="text-[12px] font-bold" style={{ color: statusColor }}>
                    {statusText}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>

        {healthTrends.hasTrendAlert ? (
          <View className="flex flex-col gap-[6px] pt-[2px]">
            {healthTrends.alerts.map((alert) => {
              const tone = alert.severity === 'danger' ? TONES.danger : TONES.caution;
              return (
                <View
                  key={`${alert.deviceType}-${alert.kind}`}
                  className="rounded-[12px] border-[1.5px] px-[12px] py-[10px] flex flex-row items-start gap-[8px]"
                  style={{ backgroundColor: tone.bg, borderColor: tone.border }}
                >
                  <Icon name="alert-triangle" size={18} style={{ color: tone.solid }} />
                  <View className="flex flex-col gap-[2px] flex-1 min-w-0">
                    <Text className="text-[14px] font-black leading-snug" style={{ color: tone.text }}>
                      {alert.title}
                    </Text>
                    <Text className="text-[13px] font-bold leading-snug" style={{ color: tone.textMuted }}>
                      {alert.detail}
                    </Text>
                  </View>
                </View>
              );
            })}
            <View
              className="flex flex-row items-center justify-end gap-[4px] pt-[2px]"
              onClick={(e) => {
                e.stopPropagation();
                Taro.navigateTo({ url: '/pages/history/index' });
              }}
            >
              <Text className="text-[13px] font-bold text-[#15528C]">
                {language === 'en' ? 'View multi-day comparison' : '查看多日趨勢對照'}
              </Text>
              <Icon name="arrow-right" size={14} style={{ color: '#15528C' }} />
            </View>
          </View>
        ) : null}
      </View>

      {/* ══ 主行動焦點卡 ═══════════════════════════════════════════ */}
      <View
        className="w-full rounded-[22px] bg-[#15528C] px-[20px] py-[22px] flex flex-row items-center gap-[16px]"
        style={HERO_SHADOW}
        hoverClass="lb-press"
        hoverStayTime={100}
        onClick={() => Taro.navigateTo({ url: '/pages/scan/index' })}
      >
        <View className="w-[56px] h-[56px] rounded-[16px] bg-white/15 flex items-center justify-center shrink-0">
          <Icon name="camera" size={30} style={{ color: '#ffffff' }} />
        </View>
        <View className="flex flex-col gap-[4px] flex-1 min-w-0">
          <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-white leading-tight`}>
            {pick(language, 'homeScanCta')}
          </Text>
          <Text className={`${TYPE.body} ${WEIGHT.normal} text-blue-100 leading-snug`}>
            {pick(language, 'homeScanHint')}
          </Text>
        </View>
        <View className="w-[34px] h-[34px] rounded-full bg-white/15 flex items-center justify-center shrink-0">
          <Icon name="arrow-right" size={18} style={{ color: '#ffffff' }} />
        </View>
      </View>

      {/* ══ 我的把關 ═════════════════════════════════════════════ */}
      <View className={UI.card} style={CARD_SHADOW}>
        <Text className={`${TYPE.title} ${WEIGHT.strong} text-[#1C2421]`}>{t('home.summaryTitle')}</Text>

        <View className="flex flex-row gap-[10px]">
          <View
            className="flex-1 min-h-[82px] rounded-[14px] bg-[#F3F0E8] px-[12px] py-[12px] flex flex-col items-center justify-center gap-[2px]"
            hoverClass="lb-press"
            onClick={() => Taro.navigateTo({ url: '/pages/history/index' })}
          >
            <Text className="text-[24px] font-black text-[#15528C] leading-none">{weekCount}</Text>
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#4A5550]`}>{t('home.recordCount')}</Text>
          </View>

          <View
            className="flex-1 min-h-[82px] rounded-[14px] bg-[#F3F0E8] px-[12px] py-[12px] flex flex-col items-center justify-center gap-[2px]"
            hoverClass="lb-press"
            onClick={() => Taro.navigateTo({ url: '/pages/settings/index' })}
          >
            <Text className="text-[24px] font-black text-[#A32D2D] leading-none">
              {allConditionNames.length}
            </Text>
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#4A5550]`}>{t('home.conditionCount')}</Text>
          </View>
        </View>

        {/* 安心常買清單入口 */}
        <View
          className="w-full min-h-[58px] rounded-[14px] bg-[#EAF6EF] border border-[#B7DEC7] px-[14px] py-[10px] flex flex-row items-center gap-[10px]"
          hoverClass="lb-press"
          onClick={() => Taro.navigateTo({ url: '/pages/favorites/index' })}
        >
          <Icon name="shield-check" size={24} style={{ color: '#1E6B43' }} />
          <View className="flex flex-col gap-[1px] flex-1 min-w-0">
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#1E6B43]`}>
              {pick(language, 'menuFavorites')}
            </Text>
            <Text className="text-[13px] font-bold text-[#2F684A] truncate">
              {pick(language, 'favHomeCount').split('{n}').join(String(favorites.length))}
            </Text>
          </View>
          <Icon name="arrow-right" size={18} style={{ color: '#1E6B43' }} />
        </View>

        {/* 目前身分 */}
        <View
          className="w-full min-h-[60px] rounded-[14px] bg-[#F3F0E8] px-[14px] py-[10px] flex flex-row items-center gap-[10px]"
          hoverClass="lb-press"
          onClick={() => Taro.navigateTo({ url: '/pages/settings/index' })}
        >
          <Text className="text-[22px]">{profile.emoji}</Text>
          <View className="flex flex-col gap-[1px] flex-1 min-w-0">
            <Text className="text-[13px] font-bold text-[#5C6661]">{t('home.currentProfile')}</Text>
            <Text className={`${TYPE.title} ${WEIGHT.strong} text-[#1C2421] truncate`}>{profileName}</Text>
          </View>
          <Icon name="arrow-right" size={20} style={{ color: '#6E7873' }} />
        </View>

        {/* 目前把關的病症 —— 沒勾時要說清楚「這樣結論會很一般」 */}
        {allConditionNames.length > 0 ? (
          <View className="flex flex-row flex-wrap gap-[6px]">
            {allConditionNames.map((n) => (
              <Text
                key={n}
                className="text-[14px] font-bold px-[10px] py-[4px] rounded-full border bg-[#FDF1F1] text-[#8F2424] border-[#F2CACA]"
              >
                {n}
              </Text>
            ))}
          </View>
        ) : (
          <View
            className="rounded-[12px] border p-[12px] flex flex-row gap-[8px]"
            style={{ backgroundColor: TONES.caution.bg, borderColor: TONES.caution.border }}
          >
            <Icon name="info" size={22} style={{ color: TONES.caution.solid }} />
            <Text className={`${TYPE.body} ${WEIGHT.normal} leading-snug flex-1`} style={{ color: TONES.caution.text }}>
              {t('common.noConditions')}
            </Text>
          </View>
        )}
      </View>
    </Page>
  );
}
