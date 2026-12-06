import { Text, View } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../platform/i18n';
import { getPrivacyPolicy, LEGAL_CONTACT_REPO } from '../../data/privacyPolicy';
import { CARD_SHADOW, UI } from '../../styles/ui';
import { TONES, TYPE, WEIGHT } from '../../lib/src/theme';

export default function PrivacyPolicyPage() {
  const { language } = useI18n();
  const en = language === 'en';
  const doc = getPrivacyPolicy(language);

  const handleCopyContact = () => {
    Taro.setClipboardData({
      data: LEGAL_CONTACT_REPO,
      success: () => {
        Taro.showToast({
          title: en ? 'Contact link copied' : '已複製聯絡網址',
          icon: 'success',
        });
      },
    });
  };

  const footer = (
    <View
      className={UI.btnPrimary}
      hoverClass="lb-press"
      onClick={() => Taro.navigateBack().catch(() => Taro.reLaunch({ url: '/pages/index/index' }))}
    >
      <Icon name="check" size={20} style={{ color: '#ffffff' }} />
      <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-white`}>
        {en ? 'Back' : '我已閱讀，返回'}
      </Text>
    </View>
  );

  return (
    <Page showMenu={false} footer={footer}>
      {/* ══ 標題與版本資訊 ═══════════════════════════════════════ */}
      <View className="flex flex-col gap-[8px] px-[2px]">
        <View className="flex flex-row flex-wrap items-center gap-[8px]">
          <View className="px-[10px] py-[3px] rounded-full bg-[#EDF4FB] border border-[#BFD6EE]">
            <Text className="text-[12px] font-bold text-[#15528C]">
              {doc.version} · {doc.updatedAt}
            </Text>
          </View>
          <View className="px-[10px] py-[3px] rounded-full bg-[#E6EFE9] border border-[#C3DBC9]">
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
          <Text className={`${TYPE.emphasis} ${WEIGHT.strong}`} style={{ color: TONES.safe.text }}>
            {en ? 'Key Privacy Commitments' : '重點摘要'}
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
          {en ? 'Applicable Law: ' : '適用法例：'}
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
                className={`${TYPE.body} ${WEIGHT.normal} text-[#3D4742] leading-relaxed`}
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
          {en ? 'Contact Channel' : '快速聯絡我們'}
        </Text>
        <Text className={`${TYPE.body} ${WEIGHT.normal} text-[#4A5550] leading-snug`}>
          {LEGAL_CONTACT_REPO}
        </Text>
        <View className={UI.btnSecondary} hoverClass="lb-press" onClick={handleCopyContact}>
          <Icon name="copy" size={18} style={{ color: '#15528C' }} />
          <Text className="text-[15px] font-bold text-[#15528C]">
            {en ? 'Copy GitHub Link' : '複製聯絡網址'}
          </Text>
        </View>
      </View>
    </Page>
  );
}
