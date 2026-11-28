// Reyon Bul — barometre eklentisi (Capacitor 6, iOS)
// Xcode'da App hedefine ekleyin: ios/App/App/BarometerPlugin.swift + BarometerPlugin.m
// Kayıt: BarometerPlugin.m (CAP_PLUGIN makrosu) + MainViewController.swift (registerPluginInstance).
// Info.plist: NSMotionUsageDescription gerekir (CMAltimeter).
// JS: Capacitor.Plugins.Barometer.isAvailable() / start({ intervalMs }) / stop()
//     addListener("pressure", ({ hPa, relAltM, t }) => …)
import Foundation
import Capacitor
import CoreMotion

@objc(BarometerPlugin)
public class BarometerPlugin: CAPPlugin {
    private let altimeter = CMAltimeter()
    private var running = false
    private var interval: TimeInterval = 0.5
    private var lastEmit: TimeInterval = 0

    @objc func isAvailable(_ call: CAPPluginCall) {
        call.resolve(["available": CMAltimeter.isRelativeAltitudeAvailable()])
    }

    @objc func start(_ call: CAPPluginCall) {
        guard CMAltimeter.isRelativeAltitudeAvailable() else {
            call.reject("Bu cihazda barometre yok", "UNAVAILABLE")
            return
        }
        interval = max(0.1, Double(call.getInt("intervalMs") ?? 500) / 1000.0)
        if running { call.resolve(); return }
        running = true
        lastEmit = 0
        // relativeAltitude, startRelativeAltitudeUpdates çağrıldığı andan itibaren ölçülür (0 m'den başlar).
        // iOS yaklaşık 1 Hz güncelleme verir.
        altimeter.startRelativeAltitudeUpdates(to: OperationQueue.main) { [weak self] data, error in
            guard let self = self else { return }
            if let error = error {
                CAPLog.print("Barometer error: \(error.localizedDescription)")
                return
            }
            guard let data = data else { return }
            let now = Date().timeIntervalSince1970
            if now - self.lastEmit < self.interval { return }
            self.lastEmit = now
            self.notifyListeners("pressure", data: [
                "hPa": data.pressure.doubleValue * 10.0,      // kPa → hPa
                "relAltM": data.relativeAltitude.doubleValue,
                "t": (now * 1000).rounded()
            ])
        }
        call.resolve()
    }

    @objc func stop(_ call: CAPPluginCall) {
        stopUpdates()
        call.resolve()
    }

    private func stopUpdates() {
        if running { altimeter.stopRelativeAltitudeUpdates() }
        running = false
    }

    deinit {
        altimeter.stopRelativeAltitudeUpdates()
    }
}
