/**
 * LabelBuddy 免費版 DeepSeek OCR 代理（Cloudflare Workers）
 *
 * 將 DEEPSEEK_API_KEY 保存在 Cloudflare Secret 中，小程序只呼叫此代理網址，
 * 避免金鑰外洩。
 */

interface Env {
  DEEPSEEK_API_KEY?: string;
}

const DEEPSEEK_API_URL = 'https://api.deepseek.com/chat/completions';
const DEEPSEEK_VISION_MODEL = 'deepseek-flash';
const MAX_IMAGE_DATA_URL_LEN = 6 * 1024 * 1024;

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

    if (request.method !== 'POST' || url.pathname !== '/api/ocr') {
      return json(404, { error: 'NOT_FOUND', message: '請使用 POST /api/ocr' });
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
      dsRes = await fetch(DEEPSEEK_API_URL, {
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
      });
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
