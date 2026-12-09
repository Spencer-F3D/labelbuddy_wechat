import type { Language } from '../lib/src/i18n/translations';

export type HealthDeviceType = 'bloodPressureMonitor' | 'oximeter' | 'thermometer';

export interface HealthMeasurement {
  id: string;
  deviceType: HealthDeviceType;
  timestamp: number;
  systolicPressure?: number;
  diastolicPressure?: number;
  pulseRate?: number;
  spo2?: number;
  pi?: number;
  temperature?: number;
  modeDescription?: string;
  simulated?: boolean;
}

export interface LatestHealthSnapshot {
  bloodPressure?: HealthMeasurement;
  oximeter?: HealthMeasurement;
  thermometer?: HealthMeasurement;
}

export interface HealthAlertSummary {
  hasHighBp: boolean;
  hasLowSpo2: boolean;
  hasFever: boolean;
  alerts: string[];
  summaryForPrompt: string;
}

export const STORAGE_HEALTH_RECORDS_KEY = 'labelbuddy_health_records_v1';
const MAX_HEALTH_RECORDS = 60;

export const IRED_PAIRED_STORAGE_KEYS: readonly string[] = [
  'pairedThermometer',
  'pairedOximeter',
  'pairedbloodPressureMonitor',
];

let bleResetHandler: (() => void) | null = null;

export function registerBleResetHandler(handler: (() => void) | null): void {
  bleResetHandler = handler;
}

export function clearPairedBleDevices(): void {
  for (const key of IRED_PAIRED_STORAGE_KEYS) {
    removeRawStorage(key);
  }
  try {
    bleResetHandler?.();
  } catch {
    /* 忽略藍牙狀態重設錯誤 */
  }
}

const memoryStore = new Map<string, string>();

function readRawStorage(key: string): string | null {
  const g = globalThis as any;
  if (typeof g?.wx?.getStorageSync === 'function') {
    try {
      const val = g.wx.getStorageSync(key);
      return typeof val === 'string' && val ? val : null;
    } catch {
      return null;
    }
  }
  return memoryStore.get(key) ?? null;
}

function writeRawStorage(key: string, value: string): void {
  const g = globalThis as any;
  if (typeof g?.wx?.setStorageSync === 'function') {
    try {
      g.wx.setStorageSync(key, value);
      return;
    } catch {
      /* 忽略儲存配額錯誤 */
    }
  }
  memoryStore.set(key, value);
}

function removeRawStorage(key: string): void {
  const g = globalThis as any;
  if (typeof g?.wx?.removeStorageSync === 'function') {
    try {
      g.wx.removeStorageSync(key);
      return;
    } catch {
      /* ignore */
    }
  }
  memoryStore.delete(key);
}

export function loadHealthRecords(): HealthMeasurement[] {
  const raw = readRawStorage(STORAGE_HEALTH_RECORDS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is HealthMeasurement =>
        Boolean(x) &&
        typeof x.id === 'string' &&
        typeof x.deviceType === 'string' &&
        typeof x.timestamp === 'number',
    );
  } catch {
    return [];
  }
}

export function saveHealthMeasurement(item: HealthMeasurement): HealthMeasurement[] {
  const current = loadHealthRecords();
  const next = [item, ...current].slice(0, MAX_HEALTH_RECORDS);
  writeRawStorage(STORAGE_HEALTH_RECORDS_KEY, JSON.stringify(next));
  return next;
}

export function clearHealthRecords(): void {
  removeRawStorage(STORAGE_HEALTH_RECORDS_KEY);
}

export function getLatestHealthSnapshot(records = loadHealthRecords()): LatestHealthSnapshot {
  const snapshot: LatestHealthSnapshot = {};
  for (const r of records) {
    if (r.deviceType === 'bloodPressureMonitor' && !snapshot.bloodPressure) {
      snapshot.bloodPressure = r;
    } else if (r.deviceType === 'oximeter' && !snapshot.oximeter) {
      snapshot.oximeter = r;
    } else if (r.deviceType === 'thermometer' && !snapshot.thermometer) {
      snapshot.thermometer = r;
    }
    if (snapshot.bloodPressure && snapshot.oximeter && snapshot.thermometer) break;
  }
  return snapshot;
}

export function evaluateHealthAlerts(
  snapshot: LatestHealthSnapshot,
  language: Language,
): HealthAlertSummary {
  const en = language === 'en';
  const alerts: string[] = [];
  const promptParts: string[] = [];

  const bp = snapshot.bloodPressure;
  const hasHighBp = Boolean(
    bp &&
      ((typeof bp.systolicPressure === 'number' && bp.systolicPressure >= 140) ||
        (typeof bp.diastolicPressure === 'number' && bp.diastolicPressure >= 90)),
  );
  if (bp && typeof bp.systolicPressure === 'number' && typeof bp.diastolicPressure === 'number') {
    const bpVal = `${bp.systolicPressure}/${bp.diastolicPressure} mmHg`;
    promptParts.push(en ? `Blood pressure ${bpVal}` : `血壓 ${bpVal}`);
    if (hasHighBp) {
      alerts.push(
        en
          ? `Recent blood pressure is elevated (${bpVal}); watch sodium intake.`
          : `近期血壓偏高（${bpVal}），建議特別留意高鈉食品。`,
      );
    }
  }

  const ox = snapshot.oximeter;
  const hasLowSpo2 = Boolean(ox && typeof ox.spo2 === 'number' && ox.spo2 > 0 && ox.spo2 < 95);
  if (ox && typeof ox.spo2 === 'number') {
    promptParts.push(
      en
        ? `SpO2 ${ox.spo2}%${typeof ox.pulseRate === 'number' ? `, pulse ${ox.pulseRate} bpm` : ''}`
        : `血氧 ${ox.spo2}%${typeof ox.pulseRate === 'number' ? `、心率 ${ox.pulseRate} bpm` : ''}`,
    );
    if (hasLowSpo2) {
      alerts.push(
        en
          ? `Recent SpO2 is below 95% (${ox.spo2}%); take it easy and monitor breathing.`
          : `近期血氧偏低（${ox.spo2}%），建議先休息並留意呼吸狀況。`,
      );
    }
  }

  const temp = snapshot.thermometer;
  const hasFever = Boolean(temp && typeof temp.temperature === 'number' && temp.temperature >= 37.5);
  if (temp && typeof temp.temperature === 'number') {
    promptParts.push(en ? `Temperature ${temp.temperature}°C` : `體溫 ${temp.temperature}°C`);
    if (hasFever) {
      alerts.push(
        en
          ? `Recent temperature is elevated (${temp.temperature}°C); stay hydrated and rest.`
          : `近期體溫偏高（${temp.temperature}°C），請多補充水分並充分休息。`,
      );
    }
  }

  return {
    hasHighBp,
    hasLowSpo2,
    hasFever,
    alerts,
    summaryForPrompt: promptParts.join(en ? '; ' : '、'),
  };
}
