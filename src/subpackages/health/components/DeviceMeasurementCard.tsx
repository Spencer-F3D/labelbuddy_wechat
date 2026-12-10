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
            onClick={onDisconnect}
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
                onClick={onUnpair}
              >
                <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#A32D2D]`}>
                  {l('healthUnpairBtn')}
                </Text>
              </View>
            ) : (
              <View
                className={`flex-1 min-h-[48px] ${UI.btnSecondary}`}
                hoverClass="lb-press"
                onClick={onPair}
              >
                <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#15528C]`}>
                  {isPairing ? l('healthPairingBtn') : l('healthPairBtn')}
                </Text>
              </View>
            )}
            <View
              className="flex-1 min-h-[48px] rounded-[14px] flex items-center justify-center bg-[#15528C]"
              hoverClass="lb-press"
              onClick={onConnect}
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
          onClick={onUnpair}
        >
          <Text className="text-[14px] font-bold text-[#A32D2D]">
            {l('healthUnpairBtn')}
          </Text>
        </View>
      ) : null}

      <View
        className="w-full min-h-[42px] rounded-[12px] border border-dashed border-[#C9C2B4] bg-[#F7F5F0] flex items-center justify-center"
        hoverClass="lb-press"
        onClick={onDemoReading}
      >
        <Text className="text-[14px] font-bold text-slate-700">
          {l('healthSimDemoBtn')}
        </Text>
      </View>
    </View>
  );
}
