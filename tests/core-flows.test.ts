import test from 'node:test';
import assert from 'node:assert/strict';

import {
  AnalyzeError,
  analyze,
  buildConditionNames,
  buildDietRecord,
} from '../src/services/analyze';
import { getDailyNutritionAdvice } from '../src/services/advice';
import { getDemoLabel } from '../src/data/demoLabels';
import {
  STORAGE_ONBOARDED_KEY,
  STORAGE_PROFILE_KEY,
  clearAllAppData,
  loadAnalysisMode,
  loadSettings,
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

  clearAllAppData([STORAGE_PROFILE_KEY, STORAGE_ONBOARDED_KEY]);
});

test('local i18n pick: 新增鍵與既有鍵皆回傳正確文案', () => {
  assert.equal(pick('zh-TW', 'manualSubmit'), '開始分析標籤');
  assert.equal(pick('en', 'manualSubmit'), 'Analyze label');
});
