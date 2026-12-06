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
import { CARD_BASE, TONES, TYPE, WEIGHT } from '../../lib/src/theme';
import type { KnowledgeTopic, LearningProgress } from '../../lib/src/types';

type ClassroomTab = 'cards' | 'quiz' | 'progress';

export default function ClassroomPage() {
  const { t, language } = useI18n();
  const { settings } = useApp();
  const en = language === 'en';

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
    const merged = [...QUIZ_QUESTIONS, ...getBankQuestions()];
    return merged.map((q) => localizeQuestion(q, language));
  }, [language]);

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
      title: en ? 'Reset progress' : '重設學習進度',
      content: en
        ? 'Clear all read cards and quiz records?'
        : '確定要清空已讀知識卡與測驗紀錄嗎？',
      confirmText: en ? 'OK' : '確定',
      cancelText: en ? 'Cancel' : '取消',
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
          {en ? 'Food Education Classroom' : '食育學堂'}
        </Text>
        <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-600`}>
          {en
            ? `Tailored for ${profileName} · Available offline`
            : `目前身分：${profileName} · 離線也可完整閱讀與測驗`}
        </Text>
      </View>

      {/* ── 分頁切換 ─────────────────────────────────────────── */}
      <View className="flex flex-row gap-[8px]">
        {(
          [
            { id: 'cards', label: en ? 'Cards' : '知識卡', icon: 'book-open' as const },
            { id: 'quiz', label: en ? 'Quiz' : '小測驗', icon: 'graduation-cap' as const },
            { id: 'progress', label: en ? 'Progress' : '我的進度', icon: 'award' as const },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <View
              key={item.id}
              className={`flex-1 min-h-[52px] rounded-[12px] border-[2px] flex flex-row items-center justify-center gap-[6px] ${
                active ? 'bg-[#185FA5] border-[#0C447C]' : 'bg-white border-slate-300'
              }`}
              onClick={() => setTab(item.id)}
            >
              <Icon
                name={item.icon}
                size={20}
                style={{ color: active ? '#ffffff' : '#334155' }}
              />
              <Text
                className={`${TYPE.body} ${WEIGHT.strong} ${
                  active ? 'text-white' : 'text-slate-800'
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
              className={`px-[12px] py-[6px] rounded-full border-[1.5px] ${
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
                {en ? 'All' : '全部'} ({KNOWLEDGE_CARDS.length})
              </Text>
            </View>
            {TOPIC_ORDER.map((tp) => {
              const active = topicFilter === tp;
              return (
                <View
                  key={tp}
                  className={`px-[12px] py-[6px] rounded-full border-[1.5px] ${
                    active ? 'bg-[#185FA5] border-[#0C447C]' : 'bg-white border-slate-300'
                  }`}
                  onClick={() => setTopicFilter(tp)}
                >
                  <Text
                    className={`${TYPE.body} ${WEIGHT.strong} ${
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
                    <View className="flex flex-col gap-[4px] flex-1">
                      <View className="flex flex-row flex-wrap items-center gap-[8px]">
                        <Text className={`${TYPE.title} ${WEIGHT.strong} text-slate-950`}>
                          {card.title}
                        </Text>
                        {isRead ? (
                          <Text className="text-[13px] font-bold px-[8px] py-[2px] rounded-full bg-emerald-50 text-emerald-800 border border-emerald-300">
                            {en ? 'Read' : '已讀'}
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
                          className={`${TYPE.body} ${WEIGHT.strong} flex-1 leading-snug`}
                          style={{ color: TONES.safe.text }}
                        >
                          {card.tip}
                        </Text>
                      </View>
                      <View
                        className={`self-start px-[14px] py-[8px] rounded-full border-[1.5px] flex flex-row items-center gap-[6px] ${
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
                              .join(en ? '. ' : '。');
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
                          {speakingCardId === card.id ? t('result.stopReading') : t('result.readToMe')}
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
          <View className="flex flex-row items-center justify-between">
            <Text className={`${TYPE.body} ${WEIGHT.strong} text-[#0C447C]`}>
              {en
                ? `Question ${(quizIndex % allQuestions.length) + 1} / ${allQuestions.length}`
                : `第 ${(quizIndex % allQuestions.length) + 1} / ${allQuestions.length} 題`}
            </Text>
            <Text className={`${TYPE.body} ${WEIGHT.normal} text-slate-500`}>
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
                  <Text className={`${TYPE.body} ${WEIGHT.strong} flex-1 ${textStyle}`}>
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
                    ? en
                      ? 'Correct!'
                      : '答對了！'
                    : en
                      ? 'Not quite — here is why:'
                      : '再留意一下：'}
                </Text>
                <Text
                  className={`${TYPE.body} ${WEIGHT.normal} leading-snug`}
                  style={{ color: TONES.action.textMuted }}
                >
                  {currentQuestion.explanation}
                </Text>
              </View>

              <View
                className="min-h-[56px] rounded-[12px] bg-[#185FA5] flex items-center justify-center"
                onClick={nextQuestion}
              >
                <Text className={`${TYPE.emphasis} ${WEIGHT.strong} text-white`}>
                  {en ? 'Next question' : '下一題'}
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
            <View className="flex-1 rounded-[12px] bg-slate-50 border border-slate-300 p-[14px] flex flex-col items-center gap-[4px]">
              <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-[#185FA5]`}>
                {progress.readCardIds.length}/{KNOWLEDGE_CARDS.length}
              </Text>
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-600`}>
                {en ? 'Cards read' : '已讀知識卡'}
              </Text>
            </View>
            <View className="flex-1 rounded-[12px] bg-slate-50 border border-slate-300 p-[14px] flex flex-col items-center gap-[4px]">
              <Text className={`${TYPE.conclusion} ${WEIGHT.strong} text-emerald-700`}>
                {accuracy}%
              </Text>
              <Text className={`${TYPE.body} ${WEIGHT.strong} text-slate-600`}>
                {en ? `Accuracy (${correctAttempts}/${totalAttempts})` : `答對率（${correctAttempts}/${totalAttempts}）`}
              </Text>
            </View>
          </View>

          <View
            className="min-h-[56px] rounded-[12px] border-[2px] border-[#A32D2D] flex flex-row items-center justify-center gap-[8px]"
            onClick={resetProgress}
          >
            <Icon name="rotate-ccw" size={22} style={{ color: '#A32D2D' }} />
            <Text className={`${TYPE.body} ${WEIGHT.strong}`} style={{ color: '#A32D2D' }}>
              {en ? 'Reset learning progress' : '重設學習進度'}
            </Text>
          </View>
        </View>
      ) : null}
    </Page>
  );
}
