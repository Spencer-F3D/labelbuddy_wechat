export type HealthDeviceKey = 'thermometer' | 'oximeter' | 'bloodPressureMonitor';

export interface BleDeviceState {
  pairedDevice: unknown;
  state: {
    isConnected: boolean;
    isPairing: boolean;
    isPaired: boolean;
  };
  data: Record<string, any>;
}

export interface HealthKitBleManagerInstance {
  isPaired: boolean;
  isPairing: boolean;
  pairingType: string;
  onStateChange?: (() => void) | null;
  thermometerData: BleDeviceState;
  oximeterData: BleDeviceState;
  bloodPressureMonitorData: BleDeviceState;
  initialise(callback?: (err: unknown, message?: string) => void): Promise<void>;
  setCallback(
    deviceType: HealthDeviceKey,
    eventName: string,
    callback: (...args: any[]) => void,
  ): void;
  pairDevice(
    deviceType: HealthDeviceKey,
    callback?: (err: unknown, device?: unknown) => void,
  ): void;
  stopPairing(deviceType?: HealthDeviceKey): void;
  connectDevice(
    deviceType: HealthDeviceKey,
    callback?: (err: unknown, device?: unknown) => void,
  ): void;
  disconnectDevice(
    deviceType: HealthDeviceKey,
    callback?: (err: unknown) => void,
  ): void;
}

declare const healthKitBleManager: HealthKitBleManagerInstance;
export default healthKitBleManager;
