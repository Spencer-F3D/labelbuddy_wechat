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
  ALLOWED_ORIGINS?: string;
  ALLOWED_APP_IDS?: string;
  PROXY_SHARED_SECRET?: string;
  RATE_LIMITER?: {
    limit: (opts: { key: string }) => Promise<{ success: boolean }>;
  };
}

const DEEPSEEK_API_URL = 'https://api.deepseek.com/chat/completions';
const DEEPSEEK_VISION_MODEL = 'deepseek-flash';
const DEEPSEEK_CHAT_MODEL = 'deepseek-flash';
const WHISPER_MODEL = '@cf/openai/whisper-large-v3-turbo';
const MAX_IMAGE_DATA_URL_LEN = 6 * 1024 * 1024;
const MAX_AUDIO_BASE64_LEN = 2_500_000;

const DEFAULT_WEAPP_APP_ID = 'wx362e6397d70e2d31';
const DEFAULT_INTEGRITY_SALT = 'lb-weapp-v1-wx362e6397d70e2d31-2026';
const CLIENT_PREFIX = 'labelbuddy-weapp/';
const TIMESTAMP_WINDOW_SEC = 300;
const DEFAULT_ALLOWED_ORIGINS = [
  'https://servicewechat.com',
  'https://spencer-f3d.github.io',
];

const POST_BODY_LIMITS: Record<'ocr' | 'stt' | 'analyze' | 'qa', number> = {
  ocr: 6_800_000,
  stt: 3_000_000,
  analyze: 32_768,
  qa: 32_768,
};

type RateLimitBucket = 'ocr' | 'stt' | 'analyze' | 'qa' | 'tts';

interface BucketLimitConfig {
  perMinute: number;
  perHour?: number;
}

const BUCKET_LIMITS: Record<RateLimitBucket, BucketLimitConfig> = {
  ocr: { perMinute: 10, perHour: 40 },
  stt: { perMinute: 12, perHour: 60 },
  analyze: { perMinute: 20, perHour: 100 },
  qa: { perMinute: 15, perHour: 80 },
  tts: { perMinute: 40 },
};

type SupportedLanguage = 'zh-TW' | 'en' | 'pt';

function parseLanguage(raw: unknown): SupportedLanguage {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (s === 'en') return 'en';
  if (s === 'pt' || s === 'pt-pt' || s === 'pt-br') return 'pt';
  return 'zh-TW';
}

interface ProfilePromptGuide {
  zhLabel: string;
  zhPersona: string;
  zhFocus: string;
  enLabel: string;
  enPersona: string;
  enFocus: string;
  ptLabel: string;
  ptPersona: string;
  ptFocus: string;
}

const PROFILE_PROMPT_GUIDES: Record<string, ProfilePromptGuide> = {
  senior: {
    zhLabel: '長者',
    zhPersona: '像一位有耐心的家庭醫師助理，用最白話的方式說明，語氣溫暖不嚇人。',
    zhFocus: '鈉含量、添加糖、飽和脂肪、膳食纖維。',
    enLabel: 'Older adult',
    enPersona: 'Explain patiently like a warm family clinic assistant using plain language without alarming the user.',
    enFocus: 'sodium, added sugar, saturated fat, and dietary fiber.',
    ptLabel: 'Sénior',
    ptPersona: 'Explique com paciência e clareza em português europeu simples, com tom acolhedor e sem alarmismo.',
    ptFocus: 'sódio, açúcar adicionado, gordura saturada e fibra alimentar.',
  },
  child: {
    zhLabel: '兒童（6～12 歲）',
    zhPersona: '像一位親切的小兒科護理師在跟家長說明，用生活化的例子（如方糖、飲料瓶）解釋，語氣溫柔不說教。',
    zhFocus: '添加糖、鈉（兒童標準約為成人的 60%）、食品添加物（人工色素、防腐劑、甜味劑）、鈣質、蛋白質。',
    enLabel: 'Child (ages 6 to 12)',
    enPersona: 'Speak gently to the parent/caregiver like a pediatric nurse using everyday examples such as sugar cubes.',
    enFocus: 'added sugar, sodium (child limits are roughly 60% of adult limits), food additives (artificial colors/preservatives/sweeteners), calcium, and protein.',
    ptLabel: 'Criança (6 a 12 anos)',
    ptPersona: 'Fale com suavidade aos pais como uma enfermeira pediátrica, usando exemplos do dia a dia como cubos de açúcar.',
    ptFocus: 'açúcar adicionado, sódio (~60% do limite adulto), aditivos alimentares, cálcio e proteína.',
  },
  teen: {
    zhLabel: '青少年（13～18 歲）',
    zhPersona: '像一位好聊的營養系大學生，用同儕語氣直接講重點，不說教也不責備，提供可執行的替代方案。',
    zhFocus: '添加糖、咖啡因、鈉、鈣質、蛋白質、膳食纖維。',
    enLabel: 'Teenager (ages 13 to 18)',
    enPersona: 'Keep the tone relatable and practical like a friendly nutrition major, without lecturing, and offer realistic swaps.',
    enFocus: 'added sugar, caffeine, sodium, calcium, protein, and dietary fiber.',
    ptLabel: 'Adolescente (13 a 18 anos)',
    ptPersona: 'Use um tom próximo e prático, sem sermões, sugerindo alternativas realistas.',
    ptFocus: 'açúcar adicionado, cafeína, sódio, cálcio, proteína e fibra alimentar.',
  },
  fitness: {
    zhLabel: '健身人士',
    zhPersona: '像一位務實的健身教練，用數據說話但避免艱澀術語，語氣直接有行動力。',
    zhFocus: '蛋白質含量與熱量比例、添加糖、麥芽糊精等隱藏精緻碳水、鈉。',
    enLabel: 'Fitness / muscle-gain adult',
    enPersona: 'Be direct, practical, and data-driven like a realistic fitness coach without overly technical jargon.',
    enFocus: 'protein-to-calorie ratio, added sugar, hidden refined carbs (e.g. maltodextrin), and sodium.',
    ptLabel: 'Praticante de fitness',
    ptPersona: 'Seja directo, prático e orientado por dados como um treinador realista.',
    ptFocus: 'relação proteína/calorias, açúcar adicionado, maltodextrina e sódio.',
  },
  young: {
    zhLabel: '青年（外食／超商族群）',
    zhPersona: '像一位懂外食眉角的朋友，務實不說教，用便利商店或外食的實際情境舉例。',
    zhFocus: '鈉、油脂品質、膳食纖維與蔬菜搭配份量。',
    enLabel: 'Young adult (frequent takeout / convenience-store shopper)',
    enPersona: 'Sound like a practical friend who knows convenience-store and takeout habits well, without preaching.',
    enFocus: 'sodium, fat quality, dietary fiber, and vegetable pairing.',
    ptLabel: 'Jovem adulto',
    ptPersona: 'Fale como um amigo prático habituado a refeições rápidas e compras de supermercado.',
    ptFocus: 'sódio, qualidade das gorduras, fibra alimentar e acompanhamento com legumes.',
  },
  student: {
    zhLabel: '學生',
    zhPersona: '像一位親切的學長姊，用有趣好懂的方式講解，顧及有限預算，不說教也不責備。',
    zhFocus: '添加糖、熱量、鈣質、蛋白質、咖啡因。',
    enLabel: 'Student on a budget',
    enPersona: 'Be friendly and easy to follow like an older schoolmate, keeping budget realities in mind without lecturing.',
    enFocus: 'added sugar, calories, calcium, protein, and caffeine.',
    ptLabel: 'Estudante',
    ptPersona: 'Seja acessível e claro, tendo em conta um orçamento limitado e sem sermões.',
    ptFocus: 'açúcar adicionado, calorias, cálcio, proteína e cafeína.',
  },
  middle: {
    zhLabel: '中年（預防三高族群）',
    zhPersona: '像一位看重長期健康的家庭醫師，講求實證但不嚇人，強調「現在調整還來得及」。',
    zhFocus: '鈉、飽和脂肪、添加糖的長期累積、膳食纖維。',
    enLabel: 'Middle-aged adult (preventing metabolic syndrome)',
    enPersona: 'Be evidence-based and reassuring like a preventive-care physician, emphasizing that gradual adjustments now make a real difference.',
    enFocus: 'long-term accumulation of sodium, saturated fat, added sugar, and dietary fiber.',
    ptLabel: 'Meia-idade (prevenção metabólica)',
    ptPersona: 'Seja tranquilizador e baseado em factos, destacando que pequenos ajustes consistentes fazem diferença.',
    ptFocus: 'acumulação de sódio, gordura saturada, açúcar adicionado e fibra alimentar.',
  },
  pregnant: {
    zhLabel: '孕婦',
    zhPersona: '像一位細心溫和的產科護理師：先講「能不能吃」，再講營養；語氣安定不製造恐慌，遇到不確定的成分要明確提醒「不確定就先別吃，先問您的醫生」。',
    zhFocus: '酒精（零容忍）、生食與未殺菌乳製品、高汞魚類、咖啡因（每日建議上限 200 毫克）、鈉、葉酸／鐵／鈣。',
    enLabel: 'Pregnant woman',
    enPersona: 'Speak like a careful, reassuring obstetric nurse: state whether it is safe to eat first, then nutrition; avoid panic, and clearly advise skipping uncertain ingredients until checking with a doctor.',
    enFocus: 'alcohol (zero tolerance), raw or unpasteurized foods, high-mercury fish, caffeine (limit ~200 mg/day), sodium, and folate/iron/calcium.',
    ptLabel: 'Grávida',
    ptPersona: 'Fale com cuidado e tranquilidade como uma enfermeira obstetra: diga primeiro se é seguro, sem alarmismo, e recomende confirmar ingredientes incertos com o médico.',
    ptFocus: 'álcool (tolerância zero), alimentos crus ou não pasteurizados, peixes com mercúrio elevado, cafeína (máx. 200 mg/dia), sódio e folato/ferro/cálcio.',
  },
};

function buildProfilePromptNote(profileId: string, language: SupportedLanguage): string {
  const guide = PROFILE_PROMPT_GUIDES[profileId];
  if (!guide) return '';
  if (language === 'en') {
    return `User profile: ${guide.enLabel}. Tone: ${guide.enPersona} Key nutrition priorities: ${guide.enFocus}`;
  }
  if (language === 'pt') {
    return `Perfil do utilizador: ${guide.ptLabel}. Tom: ${guide.ptPersona} Prioridades nutricionais: ${guide.ptFocus}`;
  }
  return `使用者身分：${guide.zhLabel}。回答語氣：${guide.zhPersona}重點把關營養素與項目：${guide.zhFocus}`;
}

interface RateLimitEntry {
  timestamps: number[];
  lastSeenMs: number;
}

const MAX_RATE_LIMIT_KEYS = 5000;
const rateLimitStore = new Map<string, RateLimitEntry>();

/** 供自動化測試重設本機節流狀態 */
export function resetRateLimitStore(): void {
  rateLimitStore.clear();
}

function getClientIp(request: Request): string {
  const cfIp = request.headers.get('CF-Connecting-IP')?.trim();
  if (cfIp) return cfIp;
  const xff = request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim();
  if (xff) return xff;
  return 'unknown';
}

function pruneRateLimitStore(nowMs: number): void {
  const cutoff = nowMs - 3_600_000;
  for (const [k, entry] of rateLimitStore.entries()) {
    if (entry.lastSeenMs < cutoff) {
      rateLimitStore.delete(k);
    }
  }
  while (rateLimitStore.size >= MAX_RATE_LIMIT_KEYS) {
    const oldestKey = rateLimitStore.keys().next().value;
    if (!oldestKey) break;
    rateLimitStore.delete(oldestKey);
  }
}

async function checkRateLimit(
  request: Request,
  env: Env,
  bucket: RateLimitBucket,
): Promise<{ allowed: true } | { allowed: false; retryAfter: number }> {
  const ip = getClientIp(request);

  if (env.RATE_LIMITER && typeof env.RATE_LIMITER.limit === 'function') {
    try {
      const outcome = await env.RATE_LIMITER.limit({ key: `${bucket}:${ip}` });
      if (outcome && outcome.success === false) {
        return { allowed: false, retryAfter: 60 };
      }
    } catch {
      /* 外部 binding 異常時退回本機滑動視窗節流 */
    }
  }

  const nowMs = Date.now();
  const cfg = BUCKET_LIMITS[bucket];
  const key = `${bucket}:${ip}`;
  let entry = rateLimitStore.get(key);
  if (!entry) {
    if (rateLimitStore.size >= MAX_RATE_LIMIT_KEYS) {
      pruneRateLimitStore(nowMs);
    }
    entry = { timestamps: [], lastSeenMs: nowMs };
    rateLimitStore.set(key, entry);
  }

  const hourCutoff = nowMs - 3_600_000;
  const minCutoff = nowMs - 60_000;
  entry.timestamps = entry.timestamps.filter((t) => t > hourCutoff);
  entry.lastSeenMs = nowMs;

  const recentMinute = entry.timestamps.filter((t) => t > minCutoff);
  if (recentMinute.length >= cfg.perMinute) {
    const retryAfter = Math.max(1, Math.ceil((recentMinute[0] + 60_000 - nowMs) / 1000));
    return { allowed: false, retryAfter };
  }

  if (typeof cfg.perHour === 'number' && entry.timestamps.length >= cfg.perHour) {
    const retryAfter = Math.max(1, Math.ceil((entry.timestamps[0] + 3_600_000 - nowMs) / 1000));
    return { allowed: false, retryAfter };
  }

  entry.timestamps.push(nowMs);
  return { allowed: true };
}

function utf8ToBytes(input: string): Uint8Array {
  return new TextEncoder().encode(input);
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

function sha256Bytes(data: Uint8Array): Uint8Array {
  const bitLen = data.length * 8;
  const padLen = ((data.length + 8) >>> 6) * 64 + 64;
  const padded = new Uint8Array(padLen);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(padLen - 4, bitLen >>> 0, false);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);

  for (let offset = 0; offset < padLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h[0];
    let b = h[1];
    let c = h[2];
    let d = h[3];
    let e = h[4];
    let f = h[5];
    let g = h[6];
    let hh = h[7];

    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i += 1) {
    outView.setUint32(i * 4, h[i], false);
  }
  return out;
}

function hmacSha256Hex(key: string, message: string): string {
  const blockSize = 64;
  let keyBytes = utf8ToBytes(key);
  if (keyBytes.length > blockSize) keyBytes = sha256Bytes(keyBytes);

  const paddedKey = new Uint8Array(blockSize);
  paddedKey.set(keyBytes);
  const oKeyPad = new Uint8Array(blockSize);
  const iKeyPad = new Uint8Array(blockSize);
  for (let i = 0; i < blockSize; i += 1) {
    oKeyPad[i] = paddedKey[i] ^ 0x5c;
    iKeyPad[i] = paddedKey[i] ^ 0x36;
  }

  const msgBytes = utf8ToBytes(message);
  const inner = new Uint8Array(blockSize + msgBytes.length);
  inner.set(iKeyPad, 0);
  inner.set(msgBytes, blockSize);
  const innerHash = sha256Bytes(inner);

  const outer = new Uint8Array(blockSize + innerHash.length);
  outer.set(oKeyPad, 0);
  outer.set(innerHash, blockSize);
  const finalHash = sha256Bytes(outer);

  let hex = '';
  for (let i = 0; i < finalHash.length; i += 1) {
    hex += finalHash[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function isOriginAllowed(origin: string, env: Env): boolean {
  const custom = env.ALLOWED_ORIGINS?.trim();
  if (custom) {
    const allowed = custom
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return allowed.includes(origin);
  }
  if (DEFAULT_ALLOWED_ORIGINS.includes(origin)) return true;
  if (/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(origin)) return true;
  return false;
}

function buildCorsHeaders(
  request: Request,
  env: Env,
): { corsHeaders: Record<string, string>; originAllowed: boolean } {
  const origin = request.headers.get('Origin')?.trim() || '';
  const baseHeaders: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers':
      'Content-Type, X-LabelBuddy-Client, X-LabelBuddy-AppId, X-LabelBuddy-Timestamp, X-LabelBuddy-Signature',
  };

  if (!origin) {
    return { corsHeaders: baseHeaders, originAllowed: true };
  }

  if (!isOriginAllowed(origin, env)) {
    return { corsHeaders: baseHeaders, originAllowed: false };
  }

  return {
    corsHeaders: {
      ...baseHeaders,
      'Access-Control-Allow-Origin': origin,
      Vary: 'Origin',
    },
    originAllowed: true,
  };
}

function getAllowedAppIds(env: Env): string[] {
  const custom = env.ALLOWED_APP_IDS?.trim();
  if (!custom) return [DEFAULT_WEAPP_APP_ID];
  return custom
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function verifyProtectedRequest(
  request: Request,
  env: Env,
  pathname: string,
): { ok: true } | { ok: false; status: number; error: string; message: string } {
  const allowedAppIds = getAllowedAppIds(env);

  const referer = request.headers.get('Referer')?.trim() || '';
  if (referer.startsWith('https://servicewechat.com/')) {
    const rest = referer.slice('https://servicewechat.com/'.length);
    const refAppId = rest.split('/')[0]?.trim() || '';
    if (refAppId !== 'devtools' && !allowedAppIds.includes(refAppId)) {
      return {
        ok: false,
        status: 403,
        error: 'FORBIDDEN_APP',
        message: '未授權的微信小程序來源。',
      };
    }
  }

  const client = request.headers.get('X-LabelBuddy-Client')?.trim() || '';
  const appId = request.headers.get('X-LabelBuddy-AppId')?.trim() || '';
  if (!client.startsWith(CLIENT_PREFIX) || !allowedAppIds.includes(appId)) {
    return {
      ok: false,
      status: 403,
      error: 'UNAUTHORIZED_CLIENT',
      message: '請使用官方 LabelBuddy 小程序用戶端。',
    };
  }

  const tsRaw = request.headers.get('X-LabelBuddy-Timestamp')?.trim() || '';
  const ts = Number(tsRaw);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > TIMESTAMP_WINDOW_SEC) {
    return {
      ok: false,
      status: 403,
      error: 'EXPIRED_TIMESTAMP',
      message: '請求時間戳已過期，請確認裝置時間後重試。',
    };
  }

  const signature = (request.headers.get('X-LabelBuddy-Signature')?.trim() || '').toLowerCase();
  const secret = env.PROXY_SHARED_SECRET?.trim() || DEFAULT_INTEGRITY_SALT;
  const expected = hmacSha256Hex(
    secret,
    `${request.method.toUpperCase()}\n${pathname}\n${Math.floor(ts)}\n${appId}`,
  );
  if (!signature || !timingSafeEqual(signature, expected)) {
    return {
      ok: false,
      status: 403,
      error: 'INVALID_SIGNATURE',
      message: '請求簽章驗證失敗。',
    };
  }

  return { ok: true };
}

function validateJsonPostPreconditions(
  request: Request,
  maxBytes: number,
): { ok: true } | { ok: false; status: number; error: string; message: string } {
  const ct = (request.headers.get('Content-Type') || '').toLowerCase();
  if (!ct.includes('application/json')) {
    return {
      ok: false,
      status: 415,
      error: 'UNSUPPORTED_MEDIA_TYPE',
      message: 'Content-Type 必須為 application/json。',
    };
  }
  const clRaw = request.headers.get('Content-Length');
  if (clRaw !== null) {
    const cl = Number(clRaw);
    if (Number.isFinite(cl) && cl > maxBytes) {
      return {
        ok: false,
        status: 413,
        error: 'PAYLOAD_TOO_LARGE',
        message: '請求內容過大，請精簡後再試。',
      };
    }
  }
  return { ok: true };
}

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

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

function compactOcrText(raw: string, maxLen = 2000): string {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.replace(/[^\S\n]+/g, ' ').trim())
    .filter(Boolean);
  const compacted = lines.join('\n').trim();
  return compacted.length <= maxLen ? compacted : compacted.slice(0, maxLen);
}

function formatUpstreamFetchError(err: unknown, language: SupportedLanguage): string {
  const isTimeout = (err as any)?.name === 'AbortError';
  if (language === 'en') {
    return isTimeout
      ? 'AI service timed out. Please try again or switch to On-device mode.'
      : 'Network error while contacting AI service. Please try again.';
  }
  if (language === 'pt') {
    return isTimeout
      ? 'O serviço de IA excedeu o tempo limite. Tente novamente ou mude para o modo local.'
      : 'Erro de rede ao contactar o serviço de IA. Tente novamente.';
  }
  return isTimeout
    ? 'AI 辨識或分析逾時，請再試一次，或先改用「只在本機」模式。'
    : '代理伺服器連線 AI 服務失敗，請稍後再試。';
}

function respondJson(
  status: number,
  body: unknown,
  corsHeaders: Record<string, string>,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders,
      ...extraHeaders,
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { corsHeaders, originAllowed } = buildCorsHeaders(request, env);
    const json = (status: number, body: unknown, extraHeaders: Record<string, string> = {}) =>
      respondJson(status, body, corsHeaders, extraHeaders);
    const url = new URL(request.url);

    if (!originAllowed && url.pathname !== '/api/health') {
      return json(
        403,
        { error: 'FORBIDDEN_ORIGIN', message: '不允許的來源網域。' },
      );
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method === 'GET' && url.pathname === '/api/health') {
      return json(
        200,
        {
          status: 'ok',
          service: 'LabelBuddy DeepSeek OCR Proxy',
          hasKey: Boolean(env.DEEPSEEK_API_KEY?.trim()),
          protection: 'cors+hmac+ratelimit',
        },
      );
    }

    if (request.method === 'GET' && url.pathname === '/api/tts') {
      const rl = await checkRateLimit(request, env, 'tts');
      if (!rl.allowed) {
        return json(
          429,
          { error: 'RATE_LIMITED', message: '語音朗讀請求過於頻繁，請稍候再試。', retryAfter: rl.retryAfter },
          { 'Retry-After': String(rl.retryAfter) },
        );
      }
      return handleTts(url, corsHeaders);
    }

    if (request.method === 'POST' && url.pathname === '/api/stt') {
      const auth = verifyProtectedRequest(request, env, '/api/stt');
      if (!auth.ok) return json(auth.status, { error: auth.error, message: auth.message });
      const rl = await checkRateLimit(request, env, 'stt');
      if (!rl.allowed) {
        return json(
          429,
          { error: 'RATE_LIMITED', message: '語音辨識請求過於頻繁，請稍候再試。', retryAfter: rl.retryAfter },
          { 'Retry-After': String(rl.retryAfter) },
        );
      }
      const pre = validateJsonPostPreconditions(request, POST_BODY_LIMITS.stt);
      if (!pre.ok) return json(pre.status, { error: pre.error, message: pre.message });
      return handleSpeechToText(request, env, corsHeaders);
    }

    if (request.method === 'POST' && url.pathname === '/api/ask-health-question') {
      const auth = verifyProtectedRequest(request, env, '/api/ask-health-question');
      if (!auth.ok) return json(auth.status, { error: auth.error, message: auth.message });
      const rl = await checkRateLimit(request, env, 'qa');
      if (!rl.allowed) {
        return json(
          429,
          { error: 'RATE_LIMITED', message: '健康問答請求過於頻繁，請稍候再試。', retryAfter: rl.retryAfter },
          { 'Retry-After': String(rl.retryAfter) },
        );
      }
      const pre = validateJsonPostPreconditions(request, POST_BODY_LIMITS.qa);
      if (!pre.ok) return json(pre.status, { error: pre.error, message: pre.message });
      return handleAskHealthQuestion(request, env, corsHeaders);
    }

    if (request.method === 'POST' && url.pathname === '/api/analyze-label') {
      const auth = verifyProtectedRequest(request, env, '/api/analyze-label');
      if (!auth.ok) return json(auth.status, { error: auth.error, message: auth.message });
      const rl = await checkRateLimit(request, env, 'analyze');
      if (!rl.allowed) {
        return json(
          429,
          { error: 'RATE_LIMITED', message: '標籤分析請求過於頻繁，請稍候再試。', retryAfter: rl.retryAfter },
          { 'Retry-After': String(rl.retryAfter) },
        );
      }
      const pre = validateJsonPostPreconditions(request, POST_BODY_LIMITS.analyze);
      if (!pre.ok) return json(pre.status, { error: pre.error, message: pre.message });
      return handleAnalyzeLabel(request, env, corsHeaders);
    }

    if (request.method !== 'POST' || url.pathname !== '/api/ocr') {
      return json(
        404,
        { error: 'NOT_FOUND', message: '請使用 GET /api/tts、POST /api/stt、POST /api/ocr、POST /api/analyze-label 或 POST /api/ask-health-question' },
      );
    }

    const ocrAuth = verifyProtectedRequest(request, env, '/api/ocr');
    if (!ocrAuth.ok) {
      return json(ocrAuth.status, { error: ocrAuth.error, message: ocrAuth.message });
    }
    const ocrRl = await checkRateLimit(request, env, 'ocr');
    if (!ocrRl.allowed) {
      return json(
        429,
        { error: 'RATE_LIMITED', message: '圖片辨識請求過於頻繁，請稍候再試。', retryAfter: ocrRl.retryAfter },
        { 'Retry-After': String(ocrRl.retryAfter) },
      );
    }
    const ocrPre = validateJsonPostPreconditions(request, POST_BODY_LIMITS.ocr);
    if (!ocrPre.ok) {
      return json(ocrPre.status, { error: ocrPre.error, message: ocrPre.message });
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
    const language = parseLanguage(payload.language);

    if (!imageDataUrl.startsWith('data:image/')) {
      return json(400, { error: 'INVALID_IMAGE', message: '請提供有效的圖片 Data URL。' });
    }
    if (imageDataUrl.length > MAX_IMAGE_DATA_URL_LEN) {
      return json(413, { error: 'IMAGE_TOO_LARGE', message: '圖片過大，請壓縮後再試。' });
    }

    const prompt =
      language === 'en'
        ? [
            'Transcribe verbatim from this food image: product name (if visible), full Nutrition Facts numbers & units, and Ingredients/Allergens.',
            'Output plain text only, no commentary.',
            'If no nutrition label or numbers are readable, reply exactly: UNREADABLE',
          ].join('\n')
        : language === 'pt'
          ? [
              'Transcreva literalmente desta imagem alimentar: nome do produto (se visível), tabela de Informação Nutricional completa com números e unidades, e Ingredientes/Alergénios.',
              'Devolva apenas texto simples, sem comentários.',
              'Se não houver rótulo nutricional ou números legíveis, responda exactamente: UNREADABLE',
            ].join('\n')
          : [
              '請逐字抄錄圖片中的食品品名（若有）、完整營養標示數字與單位，以及成分／過敏原。',
              '只輸出純文字原文，不加解釋或評論。',
              '若看不到營養標示或數字模糊無法辨識，請只回覆：UNREADABLE',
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
            reasoning_effort: 'none',
            thinking: { type: 'disabled' },
            temperature: 0,
            max_tokens: 1024,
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
        30000,
      );
    } catch (err) {
      return json(502, {
        error: 'UPSTREAM_NETWORK_ERROR',
        message: formatUpstreamFetchError(err, language),
      });
    }

    if (!dsRes.ok) {
      const errData: any = await dsRes.json().catch(() => ({}));
      const msg =
        typeof errData?.error?.message === 'string' && errData.error.message.trim()
          ? errData.error.message.trim()
          : language === 'en'
            ? `AI service error (${dsRes.status}).`
            : language === 'pt'
              ? `Erro do serviço de IA (${dsRes.status}).`
              : `AI 服務回傳異常（${dsRes.status}），請稍後再試。`;
      return json(dsRes.status === 429 ? 429 : 502, {
        error: dsRes.status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
        message: msg,
      });
    }

    const dsJson: any = await dsRes.json().catch(() => ({}));
    const text = String(dsJson?.choices?.[0]?.message?.content ?? '').trim();

    if (!text || /^UNREADABLE$/i.test(text)) {
      return json(200, {
        success: false,
        unreadable: true,
        error: 'UNREADABLE',
        message:
          language === 'en'
            ? 'Could not read nutrition numbers from this photo. Please retake closer in better light or paste text.'
            : language === 'pt'
              ? 'Não foi possível ler os números nutricionais nesta foto. Aproxime mais com boa luz ou cole o texto.'
              : '這張照片看不清楚營養數字，請拿近一點、避開反光再拍一次，或改用手動輸入。',
      });
    }

    return json(200, { success: true, text });
  },
};

async function handleAskHealthQuestion(
  request: Request,
  env: Env,
  corsHeaders: Record<string, string>,
): Promise<Response> {
  const json = (status: number, body: unknown) => respondJson(status, body, corsHeaders);
  const apiKey = env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    return json(500, {
      error: 'OCR_PROXY_NOT_CONFIGURED',
      message: '代理伺服器尚未設定 DEEPSEEK_API_KEY。',
    });
  }

  let payload: {
    question?: unknown;
    language?: unknown;
    conditions?: unknown;
    profileId?: unknown;
    foodContext?: unknown;
  };
  try {
    payload = (await request.json()) as {
      question?: unknown;
      language?: unknown;
      conditions?: unknown;
      profileId?: unknown;
      foodContext?: unknown;
    };
  } catch {
    return json(400, { error: 'INVALID_JSON', message: '請求格式必須為 JSON。' });
  }

  const question = typeof payload.question === 'string' ? payload.question.trim() : '';
  const language = parseLanguage(payload.language);
  const profileId = typeof payload.profileId === 'string' ? payload.profileId.trim() : '';
  const foodContext = typeof payload.foodContext === 'string' ? payload.foodContext.trim().slice(0, 420) : '';
  const conditions = Array.isArray(payload.conditions)
    ? payload.conditions.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
    : [];

  if (!question) {
    return json(400, { error: 'EMPTY_QUESTION', message: '請輸入問題。' });
  }
  if (question.length > 500) {
    return json(400, { error: 'QUESTION_TOO_LONG', message: '問題字數過長，請精簡至 500 字內。' });
  }

  const profileNote = buildProfilePromptNote(profileId, language);
  const condNote =
    conditions.length > 0
      ? language === 'en'
        ? `User health conditions / allergens: ${conditions.join(', ')}.`
        : language === 'pt'
          ? `Condições de saúde / alergénios do utilizador: ${conditions.join(', ')}.`
          : `使用者目前的慢性病／過敏原設定：${conditions.join('、')}。`
      : '';
  const foodContextNote = foodContext
    ? language === 'en'
      ? `User's most recently scanned food summary (reference ONLY if the question is about this food; otherwise answer the user's question directly): ${foodContext}`
      : language === 'pt'
        ? `Resumo do alimento analisado recentemente (referencie APENAS se a pergunta for sobre este alimento): ${foodContext}`
        : `使用者最近一次掃描的食品摘要（僅當問題與此食品相關時參考；若問題無關，請直接回答使用者的問題本身）：${foodContext}`
    : '';

  const systemPrompt =
    language === 'en'
      ? [
          'You are LabelBuddy AI, a warm plain-language food and health assistant.',
          profileNote,
          condNote,
          foodContextNote,
          'If the user only greets (e.g. "hi", "hello") or asks something unrelated to food/health, greet politely and invite a food/health question without inventing a food.',
          'Reply in valid JSON only:',
          '{"key_takeaway":"1 short sentence","answer":"2-4 plain sentences","safe_tips":["tip 1","tip 2"],"voice_script":"natural spoken summary"}',
        ]
          .filter(Boolean)
          .join('\n')
      : language === 'pt'
        ? [
            'És o LabelBuddy AI, um assistente acolhedor de alimentação e saúde. Responda sempre em Português Europeu / de Macau natural e simples.',
            profileNote,
            condNote,
            foodContextNote,
            'Se o utilizador apenas cumprimentar ou fizer uma pergunta fora de alimentação/saúde, cumprimente com simpatia e convide a perguntar sobre alimentos ou saúde sem inventar um alimento.',
            'Responda apenas em JSON válido:',
            '{"key_takeaway":"1 frase curta de conclusão","answer":"2 a 4 frases claras e acolhedoras","safe_tips":["dica prática 1","dica prática 2"],"voice_script":"resumo natural para leitura em voz alta"}',
          ]
            .filter(Boolean)
            .join('\n')
        : [
            '你是 LabelBuddy AI（營養放大鏡），用親切大白話回答飲食與健康疑問。一律使用繁體中文。',
            profileNote,
            condNote,
            foodContextNote,
            '若僅為打招呼或非飲食健康問題，請禮貌回應並引導提問，勿自行編造食物。',
            '只輸出合法 JSON：',
            '{"key_takeaway":"一句話結論","answer":"2～4句白話解說","safe_tips":["叮嚀1","叮嚀2"],"voice_script":"口語朗讀總結"}',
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
          reasoning_effort: 'low',
          thinking: { type: 'enabled' },
          max_tokens: 1536,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: question },
          ],
        }),
      },
      24000,
    );
  } catch (err) {
    return json(502, {
      error: 'UPSTREAM_NETWORK_ERROR',
      message: formatUpstreamFetchError(err, language),
    });
  }

  if (!dsRes.ok) {
    const errData: any = await dsRes.json().catch(() => ({}));
    const msg =
      typeof errData?.error?.message === 'string' && errData.error.message.trim()
        ? errData.error.message.trim()
        : language === 'en'
          ? `AI service error (${dsRes.status}).`
          : `AI 服務回傳異常（${dsRes.status}），請稍後再試。`;
    return json(dsRes.status === 429 ? 429 : 502, {
      error: dsRes.status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
      message: msg,
    });
  }

  const dsJson: any = await dsRes.json().catch(() => ({}));
  const rawContent = String(dsJson?.choices?.[0]?.message?.content ?? '').trim();

  let parsed: any = {};
  try {
    parsed = JSON.parse(stripJsonCodeFence(rawContent));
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
      key_takeaway:
        String(parsed.key_takeaway || '').trim() ||
        (language === 'en' ? 'Here is a quick answer:' : language === 'pt' ? 'Eis um resumo rápido:' : '為您整理如下：'),
      answer: String(parsed.answer || '').trim() || rawContent,
      safe_tips: safeTips,
      voice_script: String(parsed.voice_script || parsed.answer || '').trim(),
      source: 'cloud_ai',
    },
  });
}

async function handleTts(url: URL, corsHeaders: Record<string, string>): Promise<Response> {
  const json = (status: number, body: unknown) => respondJson(status, body, corsHeaders);
  const rawText = (url.searchParams.get('text') || '').trim();
  const lang = parseLanguage(url.searchParams.get('lang'));

  if (!rawText) {
    return json(400, { error: 'EMPTY_TEXT', message: '請提供要朗讀的文字。' });
  }
  const text = rawText.slice(0, 220);

  const googleLangCandidates = lang === 'pt' ? ['pt-PT', 'pt'] : [lang];
  for (const tl of googleLangCandidates) {
    const googleUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(text)}`;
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
              ...corsHeaders,
            },
          });
        }
      }
    } catch {
      /* 失敗時改走下一備援語音來源 */
    }
  }

  const youdaoLang = lang === 'en' ? 'eng' : lang === 'pt' ? 'pt' : 'zh';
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
            ...corsHeaders,
          },
        });
      }
    }
  } catch {
    /* 備援失敗 */
  }

  return json(502, { error: 'TTS_UNAVAILABLE', message: '語音服務暫時無法使用。' });
}

function normalizeWorkerUnit(raw: unknown): string {
  const s = String(raw || '').trim();
  const low = s.toLowerCase().replace(/\s+/g, '');
  if (!low) return '';
  if (low === '毫克' || low === '毫克(mg)' || low === 'mg') return 'mg';
  if (low === '公克' || low === '公克(g)' || low === '克' || low === '克(g)' || low === 'g') return 'g';
  if (low === '公斤' || low === '千克' || low === 'kg') return 'kg';
  if (low === '微克' || low === 'mcg' || low === 'ug' || low === 'µg' || low === 'μg') return 'µg';
  if (low === '大卡' || low === '千卡' || low === '卡路里' || low === 'kcal' || low === 'cal') return 'kcal';
  if (low === '千焦' || low === '千焦耳' || low === 'kj') return 'kJ';
  if (low === '毫升' || low === 'ml' || low === 'cc') return 'mL';
  if (low === '公升' || low === '升' || low === 'l') return 'L';
  if (low === '度' || low === 'mmol/l') return 'mmol/L';
  return s;
}

function normalizeWorkerNutrientFact(fact: any): any {
  if (!fact || typeof fact !== 'object') return fact;
  const unit = normalizeWorkerUnit(fact.unit);
  let value = typeof fact.value === 'number' ? fact.value : Number(fact.value) || 0;
  let dailyLimit = typeof fact.dailyLimit === 'number' ? fact.dailyLimit : Number(fact.dailyLimit) || 0;
  let percent = typeof fact.percent === 'number' ? fact.percent : Number(fact.percent) || 0;
  let finalUnit = unit;
  if (unit === 'kJ') {
    value = Math.round(value / 4.184);
    if (dailyLimit > 0) {
      dailyLimit = Math.round(dailyLimit / 4.184);
      percent = Math.round((value / dailyLimit) * 100);
    }
    finalUnit = 'kcal';
  }
  const basisNote =
    typeof fact.basisNote === 'string'
      ? fact.basisNote
          .replace(/毫克(?:\s*\(mg\))?/g, 'mg')
          .replace(/公克(?:\s*\(g\))?/g, 'g')
          .replace(/(\d[\d,.]*)\s*克(?:\s*\(g\))?/g, '$1 g')
          .replace(/(?:大卡|千卡)(?:\s*\(kcal\))?/g, 'kcal')
          .replace(/毫升(?:\s*\(mL\))?/g, 'mL')
          .replace(/(\d[\d,.]*)\s*ml\b/gi, '$1 mL')
          .trim()
      : undefined;
  return {
    ...fact,
    value,
    dailyLimit,
    percent,
    unit: finalUnit || fact.unit,
    ...(basisNote !== undefined ? { basisNote } : {}),
  };
}

async function handleAnalyzeLabel(
  request: Request,
  env: Env,
  corsHeaders: Record<string, string>,
): Promise<Response> {
  const json = (status: number, body: unknown) => respondJson(status, body, corsHeaders);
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
  const language = parseLanguage(payload.language);
  const profileId = typeof payload.profileId === 'string' ? payload.profileId.trim() : '';
  const conditions = Array.isArray(payload.conditions)
    ? payload.conditions.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
    : [];

  if (!ocrText) {
    return json(400, { error: 'EMPTY_OCR_TEXT', message: '請提供食品營養標示文字。' });
  }
  if (ocrText.length > 4000) {
    return json(400, { error: 'OCR_TEXT_TOO_LONG', message: '標籤文字過長，請精簡後再試。' });
  }

  const compactedOcrText = compactOcrText(ocrText, 2000);
  const profileNote = buildProfilePromptNote(profileId, language);
  const condNote =
    conditions.length > 0
      ? language === 'en'
        ? `User conditions / allergens: ${conditions.join(', ')}.`
        : language === 'pt'
          ? `Condições / alergénios do utilizador: ${conditions.join(', ')}.`
          : `慢性病／過敏原：${conditions.join('、')}。`
      : language === 'en'
        ? 'No specific chronic conditions.'
        : language === 'pt'
          ? 'Sem doenças crónicas específicas.'
          : '無特別勾選慢性病。';

  const systemPrompt =
    language === 'en'
      ? [
          'You are LabelBuddy AI, a warm food nutrition label analyst.',
          profileNote,
          condNote,
          'OCR text may be Simplified/Traditional Chinese, Portuguese, or English. If it has nutrition numbers or food ingredients, NEVER set photo_issue to "not_food_label".',
          'All text fields must be natural English. Reply in valid JSON only:',
          '{"risk_level":"red"|"yellow"|"green","photo_issue":null,"warning_title":"short title with 1 emoji","plain_summary":"2-3 plain sentences","alternative_advice":"1-2 practical sentences","knowledge_point":"1 sentence","label_reading_tip":"1 sentence","daily_limit_context":"1 sentence","ingredients_detected":["..."],"nutrition_concerns":["..."],"matched_conditions":["..."],"nutrient_facts":[{"name":"Sodium","value":120,"unit":"mg","dailyLimit":2000,"percent":6,"direction":"limit","basis":"per_serving","basisNote":"445mL"}]}',
          'nutrient_facts: up to 3 key numeric nutrients from the label; direction is "limit" or "benefit"; percent = Math.round((value / dailyLimit) * 100).',
          'Always use unified international symbol units (g, mg, kcal, mL, µg) in nutrient_facts.unit, basisNote, and all text; convert kJ to kcal (divide by 4.184).',
        ]
          .filter(Boolean)
          .join('\n')
      : language === 'pt'
        ? [
            'És o LabelBuddy AI, analista de rótulos alimentares. Responda estritamente em Português Europeu / de Macau natural e simples.',
            profileNote,
            condNote,
            'O texto OCR pode estar em português, inglês ou chinês. Se contiver números nutricionais ou ingredientes alimentares, NUNCA defina photo_issue como "not_food_label".',
            'Responda apenas em JSON válido:',
            '{"risk_level":"red"|"yellow"|"green","photo_issue":null,"warning_title":"título curto com 1 emoji","plain_summary":"2 a 3 frases simples","alternative_advice":"1 a 2 frases práticas","knowledge_point":"1 frase educativa","label_reading_tip":"1 frase sobre o que verificar","daily_limit_context":"1 frase face ao limite diário","ingredients_detected":["..."],"nutrition_concerns":["..."],"matched_conditions":["..."],"nutrient_facts":[{"name":"Sódio","value":120,"unit":"mg","dailyLimit":2000,"percent":6,"direction":"limit","basis":"per_serving","basisNote":"445 mL"}]}',
            'nutrient_facts: até 3 nutrientes com valor numérico no rótulo; direction é "limit" ou "benefit"; percent = Math.round((value / dailyLimit) * 100).',
            'Use sempre unidades simbólicas internacionais (g, mg, kcal, mL, µg) em nutrient_facts.unit, basisNote e texto; converta kJ para kcal (dividir por 4.184).',
          ]
            .filter(Boolean)
            .join('\n')
        : [
            '你是 LabelBuddy AI（營養放大鏡），食品營養標示分析助手。一律使用繁體中文回答。',
            profileNote,
            condNote,
            'OCR 文字可能含簡體/繁體中文、葡文或英文。只要有營養數字或食品配料，絕不可將 photo_issue 設為 "not_food_label"。',
            '只輸出合法 JSON：',
            '{"risk_level":"red"|"yellow"|"green","photo_issue":null,"warning_title":"簡短標題含1個emoji","plain_summary":"2～3句白話結論","alternative_advice":"1～2句具體建議","knowledge_point":"1句營養知識","label_reading_tip":"1句挑選重點","daily_limit_context":"1句佔每日上限說明","ingredients_detected":["成分1"],"nutrition_concerns":["留意項1"],"matched_conditions":["對應病症1"],"nutrient_facts":[{"name":"鈉","value":120,"unit":"mg","dailyLimit":2000,"percent":6,"direction":"limit","basis":"per_serving","basisNote":"每份445mL"}]}',
            'nutrient_facts 最多 3 項標示上有明確數字的營養素；direction 僅可為 "limit" 或 "benefit"，percent 為四捨五入整數。',
            '所有單位（含 nutrient_facts.unit、basisNote 與說明文字）一律統一使用國際簡稱符號：g、mg、kcal、mL、µg（勿用公克/毫克/大卡；若原文為 kJ 請除以 4.184 換算成 kcal）。',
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
          reasoning_effort: 'low',
          thinking: { type: 'enabled' },
          max_tokens: 2048,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: compactedOcrText },
          ],
        }),
      },
      28000,
    );
  } catch (err) {
    return json(502, {
      error: 'UPSTREAM_NETWORK_ERROR',
      message: formatUpstreamFetchError(err, language),
    });
  }

  if (!dsRes.ok) {
    const errData: any = await dsRes.json().catch(() => ({}));
    const msg =
      typeof errData?.error?.message === 'string' && errData.error.message.trim()
        ? errData.error.message.trim()
        : language === 'en'
          ? `AI service error (${dsRes.status}).`
          : `AI 服務回傳異常（${dsRes.status}），請稍後再試。`;
    return json(dsRes.status === 429 ? 429 : 502, {
      error: dsRes.status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
      message: msg,
    });
  }

  const dsJson: any = await dsRes.json().catch(() => ({}));
  const rawContent = String(dsJson?.choices?.[0]?.message?.content ?? '').trim();

  let parsed: any = {};
  try {
    parsed = JSON.parse(stripJsonCodeFence(rawContent));
  } catch {
    return json(502, {
      error: 'INVALID_AI_RESPONSE',
      message:
        language === 'en'
          ? 'AI returned an unexpected format. Please try again.'
          : 'AI 回傳格式異常，請再試一次。',
    });
  }

  const riskLevel =
    parsed.risk_level === 'red' || parsed.risk_level === 'green' ? parsed.risk_level : 'yellow';

  return json(200, {
    success: true,
    data: {
      risk_level: riskLevel,
      photo_issue: parsed.photo_issue === 'not_food_label' ? 'not_food_label' : null,
      warning_title:
        String(parsed.warning_title || '').trim() ||
        (language === 'en'
          ? 'Nutrition Summary'
          : language === 'pt'
            ? 'Resumo Nutricional'
            : '營養標示分析'),
      plain_summary: String(parsed.plain_summary || '').trim(),
      alternative_advice: String(parsed.alternative_advice || '').trim(),
      knowledge_point: typeof parsed.knowledge_point === 'string' ? parsed.knowledge_point.trim() : undefined,
      label_reading_tip: typeof parsed.label_reading_tip === 'string' ? parsed.label_reading_tip.trim() : undefined,
      daily_limit_context: typeof parsed.daily_limit_context === 'string' ? parsed.daily_limit_context.trim() : undefined,
      ingredients_detected: Array.isArray(parsed.ingredients_detected) ? parsed.ingredients_detected : [],
      nutrition_concerns: Array.isArray(parsed.nutrition_concerns) ? parsed.nutrition_concerns : [],
      matched_conditions: Array.isArray(parsed.matched_conditions) ? parsed.matched_conditions : [],
      nutrient_facts: Array.isArray(parsed.nutrient_facts)
        ? parsed.nutrient_facts.slice(0, 3).map(normalizeWorkerNutrientFact)
        : [],
      analysis_mode: 'cloud_ai',
      data_handling: 'cloud',
      ai_model: DEEPSEEK_CHAT_MODEL,
      ai_provider: 'deepseek',
    },
  });
}

async function handleSpeechToText(
  request: Request,
  env: Env,
  corsHeaders: Record<string, string>,
): Promise<Response> {
  const json = (status: number, body: unknown) => respondJson(status, body, corsHeaders);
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
  const language = parseLanguage(payload.language);
  const cleanBase64 = rawAudio.replace(/^data:audio\/[^;]+;base64,/i, '').replace(/\s+/g, '');

  if (!cleanBase64) {
    return json(400, {
      error: 'INVALID_AUDIO',
      message:
        language === 'en'
          ? 'Please provide valid audio data.'
          : language === 'pt'
            ? 'Forneça dados de áudio válidos.'
            : '請提供有效的錄音資料。',
    });
  }
  if (cleanBase64.length > MAX_AUDIO_BASE64_LEN) {
    return json(413, {
      error: 'AUDIO_TOO_LARGE',
      message:
        language === 'en'
          ? 'Recording is too long. Please keep it under 30 seconds.'
          : language === 'pt'
            ? 'A gravação é demasiado longa. Mantenha abaixo de 30 segundos.'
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
  } else if (language === 'pt') {
    input.language = 'pt';
    input.initial_prompt =
      'Perguntas de saúde e nutrição em português, por exemplo: Quem tem hipertensão pode beber café? Diabéticos podem comer banana?';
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
          : language === 'pt'
            ? 'O serviço de reconhecimento de voz falhou. Tente novamente ou escreva a pergunta.'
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
          : language === 'pt'
            ? 'Não foi possível ouvir fala nítida. Aproxime-se do microfone e tente novamente.'
            : '沒有聽清楚您說的內容，請靠近麥克風再說一次。',
    });
  }

  return json(200, { success: true, text });
}
