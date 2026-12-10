import { Input, Text, View } from '@tarojs/components';
import { Icon } from '../../../components/Icon';
import { useI18n } from '../../../platform/i18n';
import { pick } from '../../../i18n/local';
import type { BarcodeErrorKind } from '../../../services/barcode';
import { CARD_SHADOW, UI } from '../../../styles/ui';
import { TONES, TYPE, WEIGHT } from '../../../lib/src/theme';

export interface PendingBarcodeFallback {
  code: string;
  kind: BarcodeErrorKind;
  productName?: string;
  message: string;
}

interface BarcodeScanCardProps {
  barcodeInput: string;
  onBarcodeInputChange: (val: string) => void;
  onScanBarcode: () => void;
  onLookupBarcode: (code: string) => void;
  pendingBarcode: PendingBarcodeFallback | null;
  onFallbackCamera: () => void;
  onFallbackManual: () => void;
  onDismissPending: () => void;
}

export function BarcodeScanCard({
  barcodeInput,
  onBarcodeInputChange,
  onScanBarcode,
  onLookupBarcode,
  pendingBarcode,
  onFallbackCamera,
  onFallbackManual,
  onDismissPending,
}: BarcodeScanCardProps) {
  const { language } = useI18n();

  return (
    <View className={UI.card} style={CARD_SHADOW}>
      <View className="flex flex-row items-center gap-[8px]">
        <Icon name="target" size={24} style={{ color: '#15528C' }} />
        <Text className={`${TYPE.title} ${WEIGHT.strong} text-[#1C2421]`}>
          {pick(language, 'scanBarcodeTitle')}
        </Text>
      </View>
      <Text className={`${TYPE.body} ${WEIGHT.normal} text-[#4A5550] leading-snug`}>
        {pick(language, 'scanBarcodeBody')}
      </Text>

      <View
        className="w-full min-h-[54px] px-[14px] py-[10px] rounded-[14px] flex flex-row items-center justify-center gap-[8px] bg-[#15528C]"
        hoverClass="lb-press"
        hoverStayTime={100}
        onClick={onScanBarcode}
      >
        <Icon name="target" size={20} style={{ color: '#ffffff' }} />
        <Text className={`${TYPE.body} ${WEIGHT.strong} text-white leading-tight`}>
          {pick(language, 'scanBarcodeBtn')}
        </Text>
      </View>

      <View className="flex flex-row items-center gap-[8px]">
        <Input
          type="number"
          className="flex-1 min-w-0 min-h-[46px] rounded-[12px] border border-[#D9D3C7] bg-[#F7F5F0] px-[12px] text-[15px] text-[#1C2421]"
          value={barcodeInput}
          placeholder={pick(language, 'scanBarcodeInputPlaceholder')}
          placeholderClass="text-[14px] text-slate-400"
          maxlength={18}
          onInput={(e) => onBarcodeInputChange(e.detail.value)}
        />
        <View
          className={`min-h-[46px] px-[14px] shrink-0 ${UI.btnSecondary}`}
          hoverClass="lb-press"
          hoverStayTime={100}
          onClick={() => onLookupBarcode(barcodeInput)}
        >
          <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#15528C]`}>
            {pick(language, 'scanBarcodeQueryBtn')}
          </Text>
        </View>
      </View>

      {pendingBarcode ? (
        <View
          className="w-full rounded-[14px] border-[2px] p-[14px] flex flex-col gap-[10px]"
          style={{ backgroundColor: TONES.caution.bg, borderColor: TONES.caution.border }}
        >
          <View className="flex flex-row items-start gap-[8px]">
            <Icon name="info" size={22} style={{ color: TONES.caution.solid }} />
            <View className="flex flex-col gap-[3px] flex-1 min-w-0">
              <Text className={`${TYPE.body} ${WEIGHT.strong}`} style={{ color: TONES.caution.text }}>
                {pendingBarcode.kind === 'network' || pendingBarcode.kind === 'server'
                  ? pick(language, 'scanBarcodeNetworkFallbackTitle')
                  : pick(language, 'scanBarcodeFallbackTitle')}
                （{pendingBarcode.code}）
              </Text>
              {pendingBarcode.productName ? (
                <Text className="text-[13px] font-bold" style={{ color: TONES.caution.text }}>
                  {pendingBarcode.productName}
                </Text>
              ) : null}
              <Text className={`${TYPE.body} ${WEIGHT.normal} leading-snug`} style={{ color: TONES.caution.text }}>
                {pendingBarcode.message}
              </Text>
              <Text className="text-[13px] leading-snug" style={{ color: TONES.caution.textMuted }}>
                {pick(language, 'scanBarcodeFallbackHint')}
              </Text>
            </View>
          </View>
          <View className="flex flex-row flex-wrap items-center gap-[8px]">
            <View
              className="flex-1 min-w-[120px] min-h-[46px] px-[12px] rounded-[12px] flex flex-row items-center justify-center gap-[6px] bg-[#15528C]"
              hoverClass="lb-press"
              onClick={onFallbackCamera}
            >
              <Icon name="camera" size={18} style={{ color: '#ffffff' }} />
              <Text className="text-[14px] font-bold text-white">
                {pick(language, 'scanBarcodeFallbackPhotoBtn')}
              </Text>
            </View>
            <View
              className="flex-1 min-w-[120px] min-h-[46px] px-[12px] rounded-[12px] border border-[#15528C] bg-white flex flex-row items-center justify-center gap-[6px]"
              hoverClass="lb-press"
              onClick={onFallbackManual}
            >
              <Icon name="file-text" size={18} style={{ color: '#15528C' }} />
              <Text className="text-[14px] font-bold text-[#15528C]">
                {pick(language, 'scanBarcodeFallbackManualBtn')}
              </Text>
            </View>
            <View
              className="min-h-[46px] px-[12px] rounded-[12px] border border-[#C9C2B4] bg-white flex items-center justify-center"
              hoverClass="lb-press"
              onClick={onDismissPending}
            >
              <Text className="text-[14px] font-bold text-[#5C6661]">
                {pick(language, 'cancel')}
              </Text>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}
