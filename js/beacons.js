/* Reyon Bul — Bluetooth (BLE) beacon ile mağaza içi konum
   Tavanda ~11 m arayla pilli beacon'lar; telefon her saniye sinyal güçlerini (RSSI) ölçer.
   1) RSSI yumuşatma (beacon başına üstel ortalama, eski ölçümleri at)
   2) Kat tespiti (en güçlü 3 beacon'un ortalaması en yüksek kat)
   3) RSSI → mesafe (log-uzaklık modeli), tavan yüksekliği düşülür
   4) Ağırlıklı en küçük kareler (Gauss-Newton) ile x,y
   5) Nav.fix(): adım sayar (PDR) ile güven ağırlıklı birleştirme
   Veri kaynakları:
   - Native uygulama: window.dispatchEvent(new CustomEvent("reyonbul:beacons", { detail: [{ id, rssi }] }))
   - Android Chrome (deneysel): navigator.bluetooth.requestLEScan, beacon adı "RB-<kat>-<no>"
   - Simülasyon: scanAt(gerçekKonum) gürültülü ölçüm üretir */
(function () {
  "use strict";
  const L = window.Layout;
  const M = L.M_PER_PX;
  const CFG = {
    tx: -59,          // 1 m'deki RSSI (dBm), beacon kalibrasyonu
    n: 2.2,           // yol kaybı üssü (mağaza içi, insan ve kıyafet)
    height: 2.6,      // tavan beacon'ı ile telefon arası dikey mesafe (m)
    floorLoss: 16,    // kat döşemesi zayıflatması (dB)
    noise: 3.5,       // ölçüm gürültüsü std (dB)
    minRssi: -96,
    maxAge: 4000,     // ms
    alpha: 0.35       // yumuşatma
  };

  // ---------------------------------------------------------------- Yerleşim planı
  // Her katta 5×3 ızgara (≈11×12 m); merdiven boşluğuna denk geleni kaydır.
  const BEACONS = [];
  window.STORE.floors.forEach((f) => {
    const cols = 5, rows = 3;
    let k = 1;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      let x = (c + 0.5) * L.W / cols, y = (r + 0.5) * L.H / rows;
      const s = L.STAIRS.rect;
      if (s && x > s.x && x < s.x + s.w && y > s.y && y < s.y + s.h) x = s.x - 12;
      BEACONS.push({ id: `RB-${f.id}-${String(k++).padStart(2, "0")}`, floor: f.id, x: Math.round(x), y: Math.round(y) });
    }
  });
  const byId = Object.fromEntries(BEACONS.map((b) => [b.id, b]));

  // ---------------------------------------------------------------- Model
  const rssiAt = (d) => CFG.tx - 10 * CFG.n * Math.log10(Math.max(0.3, d));
  const distOf = (rssi) => Math.pow(10, (CFG.tx - rssi) / (10 * CFG.n));
  function gauss() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  // Gerçek konumda bir tarama (simülasyon / test)
  function scanAt(p, noise = CFG.noise) {
    const out = [];
    BEACONS.forEach((b) => {
      const r = Math.hypot(b.x - p.x, b.y - p.y) * M;
      const d = Math.hypot(r, CFG.height + (b.floor !== p.floor ? 4.5 : 0));
      let rssi = rssiAt(d) + gauss() * noise - (b.floor !== p.floor ? CFG.floorLoss : 0);
      if (Math.random() < 0.08) rssi -= 6 + Math.random() * 8;   // ara sıra insan/askı gölgesi
      if (rssi >= CFG.minRssi) out.push({ id: b.id, rssi: Math.round(rssi) });
    });
    return out;
  }

  // ---------------------------------------------------------------- Durum + kestirim
  const seen = {};   // id → { rssi (yumuşatılmış), at }
  let last = null, listeners = new Set(), count = 0;

  function feed(readings, now = Date.now()) {
    readings.forEach(({ id, rssi }) => {
      if (!byId[id] || !(rssi > CFG.minRssi - 10)) return;
      const s = seen[id];
      seen[id] = s && now - s.at < CFG.maxAge ? { rssi: s.rssi + CFG.alpha * (rssi - s.rssi), at: now } : { rssi, at: now };
    });
    const est = estimate(now);
    if (est) {
      last = est; count++;
      if (window.Nav && window.Nav.fix) window.Nav.fix(est, est.acc, "ble");
      listeners.forEach((fn) => fn(est));
    }
    return est;
  }

  function estimate(now = Date.now(), table = seen) {
    const live = Object.entries(table).filter(([, s]) => now - s.at < CFG.maxAge).map(([id, s]) => ({ b: byId[id], rssi: s.rssi }));
    if (live.length < 2) return null;
    // Kat: her katın en güçlü 3 ölçümünün ortalaması
    const floors = {};
    live.forEach((m) => (floors[m.b.floor] = floors[m.b.floor] || []).push(m.rssi));
    let floor = null, bestF = -Infinity;
    Object.entries(floors).forEach(([f, arr]) => {
      const top = arr.sort((a, b) => b - a).slice(0, 3);
      const avg = top.reduce((a, b) => a + b, 0) / top.length - (top.length < 2 ? 6 : 0);
      if (avg > bestF) { bestF = avg; floor = +f; }
    });
    const ms = live.filter((m) => m.b.floor === floor).sort((a, b) => b.rssi - a.rssi).slice(0, 6);
    if (ms.length < 2) return null;
    // Yatay mesafeler (px) ve ağırlıklar (yakın = güvenilir)
    const obs = ms.map((m) => {
      const d = distOf(m.rssi);
      const r = Math.sqrt(Math.max(0.25, d * d - CFG.height * CFG.height)) / M;
      return { x: m.b.x, y: m.b.y, r, w: 1 / Math.max(1, d * d) };
    });
    // Başlangıç: ağırlıklı ağırlık merkezi
    let W = 0, x = 0, y = 0;
    obs.forEach((o) => { W += o.w; x += o.x * o.w; y += o.y * o.w; });
    x /= W; y /= W;
    // Gauss-Newton
    for (let it = 0; it < 10; it++) {
      let a11 = 0, a12 = 0, a22 = 0, b1 = 0, b2 = 0;
      obs.forEach((o) => {
        const dx = x - o.x, dy = y - o.y, dist = Math.max(1, Math.hypot(dx, dy));
        const res = dist - o.r, jx = dx / dist, jy = dy / dist;
        a11 += o.w * jx * jx; a12 += o.w * jx * jy; a22 += o.w * jy * jy;
        b1 += o.w * jx * res; b2 += o.w * jy * res;
      });
      const det = a11 * a22 - a12 * a12;
      if (Math.abs(det) < 1e-9) break;
      const sx = (a22 * b1 - a12 * b2) / det, sy = (a11 * b2 - a12 * b1) / det;
      const lim = 40;   // px; büyük sıçramaları sınırla
      x -= Math.max(-lim, Math.min(lim, sx)); y -= Math.max(-lim, Math.min(lim, sy));
      if (Math.hypot(sx, sy) < 0.5) break;
    }
    x = Math.min(L.W - 6, Math.max(6, x)); y = Math.min(L.H - 6, Math.max(6, y));
    // Güven: ağırlıklı artık hata + yakın beacon mesafesi
    let rss = 0;
    obs.forEach((o) => { const e = Math.hypot(x - o.x, y - o.y) - o.r; rss += o.w * e * e; });
    const resid = Math.sqrt(rss / W) * M;
    const acc = Math.max(1.2, Math.min(8, 0.9 + 0.35 * resid + 0.12 * Math.min(...obs.map((o) => o.r * M))));
    return { floor, x, y, acc, n: ms.length };
  }

  // ---------------------------------------------------------------- Gerçek tarayıcı / native köprü
  window.addEventListener("reyonbul:beacons", (e) => { if (Array.isArray(e.detail)) feed(e.detail); });
  let webScan = null;
  async function startWebScan() {
    if (!navigator.bluetooth || !navigator.bluetooth.requestLEScan) return "unsupported";
    try {
      webScan = await navigator.bluetooth.requestLEScan({ acceptAllAdvertisements: true, keepRepeatedDevices: true });
      navigator.bluetooth.addEventListener("advertisementreceived", (ev) => {
        const name = ev.device && ev.device.name;
        if (name && byId[name] && ev.rssi != null) feed([{ id: name, rssi: ev.rssi }]);
      });
      return "on";
    } catch (_) { return "denied"; }
  }
  function stopWebScan() { try { webScan && webScan.stop(); } catch (_) {} webScan = null; }

  // ---------------------------------------------------------------- Doğruluk testi (personel aracı)
  // Mağazada rastgele yürünebilir noktalarda, 3 saniyelik yumuşatılmış ölçümle hata dağılımı
  function benchmark(samples = 300) {
    const errs = [], floorsOk = [];
    let guard = 0;
    while (errs.length < samples && guard++ < samples * 20) {
      const f = window.STORE.floors[Math.floor(Math.random() * window.STORE.floors.length)].id;
      const p = { floor: f, x: 10 + Math.random() * (L.W - 20), y: 10 + Math.random() * (L.H - 20) };
      if (window.Nav && !window.Nav.free(f, p.x, p.y)) continue;
      const table = {};
      let t = 0;
      for (let k = 0; k < 3; k++) {
        t += 1000;
        scanAt(p).forEach(({ id, rssi }) => { const s = table[id]; table[id] = s ? { rssi: s.rssi + CFG.alpha * (rssi - s.rssi), at: t } : { rssi, at: t }; });
      }
      const e = estimate(t, table);
      if (!e) continue;
      floorsOk.push(e.floor === f);
      if (e.floor === f) errs.push(Math.hypot(e.x - p.x, e.y - p.y) * M);
    }
    errs.sort((a, b) => a - b);
    const q = (v) => errs[Math.min(errs.length - 1, Math.floor(errs.length * v))];
    return {
      n: errs.length, median: q(0.5), p90: q(0.9), mean: errs.reduce((a, b) => a + b, 0) / errs.length,
      floor: floorsOk.filter(Boolean).length / floorsOk.length, beacons: BEACONS.length
    };
  }

  window.Beacons = {
    list: BEACONS, byId, cfg: CFG,
    feed, estimate, scanAt, benchmark, startWebScan, stopWebScan,
    reset() { Object.keys(seen).forEach((k) => delete seen[k]); last = null; },
    last: () => last, count: () => count,
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); }
  };
})();
