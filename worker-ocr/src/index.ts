/**
 * LabelBuddy 免費版 DeepSeek OCR 代理（Cloudflare Workers）
 *
 * 將 DEEPSEEK_API_KEY 保存在 Cloudflare Secret 中，小程序只呼叫此代理網址，
 * 避免金鑰外洩。
 */

interface Env {
  DEEPSEEK_API_KEY?: string;
  AI?: {
    run: (model: string, input: Record<string, unknown>) => Promise<any>;
  };
}

const DEEPSEEK_API_URL = 'https://api.deepseek.com/chat/completions';
const DEEPSEEK_VISION_MODEL = 'deepseek-flash';
const DEEPSEEK_CHAT_MODEL = 'deepseek-chat';
const WHISPER_MODEL = '@cf/openai/whisper-large-v3-turbo';
const MAX_IMAGE_DATA_URL_LEN = 6 * 1024 * 1024;
const MAX_AUDIO_BASE64_LEN = 2_500_000;

async function fetchWithTimeout(
  input: string,
  init: RequestInit = {},
  timeoutMs = 22000,
): Promise<Response> {
  if (typeof AbortController === 'undefined') {
    return fetch(input, init);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/api/health') {
      return json(200, {
        status: 'ok',
        service: 'LabelBuddy DeepSeek OCR Proxy',
        hasKey: Boolean(env.DEEPSEEK_API_KEY?.trim()),
      });
    }

    if (request.method === 'GET' && url.pathname === '/api/tts') {
      return handleTts(url);
    }

    if (request.method === 'GET' && url.pathname === '/api/barcode') {
      return handleBarcodeLookup(url);
    }

    if (request.method === 'POST' && url.pathname === '/api/stt') {
      return handleSpeechToText(request, env);
    }

    if (request.method === 'POST' && url.pathname === '/api/ask-health-question') {
      return handleAskHealthQuestion(request, env);
    }

    if (request.method === 'POST' && url.pathname === '/api/analyze-label') {
      return handleAnalyzeLabel(request, env);
    }

    if (request.method !== 'POST' || url.pathname !== '/api/ocr') {
      return json(404, { error: 'NOT_FOUND', message: '請使用 GET /api/tts、GET /api/barcode、POST /api/stt、POST /api/ocr、POST /api/analyze-label 或 POST /api/ask-health-question' });
    }

    const apiKey = env.DEEPSEEK_API_KEY?.trim();
    if (!apiKey) {
      return json(500, {
        error: 'OCR_PROXY_NOT_CONFIGURED',
        message: '代理伺服器尚未設定 DEEPSEEK_API_KEY。',
      });
    }

    let payload: { imageDataUrl?: unknown; language?: unknown };
    try {
      payload = (await request.json()) as { imageDataUrl?: unknown; language?: unknown };
    } catch {
      return json(400, { error: 'INVALID_JSON', message: '請求格式必須為 JSON。' });
    }

    const imageDataUrl = typeof payload.imageDataUrl === 'string' ? payload.imageDataUrl.trim() : '';
    const language = payload.language === 'en' ? 'en' : 'zh-TW';

    if (!imageDataUrl.startsWith('data:image/')) {
      return json(400, { error: 'INVALID_IMAGE', message: '請提供有效的圖片 Data URL。' });
    }
    if (imageDataUrl.length > MAX_IMAGE_DATA_URL_LEN) {
      return json(413, { error: 'IMAGE_TOO_LARGE', message: '圖片過大，請壓縮後再試。' });
    }

    const prompt =
      language === 'en'
        ? [
            'Transcribe the food product name (if visible), the complete Nutrition Facts table (including serving size, servings per pack, calories, protein, fat, saturated fat, trans fat, carbohydrate, sugar, dietary fibre, sodium, etc.), and the Ingredients / Allergen list verbatim from this image.',
            'Output plain text only, preserving numbers and units accurately. Do not add commentary or judgement.',
            'If no nutrition label or numbers are readable in the image, reply with exactly: UNREADABLE',
          ].join('\n')
        : [
            '請逐字辨識並抄錄圖片中的食品品名（若有）、完整「營養標示」表格（包含每一份量、本包裝含幾份、熱量、蛋白質、脂肪、飽和脂肪、反式脂肪、碳水化合物、糖、膳食纖維、鈉等數字與單位），以及「成分／過敏原」文字。',
            '只輸出純文字原文，準確保留數字與單位，不要加任何解釋、評論或判斷。',
            '若圖片中看不到營養標示或數字模糊無法辨識，請只回覆：UNREADABLE',
          ].join('\n');

    let dsRes: Response;
    try {
      dsRes = await fetchWithTimeout(
        DEEPSEEK_API_URL,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: DEEPSEEK_VISION_MODEL,
            temperature: 0,
            messages: [
              {
                role: 'user',
                content: [
                  { type: 'text', text: prompt },
                  { type: 'image_url', image_url: { url: imageDataUrl } },
                ],
              },
            ],
          }),
        },
        25000,
      );
    } catch {
      return json(502, {
        error: 'UPSTREAM_NETWORK_ERROR',
        message: '代理伺服器連線 DeepSeek 失敗。',
      });
    }

    if (!dsRes.ok) {
      const errData: any = await dsRes.json().catch(() => ({}));
      const msg =
        typeof errData?.error?.message === 'string' && errData.error.message.trim()
          ? errData.error.message.trim()
          : `DeepSeek 回傳錯誤 (${dsRes.status})`;
      return json(dsRes.status === 429 ? 429 : 502, {
        error: dsRes.status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
        message: msg,
      });
    }

    const dsJson: any = await dsRes.json().catch(() => ({}));
    const text = String(dsJson?.choices?.[0]?.message?.content ?? '').trim();

    if (!text || text === 'UNREADABLE') {
      return json(422, {
        error: 'UNREADABLE',
        message:
          language === 'en'
            ? 'Could not read nutrition numbers from this photo. Please retake closer in better light.'
            : '這張照片看不清楚營養數字，請拿近一點、避開反光再拍一次，或改用貼上文字。',
      });
    }

    return json(200, { success: true, text });
  },
};

async function handleAskHealthQuestion(request: Request, env: Env): Promise<Response> {
  const apiKey = env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    return json(500, {
      error: 'OCR_PROXY_NOT_CONFIGURED',
      message: '代理伺服器尚未設定 DEEPSEEK_API_KEY。',
    });
  }

  let payload: { question?: unknown; language?: unknown; conditions?: unknown };
  try {
    payload = (await request.json()) as {
      question?: unknown;
      language?: unknown;
      conditions?: unknown;
    };
  } catch {
    return json(400, { error: 'INVALID_JSON', message: '請求格式必須為 JSON。' });
  }

  const question = typeof payload.question === 'string' ? payload.question.trim() : '';
  const language = payload.language === 'en' ? 'en' : 'zh-TW';
  const conditions = Array.isArray(payload.conditions)
    ? payload.conditions.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
    : [];

  if (!question) {
    return json(400, { error: 'EMPTY_QUESTION', message: '請輸入問題。' });
  }
  if (question.length > 500) {
    return json(400, { error: 'QUESTION_TOO_LONG', message: '問題字數過長，請精簡至 500 字內。' });
  }

  const condNote =
    conditions.length > 0
      ? language === 'en'
        ? `User health conditions / allergens: ${conditions.join(', ')}.`
        : `使用者目前的慢性病／過敏原設定：${conditions.join('、')}。`
      : '';

  const systemPrompt =
    language === 'en'
      ? [
          'You are LabelBuddy AI, a warm, plain-language food and health assistant.',
          condNote,
          'If the user input is only a greeting (like "hi", "hello") or not a food/nutrition/health question, do NOT invent a food topic; politely greet them and invite them to ask a specific food, nutrition, or health question.',
          'Always respond in valid JSON with exact keys:',
          '{"key_takeaway": "one short plain-language sentence", "answer": "warm 2-4 sentence explanation in plain English", "safe_tips": ["tip 1", "tip 2"], "voice_script": "natural spoken summary"}',
        ]
          .filter(Boolean)
          .join('\n')
      : [
          '你是 LabelBuddy AI（營養放大鏡），一位親切、用大白話回答飲食與健康疑問的助手。請使用繁體中文回答。',
          condNote,
          '如果使用者的輸入只是打招呼（例如 hi、hello、你好、嗨）或並非飲食／營養／健康相關問題，請勿自行編造咖啡或其他食物話題，請禮貌打招呼並引導對方輸入具體的飲食或健康疑問。',
          '請務必輸出合法 JSON，包含以下四個欄位：',
          '{"key_takeaway": "一句話大白話結論", "answer": "2～4 句溫暖易懂的白話解說", "safe_tips": ["實用安心小叮嚀1", "實用安心小叮嚀2"], "voice_script": "適合口語朗讀的總結"}',
        ]
          .filter(Boolean)
          .join('\n');

  let dsRes: Response;
  try {
    dsRes = await fetchWithTimeout(
      DEEPSEEK_API_URL,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: DEEPSEEK_CHAT_MODEL,
          temperature: 0.3,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: question },
          ],
        }),
      },
      20000,
    );
  } catch {
    return json(502, {
      error: 'UPSTREAM_NETWORK_ERROR',
      message: '代理伺服器連線 DeepSeek 失敗。',
    });
  }

  if (!dsRes.ok) {
    const errData: any = await dsRes.json().catch(() => ({}));
    const msg =
      typeof errData?.error?.message === 'string' && errData.error.message.trim()
        ? errData.error.message.trim()
        : `DeepSeek 回傳錯誤 (${dsRes.status})`;
    return json(dsRes.status === 429 ? 429 : 502, {
      error: dsRes.status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
      message: msg,
    });
  }

  const dsJson: any = await dsRes.json().catch(() => ({}));
  const rawContent = String(dsJson?.choices?.[0]?.message?.content ?? '').trim();

  let parsed: any = {};
  try {
    parsed = JSON.parse(rawContent);
  } catch {
    parsed = {
      key_takeaway: rawContent.slice(0, 120) || question,
      answer: rawContent,
      safe_tips: [],
      voice_script: rawContent,
    };
  }

  const safeTips = Array.isArray(parsed.safe_tips)
    ? parsed.safe_tips.filter((x: unknown): x is string => typeof x === 'string' && x.trim().length > 0)
    : [];

  return json(200, {
    success: true,
    data: {
      question,
      key_takeaway: String(parsed.key_takeaway || '').trim() || (language === 'en' ? 'Here is a quick answer:' : '為您整理如下：'),
      answer: String(parsed.answer || '').trim() || rawContent,
      safe_tips: safeTips,
      voice_script: String(parsed.voice_script || parsed.answer || '').trim(),
      source: 'cloud_ai',
    },
  });
}

async function handleTts(url: URL): Promise<Response> {
  const rawText = (url.searchParams.get('text') || '').trim();
  const lang = url.searchParams.get('lang') === 'en' ? 'en' : 'zh-TW';

  if (!rawText) {
    return json(400, { error: 'EMPTY_TEXT', message: '請提供要朗讀的文字。' });
  }
  const text = rawText.slice(0, 220);

  const googleUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(text)}`;
  try {
    const gRes = await fetchWithTimeout(
      googleUrl,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
      },
      8000,
    );
    if (gRes.ok) {
      const buf = await gRes.arrayBuffer();
      if (buf.byteLength > 0) {
        return new Response(buf, {
          status: 200,
          headers: {
            'Content-Type': 'audio/mpeg',
            'Cache-Control': 'public, max-age=86400',
            ...CORS_HEADERS,
          },
        });
      }
    }
  } catch {
    /* 失敗時改走備援語音來源 */
  }

  const youdaoLang = lang === 'en' ? 'eng' : 'zh';
  const youdaoUrl = `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(text)}&le=${youdaoLang}`;
  try {
    const yRes = await fetchWithTimeout(youdaoUrl, {}, 8000);
    if (yRes.ok) {
      const buf = await yRes.arrayBuffer();
      if (buf.byteLength > 0) {
        return new Response(buf, {
          status: 200,
          headers: {
            'Content-Type': 'audio/mpeg',
            'Cache-Control': 'public, max-age=86400',
            ...CORS_HEADERS,
          },
        });
      }
    }
  } catch {
    /* 備援失敗 */
  }

  return json(502, { error: 'TTS_UNAVAILABLE', message: '語音服務暫時無法使用。' });
}

async function handleAnalyzeLabel(request: Request, env: Env): Promise<Response> {
  const apiKey = env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    return json(500, {
      error: 'OCR_PROXY_NOT_CONFIGURED',
      message: '代理伺服器尚未設定 DEEPSEEK_API_KEY。',
    });
  }

  let payload: {
    ocrText?: unknown;
    conditions?: unknown;
    profileId?: unknown;
    language?: unknown;
  };
  try {
    payload = (await request.json()) as {
      ocrText?: unknown;
      conditions?: unknown;
      profileId?: unknown;
      language?: unknown;
    };
  } catch {
    return json(400, { error: 'INVALID_JSON', message: '請求格式必須為 JSON。' });
  }

  const ocrText = typeof payload.ocrText === 'string' ? payload.ocrText.trim() : '';
  const language = payload.language === 'en' ? 'en' : 'zh-TW';
  const conditions = Array.isArray(payload.conditions)
    ? payload.conditions.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
    : [];

  if (!ocrText) {
    return json(400, { error: 'EMPTY_OCR_TEXT', message: '請提供食品營養標示文字。' });
  }
  if (ocrText.length > 4000) {
    return json(400, { error: 'OCR_TEXT_TOO_LONG', message: '標籤文字過長，請精簡後再試。' });
  }

  const condNote =
    conditions.length > 0
      ? language === 'en'
        ? `User health conditions / allergens: ${conditions.join(', ')}.`
        : `使用者的慢性病／過敏原設定：${conditions.join('、')}。`
      : language === 'en'
        ? 'No specific chronic conditions selected.'
        : '使用者未特別勾選慢性病。';

  const systemPrompt =
    language === 'en'
      ? [
          'You are LabelBuddy AI, a warm, accurate food nutrition label analyst for older adults and everyday shoppers.',
          condNote,
          'The user provides OCR text from a food/drink package (which may be in Simplified Chinese, Traditional Chinese, or English, such as 营养成分表, 營養標示, Nutrition Facts, 配料表, Ingredients).',
          'IMPORTANT: If the text contains nutrition numbers (calories/energy, protein, fat, carbohydrate, sugar, sodium, vitamins) or food ingredients, it IS a valid food label — NEVER set photo_issue to "not_food_label". Only set photo_issue to "not_food_label" if the text is clearly unrelated to food or beverages.',
          'Write ALL output text fields (warning_title, plain_summary, alternative_advice, knowledge_point, label_reading_tip, daily_limit_context, nutrition_concerns, matched_conditions, nutrient_facts[].name, nutrient_facts[].basisNote) strictly in natural English without leaving Chinese characters.',
          'Respond in valid JSON with exact keys:',
          '{"risk_level":"red"|"yellow"|"green","photo_issue":null,"warning_title":"short title with 1 emoji","plain_summary":"2-3 plain English sentences","alternative_advice":"1-2 practical sentences","knowledge_point":"1 sentence explaining why a key nutrient here matters","label_reading_tip":"1 sentence on what to check next time","daily_limit_context":"1 sentence comparing this serving to daily limit","ingredients_detected":["..."],"nutrition_concerns":["..."],"matched_conditions":["..."],"nutrient_facts":[{"name":"Sodium","value":120,"unit":"mg","dailyLimit":2000,"percent":6,"direction":"limit","basis":"per_serving","basisNote":"445mL"}]}',
          'For nutrient_facts: include up to 3 most relevant nutrients with numeric values from the label. direction is "limit" for sodium/sugar/fat/saturated fat/calories/carbohydrate, or "benefit" for protein/fiber/vitamins/calcium. percent = Math.round((value / dailyLimit) * 100).',
        ].join('\n')
      : [
          '你是 LabelBuddy AI（營養放大鏡），一位親切、準確的食品營養標示分析助手。請一律使用繁體中文回答。',
          condNote,
          '使用者提供的 OCR 文字可能來自簡體中文、繁體中文或英文食品包裝（例如「营养成分表」「營養標示」「配料表」「能量」「碳水化合物」「鈉」等）。',
          '【重要】只要文字中出現營養成分數字（如能量／熱量、蛋白質、脂肪、碳水化合物、糖、鈉、維生素）或食品配料，就一定是有效的食品標籤，絕對不可將 photo_issue 設為 "not_food_label"。只有在完全與食品飲料無關的文字（例如風景、發票、身分證）時，才可設 photo_issue 為 "not_food_label"。',
          '請務必輸出合法 JSON，包含以下欄位：',
          '{"risk_level":"red"|"yellow"|"green","photo_issue":null,"warning_title":"簡短標題含1個emoji","plain_summary":"2～3句溫暖易懂的大白話結論","alternative_advice":"1～2句具體飲食或替代建議","knowledge_point":"1句說明本品關鍵營養素的知識點","label_reading_tip":"1句教使用者下次買同類食品要看哪裡","daily_limit_context":"1句說明這份吃下去佔每日上限多少","ingredients_detected":["成分1"],"nutrition_concerns":["須注意項1"],"matched_conditions":["對應病症1"],"nutrient_facts":[{"name":"鈉","value":120,"unit":"mg","dailyLimit":2000,"percent":6,"direction":"limit","basis":"per_serving","basisNote":"每份445mL"}]}',
          'nutrient_facts 最多列 3 項最關鍵且標示上有明確數字的營養素；direction 僅可為 "limit"（鈉/糖/脂肪/飽和脂肪/熱量/碳水化合物）或 "benefit"（蛋白質/膳食纖維/鈣/維生素），percent 為四捨五入整數。',
        ].join('\n');

  let dsRes: Response;
  try {
    dsRes = await fetchWithTimeout(
      DEEPSEEK_API_URL,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: DEEPSEEK_CHAT_MODEL,
          temperature: 0.2,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: ocrText },
          ],
        }),
      },
      22000,
    );
  } catch {
    return json(502, {
      error: 'UPSTREAM_NETWORK_ERROR',
      message: '代理伺服器連線 DeepSeek 失敗。',
    });
  }

  if (!dsRes.ok) {
    const errData: any = await dsRes.json().catch(() => ({}));
    const msg =
      typeof errData?.error?.message === 'string' && errData.error.message.trim()
        ? errData.error.message.trim()
        : `DeepSeek 回傳錯誤 (${dsRes.status})`;
    return json(dsRes.status === 429 ? 429 : 502, {
      error: dsRes.status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
      message: msg,
    });
  }

  const dsJson: any = await dsRes.json().catch(() => ({}));
  const rawContent = String(dsJson?.choices?.[0]?.message?.content ?? '').trim();

  let parsed: any = {};
  try {
    parsed = JSON.parse(rawContent);
  } catch {
    return json(502, {
      error: 'INVALID_AI_RESPONSE',
      message: 'AI 回傳格式異常，請再試一次。',
    });
  }

  const riskLevel =
    parsed.risk_level === 'red' || parsed.risk_level === 'green' ? parsed.risk_level : 'yellow';

  return json(200, {
    success: true,
    data: {
      risk_level: riskLevel,
      photo_issue: parsed.photo_issue === 'not_food_label' ? 'not_food_label' : null,
      warning_title: String(parsed.warning_title || '').trim() || (language === 'en' ? 'Nutrition Summary' : '營養標示分析'),
      plain_summary: String(parsed.plain_summary || '').trim(),
      alternative_advice: String(parsed.alternative_advice || '').trim(),
      knowledge_point: typeof parsed.knowledge_point === 'string' ? parsed.knowledge_point.trim() : undefined,
      label_reading_tip: typeof parsed.label_reading_tip === 'string' ? parsed.label_reading_tip.trim() : undefined,
      daily_limit_context: typeof parsed.daily_limit_context === 'string' ? parsed.daily_limit_context.trim() : undefined,
      ingredients_detected: Array.isArray(parsed.ingredients_detected) ? parsed.ingredients_detected : [],
      nutrition_concerns: Array.isArray(parsed.nutrition_concerns) ? parsed.nutrition_concerns : [],
      matched_conditions: Array.isArray(parsed.matched_conditions) ? parsed.matched_conditions : [],
      nutrient_facts: Array.isArray(parsed.nutrient_facts) ? parsed.nutrient_facts.slice(0, 3) : [],
      analysis_mode: 'cloud_ai',
      data_handling: 'cloud',
      ai_model: DEEPSEEK_CHAT_MODEL,
      ai_provider: 'deepseek',
    },
  });
}

function readPositiveOrZeroNumber(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return v;
  if (typeof v === 'string' && v.trim()) {
    const n = Number(v.trim());
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return undefined;
}

function roundOneDecimal(n: number): number {
  return Math.round(n * 10) / 10;
}

function extractBarcodeNutrients(
  nutriments: Record<string, unknown>,
  suffix: '_serving' | '_100g',
) {
  const getVal = (key: string) => readPositiveOrZeroNumber(nutriments[`${key}${suffix}`]);

  const rawKcal = getVal('energy-kcal');
  const rawKj = getVal('energy-kj') ?? getVal('energy');
  const caloriesKcal =
    rawKcal !== undefined
      ? Math.round(rawKcal)
      : rawKj !== undefined
        ? Math.round(rawKj / 4.184)
        : undefined;

  const rawSodiumG = getVal('sodium');
  const rawSaltG = getVal('salt');
  const sodiumMg =
    rawSodiumG !== undefined
      ? Math.round(rawSodiumG * 1000)
      : rawSaltG !== undefined
        ? Math.round((rawSaltG / 2.5) * 1000)
        : undefined;

  const proteinRaw = getVal('proteins');
  const fatRaw = getVal('fat');
  const satFatRaw = getVal('saturated-fat');
  const transFatRaw = getVal('trans-fat');
  const carbsRaw = getVal('carbohydrates');
  const sugarRaw = getVal('sugars');
  const fiberRaw = getVal('fiber');

  return {
    caloriesKcal,
    proteinG: proteinRaw !== undefined ? roundOneDecimal(proteinRaw) : undefined,
    fatG: fatRaw !== undefined ? roundOneDecimal(fatRaw) : undefined,
    saturatedFatG: satFatRaw !== undefined ? roundOneDecimal(satFatRaw) : undefined,
    transFatG: transFatRaw !== undefined ? roundOneDecimal(transFatRaw) : undefined,
    carbsG: carbsRaw !== undefined ? roundOneDecimal(carbsRaw) : undefined,
    sugarG: sugarRaw !== undefined ? roundOneDecimal(sugarRaw) : undefined,
    fiberG: fiberRaw !== undefined ? roundOneDecimal(fiberRaw) : undefined,
    sodiumMg,
  };
}

async function handleBarcodeLookup(url: URL): Promise<Response> {
  const rawCode = (url.searchParams.get('code') || '').trim();
  const code = rawCode.replace(/[\s-]+/g, '');
  const language = url.searchParams.get('lang') === 'en' ? 'en' : 'zh-TW';

  if (!/^\d{8,14}$/.test(code)) {
    return json(400, {
      error: 'INVALID_BARCODE',
      message:
        language === 'en'
          ? 'Please scan or enter a valid 8–14 digit product barcode.'
          : '請掃描或輸入有效的 8～14 位數字商品條碼。',
    });
  }

  const fields = [
    'code',
    'product_name',
    'product_name_zh',
    'product_name_en',
    'brands',
    'serving_size',
    'quantity',
    'ingredients_text',
    'ingredients_text_zh',
    'ingredients_text_en',
    'allergens',
    'allergens_tags',
    'nutriments',
    'nutrition_data_per',
  ].join(',');

  const offUrl = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${fields}`;

  let offRes: Response;
  try {
    offRes = await fetchWithTimeout(
      offUrl,
      {
        headers: {
          'User-Agent': 'LabelBuddy-AI-WeApp/1.0 (https://github.com/Spencer-F3D/labelbuddy_wechat)',
          Accept: 'application/json',
        },
      },
      10000,
    );
  } catch {
    return json(502, {
      error: 'UPSTREAM_NETWORK_ERROR',
      message:
        language === 'en'
          ? 'Could not reach the barcode database. Please try again or take a photo instead.'
          : '條碼資料庫連線逾時，請稍後重試或改拍背面營養標示。',
    });
  }

  if (offRes.status === 404) {
    return json(404, {
      error: 'BARCODE_NOT_FOUND',
      code,
      message:
        language === 'en'
          ? 'This barcode is not in the public database yet. Snap the nutrition label to analyse and remember it.'
          : '公開商品庫尚無此條碼資料，請直接拍背面營養標示分析，系統會記住此條碼供下次使用。',
    });
  }

  if (!offRes.ok) {
    return json(502, {
      error: 'UPSTREAM_ERROR',
      message:
        language === 'en'
          ? `Barcode database error (${offRes.status}).`
          : `條碼資料庫服務異常（${offRes.status}）。`,
    });
  }

  const offJson: any = await offRes.json().catch(() => null);
  if (!offJson || offJson.status !== 1 || !offJson.product) {
    return json(404, {
      error: 'BARCODE_NOT_FOUND',
      code,
      message:
        language === 'en'
          ? 'This barcode is not in the public database yet. Snap the nutrition label to analyse and remember it.'
          : '公開商品庫尚無此條碼資料，請直接拍背面營養標示分析，系統會記住此條碼供下次使用。',
    });
  }

  const product = offJson.product as Record<string, any>;
  const productName =
    language === 'en'
      ? String(product.product_name_en || product.product_name || product.product_name_zh || '').trim()
      : String(product.product_name_zh || product.product_name || product.product_name_en || '').trim();
  const brand = String(product.brands || '').split(',')[0].trim();
  const servingSize = String(product.serving_size || '').trim();
  const ingredientsText =
    language === 'en'
      ? String(product.ingredients_text_en || product.ingredients_text || product.ingredients_text_zh || '').trim()
      : String(product.ingredients_text_zh || product.ingredients_text || product.ingredients_text_en || '').trim();

  const allergenSet = new Set<string>();
  if (Array.isArray(product.allergens_tags)) {
    for (const tag of product.allergens_tags) {
      if (typeof tag === 'string' && tag.trim()) {
        const cleaned = tag.replace(/^[a-z]{2,3}:/i, '').trim();
        if (cleaned) allergenSet.add(cleaned);
      }
    }
  }
  if (allergenSet.size === 0 && typeof product.allergens === 'string' && product.allergens.trim()) {
    for (const part of product.allergens.split(/[,，、;；]/)) {
      const cleaned = part.replace(/^[a-z]{2,3}:/i, '').trim();
      if (cleaned) allergenSet.add(cleaned);
    }
  }
  const allergens = Array.from(allergenSet);

  const nutriments =
    product.nutriments && typeof product.nutriments === 'object'
      ? (product.nutriments as Record<string, unknown>)
      : {};

  const servingKeys = ['energy-kcal', 'energy-kj', 'energy', 'proteins', 'fat', 'carbohydrates', 'sugars', 'sodium', 'salt'];
  const servingFieldCount = servingKeys.filter(
    (k) => readPositiveOrZeroNumber(nutriments[`${k}_serving`]) !== undefined,
  ).length;
  const useServing = Boolean(servingSize) && servingFieldCount >= 2;
  const basis: 'per_serving' | 'per_100g' = useServing ? 'per_serving' : 'per_100g';

  let nutrients = extractBarcodeNutrients(nutriments, useServing ? '_serving' : '_100g');
  let finalBasis = basis;
  const hasAny = (n: typeof nutrients) => Object.values(n).some((v) => typeof v === 'number' && Number.isFinite(v));

  if (!hasAny(nutrients) && useServing) {
    nutrients = extractBarcodeNutrients(nutriments, '_100g');
    finalBasis = 'per_100g';
  }

  const hasNutrition = hasAny(nutrients);
  const hasIngredients = ingredientsText.length > 0;

  if (!hasNutrition && !hasIngredients) {
    return json(422, {
      error: 'BARCODE_INCOMPLETE',
      code,
      productName,
      message:
        language === 'en'
          ? 'Found the product name, but nutrition facts are missing. Please snap the nutrition label instead.'
          : '查到商品名稱但缺乏營養標示數字，請直接拍背面營養標示分析，系統會記住此條碼。',
    });
  }

  return new Response(
    JSON.stringify({
      success: true,
      data: {
        code,
        productName,
        brand,
        basis: finalBasis,
        servingSize,
        hasNutrition,
        hasIngredients,
        nutrients,
        ingredientsText,
        allergens,
        source: 'openfoodfacts',
      },
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=86400',
        ...CORS_HEADERS,
      },
    },
  );
}

async function handleSpeechToText(request: Request, env: Env): Promise<Response> {
  if (!env.AI || typeof env.AI.run !== 'function') {
    return json(500, {
      error: 'STT_NOT_CONFIGURED',
      message: '語音辨識服務尚未啟用 AI binding。',
    });
  }

  let payload: { audioBase64?: unknown; language?: unknown };
  try {
    payload = (await request.json()) as { audioBase64?: unknown; language?: unknown };
  } catch {
    return json(400, { error: 'INVALID_JSON', message: '請求格式必須為 JSON。' });
  }

  const rawAudio = typeof payload.audioBase64 === 'string' ? payload.audioBase64.trim() : '';
  const language = payload.language === 'en' ? 'en' : 'zh-TW';
  const cleanBase64 = rawAudio.replace(/^data:audio\/[^;]+;base64,/i, '').replace(/\s+/g, '');

  if (!cleanBase64) {
    return json(400, {
      error: 'INVALID_AUDIO',
      message: language === 'en' ? 'Please provide valid audio data.' : '請提供有效的錄音資料。',
    });
  }
  if (cleanBase64.length > MAX_AUDIO_BASE64_LEN) {
    return json(413, {
      error: 'AUDIO_TOO_LARGE',
      message:
        language === 'en'
          ? 'Recording is too long. Please keep it under 30 seconds.'
          : '錄音檔案過長，請控制在 30 秒以內。',
    });
  }

  const input: Record<string, unknown> = {
    audio: cleanBase64,
    task: 'transcribe',
    vad_filter: true,
  };
  if (language === 'en') {
    input.language = 'en';
  } else {
    input.initial_prompt =
      '以下是繁體中文的飲食與健康問題，可能包含粵語或國語，例如：高血壓可以喝咖啡嗎？糖尿病可以吃香蕉嗎？';
  }

  let aiRes: any;
  try {
    aiRes = await env.AI.run(WHISPER_MODEL, input);
  } catch {
    return json(502, {
      error: 'STT_UPSTREAM_ERROR',
      message:
        language === 'en'
          ? 'Speech recognition service failed. Please try again or type your question.'
          : '語音辨識服務暫時無法使用，請再試一次或改用打字提問。',
    });
  }

  const text = String(aiRes?.text ?? '').trim();
  if (!text) {
    return json(422, {
      error: 'EMPTY_SPEECH',
      message:
        language === 'en'
          ? 'Could not hear clear speech. Please speak closer to the microphone and try again.'
          : '沒有聽清楚您說的內容，請靠近麥克風再說一次。',
    });
  }

  return json(200, { success: true, text });
}
