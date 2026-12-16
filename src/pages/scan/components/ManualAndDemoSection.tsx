import { Text, Textarea, View } from '@tarojs/components';
import { ValidationBanner } from '../../../components/ValidationBanner';
import { useI18n } from '../../../platform/i18n';
import { pick } from '../../../i18n/local';
import { CARD_SHADOW, UI } from '../../../styles/ui';
import { CARD_BASE, TONES, TYPE, WEIGHT } from '../../../lib/src/theme';

interface ManualAndDemoSectionProps {
  text: string;
  manualFocus: boolean;
  manualFieldError: boolean;
  showManualErrorBanner: boolean;
  errorMsg: string;
  errorPulse: number;
  onBlurManual: () => void;
  onTextChange: (nextVal: string) => void;
  onSelectDemo: (kind: 'ramen' | 'oat') => void;
}

export function ManualAndDemoSection({
  text,
  manualFocus,
  manualFieldError,
  showManualErrorBanner,
  errorMsg,
  errorPulse,
  onBlurManual,
  onTextChange,
  onSelectDemo,
}: ManualAndDemoSectionProps) {
  const { language } = useI18n();

  return (
    <>
      {/* ── 手動輸入 ───────────────────────────────────────────── */}
      <View id="manual-input-card" className={UI.card} style={CARD_SHADOW}>
        <Text className={`${TYPE.title} ${WEIGHT.strong} text-[#1C2421]`}>
          {pick(language, 'manualTitle')}
        </Text>
        <Text className={`${TYPE.body} ${WEIGHT.normal} text-[#4A5550] leading-snug`}>
          {pick(language, 'manualHint')}
        </Text>
        <Textarea
          className={`box-border w-full max-w-full min-w-0 rounded-[14px] p-[12px] text-[16px] text-[#1C2421] leading-snug ${
            manualFieldError
              ? 'border-[2px] border-[#A32D2D] bg-[#FDF1F1]'
              : 'border border-[#D9D3C7] bg-[#F7F5F0]'
          }`}
          style={{ minHeight: '200px', boxSizing: 'border-box' }}
          value={text}
          focus={manualFocus}
          onBlur={onBlurManual}
          // ⚠️ 小程序 Textarea 的 onInput 回傳事件物件，值在 detail.value
          onInput={(e) => onTextChange(e.detail.value)}
          placeholder={pick(language, 'manualPlaceholder')}
          placeholderClass="text-[16px] text-slate-400"
          maxlength={-1}
          disableDefaultPadding
        />
        {showManualErrorBanner ? (
          <ValidationBanner id="scan-error-banner" message={errorMsg} pulseKey={errorPulse} />
        ) : null}
      </View>

      {/* ── 示範標籤 ───────────────────────────────────────────── */}
      <View className={`${CARD_BASE} p-[16px] flex flex-col gap-[10px]`}>
        <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>
          {pick(language, 'demoTitle')}
        </Text>
        <View className="flex flex-col gap-[8px]">
          <View
            className="min-h-[64px] rounded-[12px] bg-slate-50 border-[2px] border-slate-300 px-[14px] py-[10px] flex flex-row items-center justify-between gap-[10px]"
            onClick={() => onSelectDemo('ramen')}
          >
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-900 flex-1 min-w-0 leading-snug`}>
              {pick(language, 'demoRamen')}
            </Text>
            <Text className={`${TYPE.body} ${WEIGHT.strong} shrink-0 text-right`} style={{ color: TONES.danger.text }}>
              {pick(language, 'demoRamenTag')}
            </Text>
          </View>
          <View
            className="min-h-[64px] rounded-[12px] bg-slate-50 border-[2px] border-slate-300 px-[14px] py-[10px] flex flex-row items-center justify-between gap-[10px]"
            onClick={() => onSelectDemo('oat')}
          >
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-900 flex-1 min-w-0 leading-snug`}>
              {pick(language, 'demoOat')}
            </Text>
            <Text className={`${TYPE.body} ${WEIGHT.strong} shrink-0 text-right`} style={{ color: TONES.safe.text }}>
              {pick(language, 'demoOatTag')}
            </Text>
          </View>
        </View>
      </View>
    </>
  );
}
