// HealthkitBleManager: BLE wrapper around the iREd Healthkit SDK.
//
// This version supports the thermometer, oximeter and blood pressure monitor.

import init, {
  pair_thermometer,
  pair_oximeter,
  pair_blood_pressure_monitor,
  is_thermometer,
  is_oximeter,
  is_blood_pressure_monitor,
  set_thermometer_data_event_callback,
  set_oximeter_data_event_callback,
  set_blood_pressure_data_event_callback,
  set_thermometer_device,
  set_oximeter_device,
  set_blood_pressure_monitor_device,
  parse_thermometer_data,
  parse_oximeter_data,
  parse_blood_pressure_data,
  get_thermometer_battery_command,
  get_version
} from "./healthkit";

class HealthKitBleManager {
  app = typeof getApp === "function" ? getApp() : {};

  HEALTHKIT_UUID = {
    SERVICE_UUID: "0000FFE0-0000-1000-8000-00805F9B34FB",
    NOTIFY_CHAR_UUID: "0000FFE1-0000-1000-8000-00805F9B34FB",
    WRITE_CHAR_UUID: "0000FFE2-0000-1000-8000-00805F9B34FB",
  };

  isPaired = false;
  isPairing = false;
  pairingType = ""; // thermometer, oximeter or bloodPressureMonitor
  onPairingStatusUpdate = null;
  onStateChange = null;
  pairingTimer = null;

  thermometerData = {
    pairedDevice: null,
    state: {
      isConnected: false,
      isPairing: false,
      isPaired: false,
    },
    data: {
      temperature: 0,
      batteryLevel: 0,
      mode: 0,
      modeDescription: "",
    },
  };

  oximeterData = {
    pairedDevice: null,
    state: {
      isConnected: false,
      isPairing: false,
      isPaired: false,
    },
    data: {
      spo2: 0,
      pulseRate: 0,
      pi: 0,
      batteryLevel: 0,
    },
  };

  bloodPressureMonitorData = {
    pairedDevice: null,
    state: {
      isConnected: false,
      isPairing: false,
      isPaired: false,
    },
    data: {
      systolicPressure: 0,
      diastolicPressure: 0,
      pulseRate: 0,
    },
  };

  thermometerCallback = {
    onConnectionStateChange: null,
    onTemperatureUpdate: null,
    onBatteryLevelUpdate: null,
  };
  oximeterCallback = {
    onConnectionStateChange: null,
    onOximeterDataUpdate: null,
    onBatteryLevelUpdate: null,
  };
  bloodPressureMonitorCallback = {
    onConnectionStateChange: null,
    onPressureDataUpdate: null,
    onBloodPressureUpdate: null,
  };

  constructor() {
    if (typeof wx !== "undefined") {
    // ble scanning result
    wx.onBluetoothDeviceFound((result) => {
      result.devices.forEach((device) => {
        if (this.isPairing) {
          // filter the device with weak signal
          if (device.RSSI && device.RSSI < -65) {
            return;
          }
          if (this.pairingType == "thermometer") {
            if (is_thermometer(device)) {
              console.log(device);
              try {
                console.log("is thermometer device");
                let pairedDevice = pair_thermometer(device);
                if (pairedDevice) {
                  console.log(pairedDevice);
                  wx.stopBluetoothDevicesDiscovery();
                  console.log("Device found", device);
                  this.thermometerData.pairedDevice = pairedDevice;
                  this.thermometerData.state.isPaired = true;

                  this.finishPairing(pairedDevice);

                  wx.setStorageSync("pairedThermometer", pairedDevice);
                  this.onStateChange?.();
                }
              } catch (err) {
                console.error("error pairing thermometer: ", err);
              }
              return;
            }
          } else if (this.pairingType == "oximeter") {
            if (is_oximeter(device)) {
              console.log(device);
              try {
                console.log("is oximeter device");
                let pairedDevice = pair_oximeter(device);
                if (pairedDevice) {
                  console.log(pairedDevice);
                  wx.stopBluetoothDevicesDiscovery();
                  console.log("Device found", device);
                  this.oximeterData.pairedDevice = pairedDevice;
                  this.oximeterData.state.isPaired = true;

                  this.finishPairing(pairedDevice);

                  wx.setStorageSync("pairedOximeter", pairedDevice);
                  this.onStateChange?.();
                }
              } catch (err) {
                console.error("error pairing oximeter: ", err);
              }
            }
          } else if (this.pairingType == "bloodPressureMonitor") {
            if (is_blood_pressure_monitor(device)) {
              console.log(device);
              try {
                console.log("is blood pressure monitor device");
                let pairedDevice = pair_blood_pressure_monitor(device);
                if (pairedDevice) {
                  console.log(pairedDevice);
                  wx.stopBluetoothDevicesDiscovery();
                  console.log("Device found", device);
                  this.bloodPressureMonitorData.pairedDevice = pairedDevice;
                  this.bloodPressureMonitorData.state.isPaired = true;

                  this.finishPairing(pairedDevice);

                  wx.setStorageSync("pairedbloodPressureMonitor", pairedDevice);
                  this.onStateChange?.();
                }
              } catch (err) {
                console.error("error pairing blood pressure monitor: ", err);
              }
            }
          }
        }
      });
    });

    wx.onBLEConnectionStateChange((result) => {
      console.log("onBLEConnectionStateChange result:", result);
      let deviceType = this.getDeviceTypeByDeviceId(result.deviceId);
      const deviceData = this._getDeviceData(deviceType);
      if (deviceData) {
        deviceData.state.isConnected = !!result.connected;
      }
      const callbacks = {
        thermometer: this.thermometerCallback,
        oximeter: this.oximeterCallback,
        bloodPressureMonitor: this.bloodPressureMonitorCallback,
      }[deviceType];
      // The callback is null until that device's page has registered it
      callbacks?.onConnectionStateChange?.({
        connectionState: !!result.connected,
      });
      this.onStateChange?.();
    });

    wx.onBLECharacteristicValueChange((result) => {
      console.log("onBLECharacteristicValueChange result:", result);
      let deviceType = this.getDeviceTypeByDeviceId(result.deviceId);
      console.log("Device Type:", deviceType);
      const arr = new Uint8Array(result.value);
      if (deviceType === "thermometer" && arr.length >= 6) {
        let resultData = parse_thermometer_data(result.deviceId, arr);
      } else if (deviceType === "oximeter") {
        // oximeter data
        let resultData = parse_oximeter_data(result.deviceId, arr);
      } else if (deviceType === "bloodPressureMonitor") {
        // blood pressure data
        let resultData = parse_blood_pressure_data(result.deviceId, arr);
      }
    });
    }
  }

  _getDeviceData(deviceType) {
    if (deviceType === "thermometer") return this.thermometerData;
    if (deviceType === "oximeter") return this.oximeterData;
    if (deviceType === "bloodPressureMonitor") return this.bloodPressureMonitorData;
    return null;
  }

  async initialise(callback) {
    // Load the wasm module before anything below calls into it
    // (set_*_device in the storage callbacks, parse_* in BLE events).
    // init() returns immediately if the module is already loaded.
    try {
      await init("/ired/healthkit.wasm");
    } catch (err) {
      console.error("Healthkit wasm init failed:", err);
      callback?.(err);
      return;
    }

    console.log("Healthkit sdk version:", get_version());

    wx.openBluetoothAdapter({
      mode: "central",
      success: (res) => {
        console.log("openBluetoothAdapter success");

        //read pairedThermometer from storage
        wx.getStorage({
          key: "pairedThermometer",
          success: (res) => {
            if (!res || !res.data) {
              this.thermometerData.pairedDevice = null;
              this.thermometerData.state.isPaired = false;
              this.thermometerData.state.isConnected = false;
              this.onStateChange?.();
              return;
            }
            console.log("read pairedThermometer from storage:", res);
            this.thermometerData.pairedDevice = res.data;
            let setResult = set_thermometer_device(res.data); // set device for thermometer parsing
            console.log("set_thermometer_device result:", setResult);
            this.thermometerData.state.isPaired = true;

            console.log(
              "pairedThermometer from storage:",
              this.thermometerData.pairedDevice
            );
            this.onStateChange?.();
            callback?.(null, "pairedTheremometerLoaded");
          },
          fail: () => {
            this.thermometerData.pairedDevice = null;
            this.thermometerData.state.isPaired = false;
            this.thermometerData.state.isConnected = false;
            this.onStateChange?.();
          },
        });
        wx.getStorage({
          key: "pairedOximeter",
          success: (res) => {
            if (!res || !res.data) {
              this.oximeterData.pairedDevice = null;
              this.oximeterData.state.isPaired = false;
              this.oximeterData.state.isConnected = false;
              this.onStateChange?.();
              return;
            }
            this.oximeterData.pairedDevice = res.data;
            this.oximeterData.state.isPaired = true;
            let setResult = set_oximeter_device(res.data); // set device for oximeter parsing
            console.log("set_oximeter_device result:", setResult);

            console.log(
              "pairedOximeter from storage:",
              this.oximeterData.pairedDevice
            );
            this.onStateChange?.();
            callback?.(null, "pairedOximeterLoaded");
          },
          fail: () => {
            this.oximeterData.pairedDevice = null;
            this.oximeterData.state.isPaired = false;
            this.oximeterData.state.isConnected = false;
            this.onStateChange?.();
          },
        });
        wx.getStorage({
          key: "pairedbloodPressureMonitor",
          success: (res) => {
            if (!res || !res.data) {
              this.bloodPressureMonitorData.pairedDevice = null;
              this.bloodPressureMonitorData.state.isPaired = false;
              this.bloodPressureMonitorData.state.isConnected = false;
              this.onStateChange?.();
              return;
            }
            this.bloodPressureMonitorData.pairedDevice = res.data;
            this.bloodPressureMonitorData.state.isPaired = true;
            let setResult = set_blood_pressure_monitor_device(res.data); // set device for blood pressure monitor parsing
            console.log("set_blood_pressure_monitor_device result:", setResult);
            console.log(
              "pairedbloodPressureMonitor from storage:",
              this.bloodPressureMonitorData.pairedDevice
            );
            this.onStateChange?.();
            callback?.(null, "pairedBloodPressureMonitorLoaded");
          },
          fail: () => {
            this.bloodPressureMonitorData.pairedDevice = null;
            this.bloodPressureMonitorData.state.isPaired = false;
            this.bloodPressureMonitorData.state.isConnected = false;
            this.onStateChange?.();
          },
        });

        callback?.(null, "init success");
      },
      fail: (err) => {
        wx.showToast({
          title: "Please enable Bluetooth",
          icon: "error",
        });
        callback?.(err);
      },
    });
  }

  getDeviceIdByDeviceType(deviceType) {
    let deviceId = "";
    if (deviceType === "thermometer" && this.thermometerData.state.isPaired) {
      deviceId = this.thermometerData.pairedDevice?.deviceId || "";
    } else if (deviceType === "oximeter" && this.oximeterData.state.isPaired) {
      deviceId = this.oximeterData.pairedDevice?.deviceId || "";
    } else if (
      deviceType === "bloodPressureMonitor" &&
      this.bloodPressureMonitorData.state.isPaired
    ) {
      deviceId = this.bloodPressureMonitorData.pairedDevice?.deviceId || "";
    }
    return deviceId;
  }

  getDeviceTypeByDeviceId(deviceId) {
    let deviceType = "";
    if (
      this.thermometerData.pairedDevice &&
      this.thermometerData.pairedDevice.deviceId != null &&
      deviceId == this.thermometerData.pairedDevice.deviceId
    ) {
      deviceType = "thermometer";
    } else if (
      this.oximeterData.pairedDevice &&
      this.oximeterData.pairedDevice.deviceId != null &&
      deviceId == this.oximeterData.pairedDevice.deviceId
    ) {
      deviceType = "oximeter";
    } else if (
      this.bloodPressureMonitorData.pairedDevice &&
      this.bloodPressureMonitorData.pairedDevice.deviceId != null &&
      deviceId == this.bloodPressureMonitorData.pairedDevice.deviceId
    ) {
      deviceType = "bloodPressureMonitor";
    }

    return deviceType;
  }

  // set device callback
  setCallback(deviceType, callbackType, callback) {
    console.log("setCallback:", deviceType, callbackType);
  
    if (typeof callback === "function") {
      if (deviceType === "thermometer") {
        if (callbackType === "onThermometerDataEvent") {
          set_thermometer_data_event_callback(callback);
        } else if (callbackType === "onConnectionStateChange") {
          this.thermometerCallback.onConnectionStateChange = callback;
        }
      } else if (deviceType === "oximeter") {
        if (callbackType === "onOximeterDataEvent") {
          set_oximeter_data_event_callback(callback);
        } else if (callbackType === "onConnectionStateChange") {
          this.oximeterCallback.onConnectionStateChange = callback;
        }
      } else if (deviceType === "bloodPressureMonitor") {
        // For blood pressure meter, use dictionary-based callbacks
        if (callbackType === "onPressureDataUpdate") {
          set_blood_pressure_data_event_callback(callback);
        } else if (callbackType === "onConnectionStateChange") {
          this.bloodPressureMonitorCallback.onConnectionStateChange = callback;
        }
      }
    }
  }

  stopPairing(deviceType) {
    clearTimeout(this.pairingTimer);
    this.pairingTimer = null;
    this.isPairing = false;
    this.pairingType = "";
    this.onPairingStatusUpdate = null;

    wx.stopBluetoothDevicesDiscovery({
      success: () => {
        console.log("stopBluetoothDevicesDiscovery success");
      },
      fail: (err) => {
        console.log("stopBluetoothDevicesDiscovery failed", err);
      },
    });
  }

  // Called from onBluetoothDeviceFound once a device has been paired
  finishPairing(pairedDevice) {
    const callback = this.onPairingStatusUpdate;
    clearTimeout(this.pairingTimer);
    this.pairingTimer = null;
    this.isPairing = false;
    this.pairingType = "";
    this.onPairingStatusUpdate = null;
    callback?.(null, pairedDevice);
  }

  // Scan for a new device of deviceType. The existing pairing (if any) is
  // kept until a new device is found; it is replaced only on success.
  // callback(err) on failure or timeout, callback(null, device) on success.
  pairDevice(deviceType, callback, timeoutMs = 30000) {
    // Cancel any pairing still in progress (and its timer)
    if (this.isPairing) {
      this.stopPairing();
    }

    this.isPairing = true;
    this.pairingType = deviceType;
    this.onPairingStatusUpdate = callback;
    this.pairingTimer = setTimeout(() => {
      this.stopPairing();
      callback?.(new Error("Pairing timed out"));
    }, timeoutMs);

    wx.startBluetoothDevicesDiscovery({
      allowDuplicatesKey: true,
      success: () => {
        console.log("startBluetoothDevicesDiscovery success");
      },
      fail: (err) => {
        this.stopPairing();
        callback?.(err);
      },
    });
  }

  disconnectDevice(deviceType, callback) {
    const deviceId = this.getDeviceIdByDeviceType(deviceType);
    if (!deviceId || deviceId == "")
      return callback?.(new Error("No device connected"));
    wx.closeBLEConnection({
      deviceId: deviceId,
      success: () => {
        const deviceData = this._getDeviceData(deviceType);
        if (deviceData) {
          deviceData.state.isConnected = false;
        }
        this.onStateChange?.();
        callback?.(null);
      },
      fail: (err) => callback?.(err),
    });
  }

  connectDevice(deviceType, onServiceReadyCabllback) {
    let device = (() => {
      switch (deviceType) {
        case "thermometer":
          return this.thermometerData.state.isPaired
            ? this.thermometerData.pairedDevice
            : null;
        case "oximeter":
          return this.oximeterData.state.isPaired
            ? this.oximeterData.pairedDevice
            : null;
        case "bloodPressureMonitor":
          return this.bloodPressureMonitorData.state.isPaired
            ? this.bloodPressureMonitorData.pairedDevice
            : null;
        default:
          return null;
      }
    })();

    if (!device) {
      wx.showToast({
        title: `Please pair ${deviceType} first`,
        icon: "none",
      });
      return;
    }

    console.log("connecting device", device);

    wx.createBLEConnection({
      deviceId: device.deviceId,
      success: () => {
        const deviceData = this._getDeviceData(deviceType);
        if (deviceData) {
          deviceData.state.isConnected = true;
        }
        this.onStateChange?.();
        // Trigger connection state callback for thermometer
        if (deviceType === "thermometer") {
          this.thermometerCallback.onConnectionStateChange?.({
            connectionState: true,
          });
        }
        wx.getBLEDeviceServices({
          deviceId: device.deviceId,
          success: (serviceRes) => {
            serviceRes.services
              .filter((service) => service.isPrimary)
              .forEach((service) => {
                wx.getBLEDeviceCharacteristics({
                  deviceId: device.deviceId,
                  serviceId: service.uuid,
                  success: (charRes) => {
                    charRes.characteristics.forEach((char) => {
                      console.log(
                        `✅ Service: ${service.uuid}, Characteristic: ${char.uuid}, Properties: ${char.properties}`
                      );

                      if (
                        service.uuid == this.HEALTHKIT_UUID.SERVICE_UUID &&
                        char.uuid == this.HEALTHKIT_UUID.NOTIFY_CHAR_UUID
                      ) {
                        if (
                          char.properties.notify ||
                          char.properties.indicate
                        ) {
                          console.log(
                            `deviceid ${device.deviceId} serviceid: ${service.uuid} charid ${char.uuid}`
                          );

                          wx.notifyBLECharacteristicValueChange({
                            deviceId: device.deviceId,
                            serviceId: service.uuid,
                            characteristicId: char.uuid,
                            state: true,
                            success: () => {
                              onServiceReadyCabllback?.(null, char.uuid);
                              console.log(char.uuid);
                              // Query the battery level automatically
                              if (deviceType === "thermometer") {
                                setTimeout(() => {
                                  const command = new Uint8Array(
                                    get_thermometer_battery_command()
                                  ).buffer;
                                  wx.writeBLECharacteristicValue({
                                    deviceId: device.deviceId,
                                    serviceId: this.HEALTHKIT_UUID.SERVICE_UUID,
                                    characteristicId:
                                      this.HEALTHKIT_UUID.WRITE_CHAR_UUID,
                                    value: command,
                                    success: () =>
                                      console.log(
                                        "📤 Battery query command sent"
                                      ),
                                    fail: (err) =>
                                      console.error(
                                        "⚠️ Battery command send failed:",
                                        err
                                      ),
                                  });
                                }, 100); // 100 ms delay
                              }
                            },
                          });
                        }
                      }
                    });
                  },
                });
              });
          },
        });
      },
      fail: (err) => {
        const deviceData = this._getDeviceData(deviceType);
        if (deviceData) {
          deviceData.state.isConnected = false;
        }
        this.onStateChange?.();
        onServiceReadyCabllback?.(err);
      },
    });
  }

  checkAndGetLocation(success, fail) {
    const getLoc = () => {
      wx.getLocation({
        type: "wgs84",
        isHighAccuracy: true,
        highAccuracyExpireTime: 3000,
        success(res) {
          success && success(res);
        },
        fail(err) {
          if (
            err.errMsg === "getLocation:fail:system permission denied" ||
            err.errMsg == "getLocation:fail fail:require permission desc"
          ) {
            wx.showModal({
              title: "Notice",
              content:
                "Location access is required. Please enable location services (Precise Location) in system settings, otherwise some features may not work properly.",
              showCancel: false,
            });
          }
          fail && fail(err);
        },
      });
    };
    return getLoc();
  }
}

const healthKitBleManager = new HealthKitBleManager();
export default healthKitBleManager;
