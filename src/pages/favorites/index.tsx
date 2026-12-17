import { useEffect, useMemo, useState } from 'react';
import { Input, Text, View } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../platform/i18n';
import { navigateToPage } from '../../platform/navigation';
import { useApp } from '../../store/AppStore';
import { pick, type LocalKey } from '../../i18n/local';
import { buildConditionNames } from '../../services/analyze';
import { speakText, stopSpeech } from '../../services/tts';
import { normalizeNutrientUnit } from '../../utils/units';
import {
  type FavoriteCategory,
  type FavoriteSortMode,
  buildFavoritesShareText,
  countFavoritesByCategory,
  evaluateFavoriteConditionStatus,
  inferFavoriteCategory,
  queryFavorites,
} from '../../data/favorites';
import { CARD_SHADOW, UI } from '../../styles/ui';
import { TONES, TYPE, WEIGHT } from '../../lib/src/theme';

const CATEGORY_OPTIONS: Array<{ id: FavoriteCategory; labelKey: LocalKey }> = [
  { id: 'all', labelKey: 'favCatAll' },
  { id: 'beverage', labelKey: 'favCatBeverage' },
  { id: 'grain', labelKey: 'favCatGrain' },
  { id: 'snack', labelKey: 'favCatSnack' },
  { id: 'seasoning', labelKey: 'favCatSeasoning' },
  { id: 'other', labelKey: 'favCatOther' },
];

const SORT_OPTIONS: Array<{ id: FavoriteSortMode; labelKey: LocalKey }> = [
  { id: 'recent', labelKey: 'favSortRecent' },
  { id: 'name', labelKey: 'favSortName' },
  { id: 'review_first', labelKey: 'favSortReview' },
];

function formatSavedDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export default function FavoritesPage() {
  const { l, language } = useI18n();
  const { settings, favorites, removeFavorite, clearFavorites } = useApp();

  const [keyword, setKeyword] = useState('');
  const [category, setCategory] = useState<FavoriteCategory>('all');
  const [sortMode, setSortMode] = useState<FavoriteSortMode>('recent');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  const currentConditionNames = useMemo(
    () => buildConditionNames(settings.selectedConditions, settings.customCondition),
    [settings.selectedConditions, settings.customCondition],
  );

  const categoryCounts = useMemo(() => countFavoritesByCategory(favorites), [favorites]);

  const visibleCategoryOptions = useMemo(
    () =>
      CATEGORY_OPTIONS.filter(
        (opt) => opt.id === 'all' || opt.id === category || categoryCounts[opt.id] > 0,
      ),
    [category, categoryCounts],
  );

  const filtered = useMemo(
    () =>
      queryFavorites(favorites, {
        keyword,
        category,
        sort: sortMode,
        currentConditionNames,
      }),
    [favorites, keyword, category, sortMode, currentConditionNames],
  );

  const onCopyList = () => {
    const shareText = buildFavoritesShareText(favorites, language);
    Taro.setClipboardData({
      data: shareText,
      success: () => {
        Taro.showToast({
          title: pick(language, 'favCopiedToast'),
          icon: 'success',
        });
      },
    });
  };

  const onClearAll = async () => {
    const res = await Taro.showModal({
      title: pick(language, 'favClearBtn'),
      content: pick(language, 'favClearConfirm'),
      confirmText: pick(language, 'confirm'),
      cancelText: pick(language, 'cancel'),
      confirmColor: '#A32D2D',
    });
    if (!res.confirm) return;
    stopSpeech();
    setSpeakingId(null);
    clearFavorites();
    Taro.showToast({ title: pick(language, 'done'), icon: 'success' });
  };

  return (
    <Page>
      {/* ══ 頁首 ═════════════════════════════════════════════════ */}
      <View className="flex flex-col gap-[4px] px-[2px]">
        <View className="flex flex-row flex-wrap items-center justify-between gap-[8px]">
          <View className="flex flex-row items-center gap-[8px] flex-1 min-w-0">
            <Icon name="shield-check" size={24} style={{ color: TONES.safe.solid }} />
            <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-[#1C2421] flex-1 min-w-0 leading-snug`}>
              {pick(language, 'favPageTitle')}
            </Text>
          </View>
          {favorites.length > 0 ? (
            <Text className="text-[14px] font-bold px-[10px] py-[3px] rounded-full bg-[#EAF6EF] text-[#1E6B43] shrink-0 whitespace-nowrap">
              {pick(language, 'favHomeCount').split('{n}').join(String(favorites.length))}
            </Text>
          ) : null}
        </View>
        <Text className={`${TYPE.body} ${WEIGHT.normal} text-[#5C6661] leading-snug`}>
          {pick(language, 'favPageSubtitle')}
        </Text>
      </View>

      {/* ══ 搜尋、分類與排序欄 ═══════════════════════════════════ */}
      {favorites.length > 0 ? (
        <View className={UI.card} style={CARD_SHADOW}>
          <Input
            className="box-border w-full h-[48px] py-[8px] rounded-[12px] border border-[#D9D3C7] bg-[#F7F5F0] px-[12px] text-[15px] text-[#1C2421]"
            value={keyword}
            placeholder={pick(language, 'favSearchPlaceholder')}
            placeholderClass="text-[14px] text-slate-400"
            onInput={(e) => setKeyword(e.detail.value)}
          />

          <View className="flex flex-row flex-wrap items-center gap-[6px]">
            {visibleCategoryOptions.map((opt) => {
              const active = category === opt.id;
              return (
                <View
                  key={opt.id}
                  className={`px-[12px] py-[6px] rounded-full border ${
                    active
                      ? 'bg-[#15528C] border-[#15528C]'
                      : 'bg-[#F7F5F0] border-[#D9D3C7]'
                  }`}
                  hoverClass="lb-press"
                  onClick={() => setCategory(opt.id)}
                >
                  <Text
                    className={`text-[13px] font-bold ${
                      active ? 'text-white' : 'text-[#3D4742]'
                    }`}
                  >
                    {pick(language, opt.labelKey)} ({categoryCounts[opt.id]})
                  </Text>
                </View>
              );
            })}
          </View>

          <View className="flex flex-row flex-wrap items-center gap-[6px] pt-[2px]">
            {SORT_OPTIONS.map((opt) => {
              const active = sortMode === opt.id;
              return (
                <View
                  key={opt.id}
                  className={`px-[10px] py-[5px] rounded-[10px] border ${
                    active
                      ? 'bg-[#EDF4FB] border-[#15528C]'
                      : 'bg-white border-[#E5E0D5]'
                  }`}
                  hoverClass="lb-press"
                  onClick={() => setSortMode(opt.id)}
                >
                  <Text
                    className={`text-[13px] font-bold ${
                      active ? 'text-[#15528C]' : 'text-[#5C6661]'
                    }`}
                  >
                    {pick(language, opt.labelKey)}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* ══ 空狀態 ═══════════════════════════════════════════════ */}
      {favorites.length === 0 ? (
        <View className={`${UI.card} items-center py-[28px]`} style={CARD_SHADOW}>
          <View
            className="w-[56px] h-[56px] rounded-full flex items-center justify-center"
            style={{ backgroundColor: TONES.safe.bg }}
          >
            <Icon name="shield-check" size={30} style={{ color: TONES.safe.solid }} />
          </View>
          <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-[#1C2421] text-center`}>
            {pick(language, 'favEmptyTitle')}
          </Text>
          <Text className={`${TYPE.body} ${WEIGHT.normal} text-[#5C6661] text-center leading-snug`}>
            {pick(language, 'favEmptyBody')}
          </Text>
          <View
            className="mt-[4px] max-w-full px-[20px] py-[10px] min-h-[48px] rounded-[14px] bg-[#15528C] flex flex-row items-center justify-center gap-[8px]"
            hoverClass="lb-press"
            onClick={() => navigateToPage('/pages/scan/index')}
          >
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-white`}>
              {pick(language, 'favEmptyCta')}
            </Text>
            <Icon name="arrow-right" size={18} style={{ color: '#ffffff' }} />
          </View>
        </View>
      ) : null}

      {/* ══ 搜尋無結果 ═══════════════════════════════════════════ */}
      {favorites.length > 0 && filtered.length === 0 ? (
        <View className={`${UI.card} items-center py-[24px]`} style={CARD_SHADOW}>
          <Text className={`${TYPE.body} ${WEIGHT.normal} text-[#5C6661] text-center`}>
            {pick(language, 'favEmptyFilter')}
          </Text>
        </View>
      ) : null}

      {/* ══ 收藏清單 ═════════════════════════════════════════════ */}
      {filtered.map((item) => {
        const isOpen = !!expanded[item.id];
        const isSpeaking = speakingId === item.id;
        const conditionStatus = evaluateFavoriteConditionStatus(item, currentConditionNames);
        const conditionsChanged = conditionStatus === 'needs_review';
        const itemCategory = inferFavoriteCategory(item);
        const categoryOpt = CATEGORY_OPTIONS.find((c) => c.id === itemCategory);
        const facts = (item.nutrientFacts ?? []).slice(0, 3);

        return (
          <View key={item.id} className={UI.card} style={CARD_SHADOW}>
            <View
              className="flex flex-row items-start gap-[10px]"
              onClick={() => setExpanded((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
            >
              <View
                className="w-[28px] h-[28px] rounded-full flex items-center justify-center shrink-0 mt-[2px]"
                style={{ backgroundColor: TONES.safe.solid }}
              >
                <Icon name="check-circle-2" size={18} style={{ color: '#ffffff' }} />
              </View>
              <View className="flex flex-col gap-[4px] flex-1 min-w-0">
                <View className="flex flex-row items-center justify-between gap-[8px]">
                  <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-[#1C2421] flex-1 min-w-0`}>
                    {item.foodName}
                  </Text>
                  <Text className="text-[12px] font-bold text-[#6E7873] shrink-0">
                    {formatSavedDate(item.savedAt)}
                  </Text>
                </View>
                <Text className="text-[14px] font-bold leading-snug" style={{ color: TONES.safe.textMuted }}>
                  {item.warningTitle}
                </Text>
                {facts.length > 0 ? (
                  <View className="flex flex-row flex-wrap gap-[6px] pt-[2px]">
                    {facts.map((f, idx) => (
                      <Text
                        key={`${f.name}-${idx}`}
                        className="text-[13px] font-bold px-[8px] py-[2px] rounded-full bg-[#F3F0E8] text-[#3D4742]"
                      >
                        {f.name} {f.value} {normalizeNutrientUnit(f.unit)}
                      </Text>
                    ))}
                  </View>
                ) : null}

                {/* ── 分類與當初收藏把關病症（免展開即可確認） ───────── */}
                <View className="flex flex-row flex-wrap items-center gap-[6px] pt-[4px]">
                  {categoryOpt ? (
                    <Text className="max-w-full text-[12px] font-bold px-[8px] py-[2px] rounded-full bg-[#EDF4FB] text-[#15528C]">
                      {pick(language, categoryOpt.labelKey)}
                    </Text>
                  ) : null}
                  {item.checkedConditions.length > 0 ? (
                    <Text className="max-w-full text-[12px] font-bold px-[8px] py-[4px] rounded-[10px] bg-[#EAF6EF] text-[#1E6B43] leading-snug">
                      {pick(language, 'favCheckedWith')}：{item.checkedConditions.join('、')}
                    </Text>
                  ) : (
                    <Text className="max-w-full text-[12px] font-bold px-[8px] py-[2px] rounded-full bg-[#F1F5F9] text-[#5C6661]">
                      {pick(language, 'favCheckedWith')}：{pick(language, 'favConditionGeneral')}
                    </Text>
                  )}
                  {conditionStatus === 'needs_review' ? (
                    <Text
                      className="max-w-full text-[12px] font-bold px-[8px] py-[2px] rounded-full"
                      style={{ backgroundColor: TONES.caution.bg, color: TONES.caution.text }}
                    >
                      {pick(language, 'favConditionReviewBadge')}
                    </Text>
                  ) : conditionStatus === 'match' ? (
                    <Text className="max-w-full text-[12px] font-bold px-[8px] py-[2px] rounded-full bg-[#EAF6EF] text-[#1E6B43]">
                      {pick(language, 'favConditionMatchBadge')}
                    </Text>
                  ) : null}
                </View>
              </View>
              <Icon
                name={isOpen ? 'chevron-up' : 'chevron-down'}
                size={22}
                style={{ color: '#94a3b8' }}
              />
            </View>

            {isOpen ? (
              <View className="flex flex-col gap-[10px] border-t border-[#E5E0D5] pt-[10px]">
                <Text className={`${TYPE.body} ${WEIGHT.normal} text-[#3D4742] leading-snug`}>
                  {item.plainSummary}
                </Text>

                {item.checkedConditions.length > 0 ? (
                  <View className="flex flex-col gap-[6px]">
                    <Text className="text-[13px] font-bold text-[#5C6661]">
                      {pick(language, 'favCheckedWith')}：
                    </Text>
                    <View className="flex flex-row flex-wrap gap-[6px]">
                      {item.checkedConditions.map((c) => (
                        <Text
                          key={c}
                          className="text-[13px] font-bold px-[8px] py-[2px] rounded-full bg-[#EAF6EF] text-[#1E6B43]"
                        >
                          {c}
                        </Text>
                      ))}
                    </View>
                  </View>
                ) : null}

                {conditionsChanged ? (
                  <View
                    className="rounded-[12px] border p-[10px] flex flex-row items-start gap-[8px]"
                    style={{ backgroundColor: TONES.caution.bg, borderColor: TONES.caution.border }}
                  >
                    <Icon name="info" size={18} style={{ color: TONES.caution.solid }} />
                    <Text className="text-[13px] font-bold leading-snug flex-1 min-w-0" style={{ color: TONES.caution.text }}>
                      {pick(language, 'favConditionChangedHint')}
                    </Text>
                  </View>
                ) : null}

                <View className="flex flex-row flex-wrap gap-[8px] pt-[2px]">
                  <View
                    className={`flex-1 min-w-[120px] min-h-[44px] px-[10px] py-[8px] rounded-[12px] border-[1.5px] flex flex-row items-center justify-center gap-[6px] ${
                      isSpeaking
                        ? 'bg-[#15528C] border-[#15528C]'
                        : 'bg-[#EDF4FB] border-[#BFD6EE]'
                    }`}
                    hoverClass="lb-press"
                    onClick={() => {
                      if (isSpeaking) {
                        stopSpeech();
                        setSpeakingId(null);
                        return;
                      }
                      const speech = [item.foodName, item.warningTitle, item.plainSummary]
                        .filter(Boolean)
                        .join(l('punctuationPeriod'));
                      const started = speakText(speech, language, {
                        onStart: () => setSpeakingId(item.id),
                        onEnd: () => setSpeakingId(null),
                        onError: () => setSpeakingId(null),
                      });
                      if (!started) setSpeakingId(null);
                    }}
                  >
                    <Icon
                      name={isSpeaking ? 'volume-x' : 'volume-2'}
                      size={18}
                      style={{ color: isSpeaking ? '#ffffff' : '#15528C' }}
                    />
                    <Text className={`text-[14px] font-bold text-center leading-tight ${isSpeaking ? 'text-white' : 'text-[#15528C]'}`}>
                      {isSpeaking ? l('stopReading') : l('readAloud')}
                    </Text>
                  </View>

                  <View
                    className="min-h-[44px] px-[14px] py-[8px] rounded-[12px] border border-[#F2CACA] bg-[#FDF1F1] flex items-center justify-center shrink-0"
                    hoverClass="lb-press"
                    onClick={() => {
                      if (isSpeaking) {
                        stopSpeech();
                        setSpeakingId(null);
                      }
                      removeFavorite(item.id);
                      Taro.showToast({
                        title: pick(language, 'favRemovedToast'),
                        icon: 'none',
                      });
                    }}
                  >
                    <Text className="text-[14px] font-bold text-[#A32D2D] text-center leading-tight">
                      {pick(language, 'favRemoveBtn')}
                    </Text>
                  </View>
                </View>
              </View>
            ) : null}
          </View>
        );
      })}

      {/* ══ 底部操作（複製給家人／清空） ═════════════════════════ */}
      {favorites.length > 0 ? (
        <View className="flex flex-col gap-[10px]">
          <View className={UI.btnSecondary} hoverClass="lb-press" onClick={onCopyList}>
            <Icon name="copy" size={18} style={{ color: '#15528C' }} />
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#15528C]`}>
              {pick(language, 'favCopyBtn')}
            </Text>
          </View>

          <View
            className="w-full min-h-[54px] px-[14px] py-[10px] rounded-[14px] border-[2px] border-[#A32D2D] bg-white flex flex-row items-center justify-center gap-[8px]"
            hoverClass="lb-press"
            onClick={onClearAll}
          >
            <Icon name="trash-2" size={20} style={{ color: '#A32D2D' }} />
            <Text className={`${TYPE.body} ${WEIGHT.strong}`} style={{ color: '#A32D2D' }}>
              {pick(language, 'favClearBtn')}
            </Text>
          </View>
        </View>
      ) : null}
    </Page>
  );
}
