/* Reyon Bul — native köprü (Capacitor 6, Android + iOS)
   Sadece native uygulamada çalışır; normal tarayıcıda hiçbir şey yapmaz.
   scripts/copy-web.mjs bu dosyayı www/ içine kopyalar ve index.html'de js/app.js'ten önce yükler.

   Ürettiği olaylar (web tarafı dinler):
   - "reyonbul:beacons"  detail: [{ id: "RB-0-07", rssi: -71 }, ...]   ~1 sn'de bir (js/beacons.js dinliyor)
   - "reyonbul:pressure" detail: { hPa, relAltM, t, reset }            ~2 Hz (kat değişimi için, docs/native-uygulama.md)

   BLE eklentisi (@capacitor-community/bluetooth-le) iki yoldan bulunur:
   1) window.capacitorCommunityBluetoothLe.BleClient — eklentinin IIFE paketi (dist/plugin.js) sayfaya eklenmişse
   2) window.Capacitor.Plugins.BluetoothLe — native tarafın her eklenti için enjekte ettiği ham vekil
      (registerPlugin('BluetoothLe') ile aynı native sınıf; bundler olmadan varsayılan yol budur).
   Barometre: window.Capacitor.Plugins.Barometer (native/plugins/barometer içindeki yerel eklenti). */
(function () {
  "use strict";
  var Cap = window.Capacitor;
  if (!Cap || typeof Cap.isNativePlatform !== "function" || !Cap.isNativePlatform()) return;

  var USER = window.ReyonBulNativeConfig || {};
  var CFG = {
    prefix: "RB-",                 // beacon adı öneki (RB-<kat>-<no>)
    idRe: /^RB-\d+-\d{2}$/,        // tam biçim
    windowMs: USER.windowMs || 1000,
    agg: USER.agg || "mean",       // "mean" (dBm ortalaması) | "max" (en güçlü örnek)
    scanMode: 2,                   // Android SCAN_MODE_LOW_LATENCY (ön planda)
    pressureIntervalMs: USER.pressureIntervalMs || 500,
    autoStart: USER.autoStart !== false
  };

  var platform = Cap.getPlatform ? Cap.getPlatform() : "native";
  document.documentElement.classList.add("native", "native-" + platform);

  var api = {
    platform: platform,
    bleState: "idle",              // idle | starting | scanning | stopped | denied | off | unavailable | error
    baroState: "idle",             // idle | on | stopped | unavailable | error
    lastError: null,
    start: start,
    stop: stop
  };
  window.ReyonBulNative = api;

  // ------------------------------------------------------------------ BLE eklentisi
  function rawBle() { return (Cap.Plugins && Cap.Plugins.BluetoothLe) || null; }
  function bleClient() {
    var g = window.capacitorCommunityBluetoothLe;
    return g && g.BleClient ? g.BleClient : null;
  }
  // İki yolu tek arayüzde topla: initialize / requestLEScan(opts, cb) / stopLEScan
  function makeBle() {
    var client = bleClient();
    if (client) {
      return {
        kind: "BleClient",
        initialize: function (o) { return client.initialize(o); },
        isEnabled: function () { return client.isEnabled(); },
        scan: function (o, cb) { return client.requestLEScan(o, cb); },
        stopScan: function () { return client.stopLEScan(); }
      };
    }
    var raw = rawBle();
    if (!raw) return null;
    var listener = null;
    return {
      kind: "Capacitor.Plugins.BluetoothLe",
      initialize: function (o) { return raw.initialize(o); },
      isEnabled: function () { return raw.isEnabled().then(function (r) { return !!(r && r.value); }); },
      scan: function (o, cb) {
        return Promise.resolve(listener && listener.remove())
          .then(function () { return raw.addListener("onScanResult", cb); })   // nesne ya da Promise döner
          .then(function (h) { listener = h; return raw.requestLEScan(o); });
      },
      stopScan: function () {
        var h = listener; listener = null;
        return Promise.resolve(h && h.remove()).then(function () { return raw.stopLEScan(); });
      }
    };
  }

  // ------------------------------------------------------------------ 1 sn pencerede birleştirme
  var win = {};                    // id -> { sum, max, n }
  var flushTimer = null;

  function onScanResult(r) {
    if (!r) return;
    var name = r.localName || (r.device && r.device.name);
    if (!name || name.indexOf(CFG.prefix) !== 0 || !CFG.idRe.test(name)) return;
    var rssi = Number(r.rssi);
    if (!isFinite(rssi) || rssi >= 0 || rssi < -110) return;   // 127 = "yok" (iOS)
    var s = win[name] || (win[name] = { sum: 0, max: -999, n: 0 });
    s.sum += rssi; s.n++; if (rssi > s.max) s.max = rssi;
  }

  function flush() {
    var ids = Object.keys(win);
    if (!ids.length) return;
    var out = ids.map(function (id) {
      var s = win[id];
      return { id: id, rssi: Math.round(CFG.agg === "max" ? s.max : s.sum / s.n) };
    });
    win = {};
    window.dispatchEvent(new CustomEvent("reyonbul:beacons", { detail: out }));
  }

  // ------------------------------------------------------------------ BLE başlat / durdur
  var ble = null, initialized = false, scanning = false, wanted = false, busy = Promise.resolve();

  function setState(s, err) {
    api.bleState = s;
    if (err) api.lastError = String(err && err.message || err);
    window.dispatchEvent(new CustomEvent("reyonbul:native", { detail: { ble: api.bleState, baro: api.baroState, error: api.lastError } }));
  }

  function bleStart() {
    if (scanning) return Promise.resolve();
    ble = ble || makeBle();
    if (!ble) { setState("unavailable", "BluetoothLe eklentisi yok"); return Promise.resolve(); }
    setState("starting");
    return Promise.resolve()
      .then(function () {
        if (initialized) return;
        // Android 12+: BLUETOOTH_SCAN neverForLocation → konum izni istenmez (manifest şablonuna bakın)
        return ble.initialize({ androidNeverForLocation: true }).then(function () { initialized = true; });
      })
      .then(function () { return ble.isEnabled ? ble.isEnabled() : true; })
      .then(function (on) {
        if (!on) { setState("off", "Bluetooth kapalı"); return; }
        if (!wanted) return;
        return ble.scan({ allowDuplicates: true, scanMode: CFG.scanMode }, onScanResult).then(function () {
          scanning = true;
          clearInterval(flushTimer);
          flushTimer = setInterval(flush, CFG.windowMs);
          setState("scanning");
        });
      })
      .catch(function (e) {
        var msg = String(e && e.message || e);
        setState(/permission|denied|izin/i.test(msg) ? "denied" : "error", msg);
      });
  }

  function bleStop() {
    clearInterval(flushTimer); flushTimer = null; win = {};
    if (!scanning || !ble) return Promise.resolve();
    scanning = false;
    return ble.stopScan().catch(function () {}).then(function () { setState("stopped"); });
  }

  // ------------------------------------------------------------------ Barometre
  var baro = (Cap.Plugins && Cap.Plugins.Barometer) || null;
  var baroListener = null, baroOn = false, baroFirst = true;

  function onPressure(d) {
    if (!d || !isFinite(d.hPa)) return;
    window.dispatchEvent(new CustomEvent("reyonbul:pressure", {
      detail: { hPa: Number(d.hPa), relAltM: Number(d.relAltM) || 0, t: d.t || Date.now(), reset: baroFirst }
    }));
    baroFirst = false;
  }

  function baroStart() {
    if (!baro || baroOn) { if (!baro) api.baroState = "unavailable"; return Promise.resolve(); }
    return Promise.resolve(baro.isAvailable ? baro.isAvailable() : { available: true })
      .then(function (r) {
        if (!r || !r.available) { api.baroState = "unavailable"; return; }
        return Promise.resolve(baro.addListener("pressure", onPressure))
          .then(function (h) { baroListener = h; baroFirst = true; return baro.start({ intervalMs: CFG.pressureIntervalMs }); })
          .then(function () { baroOn = true; api.baroState = "on"; });
      })
      .catch(function (e) { api.baroState = "error"; api.lastError = String(e && e.message || e); });
  }

  function baroStop() {
    if (!baro || !baroOn) return Promise.resolve();
    baroOn = false; api.baroState = "stopped";
    var h = baroListener; baroListener = null;
    return Promise.resolve(baro.stop()).catch(function () {})
      .then(function () { return h && h.remove(); }).catch(function () {});
  }

  // ------------------------------------------------------------------ Genel API (sıralı çalıştır)
  function start() {
    wanted = true;
    busy = busy.then(function () { return Promise.all([bleStart(), baroStart()]); });
    return busy;
  }
  function stop() {
    wanted = false;
    busy = busy.then(function () { return Promise.all([bleStop(), baroStop()]); });
    return busy;
  }

  // Arka planda tarama yapma (pil + Android arka plan kısıtları). Kullanıcı stop() dediyse geri açma.
  var userWanted = CFG.autoStart, paused = false;
  api.start = function () { userWanted = true; return start(); };
  api.stop = function () { userWanted = false; return stop(); };
  function pause() { if (!paused) { paused = true; if (wanted) stop(); } }
  function resume() { if (paused) { paused = false; if (userWanted) start(); } }
  document.addEventListener("visibilitychange", function () { document.hidden ? pause() : resume(); });
  document.addEventListener("pause", pause, false);    // iOS: Capacitor belge olayı
  document.addEventListener("resume", resume, false);

  if (CFG.autoStart) {
    var go = function () { if (!document.hidden) start(); else paused = true; };
    if (document.readyState === "complete") go(); else window.addEventListener("load", go);
  }
})();
