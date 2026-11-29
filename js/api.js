// Sunucu bağlantısı (isteğe bağlı). Sunucu varsa raf değişiklikleri ve "Bulamadım" bildirimleri
// tüm telefonlarda canlı paylaşılır; yoksa uygulama sessizce yalnızca yerel (localStorage) çalışır.
//
// Sunucu adresi önceliği: ?api=https://sunucu  >  localStorage['reyonbul.api']  >  init({ base })  >  aynı köken.
// ?api=... bir kez açılınca localStorage'a yazılır; ?api=off yerel moda zorlar ve kaydı siler.
//
// Kullanım:
//   Api.onChange(({ moves, log, reports, rev }) => { ... });   // uzak durum geldikçe
//   Api.onMode((mode) => { ... });                               // "online" | "local" | "reconnecting"
//   await Api.init();
//   const r = await Api.pushMove({ sku, zone, shelf, src });   // r.local → eski yerel davranışa devam et
//
// Gönderim fonksiyonları asla reddedilmez (reject); her zaman bir sonuç nesnesi döner:
//   { local: true }                  yerel mod — çağıran localStorage'a kendisi yazar
//   { ok: true, ... }                sunucu kabul etti (yeni durum ayrıca onChange ile gelir)
//   { queued: true }                 ağ yok; reyonbul.outbox'a alındı, bağlantı gelince gönderilir
//   { ok: false, status, error }     sunucu reddetti (ör. 401 hatalı PIN, 400 geçersiz raf)
(() => {
  "use strict";

  const LS_API = "reyonbul.api";
  const LS_OUTBOX = "reyonbul.outbox";
  const SS_PIN = "reyonbul.pin";
  const PROBE_MS = 1500;
  const REQ_MS = 8000;
  const OUTBOX_MAX = 100;
  const TRACK_EVERY_MS = 10000;
  const TRACK_BATCH = 20;
  const TRACK_MAX = 200;
  const RETRY_PROBE_MS = 30000;

  let base = "";
  let explicit = false;          // adres kullanıcı/kod tarafından açıkça verildiyse yerel modda da ara ara yeniden dene
  let mode = "local";
  let ready = null;              // init() sözü (promise)
  let decided = false;           // ilk yoklama bitti mi (track tamponu için)
  let es = null;
  let pollTimer = 0, probeTimer = 0, trackTimer = 0;
  let lastState = null;
  let flushing = false;
  let trackBuf = [];
  const changeFns = new Set();
  const modeFns = new Set();

  // ---- Küçük yardımcılar (depolama erişimi gizli sekmede hata verebilir)
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (_) {} };
  const ssGet = (k) => { try { return sessionStorage.getItem(k); } catch (_) { return null; } };
  const ssSet = (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (_) {} };
  const trimBase = (b) => String(b || "").trim().replace(/\/+$/, "");
  const nonce = () => Math.random().toString(36).slice(2, 10);

  function setMode(m) {
    if (m === mode) return;
    mode = m;
    modeFns.forEach((fn) => { try { fn(m); } catch (e) { console.error(e); } });
  }
  function emit(st) {
    if (!st || typeof st !== "object") return;
    if (lastState && typeof st.rev === "number" && typeof lastState.rev === "number" && st.rev < lastState.rev && mode === "online") return;
    lastState = { moves: st.moves || {}, log: st.log || [], reports: st.reports || [], rev: st.rev };
    changeFns.forEach((fn) => { try { fn(lastState); } catch (e) { console.error(e); } });
  }

  function resolveBase(opts) {
    let q = null;
    try { q = new URLSearchParams(location.search).get("api"); } catch (_) {}
    if (q != null) {
      if (q === "" || q === "off" || q === "0") { lsSet(LS_API, null); return { base: "", off: true }; }
      lsSet(LS_API, trimBase(q));
      return { base: trimBase(q), explicit: true };
    }
    const saved = lsGet(LS_API);
    if (saved) return { base: trimBase(saved), explicit: true };
    if (opts && opts.base) return { base: trimBase(opts.base), explicit: true };
    // file:// ile açıldıysa aynı köken yoktur
    if (!/^https?:$/.test(location.protocol)) return { base: "", off: true };
    // Aynı köken yalnızca sunucu kendini <meta name="reyonbul-api"> ile tanıtırsa denenir
    // (statik barındırmada gereksiz /api/health isteği ve konsol hatası olmasın)
    const meta = document.querySelector('meta[name="reyonbul-api"]');
    if (meta) return { base: trimBase(meta.content && meta.content !== "same-origin" ? meta.content : location.origin), explicit: false };
    return { base: "", off: true };
  }

  // Zaman aşımlı fetch; JSON döner, hata durumunda { status } ile fırlatır
  async function request(path, { method = "GET", body, staff = false, timeout = REQ_MS } = {}) {
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), timeout) : 0;
    const headers = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (staff) { const pin = ssGet(SS_PIN); if (pin) headers["X-Staff-Pin"] = pin; }
    try {
      const r = await fetch(base + path, {
        method, headers, cache: "no-store", credentials: "omit", mode: "cors",
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: ctl ? ctl.signal : undefined
      });
      let data = null;
      try { data = await r.json(); } catch (_) {}
      if (!r.ok) { const e = new Error((data && data.error) || `HTTP ${r.status}`); e.status = r.status; throw e; }
      return data || {};
    } finally { if (t) clearTimeout(t); }
  }

  // Sunucu var mı? n (nonce) yankısı, service worker önbelleğinden gelen eski yanıtı eler.
  async function probe() {
    if (!base) return false;
    try {
      const n = nonce();
      const h = await request(`/api/health?n=${n}`, { timeout: PROBE_MS });
      return !!(h && h.ok === true && (h.n === undefined || h.n === n));
    } catch (_) { return false; }
  }

  async function goOnline() {
    clearTimeout(probeTimer);
    setMode("online");
    try { emit(await request(`/api/state?n=${nonce()}`)); } catch (_) {}
    openStream();
    flushOutbox();
    scheduleTrack();
  }
  function goLocal() {
    setMode("local");
    trackBuf = [];
    if (explicit) { clearTimeout(probeTimer); probeTimer = setTimeout(retryProbe, RETRY_PROBE_MS); }
  }
  async function retryProbe() {
    if (mode !== "local") return;
    if (await probe()) goOnline(); else goLocal();
  }

  function openStream() {
    if (es) { try { es.close(); } catch (_) {} es = null; }
    clearInterval(pollTimer);
    if (typeof EventSource !== "function") {
      // EventSource yoksa 15 sn'de bir yokla
      pollTimer = setInterval(async () => {
        try { emit(await request(`/api/state?n=${nonce()}`)); setMode("online"); flushOutbox(); }
        catch (_) { setMode("reconnecting"); }
      }, 15000);
      return;
    }
    es = new EventSource(`${base}/api/stream`);
    es.addEventListener("state", (ev) => {
      try { emit(JSON.parse(ev.data)); } catch (_) {}
    });
    es.onopen = () => { setMode("online"); flushOutbox(); };
    // EventSource kendisi yeniden bağlanır; kapandıysa (CLOSED) biz yeniden açarız
    es.onerror = () => {
      setMode("reconnecting");
      if (es && es.readyState === 2) setTimeout(() => { if (mode !== "local") openStream(); }, 5000);
    };
  }

  // ---- Giden kutusu: ağ hatasında kaybolmasın diye localStorage'da bekler.
  // PIN güvenlik için kutuya yazılmaz; gönderirken oturumdaki PIN kullanılır.
  const readOutbox = () => { try { const a = JSON.parse(lsGet(LS_OUTBOX) || "[]"); return Array.isArray(a) ? a : []; } catch (_) { return []; } };
  const writeOutbox = (a) => lsSet(LS_OUTBOX, a.length ? JSON.stringify(a.slice(-OUTBOX_MAX)) : null);
  function enqueue(path, body, staff) {
    const a = readOutbox(); a.push({ path, body, staff: !!staff, at: Date.now() }); writeOutbox(a);
  }
  async function flushOutbox() {
    if (flushing || mode === "local") return;
    flushing = true;
    try {
      let a = readOutbox();
      while (a.length) {
        const it = a[0];
        try { await request(it.path, { method: "POST", body: it.body, staff: it.staff }); }
        catch (e) {
          // 4xx (geçersiz/yetkisiz) kalıcıdır: at. 429/5xx/ağ hatası: sonra yeniden dene.
          if (!(e.status >= 400 && e.status < 500 && e.status !== 429)) break;
          console.warn("Api: giden kutusundaki istek reddedildi", it.path, e.message);
        }
        a = readOutbox(); a.shift(); writeOutbox(a);
      }
    } finally { flushing = false; }
  }

  async function post(path, body, staff) {
    if (ready) { try { await ready; } catch (_) {} }
    if (mode === "local") return { local: true };
    try {
      const r = await request(path, { method: "POST", body, staff });
      return Object.assign({ ok: true }, r);
    } catch (e) {
      if (e.status >= 400 && e.status < 500 && e.status !== 429) return { ok: false, status: e.status, error: e.message };
      enqueue(path, body, staff);
      if (mode === "online") setMode("reconnecting");
      return { queued: true };
    }
  }

  // ---- Anonim kullanım olayları: toplu gönderim, asla hata fırlatmaz
  function scheduleTrack() {
    clearTimeout(trackTimer); trackTimer = 0;
    if (trackBuf.length && mode !== "local") trackTimer = setTimeout(() => sendTrack(false), TRACK_EVERY_MS);
  }
  function sendTrack(beacon) {
    try {
      clearTimeout(trackTimer); trackTimer = 0;
      if (mode === "local" || !base || !trackBuf.length) return;
      const events = trackBuf.splice(0, 100);
      const body = JSON.stringify({ events });
      // text/plain: sendBeacon başka kökene ön kontrolsüz (preflight) gidebilsin; sunucu JSON olarak çözer
      if (beacon && navigator.sendBeacon) {
        if (navigator.sendBeacon(`${base}/api/events`, new Blob([body], { type: "text/plain" }))) return;
      }
      fetch(`${base}/api/events`, { method: "POST", body, keepalive: true, credentials: "omit", headers: { "Content-Type": "text/plain" } }).catch(() => {});
      if (trackBuf.length) scheduleTrack();
    } catch (_) {}
  }
  try {
    addEventListener("pagehide", () => sendTrack(true));
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") sendTrack(true); });
    addEventListener("online", () => { if (mode === "reconnecting") flushOutbox(); else if (mode === "local" && explicit) retryProbe(); });
  } catch (_) {}

  const Api = {
    // Sunucuyu yokla; varsa "online", yoksa "local". Tekrar çağrılırsa aynı sözü döner.
    init(opts) {
      if (ready) return ready;
      ready = (async () => {
        const r = resolveBase(opts || {});
        base = r.base; explicit = !!r.explicit;
        if (!r.off && await probe()) await goOnline(); else goLocal();
        decided = true;
        return mode;
      })().catch(() => { decided = true; goLocal(); return mode; });
      return ready;
    },
    mode: () => mode,
    base: () => base,
    state: () => lastState,
    // Uzak durum her geldiğinde fn({ moves, log, reports, rev }); abonelikten çıkmak için dönen fonksiyonu çağır
    onChange(fn) {
      if (typeof fn !== "function") return () => {};
      changeFns.add(fn);
      if (lastState) setTimeout(() => { if (changeFns.has(fn)) { try { fn(lastState); } catch (e) { console.error(e); } } }, 0);
      return () => changeFns.delete(fn);
    },
    onMode(fn) {
      if (typeof fn !== "function") return () => {};
      modeFns.add(fn);
      return () => modeFns.delete(fn);
    },
    // Personel PIN'i yalnızca bu sekmenin oturumunda tutulur; null/"" siler
    setStaffPin(pin) { ssSet(SS_PIN, pin ? String(pin) : null); },
    hasStaffPin: () => !!ssGet(SS_PIN),
    pushMove({ sku, zone, shelf, src } = {}) {
      return post("/api/moves", { sku: String(sku), zone, shelf, src }, true);
    },
    pushReport({ sku, zone, shelf } = {}) {
      return post("/api/reports", { sku: String(sku), zone, shelf }, false);
    },
    resolveReport(id) {
      return post(`/api/reports/${encodeURIComponent(id)}/resolve`, {}, true);
    },
    // Yalnızca müdür PIN'i ile: sunucudaki raf değişikliklerini ve bildirimleri örnek veriye döndürür
    resetAll() { return post("/api/reset", {}, true); },
    track(type, data) {
      try {
        if (decided && mode === "local") return;
        if (typeof type !== "string" || !type) return;
        trackBuf.push({ type: type.slice(0, 40), data: data === undefined ? null : data, at: Date.now() });
        if (trackBuf.length > TRACK_MAX) trackBuf.splice(0, trackBuf.length - TRACK_MAX);
        if (!decided) return;                  // yoklama bitince gönderilir ya da atılır
        if (trackBuf.length >= TRACK_BATCH) sendTrack(false); else if (!trackTimer) scheduleTrack();
      } catch (_) {}
    }
  };

  window.Api = Api;
})();
