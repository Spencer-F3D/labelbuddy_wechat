import { useEffect, useState } from 'react';
import { Text, Textarea, View } from '@tarojs/components';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../platform/i18n';
import { useApp } from '../../store/AppStore';
import { getOcrProxyUrl } from '../../services/ocr';
import { buildConditionNames } from '../../services/analyze';
import { evaluateHealthAlerts, getLatestHealthSnapshot } from '../../services/healthKit';
import { speakText, stopSpeech } from '../../services/tts';
import { answerHealthQuestionLocally } from '../../lib/server/localAnalysis';
import { CARD_SHADOW, UI } from '../../styles/ui';
import { CARD_BASE, TONES, TYPE, WEIGHT } from '../../lib/src/theme';
import type { HealthQuestionAnswer } from '../../lib/src/types';

function resolveFetch(): (input: string, init?: any) => Promise<any> {
  const g = globalThis as any;
  if (typeof g?.fetch === 'function') return g.fetch;
  if (typeof fetch === 'function') return fetch as any;
  throw new Error('fetch is not available');
}

const SUGGESTION_KEYS = [
  'qa.suggestCoffee',
  'qa.suggestBanana',
  'qa.suggestTofu',
  'qa.suggestGrapefruit',
] as const;

export default function QAPage() {
  const { t, language } = useI18n();
  const { settings } = useApp();
  const en = language === 'en';
  const isLocal = settings.analysisMode === 'local_only';

  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<HealthQuestionAnswer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  const ask = async (rawText: string) => {
    const q = rawText.trim();
    if (!q || busy) return;
    stopSpeech();
    setSpeaking(false);
    setBusy(true);
    setError(false);

    try {
      if (isLocal) {
        setAnswer(
          answerHealthQuestionLocally({
            question: q,
            language,
            reason: 'user_choice',
          }),
        );
        return;
      }

      const healthAlerts = evaluateHealthAlerts(getLatestHealthSnapshot(), language);
      const baseConditions = buildConditionNames(settings.selectedConditions, settings.customCondition);
      const mergedConditions = healthAlerts.summaryForPrompt
        ? [
            ...baseConditions,
            language === 'en'
              ? `Recent Bluetooth health readings: ${healthAlerts.summaryForPrompt}`
              : `近期藍牙健康監測數據：${healthAlerts.summaryForPrompt}`,
          ]
        : baseConditions;

      const proxyBase = getOcrProxyUrl() || 'https://labelbuddy-ocr-proxy.labelbuddy-ai.workers.dev';
      const response = await resolveFetch()(`${proxyBase}/api/ask-health-question`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          language,
          conditions: mergedConditions,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success || !payload?.data) {
        throw new Error('bad response');
      }
      setAnswer(payload.data as HealthQuestionAnswer);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      {/* ── 頁首 ─────────────────────────────────────────────── */}
      <View className="flex flex-col gap-[4px]">
        <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-slate-950`}>
          {t('menu.qa')}
        </Text>
        <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600 leading-snug`}>
          {isLocal ? t('qa.hintLocal') : t('qa.hint')}
        </Text>
      </View>

      {/* ── 常見問題 ─────────────────────────────────────────── */}
      <View className={`${CARD_BASE} p-[16px] flex flex-col gap-[10px]`}>
        <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-900`}>
          {t('qa.commonTitle')}
        </Text>
        <View className="flex flex-col gap-[8px]">
          {SUGGESTION_KEYS.map((key) => {
            const label = t(key);
            return (
              <View
                key={key}
                className="min-h-[48px] rounded-[12px] bg-[#F3F0E8] px-[14px] py-[10px] flex flex-row items-center justify-between gap-[8px]"
                hoverClass="lb-press"
                onClick={() => {
                  setQuestion(label);
                  void ask(label);
                }}
              >
                <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#1C2421] flex-1`}>
                  {label}
                </Text>
                <Icon name="arrow-right" size={18} style={{ color: '#15528C' }} />
              </View>
            );
          })}
        </View>
      </View>

      {/* ── 自己輸入問題 ─────────────────────────────────────── */}
      <View className={UI.card} style={CARD_SHADOW}>
        <Text className={`${TYPE.title} ${WEIGHT.strong} text-[#1C2421]`}>
          {t('qa.inputLabel')}
        </Text>
        <Textarea
          className="box-border w-full max-w-full min-w-0 rounded-[14px] border border-[#D9D3C7] bg-[#F7F5F0] p-[12px] text-[16px] text-[#1C2421] leading-snug"
          style={{ minHeight: '110px', boxSizing: 'border-box' }}
          value={question}
          onInput={(e) => setQuestion(e.detail.value)}
          placeholder={t('qa.placeholder')}
          placeholderClass="text-[16px] text-slate-400"
          maxlength={300}
          disableDefaultPadding
        />
        <View
          className={`min-h-[54px] px-[16px] py-[10px] rounded-[14px] flex flex-row items-center justify-center gap-[10px] ${
            busy ? 'bg-[#7A8480]' : 'bg-[#15528C]'
          }`}
          hoverClass="lb-press"
          hoverStayTime={100}
          onClick={() => void ask(question)}
        >
          {busy ? (
            <View className="lb-spin shrink-0">
              <Icon name="loader-2" size={22} style={{ color: '#ffffff' }} />
            </View>
          ) : (
            <Icon name="message-circle-question" size={22} style={{ color: '#ffffff' }} />
          )}
          <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-white`}>
            {busy ? t('qa.busy') : t('qa.ask')}
          </Text>
        </View>
      </View>

      {/* ── 錯誤提示 ─────────────────────────────────────────── */}
      {error ? (
        <View
          className="rounded-[16px] border-[2px] p-[16px] flex flex-row items-center gap-[10px]"
          style={{ backgroundColor: TONES.danger.bg, borderColor: TONES.danger.border }}
        >
          <Icon name="alert-circle" size={24} style={{ color: TONES.danger.solid }} />
          <Text
            className={`${TYPE.body} ${WEIGHT.normal} flex-1`}
            style={{ color: TONES.danger.text }}
          >
            {t('qa.error')}
          </Text>
        </View>
      ) : null}

      {/* ── 回答卡片 ─────────────────────────────────────────── */}
      {answer ? (
        <View className={`${CARD_BASE} p-[16px] flex flex-col gap-[12px]`}>
          <View className="flex flex-row items-center justify-between gap-[8px]">
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#0C447C] flex-1 min-w-0`}>
              {answer.source === 'cloud_ai'
                ? t('qa.modeCloud')
                : isLocal
                  ? t('qa.modeLocalByChoice')
                  : t('qa.modeLocal')}
            </Text>
            <View
              className={`px-[12px] py-[6px] rounded-full border-[1.5px] flex flex-row items-center gap-[6px] shrink-0 ${
                speaking ? 'bg-[#0C447C] border-[#0C447C]' : 'bg-blue-50 border-blue-300'
              }`}
              onClick={() => {
                if (speaking) {
                  stopSpeech();
                  setSpeaking(false);
                  return;
                }
                const textToSpeak =
                  answer.voice_script?.trim() ||
                  [answer.key_takeaway, answer.answer, ...(answer.safe_tips ?? [])]
                    .filter(Boolean)
                    .join(en ? '. ' : '。');
                const started = speakText(textToSpeak, language, {
                  onStart: () => setSpeaking(true),
                  onEnd: () => setSpeaking(false),
                  onError: () => setSpeaking(false),
                });
                if (!started) setSpeaking(false);
              }}
            >
              <Icon
                name={speaking ? 'volume-x' : 'volume-2'}
                size={18}
                style={{ color: speaking ? '#ffffff' : '#0C447C' }}
              />
              <Text className={`text-[14px] font-bold ${speaking ? 'text-white' : 'text-[#0C447C]'}`}>
                {speaking ? t('result.stopReading') : t('qa.readAloud')}
              </Text>
            </View>
          </View>

          <View
            className="rounded-[12px] border-[1.5px] p-[12px]"
            style={{ backgroundColor: TONES.safe.bg, borderColor: TONES.safe.border }}
          >
            <Text
              className={`${TYPE.emphasis} ${WEIGHT.strong} leading-snug`}
              style={{ color: TONES.safe.text }}
            >
              {answer.key_takeaway}
            </Text>
          </View>

          <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-800 leading-relaxed`}>
            {answer.answer}
          </Text>

          {answer.safe_tips && answer.safe_tips.length > 0 ? (
            <View className="flex flex-col gap-[6px] border-t border-slate-200 pt-[10px]">
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-900`}>
                {t('qa.tips')}
              </Text>
              {answer.safe_tips.map((tip, i) => (
                <Text key={i} className={`${TYPE.body} ${WEIGHT.normal} text-slate-700 leading-snug`}>
                  • {tip}
                </Text>
              ))}
            </View>
          ) : null}

          {answer.source !== 'cloud_ai' ? (
            <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-500 leading-snug`}>
              {en
                ? 'Offline knowledge covers common diet questions.'
                : t('qa.localLimitation')}
            </Text>
          ) : null}
        </View>
      ) : null}
    </Page>
  );
}
