import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

import {
  AnalyzeError,
  analyze,
  buildConditionNames,
  buildDietRecord,
  extractRecordFoodName,
  normalizeNutritionText,
} from '../src/services/analyze';
import { getDailyNutritionAdvice } from '../src/services/advice';
import { getDemoLabel } from '../src/data/demoLabels';
import {
  DEFAULT_VOICE_VOLUME,
  STORAGE_FONT_SIZE_KEY,
  STORAGE_ONBOARDED_KEY,
  STORAGE_PROFILE_KEY,
  STORAGE_VOICE_VOLUME_KEY,
  clampVoiceVolume,
  clearAllAppData,
  defaultFontSizeForProfile,
  loadAnalysisMode,
  loadFontSize,
  loadSettings,
  loadVoiceVolume,
  saveFontSize,
  saveOnboarded,
  saveProfileId,
  saveVoiceVolume,
} from '../src/data/settings';
import {
  STORAGE_DIET_RECORDS_KEY,
  isDuplicateRecentRecord,
  loadDietRecords,
  prependDietRecord,
} from '../src/data/dietRecords';
import {
  STORAGE_LAST_ANALYSIS_KEY,
  clearLastAnalysis,
  createAnalysisId,
  loadLastAnalysis,
  markLastAnalysisRecorded,
  saveLastAnalysis,
} from '../src/data/lastAnalysis';
import { pick, profileSummary } from '../src/i18n/local';
import { PT_TRANSLATIONS } from '../src/i18n/ptTranslations';
import { localizeCard, localizeQuestion } from '../src/i18n/ptEducation';
import { pickFitnessText } from '../src/i18n/ptFitness';
import { getPrivacyPolicy } from '../src/data/privacyPolicy';
import { FITNESS_GOALS } from '../src/lib/src/data/fitnessContent';
import worker from '../worker-ocr/src/index';
import { TRANSLATIONS } from '../src/lib/src/i18n/translations';
import { KNOWLEDGE_CARDS, QUIZ_QUESTIONS } from '../src/lib/src/data/educationContent';
import { pickLearningCard } from '../src/lib/src/utils/learnFromScan';
import { pickQuizQuestion } from '../src/lib/src/data/pickQuizQuestion';
import { answerHealthQuestionLocally } from '../src/lib/server/localAnalysis';
import { buildPlan, calcMacros } from '../src/lib/src/data/fitnessContent';
import { buildTtsUrl, setActiveSpeechVolume, speakText, splitSpeechChunks, stopSpeech } from '../src/services/tts';
import {
  IRED_PAIRED_STORAGE_KEYS,
  STORAGE_HEALTH_RECORDS_KEY,
  clearHealthRecords,
  evaluateHealthAlerts,
  evaluateHealthTrends,
  getHealthRecordsVersion,
  getLatestHealthSnapshot,
  loadHealthRecords,
  registerBleResetHandler,
  saveHealthMeasurement,
} from '../src/services/healthKit';
import { ALL_APP_STORAGE_KEYS, clearAllStoredAppData } from '../src/store/AppStore';
import { SttError, stripAudioDataUrlPrefix, transcribeVoiceAudio } from '../src/services/stt';
import { OcrError, recognizeLabelWithDeepSeek } from '../src/services/ocr';
import {
  LocalOcrError,
  abortAllActiveLocalOcr,
  computeLocalOcrTargetSize,
  formatLocalOcrError,
  normalizeLocalOcrAnchors,
  runLocalOcrWithAdapter,
  shouldUseLocalOcr,
  type LocalOcrAdapter,
} from '../src/services/localOcr';
import {
  createScanOperationController,
  isAbortLikeError,
  type ScanPhase,
} from '../src/services/scanSession';
import { buildWorkerAuthHeaders, hmacSha256Hex } from '../src/services/workerAuth';
import {
  STORAGE_FAVORITES_KEY,
  buildFavoriteFingerprint,
  buildFavoritesShareText,
  canFavoriteResult,
  countFavoritesByCategory,
  evaluateFavoriteConditionStatus,
  filterFavorites,
  hasNewerUncheckedConditions,
  inferFavoriteCategory,
  isFavoriteFingerprint,
  loadFavorites,
  queryFavorites,
  removeFavoriteItem,
  saveFavorites,
  upsertFavorite,
} from '../src/data/favorites';
import { installWxStorage } from '../src/platform/storage';
import {
  CROSS_REDIRECT_DELAY_MS,
  HOME_ROUTE,
  clearActivePageTransition,
  completePageTransition,
  consumeNeedsSoftReveal,
  consumePendingScanScrollTarget,
  getActivePageTransition,
  navigateBackSafe,
  navigateFromDrawer,
  navigateSmooth,
  navigateToHome,
  planNavigationAction,
  requestPendingScanScrollTarget,
  resetNavigationLock,
  resetPageTransitions,
  resetPendingScanScrollTarget,
  resolvePageTransitionKind,
  subscribePageTransition,
} from '../src/platform/navigation';
import {
  cancelPendingValidationScroll,
  normalizeScrollSelector,
  revealValidationTarget,
  truncateToastMessage,
} from '../src/platform/feedback';
import { configureStorage, getItem, removeItem, setItem } from '../src/lib/src/data/storage';
import { buildWeeklyHealthReport } from '../src/services/weeklyReport';
import {
  askHealthQuestion,
  buildQaConditions,
  buildRecentScanSummary,
  QaError,
} from '../src/services/qa';
import {
  buildSevenDayComparison,
  buildSevenDayTrend,
  buildWeekOverWeekComparison,
} from '../src/services/weeklyComparison';
import {
  getBleStatusSnapshot,
  publishBleStatusSnapshot,
  resetBleStatusBridge,
  subscribeBleStatus,
} from '../src/services/bleBridge';
import { getPrivacyPolicy, LEGAL_VERSION } from '../src/data/privacyPolicy';
import {
  normalizeNutrientFact,
  normalizeNutrientUnit,
  normalizeResultUnits,
  normalizeUnitText,
} from '../src/utils/units';
import worker, { resetRateLimitStore } from '../worker-ocr/src/index';
import type { LabelAnalysisResult } from '../src/lib/src/types';

const t = (key: keyof typeof TRANSLATIONS['zh-TW']) =>
  TRANSLATIONS['zh-TW'][key] ?? String(key);

test('buildConditionNames: 轉換已知病症 id，且略過空白自填', () => {
  const names = buildConditionNames(['hypertension', 'other'], '   ');
  assert.equal(names.length, 1);
  assert.match(names[0], /高血壓/);

  const withCustom = buildConditionNames(['hypertension', 'other'], '痛風');
  assert.equal(withCustom.length, 2);
  assert.equal(withCustom[1], '其他：痛風');
});

test('analyze: 空字串與缺少 DeepSeek API Key 皆應明確拋出分類錯誤', async () => {
  await assert.rejects(
    () =>
      analyze({
        ocrText: '   ',
        conditionIds: [],
        customCondition: '',
        profileId: 'senior',
        language: 'zh-TW',
        mode: 'local_only',
      }),
    (err: unknown) => err instanceof AnalyzeError && err.kind === 'ocr_required',
  );

  await assert.rejects(
    () =>
      analyze({
        ocrText: '',
        conditionIds: [],
        customCondition: '',
        profileId: 'senior',
        language: 'zh-TW',
        mode: 'cloud_image',
      }),
    (err: unknown) => err instanceof AnalyzeError && err.kind === 'ocr_required',
  );

  await assert.rejects(
    () =>
      analyze({
        ocrText: '',
        imageDataUrl: 'data:image/jpeg;base64,AAAA',
        conditionIds: [],
        customCondition: '',
        profileId: 'senior',
        language: 'zh-TW',
        mode: 'cloud_image',
      }),
    (err: unknown) => err instanceof AnalyzeError && err.kind === 'mode_unavailable',
  );
});

test('analyze (local_only): 泡麵示範標籤警示、燕麥綠燈、無數字標示回傳 ocr_failed', async () => {
  const ramen = await analyze({
    ocrText: getDemoLabel('zh-TW', 'ramen').text,
    conditionIds: ['hypertension'],
    customCondition: '',
    profileId: 'senior',
    language: 'zh-TW',
    mode: 'local_only',
  });
  assert.ok(!ramen.ocr_failed);
  assert.ok(['yellow', 'red'].includes(ramen.risk_level));
  assert.ok(ramen.nutrient_facts && ramen.nutrient_facts.length > 0);

  const oat = await analyze({
    ocrText: getDemoLabel('zh-TW', 'oat').text,
    conditionIds: [],
    customCondition: '',
    profileId: 'young',
    language: 'zh-TW',
    mode: 'local_only',
  });
  assert.ok(!oat.ocr_failed);
  assert.equal(oat.risk_level, 'green');

  const unreadable = await analyze({
    ocrText: '這是一段沒有任何營養數字的隨意文字',
    conditionIds: [],
    customCondition: '',
    profileId: 'senior',
    language: 'zh-TW',
    mode: 'local_only',
  });
  assert.equal(unreadable.ocr_failed, true);
});

test('getDailyNutritionAdvice: 紅燈維持 鈉 → 糖 → 腎 → 其他 優先序', () => {
  const base: LabelAnalysisResult = {
    risk_level: 'red',
    warning_title: '⚠️ 警訊',
    plain_summary: '本品同時含高鈉與高糖',
    alternative_advice: '',
  };
  assert.equal(getDailyNutritionAdvice(base).badgeKey, 'advice.redSodium.badge');

  const sugarOnly: LabelAnalysisResult = {
    ...base,
    plain_summary: '含糖量偏高，糖尿病請留意',
  };
  assert.equal(getDailyNutritionAdvice(sugarOnly).badgeKey, 'advice.redSugar.badge');

  const green: LabelAnalysisResult = {
    ...base,
    risk_level: 'green',
    plain_summary: '成分溫和',
  };
  assert.equal(getDailyNutritionAdvice(green).badgeKey, 'advice.green.badge');
});

test('settings 與 dietRecords: 預設模式為 cloud_text，且清空紀錄不影響設定', async () => {
  assert.equal(loadAnalysisMode(), 'cloud_text');

  saveProfileId('young');
  saveOnboarded();

  const oatText = getDemoLabel('zh-TW', 'oat').text;
  const result = await analyze({
    ocrText: oatText,
    conditionIds: [],
    customCondition: '',
    profileId: 'young',
    language: 'zh-TW',
    mode: 'local_only',
  });

  const record = buildDietRecord(result, oatText, [], '', 'zh-TW', t);
  const updated = prependDietRecord(loadDietRecords(), record);
  assert.equal(updated.length, 1);
  assert.equal(loadDietRecords().length, 1);

  clearAllAppData([STORAGE_DIET_RECORDS_KEY]);
  assert.equal(loadDietRecords().length, 0);

  const settings = loadSettings();
  assert.equal(settings.profileId, 'young');
  assert.equal(settings.onboarded, true);

  assert.equal(loadFontSize(), 'normal');
  assert.equal(defaultFontSizeForProfile('senior'), 'large');
  assert.equal(defaultFontSizeForProfile('fitness'), 'normal');
  assert.equal(defaultFontSizeForProfile(null), 'normal');
  saveFontSize('small');
  assert.equal(loadSettings().fontSize, 'small');

  clearAllAppData([STORAGE_PROFILE_KEY, STORAGE_ONBOARDED_KEY, STORAGE_FONT_SIZE_KEY]);
  assert.equal(loadFontSize(), 'normal');
  saveProfileId('senior');
  assert.equal(loadFontSize(), 'large');
  clearAllAppData([STORAGE_PROFILE_KEY]);
});

test('local i18n pick: 新增鍵與既有鍵皆回傳正確文案，並支援佔位符插值', () => {
  assert.equal(pick('zh-TW', 'manualSubmit'), '開始分析標籤');
  assert.equal(pick('en', 'manualSubmit'), 'Analyze label');
  assert.equal(pick('zh-TW', 'feat5Title'), '食育學堂');
  assert.equal(pick('zh-TW', 'feat6Title'), '健康問答');
  assert.equal(pick('zh-TW', 'classroomAccuracy', { c: 3, t: 4 }), '答對率（3/4）');
  assert.equal(pick('en', 'classroomAccuracy', { c: 3, t: 4 }), 'Accuracy (3/4)');
  assert.equal(pick('zh-TW', 'homeBleTitle'), '藍牙健康裝置');
  assert.equal(pick('en', 'homeBleTitle'), 'Bluetooth Health Devices');
});

test('擴充分頁純邏輯: 食育學堂資料、離線健康問答、健身課表與熱量計算', () => {
  assert.ok(KNOWLEDGE_CARDS.length > 0);
  assert.ok(QUIZ_QUESTIONS.length > 0);

  const qa = answerHealthQuestionLocally({
    question: '我有高血壓，喝咖啡可以嗎？',
    language: 'zh-TW',
    reason: 'user_choice',
  });
  assert.ok(qa.key_takeaway.length > 0);
  assert.ok(qa.answer.length > 0);
  assert.equal(qa.source, 'smart_health_qa');

  const plan = buildPlan('muscle', 3);
  assert.equal(plan.length, 3);
  assert.ok(plan[0].items.length > 0);

  const macros = calcMacros({
    weightKg: 70,
    heightCm: 175,
    age: 28,
    sex: 'male',
    daysPerWeek: 3,
    goal: 'muscle',
  });
  assert.ok(macros.target > 1500);
  assert.ok(macros.proteinG > 100);
});

test('學一個小知識: 依泡麵高鈉結果挑出對應知識卡與測驗題', async () => {
  const ramen = await analyze({
    ocrText: getDemoLabel('zh-TW', 'ramen').text,
    conditionIds: ['hypertension'],
    customCondition: '',
    profileId: 'senior',
    language: 'zh-TW',
    mode: 'local_only',
  });
  const cardPick = pickLearningCard(ramen, 'senior', ['hypertension']);
  assert.ok(cardPick !== null);
  assert.ok(KNOWLEDGE_CARDS.some((c) => c.id === cardPick.cardId));

  const qPick = pickQuizQuestion({
    pool: QUIZ_QUESTIONS,
    facts: ['鈉'],
    excludeIds: [],
    requireMatch: true,
  });
  assert.ok(qPick !== null);
});

test('語音朗讀: splitSpeechChunks 依標點分段且每段不超過上限，buildTtsUrl 正確編碼語系', () => {
  assert.deepEqual(splitSpeechChunks('   '), []);

  const longZh =
    '這項食品含有較高的鈉與飽和脂肪，高血壓與腎臟病朋友建議淺嚐即可。' +
    '建議搭配無糖茶飲或新鮮蔬菜一起食用，並注意下一餐減少額外沾醬與湯汁攝取！';
  const chunks = splitSpeechChunks(longZh, 40);
  assert.ok(chunks.length >= 2);
  for (const c of chunks) {
    assert.ok(c.length <= 40, `chunk exceeded 40 chars: ${c.length}`);
  }

  const zhUrl = buildTtsUrl('您好', 'zh-TW');
  assert.match(zhUrl, /\/api\/tts\?lang=zh-TW&text=%E6%82%A8%E5%A5%BD$/);

  const enUrl = buildTtsUrl('Hello world', 'en');
  assert.match(enUrl, /\/api\/tts\?lang=en&text=Hello%20world$/);
});

test('雲端誤判為 not_food_label 時，若本機解析器讀到營養欄位應自動退回本機引擎', async () => {
  const prevFetch = (globalThis as any).fetch;
  (globalThis as any).fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      success: true,
      data: {
        risk_level: 'yellow',
        photo_issue: 'not_food_label',
        warning_title: '📷 這不是食物標籤',
        plain_summary: 'This is not a nutrition label.',
        alternative_advice: '',
      },
    }),
  });

  try {
    const res = await analyze({
      ocrText:
        '营养成分表\n每一份量 445毫升\n本包裝含 1 份\n熱量 170 大卡\n蛋白质 0克(g)\n脂肪 0克(g)\n碳水化合物 42.0克(g)\n糖 40.0克(g)\n钠 120毫克(mg)',
      conditionIds: ['diabetes'],
      customCondition: '',
      profileId: 'senior',
      language: 'en',
      mode: 'cloud_text',
    });
    assert.equal(res.photo_issue ?? null, null);
    assert.notEqual(res.ocr_failed, true);
    assert.equal(res.analysis_mode, 'local_fallback');
    assert.ok((res.nutrient_facts?.length ?? 0) > 0);
  } finally {
    (globalThis as any).fetch = prevFetch;
  }
});

test('雲端幻覺防誤判: 雲端與本機交叉覆核（只升不降、過敏原與高鈉升紅、白砂糖升黃、一致與本機失敗保留雲端）', async () => {
  const prevFetch = (globalThis as any).fetch;
  let mockPayload: any = null;
  (globalThis as any).fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      success: true,
      data: mockPayload,
    }),
  });

  try {
    // 1) 雲端誤判綠燈，但高鈉泡麵於高血壓條件下由本機強制升為紅燈
    mockPayload = {
      risk_level: 'green',
      warning_title: '很適合您',
      plain_summary: '鈉含量低，可以放心吃',
      alternative_advice: '安心享用',
      analysis_mode: 'cloud_ai',
    };
    const ramenRes = await analyze({
      ocrText: getDemoLabel('zh-TW', 'ramen').text,
      conditionIds: ['hypertension'],
      customCondition: '',
      profileId: 'senior',
      language: 'zh-TW',
      mode: 'cloud_text',
    });
    assert.equal(ramenRes.risk_level, 'red');
    assert.equal(canFavoriteResult(ramenRes), false);
    assert.notEqual(ramenRes.warning_title, '很適合您');
    assert.match(ramenRes.plain_summary, /安全覆核提醒/);
    assert.doesNotMatch(ramenRes.plain_summary, /可以放心吃/);
    assert.ok((ramenRes.nutrition_concerns?.length ?? 0) > 0);
    assert.ok((ramenRes.nutrient_facts?.length ?? 0) > 0);

    // 2) 雲端誤判綠燈，但配料含花生仁且使用者有花生過敏 → 強制升為紅燈
    mockPayload = {
      risk_level: 'green',
      warning_title: '綠燈餅乾',
      plain_summary: '看起來不錯',
      alternative_advice: '可適量吃',
      analysis_mode: 'cloud_ai',
    };
    const peanutRes = await analyze({
      ocrText:
        '花生餅乾\n營養標示\n每一份量 30 公克\n本包裝含 1 份\n熱量 140 大卡\n蛋白質 4 公克\n脂肪 6 公克\n飽和脂肪 1 公克\n反式脂肪 0 公克\n碳水化合物 18 公克\n糖 3 公克\n鈉 90 毫克\n成分：小麥粉、花生仁、植物油、鹽',
      conditionIds: ['peanut_allergy'],
      customCondition: '',
      profileId: 'senior',
      language: 'zh-TW',
      mode: 'cloud_text',
    });
    assert.equal(peanutRes.risk_level, 'red');
    assert.equal(canFavoriteResult(peanutRes), false);
    assert.match(
      `${(peanutRes.nutrition_concerns ?? []).join(' ')} ${peanutRes.plain_summary}`,
      /花生/,
    );

    // 3) 雲端誤判綠燈，本機額外規則判為黃燈（糖尿病＋白砂糖，英文介面）→ 升為黃燈並附英文覆核前綴
    mockPayload = {
      risk_level: 'green',
      warning_title: 'Great choice',
      plain_summary: 'Looks completely fine.',
      alternative_advice: 'Enjoy.',
      analysis_mode: 'cloud_ai',
    };
    const sugarYellowRes = await analyze({
      ocrText:
        '營養標示\n每一份量 250 毫升\n本包裝含 1 份\n熱量 90 大卡\n蛋白質 0 公克\n脂肪 0 公克\n飽和脂肪 0 公克\n反式脂肪 0 公克\n碳水化合物 12 公克\n糖 4 公克\n鈉 50 毫克\n成分：水、白砂糖、茶葉',
      conditionIds: ['diabetes'],
      customCondition: '',
      profileId: 'senior',
      language: 'en',
      mode: 'cloud_text',
    });
    assert.equal(sugarYellowRes.risk_level, 'yellow');
    assert.ok(sugarYellowRes.plain_summary.startsWith('[Safety Cross-Check]'));
    assert.equal(canFavoriteResult(sugarYellowRes), false);

    // 4a) 雲端與本機一致為綠燈 → 保留雲端自然文案
    mockPayload = {
      risk_level: 'green',
      warning_title: '雲端綠燈文案',
      plain_summary: '雲端自然建議',
      alternative_advice: '搭配蔬果更均衡',
      analysis_mode: 'cloud_ai',
    };
    const oatGreenRes = await analyze({
      ocrText: getDemoLabel('zh-TW', 'oat').text,
      conditionIds: ['hypertension'],
      customCondition: '',
      profileId: 'senior',
      language: 'zh-TW',
      mode: 'cloud_text',
    });
    assert.equal(oatGreenRes.risk_level, 'green');
    assert.equal(oatGreenRes.warning_title, '雲端綠燈文案');
    assert.equal(oatGreenRes.plain_summary, '雲端自然建議');

    // 4b) 雲端比本機更嚴格（雲端 red、本機 green）→ 不降級，保留雲端 red
    mockPayload = {
      risk_level: 'red',
      warning_title: '雲端嚴格警示',
      plain_summary: '雲端檢出其他風險',
      alternative_advice: '建議避開',
      analysis_mode: 'cloud_ai',
    };
    const oatRedRes = await analyze({
      ocrText: getDemoLabel('zh-TW', 'oat').text,
      conditionIds: ['hypertension'],
      customCondition: '',
      profileId: 'senior',
      language: 'zh-TW',
      mode: 'cloud_text',
    });
    assert.equal(oatRedRes.risk_level, 'red');
    assert.equal(oatRedRes.warning_title, '雲端嚴格警示');
    assert.equal(oatRedRes.plain_summary, '雲端檢出其他風險');

    // 5) 本機因缺少數字欄位回傳 ocr_failed → 不干擾雲端正常結果
    mockPayload = {
      risk_level: 'green',
      warning_title: '雲端正常結論',
      plain_summary: '純燕麥無添加',
      alternative_advice: '',
      analysis_mode: 'cloud_ai',
    };
    const shortRes = await analyze({
      ocrText: '純手工無糖燕麥餅',
      conditionIds: ['hypertension'],
      customCondition: '',
      profileId: 'senior',
      language: 'zh-TW',
      mode: 'cloud_text',
    });
    assert.equal(shortRes.risk_level, 'green');
    assert.equal(shortRes.warning_title, '雲端正常結論');
  } finally {
    (globalThis as any).fetch = prevFetch;
  }
});

test('本機離線增強: 簡體標籤千焦換算大卡、隱藏糖／磷酸鹽／咖啡因／代糖成分提示', async () => {
  const normalized = normalizeNutritionText(
    '营养成分表\n每份(445mL)\n能量 710千焦(kJ)\n蛋白质 0克(g)\n脂肪 0克(g)\n碳水化合物 42.0克(g)\n钠 120毫克(mg)\n配料表: 水, 白砂糖, 浓缩柠檬汁, 六偏磷酸钠',
  );
  assert.match(normalized, /170 大卡/);
  assert.match(normalized, /每一份量 445 mL/);

  const juiceLocal = await analyze({
    ocrText:
      '营养成分表\n每份(445mL)\n本包裝含 1 份\n能量 710千焦(kJ)\n蛋白质 0克(g)\n脂肪 0克(g)\n碳水化合物 42.0克(g)\n钠 120毫克(mg)\n配料表: 水, 白砂糖, 浓缩柠檬汁, 六偏磷酸钠, 咖啡因, 赤藓糖醇',
    conditionIds: ['diabetes', 'kidney_disease'],
    customCondition: '',
    profileId: 'senior',
    language: 'zh-TW',
    mode: 'local_only',
  });

  assert.notEqual(juiceLocal.ocr_failed, true);
  const concerns = (juiceLocal.nutrition_concerns ?? []).join(' ');
  assert.match(concerns, /白砂糖|濃縮果汁/);
  assert.match(concerns, /磷酸鹽/);
  assert.match(concerns, /咖啡因/);
  assert.match(concerns, /甜味劑|糖醇/);
  assert.ok(['yellow', 'red'].includes(juiceLocal.risk_level));
});

test('HealthKit 監測儲存與警示: 儲存血壓／血氧／體溫並產生對應聯動提醒', () => {
  clearHealthRecords();
  saveHealthMeasurement({
    id: 'bp-1',
    deviceType: 'bloodPressureMonitor',
    timestamp: Date.now(),
    systolicPressure: 146,
    diastolicPressure: 92,
    pulseRate: 78,
  });
  saveHealthMeasurement({
    id: 'ox-1',
    deviceType: 'oximeter',
    timestamp: Date.now(),
    spo2: 93,
    pulseRate: 82,
    pi: 1.8,
  });
  const snap = getLatestHealthSnapshot();
  assert.equal(snap.bloodPressure?.systolicPressure, 146);
  assert.equal(snap.oximeter?.spo2, 93);

  const summary = evaluateHealthAlerts(snap, 'zh-TW');
  assert.equal(summary.hasHighBp, true);
  assert.equal(summary.hasLowSpo2, true);
  assert.equal(summary.hasFever, false);
  assert.ok(summary.alerts.length === 2);
  assert.match(summary.summaryForPrompt, /146\/92/);
  clearHealthRecords();
});

test('HealthKit 趨勢提醒: 偵測連續 3 天偏高、連續上升／下降趨勢，且忽略正常範圍小波動', () => {
  const dayMs = 24 * 60 * 60 * 1000;
  const base = new Date('2026-12-09T10:00:00+08:00').getTime();

  // 1. 連續 3 天血壓偏高 + 血氧連續下降
  const trendRes = evaluateHealthTrends(
    [
      {
        id: 'bp-d1',
        deviceType: 'bloodPressureMonitor',
        timestamp: base - 2 * dayMs,
        systolicPressure: 142,
        diastolicPressure: 90,
      },
      {
        id: 'bp-d2',
        deviceType: 'bloodPressureMonitor',
        timestamp: base - dayMs,
        systolicPressure: 146,
        diastolicPressure: 92,
      },
      {
        id: 'bp-d3',
        deviceType: 'bloodPressureMonitor',
        timestamp: base,
        systolicPressure: 150,
        diastolicPressure: 94,
      },
      {
        id: 'ox-d1',
        deviceType: 'oximeter',
        timestamp: base - 2 * dayMs,
        spo2: 98,
      },
      {
        id: 'ox-d2',
        deviceType: 'oximeter',
        timestamp: base - dayMs,
        spo2: 96,
      },
      {
        id: 'ox-d3',
        deviceType: 'oximeter',
        timestamp: base,
        spo2: 95,
      },
    ],
    'zh-TW',
  );
  assert.equal(trendRes.hasTrendAlert, true);
  assert.equal(trendRes.alerts.length, 2);
  assert.equal(trendRes.alerts[0].deviceType, 'bloodPressureMonitor');
  assert.equal(trendRes.alerts[0].kind, 'persistent_abnormal');
  assert.match(trendRes.alerts[0].title, /連續 3 天/);
  assert.equal(trendRes.alerts[1].deviceType, 'oximeter');
  assert.equal(trendRes.alerts[1].kind, 'falling_trend');

  // 2. 血壓尚未超過 140 但連續 3 次上升（120 -> 128 -> 136）應觸發 rising_trend
  const risingBp = evaluateHealthTrends(
    [
      { id: 'r1', deviceType: 'bloodPressureMonitor', timestamp: base - 7200_000, systolicPressure: 120, diastolicPressure: 78 },
      { id: 'r2', deviceType: 'bloodPressureMonitor', timestamp: base - 3600_000, systolicPressure: 128, diastolicPressure: 82 },
      { id: 'r3', deviceType: 'bloodPressureMonitor', timestamp: base, systolicPressure: 136, diastolicPressure: 86 },
    ],
    'zh-TW',
  );
  assert.equal(risingBp.hasTrendAlert, true);
  assert.equal(risingBp.alerts[0].kind, 'rising_trend');
  assert.equal(risingBp.alerts[0].severity, 'caution');

  // 3. 正常低血壓範圍內小幅波動（108 -> 112 -> 116）不應誤報
  const normalRes = evaluateHealthTrends(
    [
      { id: 'n1', deviceType: 'bloodPressureMonitor', timestamp: base - 2 * dayMs, systolicPressure: 108, diastolicPressure: 70 },
      { id: 'n2', deviceType: 'bloodPressureMonitor', timestamp: base - dayMs, systolicPressure: 112, diastolicPressure: 72 },
      { id: 'n3', deviceType: 'bloodPressureMonitor', timestamp: base, systolicPressure: 116, diastolicPressure: 74 },
    ],
    'zh-TW',
  );
  assert.equal(normalRes.hasTrendAlert, false);
});

test('匯出健康週報: buildWeeklyHealthReport 整合飲食評級與藍牙健康監測數據', () => {
  const report = buildWeeklyHealthReport({
    records: [
      {
        id: 'r1',
        timestamp: Date.now(),
        dateString: '今天',
        foodName: '紅燒牛肉麵',
        risk_level: 'red',
        warning_title: '鈉含量過高',
        plain_summary: '高鈉',
      },
    ],
    stats: {
      total: 1,
      greenCount: 0,
      yellowCount: 0,
      redCount: 1,
      score: 0,
      letter: 'C',
    },
    healthSnapshot: {
      bloodPressure: {
        id: 'bp-test',
        deviceType: 'bloodPressureMonitor',
        timestamp: Date.now(),
        systolicPressure: 142,
        diastolicPressure: 90,
        pulseRate: 76,
      },
    },
    language: 'zh-TW',
  });
  assert.match(report, /C 級/);
  assert.match(report, /紅燒牛肉麵/);
  assert.match(report, /142\/90 mmHg/);
});

test('私隱條款與法律聲明: 中英文版本號一致且涵蓋完整法定章節與澳門個資法', () => {
  const zh = getPrivacyPolicy('zh-TW');
  const en = getPrivacyPolicy('en');
  assert.equal(zh.version, LEGAL_VERSION);
  assert.equal(en.version, LEGAL_VERSION);
  assert.equal(zh.updatedAt, en.updatedAt);
  assert.equal(zh.sections.length, 10);
  assert.equal(en.sections.length, 10);
  assert.match(zh.jurisdictionLabel, /澳門/);
  assert.match(en.jurisdictionLabel, /Macau/i);
  const zhText = zh.sections.map((s) => s.title + s.paragraphs.join('')).join('');
  assert.match(zhText, /Cookie/);
  assert.match(zhText, /免責聲明/);
  assert.match(zhText, /責任限制/);
  assert.match(zhText, /Spencer-F3D\/labelbuddy_wechat/);
});

test('Cloudflare Worker 端點驗證: /api/health、輸入校驗與 /api/analyze-label 代理回應', async () => {
  resetRateLimitStore();
  const healthRes = await worker.fetch(
    new Request('https://example.workers.dev/api/health', { method: 'GET' }),
    { DEEPSEEK_API_KEY: 'test-key' },
  );
  assert.equal(healthRes.status, 200);
  const healthJson: any = await healthRes.json();
  assert.equal(healthJson.status, 'ok');
  assert.equal(healthJson.hasKey, true);
  assert.equal(healthJson.protection, 'cors+hmac+ratelimit');

  const badOcr = await worker.fetch(
    new Request('https://example.workers.dev/api/ocr', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildWorkerAuthHeaders('POST', '/api/ocr'),
      },
      body: JSON.stringify({ imageDataUrl: 'not-a-data-url' }),
    }),
    { DEEPSEEK_API_KEY: 'test-key' },
  );
  assert.equal(badOcr.status, 400);

  const emptyAnalyze = await worker.fetch(
    new Request('https://example.workers.dev/api/analyze-label', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildWorkerAuthHeaders('POST', '/api/analyze-label'),
      },
      body: JSON.stringify({ ocrText: '   ' }),
    }),
    { DEEPSEEK_API_KEY: 'test-key' },
  );
  assert.equal(emptyAnalyze.status, 400);

  const emptyTts = await worker.fetch(
    new Request('https://example.workers.dev/api/tts?lang=zh-TW&text=', { method: 'GET' }),
    {},
  );
  assert.equal(emptyTts.status, 400);

  const prevFetch = globalThis.fetch;
  (globalThis as any).fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      choices: [
        {
          message: {
            content: JSON.stringify({
              risk_level: 'yellow',
              photo_issue: null,
              warning_title: 'Moderate Sugar',
              plain_summary: 'Contains added sugar.',
              alternative_advice: 'Choose water instead.',
              nutrient_facts: [],
            }),
          },
        },
      ],
    }),
  });
  try {
    const analyzeRes = await worker.fetch(
      new Request('https://example.workers.dev/api/analyze-label', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildWorkerAuthHeaders('POST', '/api/analyze-label'),
        },
        body: JSON.stringify({ ocrText: 'Nutrition Facts Sugar 42g', language: 'en' }),
      }),
      { DEEPSEEK_API_KEY: 'test-key' },
    );
    assert.equal(analyzeRes.status, 200);
    const analyzeJson: any = await analyzeRes.json();
    assert.equal(analyzeJson.success, true);
    assert.equal(analyzeJson.data.ai_provider, 'deepseek');
    assert.equal(analyzeJson.data.photo_issue, null);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test('Cloudflare Worker 濫用防護與請求節流: HMAC 簽章一致、CORS 白名單、Referer/標頭/重放驗證、大小限制與 IP 節流', async () => {
  resetRateLimitStore();

  // 1) 純 TS HMAC-SHA256 必須與 Node crypto 完全一致
  const expectedNodeHex = createHmac('sha256', 'my-secret').update('POST\n/api/ocr\n1700000000\nwx362e6397d70e2d31').digest('hex');
  assert.equal(
    hmacSha256Hex('my-secret', 'POST\n/api/ocr\n1700000000\nwx362e6397d70e2d31'),
    expectedNodeHex,
  );

  // 2) CORS 白名單：陌生 Origin 回 403 且不給 Allow-Origin；白名單 Origin 回傳對應 Origin + Vary
  const badOrigin = await worker.fetch(
    new Request('https://example.workers.dev/api/tts?text=test&lang=zh-TW', {
      method: 'GET',
      headers: { Origin: 'https://evil.example.com' },
    }),
    {},
  );
  assert.equal(badOrigin.status, 403);
  assert.equal(badOrigin.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal(((await badOrigin.json()) as any).error, 'FORBIDDEN_ORIGIN');

  const okOriginOpt = await worker.fetch(
    new Request('https://example.workers.dev/api/analyze-label', {
      method: 'OPTIONS',
      headers: { Origin: 'https://spencer-f3d.github.io' },
    }),
    {},
  );
  assert.equal(okOriginOpt.status, 204);
  assert.equal(okOriginOpt.headers.get('Access-Control-Allow-Origin'), 'https://spencer-f3d.github.io');
  assert.equal(okOriginOpt.headers.get('Vary'), 'Origin');

  // 3) 非本專案微信小程序 Referer 阻擋
  const badReferer = await worker.fetch(
    new Request('https://example.workers.dev/api/ocr', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Referer: 'https://servicewechat.com/wx0000000000000000/1/page-frame.html',
        ...buildWorkerAuthHeaders('POST', '/api/ocr'),
      },
      body: JSON.stringify({ imageDataUrl: 'data:image/jpeg;base64,AA==' }),
    }),
    { DEEPSEEK_API_KEY: 'test-key' },
  );
  assert.equal(badReferer.status, 403);
  assert.equal(((await badReferer.json()) as any).error, 'FORBIDDEN_APP');

  // 4) 缺少標頭 → 403 UNAUTHORIZED_CLIENT
  for (const path of ['/api/ocr', '/api/analyze-label', '/api/ask-health-question', '/api/stt']) {
    const bare = await worker.fetch(
      new Request(`https://example.workers.dev${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      }),
      { DEEPSEEK_API_KEY: 'test-key', AI: { run: async () => ({ text: 'ok' }) } },
    );
    assert.equal(bare.status, 403);
    assert.equal(((await bare.json()) as any).error, 'UNAUTHORIZED_CLIENT');
  }

  // 5) 逾期時間戳與錯誤簽章與自訂 PROXY_SHARED_SECRET
  const expiredRes = await worker.fetch(
    new Request('https://example.workers.dev/api/ocr', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildWorkerAuthHeaders('POST', '/api/ocr', { nowSec: Math.floor(Date.now() / 1000) - 600 }),
      },
      body: '{}',
    }),
    { DEEPSEEK_API_KEY: 'test-key' },
  );
  assert.equal(expiredRes.status, 403);
  assert.equal(((await expiredRes.json()) as any).error, 'EXPIRED_TIMESTAMP');

  const wrongSigHeaders = buildWorkerAuthHeaders('POST', '/api/ocr');
  wrongSigHeaders['X-LabelBuddy-Signature'] = '0'.repeat(64);
  const badSigRes = await worker.fetch(
    new Request('https://example.workers.dev/api/ocr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...wrongSigHeaders },
      body: '{}',
    }),
    { DEEPSEEK_API_KEY: 'test-key' },
  );
  assert.equal(badSigRes.status, 403);
  assert.equal(((await badSigRes.json()) as any).error, 'INVALID_SIGNATURE');

  const customSecretFail = await worker.fetch(
    new Request('https://example.workers.dev/api/ocr', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildWorkerAuthHeaders('POST', '/api/ocr'),
      },
      body: '{}',
    }),
    { DEEPSEEK_API_KEY: 'test-key', PROXY_SHARED_SECRET: 'prod-secret-xyz' },
  );
  assert.equal(customSecretFail.status, 403);
  assert.equal(((await customSecretFail.json()) as any).error, 'INVALID_SIGNATURE');

  const customSecretOk = await worker.fetch(
    new Request('https://example.workers.dev/api/ocr', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildWorkerAuthHeaders('POST', '/api/ocr', { secret: 'prod-secret-xyz' }),
      },
      body: JSON.stringify({ imageDataUrl: 'invalid' }),
    }),
    { DEEPSEEK_API_KEY: 'test-key', PROXY_SHARED_SECRET: 'prod-secret-xyz' },
  );
  assert.equal(customSecretOk.status, 400);

  // 6) Content-Type 與 Content-Length 前置攔截 (415 / 413)
  const badCt = await worker.fetch(
    new Request('https://example.workers.dev/api/analyze-label', {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain',
        ...buildWorkerAuthHeaders('POST', '/api/analyze-label'),
      },
      body: 'hi',
    }),
    { DEEPSEEK_API_KEY: 'test-key' },
  );
  assert.equal(badCt.status, 415);

  const tooBigHeader = await worker.fetch(
    new Request('https://example.workers.dev/api/analyze-label', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': '999999',
        ...buildWorkerAuthHeaders('POST', '/api/analyze-label'),
      },
      body: '{}',
    }),
    { DEEPSEEK_API_KEY: 'test-key' },
  );
  assert.equal(tooBigHeader.status, 413);

  // 7) 單一 IP 節流 (/api/ocr 上限 10 次/分，第 11 次回 429 + Retry-After；不同 IP 不受影響)
  resetRateLimitStore();
  for (let i = 0; i < 10; i += 1) {
    const r = await worker.fetch(
      new Request('https://example.workers.dev/api/ocr', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '1.2.3.4',
          ...buildWorkerAuthHeaders('POST', '/api/ocr'),
        },
        body: JSON.stringify({ imageDataUrl: 'bad' }),
      }),
      { DEEPSEEK_API_KEY: 'test-key' },
    );
    assert.equal(r.status, 400);
  }
  const throttled = await worker.fetch(
    new Request('https://example.workers.dev/api/ocr', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '1.2.3.4',
        ...buildWorkerAuthHeaders('POST', '/api/ocr'),
      },
      body: JSON.stringify({ imageDataUrl: 'bad' }),
    }),
    { DEEPSEEK_API_KEY: 'test-key' },
  );
  assert.equal(throttled.status, 429);
  assert.ok(Number(throttled.headers.get('Retry-After')) >= 1);
  assert.equal(((await throttled.json()) as any).error, 'RATE_LIMITED');

  const otherIp = await worker.fetch(
    new Request('https://example.workers.dev/api/ocr', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '5.6.7.8',
        ...buildWorkerAuthHeaders('POST', '/api/ocr'),
      },
      body: JSON.stringify({ imageDataUrl: 'bad' }),
    }),
    { DEEPSEEK_API_KEY: 'test-key' },
  );
  assert.equal(otherIp.status, 400);
});

test('多日對照視圖: buildSevenDayComparison 依日期彙整飲食紅綠燈與血壓／體溫並產生警示', () => {
  const now = new Date('2026-12-07T12:00:00+08:00').getTime();
  const yesterday = now - 24 * 60 * 60 * 1000;
  const tenDaysAgo = now - 10 * 24 * 60 * 60 * 1000;

  const rows = buildSevenDayComparison(
    [
      {
        id: 'd1',
        timestamp: now - 3600_000,
        dateString: '今天',
        foodName: '泡麵',
        risk_level: 'red',
        warning_title: '高鈉',
        plain_summary: '',
      },
      {
        id: 'd2',
        timestamp: yesterday,
        dateString: '昨天',
        foodName: '燕麥',
        risk_level: 'green',
        warning_title: '安全',
        plain_summary: '',
      },
      {
        id: 'd3',
        timestamp: tenDaysAgo,
        dateString: '十天前',
        foodName: '舊紀錄',
        risk_level: 'red',
        warning_title: '高鈉',
        plain_summary: '',
      },
    ],
    [
      {
        id: 'h1',
        deviceType: 'bloodPressureMonitor',
        timestamp: now - 1800_000,
        systolicPressure: 146,
        diastolicPressure: 92,
      },
      {
        id: 'h2',
        deviceType: 'thermometer',
        timestamp: yesterday,
        temperature: 36.6,
      },
    ],
    'zh-TW',
    now,
  );

  assert.equal(rows.length, 2);
  assert.equal(rows[0].isToday, true);
  assert.equal(rows[0].redCount, 1);
  assert.equal(rows[0].latestBp?.elevated, true);
  assert.ok(rows[0].correlationHint && rows[0].correlationHint.includes('血壓偏高'));
  assert.equal(rows[1].greenCount, 1);
  assert.equal(rows[1].latestTemp?.value, 36.6);
  assert.equal(rows[1].correlationHint, null);
});

test('clearAllStoredAppData: 同時清除設定與藍牙健康監測紀錄（含一般環境與 wx 環境）', () => {
  assert.ok(ALL_APP_STORAGE_KEYS.includes(STORAGE_HEALTH_RECORDS_KEY));

  // 1. 非微信環境（預設記憶體儲存）
  clearHealthRecords();
  saveProfileId('senior');
  saveOnboarded();
  saveHealthMeasurement({
    id: 'bp-clear-1',
    deviceType: 'bloodPressureMonitor',
    timestamp: Date.now(),
    systolicPressure: 138,
    diastolicPressure: 86,
    pulseRate: 72,
  });
  assert.equal(loadHealthRecords().length, 1);
  assert.equal(loadSettings().onboarded, true);
  assert.equal(loadSettings().profileId, 'senior');

  clearAllStoredAppData();
  assert.equal(loadHealthRecords().length, 0);
  assert.equal(loadSettings().onboarded, false);
  assert.equal(loadSettings().profileId, null);

  // 2. 模擬微信 wx 儲存環境
  const prevWx = (globalThis as any).wx;
  const wxStore = new Map<string, string>();
  (globalThis as any).wx = {
    getStorageSync: (k: string) => wxStore.get(k) ?? '',
    setStorageSync: (k: string, v: string) => {
      wxStore.set(k, String(v));
    },
    removeStorageSync: (k: string) => {
      wxStore.delete(k);
    },
    getStorageInfoSync: () => ({ keys: Array.from(wxStore.keys()) }),
  };

  try {
    installWxStorage();
    saveProfileId('senior');
    saveOnboarded();
    saveHealthMeasurement({
      id: 'bp-clear-wx',
      deviceType: 'bloodPressureMonitor',
      timestamp: Date.now(),
      systolicPressure: 142,
      diastolicPressure: 90,
      pulseRate: 76,
    });
    wxStore.set('pairedThermometer', JSON.stringify({ deviceId: 't-1' }));
    wxStore.set('pairedOximeter', JSON.stringify({ deviceId: 'o-1' }));
    wxStore.set('pairedbloodPressureMonitor', JSON.stringify({ deviceId: 'b-1' }));
    let bleResetCalled = false;
    registerBleResetHandler(() => {
      bleResetCalled = true;
    });

    assert.ok(IRED_PAIRED_STORAGE_KEYS.includes('pairedThermometer'));
    assert.ok(IRED_PAIRED_STORAGE_KEYS.includes('pairedOximeter'));
    assert.ok(IRED_PAIRED_STORAGE_KEYS.includes('pairedbloodPressureMonitor'));
    assert.ok(wxStore.has(STORAGE_HEALTH_RECORDS_KEY));
    assert.ok(wxStore.has(STORAGE_ONBOARDED_KEY));
    assert.equal(loadHealthRecords().length, 1);

    clearAllStoredAppData();
    assert.equal(bleResetCalled, true);
    for (const pairedKey of IRED_PAIRED_STORAGE_KEYS) {
      assert.equal(wxStore.has(pairedKey), false);
    }
    assert.equal(wxStore.has(STORAGE_HEALTH_RECORDS_KEY), false);
    assert.equal(wxStore.has(STORAGE_ONBOARDED_KEY), false);
    assert.equal(loadHealthRecords().length, 0);
    assert.equal(loadSettings().onboarded, false);
    assert.equal(loadSettings().profileId, null);
  } finally {
    registerBleResetHandler(null);
    (globalThis as any).wx = prevWx;
    configureStorage(null);
  }
});

test('Cloudflare Worker 已下線 /api/barcode 端點: GET /api/barcode 回傳 404 NOT_FOUND 且錯誤說明不含 /api/barcode', async () => {
  const res = await worker.fetch(
    new Request('https://example.workers.dev/api/barcode?code=4890008100309', { method: 'GET' }),
    {},
  );
  assert.equal(res.status, 404);
  const body: any = await res.json();
  assert.equal(body.error, 'NOT_FOUND');
  assert.equal(String(body.message || '').includes('/api/barcode'), false);
});

test('拍攝標籤文案、相機模式清理與條碼移除驗證', async () => {
  assert.equal(pick('zh-TW', 'homeScanCta'), '拍攝標籤');
  assert.equal(pick('zh-TW', 'homeScanHint').includes('不用拍照'), false);
  assert.equal(pick('zh-TW', 'scanCaptureBtn'), '拍攝標籤');
  assert.equal(pick('zh-TW', 'cameraAlbumBtn'), '相簿');
  assert.equal(pick('en', 'cameraAlbumBtn'), 'Album');
  assert.equal(pick('zh-TW', 'cameraManualBtn'), '手動輸入');

  assert.equal(formatLocalOcrError('simulator', 'zh-TW').includes('條碼'), false);
  assert.equal(formatLocalOcrError('unsupported', 'zh-TW').includes('條碼'), false);
  assert.equal(/barcode/i.test(formatLocalOcrError('simulator', 'en')), false);
  assert.equal(/barcode/i.test(formatLocalOcrError('unsupported', 'en')), false);

  await assert.rejects(
    () => recognizeLabelWithDeepSeek('data:image/jpeg;base64,AAAA', 'zh-TW', { localOnly: true }),
    (err: unknown) =>
      err instanceof OcrError &&
      err.kind === 'mode_unavailable' &&
      !err.message.includes('條碼') &&
      !/barcode/i.test(err.message),
  );

  assert.ok(ALL_APP_STORAGE_KEYS.includes('labelbuddy_barcode_cache_v1'));
});

test('Cloudflare Worker 語音轉文字 (/api/stt): AI binding 檢查、音訊驗證與 Whisper 回應', async () => {
  resetRateLimitStore();
  const sttHeaders = () => ({
    'Content-Type': 'application/json',
    ...buildWorkerAuthHeaders('POST', '/api/stt'),
  });
  const noAiRes = await worker.fetch(
    new Request('https://example.workers.dev/api/stt', {
      method: 'POST',
      headers: sttHeaders(),
      body: JSON.stringify({ audioBase64: 'SUQz', language: 'zh-TW' }),
    }),
    {},
  );
  assert.equal(noAiRes.status, 500);
  assert.equal(((await noAiRes.json()) as any).error, 'STT_NOT_CONFIGURED');

  const emptyRes = await worker.fetch(
    new Request('https://example.workers.dev/api/stt', {
      method: 'POST',
      headers: sttHeaders(),
      body: JSON.stringify({ audioBase64: '   ', language: 'zh-TW' }),
    }),
    { AI: { run: async () => ({ text: 'ok' }) } },
  );
  assert.equal(emptyRes.status, 400);
  assert.equal(((await emptyRes.json()) as any).error, 'INVALID_AUDIO');

  const emptySpeechRes = await worker.fetch(
    new Request('https://example.workers.dev/api/stt', {
      method: 'POST',
      headers: sttHeaders(),
      body: JSON.stringify({ audioBase64: 'SUQz', language: 'zh-TW' }),
    }),
    { AI: { run: async () => ({ text: '   ' }) } },
  );
  assert.equal(emptySpeechRes.status, 422);
  assert.equal(((await emptySpeechRes.json()) as any).error, 'EMPTY_SPEECH');

  let capturedInput: Record<string, unknown> | null = null;
  const okRes = await worker.fetch(
    new Request('https://example.workers.dev/api/stt', {
      method: 'POST',
      headers: sttHeaders(),
      body: JSON.stringify({ audioBase64: 'data:audio/mpeg;base64,SUQz', language: 'zh-TW' }),
    }),
    {
      AI: {
        run: async (_model: string, input: Record<string, unknown>) => {
          capturedInput = input;
          return { text: '高血壓可以喝咖啡嗎？' };
        },
      },
    },
  );
  assert.equal(okRes.status, 200);
  const okJson: any = await okRes.json();
  assert.equal(okJson.success, true);
  assert.equal(okJson.text, '高血壓可以喝咖啡嗎？');
  assert.equal(capturedInput?.['audio'], 'SUQz');
  assert.equal(capturedInput?.['vad_filter'], true);
});

test('語音轉文字服務 (stt.ts): localOnly 防護、前綴剝除與錯誤分類', async () => {
  assert.equal(stripAudioDataUrlPrefix('data:audio/mpeg;base64,AAAA '), 'AAAA');

  const prevFetch = globalThis.fetch;
  let fetchCalled = false;
  (globalThis as any).fetch = async () => {
    fetchCalled = true;
    return { ok: true, status: 200, json: async () => ({ success: true, text: 'test' }) };
  };

  try {
    await assert.rejects(
      () => transcribeVoiceAudio('AAAA', 'zh-TW', { localOnly: true }),
      (err: unknown) => err instanceof SttError && err.kind === 'offline_disabled',
    );
    assert.equal(fetchCalled, false);

    (globalThis as any).fetch = async () => ({
      ok: false,
      status: 422,
      json: async () => ({ error: 'EMPTY_SPEECH', message: '沒有聽清楚' }),
    });
    await assert.rejects(
      () => transcribeVoiceAudio('AAAA', 'zh-TW'),
      (err: unknown) => err instanceof SttError && err.kind === 'empty_speech',
    );

    (globalThis as any).fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ success: true, text: '  糖尿病可以吃香蕉嗎？  ' }),
    });
    const text = await transcribeVoiceAudio('data:audio/mpeg;base64,AAAA', 'zh-TW');
    assert.equal(text, '糖尿病可以吃香蕉嗎？');
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test('拍照 OCR 服務 (ocr.ts): localOnly 與 blockPhotoUpload 嚴格阻擋圖片上傳', async () => {
  const prevFetch = globalThis.fetch;
  let fetchCalled = false;
  (globalThis as any).fetch = async () => {
    fetchCalled = true;
    return { ok: true, status: 200, json: async () => ({ text: 'unexpected' }) };
  };

  try {
    await assert.rejects(
      () => recognizeLabelWithDeepSeek('data:image/jpeg;base64,AAAA', 'zh-TW', { localOnly: true }),
      (err: unknown) => err instanceof OcrError && err.kind === 'mode_unavailable',
    );
    await assert.rejects(
      () =>
        recognizeLabelWithDeepSeek('data:image/jpeg;base64,AAAA', 'zh-TW', {
          blockPhotoUpload: true,
        }),
      (err: unknown) => err instanceof OcrError && err.kind === 'mode_unavailable',
    );
    assert.equal(fetchCalled, false);
  } finally {
    (globalThis as any).fetch = prevFetch;
  }
});

test('本機端側 OCR 服務 (localOcr.ts): 模式路由、縮放、相鄰鍵值行合併與錯誤處理', async () => {
  assert.equal(shouldUseLocalOcr('local_only'), true);
  assert.equal(shouldUseLocalOcr('cloud_text'), true);
  assert.equal(shouldUseLocalOcr('cloud_image'), false);

  assert.deepEqual(computeLocalOcrTargetSize(3024, 4032, 960), { width: 720, height: 960 });
  assert.deepEqual(computeLocalOcrTargetSize(400, 300, 960), { width: 400, height: 300 });
  assert.deepEqual(computeLocalOcrTargetSize(301, 201, 960), { width: 300, height: 200 });

  // 1) 有座標時依同行由左至右串接
  const spatialText = normalizeLocalOcrAnchors([
    { text: '營養標示', origin: { x: 0.1, y: 0.1 }, size: { width: 0.3, height: 0.04 } },
    { text: '1850 毫克', origin: { x: 0.6, y: 0.25 }, size: { width: 0.2, height: 0.03 } },
    { text: '鈉', origin: { x: 0.1, y: 0.255 }, size: { width: 0.1, height: 0.03 } },
  ]);
  assert.equal(spatialText, '營養標示\n鈉 1850 毫克');

  // 2) 無座標但被拆成相鄰兩行時，保守合併後可被本機規則引擎正確解析
  const mergedText = normalizeLocalOcrAnchors([
    { text: '營養標示' },
    { text: '熱量' },
    { text: '450 大卡' },
    { text: '鈉' },
    { text: '1850 毫克' },
    { text: '糖' },
    { text: '8 公克' },
  ]);
  assert.equal(mergedText, '營養標示\n熱量 450 大卡\n鈉 1850 毫克\n糖 8 公克');

  const localVerdict = await analyze({
    ocrText: mergedText,
    conditionIds: ['hypertension'],
    profileId: 'senior',
    language: 'zh-TW',
    mode: 'local_only',
  });
  assert.ok(!localVerdict.ocr_failed);
  assert.equal(localVerdict.risk_level, 'red');

  // 3) 模擬器 / 不支援 / 空結果 / 逾時與資源釋放
  let createCalls = 0;
  const simAdapter: LocalOcrAdapter = {
    isSimulator: () => true,
    isSupported: () => false,
    decodeImageToRgba: async () => ({ frameBuffer: new ArrayBuffer(16), width: 2, height: 2 }),
    createSession: () => {
      createCalls += 1;
      throw new Error('should not create');
    },
  };
  await assert.rejects(
    () => runLocalOcrWithAdapter('/tmp/a.jpg', 'zh-TW', simAdapter),
    (err: unknown) => err instanceof LocalOcrError && err.kind === 'simulator',
  );
  assert.equal(createCalls, 0);

  await assert.rejects(
    () =>
      runLocalOcrWithAdapter('/tmp/a.jpg', 'zh-TW', {
        isSimulator: () => false,
        isSupported: () => false,
        decodeImageToRgba: async () => ({ frameBuffer: new ArrayBuffer(16), width: 2, height: 2 }),
        createSession: () => {
          throw new Error('should not create');
        },
      }),
    (err: unknown) => err instanceof LocalOcrError && err.kind === 'unsupported',
  );

  let destroyedCount = 0;
  const okAdapter: LocalOcrAdapter = {
    isSupported: () => true,
    decodeImageToRgba: async () => ({ frameBuffer: new ArrayBuffer(16), width: 2, height: 2 }),
    createSession: () => {
      const handlers: Record<string, ((...args: any[]) => void)[]> = {};
      return {
        on(event, fn) {
          handlers[event] = handlers[event] || [];
          handlers[event].push(fn);
        },
        start(cb) {
          cb();
        },
        runOCR() {
          for (const fn of handlers['updateAnchors'] || []) {
            fn([{ text: '營養標示' }, { text: '鈉' }, { text: '120 毫克' }]);
          }
        },
        destroy() {
          destroyedCount += 1;
        },
      };
    },
  };
  const out = await runLocalOcrWithAdapter('/tmp/a.jpg', 'zh-TW', okAdapter);
  assert.equal(out, '營養標示\n鈉 120 毫克');
  assert.equal(destroyedCount, 1);

  await assert.rejects(
    () =>
      runLocalOcrWithAdapter('/tmp/a.jpg', 'zh-TW', {
        isSupported: () => true,
        decodeImageToRgba: async () => ({ frameBuffer: new ArrayBuffer(16), width: 2, height: 2 }),
        createSession: () => {
          const handlers: Record<string, ((...args: any[]) => void)[]> = {};
          return {
            on(event, fn) {
              handlers[event] = handlers[event] || [];
              handlers[event].push(fn);
            },
            start(cb) {
              cb();
            },
            runOCR() {
              for (const fn of handlers['updateAnchors'] || []) fn([]);
            },
            destroy() {
              destroyedCount += 1;
            },
          };
        },
      }),
    (err: unknown) => err instanceof LocalOcrError && err.kind === 'unreadable',
  );
  assert.equal(destroyedCount, 2);

  await assert.rejects(
    () =>
      runLocalOcrWithAdapter(
        '/tmp/a.jpg',
        'zh-TW',
        {
          isSupported: () => true,
          decodeImageToRgba: async () => ({ frameBuffer: new ArrayBuffer(16), width: 2, height: 2 }),
          createSession: () => ({
            on() {},
            start(cb) {
              cb();
            },
            runOCR() {},
            destroy() {
              destroyedCount += 1;
            },
          }),
        },
        { timeoutMs: 30 },
      ),
    (err: unknown) => err instanceof LocalOcrError && err.kind === 'timeout',
  );
  assert.equal(destroyedCount, 3);
});

test('OCR 中斷與強制退出恢復: scanSession 控制器、本機 OCR 各階段中斷、雲端請求中止與後續恢復可用', async () => {
  // 1) ScanOperationController：開始、取消、背景隱藏、卸載與恢復，過期 opId 不得覆蓋狀態
  const phases: ScanPhase[] = [];
  const ctrl = createScanOperationController((p) => phases.push(p));

  const op1 = ctrl.begin('recognizing');
  assert.equal(ctrl.isBusy(), true);
  assert.equal(ctrl.getPhase(), 'recognizing');

  let cleanupCount = 0;
  ctrl.registerCleanup(op1.opId, () => {
    cleanupCount += 1;
  });

  // 模擬切到背景／強制退出
  assert.equal(ctrl.cancel('hide'), true);
  assert.equal(op1.signal.aborted, true);
  assert.equal(cleanupCount, 1);
  assert.equal(ctrl.isBusy(), false);
  assert.equal(ctrl.getPhase(), 'idle');

  // 過期的 op1 延遲回呼不得鎖死或改變狀態
  assert.equal(ctrl.setPhase(op1.opId, 'analyzing'), false);
  assert.equal(ctrl.complete(op1.opId, 'error'), false);
  assert.equal(ctrl.getPhase(), 'idle');

  // 模擬從異常殘留狀態 onShow 恢復
  const op2 = ctrl.begin('analyzing');
  assert.equal(ctrl.isBusy(), true);
  assert.equal(ctrl.recoverOnShow(), true);
  assert.equal(op2.signal.aborted, true);
  assert.equal(ctrl.isBusy(), false);
  assert.equal(ctrl.getPhase(), 'idle');
  assert.equal(ctrl.recoverOnShow(), false);

  // 恢復後新流程仍可正常執行並完成
  const op3 = ctrl.begin('recognizing');
  assert.equal(ctrl.setPhase(op3.opId, 'analyzing'), true);
  assert.equal(ctrl.complete(op3.opId, 'idle'), true);
  assert.equal(ctrl.isBusy(), false);

  // 2) 本機 OCR 在解碼階段中斷：不建立 VKSession，即使延遲解碼完成也立即拒絶
  const decodeAbort = new AbortController();
  let resolveSlowDecode: ((v: { frameBuffer: ArrayBuffer; width: number; height: number }) => void) | null =
    null;
  let sessionCreatedAfterAbort = false;
  const decodeStagePromise = runLocalOcrWithAdapter(
    '/tmp/slow.jpg',
    'zh-TW',
    {
      isSupported: () => true,
      decodeImageToRgba: () =>
        new Promise((resolve) => {
          resolveSlowDecode = resolve;
        }),
      createSession: () => {
        sessionCreatedAfterAbort = true;
        throw new Error('should not be called');
      },
    },
    { signal: decodeAbort.signal, timeoutMs: 5000 },
  );
  decodeAbort.abort();
  await assert.rejects(
    () => decodeStagePromise,
    (err: unknown) =>
      err instanceof LocalOcrError && err.kind === 'aborted' && isAbortLikeError(err),
  );
  resolveSlowDecode?.({ frameBuffer: new ArrayBuffer(16), width: 2, height: 2 });
  assert.equal(sessionCreatedAfterAbort, false);

  // 3) 本機 OCR 在 runOCR 執行中透過 abortAllActiveLocalOcr() 強制中斷：立即 stop + destroy，後續仍可正常執行
  let stopCount = 0;
  let destroyCount = 0;
  let emitLateAnchors: (() => void) | null = null;
  const inFlightPromise = runLocalOcrWithAdapter('/tmp/inflight.jpg', 'zh-TW', {
    isSupported: () => true,
    decodeImageToRgba: async () => ({ frameBuffer: new ArrayBuffer(16), width: 2, height: 2 }),
    createSession: () => {
      const handlers: Record<string, ((...args: any[]) => void)[]> = {};
      return {
        on(event, fn) {
          handlers[event] = handlers[event] || [];
          handlers[event].push(fn);
        },
        start(cb) {
          cb();
        },
        runOCR() {
          emitLateAnchors = () => {
            for (const fn of handlers['updateAnchors'] || []) {
              fn([{ text: '鈉 100 毫克' }]);
            }
          };
        },
        stop() {
          stopCount += 1;
        },
        destroy() {
          destroyCount += 1;
        },
      };
    },
  });
  // 等待微任務進入 runOCR
  await new Promise((r) => setTimeout(r, 10));
  abortAllActiveLocalOcr();
  await assert.rejects(
    () => inFlightPromise,
    (err: unknown) => err instanceof LocalOcrError && err.kind === 'aborted',
  );
  emitLateAnchors?.();
  assert.equal(stopCount, 1);
  assert.equal(destroyCount, 1);

  // 異常拋錯時（runOCR 拋例外）仍正確清理會話並恢復可用
  await assert.rejects(
    () =>
      runLocalOcrWithAdapter('/tmp/throw.jpg', 'zh-TW', {
        isSupported: () => true,
        decodeImageToRgba: async () => ({ frameBuffer: new ArrayBuffer(16), width: 2, height: 2 }),
        createSession: () => ({
          on() {},
          start(cb) {
            cb();
          },
          runOCR() {
            throw new Error('native crash');
          },
          stop() {
            stopCount += 1;
          },
          destroy() {
            destroyCount += 1;
          },
        }),
      }),
    (err: unknown) => err instanceof LocalOcrError && err.kind === 'runtime',
  );
  assert.equal(stopCount, 2);
  assert.equal(destroyCount, 2);

  // 4) 雲端 OCR 與雲端分析在處理期間被中斷 → 回傳可識別的 aborted 錯誤且之後可正常呼叫
  const prevFetch = (globalThis as any).fetch;
  const prevProxyUrl = process.env.TARO_APP_OCR_PROXY_URL;
  process.env.TARO_APP_OCR_PROXY_URL = 'https://example.workers.dev';
  (globalThis as any).fetch = (_url: string, init?: any) =>
    new Promise((resolve, reject) => {
      const sig: AbortSignal | undefined = init?.signal;
      if (sig?.aborted) {
        const e = new Error('Aborted');
        e.name = 'AbortError';
        reject(e);
        return;
      }
      sig?.addEventListener('abort', () => {
        const e = new Error('Aborted');
        e.name = 'AbortError';
        reject(e);
      });
    });

  try {
    const ocrAbort = new AbortController();
    const cloudOcrPromise = recognizeLabelWithDeepSeek('data:image/jpeg;base64,AAAA', 'zh-TW', {
      signal: ocrAbort.signal,
    });
    ocrAbort.abort();
    await assert.rejects(
      () => cloudOcrPromise,
      (err: unknown) => err instanceof OcrError && err.kind === 'aborted' && isAbortLikeError(err),
    );

    const analyzeAbort = new AbortController();
    const cloudAnalyzePromise = analyze({
      ocrText: getDemoLabel('zh-TW', 'oat').text,
      conditionIds: ['hypertension'],
      customCondition: '',
      profileId: 'senior',
      language: 'zh-TW',
      mode: 'cloud_text',
      signal: analyzeAbort.signal,
    });
    analyzeAbort.abort();
    await assert.rejects(
      () => cloudAnalyzePromise,
      (err: unknown) =>
        err instanceof AnalyzeError && err.kind === 'aborted' && isAbortLikeError(err),
    );

    // 恢復正常請求仍可成功
    (globalThis as any).fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: {
          risk_level: 'green',
          warning_title: '適合您',
          plain_summary: '正常回應',
          alternative_advice: '',
          analysis_mode: 'cloud_ai',
        },
      }),
    });
    const recovered = await analyze({
      ocrText: getDemoLabel('zh-TW', 'oat').text,
      conditionIds: ['hypertension'],
      customCondition: '',
      profileId: 'senior',
      language: 'zh-TW',
      mode: 'cloud_text',
    });
    assert.equal(recovered.risk_level, 'green');
  } finally {
    (globalThis as any).fetch = prevFetch;
    if (prevProxyUrl === undefined) {
      delete process.env.TARO_APP_OCR_PROXY_URL;
    } else {
      process.env.TARO_APP_OCR_PROXY_URL = prevProxyUrl;
    }
  }
});

test('安心常買清單核心規則: 僅綠燈可收藏、去重、搜尋、病症變更提醒與分享文字', () => {
  assert.equal(canFavoriteResult(null), false);
  assert.equal(
    canFavoriteResult({
      risk_level: 'green',
      ocr_failed: true,
      warning_title: '無法判讀',
      plain_summary: '',
      alternative_advice: '',
    }),
    false,
  );
  assert.equal(
    canFavoriteResult({
      risk_level: 'yellow',
      warning_title: '請注意',
      plain_summary: '',
      alternative_advice: '',
    }),
    false,
  );
  assert.equal(
    canFavoriteResult({
      risk_level: 'red',
      warning_title: '不建議',
      plain_summary: '',
      alternative_advice: '',
    }),
    false,
  );
  assert.equal(
    canFavoriteResult({
      risk_level: 'green',
      warning_title: '適合食用',
      plain_summary: '無添加糖',
      alternative_advice: '',
    }),
    true,
  );

  const fp = buildFavoriteFingerprint('純燕麥片');
  const first = upsertFavorite([], {
    id: 'fav-1',
    fingerprint: fp,
    foodName: '純燕麥片',
    savedAt: 1000,
    warningTitle: '適合食用',
    plainSummary: '高纖維無添加糖',
    nutrientFacts: [
      { name: '鈉', value: 2, unit: 'mg', dailyLimit: 2000, percent: 0, direction: 'limit' },
    ],
    checkedConditions: ['高血壓'],
  });
  assert.equal(first.length, 1);
  assert.equal(isFavoriteFingerprint(first, fp), true);

  // 同指紋去重並置頂更新
  const deduped = upsertFavorite(first, {
    id: 'fav-2',
    fingerprint: fp,
    foodName: '純燕麥片',
    savedAt: 2000,
    warningTitle: '適合食用（更新）',
    plainSummary: '高纖維無添加糖',
    checkedConditions: ['高血壓'],
  });
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].id, 'fav-2');

  assert.equal(filterFavorites(deduped, '燕麥').length, 1);
  assert.equal(filterFavorites(deduped, '高血壓').length, 1);
  assert.equal(filterFavorites(deduped, '泡麵').length, 0);

  assert.equal(hasNewerUncheckedConditions(deduped[0], ['高血壓']), false);
  assert.equal(hasNewerUncheckedConditions(deduped[0], ['高血壓', '糖尿病']), true);

  const share = buildFavoritesShareText(deduped, 'zh-TW');
  assert.match(share, /安心常買清單/);
  assert.match(share, /純燕麥片/);
  saveFavorites([]);
});

test('安心常買清單分類與排序: 分類推斷、最近收藏與待重掃排序、病症比對狀態', () => {
  const items = [
    {
      id: 'f1',
      fingerprint: '無糖豆漿',
      foodName: '無糖豆漿',
      savedAt: 1000,
      warningTitle: '適合',
      plainSummary: '低鈉低糖',
      checkedConditions: ['高血壓'],
    },
    {
      id: 'f2',
      fingerprint: '純燕麥片',
      foodName: '純燕麥片',
      savedAt: 3000,
      warningTitle: '適合',
      plainSummary: '高纖',
      checkedConditions: ['高血壓', '糖尿病'],
    },
    {
      id: 'f3',
      fingerprint: '原味堅果',
      foodName: '原味堅果',
      savedAt: 2000,
      warningTitle: '適合',
      plainSummary: '無調味',
      checkedConditions: [],
    },
  ];

  assert.equal(inferFavoriteCategory(items[0]), 'beverage');
  assert.equal(inferFavoriteCategory(items[1]), 'grain');
  assert.equal(inferFavoriteCategory(items[2]), 'snack');

  const counts = countFavoritesByCategory(items);
  assert.equal(counts.all, 3);
  assert.equal(counts.beverage, 1);
  assert.equal(counts.grain, 1);
  assert.equal(counts.snack, 1);
  assert.equal(counts.other, 0);

  const recent = queryFavorites(items, { sort: 'recent' });
  assert.deepEqual(
    recent.map((x) => x.id),
    ['f2', 'f3', 'f1'],
  );

  const bevOnly = queryFavorites(items, { category: 'beverage' });
  assert.deepEqual(
    bevOnly.map((x) => x.id),
    ['f1'],
  );

  const reviewFirst = queryFavorites(items, {
    sort: 'review_first',
    currentConditionNames: ['高血壓', '糖尿病'],
  });
  // f3（無病症）與 f1（缺糖尿病）需重掃，且 f3 savedAt=2000 > f1 savedAt=1000；f2 符合排最後
  assert.deepEqual(
    reviewFirst.map((x) => x.id),
    ['f3', 'f1', 'f2'],
  );

  assert.equal(evaluateFavoriteConditionStatus(items[1], ['高血壓', '糖尿病']), 'match');
  assert.equal(evaluateFavoriteConditionStatus(items[0], ['高血壓', '糖尿病']), 'needs_review');
  assert.equal(evaluateFavoriteConditionStatus(items[2], []), 'none');
});

test('安心常買清單持久化與清除全部資料整合', () => {
  saveFavorites([]);
  assert.ok(ALL_APP_STORAGE_KEYS.includes(STORAGE_FAVORITES_KEY));

  const fp = buildFavoriteFingerprint('無糖豆漿');
  const saved = upsertFavorite([], {
    id: 'fav-persist-1',
    fingerprint: fp,
    foodName: '無糖豆漿',
    savedAt: Date.now(),
    warningTitle: '適合食用',
    plainSummary: '低鈉無糖',
    checkedConditions: [],
  });
  assert.equal(saved.length, 1);
  assert.equal(loadFavorites().length, 1);

  const afterRemove = removeFavoriteItem(loadFavorites(), 'fav-persist-1');
  assert.equal(afterRemove.length, 0);
  assert.equal(loadFavorites().length, 0);

  upsertFavorite([], {
    id: 'fav-persist-2',
    fingerprint: fp,
    foodName: '無糖豆漿',
    savedAt: Date.now(),
    warningTitle: '適合食用',
    plainSummary: '低鈉無糖',
    checkedConditions: [],
  });
  assert.equal(loadFavorites().length, 1);

  clearAllStoredAppData();
  assert.equal(loadFavorites().length, 0);
});

test('週報趨勢與週對週進步對比: buildSevenDayTrend 與 buildWeekOverWeekComparison', () => {
  const now = new Date('2026-12-08T12:00:00+08:00').getTime();
  const day = 24 * 60 * 60 * 1000;

  const mkRec = (id: string, ts: number, risk: 'green' | 'yellow' | 'red') => ({
    id,
    timestamp: ts,
    dateString: '12/8',
    foodName: `食品-${id}`,
    risk_level: risk,
    warning_title: risk,
    plain_summary: '',
  });

  // 本週：2 綠 0 紅（100 分）；上週：1 綠 2 紅（33 分）
  const records = [
    mkRec('c1', now - 1000, 'green'),
    mkRec('c2', now - 2 * day, 'green'),
    mkRec('p1', now - 8 * day, 'red'),
    mkRec('p2', now - 9 * day, 'red'),
    mkRec('p3', now - 10 * day, 'green'),
  ];

  const trend = buildSevenDayTrend(records, 'zh-TW', now);
  assert.equal(trend.length, 7);
  assert.equal(trend[6].isToday, true);
  assert.equal(trend[6].score, 100);
  assert.equal(trend[5].score, null);
  assert.equal(trend[4].score, 100);

  const wow = buildWeekOverWeekComparison(records, 'zh-TW', now);
  assert.equal(wow.hasCurrentData, true);
  assert.equal(wow.hasPreviousData, true);
  assert.equal(wow.trend, 'improved');
  assert.equal(wow.redDelta, -2);
  assert.equal(wow.scoreDelta, 67);
  assert.match(wow.detail, /紅燈比上週減少 2 次/);

  const report = buildWeeklyHealthReport({
    records: records.slice(0, 2),
    stats: { total: 2, greenCount: 2, yellowCount: 0, redCount: 0, score: 100, letter: 'A' },
    healthSnapshot: {},
    language: 'zh-TW',
    weekOverWeek: wow,
  });
  assert.match(report, /較上週變化/);
  assert.match(report, /紅燈比上週減少 2 次/);
});

test('Worker 雲端分析與問答提示詞帶入使用者身分 profileId（含向後相容）', async () => {
  const originalFetch = globalThis.fetch;
  const capturedSystemPrompts: string[] = [];

  globalThis.fetch = (async (_input: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}'));
    const sys = body?.messages?.[0]?.content ?? '';
    capturedSystemPrompts.push(String(sys));
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                risk_level: 'green',
                photo_issue: null,
                warning_title: 'OK',
                plain_summary: 'summary',
                alternative_advice: 'advice',
                key_takeaway: 'takeaway',
                answer: 'answer',
                safe_tips: ['tip'],
                voice_script: 'voice',
              }),
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    // 1. /api/analyze-label 帶入孕婦身分（繁中）
    const analyzePregnant = await worker.fetch(
      new Request('https://example.workers.dev/api/analyze-label', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '10.20.30.1',
          ...buildWorkerAuthHeaders('POST', '/api/analyze-label'),
        },
        body: JSON.stringify({
          ocrText: '能量 100千卡 鈉 80毫克',
          profileId: 'pregnant',
          language: 'zh-TW',
          conditions: [],
        }),
      }),
      { DEEPSEEK_API_KEY: 'test-key' },
    );
    assert.equal(analyzePregnant.status, 200);
    assert.match(capturedSystemPrompts[0], /使用者身分：孕婦/);
    assert.match(capturedSystemPrompts[0], /酒精（零容忍）/);

    // 2. /api/analyze-label 帶入健身人士身分（英文）
    const analyzeFitness = await worker.fetch(
      new Request('https://example.workers.dev/api/analyze-label', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '10.20.30.2',
          ...buildWorkerAuthHeaders('POST', '/api/analyze-label'),
        },
        body: JSON.stringify({
          ocrText: 'Protein 20g Sodium 120mg',
          profileId: 'fitness',
          language: 'en',
          conditions: [],
        }),
      }),
      { DEEPSEEK_API_KEY: 'test-key' },
    );
    assert.equal(analyzeFitness.status, 200);
    assert.match(capturedSystemPrompts[1], /User profile: Fitness/);
    assert.match(capturedSystemPrompts[1], /protein-to-calorie ratio/);

    // 3. /api/ask-health-question 帶入兒童身分（繁中）
    const qaChild = await worker.fetch(
      new Request('https://example.workers.dev/api/ask-health-question', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '10.20.30.3',
          ...buildWorkerAuthHeaders('POST', '/api/ask-health-question'),
        },
        body: JSON.stringify({
          question: '小朋友可以喝無糖綠茶嗎？',
          profileId: 'child',
          language: 'zh-TW',
          conditions: [],
        }),
      }),
      { DEEPSEEK_API_KEY: 'test-key' },
    );
    assert.equal(qaChild.status, 200);
    assert.match(capturedSystemPrompts[2], /使用者身分：兒童/);
    assert.match(capturedSystemPrompts[2], /成人的 60%/);

    // 4. /api/ask-health-question 未帶入 profileId（向後相容）
    const qaNoProfile = await worker.fetch(
      new Request('https://example.workers.dev/api/ask-health-question', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '10.20.30.4',
          ...buildWorkerAuthHeaders('POST', '/api/ask-health-question'),
        },
        body: JSON.stringify({
          question: '每天可以吃多少鈉？',
          language: 'zh-TW',
          conditions: [],
        }),
      }),
      { DEEPSEEK_API_KEY: 'test-key' },
    );
    assert.equal(qaNoProfile.status, 200);
    assert.doesNotMatch(capturedSystemPrompts[3], /使用者身分：/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('表單驗證視覺回饋工具與新增雙語錯誤文案', async () => {
  assert.equal(normalizeScrollSelector('onboard-profile-error'), '#onboard-profile-error');
  assert.equal(normalizeScrollSelector('#scan-error-banner'), '#scan-error-banner');
  assert.equal(normalizeScrollSelector('.target-cls'), '.target-cls');
  assert.equal(normalizeScrollSelector('   '), '');

  assert.equal(truncateToastMessage('  簡短提示  ', 10), '簡短提示');
  assert.equal(truncateToastMessage('123456789012345', 10), '123456789…');

  const scrollCalls: any[] = [];
  const toastCalls: any[] = [];

  revealValidationTarget({
    selector: 'qa-input-card',
    message: '請先輸入想詢問的飲食或健康問題',
    delayMs: 0,
    offsetTop: -88,
    adapter: {
      pageScrollTo: (opts) => {
        scrollCalls.push(opts);
      },
      showToast: (opts) => {
        toastCalls.push(opts);
      },
    },
  });

  assert.equal(scrollCalls.length, 1);
  assert.equal(scrollCalls[0].selector, '#qa-input-card');
  assert.equal(scrollCalls[0].offsetTop, -88);
  assert.equal(toastCalls.length, 1);
  assert.equal(toastCalls[0].icon, 'none');

  // 非同步延遲呼叫與例外防呆
  revealValidationTarget({
    selector: '#fitness-workout-form',
    message: '請先輸入動作名稱',
    delayMs: 15,
    adapter: {
      pageScrollTo: (opts) => {
        scrollCalls.push(opts);
      },
      showToast: () => {
        throw new Error('toast failed');
      },
    },
  });
  await new Promise((r) => setTimeout(r, 35));
  assert.equal(scrollCalls.length, 2);
  assert.equal(scrollCalls[1].selector, '#fitness-workout-form');

  // 取消排程應安全無誤且不觸發捲動
  revealValidationTarget({
    selector: '#will-cancel',
    delayMs: 50,
    adapter: {
      pageScrollTo: (opts) => {
        scrollCalls.push(opts);
      },
    },
  });
  cancelPendingValidationScroll();
  await new Promise((r) => setTimeout(r, 70));
  assert.equal(scrollCalls.length, 2);

  // 空 adapter 不應拋出例外
  assert.doesNotThrow(() => {
    revealValidationTarget({
      selector: '#safe-noop',
      message: 'msg',
      delayMs: 0,
      adapter: {},
    });
  });

  // 驗證新增雙語提示鍵
  for (const key of [
    'onboardProfileRequired',
    'qaEmptyQuestion',
    'fitnessWorkoutNameRequired',
    'fitnessMealLabelRequired',
  ] as const) {
    assert.ok(pick('zh-TW', key).trim().length > 0, `${key} zh-TW`);
    assert.ok(pick('en', key).trim().length > 0, `${key} en`);
  }
});

test('健康問答服務 (qa.ts): buildRecentScanSummary、病症＋藍牙合併、離線零上傳與雲端附帶食品脈絡／錯誤分類', async () => {
  // 1. 摘要組裝：null 或失敗結果應回空字串
  assert.equal(buildRecentScanSummary(null, '', 'zh-TW'), '');
  assert.equal(
    buildRecentScanSummary(
      {
        risk_level: 'yellow',
        ocr_failed: true,
        warning_title: '',
        plain_summary: '',
        alternative_advice: '',
        ingredients_detected: [],
        nutrition_concerns: [],
        matched_conditions: [],
      },
      '泡麵',
      'zh-TW',
    ),
    '',
  );

  const sampleResult: LabelAnalysisResult = {
    risk_level: 'red',
    warning_title: '鈉含量過高',
    plain_summary: '這碗泡麵的鈉含量接近每日上限，建議少喝湯。',
    alternative_advice: '可改選非油炸低鈉麵食。',
    ingredients_detected: ['小麥粉', '食鹽'],
    nutrition_concerns: ['高鈉', '飽和脂肪偏高'],
    matched_conditions: ['高血壓'],
    nutrient_facts: [
      {
        name: '鈉',
        value: 1850,
        unit: 'mg',
        dailyLimit: 2000,
        percent: 93,
        direction: 'limit',
        basis: 'per_serving',
      },
    ],
  };

  const summaryZh = buildRecentScanSummary(sampleResult, '紅燒牛肉泡麵', 'zh-TW', '紅燒牛肉泡麵');
  assert.match(summaryZh, /食品：紅燒牛肉泡麵/);
  assert.match(summaryZh, /紅燈（高風險）/);
  assert.match(summaryZh, /鈉 1850mg \(93%\)/);
  assert.match(summaryZh, /高鈉/);
  assert.ok(summaryZh.length <= 600);

  const summaryEn = buildRecentScanSummary(sampleResult, 'Instant Noodles', 'en', 'Instant Noodles');
  assert.match(summaryEn, /Food: Instant Noodles/);
  assert.match(summaryEn, /Red \(High risk\)/);

  // 2. 慢性病與藍牙健康監測合併
  const merged = buildQaConditions(
    ['hypertension'],
    '',
    {
      bloodPressure: {
        id: 'bp-1',
        deviceType: 'bloodPressureMonitor',
        timestamp: Date.now(),
        systolicPressure: 152,
        diastolicPressure: 95,
      },
    },
    'zh-TW',
  );
  assert.ok(merged.some((c) => c.includes('高血壓')));
  assert.ok(merged.some((c) => c.includes('近期藍牙健康監測數據')));

  // 3. 輸入驗證
  await assert.rejects(
    () =>
      askHealthQuestion({
        question: '   ',
        language: 'zh-TW',
        conditionIds: [],
        customCondition: '',
        localOnly: false,
      }),
    (err: unknown) => err instanceof QaError && err.kind === 'empty_question',
  );

  await assert.rejects(
    () =>
      askHealthQuestion({
        question: '字'.repeat(501),
        language: 'zh-TW',
        conditionIds: [],
        customCondition: '',
        localOnly: false,
      }),
    (err: unknown) => err instanceof QaError && err.kind === 'too_long',
  );

  // 4. 離線模式絕不呼叫網路
  let fetchCalled = false;
  const localAns = await askHealthQuestion({
    question: '高血壓可以吃太鹹嗎？',
    language: 'zh-TW',
    conditionIds: ['hypertension'],
    customCondition: '',
    localOnly: true,
    fetchImpl: async () => {
      fetchCalled = true;
      throw new Error('should not fetch');
    },
  });
  assert.equal(fetchCalled, false);
  assert.equal(localAns.source, 'smart_health_qa');

  // 5. 雲端模式正確送出簽章、profileId 與 foodContext
  let capturedInit: any = null;
  const cloudAns = await askHealthQuestion({
    question: '這包泡麵我只吃一半可以嗎？',
    language: 'zh-TW',
    conditionIds: ['hypertension'],
    customCondition: '',
    profileId: 'senior',
    localOnly: false,
    recentScanSummary: summaryZh,
    healthSnapshot: {},
    fetchImpl: async (_url: string, init?: any) => {
      capturedInit = init;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          data: {
            key_takeaway: '只吃一半且不喝湯，鈉攝取會減半。',
            answer: '可以偶爾只吃半包並避免喝湯。',
            safe_tips: ['少放一半調味粉'],
            voice_script: '可以偶爾只吃半包。',
            source: 'cloud_ai',
          },
        }),
      };
    },
  });
  assert.equal(cloudAns.source, 'cloud_ai');
  assert.ok(capturedInit?.headers?.['X-LabelBuddy-Signature']);
  const sentBody = JSON.parse(capturedInit.body);
  assert.equal(sentBody.profileId, 'senior');
  assert.equal(sentBody.foodContext, summaryZh);

  // 6. 429 節流與網路異常分類
  await assert.rejects(
    () =>
      askHealthQuestion({
        question: '測試節流',
        language: 'zh-TW',
        conditionIds: [],
        customCondition: '',
        localOnly: false,
        healthSnapshot: {},
        fetchImpl: async () => ({
          ok: false,
          status: 429,
          json: async () => ({ error: 'RATE_LIMITED', message: '太頻繁' }),
        }),
      }),
    (err: unknown) => err instanceof QaError && err.kind === 'rate_limited',
  );

  await assert.rejects(
    () =>
      askHealthQuestion({
        question: '測試斷網',
        language: 'zh-TW',
        conditionIds: [],
        customCondition: '',
        localOnly: false,
        healthSnapshot: {},
        fetchImpl: async () => {
          throw new Error('ECONNRESET');
        },
      }),
    (err: unknown) => err instanceof QaError && err.kind === 'network',
  );
});

test('Worker /api/ask-health-question 支援可選 foodContext 並安全截斷', async () => {
  const originalFetch = globalThis.fetch;
  const capturedSystemPrompts: string[] = [];

  globalThis.fetch = (async (_input: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}'));
    capturedSystemPrompts.push(String(body?.messages?.[0]?.content ?? ''));
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                key_takeaway: 'ok',
                answer: 'ok',
                safe_tips: ['tip'],
                voice_script: 'ok',
              }),
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  try {
    const withContext = await worker.fetch(
      new Request('https://example.workers.dev/api/ask-health-question', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '10.20.30.11',
          ...buildWorkerAuthHeaders('POST', '/api/ask-health-question'),
        },
        body: JSON.stringify({
          question: '只吃一半可以嗎？',
          language: 'zh-TW',
          profileId: 'senior',
          conditions: [],
          foodContext: '食品：紅燒牛肉泡麵｜判定：紅燈（高風險）',
        }),
      }),
      { DEEPSEEK_API_KEY: 'test-key' },
    );
    assert.equal(withContext.status, 200);
    assert.match(capturedSystemPrompts[0], /使用者最近一次掃描的食品摘要/);
    assert.match(capturedSystemPrompts[0], /紅燒牛肉泡麵/);

    const withoutContext = await worker.fetch(
      new Request('https://example.workers.dev/api/ask-health-question', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '10.20.30.12',
          ...buildWorkerAuthHeaders('POST', '/api/ask-health-question'),
        },
        body: JSON.stringify({
          question: '每天建議喝多少水？',
          language: 'en',
          profileId: 'young',
          conditions: [],
        }),
      }),
      { DEEPSEEK_API_KEY: 'test-key' },
    );
    assert.equal(withoutContext.status, 200);
    assert.doesNotMatch(capturedSystemPrompts[1], /most recently scanned food summary/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('結果頁快取與去重保護: lastAnalysis 存讀／過期／已存檔標記、dietRecords 短時去重與清除整合', () => {
  assert.ok(ALL_APP_STORAGE_KEYS.includes(STORAGE_LAST_ANALYSIS_KEY));
  clearAllStoredAppData();

  const validResult: LabelAnalysisResult = {
    risk_level: 'yellow',
    warning_title: '鈉含量偏高',
    plain_summary: '這份食品鈉含量略高。',
    alternative_advice: '建議搭配無糖茶飲並減少醬料。',
    ingredients_detected: ['小麥粉', '食鹽'],
    nutrition_concerns: ['鈉偏高'],
    matched_conditions: [],
  };

  // 1. ocr_failed 不應被快取
  saveLastAnalysis({
    analysisId: createAnalysisId(1_000_000),
    result: { ...validResult, ocr_failed: true },
    ocrText: '模糊',
    savedAt: 1_000_000,
    recordedToDiet: false,
  });
  assert.equal(loadLastAnalysis(1_001_000), null);

  // 2. 有效結果存讀與已存檔標記
  const id = createAnalysisId(1_000_000);
  const now = Date.now();
  saveLastAnalysis({
    analysisId: id,
    result: validResult,
    ocrText: '營養標示 鈉 650毫克',
    savedAt: now,
    recordedToDiet: false,
  });

  const loaded = loadLastAnalysis(now + 1000);
  assert.ok(loaded);
  assert.equal(loaded.analysisId, id);
  assert.equal(loaded.recordedToDiet, false);
  assert.equal(loaded.result.warning_title, '鈉含量偏高');

  assert.equal(markLastAnalysisRecorded('wrong-id'), false);
  assert.equal(markLastAnalysisRecorded(id), true);
  assert.equal(loadLastAnalysis(now + 2000)?.recordedToDiet, true);

  // 3. 超過 24 小時自動失效並清理
  assert.equal(loadLastAnalysis(now + 25 * 60 * 60 * 1000), null);
  assert.equal(loadLastAnalysis(now + 1000), null);

  // 4. dietRecords 短時內容去重
  const baseRec = {
    id: 'r1',
    timestamp: 100_000,
    dateString: '12/10',
    foodName: '蘇打餅乾',
    risk_level: 'yellow' as const,
    warning_title: '鈉含量偏高',
    plain_summary: '偏鹹',
  };
  assert.equal(
    isDuplicateRecentRecord(baseRec, { ...baseRec, id: 'r2', timestamp: 115_000 }),
    true,
  );
  const afterFirst = prependDietRecord([], baseRec);
  const afterDup = prependDietRecord(afterFirst, {
    ...baseRec,
    id: 'r2',
    timestamp: 115_000,
  });
  assert.equal(afterDup.length, 1);

  // 不同商品或超過 60 秒可正常寫入
  const afterOther = prependDietRecord(afterDup, {
    ...baseRec,
    id: 'r3',
    foodName: '無糖燕麥',
    risk_level: 'green',
    timestamp: 116_000,
  });
  assert.equal(afterOther.length, 2);

  // 5. clearAllStoredAppData 同步清理快取
  saveLastAnalysis({
    analysisId: 'an-clear',
    result: validResult,
    ocrText: 'test',
    savedAt: Date.now(),
    recordedToDiet: false,
  });
  clearAllStoredAppData();
  clearLastAnalysis();
  assert.equal(loadLastAnalysis(), null);
});

test('輕量 BLE 狀態橋接 (bleBridge.ts): 離線讀取已配對狀態、即時發布訂閱與清除重置', () => {
  resetBleStatusBridge();
  const prevWx = (globalThis as any).wx;
  const fakeWxStorage = new Map<string, string>([['pairedOximeter', 'dev-ox-1']]);

  (globalThis as any).wx = {
    getStorageSync: (k: string) => fakeWxStorage.get(k) ?? '',
    removeStorageSync: (k: string) => fakeWxStorage.delete(k),
  };

  try {
    // 1. 冷啟動未發布即時狀態時，應從 storage 讀出已配對但未連線
    const initial = getBleStatusSnapshot();
    assert.equal(initial.oximeter.isPaired, true);
    assert.equal(initial.oximeter.isConnected, false);
    assert.equal(initial.bloodPressureMonitor.isPaired, false);

    // 2. 訂閱與發布即時連線狀態
    let ticks = 0;
    const unsub = subscribeBleStatus(() => {
      ticks += 1;
    });

    publishBleStatusSnapshot({
      bloodPressureMonitor: { isPaired: true, isConnected: true },
      oximeter: { isPaired: true, isConnected: false },
      thermometer: { isPaired: false, isConnected: false },
    });

    assert.equal(ticks, 1);
    const live = getBleStatusSnapshot();
    assert.equal(live.bloodPressureMonitor.isPaired, true);
    assert.equal(live.bloodPressureMonitor.isConnected, true);

    // 3. 清除全部裝置配對時同步重置橋接狀態
    clearAllStoredAppData();
    assert.equal(ticks, 2);
    const afterClear = getBleStatusSnapshot();
    assert.equal(afterClear.bloodPressureMonitor.isConnected, false);
    assert.equal(afterClear.oximeter.isPaired, false);
    unsub();
  } finally {
    resetBleStatusBridge();
    if (prevWx === undefined) delete (globalThis as any).wx;
    else (globalThis as any).wx = prevWx;
  }
});

test('wxStorageAdapter 記憶體讀透快取: 重複讀取零額外原生 IO 且寫刪同步一致', () => {
  const prevWx = (globalThis as any).wx;
  const backing = new Map<string, string>([['k1', 'v1']]);
  let getCalls = 0;

  (globalThis as any).wx = {
    getStorageSync: (k: string) => {
      getCalls += 1;
      return backing.get(k) ?? '';
    },
    setStorageSync: (k: string, v: string) => {
      backing.set(k, String(v));
    },
    removeStorageSync: (k: string) => {
      backing.delete(k);
    },
    getStorageInfoSync: () => ({ keys: Array.from(backing.keys()) }),
  };

  try {
    installWxStorage();
    assert.equal(getItem('k1'), 'v1');
    assert.equal(getItem('k1'), 'v1');
    assert.equal(getItem('k1'), 'v1');
    assert.equal(getCalls, 1);

    assert.equal(getItem('missing'), null);
    assert.equal(getItem('missing'), null);
    assert.equal(getCalls, 2);

    setItem('k1', 'v2');
    assert.equal(getItem('k1'), 'v2');
    assert.equal(getCalls, 2);

    removeItem('k1');
    assert.equal(getItem('k1'), null);
    assert.equal(getCalls, 2);
  } finally {
    configureStorage(null);
    if (prevWx === undefined) delete (globalThis as any).wx;
    else (globalThis as any).wx = prevWx;
  }
});

test('healthKit 快取與版本號: 重複讀取不重覆 JSON 解析，寫入清除遞增版本號', () => {
  const prevWx = (globalThis as any).wx;
  const store = new Map<string, string>();
  let getCalls = 0;

  (globalThis as any).wx = {
    getStorageSync: (k: string) => {
      getCalls += 1;
      return store.get(k) ?? '';
    },
    setStorageSync: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeStorageSync: (k: string) => {
      store.delete(k);
    },
  };

  try {
    const v0 = getHealthRecordsVersion();
    assert.deepEqual(loadHealthRecords(), []);
    assert.deepEqual(loadHealthRecords(), []);
    assert.equal(getCalls, 1);

    saveHealthMeasurement({
      id: 'hk-cache-1',
      deviceType: 'thermometer',
      timestamp: Date.now(),
      temperature: 36.7,
    });
    const v1 = getHealthRecordsVersion();
    assert.equal(v1, v0 + 1);
    assert.equal(loadHealthRecords().length, 1);
    assert.equal(getCalls, 1);

    clearHealthRecords();
    const v2 = getHealthRecordsVersion();
    assert.equal(v2, v1 + 1);
    assert.equal(loadHealthRecords().length, 0);
    assert.equal(getCalls, 1);
  } finally {
    if (prevWx === undefined) delete (globalThis as any).wx;
    else (globalThis as any).wx = prevWx;
  }
});

test('bleBridge 離線回退快取: 重複快照零重複 storage 讀取且 publish/reset 正確失效', () => {
  resetBleStatusBridge();
  const prevWx = (globalThis as any).wx;
  const fakeStore = new Map<string, string>([['pairedThermometer', 'dev-t-1']]);
  let getCalls = 0;

  (globalThis as any).wx = {
    getStorageSync: (k: string) => {
      getCalls += 1;
      return fakeStore.get(k) ?? '';
    },
    removeStorageSync: (k: string) => {
      fakeStore.delete(k);
    },
  };

  try {
    const s1 = getBleStatusSnapshot();
    const s2 = getBleStatusSnapshot();
    assert.equal(s1.thermometer.isPaired, true);
    assert.equal(s2.thermometer.isPaired, true);
    assert.equal(getCalls, 3);

    fakeStore.delete('pairedThermometer');
    resetBleStatusBridge();
    const s3 = getBleStatusSnapshot();
    assert.equal(s3.thermometer.isPaired, false);
    assert.equal(getCalls, 6);
  } finally {
    resetBleStatusBridge();
    if (prevWx === undefined) delete (globalThis as any).wx;
    else (globalThis as any).wx = prevWx;
  }
});

test('統一防連點導覽層 (navigation.ts): 兩層主頁堆疊、全站返回直達主頁與 320ms 冷卻鎖定', () => {
  assert.deepEqual(
    planNavigationAction({
      targetPath: HOME_ROUTE,
      stackRoutes: [HOME_ROUTE, '/pages/scan/index', '/pages/result/index'],
    }),
    { action: 'navigateBack', delta: 2 },
  );

  // 從主頁進入子頁走 navigateTo，形成 [HOME, 子頁] 兩層棧
  assert.deepEqual(
    planNavigationAction({
      targetPath: '/pages/camera/index',
      stackRoutes: [HOME_ROUTE],
      mode: 'push',
    }),
    { action: 'navigateTo', url: '/pages/camera/index' },
  );

  // 子頁切往其他子頁（無論 push 或 drawer）改走 redirectTo，維持 [HOME, 當前子頁] 兩層堆疊，
  // 確保系統返回鍵一律一步回到主頁
  assert.deepEqual(
    planNavigationAction({
      targetPath: '/pages/history/index',
      stackRoutes: [HOME_ROUTE, '/pages/scan/index'],
      mode: 'drawer',
    }),
    { action: 'redirectTo', url: '/pages/history/index' },
  );
  assert.deepEqual(
    planNavigationAction({
      targetPath: '/pages/result/index',
      stackRoutes: [HOME_ROUTE, '/pages/camera/index'],
      mode: 'push',
    }),
    { action: 'redirectTo', url: '/pages/result/index' },
  );

  // 首次引導例外：棧內無主頁且從 onboarding 前往 privacy 時允許 navigateTo 並退回 onboarding
  assert.deepEqual(
    planNavigationAction({
      targetPath: '/subpackages/privacy/index',
      stackRoutes: ['/pages/onboarding/index'],
      mode: 'push',
    }),
    { action: 'navigateTo', url: '/subpackages/privacy/index' },
  );
  assert.deepEqual(
    planNavigationAction({
      targetPath: '/pages/onboarding/index',
      stackRoutes: ['/pages/onboarding/index', '/subpackages/privacy/index'],
    }),
    { action: 'navigateBack', delta: 1 },
  );

  resetNavigationLock();
  resetPageTransitions();
  let navCalls = 0;
  let redirectCalls = 0;
  let backCalls = 0;
  let lastBackDelta = 0;
  let relaunchCalls = 0;
  let clock = 1000;
  let pendingComplete: (() => void) | undefined;

  const adapter = {
    getCurrentPages: () => [{ route: 'pages/index/index' }, { route: 'pages/scan/index' }],
    navigateTo: (opts: any) => {
      navCalls += 1;
      pendingComplete = opts.complete;
    },
    redirectTo: (opts: any) => {
      redirectCalls += 1;
      pendingComplete = opts.complete;
    },
    navigateBack: (opts: any) => {
      backCalls += 1;
      lastBackDelta = opts.delta ?? 1;
      opts.complete?.();
    },
    reLaunch: () => {
      relaunchCalls += 1;
    },
    now: () => clock,
  };

  assert.equal(navigateFromDrawer('/pages/history/index', adapter), 'redirectTo');
  assert.equal(redirectCalls, 1);
  assert.equal(navCalls, 0);
  // 導覽尚未 complete 前連續點擊會被鎖定
  assert.equal(navigateSmooth('/pages/settings/index', { adapter }), 'locked');
  // 即使 native complete 提早於 20ms 回呼，320ms 冷卻窗口內仍防止連點中斷原生滑動
  pendingComplete?.();
  clock += 100;
  assert.equal(navigateSmooth('/pages/result/index', { adapter }), 'locked');

  // 超過 320ms 冷卻後可正常跳轉，回首頁使用 navigateBack
  clock += 250;
  assert.equal(navigateToHome({ adapter }), 'navigateBack');
  assert.equal(backCalls, 1);
  assert.equal(lastBackDelta, 1);

  // 即使棧深超過 2 層，navigateBackSafe 亦一次彈回主頁
  clock += 350;
  const deepAdapter = {
    ...adapter,
    getCurrentPages: () => [
      { route: 'pages/index/index' },
      { route: 'pages/camera/index' },
      { route: 'pages/scan/index' },
    ],
  };
  assert.equal(navigateBackSafe(HOME_ROUTE, deepAdapter), 'navigateBack');
  assert.equal(backCalls, 2);
  assert.equal(lastBackDelta, 2);

  // 若主頁不在棧內（且非 onboarding 引導保護棧），navigateBackSafe 直接 reLaunch 回主頁
  clock += 350;
  const orphanAdapter = {
    ...adapter,
    getCurrentPages: () => [{ route: 'pages/scan/index' }, { route: 'pages/result/index' }],
  };
  assert.equal(navigateBackSafe(HOME_ROUTE, orphanAdapter), 'reLaunch');
  assert.equal(relaunchCalls, 1);
  resetNavigationLock();
  resetPageTransitions();
});

test('初始化與切頁資料讀取效能基準: 快取後單次完整讀取耗時低於 10ms', () => {
  const prevWx = (globalThis as any).wx;
  const store = new Map<string, string>();
  (globalThis as any).wx = {
    getStorageSync: (k: string) => store.get(k) ?? '',
    setStorageSync: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeStorageSync: (k: string) => {
      store.delete(k);
    },
    getStorageInfoSync: () => ({ keys: Array.from(store.keys()) }),
  };

  try {
    installWxStorage();
    saveProfileId('senior');
    saveOnboarded();
    saveHealthMeasurement({
      id: 'perf-bp-1',
      deviceType: 'bloodPressureMonitor',
      timestamp: Date.now(),
      systolicPressure: 122,
      diastolicPressure: 78,
      pulseRate: 70,
    });

    // 預熱後連續執行 100 次完整初始化讀取
    loadSettings();
    loadDietRecords();
    loadFavorites();
    loadLastAnalysis();
    loadHealthRecords();
    getBleStatusSnapshot();

    const start = performance.now();
    for (let i = 0; i < 100; i += 1) {
      loadSettings();
      loadDietRecords();
      loadFavorites();
      loadLastAnalysis();
      loadHealthRecords();
      getBleStatusSnapshot();
    }
    const elapsedMs = performance.now() - start;
    const avgMs = elapsedMs / 100;
    assert.ok(avgMs < 10, `平均初始化讀取耗時過高: ${avgMs.toFixed(4)}ms`);
  } finally {
    resetBleStatusBridge();
    configureStorage(null);
    if (prevWx === undefined) delete (globalThis as any).wx;
    else (globalThis as any).wx = prevWx;
  }
});

test('頁面無縫轉場標記與跨頁捲動意圖 (navigation.ts): 主頁進出原生滑動、子頁切換 softReveal 與手動輸入定位一次消費', () => {
  resetNavigationLock();
  resetPageTransitions();
  resetPendingScanScrollTarget();

  let clock = 5000;
  const fromHomeAdapter = {
    getCurrentPages: () => [{ route: 'pages/index/index' }],
    navigateTo: (opts: any) => opts.complete?.(),
    redirectTo: (opts: any) => opts.complete?.(),
    navigateBack: (opts: any) => opts.complete?.(),
    reLaunch: (opts: any) => opts.complete?.(),
    now: () => clock,
  };
  const fromSubpageAdapter = {
    ...fromHomeAdapter,
    getCurrentPages: () => [{ route: 'pages/index/index' }, { route: 'pages/scan/index' }],
  };

  try {
    // 1. 主頁 → 子頁 (navigateTo) 與子頁 → 主頁 (navigateBack) 恆不觸發 softReveal
    assert.equal(navigateSmooth('/pages/camera/index', { adapter: fromHomeAdapter }), 'navigateTo');
    assert.equal(consumeNeedsSoftReveal(() => clock), false);

    clock += 400;
    assert.equal(navigateBackSafe(HOME_ROUTE, fromSubpageAdapter), 'navigateBack');
    assert.equal(consumeNeedsSoftReveal(() => clock), false);

    // 2. 子頁 → 另一子頁 (redirectTo) 與 reLaunch 標記 softReveal，且消費後立即清除
    clock += 400;
    assert.equal(navigateSmooth('/pages/history/index', { adapter: fromSubpageAdapter }), 'redirectTo');
    assert.equal(consumeNeedsSoftReveal(() => clock + 50), true);
    assert.equal(consumeNeedsSoftReveal(() => clock + 50), false);

    assert.equal(navigateSmooth('/pages/onboarding/index', { mode: 'relaunch', adapter: fromSubpageAdapter }), 'reLaunch');
    assert.equal(consumeNeedsSoftReveal(() => clock + 100), true);

    // 3. 相機頁點「手動輸入」的一次性捲動定位（消費一次即清除、逾時失效）
    requestPendingScanScrollTarget('#manual-input-card', () => clock);
    assert.equal(consumePendingScanScrollTarget(() => clock + 500), '#manual-input-card');
    assert.equal(consumePendingScanScrollTarget(() => clock + 500), null);

    requestPendingScanScrollTarget('#manual-input-card', () => clock);
    assert.equal(consumePendingScanScrollTarget(() => clock + 9000), null);
  } finally {
    resetNavigationLock();
    resetPageTransitions();
    resetPendingScanScrollTarget();
  }
});

test('語音音量 0%-100%（1% 步進）、即時調整、0% 靜音保護與語言同步', () => {
  assert.ok(ALL_APP_STORAGE_KEYS.includes(STORAGE_VOICE_VOLUME_KEY));
  assert.equal(clampVoiceVolume(-5), 0);
  assert.equal(clampVoiceVolume(108), 100);
  assert.equal(clampVoiceVolume(37.4), 37);
  assert.equal(clampVoiceVolume('abc'), DEFAULT_VOICE_VOLUME);

  clearAllAppData([STORAGE_VOICE_VOLUME_KEY]);
  assert.equal(loadVoiceVolume(), 100);
  saveVoiceVolume(1);
  assert.equal(loadVoiceVolume(), 1);
  assert.equal(loadSettings().voiceVolume, 1);
  saveVoiceVolume(64);
  assert.equal(loadVoiceVolume(), 64);

  const prevWx = (globalThis as any).wx;
  let playCount = 0;
  let lastCtx: any = null;
  (globalThis as any).wx = {
    createInnerAudioContext: () => {
      lastCtx = {
        volume: 1,
        src: '',
        play: () => {
          playCount += 1;
        },
        stop: () => {},
        destroy: () => {},
        onEnded: () => {},
        onError: () => {},
      };
      return lastCtx;
    },
  };

  try {
    let mutedCalled = false;
    const mutedStarted = speakText('測試靜音', 'zh-TW', {
      volume: 0,
      onMuted: () => {
        mutedCalled = true;
      },
    });
    assert.equal(mutedStarted, false);
    assert.equal(mutedCalled, true);
    assert.equal(playCount, 0);

    const started = speakText('音量測試', 'en', { volume: 37 });
    assert.equal(started, true);
    assert.equal(playCount, 1);
    assert.equal(lastCtx.volume, 0.37);
    assert.match(lastCtx.src, /lang=en/);

    setActiveSpeechVolume(64);
    assert.equal(lastCtx.volume, 0.64);
  } finally {
    stopSpeech();
    clearAllAppData([STORAGE_VOICE_VOLUME_KEY]);
    if (prevWx === undefined) delete (globalThis as any).wx;
    else (globalThis as any).wx = prevWx;
  }
});

test('Worker AI 思考強度 low、/api/ocr 200 unreadable 與 AI/OCR 友善錯誤提示', async () => {
  resetRateLimitStore();
  const capturedBodies: Array<{ url: string; body: any }> = [];
  const prevFetch = globalThis.fetch;

  (globalThis as any).fetch = async (url: string, init?: any) => {
    const parsedBody = init?.body ? JSON.parse(String(init.body)) : null;
    capturedBodies.push({ url, body: parsedBody });

    if (parsedBody?.messages?.[0]?.content && Array.isArray(parsedBody.messages[0].content)) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: 'UNREADABLE' } }] }),
      };
    }

    return {
      ok: true,
      status: 200,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                risk_level: 'green',
                photo_issue: null,
                warning_title: '適合',
                plain_summary: 'OK',
                alternative_advice: '',
                key_takeaway: 'OK',
                answer: 'OK',
                safe_tips: [],
                voice_script: 'OK',
              }),
            },
          },
        ],
      }),
    };
  };

  try {
    // 1) /api/ocr: reasoning_effort='low' 且無法辨識時回 200 + unreadable: true
    const ocrRes = await worker.fetch(
      new Request('https://example.workers.dev/api/ocr', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildWorkerAuthHeaders('POST', '/api/ocr'),
        },
        body: JSON.stringify({ imageDataUrl: 'data:image/jpeg;base64,AAAA', language: 'zh-TW' }),
      }),
      { DEEPSEEK_API_KEY: 'test-key' },
    );
    assert.equal(ocrRes.status, 200);
    const ocrJson: any = await ocrRes.json();
    assert.equal(ocrJson.success, false);
    assert.equal(ocrJson.unreadable, true);
    assert.equal(ocrJson.error, 'UNREADABLE');

    // 2) /api/analyze-label & /api/ask-health-question 皆使用 deepseek-flash + reasoning_effort='low'
    const analyzeRes = await worker.fetch(
      new Request('https://example.workers.dev/api/analyze-label', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildWorkerAuthHeaders('POST', '/api/analyze-label'),
        },
        body: JSON.stringify({ ocrText: '熱量 100 大卡 鈉 50 毫克', language: 'zh-TW' }),
      }),
      { DEEPSEEK_API_KEY: 'test-key' },
    );
    assert.equal(analyzeRes.status, 200);

    const qaRes = await worker.fetch(
      new Request('https://example.workers.dev/api/ask-health-question', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildWorkerAuthHeaders('POST', '/api/ask-health-question'),
        },
        body: JSON.stringify({ question: '可以喝嗎？', language: 'zh-TW' }),
      }),
      { DEEPSEEK_API_KEY: 'test-key' },
    );
    assert.equal(qaRes.status, 200);

    assert.equal(capturedBodies.length, 3);
    // /api/ocr 使用 reasoning_effort='none' 加速；分析與問答維持 'low'
    assert.equal(capturedBodies[0].body.model, 'deepseek-flash');
    assert.equal(capturedBodies[0].body.reasoning_effort, 'none');
    assert.deepEqual(capturedBodies[0].body.thinking, { type: 'disabled' });

    for (const item of capturedBodies.slice(1)) {
      assert.equal(item.body.model, 'deepseek-flash');
      assert.equal(item.body.reasoning_effort, 'low');
      assert.deepEqual(item.body.thinking, { type: 'enabled' });
    }

    // 3) 前端 recognizeLabelWithDeepSeek 收到 200 unreadable 應拋出 OcrError(ocr_required)
    const prevProxyEnv = process.env.TARO_APP_OCR_PROXY_URL;
    process.env.TARO_APP_OCR_PROXY_URL = 'https://example.workers.dev';
    (globalThis as any).fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        success: false,
        unreadable: true,
        error: 'UNREADABLE',
        message: '看不清楚營養數字',
      }),
    });
    try {
      await assert.rejects(
        () => recognizeLabelWithDeepSeek('data:image/jpeg;base64,AAAA', 'zh-TW'),
        (err: unknown) => err instanceof OcrError && err.kind === 'ocr_required',
      );
    } finally {
      if (prevProxyEnv === undefined) delete process.env.TARO_APP_OCR_PROXY_URL;
      else process.env.TARO_APP_OCR_PROXY_URL = prevProxyEnv;
    }

    // 4) AnalyzeError 不再暴露裸英文代碼，且新文案正確
    (globalThis as any).fetch = async () => {
      throw new Error('socket hang up');
    };
    await assert.rejects(
      () =>
        analyze({
          ocrText: '熱量 100 大卡',
          conditionIds: [],
          customCondition: '',
          profileId: 'young',
          language: 'zh-TW',
          mode: 'cloud_text',
        }),
      (err: unknown) =>
        err instanceof AnalyzeError && err.kind === 'network' && err.message !== 'NETWORK',
    );
    assert.equal(pick('zh-TW', 'profileFitnessSpecialHint'), '含專屬「健身專區」特別功能');
    assert.equal(pick('en', 'profileFitnessSpecialHint'), 'Unlocks Fitness Zone');
    assert.equal(pick('zh-TW', 'modeUnavailable').includes('沒有「拍照片辨識」'), false);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test('營養單位統一為國際簡稱符號制 (g / mg / kcal / mL / µg)', async () => {
  assert.equal(normalizeNutrientUnit('毫克'), 'mg');
  assert.equal(normalizeNutrientUnit('公克'), 'g');
  assert.equal(normalizeNutrientUnit('克(g)'), 'g');
  assert.equal(normalizeNutrientUnit('大卡'), 'kcal');
  assert.equal(normalizeNutrientUnit('毫升'), 'mL');
  assert.equal(normalizeNutrientUnit('微克'), 'µg');
  assert.equal(normalizeNutrientUnit('千焦'), 'kJ');

  assert.equal(
    normalizeUnitText('每一份量 100公克，含鈉 2350毫克、熱量 710千焦、飲品 445毫升，克服困難'),
    '每一份量 100 g，含鈉 2350 mg、熱量 170 kcal、飲品 445 mL，克服困難',
  );

  const kjFact = normalizeNutrientFact({
    name: '熱量',
    value: 837,
    unit: '千焦',
    dailyLimit: 8368,
    percent: 10,
    direction: 'limit',
    basis: 'per_serving',
    basisNote: '每份 100公克',
  });
  assert.equal(kjFact.unit, 'kcal');
  assert.equal(kjFact.value, 200);
  assert.equal(kjFact.dailyLimit, 2000);
  assert.equal(kjFact.basisNote, '每份 100 g');

  const normalizedRes = normalizeResultUnits({
    risk_level: 'yellow',
    warning_title: '高鈉 1200毫克',
    plain_summary: '每份含糖 12公克、熱量 150大卡',
    alternative_advice: '改喝 250毫升無糖茶',
    ingredients_detected: ['白砂糖', '濃縮麥芽糊精'],
    nutrient_facts: [
      { name: '鈉', value: 1200, unit: '毫克', dailyLimit: 2000, percent: 60, direction: 'limit' },
    ],
  });
  assert.equal(normalizedRes.warning_title, '高鈉 1200 mg');
  assert.equal(normalizedRes.plain_summary, '每份含糖 12 g、熱量 150 kcal');
  assert.equal(normalizedRes.alternative_advice, '改喝 250 mL無糖茶');
  assert.equal(normalizedRes.nutrient_facts?.[0].unit, 'mg');
  assert.deepEqual(normalizedRes.ingredients_detected, ['白砂糖', '濃縮麥芽糊精']);

  const ramenLocal = await analyze({
    ocrText: getDemoLabel('zh-TW', 'ramen').text,
    conditionIds: ['hypertension'],
    customCondition: '',
    profileId: 'senior',
    language: 'zh-TW',
    mode: 'local_only',
  });
  for (const fact of ramenLocal.nutrient_facts ?? []) {
    assert.ok(['mg', 'g', 'kcal', 'mL', 'µg'].includes(fact.unit), `未預期單位: ${fact.unit}`);
  }
});

test('歐洲／澳門葡文 (pt) 全面支援：字典完整性、TTS/STT/Worker、本機引擎、隱私條款與各模組', async () => {
  // 1. PT_TRANSLATIONS 與 TRANSLATIONS['zh-TW'] 100% 鍵對齊
  const zhKeys = Object.keys(TRANSLATIONS['zh-TW']) as Array<keyof typeof PT_TRANSLATIONS>;
  assert.ok(zhKeys.length > 500);
  for (const k of zhKeys) {
    assert.equal(typeof PT_TRANSLATIONS[k], 'string', `PT_TRANSLATIONS 缺少鍵: ${String(k)}`);
    if (TRANSLATIONS.en[k].trim().length > 0) {
      assert.ok(PT_TRANSLATIONS[k].trim().length > 0, `PT_TRANSLATIONS 空字串: ${String(k)}`);
    }
  }

  // 2. local.ts pick('pt', ...) 與 profileSummary('pt', ...)
  assert.ok(pick('pt', 'profileFitnessSpecialHint').includes('Fitness'));
  assert.ok(pick('pt', 'readAloud').length > 0);
  assert.ok(profileSummary('pt', 'senior').length > 0);

  // 3. TTS URL 編碼 lang=pt
  const ttsUrl = buildTtsUrl('Olá, bom dia', 'pt');
  assert.ok(ttsUrl.includes('lang=pt'));

  // 4. Worker /api/ocr, /api/analyze-label, /api/ask-health-question, /api/stt, /api/tts 支援 pt
  const prevFetch = (globalThis as any).fetch;
  try {
    const capturedBodies: Array<{ url: string; body: any }> = [];
    (globalThis as any).fetch = async (url: string, init?: any) => {
      if (url.includes('translate.google.com/translate_tts')) {
        capturedBodies.push({ url, body: null });
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => new Uint8Array([0xff, 0xfb, 0x90, 0x00]).buffer,
        };
      }
      if (url.includes('api.deepseek.com')) {
        const parsed = JSON.parse(String(init?.body || '{}'));
        capturedBodies.push({ url, body: parsed });
        const sys = String(parsed.messages?.[0]?.content || '');
        if (sys.includes('nutrition label transcriber') || sys.includes('nutrition label')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ choices: [{ message: { content: 'Declaração nutricional\nSódio 200 mg' } }] }),
          };
        }
        if (sys.includes('questions')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              choices: [{
                message: {
                  content: JSON.stringify({
                    key_takeaway: 'Modere o sal.',
                    answer: 'Prefira alimentos com menos de 120 mg de sódio por 100 g.',
                    safe_tips: ['Compare o sódio por 100 g'],
                    voice_script: 'Modere o sal no dia a dia.',
                  }),
                },
              }],
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            choices: [{
              message: {
                content: JSON.stringify({
                  risk_level: 'green',
                  warning_title: 'Adequado',
                  plain_summary: 'Baixo teor de sódio.',
                  alternative_advice: 'Boa escolha.',
                  nutrition_concerns: [],
                  matched_conditions: [],
                  nutrient_facts: [],
                }),
              },
            }],
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    };

    const env = {
      DEEPSEEK_API_KEY: 'test-key',
      ALLOWED_ORIGINS: '*',
      AI: {
        run: async (_model: string, input: any) => {
          capturedBodies.push({ url: 'workers-ai:whisper', body: input });
          return { text: 'Posso beber isto?' };
        },
      },
    };

    const ocrRes = await worker.fetch(
      new Request('https://example.com/api/ocr', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildWorkerAuthHeaders('POST', '/api/ocr'),
        },
        body: JSON.stringify({ imageDataUrl: 'data:image/jpeg;base64,AAAA', language: 'pt' }),
      }),
      env as any,
    );
    assert.equal(ocrRes.status, 200);
    assert.equal(capturedBodies[0].body.reasoning_effort, 'none');

    const analyzeRes = await worker.fetch(
      new Request('https://example.com/api/analyze-label', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildWorkerAuthHeaders('POST', '/api/analyze-label'),
        },
        body: JSON.stringify({ ocrText: 'Sódio 120 mg', conditions: [], profileId: 'young', language: 'pt' }),
      }),
      env as any,
    );
    assert.equal(analyzeRes.status, 200);
    assert.equal(capturedBodies[1].body.reasoning_effort, 'low');
    assert.ok(String(capturedBodies[1].body.messages[0].content).includes('Português Europeu'));

    const qaRes = await worker.fetch(
      new Request('https://example.com/api/ask-health-question', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildWorkerAuthHeaders('POST', '/api/ask-health-question'),
        },
        body: JSON.stringify({ question: 'Posso comer isto?', language: 'pt', conditions: [], profileId: 'young' }),
      }),
      env as any,
    );
    assert.equal(qaRes.status, 200);
    assert.equal(capturedBodies[2].body.reasoning_effort, 'low');

    const sttRes = await worker.fetch(
      new Request('https://example.com/api/stt', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildWorkerAuthHeaders('POST', '/api/stt'),
        },
        body: JSON.stringify({ audioBase64: 'AAAA', language: 'pt' }),
      }),
      env as any,
    );
    assert.equal(sttRes.status, 200);
    assert.equal(capturedBodies[3].body.language, 'pt');

    const ttsRes = await worker.fetch(
      new Request('https://example.com/api/tts?lang=pt&text=Ol%C3%A1'),
      env as any,
    );
    assert.equal(ttsRes.status, 200);
    assert.equal(ttsRes.headers.get('Content-Type'), 'audio/mpeg');
    assert.ok(capturedBodies[4].url.includes('tl=pt-PT'));
  } finally {
    (globalThis as any).fetch = prevFetch;
  }

  // 5. 離線本機分析：葡文標籤 + Sal -> Sodium 換算 + 國際單位
  const ptDemo = getDemoLabel('pt', 'ramen');
  const ptLocalResult = await analyze({
    ocrText: ptDemo.text,
    conditionIds: ['hypertension'],
    customCondition: '',
    profileId: 'senior',
    language: 'pt',
    mode: 'local_only',
  });
  assert.equal(ptLocalResult.risk_level, 'red');
  assert.ok(ptLocalResult.warning_title.length > 0);
  assert.ok(!/[\u4e00-\u9fff]/.test(ptLocalResult.plain_summary), '葡文結果不應殘留中文');
  for (const fact of ptLocalResult.nutrient_facts ?? []) {
    assert.ok(['mg', 'g', 'kcal', 'mL', 'µg'].includes(fact.unit));
  }

  const salNormalized = normalizeNutritionText('Declaração nutricional\nValor energético 100 kcal\nSal 2,5 g\nAçúcares 12 g');
  assert.ok(salNormalized.includes('Sodium 1000 mg'));

  // 6. 離線問答葡文
  const ptQa = await askHealthQuestion({
    question: 'Tenho hipertensão, posso comer isto?',
    language: 'pt',
    conditionIds: ['hypertension'],
    customCondition: '',
    localOnly: true,
  });
  assert.equal(ptQa.source, 'smart_health_qa');
  assert.ok(ptQa.key_takeaway.length > 0);
  assert.ok(!/[\u4e00-\u9fff]/.test(ptQa.answer));

  // 7. 隱私條款、食育學堂、健身專區、週報、藍牙提醒、收藏分享
  const ptPolicy = getPrivacyPolicy('pt');
  assert.equal(ptPolicy.sections.length, 10);
  assert.ok(ptPolicy.jurisdictionLabel.includes('8/2005'));

  const ptCard = localizeCard(KNOWLEDGE_CARDS[0], 'pt');
  assert.ok(ptCard.title.length > 0 && !/[\u4e00-\u9fff]/.test(ptCard.title));
  const ptQuiz = localizeQuestion(QUIZ_QUESTIONS[0], 'pt');
  assert.ok(ptQuiz.question.length > 0 && !/[\u4e00-\u9fff]/.test(ptQuiz.question));

  assert.ok(!/[\u4e00-\u9fff]/.test(pickFitnessText(FITNESS_GOALS[0].label, 'pt')));

  const ptAlerts = evaluateHealthAlerts(
    {
      bloodPressure: {
        deviceType: 'bloodPressureMonitor',
        timestamp: Date.now(),
        systolicPressure: 155,
        diastolicPressure: 95,
        pulseRate: 78,
      },
    },
    'pt',
  );
  assert.equal(ptAlerts.hasHighBp, true);
  assert.ok(ptAlerts.alerts[0].includes('155/95'));

  const ptReport = buildWeeklyHealthReport({
    records: [],
    stats: { total: 0, greenCount: 0, yellowCount: 0, redCount: 0, score: 0, letter: 'C' },
    healthSnapshot: {},
    language: 'pt',
  });
  assert.ok(ptReport.includes('Relatório Semanal'));

  const ptShare = buildFavoritesShareText([], 'pt');
  assert.ok(ptShare.includes('Lista de Compras Seguras'));
});

test('頁面專屬轉場與雙面無縫遮罩 (navigation.ts): 維持兩層頁棧、消除跨頁閃主頁並支援三語提示', async () => {
  resetNavigationLock();
  resetPageTransitions();

  // 1. 轉場類型解析
  assert.equal(resolvePageTransitionKind('/pages/camera/index', 'navigateTo'), 'camera');
  assert.equal(resolvePageTransitionKind('/pages/result/index', 'navigateTo'), 'result');
  assert.equal(resolvePageTransitionKind('/pages/history/index', 'redirectTo'), 'cross');
  assert.equal(resolvePageTransitionKind('/pages/settings/index', 'navigateTo'), 'forward');

  // 2. 三語轉場提示
  for (const lang of ['zh-TW', 'en', 'pt'] as const) {
    assert.ok(pick(lang, 'transitionOpeningCamera').length > 0);
    assert.ok(pick(lang, 'transitionLoadingPage').length > 0);
    assert.ok(pick(lang, 'transitionResultTitle').length > 0);
  }

  // 3. 雙面無縫轉場幕：子頁 A -> 子頁 B 時先廣播 coverHome: true，等待 CROSS_REDIRECT_DELAY_MS 後才呼叫 redirectTo
  const events: Array<{ id?: number; coverHome?: boolean; targetPath?: string; action?: string } | null> = [];
  const unsubscribe = subscribePageTransition((state) => {
    events.push(state ? { id: state.id, coverHome: state.coverHome, targetPath: state.targetPath, action: state.action } : null);
  });

  let redirectCalls = 0;
  let backCalls = 0;
  let clock = 10_000;
  const adapter = {
    getCurrentPages: () => [{ route: 'pages/index/index' }, { route: 'pages/scan/index' }],
    navigateTo: (opts: any) => opts.complete?.(),
    redirectTo: (opts: any) => {
      redirectCalls += 1;
      opts.complete?.();
    },
    navigateBack: (opts: any) => {
      backCalls += 1;
      opts.complete?.();
    },
    reLaunch: (opts: any) => opts.complete?.(),
    now: () => clock,
  };

  try {
    const status = navigateFromDrawer('/pages/history/index', adapter);
    assert.equal(status, 'redirectTo');
    // 立即已廣播 coverHome: true 遮住底層主頁，且尚未立即觸發 redirectTo 銷毀子頁
    assert.equal(redirectCalls, 0);
    const active = getActivePageTransition(() => clock);
    assert.ok(active !== null);
    assert.equal(active.coverHome, true);
    assert.equal(active.targetPath, '/pages/history/index');
    assert.equal(active.kind, 'cross');

    // 等待超過 CROSS_REDIRECT_DELAY_MS (55ms) 後 redirectTo 正式執行
    await new Promise((r) => setTimeout(r, CROSS_REDIRECT_DELAY_MS + 35));
    assert.equal(redirectCalls, 1);

    // 新頁首幀完成後呼叫 completePageTransition 清除主頁遮罩
    completePageTransition(active.id);
    assert.equal(getActivePageTransition(() => clock), null);
    assert.equal(events[events.length - 1], null);

    // 4. 返回主頁：立即清除任何轉場遮罩並 0ms 執行 navigateBack
    clock += 400;
    assert.equal(navigateBackSafe(HOME_ROUTE, adapter), 'navigateBack');
    assert.equal(backCalls, 1);
    assert.equal(getActivePageTransition(() => clock), null);
  } finally {
    unsubscribe();
    clearActivePageTransition();
    resetNavigationLock();
    resetPageTransitions();
  }
});
