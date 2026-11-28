/* Reyon Bul — Mağaza Paneli (dashboard.html)
   Kaynaklar: window.STORE / SHELVES / PRODUCTS (data.js), window.SYNTH (synth.js, sentetik),
   localStorage "reyonbul.reports" + "reyonbul.v1" (bu cihazdaki canlı veri), varsa window.Api (js/api.js).
   Grafikler kütüphanesiz, satır içi SVG. */
(function () {
  "use strict";
  const S = window.SYNTH || {};
  const A = S.analytics || { days: [], hourly: [], hours: [], topQueries: [], zoneHeat: {}, devices: {} };
  const STORE = window.STORE || { floors: [] };
  const PRODUCTS = window.PRODUCTS || [];
  const $ = (id) => document.getElementById(id);
  const NS = "http://www.w3.org/2000/svg";
  const nf = new Intl.NumberFormat("tr-TR");
  const nf1 = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  const pf = new Intl.NumberFormat("tr-TR", { style: "percent", maximumFractionDigits: 1, minimumFractionDigits: 1 });
  const pf0 = new Intl.NumberFormat("tr-TR", { style: "percent", maximumFractionDigits: 0 });
  const fmt = (n) => nf.format(Math.round(n));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
  const pd = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const dShort = (s) => { const d = pd(s); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
  const dLong = (s) => pd(s).toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "short" });
  const CAMPAIGN = "2026-11-24";

  const store = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v ?? fb; } catch (_) { return fb; } };
  const persist = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  const zoneById = {};
  STORE.floors.forEach((f) => f.zones.forEach((z) => { zoneById[z.id] = { ...z, floor: f.id, floorName: f.name }; }));
  const bySku = {};
  PRODUCTS.forEach((p) => { bySku[p.sku] = p; });

  // Canlı durum (localStorage veya Api)
  let live = { moves: {}, log: [], reports: null };
  let apiOnline = false;
  function readLocal() {
    const st = store("reyonbul.v1", { moves: {}, log: [] }) || {};
    live.moves = st.moves || {};
    live.log = st.log || [];
    if (!apiOnline) live.reports = store("reyonbul.reports", []);
  }
  const locOf = (p) => { const m = live.moves[p.sku]; return m ? { zone: m.zone, shelf: m.shelf, moved: true } : { zone: p.zone, shelf: p.shelf }; };

  // ---------- Ortak: ipucu kutusu ----------
  const tip = $("tip");
  function showTip(html, x, y) {
    tip.innerHTML = html; tip.hidden = false;
    const r = tip.getBoundingClientRect();
    let left = x + 14, top = y - r.height - 12;
    if (left + r.width > innerWidth - 8) left = x - r.width - 14;
    if (left < 8) left = 8;
    if (top < 8) top = y + 16;
    tip.style.left = left + "px"; tip.style.top = top + "px";
  }
  const hideTip = () => { tip.hidden = true; };
  window.addEventListener("scroll", hideTip, { passive: true });

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function niceMax(v) {
    let best = null;
    for (const steps of [4, 5, 3]) {
      const raw = v / steps, mag = Math.pow(10, Math.floor(Math.log10(raw)));
      const n = [1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) * mag;
      if (!best || n * steps < best.max) best = { max: n * steps, step: n };
    }
    return best;
  }
  const sum = (arr, f) => arr.reduce((a, d) => a + f(d), 0);

  // ---------- Dönemler ----------
  const days = A.days;
  const cur = days.slice(-7), prev = days.slice(-14, -7);
  if (cur.length) $("period").textContent = `${dShort(cur[0].date)} – ${dShort(cur[cur.length - 1].date)} ${pd(cur[cur.length - 1].date).getFullYear()}`;
  $("genAt").textContent = S.generatedAt ? `Veri üretimi: ${pd(S.generatedAt).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })}` : "";

  // ---------- 1. KPI ----------
  const rate = (ds) => sum(ds, (d) => d.found) / Math.max(1, sum(ds, (d) => d.routes));
  const findSec = (ds) => sum(ds, (d) => d.avgFindSec * d.found) / Math.max(1, sum(ds, (d) => d.found));
  const KPIS = [
    { lbl: "Uygulama kullanıcısı", f: (ds) => sum(ds, (d) => d.users), day: (d) => d.users, up: true, kind: "pct" },
    { lbl: "Arama", f: (ds) => sum(ds, (d) => d.searches), day: (d) => d.searches, up: true, kind: "pct" },
    { lbl: "Bulma oranı", f: rate, day: (d) => d.found / Math.max(1, d.routes), up: true, kind: "pp", show: (v) => pf.format(v) },
    { lbl: "Ort. bulma süresi", f: findSec, day: (d) => d.avgFindSec, up: false, kind: "abs", unit: "sn", show: (v) => fmt(v) },
    { lbl: "“Bulamadım” bildirimi", f: (ds) => sum(ds, (d) => d.notFound), day: (d) => d.notFound, up: false, kind: "pct" },
    { lbl: "Personel çağrısı", f: (ds) => sum(ds, (d) => d.staffCalls), day: (d) => d.staffCalls, up: false, kind: "pct" }
  ];
  const ARROW_UP = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2l4.5 6h-9z" fill="currentColor"/></svg>';
  const ARROW_DN = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 10L1.5 4h9z" fill="currentColor"/></svg>';
  function renderKpis() {
    $("kpis").innerHTML = KPIS.map((k, i) => {
      const a = k.f(cur), b = k.f(prev);
      let diff, dtxt, ariaD;
      if (k.kind === "pct") { diff = b ? (a - b) / b : 0; dtxt = pf.format(Math.abs(diff)); ariaD = `yüzde ${nf1.format(Math.abs(diff) * 100)}`; }
      else if (k.kind === "pp") { diff = a - b; dtxt = `${nf1.format(Math.abs(diff) * 100)} puan`; ariaD = dtxt; }
      else { diff = a - b; dtxt = `${fmt(Math.abs(diff))} ${k.unit}`; ariaD = dtxt; }
      const flat = Math.abs(diff) < (k.kind === "abs" ? 0.5 : 0.0005);
      const good = flat ? "flat" : (diff > 0) === k.up ? "good" : "bad";
      const dir = flat ? "değişmedi" : diff > 0 ? "arttı" : "azaldı";
      const val = k.show ? k.show(a) : fmt(a);
      const unit = k.unit ? `<small>${k.unit}</small>` : "";
      return `<article class="kpi" aria-label="${esc(k.lbl)}: ${esc(val)} ${k.unit || ""}, önceki 7 güne göre ${ariaD} ${dir}">
        <div class="lbl">${esc(k.lbl)}</div>
        <div class="val">${val}${unit}</div>
        <div class="delta ${good}" aria-hidden="true">${flat ? "–" : diff > 0 ? ARROW_UP : ARROW_DN}${flat ? "" : dtxt}</div>
        <svg class="spark" data-k="${i}" aria-hidden="true"></svg>
      </article>`;
    }).join("");
    document.querySelectorAll(".spark").forEach((svg) => {
      const k = KPIS[+svg.dataset.k], ds = days.slice(-14), vals = ds.map(k.day);
      const w = svg.clientWidth || 120, h = 26, pad = 3;
      svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
      const mn = Math.min(...vals), mx = Math.max(...vals), sp = mx - mn || 1;
      const X = (i) => pad + (i * (w - pad * 2)) / (vals.length - 1), Y = (v) => h - pad - ((v - mn) / sp) * (h - pad * 2);
      const pts = vals.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`);
      el("polyline", { points: pts.slice(0, 8).join(" "), fill: "none", stroke: "var(--s-other)", "stroke-width": 1.5, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
      el("polyline", { points: pts.slice(7).join(" "), fill: "none", stroke: "var(--s1)", "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
      el("circle", { cx: X(vals.length - 1), cy: Y(vals[vals.length - 1]), r: 3, fill: "var(--s1)", stroke: "var(--surface)", "stroke-width": 1.5 }, svg);
    });
  }

  // ---------- 2. 30 günlük eğilim ----------
  function renderTrend() {
    const box = $("trend"); box.innerHTML = "";
    const W = Math.max(280, box.clientWidth), H = W < 520 ? 210 : 260;
    const m = { l: 34, r: 10, t: 24, b: 24 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, "aria-hidden": "true" }, box);
    const vmax = Math.max(...days.map((d) => Math.max(d.users, d.routes)));
    const { max, step } = niceMax(vmax);
    const n = days.length;
    const X = (i) => m.l + (i * iw) / (n - 1), Y = (v) => m.t + ih - (v / max) * ih;
    // kampanya bandı
    const ci = days.findIndex((d) => d.date >= CAMPAIGN);
    if (ci >= 0) {
      const x0 = ci > 0 ? (X(ci) + X(ci - 1)) / 2 : X(0);
      el("rect", { x: x0, y: m.t, width: m.l + iw - x0, height: ih, fill: "var(--band)" }, svg);
      el("line", { x1: x0, x2: x0, y1: m.t - 6, y2: m.t + ih, stroke: "var(--band-line)", "stroke-width": 1 }, svg);
      const t = el("text", { x: x0 - 4, y: m.t - 9, "text-anchor": "end", class: "ax", style: "fill:var(--ink-2);font-weight:800" }, svg);
      t.textContent = `Kampanya · ${dShort(CAMPAIGN)}→`;
    }
    for (let v = 0; v <= max; v += step) {
      el("line", { x1: m.l, x2: m.l + iw, y1: Y(v), y2: Y(v), class: v ? "gridl" : "base" }, svg);
      const t = el("text", { x: m.l - 6, y: Y(v) + 4, "text-anchor": "end", class: "ax" }, svg); t.textContent = fmt(v);
    }
    const every = W < 520 ? 7 : 4;
    for (let i = n - 1; i >= 0; i -= every) {
      const t = el("text", { x: X(i), y: H - 6, "text-anchor": i === n - 1 ? "end" : "middle", class: "ax" }, svg); t.textContent = dShort(days[i].date);
    }
    const line = (f) => days.map((d, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(f(d)).toFixed(1)}`).join("");
    el("path", { d: `${line((d) => d.users)}L${X(n - 1)},${Y(0)}L${X(0)},${Y(0)}Z`, fill: "var(--s1)", opacity: 0.1 }, svg);
    el("path", { d: line((d) => d.routes), fill: "none", stroke: "var(--s2)", "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
    el("path", { d: line((d) => d.users), fill: "none", stroke: "var(--s1)", "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
    const last = days[n - 1];
    el("circle", { cx: X(n - 1), cy: Y(last.routes), r: 4, fill: "var(--s2)", stroke: "var(--surface)", "stroke-width": 2 }, svg);
    el("circle", { cx: X(n - 1), cy: Y(last.users), r: 4, fill: "var(--s1)", stroke: "var(--surface)", "stroke-width": 2 }, svg);
    // tepe değer etiketi (kullanıcı serisi)
    const lt = el("text", { x: X(n - 1) - 8, y: Y(last.users) - 8, "text-anchor": "end", class: "ax", style: "fill:var(--ink);font-weight:800;font-size:12px" }, svg);
    lt.textContent = `${fmt(last.users)} kullanıcı`;
    // artı imleç
    const cross = el("line", { y1: m.t, y2: m.t + ih, stroke: "var(--muted)", "stroke-width": 1, opacity: 0 }, svg);
    const d1 = el("circle", { r: 4, fill: "var(--s1)", stroke: "var(--surface)", "stroke-width": 2, opacity: 0 }, svg);
    const d2 = el("circle", { r: 4, fill: "var(--s2)", stroke: "var(--surface)", "stroke-width": 2, opacity: 0 }, svg);
    const hit = el("rect", { x: m.l, y: 0, width: iw, height: H, fill: "transparent" }, svg);
    const move = (ev) => {
      const r = svg.getBoundingClientRect(), px = ((ev.clientX - r.left) / r.width) * W;
      const i = Math.max(0, Math.min(n - 1, Math.round(((px - m.l) / iw) * (n - 1)))), d = days[i];
      cross.setAttribute("x1", X(i)); cross.setAttribute("x2", X(i)); cross.setAttribute("opacity", 0.6);
      d1.setAttribute("cx", X(i)); d1.setAttribute("cy", Y(d.users)); d1.setAttribute("opacity", 1);
      d2.setAttribute("cx", X(i)); d2.setAttribute("cy", Y(d.routes)); d2.setAttribute("opacity", 1);
      showTip(`<b>${esc(dLong(d.date))}</b>${d.date >= CAMPAIGN ? " · kampanya" : ""}
        <div class="row"><i style="background:var(--s1)"></i>Kullanıcı<em>${fmt(d.users)}</em></div>
        <div class="row"><i style="background:var(--s2)"></i>Rota<em>${fmt(d.routes)}</em></div>
        <div class="row"><i style="background:transparent"></i>Bulma oranı<em>${pf.format(d.found / Math.max(1, d.routes))}</em></div>`, ev.clientX, ev.clientY);
    };
    const leave = () => { [cross, d1, d2].forEach((e) => e.setAttribute("opacity", 0)); hideTip(); };
    hit.addEventListener("pointermove", move); hit.addEventListener("pointerdown", move); hit.addEventListener("pointerleave", leave);
    $("trendTbl").innerHTML = `<table><thead><tr><th scope="col">Tarih</th><th scope="col">Kullanıcı</th><th scope="col">Rota</th><th scope="col">Bulundu</th><th scope="col">Bulamadım</th></tr></thead><tbody>${
      days.slice().reverse().map((d) => `<tr><td>${esc(dShort(d.date))}${d.date >= CAMPAIGN ? " ·&nbsp;K" : ""}</td><td>${fmt(d.users)}</td><td>${fmt(d.routes)}</td><td>${fmt(d.found)}</td><td>${fmt(d.notFound)}</td></tr>`).join("")}</tbody></table>`;
  }

  // ---------- 3. Saatlik profil ----------
  function renderHourly() {
    const box = $("hourly"); box.innerHTML = "";
    const hrs = A.hours, prof = A.hourly, tot = sum(prof, (v) => v) || 1;
    const avgFoot = sum(cur, (d) => d.footfall) / Math.max(1, cur.length);
    const vals = prof.map((v) => (avgFoot * v) / tot);
    const W = Math.max(280, box.clientWidth), H = W < 520 ? 200 : 230;
    const m = { l: 34, r: 6, t: 20, b: 24 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, "aria-hidden": "true" }, box);
    const { max, step } = niceMax(Math.max(...vals));
    const Y = (v) => m.t + ih - (v / max) * ih;
    for (let v = 0; v <= max; v += step) {
      el("line", { x1: m.l, x2: m.l + iw, y1: Y(v), y2: Y(v), class: v ? "gridl" : "base" }, svg);
      const t = el("text", { x: m.l - 6, y: Y(v) + 4, "text-anchor": "end", class: "ax" }, svg); t.textContent = fmt(v);
    }
    const band = iw / vals.length, bw = Math.min(24, band * 0.62);
    const peak = vals.indexOf(Math.max(...vals));
    vals.forEach((v, i) => {
      const cx = m.l + band * i + band / 2, x = cx - bw / 2, y = Y(v), h = Y(0) - y, r = Math.min(4, bw / 2, h);
      el("path", { d: `M${x},${Y(0)}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${Y(0)}Z`, fill: "var(--s1)", opacity: i === peak ? 1 : 0.78 }, svg);
      if (W >= 420 || i % 2 === 0) { const t = el("text", { x: cx, y: H - 6, "text-anchor": "middle", class: "ax" }, svg); t.textContent = String(hrs[i]).padStart(2, "0") + (W >= 420 ? ":00" : ""); }
      if (i === peak) { const t = el("text", { x: cx, y: y - 6, "text-anchor": "middle", class: "ax", style: "fill:var(--ink);font-weight:800" }, svg); t.textContent = fmt(v); }
      const hit = el("rect", { x: m.l + band * i, y: m.t, width: band, height: ih, fill: "transparent" }, svg);
      const show = (ev) => showTip(`<b>${String(hrs[i]).padStart(2, "0")}:00–${String(hrs[i] + 1).padStart(2, "0")}:00</b><div class="row">Ort. ziyaretçi<em>${fmt(v)}</em></div><div class="row">Günün payı<em>${pf.format(prof[i] / tot)}</em></div>`, ev.clientX, ev.clientY);
      hit.addEventListener("pointermove", show); hit.addEventListener("pointerdown", show); hit.addEventListener("pointerleave", hideTip);
    });
    const ph = hrs[peak];
    $("hourNote").innerHTML = `En yoğun saat <b>${String(ph).padStart(2, "0")}:00–${String(ph + 1).padStart(2, "0")}:00</b> (≈${fmt(vals[peak])} kişi). Reyon düzeni ve personel molaları bu saatin dışına planlanabilir.`;
    box.setAttribute("aria-label", `Saatlik ortalama ziyaretçi: ${hrs.map((h, i) => `${h}:00 ${fmt(vals[i])}`).join(", ")}`);
  }

  // ---------- 4. En çok arananlar ----------
  function renderQueries() {
    const qs = A.topQueries.slice().sort((a, b) => b.n - a.n), top = qs.slice(0, 10), mx = top[0] ? top[0].n : 1;
    $("queries").innerHTML = top.map((q) => `<li class="${q.zero ? "z" : ""}">
      <span class="q" title="${esc(q.q)}">${q.zero ? '<span class="flag" aria-label="Sonuç yok">!</span>' : ""}${esc(q.q)}</span>
      <span class="track" aria-hidden="true"><span class="fill" style="width:${((q.n / mx) * 100).toFixed(1)}%;display:block"></span></span>
      <span class="n">${fmt(q.n)}</span></li>`).join("");
    const zs = qs.filter((q) => q.zero);
    $("zeroQ").innerHTML = zs.length ? `<h3><span class="flag" aria-hidden="true">!</span>Sonuç vermeyen aramalar (${zs.length})</h3>
      <p>Stok/ürün eksikliği olabilir — ${fmt(sum(zs, (q) => q.n))} arama boşa çıktı.</p>
      <ul>${zs.map((q) => `<li>${esc(q.q)}<b>${fmt(q.n)}</b></li>`).join("")}</ul>` : "";
    $("zeroQ").hidden = !zs.length;
  }

  // ---------- 5. Reyon yoğunluğu ----------
  let floorSel = 0;
  const hexRgb = (h) => { h = h.replace("#", ""); if (h.length === 3) h = h.split("").map((c) => c + c).join(""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
  const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  function renderFloorTabs() {
    $("floorTabs").innerHTML = STORE.floors.map((f) => `<button role="tab" aria-selected="${f.id === floorSel}" data-f="${f.id}">${esc(f.name)}</button>`).join("");
  }
  $("floorTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-f]"); if (!b) return; floorSel = +b.dataset.f; renderFloorTabs(); renderHeat(); });
  function renderHeat() {
    const heat = A.zoneHeat || {}, vals = Object.values(heat), hmin = Math.min(...vals), hmax = Math.max(...vals);
    const c0 = hexRgb(css("--heat-0") || "#e3ebfd"), c1 = hexRgb(css("--heat-1") || "#0f2a85");
    const colorFor = (v) => { const t = hmax > hmin ? (v - hmin) / (hmax - hmin) : 1; const c = c0.map((a, i) => Math.round(a + (c1[i] - a) * (0.12 + 0.88 * t))); return c; };
    const floor = STORE.floors.find((f) => f.id === floorSel) || STORE.floors[0];
    const box = $("heat"); box.innerHTML = "";
    const svg = el("svg", { viewBox: "0 0 560 360", role: "img", "aria-label": `${floor.name} kat planı, reyonlar rota yoğunluğuna göre renklendirilmiş` }, box);
    const defs = el("defs", {}, svg);
    const pat = el("pattern", { id: "hatch", width: 8, height: 8, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
    el("rect", { width: 8, height: 8, fill: "var(--surface-2)" }, pat);
    el("line", { x1: 0, y1: 0, x2: 0, y2: 8, stroke: "var(--line)", "stroke-width": 3 }, pat);
    el("rect", { x: 4, y: 4, width: 552, height: 352, rx: 12, class: "outline" }, svg);
    floor.zones.forEach((z) => {
      const v = heat[z.id];
      const g = el("g", {}, svg);
      const svc = z.service || v == null;
      const rgb = svc ? null : colorFor(v);
      const r = el("rect", { x: z.x, y: z.y, width: z.w, height: z.h, rx: 6, class: "zone" + (svc ? " svc" : ""), fill: svc ? "url(#hatch)" : `rgb(${rgb.join(",")})` }, g);
      const textCol = svc ? "var(--muted)" : lum(rgb) > 0.36 ? "#141917" : "#ffffff";
      const cx = z.x + z.w / 2, cy = z.y + z.h / 2;
      const small = z.h < 50;
      const fs = Math.min(20, Math.max(13, (z.w - 12) / (Math.max(6, z.name.length) * 0.58)));
      const name = el("text", { x: cx, y: small || svc ? cy + 6 : cy - 2, "text-anchor": "middle", class: "zl", fill: textCol, "font-size": svc ? 15 : fs }, g);
      name.textContent = z.w < 120 && z.name.length > 10 ? z.name.split(" ")[0] : z.name;
      if (!svc) {
        if (small) { name.textContent += ` · ${fmt(v)}`; }
        else { const t = el("text", { x: cx, y: cy + 18, "text-anchor": "middle", class: "zv", fill: textCol, "font-size": Math.max(13, fs - 3) }, g); t.textContent = `${fmt(v)} rota`; }
        r.setAttribute("tabindex", "0");
        r.setAttribute("aria-label", `${z.name}: ${fmt(v)} rota`);
        const show = (ev) => { const bb = r.getBoundingClientRect(); const x = ev && ev.clientX != null ? ev.clientX : bb.left + bb.width / 2, y = ev && ev.clientY != null ? ev.clientY : bb.top + 10; showTip(`<b>${esc(z.name)}</b><div class="row">Rota (30 gün)<em>${fmt(v)}</em></div><div class="row">Raf sayısı<em>${(window.SHELVES[z.id] || []).length}</em></div>`, x, y); };
        r.addEventListener("pointermove", show); r.addEventListener("pointerdown", show); r.addEventListener("pointerleave", hideTip);
        r.addEventListener("focus", () => show()); r.addEventListener("blur", hideTip);
      }
    });
    const mk = (o, ic) => { if (!o) return; el("circle", { cx: o.x, cy: o.y, r: 5, fill: "var(--muted)" }, svg); const right = o.x > 440; const t = el("text", { x: right ? o.x - 9 : o.x + 9, y: o.y + 5, class: "mk", "text-anchor": right ? "end" : "start" }, svg); t.textContent = `${ic}${o.label}`; };
    mk(floor.entrance, ""); mk(floor.stairs, "");
    $("heatScale").innerHTML = `<span>Rota sayısı (tüm reyonlar)</span><div class="bar"></div><div class="ends"><span>${fmt(hmin)}</span><span>${fmt(hmax)}</span></div><span style="font-weight:600">Taralı alanlar: hizmet alanı (kabin, kasa)</span>`;
    const ranked = Object.keys(heat).filter((id) => zoneById[id]).sort((a, b) => heat[b] - heat[a]);
    $("heatRank").innerHTML = ranked.map((id, i) => {
      const z = zoneById[id], c = colorFor(heat[id]);
      return `<li class="${z.floor === floorSel ? "hl" : ""}"><span class="i">${i + 1}</span><i class="key sw" style="background:rgb(${c.join(",")})"></i><span class="nm">${esc(z.name)}<span class="sh">${z.floor === 0 ? "Zemin" : z.floor + ". kat"}</span></span><span class="v">${fmt(heat[id])}</span></li>`;
    }).join("");
  }

  // ---------- Görsel yedekleri ----------
  const initials = (n) => (n || "?").replace(/^LCW\s+\S+\s+/i, "").trim().charAt(0).toLocaleUpperCase("tr");
  function thumb(p) {
    const z = zoneById[locOf(p).zone];
    return `<div class="thumb"><img src="img/${esc(p.sku)}.jpg" alt="" loading="lazy" data-alt="${esc(p.img || "")}" data-ph="${esc(z ? z.color : "#9aa5b1")}" data-ini="${esc(initials(p.name))}"></div>`;
  }
  document.addEventListener("error", (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.closest(".thumb")) return;
    const alt = img.dataset.alt;
    if (alt && img.src !== alt && !img.dataset.tried) { img.dataset.tried = "1"; img.src = alt; return; }
    const d = document.createElement("div"); d.className = "ph"; d.style.background = img.dataset.ph || "#9aa5b1"; d.textContent = img.dataset.ini || "?"; d.setAttribute("aria-hidden", "true");
    img.replaceWith(d);
  }, true);
  const zoneTxt = (loc) => { const z = zoneById[loc.zone]; return `<span><i class="zdot" style="background:${z ? z.color : "#9aa5b1"}"></i>${esc(z ? z.name : loc.zone)}</span><span>Raf ${esc(loc.shelf)}${loc.moved ? " · taşındı" : ""}</span>`; };

  // ---------- 6. Stok uyarıları ----------
  let stockTab = "pull", stockAll = false;
  const HIGH_SALES = 8;
  function stockLists() {
    const br = S.backroom || {}, s7 = S.sales7 || {}, ro = S.reorder || {};
    const pull = [], order = [];
    PRODUCTS.forEach((p) => {
      const st = p.stock || {}, b = br[p.sku] || {};
      const miss = Object.keys(st).filter((s) => (st[s] || 0) === 0 && (b[s] || 0) > 0);
      if (miss.length) pull.push({ p, sizes: miss.map((s) => ({ s, b: b[s] })), sales: s7[p.sku] || 0 });
      const total = sum(Object.values(st), (v) => v || 0), th = ro[p.sku];
      if (th != null && total <= th && (s7[p.sku] || 0) >= HIGH_SALES) order.push({ p, total, th, sales: s7[p.sku] || 0, st, b });
    });
    pull.sort((a, b) => b.sales - a.sales || b.sizes.length - a.sizes.length);
    order.sort((a, b) => b.sales - a.sales || a.total - b.total);
    return { pull, order };
  }
  function renderStock() {
    const { pull, order } = stockLists();
    $("stockTabs").innerHTML = `<button role="tab" aria-selected="${stockTab === "pull"}" data-t="pull">Depodan getir<span class="c">${fmt(pull.length)}</span></button><button role="tab" aria-selected="${stockTab === "order"}" data-t="order">Sipariş ver<span class="c">${fmt(order.length)}</span></button>`;
    const list = stockTab === "pull" ? pull : order, LIM = 8;
    const shown = stockAll ? list : list.slice(0, LIM);
    $("stock").innerHTML = shown.map((r) => {
      const p = r.p, loc = locOf(p);
      let sizes, act;
      if (stockTab === "pull") {
        sizes = r.sizes.map((x) => `<span class="sz out">${esc(x.s)} · rafta 0 · depoda ${fmt(x.b)}</span>`).join("");
        act = `<span class="tag warn">Depodan getir</span><span class="hint">${fmt(r.sizes.length)} beden</span><span class="hint">7 gün: ${fmt(r.sales)} satış</span>`;
      } else {
        sizes = Object.keys(r.st).map((s) => `<span class="sz ${r.st[s] === 0 ? "out" : r.st[s] <= 1 ? "low" : ""}">${esc(s)}: ${fmt(r.st[s])}</span>`).join("");
        act = `<span class="tag bad">Sipariş ver</span><span class="hint">Rafta ${fmt(r.total)} / eşik ${fmt(r.th)}</span><span class="hint">7 gün: ${fmt(r.sales)} satış</span>`;
      }
      return `<li>${thumb(p)}<div class="it-main"><div class="it-name">${esc(p.name)}</div><div class="it-loc">${zoneTxt(loc)}</div><div class="sizes">${sizes}</div></div><div class="act">${act}</div></li>`;
    }).join("") || `<li class="empty">Bu türde uyarı yok.</li>`;
    const more = $("stockMore");
    more.hidden = list.length <= LIM;
    more.textContent = stockAll ? "Daha az göster" : `Tümünü göster (${fmt(list.length)})`;
  }
  $("stockTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-t]"); if (!b) return; stockTab = b.dataset.t; stockAll = false; renderStock(); });
  $("stockMore").addEventListener("click", () => { stockAll = !stockAll; renderStock(); });

  // ---------- 7. Bulamadım bildirimleri ----------
  const DONE_KEY = "reyonbul.dash.synthDone";
  const ago = (t) => {
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return "az önce";
    const m = Math.floor(s / 60); if (m < 60) return `${m} dk önce`;
    const h = Math.floor(m / 60); if (h < 24) return `${h} sa önce`;
    const d = Math.floor(h / 24); if (d < 7) return `${d} gün önce`;
    return new Date(t).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
  };
  function allReports() {
    const synDone = new Set(store(DONE_KEY, []));
    const lv = (live.reports || []).map((r, i) => ({ ...r, _src: "live", _i: i }));
    const sy = (S.reports || []).map((r, i) => ({ ...r, _src: "synth", _i: i, done: r.done || synDone.has(`${r.at}:${r.sku}`) }));
    return lv.concat(sy).filter((r) => bySku[r.sku]);
  }
  function renderReports() {
    const reps = allReports(), open = reps.filter((r) => !r.done), closed = reps.length - open.length;
    const c = $("repCount"); c.textContent = fmt(open.length); c.classList.toggle("zero", !open.length); c.setAttribute("aria-label", `${open.length} açık bildirim`);
    $("reports").innerHTML = open.map((r) => {
      const p = bySku[r.sku], loc = { zone: r.zone || p.zone, shelf: r.shelf || p.shelf };
      return `<li>${thumb(p)}<div class="it-main"><div class="it-name">${esc(p.name)}</div><div class="it-loc">${zoneTxt(loc)}</div>
        <div class="rep-row"><span class="hint" style="font-size:12.5px;color:var(--muted);font-weight:700"><time datetime="${new Date(r.at).toISOString()}">${esc(ago(r.at))}</time> · <span class="src ${r._src === "live" ? "live" : ""}">${r._src === "live" ? "CANLI" : "ÖRNEK"}</span></span>
        <button class="btn" data-src="${r._src}" data-i="${r._i}" aria-label="${esc(p.name)} bildirimini kontrol edildi olarak işaretle">Kontrol edildi</button></div></div></li>`;
    }).join("") || `<li class="empty">Açık bildirim yok. Tebrikler!</li>`;
    if (closed) $("reports").insertAdjacentHTML("beforeend", `<li class="empty" style="padding-top:10px;text-align:left;border-top:1px solid var(--line)">${fmt(closed)} bildirim kontrol edildi.</li>`);
  }
  $("reports").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-src]"); if (!b) return;
    const i = +b.dataset.i;
    if (b.dataset.src === "live") {
      const r = (live.reports || [])[i]; if (!r) return;
      r.done = true;
      if (apiOnline && r.id != null && window.Api && typeof Api.resolveReport === "function") {
        try { Promise.resolve(Api.resolveReport(r.id)).catch(() => {}); } catch (_) {}
      }
      const loc = store("reyonbul.reports", []);
      const k = loc.find((x) => x.at === r.at && x.sku === r.sku); if (k) { k.done = true; persist("reyonbul.reports", loc); }
    } else {
      const r = (S.reports || [])[i]; if (!r) return;
      const d = store(DONE_KEY, []); d.push(`${r.at}:${r.sku}`); persist(DONE_KEY, d);
    }
    renderReports();
  });

  // ---------- 8. Beacon sağlığı ----------
  const IC = {
    ok: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M4.6 8.2l2.2 2.2 4.6-4.8" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    warn: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5l7 12.5H1z" fill="currentColor"/><path d="M8 6v3.6" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><circle cx="8" cy="11.8" r="1" fill="#fff"/></svg>',
    bad: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M5.5 5.5l5 5M10.5 5.5l-5 5" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg>'
  };
  const minTxt = (m) => m < 60 ? `${m} dk` : m < 1440 ? `${Math.floor(m / 60)} sa ${m % 60 ? (m % 60) + " dk" : ""}`.trim() : `${Math.floor(m / 1440)} gün`;
  function renderBeacons() {
    const bs = S.beacons || [];
    const st = (b) => (b.lastSeenMin > 60 ? "bad" : b.battery < 20 ? "warn" : "ok");
    const cnt = { ok: 0, warn: 0, bad: 0 }; bs.forEach((b) => cnt[st(b)]++);
    const probs = bs.filter((b) => st(b) !== "ok").sort((a, b) => (st(a) === "bad" ? 0 : 1) - (st(b) === "bad" ? 0 : 1) || b.lastSeenMin - a.lastSeenMin || a.battery - b.battery);
    const fl = (id) => { const m = /^RB-(\d+)-/.exec(id); return m ? (+m[1] === 0 ? "Zemin Kat" : `${m[1]}. Kat`) : ""; };
    const col = { ok: "var(--ok)", warn: "var(--warn)", bad: "var(--bad)" };
    const segs = ["ok", "warn", "bad"].filter((k) => cnt[k]).map((k) => `<i style="flex:${cnt[k]};background:${col[k]}"></i>`).join("");
    $("beacons").innerHTML = `<div class="bn-stats">
        <div class="bn-stat ok"><div class="v">${fmt(cnt.ok)}</div><div class="l">${IC.ok}Sağlıklı</div></div>
        <div class="bn-stat warn"><div class="v">${fmt(cnt.warn)}</div><div class="l">${IC.warn}Pil &lt; %20</div></div>
        <div class="bn-stat bad"><div class="v">${fmt(cnt.bad)}</div><div class="l">${IC.bad}Çevrim dışı</div></div>
      </div>
      <div class="segbar" role="img" aria-label="${fmt(bs.length)} beacon: ${cnt.ok} sağlıklı, ${cnt.warn} düşük pil, ${cnt.bad} çevrim dışı">${segs}</div>
      <p class="dev-note">${fmt(bs.length)} beacon · çevrim dışı = 60 dk'dan uzun süredir sinyal yok</p>
      ${probs.length ? `<ul class="bn-list" aria-label="Sorunlu beaconlar">${probs.map((b) => {
        const s = st(b), bc = b.battery < 20 ? "var(--bad)" : b.battery < 40 ? "var(--warn)" : "var(--ok)";
        return `<li><span class="id" style="color:${col[s]}">${s === "bad" ? IC.bad : IC.warn}</span><span class="why"><b class="id" style="color:var(--ink)">${esc(b.id)}</b> · ${esc(fl(b.id))}<br>${s === "bad" ? `Son sinyal ${minTxt(b.lastSeenMin)} önce` : "Pil değiştirilmeli"}</span>
          <span class="batt" aria-label="Pil yüzde ${b.battery}"><span class="m"><i style="width:${b.battery}%;background:${bc}"></i></span>%${b.battery}</span></li>`;
      }).join("")}</ul>` : `<p class="note">Tüm beaconlar sağlıklı.</p>`}`;
    $("beacons").querySelectorAll(".bn-list .id svg").forEach((s) => { s.style.width = "16px"; s.style.height = "16px"; s.style.display = "block"; });
  }

  // ---------- 9. Cihaz dağılımı ----------
  function renderDevices() {
    const dv = A.devices || {}, tot = sum(Object.values(dv), (v) => v) || 1;
    const keys = ["iOS", "Android"].filter((k) => k in dv).concat(Object.keys(dv).filter((k) => k !== "iOS" && k !== "Android"));
    const col = (k) => (k === "iOS" ? "var(--s1)" : k === "Android" ? "var(--s2)" : "var(--s-other)");
    const users30 = sum(days, (d) => d.users);
    $("devices").innerHTML = `<div class="dev-big">${keys.map((k) => `<div><div class="v">${pf0.format(dv[k] / tot)}</div><div class="l"><i class="key sw" style="background:${col(k)}"></i>${esc(k)}</div></div>`).join("")}</div>
      <div class="devbar" role="img" aria-label="${keys.map((k) => `${k} ${pf0.format(dv[k] / tot)}`).join(", ")}">${keys.map((k) => `<i style="flex:${dv[k]};background:${col(k)}" title="${esc(k)}: ${pf0.format(dv[k] / tot)}"></i>`).join("")}</div>
      <p class="dev-note">30 günde ${fmt(users30)} kullanıcı ziyareti · ${dv.Android > dv.iOS ? "Android" : "iOS"} önde. PWA her iki platformda da ana ekrana eklenebiliyor.</p>`;
  }

  // ---------- Çizim ----------
  function renderAll() {
    readLocal();
    renderKpis(); renderTrend(); renderHourly(); renderQueries();
    renderFloorTabs(); renderHeat(); renderStock(); renderReports(); renderBeacons(); renderDevices();
  }
  function renderLive() { renderStock(); renderReports(); }
  renderAll();

  let rw = innerWidth, rt;
  window.addEventListener("resize", () => {
    if (Math.abs(innerWidth - rw) < 2) return; rw = innerWidth;
    clearTimeout(rt); rt = setTimeout(() => { hideTip(); renderKpis(); renderTrend(); renderHourly(); }, 120);
  });
  const mq = matchMedia("(prefers-color-scheme: dark)");
  (mq.addEventListener ? mq.addEventListener.bind(mq, "change") : mq.addListener.bind(mq))(() => renderHeat());
  window.addEventListener("storage", (e) => { if (e.key === "reyonbul.reports" || e.key === "reyonbul.v1") { readLocal(); renderLive(); } });

  // ---------- İsteğe bağlı canlı API (js/api.js yoksa sessizce geç) ----------
  const s = document.createElement("script");
  s.src = "js/api.js"; s.async = true;
  s.onload = async () => {
    try {
      const Api = window.Api;
      if (!Api || typeof Api.mode !== "function" || typeof Api.onChange !== "function") return;
      const setMode = (m) => {
        const on = m === "online" || m === "reconnecting";
        if (on !== apiOnline) { apiOnline = on; if (!on) { readLocal(); renderLive(); } }
        const b = $("liveBadge"); b.hidden = !on;
        b.lastChild.textContent = m === "reconnecting" ? "Yeniden bağlanıyor" : "Canlı";
      };
      if (typeof Api.onMode === "function") Api.onMode(setMode);
      if (typeof Api.init === "function") await Api.init();
      setMode(Api.mode());
      if (!apiOnline) return;
      Api.onChange((d) => {
        d = d || {};
        if (d.moves) live.moves = d.moves;
        if (d.log) live.log = d.log;
        if (d.reports) live.reports = d.reports;
        renderLive();
      });
    } catch (_) { /* yoksay */ }
  };
  s.onerror = () => { s.remove(); };
  document.head.appendChild(s);
})();
