#!/usr/bin/env node
// Reyon Bul — bağımlılıksız arka uç (Node >= 18, yalnızca yerleşik modüller).
// Görevleri:
//   1) Uygulamayı depo kökünden statik olarak sunar (index.html, js/, css/ ...).
//   2) Raf değişikliklerini (moves/log) ve "Bulamadım" bildirimlerini JSON dosyasında tutar.
//   3) Her değişikliği /api/stream (Server-Sent Events) ile bağlı tüm telefonlara canlı yayınlar.
//   4) Anonim kullanım olaylarını server/data/events.ndjson dosyasına ekler.
// Çalıştırma: node server/server.js   (PORT ortam değişkeni, varsayılan 8787)
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const url = require("url");
const crypto = require("crypto");
const vm = require("vm");

const VERSION = "1.0.0";
const PORT = Number(process.env.PORT) || 8787;
const HOST = process.env.HOST || "0.0.0.0";
// Ters vekil (nginx, Render, Fly...) arkasındaysa gerçek istemci IP'si için TRUST_PROXY=1
const TRUST_PROXY = process.env.TRUST_PROXY === "1";

const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const EVENTS_FILE = path.join(DATA_DIR, "events.ndjson");
const EVENTS_MAX_BYTES = 5 * 1024 * 1024;   // ~5 MB'ı geçince events.1.ndjson'a döndürülür
const BODY_LIMIT = 32 * 1024;               // istek gövdesi en fazla 32 KB
const RATE_LIMIT = 60;                      // IP başına dakikada en fazla 60 POST
const LOG_KEEP = 200;                       // raf değişikliği günlüğünde tutulan kayıt
const REPORTS_KEEP = 200;                   // tutulan "Bulamadım" bildirimi
const HEARTBEAT_MS = 25000;

// ---- Uygulama verisini (js/data.js, js/synth.js) tarayıcıdaki gibi bir `window` ile yükle
function loadBrowserScript(rel) {
  const ctx = { window: {} };
  try {
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), "utf8"), ctx, { filename: rel, timeout: 2000 });
  } catch (e) {
    console.warn(`[uyarı] ${rel} okunamadı: ${e.message}`);
  }
  return ctx.window;
}
const DATA = loadBrowserScript("js/data.js");
const SYNTH = (loadBrowserScript("js/synth.js").SYNTH) || {};
const SHELVES = DATA.SHELVES || {};
const PRODUCTS = new Map((DATA.PRODUCTS || []).map((p) => [String(p.sku), p]));
const STAFF = Array.isArray(SYNTH.staff) ? SYNTH.staff : [];
// Yönetici: rol adında "Müdür" geçen personel (Mağaza Müdürü, Müdür Yardımcısı)
const isManager = (s) => !!s && /müdür/i.test(String(s.role || ""));
// Reyon kimliği hem SHELVES'te hem STORE kat planında bulunmalı
const ZONES = new Set();
for (const f of (DATA.STORE && DATA.STORE.floors) || []) for (const z of f.zones || []) ZONES.add(z.id);
const shelfExists = (zone, shelf) =>
  ZONES.has(zone) && Array.isArray(SHELVES[zone]) && SHELVES[zone].includes(shelf);

// ---- JSON dosya veritabanı
function seedReports() {
  return (Array.isArray(SYNTH.reports) ? SYNTH.reports : []).map((r) => ({
    id: crypto.randomUUID(),
    at: r.at, sku: String(r.sku), zone: r.zone, shelf: r.shelf,
    done: !!r.done, by: r.by || "müşteri"
  }));
}
function freshDb() {
  return { version: 1, rev: 1, moves: {}, log: [], reports: seedReports(), createdAt: Date.now() };
}
function loadDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  try {
    const db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    db.moves = db.moves && typeof db.moves === "object" ? db.moves : {};
    db.log = Array.isArray(db.log) ? db.log : [];
    db.reports = Array.isArray(db.reports) ? db.reports : [];
    for (const r of db.reports) if (!r.id) r.id = crypto.randomUUID();
    db.rev = Number(db.rev) || 1;
    return db;
  } catch (e) {
    if (e.code !== "ENOENT") {
      // Bozuk dosyayı silmeyelim: kenara al, temiz başla
      const bad = `${DB_FILE}.bad-${Date.now()}`;
      try { fs.renameSync(DB_FILE, bad); } catch (_) {}
      console.warn(`[uyarı] db.json okunamadı (${e.message}); ${path.basename(bad)} olarak saklandı.`);
    }
    const db = freshDb();
    saveDb(db);
    console.log(`[db] yeni veritabanı oluşturuldu, ${db.reports.length} örnek bildirim eklendi`);
    return db;
  }
}
// Atomik yazma: önce geçici dosya, sonra rename (yarım yazılmış dosya kalmaz)
function saveDb(d) {
  const tmp = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(d));
  fs.renameSync(tmp, DB_FILE);
}
let db = loadDb();

const publicState = () => ({ moves: db.moves, log: db.log, reports: db.reports, rev: db.rev });
function commit() {
  db.rev += 1;
  db.updatedAt = Date.now();
  saveDb(db);
  broadcast("state", publicState());
}

// ---- Canlı yayın (SSE)
const clients = new Set();
function sseSend(res, event, data) {
  try { res.write(`event: ${event}\nid: ${db.rev}\ndata: ${JSON.stringify(data)}\n\n`); } catch (_) {}
}
function broadcast(event, data) { for (const res of clients) sseSend(res, event, data); }
setInterval(() => { for (const res of clients) { try { res.write(`: kalp atışı ${Date.now()}\n\n`); } catch (_) {} } }, HEARTBEAT_MS).unref();

// ---- Olay günlüğü (anonim kullanım istatistiği)
function appendEvents(lines) {
  try {
    const st = fs.statSync(EVENTS_FILE);
    if (st.size > EVENTS_MAX_BYTES) fs.renameSync(EVENTS_FILE, EVENTS_FILE.replace(/\.ndjson$/, ".1.ndjson"));
  } catch (_) {}
  fs.appendFileSync(EVENTS_FILE, lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
}
function eventsSummary() {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const from = start.getTime();
  const counts = {}; let total = 0;
  for (const f of [EVENTS_FILE.replace(/\.ndjson$/, ".1.ndjson"), EVENTS_FILE]) {
    let txt; try { txt = fs.readFileSync(f, "utf8"); } catch (_) { continue; }
    for (const line of txt.split("\n")) {
      if (!line) continue;
      let ev; try { ev = JSON.parse(line); } catch (_) { continue; }
      if (!(ev.at >= from)) continue;
      counts[ev.type] = (counts[ev.type] || 0) + 1; total++;
    }
  }
  return { date: start.toISOString().slice(0, 10), since: from, total, counts };
}

// ---- Yardımcılar
const clientIp = (req) => {
  if (TRUST_PROXY && req.headers["x-forwarded-for"]) return String(req.headers["x-forwarded-for"]).split(",")[0].trim();
  return req.socket.remoteAddress || "?";
};
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Staff-Pin",
  "Access-Control-Max-Age": "600"
};
function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Content-Length": Buffer.byteLength(body) });
  res.end(body);
}
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };

function readBody(req) {
  return new Promise((resolve, reject) => {
    const len = Number(req.headers["content-length"] || 0);
    if (len > BODY_LIMIT) return reject(new HttpError(413, "İstek gövdesi çok büyük (en fazla 32 KB)"));
    const chunks = []; let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > BODY_LIMIT) { reject(new HttpError(413, "İstek gövdesi çok büyük (en fazla 32 KB)")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      const txt = Buffer.concat(chunks).toString("utf8").trim();
      if (!txt) return resolve({});
      // sendBeacon text/plain gönderir; içerik türüne bakmadan JSON olarak çözülür
      try { resolve(JSON.parse(txt)); } catch (_) { reject(new HttpError(400, "Geçersiz JSON")); }
    });
    req.on("error", reject);
  });
}

// Basit hız sınırı: IP başına sabit 1 dakikalık pencere
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  let h = hits.get(ip);
  if (!h || now - h.start > 60000) { h = { start: now, n: 0 }; hits.set(ip, h); }
  h.n += 1;
  return h.n > RATE_LIMIT;
}
setInterval(() => { const now = Date.now(); for (const [ip, h] of hits) if (now - h.start > 60000) hits.delete(ip); }, 60000).unref();

function staffFromPin(req) {
  const pin = String(req.headers["x-staff-pin"] || "");
  if (!pin) return null;
  const s = STAFF.find((x) => String(x.pin) === pin);
  return s || null;
}
function requireStaff(req, managerOnly) {
  const s = staffFromPin(req);
  if (!s) fail(401, "Personel PIN'i gerekli veya hatalı (X-Staff-Pin)");
  if (managerOnly && !isManager(s)) fail(403, "Bu işlem için mağaza müdürü PIN'i gerekli");
  return s;
}
const str = (v, max = 64) => (typeof v === "string" || typeof v === "number") ? String(v).trim().slice(0, max) : "";
const locOf = (sku) => {
  const m = db.moves[sku]; if (m) return `${m.zone}/${m.shelf}`;
  const p = PRODUCTS.get(sku); return p ? `${p.zone}/${p.shelf}` : "?";
};

// ---- API yönlendirme
async function handleApi(req, res, pathname, query) {
  const method = req.method;
  if (method === "POST" && rateLimited(clientIp(req))) {
    res.setHeader("Retry-After", "60");
    fail(429, "Çok fazla istek; bir dakika sonra tekrar deneyin");
  }

  if (method === "GET" && pathname === "/api/health") {
    // n: istemcinin gönderdiği tek kullanımlık değer — önbellekten (service worker) gelen eski yanıtı ayırt etmek için
    return sendJson(res, 200, { ok: true, version: VERSION, time: Date.now(), rev: db.rev, n: str(query.n) || undefined });
  }
  if (method === "GET" && pathname === "/api/state") return sendJson(res, 200, publicState());

  if (method === "GET" && pathname === "/api/stream") {
    res.writeHead(200, {
      ...CORS,
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no"
    });
    res.write("retry: 3000\n\n");
    sseSend(res, "state", publicState());
    clients.add(res);
    req.on("close", () => clients.delete(res));
    return;
  }

  if (method === "GET" && pathname === "/api/events/summary") return sendJson(res, 200, eventsSummary());

  if (method !== "POST") fail(pathname.startsWith("/api/") && ROUTES_POST.has(pathname) ? 405 : 404, "Bulunamadı");

  if (pathname === "/api/moves") {
    const staff = requireStaff(req, false);
    const b = await readBody(req);
    const sku = str(b.sku), zone = str(b.zone), shelf = str(b.shelf);
    if (!PRODUCTS.has(sku)) fail(400, `Bilinmeyen ürün: ${sku || "(boş)"}`);
    if (!shelfExists(zone, shelf)) fail(400, `Geçersiz reyon/raf: ${zone}/${shelf}`);
    const at = Date.now();
    const src = str(b.src, 80) || "Personel";
    const from = locOf(sku), to = `${zone}/${shelf}`;
    db.moves[sku] = { zone, shelf, at, src, by: staff.id };
    db.log.unshift({ at, sku, from, to, src, by: staff.id });
    db.log = db.log.slice(0, LOG_KEEP);
    commit();
    return sendJson(res, 200, { ok: true, move: db.moves[sku], rev: db.rev });
  }

  if (pathname === "/api/reports") {
    const b = await readBody(req);
    const sku = str(b.sku);
    if (!PRODUCTS.has(sku)) fail(400, `Bilinmeyen ürün: ${sku || "(boş)"}`);
    let zone = str(b.zone), shelf = str(b.shelf);
    if (!shelfExists(zone, shelf)) { const [z, s] = locOf(sku).split("/"); zone = z; shelf = s; }
    const report = { id: crypto.randomUUID(), at: Date.now(), sku, zone, shelf, done: false, by: "müşteri" };
    db.reports.unshift(report);
    db.reports = db.reports.slice(0, REPORTS_KEEP);
    commit();
    return sendJson(res, 201, { ok: true, report, rev: db.rev });
  }

  const m = /^\/api\/reports\/([^/]+)\/resolve$/.exec(pathname);
  if (m) {
    const staff = requireStaff(req, false);
    const id = decodeURIComponent(m[1]);
    // id (UUID) ya da geriye dönük uyumluluk için liste sırası (0, 1, 2 ...)
    const r = db.reports.find((x) => x.id === id) || (/^\d+$/.test(id) ? db.reports[+id] : undefined);
    if (!r) fail(404, "Bildirim bulunamadı");
    if (!r.done) { r.done = true; r.doneAt = Date.now(); r.doneBy = staff.id; commit(); }
    return sendJson(res, 200, { ok: true, report: r, rev: db.rev });
  }

  if (pathname === "/api/reset") {
    const staff = requireStaff(req, true);
    const rev = db.rev;
    db = freshDb();
    db.rev = rev;           // rev geri gitmesin; istemciler yeni durumu tanısın
    commit();
    console.log(`[db] sıfırlandı (${staff.id})`);
    return sendJson(res, 200, { ok: true, rev: db.rev });
  }

  if (pathname === "/api/events") {
    const b = await readBody(req);
    const list = Array.isArray(b) ? b : Array.isArray(b.events) ? b.events : [b];
    const now = Date.now();
    const lines = [];
    for (const e of list.slice(0, 100)) {
      if (!e || typeof e !== "object") continue;
      const type = str(e.type, 40);
      if (!/^[\w.:-]+$/.test(type)) continue;
      const at = Number(e.at);
      lines.push({ at: at > now - 86400000 && at <= now + 60000 ? at : now, type, data: e.data === undefined ? null : e.data });
    }
    if (lines.length) appendEvents(lines);
    return sendJson(res, 202, { ok: true, accepted: lines.length });
  }

  fail(404, "Bulunamadı");
}
const ROUTES_POST = new Set(["/api/moves", "/api/reports", "/api/reset", "/api/events"]);

// ---- Statik dosyalar
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
  ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8", ".md": "text/plain; charset=utf-8",
  ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".woff2": "font/woff2", ".map": "application/json"
};
const NO_CACHE = new Set([".html", ".js", ".mjs", ".css", ".webmanifest", ".json"]);

function serveStatic(req, res, pathname) {
  if (req.method !== "GET" && req.method !== "HEAD") fail(405, "Yalnızca GET");
  let rel;
  try { rel = decodeURIComponent(pathname); } catch (_) { fail(400, "Geçersiz adres"); }
  if (rel.includes("\0")) fail(400, "Geçersiz adres");
  const parts = rel.split(/[\\/]+/).filter(Boolean);
  // "..", gizli dosyalar (.git, .gitignore) ve sunucu klasörü (veritabanı) dışarı açılmaz
  if (parts.some((p) => p === ".." || p.startsWith("."))) fail(403, "Erişim engellendi");
  if (parts[0] === "server" || parts[0] === "tools" || parts[0] === "node_modules") fail(404, "Bulunamadı");
  let file = path.resolve(ROOT, ...parts);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) fail(403, "Erişim engellendi");

  fs.stat(file, (err, st) => {
    if (!err && st.isDirectory()) { file = path.join(file, "index.html"); return fs.stat(file, (e2, st2) => send(e2, st2)); }
    send(err, st);
  });
  function send(err, st) {
    if (err || !st.isFile()) return sendJson(res, 404, { ok: false, error: "Bulunamadı" });
    const ext = path.extname(file).toLowerCase();
    const headers = {
      "Content-Type": TYPES[ext] || "application/octet-stream",
      "Content-Length": st.size,
      "Last-Modified": st.mtime.toUTCString(),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": NO_CACHE.has(ext) ? "no-cache" : "public, max-age=3600"
    };
    if (ext === ".js" && path.basename(file) === "sw.js") headers["Service-Worker-Allowed"] = "/";
    const ims = req.headers["if-modified-since"];
    if (ims && Math.floor(st.mtimeMs / 1000) <= Math.floor(Date.parse(ims) / 1000)) { res.writeHead(304, headers); return res.end(); }
    if (ext === ".html") {                     // uygulamaya "sunucu burada" bilgisini ekle
      let html = fs.readFileSync(file, "utf8").replace("</head>", '  <meta name="reyonbul-api" content="same-origin" />\n</head>');
      const buf = Buffer.from(html, "utf8");
      headers["Content-Length"] = buf.length; delete headers["Last-Modified"];
      res.writeHead(200, headers);
      return res.end(req.method === "HEAD" ? undefined : buf);
    }
    res.writeHead(200, headers);
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(file).on("error", () => res.destroy()).pipe(res);
  }
}

// ---- Sunucu
const server = http.createServer(async (req, res) => {
  const t0 = Date.now();
  res.on("finish", () => {
    console.log(`${new Date().toISOString()} ${clientIp(req)} ${req.method} ${req.url} ${res.statusCode} ${Date.now() - t0}ms`);
  });
  if (req.url === "/api/stream" || req.url.startsWith("/api/stream?")) {
    console.log(`${new Date().toISOString()} ${clientIp(req)} ${req.method} ${req.url} SSE açıldı (${clients.size + 1} bağlı)`);
  }
  try {
    const { pathname, query } = url.parse(req.url, true);
    if (req.method === "OPTIONS") { res.writeHead(204, CORS); return res.end(); }
    if (pathname === "/api" || pathname.startsWith("/api/")) return await handleApi(req, res, pathname, query);
    serveStatic(req, res, pathname);
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error(e);
    if (!res.headersSent) sendJson(res, status, { ok: false, error: status === 500 ? "Sunucu hatası" : e.message });
    else res.end();
  }
});
server.keepAliveTimeout = 65000;
server.listen(PORT, HOST, () => {
  console.log(`Reyon Bul sunucusu v${VERSION} — http://localhost:${PORT}  (ürün: ${PRODUCTS.size}, reyon: ${ZONES.size}, personel: ${STAFF.length}, veri: ${path.relative(ROOT, DB_FILE)})`);
});
function shutdown() {
  for (const res of clients) { try { res.end(); } catch (_) {} }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
