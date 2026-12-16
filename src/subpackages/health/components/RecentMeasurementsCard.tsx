import { Text, View } from '@tarojs/components';
import { useI18n } from '../../../platform/i18n';
import type { HealthMeasurement } from '../../../services/healthKit';
import { CARD_SHADOW, UI } from '../../../styles/ui';
import { TYPE, WEIGHT } from '../../../lib/src/theme';

interface RecentMeasurementsCardProps {
  records: HealthMeasurement[];
  onClear: () => void;
}

export function RecentMeasurementsCard({
  records,
  onClear,
}: RecentMeasurementsCardProps) {
  const { l } = useI18n();

  return (
    <View className={UI.card} style={CARD_SHADOW}>
      <View className="flex flex-row items-center justify-between gap-[8px]">
        <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900 flex-1 min-w-0 leading-snug`}>
          {l('healthRecentTitle')}
        </Text>
        {records.length > 0 ? (
          <Text className="text-[14px] font-bold text-rose-700 shrink-0" onClick={onClear}>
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
  );
}
