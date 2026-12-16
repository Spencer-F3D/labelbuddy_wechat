import { Text, View } from '@tarojs/components';
import { Icon } from '../../../components/Icon';
import { useI18n } from '../../../platform/i18n';
import { CARD_SHADOW, UI } from '../../../styles/ui';
import type { HealthTrendSummary } from '../../../services/healthKit';
import type { DailyComparisonRow } from '../../../services/weeklyComparison';
import { TONES, TYPE, WEIGHT } from '../../../lib/src/theme';

interface MultiDayComparisonCardProps {
  healthTrends: HealthTrendSummary;
  comparisonRows: DailyComparisonRow[];
  onOpenHealth: () => void;
}

export function MultiDayComparisonCard({
  healthTrends,
  comparisonRows,
  onOpenHealth,
}: MultiDayComparisonCardProps) {
  const { l } = useI18n();

  return (
    <View className={UI.card} style={CARD_SHADOW}>
      <View className="flex flex-row items-center justify-between gap-[8px]">
        <View className="flex flex-row items-center gap-[8px] flex-1 min-w-0">
          <Icon name="heart-pulse" size={22} style={{ color: '#15528C' }} />
          <Text className={`${TYPE.title} ${WEIGHT.strong} text-[#1C2421] flex-1 min-w-0 leading-snug`}>
            {l('historyVitalsTitle')}
          </Text>
        </View>
        <Text
          className="text-[13px] font-bold text-[#15528C] shrink-0"
          onClick={onOpenHealth}
        >
          {l('historyMeasureLink')}
        </Text>
      </View>

      {healthTrends.hasTrendAlert ? (
        <View className="flex flex-col gap-[6px]">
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
        </View>
      ) : null}

      {comparisonRows.length === 0 ? (
        <View
          className={`${UI.inset} flex flex-row items-center justify-between gap-[8px]`}
          hoverClass="lb-press"
          onClick={onOpenHealth}
        >
          <Text className={`${TYPE.body} ${WEIGHT.normal} text-[#5C6661] flex-1 min-w-0 leading-snug`}>
            {l('historyVitalsEmpty')}
          </Text>
          <Icon name="arrow-right" size={18} style={{ color: '#15528C' }} />
        </View>
      ) : (
        <View className="flex flex-col gap-[8px]">
          {comparisonRows.map((row) => (
            <View
              key={row.dateKey}
              className="rounded-[14px] bg-[#F3F0E8] px-[12px] py-[10px] flex flex-col gap-[6px]"
            >
              <View className="flex flex-row items-center justify-between gap-[8px] flex-wrap">
                <View className="flex flex-row flex-wrap items-center gap-[8px] min-w-0">
                  <Text
                    className={`text-[14px] font-black px-[8px] py-[2px] rounded-full shrink-0 whitespace-nowrap ${
                      row.isToday ? 'bg-[#15528C] text-white' : 'bg-white text-[#1C2421]'
                    }`}
                  >
                    {row.label}
                  </Text>
                  <Text className="text-[14px] font-bold text-[#3D4742]">
                    {row.greenCount + row.yellowCount + row.redCount > 0
                      ? `🟢${row.greenCount} 🟡${row.yellowCount} 🔴${row.redCount}`
                      : l('historyNoScans')}
                  </Text>
                </View>

                <View className="flex flex-row flex-wrap items-center gap-[8px]">
                  {row.latestBp ? (
                    <Text
                      className="text-[14px] font-black px-[8px] py-[2px] rounded-full"
                      style={{
                        backgroundColor: row.latestBp.elevated ? TONES.danger.bg : '#FFFFFF',
                        color: row.latestBp.elevated ? TONES.danger.text : '#1C2421',
                      }}
                    >
                      🩺 {row.latestBp.systolic}/{row.latestBp.diastolic}
                    </Text>
                  ) : null}
                  {row.latestTemp ? (
                    <Text
                      className="text-[14px] font-black px-[8px] py-[2px] rounded-full"
                      style={{
                        backgroundColor: row.latestTemp.fever ? TONES.danger.bg : '#FFFFFF',
                        color: row.latestTemp.fever ? TONES.danger.text : '#1C2421',
                      }}
                    >
                      🌡️ {row.latestTemp.value}°C
                    </Text>
                  ) : null}
                  {row.latestSpo2 ? (
                    <Text
                      className="text-[14px] font-black px-[8px] py-[2px] rounded-full"
                      style={{
                        backgroundColor: row.latestSpo2.low ? TONES.caution.bg : '#FFFFFF',
                        color: row.latestSpo2.low ? TONES.caution.text : '#1C2421',
                      }}
                    >
                      🫁 {row.latestSpo2.value}%
                    </Text>
                  ) : null}
                  {!row.latestBp && !row.latestTemp && !row.latestSpo2 ? (
                    <Text className="text-[13px] font-bold text-[#6E7873]">
                      {l('historyNoVitals')}
                    </Text>
                  ) : null}
                </View>
              </View>

              {row.correlationHint ? (
                <Text className="text-[13px] font-bold text-[#854F0B] leading-snug">
                  ⚠️ {row.correlationHint}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
