import { Button, Text, View } from '@tarojs/components';
import { Icon } from '../../../components/Icon';
import { useI18n } from '../../../platform/i18n';
import { pick } from '../../../i18n/local';
import { CARD_SHADOW, UI } from '../../../styles/ui';
import type { LatestHealthSnapshot } from '../../../services/healthKit';
import { RISK_TONE, TONES, TYPE, WEIGHT } from '../../../lib/src/theme';
import type { TranslationKey } from '../../../lib/src/i18n/translations';

export interface HistoryWeeklyStats {
  total: number;
  hasData: boolean;
  tone: 'safe' | 'caution' | 'danger' | 'neutral';
  letter: string;
  titleKey: TranslationKey;
  score: number;
  greenPercent: number;
  yellowPercent: number;
  redPercent: number;
}

interface WeeklyOverviewCardProps {
  stats: HistoryWeeklyStats;
  healthSnapshot: LatestHealthSnapshot;
  onCopyWeeklyReport: () => void;
}

export function WeeklyOverviewCard({
  stats,
  healthSnapshot,
  onCopyWeeklyReport,
}: WeeklyOverviewCardProps) {
  const { t, l, language } = useI18n();

  return (
    <View className={UI.card} style={CARD_SHADOW}>
      <View className="flex flex-row items-center justify-between gap-[8px]">
        <View className="flex flex-row items-center gap-[8px] flex-1 min-w-0">
          <Icon name="calendar-range" size={26} style={{ color: '#334155' }} />
          <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900 flex-1 min-w-0 leading-snug`}>
            {t('history.sevenDays')}
          </Text>
        </View>
        <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-500 shrink-0`}>
          {stats.total} {t('history.timesUnit')}
        </Text>
      </View>

      {stats.hasData ? (
        <View
          className="flex flex-row items-center gap-[12px] rounded-[12px] border-[2px] p-[12px]"
          style={{
            backgroundColor: TONES[stats.tone].bg,
            borderColor: TONES[stats.tone].border,
          }}
        >
          <View
            className="w-[56px] h-[56px] rounded-full flex items-center justify-center shrink-0"
            style={{ backgroundColor: TONES[stats.tone].solid }}
          >
            <Text className="text-[24px] font-black" style={{ color: '#ffffff' }}>
              {stats.letter}
            </Text>
          </View>
          <View className="flex flex-col gap-[2px] flex-1 min-w-0">
            <Text className={`${TYPE.emphasis} ${WEIGHT.strong} leading-snug`} style={{ color: TONES[stats.tone].text }}>
              {t(stats.titleKey)}
            </Text>
            <Text className={`${TYPE.body} ${WEIGHT.normal} leading-snug`} style={{ color: TONES[stats.tone].textMuted }}>
              {t('history.gradeBadge', { letter: stats.letter, title: t(stats.titleKey) })}
            </Text>
          </View>
        </View>
      ) : (
        <View className="flex flex-col items-center gap-[10px] py-[24px]">
          <Icon name="file-text" size={40} style={{ color: '#94a3b8' }} />
          <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-slate-700`}>
            {pick(language, 'historyEmptyTitle')}
          </Text>
          <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-500 text-center leading-snug`}>
            {pick(language, 'historyEmptyBody')}
          </Text>
        </View>
      )}

      {stats.hasData ? (
        (() => {
          const gDeg = Math.round((stats.greenPercent / 100) * 360);
          const yEndDeg = Math.round(((stats.greenPercent + stats.yellowPercent) / 100) * 360);
          const gColor = TONES[RISK_TONE.green].solid;
          const yColor = TONES[RISK_TONE.yellow].solid;
          const rColor = TONES[RISK_TONE.red].solid;
          return (
            <View className="w-full rounded-[14px] bg-[#F3F0E8] p-[12px] flex flex-row items-center gap-[14px]">
              <View
                className="w-[88px] h-[88px] rounded-full p-[9px] flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: rColor,
                  backgroundImage: `conic-gradient(${gColor} 0deg ${gDeg}deg, ${yColor} ${gDeg}deg ${yEndDeg}deg, ${rColor} ${yEndDeg}deg 360deg)`,
                }}
              >
                <View className="w-full h-full rounded-full bg-white flex flex-col items-center justify-center">
                  <Text className="text-[17px] font-black text-[#1C2421] leading-none">
                    {stats.score}
                  </Text>
                  <Text className="text-[11px] font-bold text-[#5C6661]">
                    {l('historyPtsUnit')}
                  </Text>
                </View>
              </View>

              <View className="flex flex-col gap-[6px] flex-1 min-w-0">
                {(['green', 'yellow', 'red'] as const).map((k) => {
                  const pct =
                    k === 'green'
                      ? stats.greenPercent
                      : k === 'yellow'
                        ? stats.yellowPercent
                        : stats.redPercent;
                  return (
                    <View key={k} className="flex flex-row items-center gap-[8px]">
                      <View
                        className="w-[10px] h-[10px] rounded-full shrink-0"
                        style={{ backgroundColor: TONES[RISK_TONE[k]].solid }}
                      />
                      <Text
                        className={`${TYPE.body} ${WEIGHT.strong}`}
                        style={{ color: TONES[RISK_TONE[k]].text }}
                      >
                        {t(`history.bar${k === 'green' ? 'Green' : k === 'yellow' ? 'Yellow' : 'Red'}` as TranslationKey, {
                          n: pct,
                        })}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })()
      ) : null}

      {stats.hasData ||
      healthSnapshot.bloodPressure ||
      healthSnapshot.oximeter ||
      healthSnapshot.thermometer ? (
        <View className="flex flex-row flex-wrap gap-[8px] pt-[4px]">
          <View
            className={`flex-1 min-w-[130px] px-[10px] py-[8px] ${UI.btnSecondary}`}
            hoverClass="lb-press"
            onClick={onCopyWeeklyReport}
          >
            <Icon name="copy" size={18} style={{ color: '#15528C' }} />
            <Text className="text-[14px] font-bold text-[#15528C] text-center leading-tight">
              {l('historyCopyReportBtn')}
            </Text>
          </View>
          <Button
            openType="share"
            hoverClass="lb-press"
            className="flex-1 min-w-[130px] min-h-[46px] rounded-[14px] border border-[#B7DEC7] bg-[#EAF6EF] px-[10px] py-[8px] flex flex-row items-center justify-center gap-[6px] m-0 leading-normal after:border-none"
          >
            <Icon name="share-2" size={18} style={{ color: '#1E6B43' }} />
            <Text className="text-[14px] font-bold text-[#1E6B43] text-center leading-tight">
              {l('historyShareBtn')}
            </Text>
          </Button>
        </View>
      ) : null}
    </View>
  );
}
