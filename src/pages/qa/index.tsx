import { useEffect, useMemo, useRef, useState } from 'react';
import { Text, Textarea, View } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { ValidationBanner } from '../../components/ValidationBanner';
import { useI18n } from '../../platform/i18n';
import { revealValidationTarget } from '../../platform/feedback';
import { useApp } from '../../store/AppStore';
import { pick } from '../../i18n/local';
import { extractRecordFoodName } from '../../services/analyze';
import { askHealthQuestion, buildRecentScanSummary, QaError } from '../../services/qa';
import { speakText, stopSpeech } from '../../services/tts';
import { transcribeVoiceAudio } from '../../services/stt';
import {
  createVoiceRecorder,
  type RecordedAudio,
  type VoiceRecorderController,
} from '../../platform/voice';
import { CARD_SHADOW, UI } from '../../styles/ui';
import { CARD_BASE, TONES, TYPE, WEIGHT } from '../../lib/src/theme';
import type { HealthQuestionAnswer } from '../../lib/src/types';

const SUGGESTION_KEYS = [
  'qa.suggestCoffee',
  'qa.suggestBanana',
  'qa.suggestTofu',
  'qa.suggestGrapefruit',
] as const;

type VoicePhase = 'idle' | 'recording' | 'transcribing';

export default function QAPage() {
  const { t, language } = useI18n();
  const { settings, lastResult, lastOcrText } = useApp();
  const isZh = language === 'zh-TW';
  const isLocal = settings.analysisMode === 'local_only';

  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<HealthQuestionAnswer | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [inputError, setInputError] = useState('');
  const [errorPulse, setErrorPulse] = useState(0);
  const [includeRecentScan, setIncludeRecentScan] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [voicePhase, setVoicePhase] = useState<VoicePhase>('idle');
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [voiceNotice, setVoiceNotice] = useState('');
  const [voicePulse, setVoicePulse] = useState(0);

  const hasValidRecentScan = Boolean(
    lastResult && !lastResult.ocr_failed && !lastResult.photo_issue,
  );
  const recentFoodName = useMemo(
    () =>
      hasValidRecentScan && lastResult
        ? extractRecordFoodName(lastResult, lastOcrText, t)
        : '',
    [hasValidRecentScan, lastResult, lastOcrText, t],
  );
  const recentScanSummary = useMemo(
    () =>
      hasValidRecentScan
        ? buildRecentScanSummary(lastResult, lastOcrText, language, recentFoodName)
        : '',
    [hasValidRecentScan, lastResult, lastOcrText, language, recentFoodName],
  );

  const showVoiceNotice = (notice: string) => {
    setVoiceNotice(notice);
    setVoicePulse((n) => n + 1);
    revealValidationTarget({
      selector: '#qa-voice-notice',
      message: notice,
      offsetTop: -96,
      showToast: false,
    });
  };

  const recorderRef = useRef<VoiceRecorderController | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const askRef = useRef<(rawText: string) => Promise<void>>(async () => {});

  const clearRecordTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearRecordTimer();
      recorderRef.current?.cancel();
      stopSpeech();
    };
  }, []);

  const ask = async (rawText: string) => {
    if (busy) return;
    const q = rawText.trim();
    if (!q) {
      const msg = pick(language, 'qaEmptyQuestion');
      setInputError(msg);
      setErrorText('');
      setErrorPulse((n) => n + 1);
      revealValidationTarget({
        selector: '#qa-input-card',
        message: msg,
        offsetTop: -88,
      });
      return;
    }
    stopSpeech();
    setSpeaking(false);
    setBusy(true);
    setInputError('');
    setErrorText('');
    setVoiceNotice('');

    try {
      const res = await askHealthQuestion({
        question: q,
        language,
        conditionIds: settings.selectedConditions,
        customCondition: settings.customCondition,
        profileId: settings.profileId,
        localOnly: isLocal,
        recentScanSummary: includeRecentScan ? recentScanSummary : '',
      });
      setAnswer(res);
    } catch (err) {
      const msg =
        err instanceof QaError && err.kind === 'rate_limited'
          ? pick(language, 'qaRateLimited')
          : t('qa.error');
      setErrorText(msg);
      setErrorPulse((n) => n + 1);
      revealValidationTarget({
        selector: '#qa-error-banner',
        message: msg,
        offsetTop: -96,
      });
    } finally {
      setBusy(false);
    }
  };

  askRef.current = ask;

  const handleTranscribedAudio = async (audio: RecordedAudio) => {
    setVoicePhase('transcribing');
    setVoiceNotice('');
    try {
      const transcript = await transcribeVoiceAudio(audio.base64, language, {
        localOnly: isLocal,
      });
      setQuestion(transcript);
      setVoicePhase('idle');
      await askRef.current(transcript);
    } catch (err) {
      setVoicePhase('idle');
      showVoiceNotice(
        err instanceof Error ? err.message : pick(language, 'qaVoiceUnsupported'),
      );
    }
  };

  const handleCancelVoice = () => {
    clearRecordTimer();
    recorderRef.current?.cancel();
    setVoicePhase('idle');
    setRecordSeconds(0);
  };

  const handleToggleVoice = async () => {
    if (busy || voicePhase === 'transcribing') return;

    if (voicePhase === 'recording') {
      clearRecordTimer();
      setRecordSeconds(0);
      try {
        const audio = await recorderRef.current?.stop();
        if (!audio) {
          setVoicePhase('idle');
          return;
        }
        await handleTranscribedAudio(audio);
      } catch (err: any) {
        setVoicePhase('idle');
        if (err?.tooShort) {
          showVoiceNotice(pick(language, 'qaVoiceTooShort'));
        } else {
          showVoiceNotice(
            err instanceof Error ? err.message : pick(language, 'qaVoiceUnsupported'),
          );
        }
      }
      return;
    }

    if (isLocal) {
      showVoiceNotice(pick(language, 'qaVoiceLocalHint'));
      return;
    }

    stopSpeech();
    setSpeaking(false);
    setVoiceNotice('');

    if (!recorderRef.current) {
      recorderRef.current = createVoiceRecorder();
    }

    try {
      await recorderRef.current.start(
        (audio) => {
          clearRecordTimer();
          setRecordSeconds(0);
          void handleTranscribedAudio(audio);
        },
        (err) => {
          clearRecordTimer();
          setRecordSeconds(0);
          setVoicePhase('idle');
          if (err?.tooShort) {
            showVoiceNotice(pick(language, 'qaVoiceTooShort'));
          } else if (err?.needAuth) {
            Taro.showModal({
              title: pick(language, 'qaVoiceAuthTitle'),
              content: pick(language, 'qaVoiceAuthBody'),
              showCancel: false,
              confirmText: pick(language, 'confirm'),
            });
          } else {
            showVoiceNotice(pick(language, 'qaVoiceUnsupported'));
          }
        },
      );
      setRecordSeconds(0);
      setVoicePhase('recording');
      clearRecordTimer();
      timerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch (err: any) {
      clearRecordTimer();
      setVoicePhase('idle');
      if (err?.needAuth) {
        Taro.showModal({
          title: pick(language, 'qaVoiceAuthTitle'),
          content: pick(language, 'qaVoiceAuthBody'),
          showCancel: false,
          confirmText: pick(language, 'confirm'),
        });
      } else if (err?.unsupported) {
        showVoiceNotice(pick(language, 'qaVoiceUnsupported'));
      } else {
        showVoiceNotice(
          err instanceof Error ? err.message : pick(language, 'qaVoiceUnsupported'),
        );
      }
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
                  setInputError('');
                  void ask(label);
                }}
              >
                <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#1C2421] flex-1 min-w-0 leading-snug`}>
                  {label}
                </Text>
                <Icon name="arrow-right" size={18} style={{ color: '#15528C' }} />
              </View>
            );
          })}
        </View>
      </View>

      {/* ── 自己輸入問題 ─────────────────────────────────────── */}
      <View id="qa-input-card" className={UI.card} style={CARD_SHADOW}>
        <Text className={`${TYPE.title} ${WEIGHT.strong} text-[#1C2421]`}>
          {t('qa.inputLabel')}
        </Text>
        {recentScanSummary ? (
          <View
            className={`rounded-[12px] border px-[12px] py-[10px] flex flex-col gap-[4px] ${
              includeRecentScan
                ? 'border-[#B8D4EE] bg-[#EDF4FB]'
                : 'border-[#E5E0D5] bg-[#F7F5F0]'
            }`}
            hoverClass="lb-press"
            onClick={() => setIncludeRecentScan((v) => !v)}
          >
            <View className="flex flex-row items-center justify-between gap-[8px]">
              <Text className="block text-[14px] font-bold text-[#15528C] flex-1 min-w-0 truncate">
                {recentFoodName}
              </Text>
              <Text
                className={`text-[12px] font-bold px-[8px] py-[2px] rounded-full shrink-0 ${
                  includeRecentScan
                    ? 'bg-[#15528C] text-white'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {includeRecentScan ? pick(language, 'qaContextOn') : pick(language, 'qaContextOff')}
              </Text>
            </View>
            <Text className="text-[12px] text-[#4A5550] leading-snug">
              {pick(language, 'qaContextTitle')} · {pick(language, 'qaContextHint')}
            </Text>
          </View>
        ) : null}
        <Textarea
          className={`box-border w-full max-w-full min-w-0 rounded-[14px] p-[12px] text-[16px] text-[#1C2421] leading-snug ${
            inputError
              ? 'border-[2px] border-[#A32D2D] bg-[#FDF1F1]'
              : 'border border-[#D9D3C7] bg-[#F7F5F0]'
          }`}
          style={{ minHeight: '110px', boxSizing: 'border-box' }}
          value={question}
          onInput={(e) => {
            const val = e.detail.value;
            setQuestion(val);
            if (val.trim()) {
              setInputError('');
              setErrorText('');
              setVoiceNotice('');
            }
          }}
          placeholder={t('qa.placeholder')}
          placeholderClass="text-[16px] text-slate-400"
          maxlength={300}
          disableDefaultPadding
        />
        <ValidationBanner id="qa-input-error" message={inputError} pulseKey={errorPulse} />

        {/* ── 語音輸入提問 ────────────────────────────────────── */}
        <View className="flex flex-row flex-wrap items-center gap-[8px]">
          <View
            className={`flex-1 min-w-[180px] min-h-[48px] px-[14px] py-[10px] rounded-[14px] flex flex-row items-center justify-center gap-[8px] ${
              voicePhase === 'recording'
                ? 'bg-[#A32D2D]'
                : voicePhase === 'transcribing'
                  ? 'bg-[#7A8480]'
                  : 'border border-[#BFD6EE] bg-[#EDF4FB]'
            }`}
            hoverClass="lb-press"
            hoverStayTime={100}
            onClick={() => void handleToggleVoice()}
          >
            {voicePhase === 'transcribing' ? (
              <View className="lb-spin shrink-0">
                <Icon name="loader-2" size={20} style={{ color: '#ffffff' }} />
              </View>
            ) : (
              <Icon
                name="mic"
                size={20}
                style={{ color: voicePhase === 'recording' ? '#ffffff' : '#15528C' }}
              />
            )}
            <Text
              className={`${TYPE.body} ${WEIGHT.strong} flex-1 min-w-0 text-center leading-snug ${
                voicePhase === 'idle' ? 'text-[#15528C]' : 'text-white'
              }`}
            >
              {voicePhase === 'recording'
                ? pick(language, 'qaVoiceRecording').split('{s}').join(String(recordSeconds))
                : voicePhase === 'transcribing'
                  ? pick(language, 'qaVoiceTranscribing')
                  : pick(language, 'qaVoiceStart')}
            </Text>
          </View>

          {voicePhase === 'recording' ? (
            <View
              className="min-h-[48px] px-[14px] py-[10px] rounded-[14px] border border-[#D9D3C7] bg-white flex items-center justify-center shrink-0"
              hoverClass="lb-press"
              onClick={handleCancelVoice}
            >
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#5C6661]`}>
                {pick(language, 'qaVoiceCancel')}
              </Text>
            </View>
          ) : null}
        </View>

        <ValidationBanner
          id="qa-voice-notice"
          message={voiceNotice}
          tone="caution"
          pulseKey={voicePulse}
        />

        <View
          className={`min-h-[54px] px-[16px] py-[10px] rounded-[14px] flex flex-row items-center justify-center gap-[10px] ${
            busy || voicePhase !== 'idle' ? 'bg-[#7A8480]' : 'bg-[#15528C]'
          }`}
          hoverClass="lb-press"
          hoverStayTime={100}
          onClick={() => {
            if (voicePhase === 'idle') void ask(question);
          }}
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
      <ValidationBanner
        id="qa-error-banner"
        message={errorText}
        pulseKey={errorPulse}
      />

      {/* ── 回答卡片 ─────────────────────────────────────────── */}
      {answer ? (
        <View className={`${CARD_BASE} p-[16px] flex flex-col gap-[12px]`}>
          <View className="flex flex-row flex-wrap items-center justify-between gap-[8px]">
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#0C447C] flex-1 min-w-[160px] leading-snug`}>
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
                    .join(isZh ? '。' : '. ');
                const started = speakText(textToSpeak, language, {
                  volume: settings.voiceVolume,
                  onStart: () => setSpeaking(true),
                  onEnd: () => setSpeaking(false),
                  onError: () => setSpeaking(false),
                  onMuted: () => {
                    Taro.showToast({ title: pick(language, 'settingsVolumeMutedToast'), icon: 'none' });
                  },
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
                {speaking ? pick(language, 'stopReading') : pick(language, 'readAloud')}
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
              {language === 'en'
                ? 'Offline knowledge covers common diet questions.'
                : t('qa.localLimitation')}
            </Text>
          ) : null}
        </View>
      ) : null}
    </Page>
  );
}
