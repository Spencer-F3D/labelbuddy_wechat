import type { Language } from '../lib/src/i18n/translations';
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

function toDateKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDayLabel(ts: number, isToday: boolean, language: Language): string {
  if (isToday) return language === 'en' ? 'Today' : '今天';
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
  const en = language === 'en';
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
      correlationHint = en
        ? 'Elevated BP with red/yellow food scans — watch sodium & processed items.'
        : '當日同時有紅／黃燈飲食與血壓偏高，建議留意鈉與加工食品攝取。';
    } else if (latestTemp?.fever) {
      correlationHint = en
        ? 'Elevated temperature recorded — prioritize hydration and light meals.'
        : '當日偵測到體溫偏高，建議多補水並選擇清淡易消化食物。';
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
