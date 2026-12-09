import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../platform/i18n';
import {
  healthKitBleManager,
  subscribeBleState,
  unpairBleDevice,
  type HealthDeviceKey,
} from '../../services/healthKitBle';
import {
  clearHealthRecords,
  evaluateHealthAlerts,
  getLatestHealthSnapshot,
  loadHealthRecords,
  saveHealthMeasurement,
  type HealthMeasurement,
} from '../../services/healthKit';
import { CARD_SHADOW, UI } from '../../styles/ui';
import { TONES, TYPE, WEIGHT } from '../../lib/src/theme';

const DEVICES: Array<{ key: HealthDeviceKey; labelKey: 'deviceBp' | 'deviceOximeter' | 'deviceThermometer'; emoji: string }> = [
  { key: 'bloodPressureMonitor', labelKey: 'deviceBp', emoji: '🩺' },
  { key: 'oximeter', labelKey: 'deviceOximeter', emoji: '🫁' },
  { key: 'thermometer', labelKey: 'deviceThermometer', emoji: '🌡️' },
];

export default function HealthMonitorPage() {
  const { l, language } = useI18n();

  const [device, setDevice] = useState<HealthDeviceKey>('bloodPressureMonitor');
  const [sdkReady, setSdkReady] = useState(false);
  const [isPaired, setIsPaired] = useState(false);
  const [isPairing, setIsPairing] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [records, setRecords] = useState<HealthMeasurement[]>(() => loadHealthRecords());

  // 即時量測畫面值
  const [bpReading, setBpReading] = useState<{
    systolic?: number;
    diastolic?: number;
    pulse?: number;
    instant?: number;
  }>({});
  const [oxReading, setOxReading] = useState<{ spo2?: number; pulse?: number; pi?: number }>({});
  const [tempReading, setTempReading] = useState<{ temperature?: number; mode?: string }>({});

  const pairTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deviceRef = useRef<HealthDeviceKey>(device);
  deviceRef.current = device;

  const snapshot = useMemo(() => getLatestHealthSnapshot(records), [records]);
  const alertSummary = useMemo(() => evaluateHealthAlerts(snapshot, language), [snapshot, language]);

  const syncDeviceState = useCallback((target: HealthDeviceKey) => {
    const stateObj =
      target === 'bloodPressureMonitor'
        ? healthKitBleManager.bloodPressureMonitorData?.state
        : target === 'oximeter'
          ? healthKitBleManager.oximeterData?.state
          : healthKitBleManager.thermometerData?.state;
    setIsPaired(Boolean(stateObj?.isPaired));
    setIsConnected(Boolean(stateObj?.isConnected));
  }, []);

  useDidShow(() => {
    setRecords(loadHealthRecords());
    syncDeviceState(deviceRef.current);
  });

  useEffect(() => {
    return subscribeBleState(() => {
      syncDeviceState(deviceRef.current);
    });
  }, [syncDeviceState]);

  // 初始化 iREd HealthKit BLE WASM 模組
  useEffect(() => {
    let alive = true;
    (async () => {
      if (typeof (globalThis as any).WXWebAssembly === 'undefined') {
        if (alive) {
          setStatusMsg(l('healthSimUnavailable'));
        }
        return;
      }
      try {
        await healthKitBleManager.initialise((err, message) => {
          if (!alive) return;
          if (err) {
            setStatusMsg(l('healthSdkInitFailed'));
            return;
          }
          setSdkReady(true);
          syncDeviceState(deviceRef.current);
          if (
            message === 'pairedBloodPressureMonitorLoaded' ||
            message === 'pairedOximeterLoaded' ||
            message === 'pairedThermometerLoaded' ||
            message === 'pairedTheremometerLoaded'
          ) {
            syncDeviceState(deviceRef.current);
          }
        });
      } catch {
        if (alive) {
          setStatusMsg(l('healthSimUnavailable'));
        }
      }
    })();

    return () => {
      alive = false;
      if (pairTimerRef.current) clearTimeout(pairTimerRef.current);
      if (healthKitBleManager.isPairing) {
        healthKitBleManager.stopPairing(deviceRef.current);
      }
      // 離開頁面保留已建立的 BLE 連線，讓首頁狀態卡與背景監測持續生效；由使用者手動斷開或取消配對
    };
  }, [l, syncDeviceState]);

  // 切換裝置時同步配對狀態並綁定對應 BLE 事件
  useEffect(() => {
    syncDeviceState(device);
    if (!sdkReady) return;

    try {
      healthKitBleManager.setCallback(device, 'onConnectionStateChange', (state: any) => {
        setIsConnected(Boolean(state?.connectionState));
      });
    } catch {
      return;
    }

    if (device === 'bloodPressureMonitor') {
      healthKitBleManager.setCallback(device, 'onPressureDataUpdate', (event: string, data: any) => {
        if (event === 'bloodPressure' && data) {
          setBpReading({
            systolic: data.systolicPressure,
            diastolic: data.diastolicPressure,
            pulse: data.pulseRate,
          });
          const next = saveHealthMeasurement({
            id: `hp-${Date.now()}`,
            deviceType: 'bloodPressureMonitor',
            timestamp: Date.now(),
            systolicPressure: data.systolicPressure,
            diastolicPressure: data.diastolicPressure,
            pulseRate: data.pulseRate,
          });
          setRecords(next);
          setStatusMsg(l('healthBpSaved'));
        } else if (event === 'instantPressure' && data) {
          setBpReading((prev) => ({ ...prev, instant: data.pressure }));
        } else if (event === 'error') {
          setStatusMsg(data?.errorMessage || l('healthBpErr'));
        }
      });
    } else if (device === 'oximeter') {
      healthKitBleManager.setCallback(device, 'onOximeterDataEvent', (event: string, data: any) => {
        if (event === 'oximeter' && data) {
          setOxReading({ spo2: data.spo2, pulse: data.pulseRate, pi: data.pi });
          const next = saveHealthMeasurement({
            id: `hp-${Date.now()}`,
            deviceType: 'oximeter',
            timestamp: Date.now(),
            spo2: data.spo2,
            pulseRate: data.pulseRate,
            pi: data.pi,
          });
          setRecords(next);
          setStatusMsg(l('healthOxSaved'));
        } else if (event === 'error') {
          setStatusMsg(l('healthOxErr'));
        }
      });
    } else {
      healthKitBleManager.setCallback(device, 'onThermometerDataEvent', (event: string, data: any) => {
        if (event === 'temperature' && data) {
          setTempReading({ temperature: data.temperature, mode: data.modeDescription });
          const next = saveHealthMeasurement({
            id: `hp-${Date.now()}`,
            deviceType: 'thermometer',
            timestamp: Date.now(),
            temperature: data.temperature,
            modeDescription: data.modeDescription,
          });
          setRecords(next);
          setStatusMsg(l('healthTempSaved'));
        } else if (event === 'error') {
          setStatusMsg(l('healthTempErr'));
        }
      });
    }
  }, [device, sdkReady, l]);

  const handlePair = () => {
    if (!sdkReady) {
      Taro.showToast({
        title: l('healthPairRealPhoneToast'),
        icon: 'none',
      });
      return;
    }
    setIsPairing(true);
    setIsPaired(false);
    setStatusMsg(l('healthSearching'));

    healthKitBleManager.pairDevice(device, (err) => {
      setIsPairing(false);
      if (pairTimerRef.current) clearTimeout(pairTimerRef.current);
      if (err) {
        setStatusMsg(l('healthPairFailed'));
        return;
      }
      setIsPaired(true);
      setStatusMsg(l('healthPairSuccess'));
    });

    if (pairTimerRef.current) clearTimeout(pairTimerRef.current);
    pairTimerRef.current = setTimeout(() => {
      setIsPairing((stillPairing) => {
        if (stillPairing) {
          healthKitBleManager.stopPairing(device);
          setStatusMsg(l('healthPairTimeout'));
        }
        return false;
      });
    }, 30000);
  };

  const handleConnect = () => {
    if (!sdkReady) return;
    setStatusMsg(l('healthConnecting'));
    healthKitBleManager.connectDevice(device, (err) => {
      if (err) {
        setStatusMsg(l('healthConnectFailed'));
      } else {
        setIsConnected(true);
        setStatusMsg(l('healthConnectedMsg'));
      }
    });
  };

  const handleDisconnect = () => {
    healthKitBleManager.disconnectDevice(device, () => {
      setIsConnected(false);
      setStatusMsg(l('healthDisconnectedMsg'));
    });
  };

  const handleUnpair = () => {
    unpairBleDevice(device);
    setIsPaired(false);
    setIsConnected(false);
    if (device === 'bloodPressureMonitor') {
      setBpReading({});
    } else if (device === 'oximeter') {
      setOxReading({});
    } else {
      setTempReading({});
    }
    setStatusMsg(l('healthUnpairedMsg'));
  };

  const handleDemoReading = () => {
    let item: HealthMeasurement;
    if (device === 'bloodPressureMonitor') {
      item = {
        id: `demo-${Date.now()}`,
        deviceType: 'bloodPressureMonitor',
        timestamp: Date.now(),
        systolicPressure: 144,
        diastolicPressure: 91,
        pulseRate: 76,
        simulated: true,
      };
      setBpReading({ systolic: 144, diastolic: 91, pulse: 76 });
    } else if (device === 'oximeter') {
      item = {
        id: `demo-${Date.now()}`,
        deviceType: 'oximeter',
        timestamp: Date.now(),
        spo2: 98,
        pulseRate: 74,
        pi: 2.1,
        simulated: true,
      };
      setOxReading({ spo2: 98, pulse: 74, pi: 2.1 });
    } else {
      item = {
        id: `demo-${Date.now()}`,
        deviceType: 'thermometer',
        timestamp: Date.now(),
        temperature: 36.6,
        modeDescription: l('healthBodyMode'),
        simulated: true,
      };
      setTempReading({ temperature: 36.6, mode: l('healthBodyMode') });
    }
    const next = saveHealthMeasurement(item);
    setRecords(next);
    setStatusMsg(l('healthDemoSavedMsg'));
  };

  return (
    <Page>
      {/* ══ 標題（去框線化落於畫布） ══════════════════════════════ */}
      <View className="flex flex-col gap-[4px] px-[2px]">
        <View className="flex flex-row items-center gap-[8px]">
          <Icon name="heart-pulse" size={24} style={{ color: '#15528C' }} />
          <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-[#1C2421]`}>
            {l('healthPageTitle')}
          </Text>
        </View>
        <Text className={`${TYPE.body} ${WEIGHT.normal} text-[#5C6661] leading-snug`}>
          {l('healthPageSubtitle')}
        </Text>
      </View>

      {/* ══ 異常警示摘要 ═════════════════════════════════════ */}
      {alertSummary.alerts.length > 0 ? (
        <View
          className="rounded-[16px] border-[2px] p-[14px] flex flex-col gap-[6px]"
          style={{ backgroundColor: TONES.caution.bg, borderColor: TONES.caution.border }}
        >
          <View className="flex flex-row items-center gap-[8px]">
            <Icon name="alert-triangle" size={22} style={{ color: TONES.caution.solid }} />
            <Text className={`${TYPE.body} ${WEIGHT.strong}`} style={{ color: TONES.caution.text }}>
              {l('healthActiveAlertsTitle')}
            </Text>
          </View>
          {alertSummary.alerts.map((a, i) => (
            <Text key={i} className={`${TYPE.body} ${WEIGHT.normal} leading-snug`} style={{ color: TONES.caution.text }}>
              • {a}
            </Text>
          ))}
        </View>
      ) : null}

      {/* ══ 裝置選擇（統一分段膠囊） ═══════════════════════════════ */}
      <View className={UI.tabGroup}>
        {DEVICES.map((d) => {
          const active = device === d.key;
          return (
            <View
              key={d.key}
              className={`flex-1 min-h-[48px] rounded-[11px] px-[6px] py-[6px] flex flex-row items-center justify-center gap-[5px] ${
                active ? 'bg-white' : 'bg-transparent'
              }`}
              style={active ? CARD_SHADOW : undefined}
              hoverClass="lb-press"
              onClick={() => setDevice(d.key)}
            >
              <Text className="text-[16px]">{d.emoji}</Text>
              <Text className={`text-[14px] font-bold text-center ${active ? 'text-[#15528C]' : 'text-[#5C6661]'}`}>
                {l(d.labelKey)}
              </Text>
            </View>
          );
        })}
      </View>

      {/* ══ 即時量測面板 ═════════════════════════════════════ */}
      <View className={UI.card} style={CARD_SHADOW}>
        <View className="flex flex-row items-center justify-between">
          <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-900`}>
            {l('healthDeviceStatusTitle')}
          </Text>
          <Text
            className={`text-[13px] font-bold px-[10px] py-[3px] rounded-full ${
              isConnected
                ? 'bg-emerald-100 text-emerald-800'
                : isPaired
                  ? 'bg-blue-100 text-blue-800'
                  : 'bg-slate-100 text-slate-600'
            }`}
          >
            {isConnected
              ? l('homeBleConnected')
              : isPaired
                ? l('healthStatusPairedOffline')
                : l('healthStatusNotPaired')}
          </Text>
        </View>

        {/* 數值顯示區 */}
        <View className="rounded-[14px] bg-[#F3F0E8] p-[18px] flex flex-col items-center gap-[6px]">
          {device === 'bloodPressureMonitor' ? (
            <>
              <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-blue-900`}>
                {bpReading.systolic ?? snapshot.bloodPressure?.systolicPressure ?? '--'} /{' '}
                {bpReading.diastolic ?? snapshot.bloodPressure?.diastolicPressure ?? '--'} mmHg
              </Text>
              <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600`}>
                {l('healthBpPulseLabel')}：{bpReading.pulse ?? snapshot.bloodPressure?.pulseRate ?? '--'} bpm
                {typeof bpReading.instant === 'number' ? ` (${bpReading.instant} mmHg)` : ''}
              </Text>
            </>
          ) : device === 'oximeter' ? (
            <>
              <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-blue-900`}>
                SpO2 {oxReading.spo2 ?? snapshot.oximeter?.spo2 ?? '--'}%
              </Text>
              <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600`}>
                {l('healthOxPulseLabel')}：{oxReading.pulse ?? snapshot.oximeter?.pulseRate ?? '--'} bpm · PI{' '}
                {oxReading.pi ?? snapshot.oximeter?.pi ?? '--'}
              </Text>
            </>
          ) : (
            <>
              <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-blue-900`}>
                {tempReading.temperature ?? snapshot.thermometer?.temperature ?? '--'} °C
              </Text>
              <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600`}>
                {tempReading.mode ?? snapshot.thermometer?.modeDescription ?? l('healthTempReady')}
              </Text>
            </>
          )}
        </View>

        {statusMsg ? (
          <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600 text-center`}>{statusMsg}</Text>
        ) : null}

        {/* 操作按鈕 */}
        <View className="flex flex-row gap-[10px]">
          {isConnected ? (
            <View
              className="flex-1 min-h-[48px] rounded-[14px] flex items-center justify-center bg-[#A32D2D]"
              hoverClass="lb-press"
              onClick={handleDisconnect}
            >
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-white`}>
                {l('healthDisconnectBtn')}
              </Text>
            </View>
          ) : (
            <>
              {isPaired ? (
                <View
                  className="flex-1 min-h-[48px] rounded-[14px] border border-[#F2CACA] bg-[#FDF1F1] flex items-center justify-center"
                  hoverClass="lb-press"
                  onClick={handleUnpair}
                >
                  <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#A32D2D]`}>
                    {l('healthUnpairBtn')}
                  </Text>
                </View>
              ) : (
                <View
                  className={`flex-1 min-h-[48px] ${UI.btnSecondary}`}
                  hoverClass="lb-press"
                  onClick={handlePair}
                >
                  <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#15528C]`}>
                    {isPairing ? l('healthPairingBtn') : l('healthPairBtn')}
                  </Text>
                </View>
              )}
              <View
                className="flex-1 min-h-[48px] rounded-[14px] flex items-center justify-center bg-[#15528C]"
                hoverClass="lb-press"
                onClick={handleConnect}
              >
                <Text className={`${TYPE.body} ${WEIGHT.strong} text-white`}>
                  {l('healthConnectBtn')}
                </Text>
              </View>
            </>
          )}
        </View>

        {isPaired && isConnected ? (
          <View
            className="w-full min-h-[42px] rounded-[12px] border border-[#F2CACA] bg-[#FDF1F1] flex items-center justify-center"
            hoverClass="lb-press"
            onClick={handleUnpair}
          >
            <Text className="text-[14px] font-bold text-[#A32D2D]">
              {l('healthUnpairBtn')}
            </Text>
          </View>
        ) : null}

        <View
          className="w-full min-h-[42px] rounded-[12px] border border-dashed border-[#C9C2B4] bg-[#F7F5F0] flex items-center justify-center"
          hoverClass="lb-press"
          onClick={handleDemoReading}
        >
          <Text className="text-[14px] font-bold text-slate-700">
            {l('healthSimDemoBtn')}
          </Text>
        </View>
      </View>

      {/* ══ 最近量測紀錄 ═════════════════════════════════════ */}
      <View className={UI.card} style={CARD_SHADOW}>
        <View className="flex flex-row items-center justify-between">
          <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>
            {l('healthRecentTitle')}
          </Text>
          {records.length > 0 ? (
            <Text
              className="text-[14px] font-bold text-rose-700"
              onClick={() => {
                clearHealthRecords();
                setRecords([]);
              }}
            >
              {l('healthClearBtn')}
            </Text>
          ) : null}
        </View>

        {records.length === 0 ? (
          <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-500`}>
            {l('healthNoReadings')}
          </Text>
        ) : (
          records.slice(0, 8).map((r) => (
            <View
              key={r.id}
              className="rounded-[10px] bg-slate-50 border border-slate-200 px-[12px] py-[8px] flex flex-row items-center justify-between gap-[8px]"
            >
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-800 flex-1 min-w-0`}>
                {r.deviceType === 'bloodPressureMonitor'
                  ? `🩺 ${r.systolicPressure}/${r.diastolicPressure} mmHg (${r.pulseRate ?? '--'} bpm)`
                  : r.deviceType === 'oximeter'
                    ? `🫁 SpO2 ${r.spo2}% (${r.pulseRate ?? '--'} bpm)`
                    : `🌡️ ${r.temperature} °C`}
                {r.simulated ? l('healthDemoBadge') : ''}
              </Text>
              <Text className="text-[12px] text-slate-500 shrink-0">
                {new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </Text>
            </View>
          ))
        )}
      </View>
    </Page>
  );
}
