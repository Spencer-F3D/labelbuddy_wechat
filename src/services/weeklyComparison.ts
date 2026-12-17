import type { AppLanguage as Language } from '../i18n/types';
import type { DietRecord } from '../lib/src/types';
import type { HealthMeasurement } from './healthKit';

export interface DailyComparisonRow {
  dateKey: string;
  label: string;
  isToday: boolean;
  greenCount: number;
  yellowCount: number;
  redCount: number;
  latestBp: { systolic: number; diastolic: number; elevated: boolean } | null;
  latestTemp: { value: number; fever: boolean } | null;
  latestSpo2: { value: number; low: boolean } | null;
  correlationHint: string | null;
}

export interface DailyTrendPoint {
  dateKey: string;
  label: string;
  isToday: boolean;
  total: number;
  greenCount: number;
  yellowCount: number;
  redCount: number;
  /** 當日平均得分（0–100）；當日無掃描時為 null */
  score: number | null;
}

export interface WeekStatsSnapshot {
  total: number;
  greenCount: number;
  yellowCount: number;
  redCount: number;
  greenPercent: number;
  score: number;
}

export interface WeekOverWeekComparison {
  hasCurrentData: boolean;
  hasPreviousData: boolean;
  current: WeekStatsSnapshot;
  previous: WeekStatsSnapshot;
  scoreDelta: number;
  redDelta: number;
  greenPercentDelta: number;
  trend: 'improved' | 'steady' | 'attention' | 'insufficient';
  headline: string;
  detail: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function computeWeekSnapshot(records: DietRecord[]): WeekStatsSnapshot {
  const total = records.length;
  const greenCount = records.filter((r) => r.risk_level === 'green').length;
  const yellowCount = records.filter((r) => r.risk_level === 'yellow').length;
  const redCount = records.filter((r) => r.risk_level === 'red').length;
  const greenPercent = total > 0 ? Math.round((greenCount / total) * 100) : 0;
  const score = total > 0 ? Math.round((greenCount * 100 + yellowCount * 60) / total) : 0;
  return { total, greenCount, yellowCount, redCount, greenPercent, score };
}

/**
 * 產生連續 7 天（由舊到新）的每日飲食掃描趨勢，無掃描的日子也會保留空格，
 * 讓趨勢柱狀圖的時間軸連續。
 */
export function buildSevenDayTrend(
  dietRecords: DietRecord[],
  language: Language,
  nowMs = Date.now(),
): DailyTrendPoint[] {
  const todayKey = toDateKey(nowMs);
  const buckets = new Map<string, { g: number; y: number; r: number }>();

  for (const r of dietRecords) {
    const key = toDateKey(r.timestamp);
    let b = buckets.get(key);
    if (!b) {
      b = { g: 0, y: 0, r: 0 };
      buckets.set(key, b);
    }
    if (r.risk_level === 'green') b.g += 1;
    else if (r.risk_level === 'yellow') b.y += 1;
    else if (r.risk_level === 'red') b.r += 1;
  }

  const points: DailyTrendPoint[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const ts = nowMs - offset * DAY_MS;
    const dateKey = toDateKey(ts);
    const isToday = dateKey === todayKey;
    const b = buckets.get(dateKey) ?? { g: 0, y: 0, r: 0 };
    const total = b.g + b.y + b.r;
    const score = total > 0 ? Math.round((b.g * 100 + b.y * 60) / total) : null;
    points.push({
      dateKey,
      label: formatDayLabel(ts, isToday, language),
      isToday,
      total,
      greenCount: b.g,
      yellowCount: b.y,
      redCount: b.r,
      score,
    });
  }
  return points;
}

/**
 * 比較「本週（近 7 天）」與「上週（前 7～14 天）」的飲食掃描表現。
 */
export function buildWeekOverWeekComparison(
  dietRecords: DietRecord[],
  language: Language,
  nowMs = Date.now(),
): WeekOverWeekComparison {
  const oneWeekAgo = nowMs - 7 * DAY_MS;
  const twoWeeksAgo = nowMs - 14 * DAY_MS;

  const currentRecords = dietRecords.filter((r) => r.timestamp >= oneWeekAgo && r.timestamp <= nowMs);
  const previousRecords = dietRecords.filter((r) => r.timestamp >= twoWeeksAgo && r.timestamp < oneWeekAgo);

  const current = computeWeekSnapshot(currentRecords);
  const previous = computeWeekSnapshot(previousRecords);
  const hasCurrentData = current.total > 0;
  const hasPreviousData = previous.total > 0;

  const t3 = (zh: string, enText: string, pt: string) =>
    language === 'en' ? enText : language === 'pt' ? pt : zh;

  if (!hasCurrentData || !hasPreviousData) {
    return {
      hasCurrentData,
      hasPreviousData,
      current,
      previous,
      scoreDelta: 0,
      redDelta: 0,
      greenPercentDelta: 0,
      trend: 'insufficient',
      headline: t3(
        '週對週對比累積中',
        'Week-over-week comparison pending',
        'Comparação semanal em recolha',
      ),
      detail: !hasCurrentData
        ? t3(
            '本週開始掃描食品後，就會累積每週趨勢紀錄。',
            'Scan food this week to start tracking weekly progress.',
            'Analise alimentos esta semana para iniciar o registo da evolução semanal.',
          )
        : t3(
            '上週尚無掃描紀錄，持續使用即可從下週起查看週與週之間的進步對比。',
            'No scans recorded last week yet — keep scanning to unlock week-over-week comparison next week.',
            'Ainda não há análises da semana passada — continue a analisar para desbloquear a comparação na próxima semana.',
          ),
    };
  }

  const scoreDelta = current.score - previous.score;
  const redDelta = current.redCount - previous.redCount;
  const greenPercentDelta = current.greenPercent - previous.greenPercent;

  let trend: 'improved' | 'steady' | 'attention' = 'steady';
  if (redDelta < 0 || scoreDelta >= 5 || greenPercentDelta >= 10) {
    trend = 'improved';
  } else if (redDelta > 0 || scoreDelta <= -8) {
    trend = 'attention';
  }

  const parts: string[] = [];
  if (redDelta < 0) {
    parts.push(
      t3(
        `紅燈比上週減少 ${Math.abs(redDelta)} 次`,
        `${Math.abs(redDelta)} fewer red-light item(s)`,
        `menos ${Math.abs(redDelta)} alerta(s) vermelho(s)`,
      ),
    );
  } else if (redDelta > 0) {
    parts.push(
      t3(
        `紅燈比上週增加 ${redDelta} 次`,
        `${redDelta} more red-light item(s)`,
        `mais ${redDelta} alerta(s) vermelho(s)`,
      ),
    );
  } else {
    parts.push(
      t3(
        '紅燈次數與上週持平',
        'same red-light count',
        'mesmo número de alertas vermelhos',
      ),
    );
  }

  if (scoreDelta > 0) {
    parts.push(
      t3(
        `評分進步 ${scoreDelta} 分`,
        `score +${scoreDelta} pts`,
        `pontuação +${scoreDelta} pts`,
      ),
    );
  } else if (scoreDelta < 0) {
    parts.push(
      t3(
        `評分下降 ${Math.abs(scoreDelta)} 分`,
        `score ${scoreDelta} pts`,
        `pontuação ${scoreDelta} pts`,
      ),
    );
  }

  if (greenPercentDelta > 0) {
    parts.push(
      t3(
        `綠燈佔比提升 ${greenPercentDelta}%`,
        `green share +${greenPercentDelta}%`,
        `quota verde +${greenPercentDelta}%`,
      ),
    );
  }

  const headline =
    trend === 'improved'
      ? t3(
          '本週飲食選擇比上週更安心',
          'Great progress vs. last week',
          'Óptimo progresso face à semana passada',
        )
      : trend === 'attention'
        ? t3(
            '本週紅黃燈比例略高於上週',
            'More red/yellow choices this week',
            'Mais escolhas vermelhas/amarelas esta semana',
          )
        : t3(
            '本週表現與上週相當平穩',
            'Steady compared to last week',
            'Estável face à semana passada',
          );

  return {
    hasCurrentData,
    hasPreviousData,
    current,
    previous,
    scoreDelta,
    redDelta,
    greenPercentDelta,
    trend,
    headline,
    detail: parts.join(language === 'zh-TW' ? '，' : ', '),
  };
}

function toDateKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDayLabel(ts: number, isToday: boolean, language: Language): string {
  if (isToday) return language === 'en' ? 'Today' : language === 'pt' ? 'Hoje' : '今天';
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/**
 * 將最近 7 天的飲食掃描與藍牙健康監測（血壓／體溫／血氧）依日期對齊，
 * 僅回傳有飲食或生理紀錄的日期（由新到舊）。
 */
export function buildSevenDayComparison(
  dietRecords: DietRecord[],
  healthRecords: HealthMeasurement[],
  language: Language,
  nowMs = Date.now(),
): DailyComparisonRow[] {
  const t3 = (zh: string, enText: string, pt: string) =>
    language === 'en' ? enText : language === 'pt' ? pt : zh;
  const todayKey = toDateKey(nowMs);
  const sevenDaysAgo = nowMs - 7 * 24 * 60 * 60 * 1000;

  const dayMap = new Map<
    string,
    {
      sampleTs: number;
      greenCount: number;
      yellowCount: number;
      redCount: number;
      bp?: HealthMeasurement;
      temp?: HealthMeasurement;
      spo2?: HealthMeasurement;
    }
  >();

  const ensureDay = (ts: number) => {
    const key = toDateKey(ts);
    let entry = dayMap.get(key);
    if (!entry) {
      entry = { sampleTs: ts, greenCount: 0, yellowCount: 0, redCount: 0 };
      dayMap.set(key, entry);
    }
    return entry;
  };

  for (const r of dietRecords) {
    if (r.timestamp < sevenDaysAgo) continue;
    const entry = ensureDay(r.timestamp);
    if (r.risk_level === 'green') entry.greenCount += 1;
    else if (r.risk_level === 'yellow') entry.yellowCount += 1;
    else if (r.risk_level === 'red') entry.redCount += 1;
  }

  for (const h of healthRecords) {
    if (h.timestamp < sevenDaysAgo) continue;
    const entry = ensureDay(h.timestamp);
    if (
      h.deviceType === 'bloodPressureMonitor' &&
      typeof h.systolicPressure === 'number' &&
      typeof h.diastolicPressure === 'number'
    ) {
      if (!entry.bp || h.timestamp > entry.bp.timestamp) entry.bp = h;
    } else if (h.deviceType === 'thermometer' && typeof h.temperature === 'number') {
      if (!entry.temp || h.timestamp > entry.temp.timestamp) entry.temp = h;
    } else if (h.deviceType === 'oximeter' && typeof h.spo2 === 'number') {
      if (!entry.spo2 || h.timestamp > entry.spo2.timestamp) entry.spo2 = h;
    }
  }

  const keys = Array.from(dayMap.keys()).sort((a, b) => b.localeCompare(a));

  return keys.map((dateKey) => {
    const e = dayMap.get(dateKey)!;
    const isToday = dateKey === todayKey;

    const latestBp =
      e.bp && typeof e.bp.systolicPressure === 'number' && typeof e.bp.diastolicPressure === 'number'
        ? {
            systolic: e.bp.systolicPressure,
            diastolic: e.bp.diastolicPressure,
            elevated: e.bp.systolicPressure >= 140 || e.bp.diastolicPressure >= 90,
          }
        : null;

    const latestTemp =
      e.temp && typeof e.temp.temperature === 'number'
        ? {
            value: e.temp.temperature,
            fever: e.temp.temperature >= 37.5,
          }
        : null;

    const latestSpo2 =
      e.spo2 && typeof e.spo2.spo2 === 'number'
        ? {
            value: e.spo2.spo2,
            low: e.spo2.spo2 > 0 && e.spo2.spo2 < 95,
          }
        : null;

    let correlationHint: string | null = null;
    if (latestBp?.elevated && e.redCount + e.yellowCount > 0) {
      correlationHint = t3(
        '當日同時有紅／黃燈飲食與血壓偏高，建議留意鈉與加工食品攝取。',
        'Elevated BP with red/yellow food scans — watch sodium & processed items.',
        'Tensão arterial elevada com análises vermelhas/amarelas — modere o sódio e os processados.',
      );
    } else if (latestTemp?.fever) {
      correlationHint = t3(
        '當日偵測到體溫偏高，建議多補水並選擇清淡易消化食物。',
        'Elevated temperature recorded — prioritize hydration and light meals.',
        'Temperatura elevada registada — dê prioridade à hidratação e a refeições leves.',
      );
    }

    return {
      dateKey,
      label: formatDayLabel(e.sampleTs, isToday, language),
      isToday,
      greenCount: e.greenCount,
      yellowCount: e.yellowCount,
      redCount: e.redCount,
      latestBp,
      latestTemp,
      latestSpo2,
      correlationHint,
    };
  });
}
