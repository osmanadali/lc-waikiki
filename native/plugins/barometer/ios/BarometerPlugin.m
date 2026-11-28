// Reyon Bul — barometre eklentisinin Capacitor kaydı (JS adı: "Barometer")
// addListener / removeListener / removeAllListeners CAPPlugin'den gelir; burada listelenmez.
// Not: Bu .m dosyasını kullanıyorsanız BarometerPlugin.swift'e CAPBridgedPlugin uyumu EKLEMEYİN (çakışır).
#import <Foundation/Foundation.h>
#import <Capacitor/Capacitor.h>

CAP_PLUGIN(BarometerPlugin, "Barometer",
    CAP_PLUGIN_METHOD(isAvailable, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(start, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(stop, CAPPluginReturnPromise);
)
