import { useEffect, useMemo, useState } from 'react';
import { Text, View } from '@tarojs/components';
import Taro from '@tarojs/taro';
import { Page } from '../../components/Page';
import { Icon } from '../../components/Icon';
import { useI18n } from '../../platform/i18n';
import { useApp } from '../../store/AppStore';
import { speakText, stopSpeech } from '../../services/tts';
import { KNOWLEDGE_CARDS, QUIZ_QUESTIONS } from '../../lib/src/data/educationContent';
import { localizeCard, localizeQuestion } from '../../lib/src/data/educationContentEn';
import { loadProgress, saveProgress, withAttempt } from '../../lib/src/data/learningProgress';
import { getBankQuestions } from '../../lib/src/data/quizBank';
import { getLearnerProfile, TOPIC_LABELS, TOPIC_ORDER } from '../../lib/src/data/learnerProfiles';
import { profileDisplayName, topicLabel } from '../../lib/src/data/bilingualContent';
import { CARD_SHADOW, UI } from '../../styles/ui';
import { CARD_BASE, TONES, TYPE, WEIGHT } from '../../lib/src/theme';
import type { KnowledgeTopic, LearningProgress } from '../../lib/src/types';

type ClassroomTab = 'cards' | 'quiz' | 'progress';

export default function ClassroomPage() {
  const { t, l, language } = useI18n();
  const { settings } = useApp();

  const [tab, setTab] = useState<ClassroomTab>('cards');
  const [topicFilter, setTopicFilter] = useState<'all' | KnowledgeTopic>('all');
  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);
  const [speakingCardId, setSpeakingCardId] = useState<string | null>(null);
  const [progress, setProgress] = useState<LearningProgress>(() => loadProgress());

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  const [quizIndex, setQuizIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);

  const profile = getLearnerProfile(settings.profileId);
  const profileName = profileDisplayName(profile.id, profile.name, language);

  const cards = useMemo(() => {
    const localized = KNOWLEDGE_CARDS.map((c) => localizeCard(c, language));
    if (topicFilter === 'all') return localized;
    return localized.filter((c) => c.topic === topicFilter);
  }, [language, topicFilter]);

  const allQuestions = useMemo(() => {
    if (tab !== 'quiz') return [];
    const merged = [...QUIZ_QUESTIONS, ...getBankQuestions()];
    return merged.map((q) => localizeQuestion(q, language));
  }, [tab, language]);

  const currentQuestion = allQuestions[quizIndex % Math.max(allQuestions.length, 1)];

  const markCardRead = (cardId: string) => {
    if (progress.readCardIds.includes(cardId)) return;
    const next: LearningProgress = {
      ...progress,
      readCardIds: [...progress.readCardIds, cardId],
      lastVisitedAt: Date.now(),
    };
    setProgress(next);
    saveProgress(next);
  };

  const handleAnswer = (optIdx: number) => {
    if (!currentQuestion || selectedOption !== null) return;
    setSelectedOption(optIdx);
    const isCorrect = optIdx === currentQuestion.correctIndex;
    const next = withAttempt(progress, currentQuestion.id, optIdx, isCorrect);
    setProgress(next);
    saveProgress(next);
  };

  const nextQuestion = () => {
    setSelectedOption(null);
    setQuizIndex((i) => (i + 1) % Math.max(allQuestions.length, 1));
  };

  const resetProgress = async () => {
    const res = await Taro.showModal({
      title: l('classroomResetTitle'),
      content: l('classroomResetConfirm'),
      confirmText: l('confirm'),
      cancelText: l('cancel'),
      confirmColor: '#A32D2D',
    });
    if (!res.confirm) return;
    const empty: LearningProgress = { readCardIds: [], attempts: [], lastVisitedAt: 0 };
    setProgress(empty);
    saveProgress(empty);
    setQuizIndex(0);
    setSelectedOption(null);
  };

  const totalAttempts = progress.attempts.length;
  const correctAttempts = progress.attempts.filter((a) => a.isCorrect).length;
  const accuracy = totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : 0;

  return (
    <Page>
      {/* ── 頁首 ─────────────────────────────────────────────── */}
      <View className="flex flex-col gap-[4px]">
        <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-slate-950`}>
          {l('classroomTitle')}
        </Text>
        <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600`}>
          {l('classroomSubtitle', { p: profileName })}
        </Text>
      </View>

      {/* ── 分頁切換（統一分段膠囊） ─────────────────────────────── */}
      <View className={UI.tabGroup}>
        {(
          [
            { id: 'cards', label: l('classroomTabCards'), icon: 'book-open' as const },
            { id: 'quiz', label: l('classroomTabQuiz'), icon: 'graduation-cap' as const },
            { id: 'progress', label: l('classroomTabProgress'), icon: 'award' as const },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <View
              key={item.id}
              className={`${UI.tabItem} flex-col gap-[2px] px-[4px] py-[8px] ${active ? UI.tabItemActive : UI.tabItemIdle}`}
              style={active ? CARD_SHADOW : undefined}
              hoverClass="lb-press"
              onClick={() => setTab(item.id)}
            >
              <Icon
                name={item.icon}
                size={18}
                style={{ color: active ? '#15528C' : '#5C6661' }}
              />
              <Text
                className={`text-[13px] font-bold text-center leading-tight whitespace-nowrap ${
                  active ? 'text-[#15528C]' : 'text-[#5C6661]'
                }`}
              >
                {item.label}
              </Text>
            </View>
          );
        })}
      </View>

      {/* ══ ① 知識卡 ════════════════════════════════════════════ */}
      {tab === 'cards' ? (
        <>
          <View className="flex flex-row flex-wrap gap-[8px]">
            <View
              className={`max-w-full px-[12px] py-[6px] rounded-[18px] border-[1.5px] ${
                topicFilter === 'all'
                  ? 'bg-[#185FA5] border-[#0C447C]'
                  : 'bg-white border-slate-300'
              }`}
              onClick={() => setTopicFilter('all')}
            >
              <Text
                className={`${TYPE.body} ${WEIGHT.strong} ${
                  topicFilter === 'all' ? 'text-white' : 'text-slate-700'
                }`}
              >
                {l('favCatAll')} ({KNOWLEDGE_CARDS.length})
              </Text>
            </View>
            {TOPIC_ORDER.map((tp) => {
              const active = topicFilter === tp;
              return (
                <View
                  key={tp}
                  className={`max-w-full px-[12px] py-[6px] rounded-[18px] border-[1.5px] ${
                    active ? 'bg-[#185FA5] border-[#0C447C]' : 'bg-white border-slate-300'
                  }`}
                  onClick={() => setTopicFilter(tp)}
                >
                  <Text
                    className={`${TYPE.body} ${WEIGHT.strong} leading-snug ${
                      active ? 'text-white' : 'text-slate-700'
                    }`}
                  >
                    {topicLabel(tp, TOPIC_LABELS[tp], language)}
                  </Text>
                </View>
              );
            })}
          </View>

          <View className="flex flex-col gap-[12px]">
            {cards.map((card) => {
              const isOpen = expandedCardId === card.id;
              const isRead = progress.readCardIds.includes(card.id);
              return (
                <View
                  key={card.id}
                  className={`${CARD_BASE} p-[16px] flex flex-col gap-[10px]`}
                >
                  <View
                    className="flex flex-row items-start justify-between gap-[10px]"
                    onClick={() => {
                      const nextOpen = isOpen ? null : card.id;
                      if (speakingCardId && speakingCardId !== nextOpen) {
                        stopSpeech();
                        setSpeakingCardId(null);
                      }
                      setExpandedCardId(nextOpen);
                      if (nextOpen) markCardRead(card.id);
                    }}
                  >
                    <View className="flex flex-col gap-[4px] flex-1 min-w-0">
                      <View className="flex flex-row flex-wrap items-center gap-[8px]">
                        <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-950`}>
                          {card.title}
                        </Text>
                        {isRead ? (
                          <Text className="text-[13px] font-bold px-[8px] py-[2px] rounded-full bg-emerald-50 text-emerald-800 border border-emerald-300">
                            {l('classroomReadBadge')}
                          </Text>
                        ) : null}
                      </View>
                      <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#0C447C] leading-snug`}>
                        {card.headline}
                      </Text>
                    </View>
                    <Icon
                      name={isOpen ? 'chevron-up' : 'chevron-down'}
                      size={22}
                      style={{ color: '#64748b' }}
                    />
                  </View>

                  {isOpen ? (
                    <View className="flex flex-col gap-[10px] border-t border-slate-200 pt-[10px]">
                      {card.body.map((p, idx) => (
                        <Text
                          key={idx}
                          className={`${TYPE.body} ${WEIGHT.normal} text-slate-700 leading-relaxed`}
                        >
                          {p}
                        </Text>
                      ))}
                      <View
                        className="rounded-[12px] border-[1.5px] p-[12px] flex flex-row gap-[8px]"
                        style={{
                          backgroundColor: TONES.safe.bg,
                          borderColor: TONES.safe.border,
                        }}
                      >
                        <Icon name="lightbulb" size={22} style={{ color: TONES.safe.solid }} />
                        <Text
                          className={`${TYPE.body} ${WEIGHT.strong} flex-1 min-w-0 leading-snug`}
                          style={{ color: TONES.safe.text }}
                        >
                          {card.tip}
                        </Text>
                      </View>
                      <View
                        className={`self-start max-w-full px-[14px] py-[8px] rounded-full border-[1.5px] flex flex-row items-center gap-[6px] ${
                          speakingCardId === card.id
                            ? 'bg-[#0C447C] border-[#0C447C]'
                            : 'bg-blue-50 border-blue-300'
                        }`}
                        onClick={() => {
                          if (speakingCardId === card.id) {
                            stopSpeech();
                            setSpeakingCardId(null);
                            return;
                          }
                          const textToSpeak =
                            card.voiceScript?.trim() ||
                            [card.headline, ...card.body, card.tip]
                              .filter(Boolean)
                              .join(l('punctuationPeriod'));
                          const started = speakText(textToSpeak, language, {
                            onStart: () => setSpeakingCardId(card.id),
                            onEnd: () =>
                              setSpeakingCardId((cur) => (cur === card.id ? null : cur)),
                            onError: () =>
                              setSpeakingCardId((cur) => (cur === card.id ? null : cur)),
                          });
                          if (!started) setSpeakingCardId(null);
                        }}
                      >
                        <Icon
                          name={speakingCardId === card.id ? 'volume-x' : 'volume-2'}
                          size={18}
                          style={{ color: speakingCardId === card.id ? '#ffffff' : '#0C447C' }}
                        />
                        <Text
                          className={`text-[14px] font-bold ${
                            speakingCardId === card.id ? 'text-white' : 'text-[#0C447C]'
                          }`}
                        >
                          {speakingCardId === card.id ? l('stopReading') : l('readAloud')}
                        </Text>
                      </View>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </>
      ) : null}

      {/* ══ ② 小測驗 ════════════════════════════════════════════ */}
      {tab === 'quiz' && currentQuestion ? (
        <View className={`${CARD_BASE} p-[16px] flex flex-col gap-[14px]`}>
          <View className="flex flex-row flex-wrap items-center justify-between gap-x-[10px] gap-y-[4px]">
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#0C447C] shrink-0`}>
              {l('quizQuestionProgress', {
                i: (quizIndex % allQuestions.length) + 1,
                n: allQuestions.length,
              })}
            </Text>
            <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-500 min-w-0 leading-snug`}>
              {topicLabel(
                currentQuestion.topic,
                TOPIC_LABELS[currentQuestion.topic],
                language,
              )}
            </Text>
          </View>

          <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-slate-950 leading-snug`}>
            {currentQuestion.question}
          </Text>

          <View className="flex flex-col gap-[10px]">
            {currentQuestion.options.map((opt, idx) => {
              const answered = selectedOption !== null;
              const isSelected = selectedOption === idx;
              const isRight = idx === currentQuestion.correctIndex;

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
                  className={`min-h-[56px] rounded-[12px] border-[2px] px-[14px] py-[10px] flex flex-row items-center justify-between gap-[10px] ${boxStyle}`}
                  onClick={() => handleAnswer(idx)}
                >
                  <Text className={`${TYPE.body} ${WEIGHT.strong} flex-1 min-w-0 leading-snug ${textStyle}`}>
                    {opt}
                  </Text>
                  {answered && isRight ? (
                    <Icon name="check" size={22} style={{ color: '#059669' }} />
                  ) : null}
                  {answered && isSelected && !isRight ? (
                    <Icon name="x" size={22} style={{ color: '#e11d48' }} />
                  ) : null}
                </View>
              );
            })}
          </View>

          {selectedOption !== null ? (
            <>
              <View
                className="rounded-[12px] border-[1.5px] p-[12px] flex flex-col gap-[4px]"
                style={{
                  backgroundColor: TONES.action.bg,
                  borderColor: TONES.action.border,
                }}
              >
                <Text
                  className={`${TYPE.body} ${WEIGHT.strong}`}
                  style={{ color: TONES.action.text }}
                >
                  {selectedOption === currentQuestion.correctIndex
                    ? l('quizCorrect')
                    : l('quizNotQuite')}
                </Text>
                <Text
                  className={`${TYPE.body} ${WEIGHT.normal} leading-snug`}
                  style={{ color: TONES.action.textMuted }}
                >
                  {currentQuestion.explanation}
                </Text>
              </View>

              <View
                className="min-h-[56px] px-[14px] py-[10px] rounded-[12px] bg-[#185FA5] flex items-center justify-center"
                onClick={nextQuestion}
              >
                <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-white`}>
                  {l('classroomNextQuestion')}
                </Text>
              </View>
            </>
          ) : null}
        </View>
      ) : null}

      {/* ══ ③ 我的進度 ══════════════════════════════════════════ */}
      {tab === 'progress' ? (
        <View className={`${CARD_BASE} p-[16px] flex flex-col gap-[16px]`}>
          <View className="flex flex-row gap-[10px]">
            <View className="flex-1 min-w-0 rounded-[12px] bg-slate-50 border border-slate-300 px-[10px] py-[12px] flex flex-col items-center gap-[4px]">
              <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-[#185FA5] text-center`}>
                {progress.readCardIds.length}/{KNOWLEDGE_CARDS.length}
              </Text>
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-600 text-center leading-snug`}>
                {l('classroomCardsRead')}
              </Text>
            </View>
            <View className="flex-1 min-w-0 rounded-[12px] bg-slate-50 border border-slate-300 px-[10px] py-[12px] flex flex-col items-center gap-[4px]">
              <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-emerald-700 text-center`}>
                {accuracy}%
              </Text>
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-600 text-center leading-snug`}>
                {l('classroomAccuracy', { c: correctAttempts, t: totalAttempts })}
              </Text>
            </View>
          </View>

          <View
            className="min-h-[56px] px-[14px] py-[10px] rounded-[12px] border-[2px] border-[#A32D2D] flex flex-row items-center justify-center gap-[8px]"
            onClick={resetProgress}
          >
            <Icon name="rotate-ccw" size={22} style={{ color: '#A32D2D' }} />
            <Text className={`${TYPE.body} ${WEIGHT.strong}`} style={{ color: '#A32D2D' }}>
              {l('classroomResetBtn')}
            </Text>
          </View>
        </View>
      ) : null}
    </Page>
  );
}
