import type { AppLanguage as Language } from '../i18n/types';
import { resetBleStatusBridge } from './bleBridge';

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

export interface HealthTrendAlert {
  deviceType: HealthDeviceType;
  kind: 'persistent_abnormal' | 'rising_trend' | 'falling_trend';
  severity: 'danger' | 'caution';
  title: string;
  detail: string;
}

export interface HealthTrendSummary {
  hasTrendAlert: boolean;
  alerts: HealthTrendAlert[];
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
  resetBleStatusBridge();
  try {
    bleResetHandler?.();
  } catch {
    /* 忽略藍牙狀態重設錯誤 */
  }
}

const memoryStore = new Map<string, string>();
let healthRecordsVersion = 0;
let cachedRecords: HealthMeasurement[] | null = null;
let cachedWxRef: unknown = undefined;

export function getHealthRecordsVersion(): number {
  return healthRecordsVersion;
}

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
  const gWx = (globalThis as any)?.wx;
  if (cachedRecords !== null && cachedWxRef === gWx) {
    return cachedRecords;
  }
  const raw = readRawStorage(STORAGE_HEALTH_RECORDS_KEY);
  let parsedRecords: HealthMeasurement[] = [];
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsedRecords = parsed.filter(
          (x): x is HealthMeasurement =>
            Boolean(x) &&
            typeof x.id === 'string' &&
            typeof x.deviceType === 'string' &&
            typeof x.timestamp === 'number',
        );
      }
    } catch {
      parsedRecords = [];
    }
  }
  cachedRecords = parsedRecords;
  cachedWxRef = gWx;
  return parsedRecords;
}

export function saveHealthMeasurement(item: HealthMeasurement): HealthMeasurement[] {
  const current = loadHealthRecords();
  const next = [item, ...current].slice(0, MAX_HEALTH_RECORDS);
  writeRawStorage(STORAGE_HEALTH_RECORDS_KEY, JSON.stringify(next));
  cachedRecords = next;
  cachedWxRef = (globalThis as any)?.wx;
  healthRecordsVersion += 1;
  return next;
}

export function clearHealthRecords(): void {
  removeRawStorage(STORAGE_HEALTH_RECORDS_KEY);
  cachedRecords = [];
  cachedWxRef = (globalThis as any)?.wx;
  healthRecordsVersion += 1;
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
  const t3 = (zh: string, en: string, pt: string) =>
    language === 'en' ? en : language === 'pt' ? pt : zh;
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
    promptParts.push(
      t3(`血壓 ${bpVal}`, `Blood pressure ${bpVal}`, `Tensão arterial ${bpVal}`),
    );
    if (hasHighBp) {
      alerts.push(
        t3(
          `近期血壓偏高（${bpVal}），建議特別留意高鈉食品。`,
          `Recent blood pressure is elevated (${bpVal}); watch sodium intake.`,
          `A tensão arterial recente está elevada (${bpVal}); tenha atenção ao consumo de sódio.`,
        ),
      );
    }
  }

  const ox = snapshot.oximeter;
  const hasLowSpo2 = Boolean(ox && typeof ox.spo2 === 'number' && ox.spo2 > 0 && ox.spo2 < 95);
  if (ox && typeof ox.spo2 === 'number') {
    promptParts.push(
      t3(
        `血氧 ${ox.spo2}%${typeof ox.pulseRate === 'number' ? `、心率 ${ox.pulseRate} bpm` : ''}`,
        `SpO2 ${ox.spo2}%${typeof ox.pulseRate === 'number' ? `, pulse ${ox.pulseRate} bpm` : ''}`,
        `SpO2 ${ox.spo2}%${typeof ox.pulseRate === 'number' ? `, pulso ${ox.pulseRate} bpm` : ''}`,
      ),
    );
    if (hasLowSpo2) {
      alerts.push(
        t3(
          `近期血氧偏低（${ox.spo2}%），建議先休息並留意呼吸狀況。`,
          `Recent SpO2 is below 95% (${ox.spo2}%); take it easy and monitor breathing.`,
          `O SpO2 recente está abaixo de 95% (${ox.spo2}%); descanse e vigie a respiração.`,
        ),
      );
    }
  }

  const temp = snapshot.thermometer;
  const hasFever = Boolean(temp && typeof temp.temperature === 'number' && temp.temperature >= 37.5);
  if (temp && typeof temp.temperature === 'number') {
    promptParts.push(
      t3(
        `體溫 ${temp.temperature}°C`,
        `Temperature ${temp.temperature}°C`,
        `Temperatura ${temp.temperature}°C`,
      ),
    );
    if (hasFever) {
      alerts.push(
        t3(
          `近期體溫偏高（${temp.temperature}°C），請多補充水分並充分休息。`,
          `Recent temperature is elevated (${temp.temperature}°C); stay hydrated and rest.`,
          `A temperatura recente está elevada (${temp.temperature}°C); hidrate-se e descanse.`,
        ),
      );
    }
  }

  return {
    hasHighBp,
    hasLowSpo2,
    hasFever,
    alerts,
    summaryForPrompt: promptParts.join(language === 'zh-TW' ? '、' : '; '),
  };
}

function toLocalDateKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * 依時間由舊到新抽出某裝置最近 3 筆代表紀錄（若跨至少 3 個不同日期，優先每天取最新 1 筆以反映連續多日趨勢；否則取最近 3 筆）。
 */
function pickRecentSeries(
  records: HealthMeasurement[],
  deviceType: HealthDeviceType,
): { series: HealthMeasurement[]; isMultiDay: boolean } {
  const filtered = records
    .filter((r) => r.deviceType === deviceType && typeof r.timestamp === 'number')
    .sort((a, b) => a.timestamp - b.timestamp);

  if (filtered.length < 3) {
    return { series: [], isMultiDay: false };
  }

  const byDay = new Map<string, HealthMeasurement>();
  for (const r of filtered) {
    byDay.set(toLocalDateKey(r.timestamp), r);
  }

  if (byDay.size >= 3) {
    return {
      series: Array.from(byDay.values()).slice(-3),
      isMultiDay: true,
    };
  }

  return {
    series: filtered.slice(-3),
    isMultiDay: false,
  };
}

/**
 * 偵測血壓、血氧、體溫在連續多筆或連續多天量測中的異常與上升／下降趨勢，避免僅看單次門檻。
 */
export function evaluateHealthTrends(
  records: HealthMeasurement[],
  language: Language,
): HealthTrendSummary {
  const t3 = (zh: string, en: string, pt: string) =>
    language === 'en' ? en : language === 'pt' ? pt : zh;
  const alerts: HealthTrendAlert[] = [];

  // 1. 血壓趨勢
  const bpPicked = pickRecentSeries(records, 'bloodPressureMonitor');
  if (bpPicked.series.length === 3) {
    const valid = bpPicked.series.filter(
      (r) => typeof r.systolicPressure === 'number' && typeof r.diastolicPressure === 'number',
    );
    if (valid.length === 3) {
      const spanLabel = bpPicked.isMultiDay
        ? t3('連續 3 天', '3 consecutive days', '3 dias consecutivos')
        : t3('連續 3 次量測', '3 recent readings', '3 leituras seguidas');
      const sysList = valid.map((r) => r.systolicPressure as number);
      const diaList = valid.map((r) => r.diastolicPressure as number);
      const allHigh = valid.every((r, idx) => sysList[idx] >= 140 || diaList[idx] >= 90);
      const strictRising = sysList[0] < sysList[1] && sysList[1] < sysList[2];
      const riseDelta = sysList[2] - sysList[0];
      const trace = valid
        .map((r) => `${r.systolicPressure}/${r.diastolicPressure}`)
        .join(' → ');

      if (allHigh) {
        alerts.push({
          deviceType: 'bloodPressureMonitor',
          kind: 'persistent_abnormal',
          severity: 'danger',
          title: t3(
            `血壓${spanLabel}持續偏高`,
            `Blood pressure elevated for ${spanLabel}`,
            `Tensão arterial elevada em ${spanLabel}`,
          ),
          detail: t3(
            `近期紀錄 ${trace} mmHg，建議嚴格控鈉並留意就醫追蹤。`,
            `${trace} mmHg. Watch sodium intake and consider consulting a doctor.`,
            `${trace} mmHg. Controle rigorosamente o sódio e consulte um médico se persistir.`,
          ),
        });
      } else if (strictRising && riseDelta >= 10 && sysList[2] >= 125) {
        alerts.push({
          deviceType: 'bloodPressureMonitor',
          kind: 'rising_trend',
          severity: 'caution',
          title: t3(
            `血壓呈連續上升趨勢（${spanLabel}）`,
            `Blood pressure rising across ${spanLabel}`,
            `Tendência de subida da tensão (${spanLabel})`,
          ),
          detail: t3(
            `收縮壓由 ${sysList[0]} 升至 ${sysList[2]} mmHg（+${riseDelta}），建議減少高鈉飲食並多休息。`,
            `${trace} mmHg (+${riseDelta}). Cut back on salty foods and rest well.`,
            `${trace} mmHg (+${riseDelta}). Reduza alimentos salgados e descanse bem.`,
          ),
        });
      }
    }
  }

  // 2. 體溫趨勢
  const tempPicked = pickRecentSeries(records, 'thermometer');
  if (tempPicked.series.length === 3) {
    const valid = tempPicked.series.filter((r) => typeof r.temperature === 'number');
    if (valid.length === 3) {
      const spanLabel = tempPicked.isMultiDay
        ? t3('連續 3 天', '3 consecutive days', '3 dias consecutivos')
        : t3('連續 3 次量測', '3 recent readings', '3 leituras seguidas');
      const temps = valid.map((r) => r.temperature as number);
      const allFever = temps.every((v) => v >= 37.5);
      const strictRising = temps[0] < temps[1] && temps[1] < temps[2];
      const riseDelta = Number((temps[2] - temps[0]).toFixed(1));
      const trace = temps.map((v) => `${v}°C`).join(' → ');

      if (allFever) {
        alerts.push({
          deviceType: 'thermometer',
          kind: 'persistent_abnormal',
          severity: 'danger',
          title: t3(
            `體溫${spanLabel}持續偏高`,
            `Temperature elevated for ${spanLabel}`,
            `Temperatura elevada em ${spanLabel}`,
          ),
          detail: t3(
            `近期紀錄 ${trace}，請多補水並留意是否需就醫檢查。`,
            `${trace}. Stay hydrated and seek medical advice if it persists.`,
            `${trace}. Hidrate-se bem e procure avaliação médica se persistir.`,
          ),
        });
      } else if (strictRising && riseDelta >= 0.6 && temps[2] >= 37.0) {
        alerts.push({
          deviceType: 'thermometer',
          kind: 'rising_trend',
          severity: 'caution',
          title: t3(
            `體溫呈連續上升趨勢（${spanLabel}）`,
            `Temperature rising across ${spanLabel}`,
            `Tendência de subida da temperatura (${spanLabel})`,
          ),
          detail: t3(
            `近期紀錄 ${trace}（+${riseDelta}°C），建議多休息並持續追蹤。`,
            `${trace} (+${riseDelta}°C). Rest well and keep monitoring.`,
            `${trace} (+${riseDelta}°C). Descanse e continue a monitorizar.`,
          ),
        });
      }
    }
  }

  // 3. 血氧趨勢
  const oxPicked = pickRecentSeries(records, 'oximeter');
  if (oxPicked.series.length === 3) {
    const valid = oxPicked.series.filter((r) => typeof r.spo2 === 'number' && (r.spo2 as number) > 0);
    if (valid.length === 3) {
      const spanLabel = oxPicked.isMultiDay
        ? t3('連續 3 天', '3 consecutive days', '3 dias consecutivos')
        : t3('連續 3 次量測', '3 recent readings', '3 leituras seguidas');
      const spo2s = valid.map((r) => r.spo2 as number);
      const allLow = spo2s.every((v) => v < 95);
      const strictFalling = spo2s[0] > spo2s[1] && spo2s[1] > spo2s[2];
      const dropDelta = spo2s[0] - spo2s[2];
      const trace = spo2s.map((v) => `${v}%`).join(' → ');

      if (allLow) {
        alerts.push({
          deviceType: 'oximeter',
          kind: 'persistent_abnormal',
          severity: 'danger',
          title: t3(
            `血氧${spanLabel}持續偏低`,
            `SpO2 low for ${spanLabel}`,
            `SpO2 baixo em ${spanLabel}`,
          ),
          detail: t3(
            `近期紀錄 ${trace}，建議立即休息並評估就醫。`,
            `${trace}. Rest and seek medical evaluation promptly.`,
            `${trace}. Descanse de imediato e procure avaliação médica.`,
          ),
        });
      } else if (strictFalling && dropDelta >= 2 && spo2s[2] <= 96) {
        alerts.push({
          deviceType: 'oximeter',
          kind: 'falling_trend',
          severity: 'caution',
          title: t3(
            `血氧呈連續下降趨勢（${spanLabel}）`,
            `SpO2 declining across ${spanLabel}`,
            `Tendência de descida do SpO2 (${spanLabel})`,
          ),
          detail: t3(
            `近期紀錄 ${trace}（-${dropDelta}%），請留意呼吸狀況並避免過度勞累。`,
            `${trace} (-${dropDelta}%). Monitor breathing and avoid exertion.`,
            `${trace} (-${dropDelta}%). Vigie a respiração e evite esforços excessivos.`,
          ),
        });
      }
    }
  }

  return {
    hasTrendAlert: alerts.length > 0,
    alerts,
  };
}
