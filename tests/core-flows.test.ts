import test from 'node:test';
import assert from 'node:assert/strict';

import {
  AnalyzeError,
  analyze,
  buildConditionNames,
  buildDietRecord,
  normalizeNutritionText,
} from '../src/services/analyze';
import { getDailyNutritionAdvice } from '../src/services/advice';
import { getDemoLabel } from '../src/data/demoLabels';
import {
  STORAGE_FONT_SIZE_KEY,
  STORAGE_ONBOARDED_KEY,
  STORAGE_PROFILE_KEY,
  clearAllAppData,
  defaultFontSizeForProfile,
  loadAnalysisMode,
  loadFontSize,
  loadSettings,
  saveFontSize,
  saveOnboarded,
  saveProfileId,
} from '../src/data/settings';
import {
  STORAGE_DIET_RECORDS_KEY,
  loadDietRecords,
  prependDietRecord,
} from '../src/data/dietRecords';
import { pick } from '../src/i18n/local';
import { TRANSLATIONS } from '../src/lib/src/i18n/translations';
import { KNOWLEDGE_CARDS, QUIZ_QUESTIONS } from '../src/lib/src/data/educationContent';
import { pickLearningCard } from '../src/lib/src/utils/learnFromScan';
import { pickQuizQuestion } from '../src/lib/src/data/pickQuizQuestion';
import { answerHealthQuestionLocally } from '../src/lib/server/localAnalysis';
import { buildPlan, calcMacros } from '../src/lib/src/data/fitnessContent';
import { buildTtsUrl, splitSpeechChunks } from '../src/services/tts';
import {
  clearHealthRecords,
  evaluateHealthAlerts,
  getLatestHealthSnapshot,
  saveHealthMeasurement,
} from '../src/services/healthKit';
import { buildWeeklyHealthReport } from '../src/services/weeklyReport';
import { buildSevenDayComparison } from '../src/services/weeklyComparison';
import { getPrivacyPolicy, LEGAL_VERSION } from '../src/data/privacyPolicy';
import worker from '../worker-ocr/src/index';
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

  assert.equal(loadFontSize(), 'small');
  assert.equal(defaultFontSizeForProfile('senior'), 'large');
  assert.equal(defaultFontSizeForProfile('fitness'), 'small');
  saveFontSize('normal');
  assert.equal(loadSettings().fontSize, 'normal');

  clearAllAppData([STORAGE_PROFILE_KEY, STORAGE_ONBOARDED_KEY, STORAGE_FONT_SIZE_KEY]);
  assert.equal(loadFontSize(), 'small');
  saveProfileId('senior');
  assert.equal(loadFontSize(), 'large');
  clearAllAppData([STORAGE_PROFILE_KEY]);
});

test('local i18n pick: 新增鍵與既有鍵皆回傳正確文案', () => {
  assert.equal(pick('zh-TW', 'manualSubmit'), '開始分析標籤');
  assert.equal(pick('en', 'manualSubmit'), 'Analyze label');
  assert.equal(pick('zh-TW', 'feat5Title'), '食育學堂');
  assert.equal(pick('zh-TW', 'feat6Title'), '健康問答');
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
  const healthRes = await worker.fetch(
    new Request('https://example.workers.dev/api/health', { method: 'GET' }),
    { DEEPSEEK_API_KEY: 'test-key' },
  );
  assert.equal(healthRes.status, 200);
  const healthJson: any = await healthRes.json();
  assert.equal(healthJson.status, 'ok');
  assert.equal(healthJson.hasKey, true);

  const badOcr = await worker.fetch(
    new Request('https://example.workers.dev/api/ocr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageDataUrl: 'not-a-data-url' }),
    }),
    { DEEPSEEK_API_KEY: 'test-key' },
  );
  assert.equal(badOcr.status, 400);

  const emptyAnalyze = await worker.fetch(
    new Request('https://example.workers.dev/api/analyze-label', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
        headers: { 'Content-Type': 'application/json' },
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
