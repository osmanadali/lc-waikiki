// Reyon Bul — Barometer yerel eklentisinin JS arayüzü (belgeleme amaçlı; derleme yok)
// Erişim: window.Capacitor.Plugins.Barometer
import type { PluginListenerHandle } from "@capacitor/core";

export interface PressureEvent {
  /** Hava basıncı, hPa (Android: yumuşatılmış ham sensör; iOS: CMAltimeter.pressure × 10) */
  hPa: number;
  /** start() anına göre göreli irtifa, metre (+ yukarı). Her start()'ta 0'dan başlar. */
  relAltM: number;
  /** Unix zaman damgası, ms */
  t: number;
}

export interface BarometerPlugin {
  isAvailable(): Promise<{ available: boolean }>;
  start(options?: { intervalMs?: number }): Promise<void>;
  stop(): Promise<void>;
  addListener(event: "pressure", cb: (e: PressureEvent) => void): Promise<PluginListenerHandle> & PluginListenerHandle;
  removeAllListeners(): Promise<void>;
}
