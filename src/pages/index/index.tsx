/**
 * 首頁 —— 進來第一眼要知道的事：
 *   ① 置頂藍牙健康裝置連線狀態（血壓計／血氧儀／體溫計）
 *   ② 主行動按鈕「拍攝標籤」（直接進入全屏內建相機拍攝頁）
 *   ③ 我的把關（本週紀錄數、目前身分、已勾選病症總覽）
 *
 * 【為什麼進來要分流到引導頁】
 *   第一次啟動必須用 `reLaunch` 換到引導頁，否則使用者按返回會退回空首頁。
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from '@tarojs/components';
import { useDidHide, useDidShow } from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../platform/i18n';
import {
  HOME_ROUTE,
  getCurrentRoutePath,
  navigateSmooth,
  navigateToPage,
} from '../../platform/navigation';
import { useApp } from '../../store/AppStore';
import { pick } from '../../i18n/local';
import { evaluateHealthTrends, getHealthRecordsVersion, loadHealthRecords } from '../../services/healthKit';
import { getBleStatusSnapshot, subscribeBleStatus, type BleStatusSnapshot } from '../../services/bleBridge';
import { CARD_SHADOW, HERO_SHADOW, UI } from '../../styles/ui';
import { TYPE, WEIGHT, TONES } from '../../lib/src/theme';
import { getLearnerProfile } from '../../lib/src/data/learnerProfiles';
import { profileDisplayName } from '../../lib/src/data/bilingualContent';
import { conditionName as localizedConditionName } from '../../lib/src/data/bilingual';
import { PHYSICAL_INDICATORS } from '../../lib/src/data/conditions';

function bleSnapshotEqual(a: BleStatusSnapshot, b: BleStatusSnapshot): boolean {
  return (
    a.bloodPressureMonitor.isPaired === b.bloodPressureMonitor.isPaired &&
    a.bloodPressureMonitor.isConnected === b.bloodPressureMonitor.isConnected &&
    a.oximeter.isPaired === b.oximeter.isPaired &&
    a.oximeter.isConnected === b.oximeter.isConnected &&
    a.thermometer.isPaired === b.thermometer.isPaired &&
    a.thermometer.isConnected === b.thermometer.isConnected
  );
}

export default function HomePage() {
  const { t, l, language } = useI18n();
  const { ready, settings, dietRecords, favorites } = useApp();
  const [bleSnapshot, setBleSnapshot] = useState<BleStatusSnapshot>(() => getBleStatusSnapshot());
  const [healthRecords, setHealthRecords] = useState(() => loadHealthRecords());
  const healthVersionRef = useRef(getHealthRecordsVersion());
  const isVisibleRef = useRef(true);
  const bleDirtyRef = useRef(false);

  useDidShow(() => {
    isVisibleRef.current = true;
    bleDirtyRef.current = false;
    const nextSnapshot = getBleStatusSnapshot();
    setBleSnapshot((prev) => (bleSnapshotEqual(prev, nextSnapshot) ? prev : nextSnapshot));

    const nextVersion = getHealthRecordsVersion();
    if (nextVersion !== healthVersionRef.current) {
      healthVersionRef.current = nextVersion;
      setHealthRecords(loadHealthRecords());
    }
  });

  useDidHide(() => {
    isVisibleRef.current = false;
  });

  useEffect(
    () =>
      subscribeBleStatus(() => {
        if (!isVisibleRef.current) {
          bleDirtyRef.current = true;
          return;
        }
        const nextSnapshot = getBleStatusSnapshot();
        setBleSnapshot((prev) => (bleSnapshotEqual(prev, nextSnapshot) ? prev : nextSnapshot));
      }),
    [],
  );

  const healthTrends = useMemo(
    () => evaluateHealthTrends(healthRecords, language),
    [healthRecords, language],
  );

  const bleDevices = [
    {
      key: 'bp',
      emoji: '🩺',
      label: l('deviceBp'),
      state: bleSnapshot.bloodPressureMonitor,
    },
    {
      key: 'ox',
      emoji: '🫁',
      label: l('deviceOximeter'),
      state: bleSnapshot.oximeter,
    },
    {
      key: 'temp',
      emoji: '🌡️',
      label: l('deviceThermometer'),
      state: bleSnapshot.thermometer,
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
    if (ready && !settings.onboarded && getCurrentRoutePath() === HOME_ROUTE) {
      navigateSmooth('/pages/onboarding/index', { mode: 'relaunch' });
    }
  }, [ready, settings.onboarded]);

  const profile = getLearnerProfile(settings.profileId);
  const profileName = profileDisplayName(profile.id, profile.name, language);

  const allConditionNames = useMemo(() => {
    const conditionNames = settings.selectedConditions
      .filter((id) => id !== 'other')
      .map((id) => {
        const zh = PHYSICAL_INDICATORS.find((c) => c.id === id)?.name ?? id;
        return localizedConditionName(id, zh, language);
      });
    const hasOther = settings.selectedConditions.includes('other') && settings.customCondition.trim();
    return hasOther ? [...conditionNames, settings.customCondition.trim()] : conditionNames;
  }, [settings.selectedConditions, settings.customCondition, language]);

  const weekCount = useMemo(() => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return dietRecords.filter((r) => r.timestamp >= sevenDaysAgo).length;
  }, [dietRecords]);

  // 還沒讀完存檔或尚未完成引導時，保持米白畫布，不先閃現首頁儀表板
  if (!ready || !settings.onboarded) {
    return <View className="min-h-screen w-full bg-[#F7F5F0]" />;
  }

  return (
    <Page>
      {/* ══ 藍牙健康裝置連線狀態（置頂） ═══════════════════════════ */}
      <View
        className={UI.card}
        style={CARD_SHADOW}
        hoverClass="lb-press"
        onClick={() => navigateToPage('/subpackages/health/index')}
      >
        <View className="flex flex-row items-center justify-between gap-[8px]">
          <View className="flex flex-row items-center gap-[8px]">
            <Icon name="heart-pulse" size={20} style={{ color: '#15528C' }} />
            <Text className={`${TYPE.title} ${WEIGHT.strong} text-[#1C2421]`}>
              {l('homeBleTitle')}
            </Text>
          </View>
          <View className="flex flex-row items-center gap-[4px] shrink-0">
            <Text className="text-[13px] font-bold text-[#15528C]">
              {l('homeBleManage')}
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
              ? l('homeBleConnected')
              : paired
                ? l('homeBlePairedOff')
                : l('homeBleOffline');
            const statusColor = connected ? '#1E6B43' : '#5C6661';

            return (
              <View
                key={d.key}
                className="flex-1 min-w-0 rounded-[14px] bg-[#F3F0E8] px-[6px] py-[10px] flex flex-col items-center gap-[4px]"
              >
                <Text className="text-[18px]">{d.emoji}</Text>
                <Text className="text-[13px] font-black text-[#1C2421] text-center leading-tight break-words">
                  {d.label}
                </Text>
                <View className="flex flex-row flex-wrap items-center justify-center gap-[4px]">
                  <View
                    className="w-[7px] h-[7px] rounded-full shrink-0"
                    style={{ backgroundColor: dotColor }}
                  />
                  <Text className="text-[11px] font-bold leading-tight text-center" style={{ color: statusColor }}>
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
                navigateToPage('/pages/history/index');
              }}
            >
              <Text className="text-[13px] font-bold text-[#15528C]">
                {l('homeBleViewTrend')}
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
        onClick={() => navigateToPage('/pages/camera/index')}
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
            className="flex-1 min-w-0 min-h-[82px] rounded-[14px] bg-[#F3F0E8] px-[10px] py-[12px] flex flex-col items-center justify-center gap-[2px]"
            hoverClass="lb-press"
            onClick={() => navigateToPage('/pages/history/index')}
          >
            <Text className="text-[24px] font-black text-[#15528C] leading-none">{weekCount}</Text>
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#4A5550] text-center leading-tight`}>{t('home.recordCount')}</Text>
          </View>

          <View
            className="flex-1 min-w-0 min-h-[82px] rounded-[14px] bg-[#F3F0E8] px-[10px] py-[12px] flex flex-col items-center justify-center gap-[2px]"
            hoverClass="lb-press"
            onClick={() => navigateToPage('/pages/settings/index')}
          >
            <Text className="text-[24px] font-black text-[#A32D2D] leading-none">
              {allConditionNames.length}
            </Text>
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#4A5550] text-center leading-tight`}>{t('home.conditionCount')}</Text>
          </View>
        </View>

        {/* 安心常買清單入口 */}
        <View
          className="w-full min-h-[58px] rounded-[14px] bg-[#EAF6EF] border border-[#B7DEC7] px-[14px] py-[10px] flex flex-row items-center gap-[10px]"
          hoverClass="lb-press"
          onClick={() => navigateToPage('/pages/favorites/index')}
        >
          <Icon name="shield-check" size={24} style={{ color: '#1E6B43' }} />
          <View className="flex flex-col gap-[1px] flex-1 min-w-0">
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#1E6B43]`}>
              {pick(language, 'menuFavorites')}
            </Text>
            <Text className="block text-[13px] font-bold text-[#2F684A] truncate">
              {pick(language, 'favHomeCount').split('{n}').join(String(favorites.length))}
            </Text>
          </View>
          <Icon name="arrow-right" size={18} style={{ color: '#1E6B43' }} />
        </View>

        {/* 目前身分 */}
        <View
          className="w-full min-h-[60px] rounded-[14px] bg-[#F3F0E8] px-[14px] py-[10px] flex flex-row items-center gap-[10px]"
          hoverClass="lb-press"
          onClick={() => navigateToPage('/pages/settings/index')}
        >
          <Text className="text-[22px]">{profile.emoji}</Text>
          <View className="flex flex-col gap-[1px] flex-1 min-w-0">
            <Text className="text-[13px] font-bold text-[#5C6661]">{t('home.currentProfile')}</Text>
            <Text className={`block ${TYPE.title} ${WEIGHT.strong} text-[#1C2421] truncate`}>{profileName}</Text>
          </View>
          <Icon name="arrow-right" size={20} style={{ color: '#6E7873' }} />
        </View>

        {/* 目前把關的病症 —— 沒勾時要說清楚「這樣結論會很一般」 */}
        {allConditionNames.length > 0 ? (
          <View className="flex flex-row flex-wrap gap-[6px]">
            {allConditionNames.map((n) => (
              <Text
                key={n}
                className="max-w-full text-[14px] font-bold px-[10px] py-[4px] rounded-full border bg-[#FDF1F1] text-[#8F2424] border-[#F2CACA] leading-snug break-words"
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
