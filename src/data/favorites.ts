/**
 * 安心常買清單（我的收藏）儲存與純邏輯模組。
 *
 * 僅允許綠燈（`risk_level === 'green'`）且辨識成功的食品加入收藏，
 * 讓長者與消費者在超市採買時可離線複查品名、關鍵營養數值與當時把關病症。
 */

import type { AppLanguage as Language } from '../i18n/types';
import { normalizeNutrientUnit } from '../utils/units';
import type { LabelAnalysisResult, NutrientFact } from '../lib/src/types';
import { getItem, setItem } from '../lib/src/data/storage';

export const STORAGE_FAVORITES_KEY = 'labelbuddy_favorites_v1';
export const MAX_FAVORITES = 80;

export interface FavoriteFood {
  id: string;
  fingerprint: string;
  foodName: string;
  savedAt: number;
  warningTitle: string;
  plainSummary: string;
  alternativeAdvice?: string;
  nutrientFacts?: NutrientFact[];
  checkedConditions: string[];
  ocrText?: string;
  lang?: Language;
}

const GENERIC_FOOD_NAMES = new Set([
  '健康安心選購食品',
  '安心食品',
  '綠燈安全食品',
  'safe choice',
  'green choice',
  'healthy food',
]);

export function canFavoriteResult(result: LabelAnalysisResult | null): boolean {
  return Boolean(result && !result.ocr_failed && result.risk_level === 'green');
}

export function buildFavoriteFingerprint(foodName: string, ocrText?: string): string {
  const cleanName = String(foodName || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (!cleanName || GENERIC_FOOD_NAMES.has(cleanName)) {
    const snippet = String(ocrText || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .slice(0, 48);
    return snippet ? `${cleanName || 'food'}::${snippet}` : cleanName || 'food';
  }
  return cleanName;
}

export function loadFavorites(): FavoriteFood[] {
  try {
    const raw = getItem(STORAGE_FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is FavoriteFood =>
        Boolean(x) &&
        typeof x.id === 'string' &&
        typeof x.fingerprint === 'string' &&
        typeof x.foodName === 'string' &&
        typeof x.savedAt === 'number',
    );
  } catch (e) {
    console.warn('[favorites] 讀取失敗', e);
    return [];
  }
}

export function saveFavorites(items: FavoriteFood[]): void {
  try {
    setItem(STORAGE_FAVORITES_KEY, JSON.stringify(items));
  } catch (e) {
    console.warn('[favorites] 儲存失敗', e);
  }
}

export function isFavoriteFingerprint(items: FavoriteFood[], fingerprint: string): boolean {
  return items.some((x) => x.fingerprint === fingerprint);
}

export function upsertFavorite(items: FavoriteFood[], item: FavoriteFood): FavoriteFood[] {
  const filtered = items.filter((x) => x.fingerprint !== item.fingerprint);
  const next = [item, ...filtered].slice(0, MAX_FAVORITES);
  saveFavorites(next);
  return next;
}

export function removeFavoriteItem(items: FavoriteFood[], idOrFingerprint: string): FavoriteFood[] {
  const next = items.filter(
    (x) => x.id !== idOrFingerprint && x.fingerprint !== idOrFingerprint,
  );
  saveFavorites(next);
  return next;
}

export function filterFavorites(items: FavoriteFood[], keyword: string): FavoriteFood[] {
  const q = String(keyword || '').trim().toLowerCase();
  if (!q) return items;
  return items.filter((item) => {
    if (item.foodName.toLowerCase().includes(q)) return true;
    if (item.plainSummary.toLowerCase().includes(q)) return true;
    if (
      Array.isArray(item.checkedConditions) &&
      item.checkedConditions.some((c) => c.toLowerCase().includes(q))
    ) {
      return true;
    }
    return false;
  });
}

export function hasNewerUncheckedConditions(
  favorite: FavoriteFood,
  currentConditionNames: string[],
): boolean {
  if (!Array.isArray(currentConditionNames) || currentConditionNames.length === 0) {
    return false;
  }
  const checkedSet = new Set(favorite.checkedConditions || []);
  return currentConditionNames.some((c) => !checkedSet.has(c));
}

export type FavoriteCategory =
  | 'all'
  | 'beverage'
  | 'grain'
  | 'snack'
  | 'seasoning'
  | 'other';

export type FavoriteSortMode = 'recent' | 'name' | 'review_first';

export type FavoriteConditionStatus = 'match' | 'needs_review' | 'none';

const CATEGORY_RULES: Array<{
  category: Exclude<FavoriteCategory, 'all' | 'other'>;
  pattern: RegExp;
}> = [
  {
    category: 'beverage',
    pattern:
      /豆漿|豆奶|牛奶|鮮奶|乳品|優酪乳|優格|酸奶|紅茶|綠茶|烏龍茶|茶飲|咖啡|果汁|汽水|可樂|飲品|飲料|奶茶|杏仁奶|燕麥奶|milk|soy\s*milk|yogurt|tea|coffee|juice|drink|beverage/i,
  },
  {
    category: 'grain',
    pattern:
      /燕麥|麥片|泡麵|拉麵|烏龍麵|意麵|麵條|麵粉|米粉|冬粉|白米|糙米|五穀|穀物|吐司|麵包|饅頭|包子|水餃|oat|noodle|ramen|rice|bread|toast|pasta|cereal|grain/i,
  },
  {
    category: 'snack',
    pattern:
      /餅乾|蘇打餅|堅果|杏仁果|核桃|腰果|海苔|紫菜|巧克力|糖果|布丁|果凍|蛋糕|薯片|洋芋片|零食|點心|爆米花|cracker|biscuit|cookie|nut|chocolate|snack|chip|cake/i,
  },
  {
    category: 'seasoning',
    pattern:
      /醬油|蠔油|沙拉醬|花生醬|芝麻醬|果醬|食用油|橄欖油|食鹽|低鈉鹽|白醋|湯包|高湯|濃湯|調味|醬料|sauce|oil|salt|vinegar|soup|broth|seasoning/i,
  },
];

export function inferFavoriteCategory(
  item: Pick<FavoriteFood, 'foodName' | 'plainSummary' | 'ocrText'>,
): Exclude<FavoriteCategory, 'all'> {
  const haystack = `${item.foodName || ''} ${item.ocrText || ''} ${item.plainSummary || ''}`;
  for (const rule of CATEGORY_RULES) {
    if (rule.pattern.test(haystack)) {
      return rule.category;
    }
  }
  return 'other';
}

export function countFavoritesByCategory(
  items: FavoriteFood[],
): Record<FavoriteCategory, number> {
  const counts: Record<FavoriteCategory, number> = {
    all: items.length,
    beverage: 0,
    grain: 0,
    snack: 0,
    seasoning: 0,
    other: 0,
  };
  for (const item of items) {
    const cat = inferFavoriteCategory(item);
    counts[cat] += 1;
  }
  return counts;
}

export function evaluateFavoriteConditionStatus(
  favorite: FavoriteFood,
  currentConditionNames: string[],
): FavoriteConditionStatus {
  if (hasNewerUncheckedConditions(favorite, currentConditionNames)) {
    return 'needs_review';
  }
  const hasAny =
    (Array.isArray(favorite.checkedConditions) && favorite.checkedConditions.length > 0) ||
    (Array.isArray(currentConditionNames) && currentConditionNames.length > 0);
  return hasAny ? 'match' : 'none';
}

export function queryFavorites(
  items: FavoriteFood[],
  options?: {
    keyword?: string;
    category?: FavoriteCategory;
    sort?: FavoriteSortMode;
    currentConditionNames?: string[];
  },
): FavoriteFood[] {
  const keyword = options?.keyword ?? '';
  const category = options?.category ?? 'all';
  const sort = options?.sort ?? 'recent';
  const currentConditionNames = options?.currentConditionNames ?? [];

  let result = filterFavorites(items, keyword);

  if (category !== 'all') {
    result = result.filter((item) => inferFavoriteCategory(item) === category);
  }

  const sorted = [...result];
  if (sort === 'name') {
    sorted.sort((a, b) => a.foodName.localeCompare(b.foodName, 'zh-Hant'));
  } else if (sort === 'review_first') {
    sorted.sort((a, b) => {
      const aNeed = hasNewerUncheckedConditions(a, currentConditionNames) ? 1 : 0;
      const bNeed = hasNewerUncheckedConditions(b, currentConditionNames) ? 1 : 0;
      if (aNeed !== bNeed) return bNeed - aNeed;
      return b.savedAt - a.savedAt;
    });
  } else {
    sorted.sort((a, b) => b.savedAt - a.savedAt);
  }

  return sorted;
}

export function buildFavoritesShareText(items: FavoriteFood[], language: Language): string {
  const t3 = (zh: string, en: string, pt: string) =>
    language === 'en' ? en : language === 'pt' ? pt : zh;
  const lines: string[] = [];
  lines.push(
    t3(
      '🟢 營養放大鏡 — 安心常買清單',
      '🟢 LabelBuddy AI — Safe Grocery List',
      '🟢 LabelBuddy AI — Lista de Compras Seguras',
    ),
  );
  lines.push('');

  if (items.length === 0) {
    lines.push(
      t3(
        '尚未加入任何安心常買食品。',
        'No saved items yet.',
        'Ainda não guardou nenhum alimento.',
      ),
    );
    return lines.join('\n');
  }

  for (const item of items) {
    const facts = (item.nutrientFacts ?? [])
      .slice(0, 3)
      .map((f) => `${f.name} ${f.value} ${normalizeNutrientUnit(f.unit)}`)
      .join(' · ');
    lines.push(`• ${item.foodName}${facts ? `（${facts}）` : ''}`);
  }

  lines.push('');
  lines.push(
    t3(
      '由「營養放大鏡」微信小程序整理，供超市採買參考',
      'Saved locally in LabelBuddy AI Mini Program',
      'Guardado localmente na Mini Aplicação LabelBuddy AI para referência nas compras.',
    ),
  );
  return lines.join('\n');
}
