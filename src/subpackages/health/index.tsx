import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from '@tarojs/components';
import Taro, { useDidShow } from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { DeviceMeasurementCard } from './components/DeviceMeasurementCard';
import { RecentMeasurementsCard } from './components/RecentMeasurementsCard';
import { useI18n } from '../../platform/i18n';
import { getBleStatusSnapshot } from '../../services/bleBridge';
import {
  ensureBleInitialized,
  healthKitBleManager,
  isBleInitialized,
  subscribeBleState,
  unpairBleDevice,
  type HealthDeviceKey,
} from '../../services/healthKitBle';
import {
  clearHealthRecords,
  evaluateHealthAlerts,
  getHealthRecordsVersion,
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

function readDeviceFlags(target: HealthDeviceKey): { isPaired: boolean; isConnected: boolean } {
  const stateObj =
    target === 'bloodPressureMonitor'
      ? healthKitBleManager.bloodPressureMonitorData?.state
      : target === 'oximeter'
        ? healthKitBleManager.oximeterData?.state
        : healthKitBleManager.thermometerData?.state;
  const fallbackPaired = !isBleInitialized()
    ? Boolean(getBleStatusSnapshot()[target]?.isPaired)
    : false;
  return {
    isPaired: Boolean(stateObj?.isPaired) || fallbackPaired,
    isConnected: Boolean(stateObj?.isConnected),
  };
}

export default function HealthMonitorPage() {
  const { l, language } = useI18n();

  const [device, setDevice] = useState<HealthDeviceKey>('bloodPressureMonitor');
  const [sdkReady, setSdkReady] = useState(() => isBleInitialized());
  const [isPaired, setIsPaired] = useState(() => readDeviceFlags('bloodPressureMonitor').isPaired);
  const [isPairing, setIsPairing] = useState(false);
  const [isConnected, setIsConnected] = useState(() => readDeviceFlags('bloodPressureMonitor').isConnected);
  const [statusMsg, setStatusMsg] = useState<string>(() =>
    typeof (globalThis as any).WXWebAssembly === 'undefined' ? l('healthSimUnavailable') : '',
  );
  const [records, setRecords] = useState<HealthMeasurement[]>(() => loadHealthRecords());
  const healthVersionRef = useRef(getHealthRecordsVersion());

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
    const flags = readDeviceFlags(target);
    setIsPaired((prev) => (prev === flags.isPaired ? prev : flags.isPaired));
    setIsConnected((prev) => (prev === flags.isConnected ? prev : flags.isConnected));
  }, []);

  useDidShow(() => {
    const nextVersion = getHealthRecordsVersion();
    if (nextVersion !== healthVersionRef.current) {
      healthVersionRef.current = nextVersion;
      setRecords(loadHealthRecords());
    }
    syncDeviceState(deviceRef.current);
  });

  useEffect(() => {
    return subscribeBleState(() => {
      syncDeviceState(deviceRef.current);
    });
  }, [syncDeviceState]);

  // 初始化 iREd HealthKit BLE WASM 模組（單例快取，重複進入不重跑；首次進入延後 220ms 讓轉場動畫維持 60fps）
  useEffect(() => {
    let alive = true;
    const initBle = async () => {
      const res = await ensureBleInitialized();
      if (!alive) return;
      if (res.ok) {
        setSdkReady(true);
        syncDeviceState(deviceRef.current);
      } else if (res.unsupported) {
        setStatusMsg(l('healthSimUnavailable'));
      } else {
        setStatusMsg(l('healthSdkInitFailed'));
      }
    };

    const delayMs = isBleInitialized() ? 0 : 220;
    const initTimer = delayMs > 0 ? setTimeout(() => { void initBle(); }, delayMs) : null;
    if (delayMs === 0) {
      void initBle();
    }

    return () => {
      alive = false;
      if (initTimer !== null) clearTimeout(initTimer);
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
          <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-[#1C2421] flex-1 min-w-0 leading-snug`}>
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
            <Text className={`${TYPE.body} ${WEIGHT.strong} flex-1 min-w-0 leading-snug`} style={{ color: TONES.caution.text }}>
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
              className={`flex-1 min-w-0 min-h-[54px] rounded-[11px] px-[4px] py-[8px] flex flex-col items-center justify-center gap-[2px] ${
                active ? 'bg-white' : 'bg-transparent'
              }`}
              style={active ? CARD_SHADOW : undefined}
              hoverClass="lb-press"
              onClick={() => setDevice(d.key)}
            >
              <Text className="text-[16px] leading-none">{d.emoji}</Text>
              <Text className={`text-[12px] font-bold text-center leading-tight whitespace-nowrap ${active ? 'text-[#15528C]' : 'text-[#5C6661]'}`}>
                {l(d.labelKey)}
              </Text>
            </View>
          );
        })}
      </View>

      {/* ══ 即時量測面板 ═════════════════════════════════════ */}
      <DeviceMeasurementCard
        device={device}
        isPaired={isPaired}
        isPairing={isPairing}
        isConnected={isConnected}
        statusMsg={statusMsg}
        snapshot={snapshot}
        bpReading={bpReading}
        oxReading={oxReading}
        tempReading={tempReading}
        onPair={handlePair}
        onUnpair={handleUnpair}
        onConnect={handleConnect}
        onDisconnect={handleDisconnect}
        onDemoReading={handleDemoReading}
      />

      {/* ══ 最近量測紀錄 ═════════════════════════════════════ */}
      <RecentMeasurementsCard
        records={records}
        onClear={() => {
          clearHealthRecords();
          setRecords([]);
        }}
      />
    </Page>
  );
}
