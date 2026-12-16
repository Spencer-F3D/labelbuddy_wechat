import { Text, View } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../platform/i18n';
import { navigateBackSafe } from '../../platform/navigation';
import { getPrivacyPolicy, LEGAL_CONTACT_REPO } from '../../data/privacyPolicy';
import { CARD_SHADOW, UI } from '../../styles/ui';
import { TONES, TYPE, WEIGHT } from '../../lib/src/theme';

export default function PrivacyPolicyPage() {
  const { l, language } = useI18n();
  const doc = getPrivacyPolicy(language);

  const handleCopyContact = () => {
    Taro.setClipboardData({
      data: LEGAL_CONTACT_REPO,
      success: () => {
        Taro.showToast({
          title: l('privacyLinkCopied'),
          icon: 'success',
        });
      },
    });
  };

  const footer = (
    <View
      className={UI.btnPrimary}
      hoverClass="lb-press"
      onClick={() => navigateBackSafe()}
    >
      <Icon name="check" size={20} style={{ color: '#ffffff' }} />
      <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-white`}>
        {l('privacyBackBtn')}
      </Text>
    </View>
  );

  return (
    <Page showMenu={false} footer={footer}>
      {/* ══ 標題與版本資訊 ═══════════════════════════════════════ */}
      <View className="flex flex-col gap-[8px] px-[2px]">
        <View className="flex flex-row flex-wrap items-center gap-[8px]">
          <View className="max-w-full px-[10px] py-[3px] rounded-[14px] bg-[#EDF4FB] border border-[#BFD6EE]">
            <Text className="text-[12px] font-bold text-[#15528C]">
              {doc.version} · {doc.updatedAt}
            </Text>
          </View>
          <View className="max-w-full px-[10px] py-[3px] rounded-[14px] bg-[#E6EFE9] border border-[#C3DBC9]">
            <Text className="text-[12px] font-bold text-[#225838]">{doc.operatorLabel}</Text>
          </View>
        </View>
        <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-[#1C2421] leading-tight`}>
          {doc.title}
        </Text>
        <Text className={`${TYPE.body} ${WEIGHT.normal} text-[#4A5550] leading-relaxed`}>
          {doc.subtitle}
        </Text>
      </View>

      {/* ══ 重點摘要卡 ═══════════════════════════════════════════ */}
      <View
        className="w-full rounded-[18px] border p-[16px] flex flex-col gap-[8px]"
        style={{ backgroundColor: TONES.safe.bg, borderColor: TONES.safe.border }}
      >
        <View className="flex flex-row items-center gap-[8px]">
          <Icon name="shield-check" size={22} style={{ color: TONES.safe.solid }} />
          <Text className={`${TYPE.emphasis} ${WEIGHT.strong} flex-1 min-w-0 leading-snug`} style={{ color: TONES.safe.text }}>
            {l('privacyHighlightsTitle')}
          </Text>
        </View>
        {doc.summaryPoints.map((pt, idx) => (
          <Text
            key={idx}
            className={`${TYPE.body} ${WEIGHT.normal} leading-snug`}
            style={{ color: TONES.safe.textMuted }}
          >
            • {pt}
          </Text>
        ))}
        <Text className="text-[13px] font-bold pt-[4px]" style={{ color: TONES.safe.text }}>
          {l('privacyApplicableLaw')}
          {doc.jurisdictionLabel}
        </Text>
      </View>

      {/* ══ 完整條款章節 ═════════════════════════════════════════ */}
      {doc.sections.map((section) => (
        <View key={section.id} className={UI.card} style={CARD_SHADOW}>
          <Text className={`${TYPE.title} ${WEIGHT.strong} text-[#1C2421]`}>{section.title}</Text>
          <View className="flex flex-col gap-[6px]">
            {section.paragraphs.map((p, i) => (
              <Text
                key={i}
                className={`${TYPE.body} ${WEIGHT.normal} text-[#3D4742] leading-relaxed lb-break-anywhere`}
              >
                {p}
              </Text>
            ))}
          </View>
        </View>
      ))}

      {/* ══ 快速複製聯絡管道 ═════════════════════════════════════ */}
      <View className={UI.card} style={CARD_SHADOW}>
        <Text className={`${TYPE.title} ${WEIGHT.strong} text-[#1C2421]`}>
          {l('privacyContactTitle')}
        </Text>
        <Text className={`${TYPE.body} ${WEIGHT.normal} text-[#4A5550] leading-snug break-all`}>
          {LEGAL_CONTACT_REPO}
        </Text>
        <View className={UI.btnSecondary} hoverClass="lb-press" onClick={handleCopyContact}>
          <Icon name="copy" size={18} style={{ color: '#15528C' }} />
          <Text className="text-[15px] font-bold text-[#15528C]">
            {l('privacyCopyLinkBtn')}
          </Text>
        </View>
      </View>
    </Page>
  );
}
