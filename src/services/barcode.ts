/**
 * 食品條碼查詢與本機快取服務（純模組，不依賴 @tarojs/taro）。
 *
 * 支援：
 *   1. 優先查詢本機快取（`labelbuddy_barcode_cache_v1`，最多 50 筆），在 `local_only` 模式下也可秒讀。
 *   2. 線上透過自家 Cloudflare Worker `/api/barcode` 查詢免費開源 Open Food Facts 資料庫。
 *   3. 轉為與 `labelParser` / `analyzeLabelLocally` 完全相容的標準營養標示文字。
 */

import type { Language } from '../lib/src/i18n/translations';
import { getItem, removeItem, setItem } from '../lib/src/data/storage';
import { getOcrProxyUrl } from './ocr';
import { buildWorkerAuthHeaders } from './workerAuth';

export const STORAGE_BARCODE_CACHE_KEY = 'labelbuddy_barcode_cache_v1';
const MAX_BARCODE_CACHE_ENTRIES = 50;
const DEFAULT_PROXY_ORIGIN = 'https://labelbuddy-ocr-proxy.labelbuddy-ai.workers.dev';

function resolveFetch(): (input: string, init?: any) => Promise<any> {
  const g = globalThis as any;
  if (typeof g?.fetch === 'function') return g.fetch;
  if (typeof fetch === 'function') return fetch as any;
  throw new Error('fetch is not available');
}

export type BarcodeErrorKind =
  | 'invalid'
  | 'not_found'
  | 'incomplete'
  | 'offline_miss'
  | 'network'
  | 'server';

/**
 * 判斷此條碼查詢失敗是否適合引導使用者改用「拍照辨識」或「手動貼上」並記住條碼。
 * 僅 `invalid`（格式非 8–14 位數字）不進入降級引導，其餘查無資料、不完整、離線未快取、網路不佳皆可降級。
 */
export function isBarcodeFallbackKind(kind: BarcodeErrorKind): boolean {
  return (
    kind === 'not_found' ||
    kind === 'incomplete' ||
    kind === 'offline_miss' ||
    kind === 'network' ||
    kind === 'server'
  );
}

/**
 * 產生保留條碼編號的品名參考標記行，方便在切換拍照辨識或手動貼上時保留品名線索。
 */
export function buildBarcodeReferenceLine(
  code: string,
  productName: string | undefined,
  language: Language,
): string {
  const cleanCode = code.trim();
  const cleanName = productName?.trim();
  if (language === 'en') {
    return cleanName
      ? `Product Ref: ${cleanName} (Barcode ${cleanCode})`
      : `Barcode Ref: ${cleanCode}`;
  }
  return cleanName
    ? `品名參考：${cleanName}（條碼 ${cleanCode}）`
    : `條碼參考：${cleanCode}`;
}

/**
 * 將條碼品名參考行安全附加到標籤文字最前方（若尚未包含該條碼編號則不重複附加）。
 */
export function attachBarcodeReferenceToLabelText(
  labelText: string,
  code: string,
  productName: string | undefined,
  language: Language,
): string {
  const cleanCode = code.trim();
  const cleanText = labelText.trim();
  if (!cleanCode) return cleanText;
  const refLine = buildBarcodeReferenceLine(cleanCode, productName, language);
  if (!cleanText) return `${refLine}\n`;
  if (cleanText.includes(cleanCode)) return cleanText;
  return `${refLine}\n${cleanText}`;
}

/**
 * 從標籤文字中讀取條碼品名參考行（供紀錄與收藏命名使用，不影響營養欄位解析）。
 */
export function extractBarcodeReferenceFromText(text: string): string | null {
  const lines = String(text || '').split(/\r?\n/).slice(0, 5);
  for (const raw of lines) {
    const line = raw.trim();
    const zhMatch = line.match(/^(?:品名參考|條碼參考)\s*[：:]\s*(.+)$/);
    if (zhMatch && zhMatch[1]?.trim()) {
      const val = zhMatch[1].trim();
      return /^(?:\d{8,14})$/.test(val) ? `條碼 ${val}` : val;
    }
    const enMatch = line.match(/^(?:Product Ref|Barcode Ref)\s*:\s*(.+)$/i);
    if (enMatch && enMatch[1]?.trim()) {
      const val = enMatch[1].trim();
      return /^(?:\d{8,14})$/.test(val) ? `Barcode ${val}` : val;
    }
  }
  return null;
}

export class BarcodeError extends Error {
  kind: BarcodeErrorKind;
  code?: string;
  productName?: string;
  constructor(message: string, kind: BarcodeErrorKind, code?: string, productName?: string) {
    super(message);
    this.name = 'BarcodeError';
    this.kind = kind;
    this.code = code;
    this.productName = productName;
  }
}

export interface BarcodeNutrients {
  caloriesKcal?: number;
  proteinG?: number;
  fatG?: number;
  saturatedFatG?: number;
  transFatG?: number;
  carbsG?: number;
  sugarG?: number;
  fiberG?: number;
  sodiumMg?: number;
}

export interface BarcodeProduct {
  code: string;
  productName: string;
  brand?: string;
  basis: 'per_serving' | 'per_100g';
  servingSize?: string;
  hasNutrition: boolean;
  hasIngredients: boolean;
  nutrients: BarcodeNutrients;
  ingredientsText?: string;
  allergens?: string[];
  source: 'openfoodfacts' | 'local_ocr';
}

export interface BarcodeCacheEntry {
  code: string;
  productName: string;
  labelText: string;
  hasIngredients: boolean;
  source: 'openfoodfacts' | 'local_ocr';
  updatedAt: number;
}

export interface BarcodeLookupResult {
  code: string;
  productName: string;
  labelText: string;
  hasIngredients: boolean;
  fromCache: boolean;
  source: 'openfoodfacts' | 'local_ocr';
}

export function normalizeBarcode(raw: string): string | null {
  const cleaned = String(raw || '').replace(/[\s-]+/g, '').trim();
  if (!/^\d{8,14}$/.test(cleaned)) return null;
  return cleaned;
}

export function formatBarcodeProductToLabelText(
  product: BarcodeProduct,
  language: Language,
): string {
  const en = language === 'en';
  const lines: string[] = [];
  const n = product.nutrients || {};

  const displayName = [product.brand?.trim(), product.productName?.trim()]
    .filter(Boolean)
    .join(' ');
  if (displayName) {
    lines.push(displayName);
  }

  lines.push(en ? 'Nutrition Facts' : '營養標示');

  if (product.basis === 'per_serving' && product.servingSize?.trim()) {
    lines.push(
      en
        ? `Serving size ${product.servingSize.trim()}`
        : `每一份量 ${product.servingSize.trim()}`,
    );
  } else {
    lines.push(en ? 'Serving size 100 g' : '每一份量 100 公克');
  }

  if (typeof n.caloriesKcal === 'number') {
    lines.push(en ? `Calories ${n.caloriesKcal} kcal` : `熱量 ${n.caloriesKcal} 大卡`);
  }
  if (typeof n.proteinG === 'number') {
    lines.push(en ? `Protein ${n.proteinG} g` : `蛋白質 ${n.proteinG} 公克`);
  }
  if (typeof n.fatG === 'number') {
    lines.push(en ? `Total Fat ${n.fatG} g` : `脂肪 ${n.fatG} 公克`);
  }
  if (typeof n.saturatedFatG === 'number') {
    lines.push(en ? `  Saturated Fat ${n.saturatedFatG} g` : `　飽和脂肪 ${n.saturatedFatG} 公克`);
  }
  if (typeof n.transFatG === 'number') {
    lines.push(en ? `  Trans Fat ${n.transFatG} g` : `　反式脂肪 ${n.transFatG} 公克`);
  }
  if (typeof n.carbsG === 'number') {
    lines.push(en ? `Carbohydrate ${n.carbsG} g` : `碳水化合物 ${n.carbsG} 公克`);
  }
  if (typeof n.sugarG === 'number') {
    lines.push(en ? `  Sugar ${n.sugarG} g` : `　糖 ${n.sugarG} 公克`);
  }
  if (typeof n.fiberG === 'number') {
    lines.push(en ? `  Dietary fibre ${n.fiberG} g` : `　膳食纖維 ${n.fiberG} 公克`);
  }
  if (typeof n.sodiumMg === 'number') {
    lines.push(en ? `Sodium ${n.sodiumMg} mg` : `鈉 ${n.sodiumMg} 毫克`);
  }

  if (product.ingredientsText?.trim()) {
    lines.push('');
    lines.push(
      en
        ? `Ingredients: ${product.ingredientsText.trim()}`
        : `成分：${product.ingredientsText.trim()}`,
    );
  }

  if (Array.isArray(product.allergens) && product.allergens.length > 0) {
    lines.push(
      en
        ? `Contains: ${product.allergens.join(', ')}.`
        : `本產品含有：${product.allergens.join('、')}。`,
    );
  }

  return lines.join('\n');
}

export function loadBarcodeCache(): BarcodeCacheEntry[] {
  const raw = getItem(STORAGE_BARCODE_CACHE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is BarcodeCacheEntry =>
        Boolean(x) &&
        typeof x.code === 'string' &&
        typeof x.labelText === 'string' &&
        typeof x.updatedAt === 'number',
    );
  } catch {
    return [];
  }
}

export function lookupBarcodeCache(rawCode: string): BarcodeCacheEntry | null {
  const code = normalizeBarcode(rawCode);
  if (!code) return null;
  return loadBarcodeCache().find((item) => item.code === code) ?? null;
}

export function saveBarcodeCache(entry: BarcodeCacheEntry): BarcodeCacheEntry[] {
  const code = normalizeBarcode(entry.code);
  if (!code) return loadBarcodeCache();
  const normalizedEntry: BarcodeCacheEntry = {
    ...entry,
    code,
    updatedAt: entry.updatedAt || Date.now(),
  };
  const current = loadBarcodeCache().filter((item) => item.code !== code);
  const next = [normalizedEntry, ...current].slice(0, MAX_BARCODE_CACHE_ENTRIES);
  setItem(STORAGE_BARCODE_CACHE_KEY, JSON.stringify(next));
  return next;
}

export function clearBarcodeCache(): void {
  removeItem(STORAGE_BARCODE_CACHE_KEY);
}

export async function lookupBarcode(
  rawCode: string,
  language: Language,
  options?: { localOnly?: boolean },
): Promise<BarcodeLookupResult> {
  const en = language === 'en';
  const code = normalizeBarcode(rawCode);
  if (!code) {
    throw new BarcodeError(
      en
        ? 'Please scan or enter a valid 8–14 digit product barcode.'
        : '請掃描或輸入有效的 8～14 位數字商品條碼。',
      'invalid',
    );
  }

  const cached = lookupBarcodeCache(code);
  if (cached) {
    return {
      code: cached.code,
      productName: cached.productName,
      labelText: cached.labelText,
      hasIngredients: cached.hasIngredients,
      fromCache: true,
      source: cached.source,
    };
  }

  if (options?.localOnly) {
    throw new BarcodeError(
      en
        ? `Barcode ${code} is not cached on this phone yet. Snap the nutrition label to analyse offline and remember it.`
        : `這支條碼（${code}）尚未記錄在本機，在「只在本機」模式下請直接輸入或拍背面標籤，系統會為您記住。`,
      'offline_miss',
      code,
    );
  }

  const base = getOcrProxyUrl() || DEFAULT_PROXY_ORIGIN;
  const endpoint = `${base}/api/barcode?code=${encodeURIComponent(code)}&lang=${encodeURIComponent(language)}`;

  let response: any;
  try {
    response = await resolveFetch()(endpoint, {
      method: 'GET',
      headers: buildWorkerAuthHeaders('GET', '/api/barcode'),
    });
  } catch {
    throw new BarcodeError(
      en
        ? 'Network error while looking up barcode. Check your connection or snap the nutrition label instead.'
        : '查詢條碼網路連線失敗，請檢查網路或直接拍背面營養標示。',
      'network',
      code,
    );
  }

  const payload: any = await response.json().catch(() => ({}));
  if (!response.ok) {
    const serverMsg =
      typeof payload?.message === 'string' && payload.message.trim()
        ? payload.message.trim()
        : '';

    if (response.status === 429 || payload?.error === 'RATE_LIMITED') {
      throw new BarcodeError(
        serverMsg ||
          (en
            ? 'Too many barcode lookups. Please wait a moment or snap the nutrition label.'
            : '條碼查詢過於頻繁，請稍候再試或直接拍背面營養標示。'),
        'network',
        code,
      );
    }

    if (response.status === 404 || payload?.error === 'BARCODE_NOT_FOUND') {
      throw new BarcodeError(
        serverMsg ||
          (en
            ? 'This barcode is not in the public database yet. Snap the nutrition label to analyse and remember it.'
            : '公開商品庫尚無此條碼資料，請直接拍背面營養標示分析，系統會記住此條碼供下次使用。'),
        'not_found',
        code,
      );
    }

    if (response.status === 422 || payload?.error === 'BARCODE_INCOMPLETE') {
      const productName =
        typeof payload?.productName === 'string' ? payload.productName.trim() : undefined;
      throw new BarcodeError(
        serverMsg ||
          (en
            ? 'Found the product name, but nutrition facts are missing. Please snap the nutrition label instead.'
            : '查到商品名稱但缺乏營養標示數字，請直接拍背面營養標示分析，系統會記住此條碼。'),
        'incomplete',
        code,
        productName,
      );
    }

    if (response.status === 400 || payload?.error === 'INVALID_BARCODE') {
      throw new BarcodeError(
        serverMsg ||
          (en
            ? 'Please scan or enter a valid 8–14 digit product barcode.'
            : '請掃描或輸入有效的 8～14 位數字商品條碼。'),
        'invalid',
        code,
      );
    }

    throw new BarcodeError(
      serverMsg ||
        (en
          ? `Barcode lookup service error (${response.status}).`
          : `條碼查詢服務異常（${response.status}）。`),
      'server',
      code,
    );
  }

  const product = payload?.data as BarcodeProduct | undefined;
  if (!payload?.success || !product) {
    throw new BarcodeError(
      en ? 'Barcode lookup returned no data.' : '條碼查詢未取得有效資料。',
      'server',
      code,
    );
  }

  const labelText = formatBarcodeProductToLabelText(product, language);
  saveBarcodeCache({
    code: product.code || code,
    productName: product.productName || code,
    labelText,
    hasIngredients: Boolean(product.hasIngredients),
    source: 'openfoodfacts',
    updatedAt: Date.now(),
  });

  return {
    code: product.code || code,
    productName: product.productName || code,
    labelText,
    hasIngredients: Boolean(product.hasIngredients),
    fromCache: false,
    source: 'openfoodfacts',
  };
}
