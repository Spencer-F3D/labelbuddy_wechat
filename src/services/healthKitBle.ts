import healthKitBleManager, { type HealthDeviceKey } from '../ired/HealthkitBleManager';
import { publishBleStatusSnapshot, resetBleStatusBridge } from './bleBridge';
import { registerBleResetHandler } from './healthKit';

const DEVICE_STORAGE_KEYS: Record<HealthDeviceKey, string> = {
  thermometer: 'pairedThermometer',
  oximeter: 'pairedOximeter',
  bloodPressureMonitor: 'pairedbloodPressureMonitor',
};

const listeners = new Set<() => void>();
let bleInitState: 'idle' | 'initializing' | 'ready' = 'idle';
let bleInitPromise: Promise<{ ok: boolean; unsupported?: boolean }> | null = null;

export function isBleInitialized(): boolean {
  return bleInitState === 'ready';
}

export function ensureBleInitialized(): Promise<{ ok: boolean; unsupported?: boolean }> {
  if (typeof (globalThis as any).WXWebAssembly === 'undefined') {
    return Promise.resolve({ ok: false, unsupported: true });
  }
  if (bleInitState === 'ready') {
    syncBleBridge();
    return Promise.resolve({ ok: true });
  }
  if (bleInitPromise) {
    return bleInitPromise;
  }

  bleInitState = 'initializing';
  bleInitPromise = new Promise<{ ok: boolean; unsupported?: boolean }>((resolve) => {
    let settled = false;
    const finish = (result: { ok: boolean; unsupported?: boolean }) => {
      if (settled) return;
      settled = true;
      if (!result.ok) {
        bleInitState = 'idle';
        bleInitPromise = null;
      }
      resolve(result);
    };

    try {
      Promise.resolve(
        healthKitBleManager.initialise((err, message) => {
          if (err) {
            finish({ ok: false });
            return;
          }
          if (
            message === 'init success' ||
            message === 'pairedBloodPressureMonitorLoaded' ||
            message === 'pairedOximeterLoaded' ||
            message === 'pairedThermometerLoaded' ||
            message === 'pairedTheremometerLoaded'
          ) {
            bleInitState = 'ready';
            notifyBleState();
            finish({ ok: true });
          }
        }),
      ).catch(() => {
        finish({ ok: false });
      });
    } catch {
      finish({ ok: false });
    }
  });

  return bleInitPromise;
}

function syncBleBridge(): void {
  publishBleStatusSnapshot({
    bloodPressureMonitor: {
      isPaired: Boolean(healthKitBleManager.bloodPressureMonitorData?.state?.isPaired),
      isConnected: Boolean(healthKitBleManager.bloodPressureMonitorData?.state?.isConnected),
    },
    oximeter: {
      isPaired: Boolean(healthKitBleManager.oximeterData?.state?.isPaired),
      isConnected: Boolean(healthKitBleManager.oximeterData?.state?.isConnected),
    },
    thermometer: {
      isPaired: Boolean(healthKitBleManager.thermometerData?.state?.isPaired),
      isConnected: Boolean(healthKitBleManager.thermometerData?.state?.isConnected),
    },
  });
}

function notifyBleState(): void {
  syncBleBridge();
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      /* 忽略監聽器錯誤 */
    }
  }
}

healthKitBleManager.onStateChange = notifyBleState;

export function subscribeBleState(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getDeviceData(deviceType: HealthDeviceKey) {
  if (deviceType === 'thermometer') return healthKitBleManager.thermometerData;
  if (deviceType === 'oximeter') return healthKitBleManager.oximeterData;
  return healthKitBleManager.bloodPressureMonitorData;
}

export function unpairBleDevice(deviceType: HealthDeviceKey): void {
  if (healthKitBleManager.isPairing && healthKitBleManager.pairingType === deviceType) {
    try {
      healthKitBleManager.stopPairing(deviceType);
    } catch {
      /* 忽略停止配對錯誤 */
    }
  }

  const deviceData = getDeviceData(deviceType);
  if (deviceData?.pairedDevice || deviceData?.state?.isConnected) {
    try {
      healthKitBleManager.disconnectDevice(deviceType);
    } catch {
      /* 忽略斷線錯誤 */
    }
  }

  try {
    (globalThis as any).wx?.removeStorageSync?.(DEVICE_STORAGE_KEYS[deviceType]);
  } catch {
    /* 忽略儲存刪除錯誤 */
  }

  if (deviceData) {
    deviceData.pairedDevice = null;
    if (deviceData.state) {
      deviceData.state.isPaired = false;
      deviceData.state.isConnected = false;
      deviceData.state.isPairing = false;
    }
  }

  const anyPaired =
    Boolean(healthKitBleManager.thermometerData?.state?.isPaired) ||
    Boolean(healthKitBleManager.oximeterData?.state?.isPaired) ||
    Boolean(healthKitBleManager.bloodPressureMonitorData?.state?.isPaired);
  if (!anyPaired) {
    healthKitBleManager.isPaired = false;
  }

  notifyBleState();
}

export function resetAllBlePairingState(): void {
  unpairBleDevice('thermometer');
  unpairBleDevice('oximeter');
  unpairBleDevice('bloodPressureMonitor');
  healthKitBleManager.isPaired = false;
  resetBleStatusBridge();
  notifyBleState();
}

registerBleResetHandler(resetAllBlePairingState);

export { healthKitBleManager };
export type { HealthDeviceKey };
