import { Text, View } from '@tarojs/components';
import { useI18n } from '../../../platform/i18n';
import type { LatestHealthSnapshot } from '../../../services/healthKit';
import type { HealthDeviceKey } from '../../../services/healthKitBle';
import { CARD_SHADOW, UI } from '../../../styles/ui';
import { TYPE, WEIGHT } from '../../../lib/src/theme';

interface DeviceMeasurementCardProps {
  device: HealthDeviceKey;
  isPaired: boolean;
  isPairing: boolean;
  isConnected: boolean;
  statusMsg: string;
  snapshot: LatestHealthSnapshot;
  bpReading: {
    systolic?: number;
    diastolic?: number;
    pulse?: number;
    instant?: number;
  };
  oxReading: { spo2?: number; pulse?: number; pi?: number };
  tempReading: { temperature?: number; mode?: string };
  onPair: () => void;
  onUnpair: () => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onDemoReading: () => void;
}

export function DeviceMeasurementCard({
  device,
  isPaired,
  isPairing,
  isConnected,
  statusMsg,
  snapshot,
  bpReading,
  oxReading,
  tempReading,
  onPair,
  onUnpair,
  onConnect,
  onDisconnect,
  onDemoReading,
}: DeviceMeasurementCardProps) {
  const { l } = useI18n();

  return (
    <View className={UI.card} style={CARD_SHADOW}>
      <View className="flex flex-row flex-wrap items-center justify-between gap-[8px]">
        <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-900 flex-1 min-w-0 leading-snug`}>
          {l('healthDeviceStatusTitle')}
        </Text>
        <Text
          className={`max-w-full shrink-0 text-[13px] font-bold px-[10px] py-[3px] rounded-full ${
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
            <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-blue-900 text-center`}>
              {bpReading.systolic ?? snapshot.bloodPressure?.systolicPressure ?? '--'} /{' '}
              {bpReading.diastolic ?? snapshot.bloodPressure?.diastolicPressure ?? '--'} mmHg
            </Text>
            <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600 text-center leading-snug`}>
              {l('healthBpPulseLabel')}：{bpReading.pulse ?? snapshot.bloodPressure?.pulseRate ?? '--'} bpm
              {typeof bpReading.instant === 'number' ? ` (${bpReading.instant} mmHg)` : ''}
            </Text>
          </>
        ) : device === 'oximeter' ? (
          <>
            <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-blue-900 text-center`}>
              SpO2 {oxReading.spo2 ?? snapshot.oximeter?.spo2 ?? '--'}%
            </Text>
            <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600 text-center leading-snug`}>
              {l('healthOxPulseLabel')}：{oxReading.pulse ?? snapshot.oximeter?.pulseRate ?? '--'} bpm · PI{' '}
              {oxReading.pi ?? snapshot.oximeter?.pi ?? '--'}
            </Text>
          </>
        ) : (
          <>
            <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-blue-900 text-center`}>
              {tempReading.temperature ?? snapshot.thermometer?.temperature ?? '--'} °C
            </Text>
            <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600 text-center leading-snug`}>
              {tempReading.mode ?? snapshot.thermometer?.modeDescription ?? l('healthTempReady')}
            </Text>
          </>
        )}
      </View>

      {statusMsg ? (
        <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600 text-center`}>{statusMsg}</Text>
      ) : null}

      {/* 操作按鈕 */}
      <View className="flex flex-row flex-wrap gap-[10px]">
        {isConnected ? (
          <View
            className="flex-1 min-w-[120px] min-h-[48px] px-[12px] py-[10px] rounded-[14px] flex items-center justify-center bg-[#A32D2D]"
            hoverClass="lb-press"
            onClick={onDisconnect}
          >
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-white text-center leading-tight`}>
              {l('healthDisconnectBtn')}
            </Text>
          </View>
        ) : (
          <>
            {isPaired ? (
              <View
                className="flex-1 min-w-[120px] min-h-[48px] px-[10px] py-[10px] rounded-[14px] border border-[#F2CACA] bg-[#FDF1F1] flex items-center justify-center"
                hoverClass="lb-press"
                onClick={onUnpair}
              >
                <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#A32D2D] text-center leading-tight`}>
                  {l('healthUnpairBtn')}
                </Text>
              </View>
            ) : (
              <View
                className={`flex-1 min-w-[120px] min-h-[48px] ${UI.btnSecondary}`}
                hoverClass="lb-press"
                onClick={onPair}
              >
                <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#15528C] text-center leading-tight`}>
                  {isPairing ? l('healthPairingBtn') : l('healthPairBtn')}
                </Text>
              </View>
            )}
            <View
              className="flex-1 min-w-[120px] min-h-[48px] px-[10px] py-[10px] rounded-[14px] flex items-center justify-center bg-[#15528C]"
              hoverClass="lb-press"
              onClick={onConnect}
            >
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-white text-center leading-tight`}>
                {l('healthConnectBtn')}
              </Text>
            </View>
          </>
        )}
      </View>

      {isPaired && isConnected ? (
        <View
          className="w-full min-h-[42px] px-[12px] py-[10px] rounded-[12px] border border-[#F2CACA] bg-[#FDF1F1] flex items-center justify-center"
          hoverClass="lb-press"
          onClick={onUnpair}
        >
          <Text className="text-[14px] font-bold text-[#A32D2D] text-center leading-snug">
            {l('healthUnpairBtn')}
          </Text>
        </View>
      ) : null}

      <View
        className="w-full min-h-[42px] px-[12px] py-[10px] rounded-[12px] border border-dashed border-[#C9C2B4] bg-[#F7F5F0] flex items-center justify-center"
        hoverClass="lb-press"
        onClick={onDemoReading}
      >
        <Text className="text-[14px] font-bold text-slate-700 text-center leading-snug">
          {l('healthSimDemoBtn')}
        </Text>
      </View>
    </View>
  );
}
