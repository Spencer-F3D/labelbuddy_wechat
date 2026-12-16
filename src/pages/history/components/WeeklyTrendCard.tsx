import { Text, View } from '@tarojs/components';
import { Icon } from '../../../components/Icon';
import { useI18n } from '../../../platform/i18n';
import { CARD_SHADOW, UI } from '../../../styles/ui';
import type {
  DailyTrendPoint,
  WeekOverWeekComparison,
} from '../../../services/weeklyComparison';
import { TONES, TYPE, WEIGHT } from '../../../lib/src/theme';

interface WeeklyTrendCardProps {
  hasCurrentStats: boolean;
  weekOverWeek: WeekOverWeekComparison;
  trendPoints: DailyTrendPoint[];
}

export function WeeklyTrendCard({
  hasCurrentStats,
  weekOverWeek,
  trendPoints,
}: WeeklyTrendCardProps) {
  const { l } = useI18n();

  if (!hasCurrentStats && !weekOverWeek.hasPreviousData) {
    return null;
  }

  const wowTone =
    weekOverWeek.trend === 'improved'
      ? TONES.safe
      : weekOverWeek.trend === 'attention'
        ? TONES.caution
        : TONES.neutral;

  return (
    <View className={UI.card} style={CARD_SHADOW}>
      <View className="flex flex-row items-center justify-between gap-[8px]">
        <View className="flex flex-row items-center gap-[8px] flex-1 min-w-0">
          <Icon name="trending-up" size={22} style={{ color: '#15528C' }} />
          <Text className={`${TYPE.title} ${WEIGHT.strong} text-[#1C2421] flex-1 min-w-0 leading-snug`}>
            {l('historyTrendTitle')}
          </Text>
        </View>
      </View>

      <View
        className="rounded-[14px] border p-[12px] flex flex-col gap-[8px]"
        style={{ backgroundColor: wowTone.bg, borderColor: wowTone.border }}
      >
        <Text className={`${TYPE.body} ${WEIGHT.strong}`} style={{ color: wowTone.text }}>
          {weekOverWeek.headline}
        </Text>
        <Text className="text-[13px] leading-snug" style={{ color: wowTone.textMuted }}>
          {weekOverWeek.detail}
        </Text>

        {weekOverWeek.hasCurrentData && weekOverWeek.hasPreviousData ? (
          <View className="flex flex-row gap-[8px] pt-[2px]">
            <View className="flex-1 min-w-0 rounded-[10px] bg-white/85 px-[6px] py-[8px] flex flex-col items-center gap-[2px]">
              <Text className="text-[12px] font-bold text-[#5C6661] text-center leading-tight">
                {l('historyScoreLabel')}
              </Text>
              <Text
                className="text-[15px] font-black text-center leading-tight whitespace-nowrap"
                style={{
                  color: weekOverWeek.scoreDelta >= 0 ? TONES.safe.text : TONES.danger.text,
                }}
              >
                {weekOverWeek.scoreDelta >= 0
                  ? `+${weekOverWeek.scoreDelta}`
                  : String(weekOverWeek.scoreDelta)}
                {l('historyScoreUnit')}
              </Text>
            </View>
            <View className="flex-1 min-w-0 rounded-[10px] bg-white/85 px-[6px] py-[8px] flex flex-col items-center gap-[2px]">
              <Text className="text-[12px] font-bold text-[#5C6661] text-center leading-tight">
                {l('historyRedLabel')}
              </Text>
              <Text
                className="text-[15px] font-black text-center leading-tight whitespace-nowrap"
                style={{
                  color: weekOverWeek.redDelta <= 0 ? TONES.safe.text : TONES.danger.text,
                }}
              >
                {weekOverWeek.redDelta > 0
                  ? `+${weekOverWeek.redDelta}`
                  : String(weekOverWeek.redDelta)}
                {l('historyRedUnit')}
              </Text>
            </View>
            <View className="flex-1 min-w-0 rounded-[10px] bg-white/85 px-[6px] py-[8px] flex flex-col items-center gap-[2px]">
              <Text className="text-[12px] font-bold text-[#5C6661] text-center leading-tight">
                {l('historyGreenPctLabel')}
              </Text>
              <Text
                className="text-[15px] font-black text-center leading-tight whitespace-nowrap"
                style={{
                  color:
                    weekOverWeek.greenPercentDelta >= 0
                      ? TONES.safe.text
                      : TONES.caution.text,
                }}
              >
                {weekOverWeek.greenPercentDelta >= 0
                  ? `+${weekOverWeek.greenPercentDelta}%`
                  : `${weekOverWeek.greenPercentDelta}%`}
              </Text>
            </View>
          </View>
        ) : null}
      </View>

      <View className="rounded-[14px] bg-[#F3F0E8] px-[10px] py-[12px] flex flex-col gap-[8px]">
        <View className="flex flex-row items-center justify-between gap-[8px] px-[4px]">
          <Text className="text-[13px] font-bold text-[#3D4742] flex-1 min-w-0 leading-snug">
            {l('historyDailyScoreTitle')}
          </Text>
          <Text className="text-[12px] font-bold text-[#6E7873] shrink-0 whitespace-nowrap">0–100</Text>
        </View>

        <View className="flex flex-row items-end gap-[4px] min-h-[136px] pt-[14px]">
          {trendPoints.map((pt) => {
            const hasScore = pt.score !== null;
            const barH = hasScore ? Math.max(14, Math.round((pt.score! / 100) * 76)) : 6;
            const barColor = !hasScore
              ? '#CBD5E1'
              : pt.redCount > 0 && pt.score! < 60
                ? TONES.danger.solid
                : pt.score! >= 80 && pt.redCount === 0
                  ? TONES.safe.solid
                  : TONES.caution.solid;
            return (
              <View
                key={pt.dateKey}
                className="flex-1 min-w-0 flex flex-col items-center justify-end gap-[4px] h-full"
              >
                <Text className="text-[11px] font-bold text-[#4A5550] leading-none whitespace-nowrap">
                  {hasScore ? String(pt.score) : '-'}
                </Text>
                <View
                  className="w-full max-w-[26px] rounded-t-[6px] rounded-b-[3px]"
                  style={{ height: `${barH}px`, backgroundColor: barColor }}
                />
                <Text
                  className={`text-[10px] leading-none whitespace-nowrap ${
                    pt.isToday ? 'font-black text-[#15528C]' : 'font-bold text-[#6E7873]'
                  }`}
                >
                  {pt.label}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}
