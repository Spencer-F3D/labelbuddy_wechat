/**
 * 輕量藍牙健康裝置狀態橋接（純服務層，不依賴 @tarojs/taro 或 src/ired/）。
 *
 * 【為什麼需要這層橋接】
 *   首頁置頂狀態卡只需要知道 3 款設備（血壓計／血氧儀／體溫計）的 `isPaired` 與
 *   `isConnected`；若首頁直接匯入 `healthKitBle.ts`，Webpack 會將整份 iREd BLE SDK
 *   （~59 KB）抽入主包 `common.js`。透過本橋接層，首頁零依賴 BLE SDK，使 SDK 能下沉
 *   至 `subpackages/health` 分包，僅在進入健康監測頁時才載入並推送即時狀態。
 */

export interface BleDeviceStatus {
  isPaired: boolean;
  isConnected: boolean;
}

export interface BleStatusSnapshot {
  bloodPressureMonitor: BleDeviceStatus;
  oximeter: BleDeviceStatus;
  thermometer: BleDeviceStatus;
}

const DEVICE_STORAGE_KEYS: Record<keyof BleStatusSnapshot, string> = {
  thermometer: 'pairedThermometer',
  oximeter: 'pairedOximeter',
  bloodPressureMonitor: 'pairedbloodPressureMonitor',
};

const listeners = new Set<() => void>();
let liveSnapshot: BleStatusSnapshot | null = null;
let cachedFallbackSnapshot: BleStatusSnapshot | null = null;
let cachedFallbackWxRef: unknown = undefined;

function cloneSnapshot(snapshot: BleStatusSnapshot): BleStatusSnapshot {
  return {
    bloodPressureMonitor: { ...snapshot.bloodPressureMonitor },
    oximeter: { ...snapshot.oximeter },
    thermometer: { ...snapshot.thermometer },
  };
}

function notifyListeners(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      /* 忽略監聽器錯誤 */
    }
  }
}

function hasPairedStorageValue(key: string): boolean {
  try {
    const val = (globalThis as any).wx?.getStorageSync?.(key);
    return Boolean(val);
  } catch {
    return false;
  }
}

export function readPairedFallbackSnapshot(): BleStatusSnapshot {
  const gWx = (globalThis as any)?.wx;
  if (cachedFallbackSnapshot && cachedFallbackWxRef === gWx) {
    return cloneSnapshot(cachedFallbackSnapshot);
  }
  const snapshot: BleStatusSnapshot = {
    bloodPressureMonitor: {
      isPaired: hasPairedStorageValue(DEVICE_STORAGE_KEYS.bloodPressureMonitor),
      isConnected: false,
    },
    oximeter: {
      isPaired: hasPairedStorageValue(DEVICE_STORAGE_KEYS.oximeter),
      isConnected: false,
    },
    thermometer: {
      isPaired: hasPairedStorageValue(DEVICE_STORAGE_KEYS.thermometer),
      isConnected: false,
    },
  };
  cachedFallbackSnapshot = snapshot;
  cachedFallbackWxRef = gWx;
  return cloneSnapshot(snapshot);
}

export function getBleStatusSnapshot(): BleStatusSnapshot {
  if (liveSnapshot) {
    return cloneSnapshot(liveSnapshot);
  }
  return readPairedFallbackSnapshot();
}

export function subscribeBleStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function publishBleStatusSnapshot(snapshot: BleStatusSnapshot): void {
  cachedFallbackSnapshot = null;
  cachedFallbackWxRef = undefined;
  liveSnapshot = cloneSnapshot(snapshot);
  notifyListeners();
}

export function resetBleStatusBridge(): void {
  cachedFallbackSnapshot = null;
  cachedFallbackWxRef = undefined;
  liveSnapshot = null;
  notifyListeners();
}
