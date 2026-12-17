/**
 * 結果頁「學一個小知識」互動卡片 —— 根據本次掃描結果挑一張最相關的知識卡與測驗題。
 *
 * 進度透過 `learningProgress.ts` 讀寫，與「食育學堂」共用同一份已讀與答題紀錄。
 */

import { useEffect, useMemo, useState } from 'react';
import { Text, View } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { Icon } from './Icon';
import { useI18n } from '../platform/i18n';
import { KNOWLEDGE_CARDS, QUIZ_QUESTIONS } from '../lib/src/data/educationContent';
import { localizeCard, localizeQuestion } from '../lib/src/data/educationContentEn';
import { pickLearningCard } from '../lib/src/utils/learnFromScan';
import { pickQuizQuestion } from '../lib/src/data/pickQuizQuestion';
import { getBankQuestions, mergeIntoBank } from '../lib/src/data/quizBank';
import {
  getAnsweredQuestionIds,
  loadProgress,
  saveProgress,
  withAttempt,
  withCardRead,
} from '../lib/src/data/learningProgress';
import { toLabelKey } from '../lib/src/data/labelKeys';
import { apiUrl } from '../platform/api';
import { speakText, stopSpeech } from '../services/tts';
import { TONES, TYPE, WEIGHT } from '../lib/src/theme';
import type {
  AnalysisMode,
  KnowledgeCard,
  LabelAnalysisResult,
  LearnerProfileId,
  QuizQuestion,
} from '../lib/src/types';

function resolveFetch(): (input: string, init?: any) => Promise<any> {
  const g = globalThis as any;
  if (typeof g?.fetch === 'function') return g.fetch;
  if (typeof fetch === 'function') return fetch as any;
  throw new Error('fetch is not available');
}

interface LearnFromScanCardProps {
  result: LabelAnalysisResult;
  profileId: LearnerProfileId;
  analysisMode: AnalysisMode;
  selectedConditions: string[];
}

type QuizState =
  | { kind: 'loading' }
  | { kind: 'ready'; question: QuizQuestion }
  | { kind: 'none' };

export function LearnFromScanCard({
  result,
  profileId,
  analysisMode,
  selectedConditions,
}: LearnFromScanCardProps) {
  const { t, l, language } = useI18n();

  const knowledgeCard: KnowledgeCard | null = useMemo(() => {
    const picked = pickLearningCard(result, profileId, selectedConditions);
    if (!picked) return null;
    const found = KNOWLEDGE_CARDS.find((c) => c.id === picked.cardId);
    if (!found) return null;
    return localizeCard(found, language);
  }, [result, profileId, language, selectedConditions]);

  const labelKeys = useMemo(
    () =>
      (result.nutrient_facts ?? [])
        .map((f) => toLabelKey(f.name))
        .filter((k): k is NonNullable<typeof k> => k !== null),
    [result],
  );

  const syncQuizResolution = useMemo((): {
    initialState: QuizState;
    needsRemote: boolean;
  } => {
    const answered = getAnsweredQuestionIds();
    const pool = [...QUIZ_QUESTIONS, ...getBankQuestions()];
    const local = pickQuizQuestion({
      pool,
      facts: labelKeys,
      excludeIds: answered,
      requireMatch: true,
    });
    if (local) {
      return {
        initialState: { kind: 'ready', question: localizeQuestion(local, language) },
        needsRemote: false,
      };
    }

    const fallback = (): QuizState => {
      const q = pickQuizQuestion({
        pool: QUIZ_QUESTIONS,
        facts: labelKeys,
        excludeIds: answered,
        requireMatch: false,
      });
      return q ? { kind: 'ready', question: localizeQuestion(q, language) } : { kind: 'none' };
    };

    if (analysisMode === 'local_only' || labelKeys.length === 0) {
      return { initialState: fallback(), needsRemote: false };
    }
    return { initialState: { kind: 'loading' }, needsRemote: true };
  }, [labelKeys, analysisMode, language]);

  const [quizState, setQuizState] = useState<QuizState>(() => syncQuizResolution.initialState);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [markedRead, setMarkedRead] = useState<boolean>(() =>
    knowledgeCard ? loadProgress().readCardIds.includes(knowledgeCard.id) : false,
  );
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  useEffect(() => {
    if (!knowledgeCard) {
      setMarkedRead(false);
      return;
    }
    const nextRead = loadProgress().readCardIds.includes(knowledgeCard.id);
    setMarkedRead((prev) => (prev === nextRead ? prev : nextRead));
  }, [knowledgeCard]);

  useEffect(() => {
    setSelectedOption(null);
    if (!syncQuizResolution.needsRemote) {
      setQuizState(syncQuizResolution.initialState);
      return;
    }

    let cancelled = false;
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    setQuizState({ kind: 'loading' });

    const answered = getAnsweredQuestionIds();
    const fallback = (): QuizState => {
      const q = pickQuizQuestion({
        pool: QUIZ_QUESTIONS,
        facts: labelKeys,
        excludeIds: answered,
        requireMatch: false,
      });
      return q ? { kind: 'ready', question: localizeQuestion(q, language) } : { kind: 'none' };
    };

    const primary = (result.nutrient_facts ?? []).find((f) => toLabelKey(f.name) !== null);
    (async () => {
      try {
        const res = await resolveFetch()(apiUrl('/api/quiz-question'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller?.signal,
          body: JSON.stringify({
            labelKey: primary ? toLabelKey(primary.name) : labelKeys[0],
            nutrientName: primary?.name,
            percent: primary?.percent,
            language,
          }),
        });
        const payload = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok || !payload?.success || !payload?.data) {
          setQuizState(fallback());
          return;
        }
        const aiQ = payload.data as QuizQuestion;
        mergeIntoBank([aiQ]);
        setQuizState({ kind: 'ready', question: localizeQuestion(aiQ, language) });
      } catch {
        if (!cancelled) setQuizState(fallback());
      }
    })();

    return () => {
      cancelled = true;
      controller?.abort();
    };
  }, [result, labelKeys, language, syncQuizResolution]);

  const handleMarkRead = () => {
    if (!knowledgeCard || markedRead) return;
    const updated = withCardRead(loadProgress(), knowledgeCard.id);
    saveProgress(updated);
    setMarkedRead(true);
  };

  const handleAnswer = (optIdx: number) => {
    if (quizState.kind !== 'ready' || selectedOption !== null) return;
    setSelectedOption(optIdx);
    const isCorrect = optIdx === quizState.question.correctIndex;
    const updated = withAttempt(loadProgress(), quizState.question.id, optIdx, isCorrect);
    saveProgress(updated);
  };

  if (!knowledgeCard && quizState.kind === 'none') {
    return null;
  }

  return (
    <View
      className="w-full rounded-[16px] border-[2px] p-[16px] flex flex-col gap-[14px]"
      style={{ backgroundColor: TONES.action.bg, borderColor: TONES.action.border }}
    >
      <View className="flex flex-row items-center gap-[8px]">
        <Icon name="graduation-cap" size={26} style={{ color: TONES.action.solid }} />
        <Text className={`${TYPE.title} ${WEIGHT.strong}`} style={{ color: TONES.action.text }}>
          {t('learn.title')}
        </Text>
      </View>

      {/* ── ① 原理：知識卡 ────────────────────────────────────── */}
      {knowledgeCard ? (
        <View className="bg-white rounded-[12px] border border-blue-200 p-[14px] flex flex-col gap-[8px]">
          <View className="flex flex-row flex-wrap items-center justify-between gap-[8px]">
            <Text className="text-[13px] font-black px-[8px] py-[2px] rounded-full bg-blue-100 text-[#0C447C]">
              {t('learn.knowledgeLabel')}
            </Text>
            <View
              className={`px-[10px] py-[4px] rounded-full border ${
                markedRead
                  ? 'bg-emerald-50 border-emerald-300'
                  : 'bg-slate-50 border-slate-300'
              }`}
              onClick={handleMarkRead}
            >
              <Text
                className={`text-[13px] font-bold ${
                  markedRead ? 'text-emerald-800' : 'text-slate-700'
                }`}
              >
                {markedRead ? l('learnGotItDone') : l('learnGotIt')}
              </Text>
            </View>
          </View>

          <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-950`}>
            {knowledgeCard.title}
          </Text>
          <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#0C447C] leading-snug`}>
            {knowledgeCard.headline}
          </Text>
          {knowledgeCard.body.slice(0, 2).map((line, i) => (
            <Text key={i} className={`${TYPE.body} ${WEIGHT.normal} text-slate-700 leading-snug`}>
              {line}
            </Text>
          ))}
          <View className="flex flex-row items-start gap-[6px] pt-[4px] border-t border-slate-200">
            <Icon name="lightbulb" size={18} style={{ color: '#047857' }} />
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-emerald-800 flex-1 min-w-0 leading-snug`}>
              {t('learn.tipLabel')}
              {l('punctuationColon')}
              {knowledgeCard.tip}
            </Text>
          </View>
          <View
            className={`self-start max-w-full px-[12px] py-[6px] rounded-full border-[1.5px] flex flex-row items-center gap-[6px] ${
              speaking ? 'bg-[#0C447C] border-[#0C447C]' : 'bg-blue-50 border-blue-300'
            }`}
            onClick={() => {
              if (speaking) {
                stopSpeech();
                setSpeaking(false);
                return;
              }
              const textToSpeak =
                knowledgeCard.voiceScript?.trim() ||
                [knowledgeCard.headline, ...knowledgeCard.body.slice(0, 2), knowledgeCard.tip]
                  .filter(Boolean)
                  .join(l('punctuationPeriod'));
              const started = speakText(textToSpeak, language, {
                onStart: () => setSpeaking(true),
                onEnd: () => setSpeaking(false),
                onError: () => setSpeaking(false),
                onMuted: () => {
                  Taro.showToast({ title: l('settingsVolumeMutedToast'), icon: 'none' });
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
              {speaking ? t('result.stopReading') : t('result.readToMe')}
            </Text>
          </View>
        </View>
      ) : null}

      {/* ── ② 換你想想：互動測驗 ──────────────────────────────── */}
      {quizState.kind === 'loading' ? (
        <View className="bg-white rounded-[12px] border border-blue-200 p-[14px] flex flex-row items-center gap-[10px]">
          <View className="lb-spin shrink-0">
            <Icon name="loader-2" size={20} style={{ color: TONES.action.solid }} />
          </View>
          <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600 flex-1 min-w-0`}>
            {t('learn.loading')}
          </Text>
          <View className="flex flex-row items-center gap-[4px] shrink-0">
            <View className="w-[6px] h-[6px] rounded-full bg-blue-400 lb-dot-1" />
            <View className="w-[6px] h-[6px] rounded-full bg-blue-400 lb-dot-2" />
            <View className="w-[6px] h-[6px] rounded-full bg-blue-400 lb-dot-3" />
          </View>
        </View>
      ) : null}

      {quizState.kind === 'ready' ? (
        <View className="bg-white rounded-[12px] border border-blue-200 p-[14px] flex flex-col gap-[10px]">
          <Text className="text-[13px] font-black px-[8px] py-[2px] rounded-full bg-blue-100 text-[#0C447C] self-start">
            {t('learn.quizLabel')}
          </Text>
          <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-950 leading-snug`}>
            {quizState.question.question}
          </Text>

          <View className="flex flex-col gap-[8px]">
            {quizState.question.options.map((opt, idx) => {
              const answered = selectedOption !== null;
              const isSelected = selectedOption === idx;
              const isRight = idx === quizState.question.correctIndex;

              let boxStyle = 'border-slate-300 bg-slate-50';
              let textStyle = 'text-slate-900';
              if (answered) {
                if (isRight) {
                  boxStyle = 'border-emerald-600 bg-emerald-50';
                  textStyle = 'text-emerald-950';
                } else if (isSelected) {
                  boxStyle = 'border-rose-600 bg-rose-50';
                  textStyle = 'text-rose-950';
                }
              }

              return (
                <View
                  key={idx}
                  className={`min-h-[48px] rounded-[10px] border-[1.5px] px-[12px] py-[8px] flex flex-row items-center justify-between gap-[8px] ${boxStyle}`}
                  onClick={() => handleAnswer(idx)}
                >
                  <Text className={`${TYPE.body} ${WEIGHT.strong} flex-1 min-w-0 leading-snug ${textStyle}`}>
                    {opt}
                  </Text>
                  {answered && isRight ? (
                    <Icon name="check" size={20} style={{ color: '#059669' }} />
                  ) : null}
                  {answered && isSelected && !isRight ? (
                    <Icon name="x" size={20} style={{ color: '#e11d48' }} />
                  ) : null}
                </View>
              );
            })}
          </View>

          {selectedOption !== null ? (
            <View className="rounded-[10px] bg-slate-50 border border-slate-200 p-[10px] flex flex-col gap-[2px]">
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#0C447C]`}>
                {selectedOption === quizState.question.correctIndex
                  ? l('quizCorrect')
                  : l('quizWhy')}
              </Text>
              <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-700 leading-snug`}>
                {quizState.question.explanation}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export default LearnFromScanCard;
