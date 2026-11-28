(() => {
  "use strict";

  const S = window.STORE, L = window.Layout, Nav = window.Nav, C = window.Catalog;
  const $ = (id) => document.getElementById(id);
  const zoneById = L.zoneById;
  const shelfRects = L.shelfRects;
  const sellZones = Object.values(zoneById).filter((z) => !z.service);
  const floorName = (id) => S.floors.find((f) => f.id === id).name;

  // ================================================================ Veri
  const store = (key, fallback) => {
    try { const v = JSON.parse(localStorage.getItem(key) || "null"); return v ?? fallback; } catch (_) { return fallback; }
  };
  const persist = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch (_) {} };

  let state = store("reyonbul.v1", { moves: {}, log: [] });
  const save = () => persist("reyonbul.v1", state);
  let recent = store("reyonbul.recent", []);

  const base = Object.fromEntries(window.PRODUCTS.map((p) => [p.sku, p]));
  const seedTime = Date.now() - 1000 * 60 * 47;
  function product(sku) {
    const p = base[sku];
    const m = state.moves[sku];
    return m ? { ...p, zone: m.zone, shelf: m.shelf, seen: m.at, src: m.src } : { ...p, seen: seedTime, src: "Sayım (örnek)" };
  }
  const all = () => window.PRODUCTS.map((p) => product(p.sku));

  // ================================================================ Yardımcılar
  const norm = (s) => s.toLocaleLowerCase("tr").replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u");
  const total = (p) => Object.values(p.stock).reduce((a, b) => a + b, 0);
  const tl = (n) => n.toLocaleString("tr-TR", { style: "currency", currency: "TRY" });
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ago = (t) => {
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return "az önce";
    if (m < 60) return `${m} dk önce`;
    const h = Math.round(m / 60);
    return h < 24 ? `${h} sa önce` : new Date(t).toLocaleString("tr-TR");
  };
  function badge(p) {
    const t = total(p);
    if (t === 0) return '<span class="badge out">Tükendi</span>';
    if (t <= 4) return `<span class="badge low">Son ${t}</span>`;
    return '<span class="badge ok">Stokta</span>';
  }
  const pct = (p) => (p.old > p.price ? Math.round((1 - p.price / p.old) * 100) : 0);
  const priceHTML = (p) => pct(p)
    ? `<span class="price sale"><b>${tl(p.price)}</b><s>${tl(p.old)}</s></span>`
    : `<span class="price"><b>${tl(p.price)}</b></span>`;
  const floorShort = (id) => (id === 0 ? "Zemin" : floorName(id));
  const tint = (p) => `--tint:${C.hex(C.colorOf(p.color))}`;
  // Gerçek ürün fotoğrafı (lcw.com görsel sunucusu); yüklenemezse altındaki çizim görünür
  const photo = (p) => (p.img && /^https:\/\//.test(p.img) ? `<img class="ph" src="${esc(p.img)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-fb>` : "");
  document.addEventListener("error", (e) => { const t = e.target; if (t && t.tagName === "IMG" && t.hasAttribute("data-fb")) t.remove(); }, true);
  const thumb = (p, cls = "") => `<div class="thumb ${cls}" style="${tint(p)}">${C.garmentSVG(C.typeOf(p.name, p.cat), p.color)}${photo(p)}</div>`;
  const swatch = (p) => `<i class="swatch" style="background:${C.hex(C.colorOf(p.color))}"></i>`;
  const buzz = (ms = 10) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (_) {} };
  function spotOf(p) {
    const s = L.shelfSpot(p.zone, p.shelf);
    return s && { floor: s.floor, x: s.x, y: s.y, label: `${s.zone.name} · Raf ${p.shelf}` };
  }
  function nearestPlace(pos) {
    let best = null, bd = 1e9;
    L.ANCHORS.forEach((a) => {
      if (a.floor !== pos.floor) return;
      const d = Math.hypot(a.x - pos.x, a.y - pos.y);
      if (d < bd) { bd = d; best = a; }
    });
    return best ? best.label : floorName(pos.floor);
  }

  let toastT = 0;
  function toast(msg, ms = 2600) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.toggle("top", currentTab === "map");
    t.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(() => (t.hidden = true), ms);
  }

  // ================================================================ Geri tuşu
  // Açık katmanlar (ürün kartı, rota, QR, tur) bir yığında tutulur. Geçmişe yalnızca bir "koruma" kaydı eklenir;
  // telefonun geri tuşu en üstteki katmanı kapatır. Uygulama kendisi hiç history.back() çağırmaz,
  // böylece hızlı aç/kapa yarışlarında sayfadan çıkılmaz.
  const layers = [];
  let armed = false;
  function arm() { if (armed) return; try { history.pushState({ reyonbul: 1 }, ""); armed = true; } catch (_) {} }
  function pushLayer(name, close) { layers.push({ name, close }); arm(); }
  function popLayer(name) {
    const i = layers.map((l) => l.name).lastIndexOf(name);
    if (i >= 0) layers.splice(i, 1);
  }
  window.addEventListener("popstate", () => {
    armed = false;
    const l = layers.pop();
    if (l) l.close(true);
    if (layers.length) arm();
  });

  // ================================================================ Sekmeler
  let currentTab = "search";
  function setTab(name) {
    if (name === currentTab) return;
    currentTab = name;
    document.querySelectorAll(".tab").forEach((b) => {
      const on = b.dataset.tab === name;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", on);
    });
    ["search", "map", "staff"].forEach((t) => ($("tab-" + t).hidden = t !== name));
    $("app").classList.toggle("on-map", name === "map");
    if (name === "map") enterMap(); else leaveMap();
    if (name === "staff") renderLog();
  }
  document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => { buzz(); setTab(b.dataset.tab); }));
  $("storeName").textContent = S.name;
  if (window.PRODUCTS_FETCHED_AT && $("fetchedAt")) $("fetchedAt").textContent = window.PRODUCTS_FETCHED_AT;

  // ================================================================ ARA
  const cats = ["Tümü", ...new Set(window.PRODUCTS.map((p) => p.cat))];
  let cat = "Tümü", onlySale = false, onlyStock = false;
  function renderChips() {
    $("chips").innerHTML =
      `<button class="chip toggle sale${onlySale ? " active" : ""}" data-t="sale" aria-pressed="${onlySale}">% İndirimli</button>` +
      `<button class="chip toggle stock${onlyStock ? " active" : ""}" data-t="stock" aria-pressed="${onlyStock}">Stokta olan</button><i class="chip-sep"></i>` +
      cats.map((c) => `<button class="chip${c === cat ? " active" : ""}" data-c="${esc(c)}">${esc(c)}</button>`).join("");
  }
  renderChips();
  $("chips").addEventListener("click", (e) => {
    const b = e.target.closest(".chip");
    if (!b) return;
    buzz();
    if (b.dataset.t === "sale") onlySale = !onlySale;
    else if (b.dataset.t === "stock") onlyStock = !onlyStock;
    else cat = b.dataset.c;
    renderChips();
    renderResults();
  });
  $("q").addEventListener("input", renderResults);
  $("q").addEventListener("keydown", (e) => { if (e.key === "Enter") e.target.blur(); });
  $("qClear").addEventListener("click", () => { $("q").value = ""; renderResults(); $("q").focus(); });

  function itemHTML(p) {
    const z = zoneById[p.zone], d = pct(p), t = total(p);
    return `<button class="pcard${t ? "" : " out"}" data-sku="${p.sku}" aria-label="${esc(p.name)}, ${tl(p.price)}${d ? `, yüzde ${d} indirim` : ""}, ${t ? "stokta" : "tükendi"}, ${esc(floorName(z.floor))} ${esc(z.name)} raf ${esc(p.shelf)}">
      <div class="img" style="${tint(p)}">${C.garmentSVG(C.typeOf(p.name, p.cat), p.color)}${photo(p)}${d ? `<span class="tagl">−%${d}</span>` : ""}<span class="tagr">${badge(p)}</span></div>
      <div class="body"><span class="eyebrow">${esc(C.splitName(p.name).brand || p.cat)}</span><h3>${esc(C.splitName(p.name).title)}</h3>${priceHTML(p)}
        <span class="loc"><i class="dot" style="background:${z.color}"></i><span>${floorShort(z.floor)} · ${esc(z.name)} · ${esc(p.shelf)}</span></span></div>
    </button>`;
  }
  function renderResults() {
    const raw = $("q").value.trim();
    $("qClear").hidden = !raw;
    const terms = norm(raw).split(/\s+/).filter(Boolean);
    const list = all().filter((p) => {
      if (cat !== "Tümü" && p.cat !== cat) return false;
      if (onlySale && !pct(p)) return false;
      if (onlyStock && !total(p)) return false;
      const hay = norm(`${p.name} ${p.sku} ${p.cat} ${p.color} ${zoneById[p.zone].name}`);
      return terms.every((t) => hay.includes(t));
    });
    const showRecent = !raw && cat === "Tümü" && !onlySale && !onlyStock && recent.length > 0;
    $("recentWrap").hidden = !showRecent;
    if (showRecent) {
      $("recent").innerHTML = recent.filter((s) => base[s]).map((s) => {
        const p = product(s);
        return `<button class="recent-item" data-sku="${s}">${thumb(p)}<b>${esc(C.splitName(p.name).title)}</b><small>${esc(zoneById[p.zone].name)} · ${p.shelf}</small></button>`;
      }).join("");
    }
    $("listTitle").textContent = raw ? "Sonuçlar" : onlySale ? "İndirimdekiler" : cat === "Tümü" ? "Tüm ürünler" : cat;
    const saleN = list.filter((p) => pct(p)).length;
    $("count").textContent = `${list.length} ürün${saleN && !onlySale ? ` · ${saleN} indirimli` : ""}`;
    $("results").innerHTML = list.length ? list.map(itemHTML).join("") :
      `<div class="empty"><b>${raw ? `"${esc(raw)}" için sonuç yok` : "Bu filtrelerle ürün yok"}</b>Farklı bir kelime dene ya da şunlardan birine bak:
        <div class="chips">${["jean", "mont", "elbise", "sneaker", "bebek"].map((w) => `<button class="chip" data-w="${w}">${w}</button>`).join("")}</div></div>`;
  }
  $("results").addEventListener("click", (e) => {
    const w = e.target.closest("[data-w]");
    if (w) { $("q").value = w.dataset.w; cat = "Tümü"; onlySale = onlyStock = false; renderChips(); renderResults(); return; }
    const li = e.target.closest(".pcard");
    if (li) openSheet(li.dataset.sku);
  });
  $("recent").addEventListener("click", (e) => { const b = e.target.closest("[data-sku]"); if (b) openSheet(b.dataset.sku); });

  // ================================================================ ÜRÜN KARTI (alt sayfa)
  let current = null, sheetFloor = 0;
  function openSheet(sku) {
    buzz();
    const p = product(sku);
    const z = zoneById[p.zone];
    current = p;
    recent = [sku, ...recent.filter((s) => s !== sku)].slice(0, 8);
    persist("reyonbul.recent", recent);
    $("dThumb").innerHTML = C.garmentSVG(C.typeOf(p.name, p.cat), p.color) + photo(p);
    $("dThumb").setAttribute("style", tint(p));
    $("dThumb").classList.toggle("has-photo", !!p.img);
    $("dLink").hidden = !(p.url && /^https:\/\/www\.lcw\.com\//.test(p.url));
    if (p.url) $("dLink").href = p.url;
    const nm = C.splitName(p.name);
    $("dBrand").textContent = nm.brand || p.cat;
    $("dTitle").textContent = nm.title;
    $("dMeta").innerHTML = `${swatch(p)}${esc(p.color)} · Kod ${esc(p.sku)}${p.rating ? ` · <span class="stars" aria-label="Puan ${p.rating}">★ ${String(p.rating).replace(".", ",")}</span>` : ""}`;
    $("dPrice").innerHTML = priceHTML(p) + (pct(p) ? `<span class="off">−%${pct(p)}${p.promo ? " · örnek kampanya" : ""}</span>` : "");
    const t = total(p), avail = Object.entries(p.stock).filter(([, n]) => n > 0).map(([sz]) => sz);
    $("dStock").innerHTML = `${badge(p)}<span>${t ? `${t} adet · ${avail.length} bedende var: ${esc(avail.join(", "))}` : "Şu an hiçbir bedende yok"}</span>`;
    $("dNotice").hidden = t > 0;
    $("dNotice").textContent = "Bu ürün şu an tükendi. Raftaki benzer ürünlere bakabilir ya da personelden depo kontrolü isteyebilirsin.";
    $("dWhere").innerHTML = `
      <div><small>Kat</small><strong>${floorName(z.floor)}</strong></div>
      <div><small>Reyon</small><strong>${esc(z.name)}</strong></div>
      <div><small>Raf</small><strong>${esc(p.shelf)}</strong></div>`;
    $("dSizes").innerHTML = Object.entries(p.stock).map(([s, n]) => `<div class="size${n === 0 ? " zero" : n <= 2 ? " low" : ""}"><b>${esc(s)}</b>${n === 0 ? "yok" : n <= 2 ? `son ${n}` : `${n} adet`}</div>`).join("");
    $("dSeen").textContent = `Raf bilgisi son doğrulama: ${ago(p.seen)} · ${p.src}`;
    $("dFloors").innerHTML = S.floors.map((f) => `<button data-f="${f.id}">${f.name}</button>`).join("");
    sheetFloor = z.floor;
    drawMini(sheetFloor);
    const wasOpen = !$("sheet").hidden;
    $("sheet").hidden = false;
    document.querySelector(".sheet-scroll").scrollTop = 0;
    productSheet.open(wasOpen ? productSheet.y : "half");
    if (!wasOpen) pushLayer("sheet", () => closeSheet(true));
    renderResults();
  }
  function closeSheet(viaBack) {
    if ($("sheet").hidden) return;
    productSheet.close(() => { $("sheet").hidden = true; });
    popLayer("sheet", viaBack);
  }
  $("dClose").addEventListener("click", () => closeSheet());
  $("sheetBackdrop").addEventListener("click", () => closeSheet());
  $("dFloors").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { sheetFloor = +b.dataset.f; drawMini(sheetFloor); } });
  $("dGo").addEventListener("click", () => { if (!current) return; const p = current; closeSheet(); startRoute({ product: p, zone: p.zone, shelf: p.shelf }); });
  $("dMap").addEventListener("click", () => {
    if (!current) return;
    const p = current;
    closeSheet();
    mapView.selected = { zone: p.zone, shelf: p.shelf };
    mapView.manualFloor = zoneById[p.zone].floor;
    mapView.focusSelected = true;
    if (currentTab === "map") refreshMap(true); else setTab("map");
  });

  // ---------- Alt sayfa denetleyicisi: parmağı takip eder, duraklara (snap) oturur, hızlı atınca kapanır
  function BottomSheet(panel, o) {
    let y = 0, y0 = null, startY = 0, active = false, lastY = 0, lastT = 0, vel = 0, moved = false, timer = 0;
    const height = () => panel.getBoundingClientRect().height || innerHeight;
    const snapY = (name) => (typeof name === "number" ? name : o.snaps()[name]);
    function setY(v, anim, done) {
      y = v;
      panel.classList.toggle("settle", !!anim);
      panel.style.transform = `translateY(${Math.round(v)}px)`;
      o.onMove && o.onMove(v, height());
      clearTimeout(timer);
      if (done) timer = setTimeout(done, anim ? 290 : 0);
    }
    panel.addEventListener("pointerdown", (e) => {
      moved = false;                                     // önceki sürükleme bir sonraki dokunuşu yutmasın
      if (e.button > 0 || (o.canDrag && !o.canDrag(e, y))) return;
      y0 = e.clientY; startY = y; lastY = e.clientY; lastT = performance.now(); vel = 0; active = false; moved = false;
    });
    window.addEventListener("pointermove", (e) => {
      if (y0 == null) return;
      const dy = e.clientY - y0;
      if (!active) { if (Math.abs(dy) < 7) return; active = moved = true; }
      let v = startY + dy;
      if (v < 0) v = -Math.sqrt(-v) * 3;                 // en üstte hafif esneme
      setY(v);
      const now = performance.now();
      vel = 0.7 * vel + 0.3 * ((e.clientY - lastY) / Math.max(1, now - lastT));
      lastY = e.clientY; lastT = now;
    });
    const end = () => {
      if (y0 == null) return;
      y0 = null;
      if (!active) return;
      active = false;
      const pts = Object.values(o.snaps()).sort((a, b) => a - b);
      const proj = y + vel * 220;
      if (o.onDismiss && proj > pts[pts.length - 1] + 90) { o.onDismiss(); return; }
      let best = pts[0];
      pts.forEach((p) => { if (Math.abs(p - proj) < Math.abs(best - proj)) best = p; });
      setY(best, true);
      o.onSnap && o.onSnap(best, o.snaps());
    };
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    panel.addEventListener("click", (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
    return {
      open(name) { setY(height(), false); panel.getBoundingClientRect(); requestAnimationFrame(() => setY(snapY(name), true)); },
      snap(name) { setY(snapY(name), true); },
      set(name, anim) { const v = snapY(name); if (Math.abs(v - y) > 1) setY(v, anim); },
      close(done) { setY(height(), true, done); },
      get y() { return y; },
      get dragging() { return y0 != null; }
    };
  }
  // Ürün penceresi: yarım ekran açılır, yukarı çekince tam ekran olur, aşağı atınca kapanır
  const productSheet = BottomSheet($("sheetPanel"), {
    snaps: () => ({ full: 0, half: Math.round($("sheetPanel").getBoundingClientRect().height * 0.34) }),
    canDrag: (e, y) => !(y <= 1 && e.target.closest(".sheet-scroll")),
    onMove: (v, h) => {
      document.querySelector(".sheet-scroll").classList.toggle("locked", v > 1);
      $("sheetBackdrop").style.opacity = String(Math.max(0, Math.min(1, 1 - v / h)) * 0.9 + 0.1);
    },
    onDismiss: () => closeSheet()
  });

  // Kat planı önizlemesi (2D, hızlı)
  function drawMini(fid) {
    const p = current;
    const f = S.floors.find((x) => x.id === fid);
    const tz = zoneById[p.zone];
    let svg = `<rect x="1" y="1" width="${L.W - 2}" height="${L.H - 2}" rx="12" fill="none" stroke="var(--line)" stroke-width="2"/>`;
    let target = null;
    f.zones.forEach((z) => {
      const isT = z.id === p.zone;
      svg += `<g opacity="${!isT && tz.floor === fid ? 0.55 : 1}">
        <rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="8" fill="${z.color}" fill-opacity="${isT ? 0.26 : 0.13}" stroke="${z.color}" stroke-width="${isT ? 2 : 1}"/>
        <text x="${z.x + 8}" y="${z.y + 15}" font-size="11" font-weight="700" fill="var(--ink)">${esc(z.name)}</text>`;
      if (!z.service) shelfRects(z).forEach((r) => {
        const hit = isT && r.id === p.shelf;
        if (hit) target = r;
        svg += `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="4" fill="${hit ? "var(--hl)" : "var(--surface)"}" stroke="${hit ? "var(--hl)" : z.color}"/>
          <text x="${r.x + r.w / 2}" y="${r.y + r.h / 2 + 4}" font-size="10" text-anchor="middle" fill="${hit ? "#fff" : "var(--muted)"}" font-weight="${hit ? 800 : 500}">${r.id}</text>`;
      });
      svg += "</g>";
    });
    const path = Nav.route(Nav.state.pos || Nav.entrance(), spotOf(p)).filter((q) => q.floor === fid);
    if (path.length > 1) svg += `<polyline class="route" points="${path.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(" ")}" fill="none" stroke="var(--hl)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (target && fid === tz.floor) svg += `<rect class="pulse" x="${target.x - 3}" y="${target.y - 3}" width="${target.w + 6}" height="${target.h + 6}" rx="6" fill="none" stroke="var(--hl)" stroke-width="2.5"/>`;
    const me = Nav.state.pos;
    if (me && me.floor === fid) svg += `<circle cx="${me.x}" cy="${me.y}" r="11" fill="var(--accent)" opacity=".18"/><circle cx="${me.x}" cy="${me.y}" r="6" fill="var(--accent)" stroke="#fff" stroke-width="2"/>`;
    else if (fid === 0) { const g = L.anchorById.GIRIS; svg += `<text x="${g.x}" y="${g.y + 10}" font-size="10.5" text-anchor="middle" fill="var(--muted)" font-weight="700">Giriş ▲</text>`; }
    if (fid !== tz.floor) svg += `<text x="${L.W / 2}" y="${L.H - 8}" font-size="11.5" text-anchor="middle" fill="var(--hl)" font-weight="800">Ürün ${floorName(tz.floor)}'ta · merdivenle ${tz.floor > fid ? "çıkın" : "inin"}</text>`;
    $("map").innerHTML = svg;
    $("map").setAttribute("aria-label", `${f.name} kat planı. Hedef: ${tz.name}, raf ${p.shelf}`);
    document.querySelectorAll("#dFloors button").forEach((b) => b.classList.toggle("active", +b.dataset.f === fid));
  }

  // ================================================================ 3D KÜTÜPHANESİ (tembel yükleme)
  const has3D = (() => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (_) { return false; } })();
  let loading3D = null;
  function need3D() {
    if (window.Map3D) return Promise.resolve(true);
    if (!has3D) return Promise.resolve(false);
    if (!loading3D) {
      const files = ["vendor/three.min.js", "vendor/OrbitControls.js", "vendor/BufferGeometryUtils.js", "js/models3d.js", "js/map3d.js"];
      loading3D = files.reduce((pr, src) => pr.then(() => new Promise((res, rej) => {
        const sc = document.createElement("script"); sc.src = src; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc);
      })), Promise.resolve()).then(() => !!window.Map3D).catch(() => false);
    }
    return loading3D;
  }

  // ================================================================ HARİTA
  //  Keşif modu: konumunu gör, rafa dokun → o raftaki ürünler.
  //  Rota modu: seçilen rafa adım adım yol tarifi.
  const mapView = {
    route: null,          // { product?, zone, shelf, label }
    selected: null,       // { zone, shelf }
    manualFloor: null,
    mountedFloor: null, mountedKey: "",
    focusSelected: false,
    follow: false, heading: false, picking: false, collapsed: false,
    lastSig: "", lastInstr: ""
  };
  const ICON = {
    up: '<svg viewBox="0 0 48 48"><path d="M24 6l10 12h-7v22h-6V18h-7z"/></svg>',
    left: '<svg viewBox="0 0 48 48"><path d="M8 20l12-11v7h12a8 8 0 0 1 8 8v16h-6V24a2 2 0 0 0-2-2H20v8z"/></svg>',
    right: '<svg viewBox="0 0 48 48"><path d="M40 20L28 9v7H16a8 8 0 0 0-8 8v16h6V24a2 2 0 0 1 2-2h12v8z"/></svg>',
    stairs: '<svg viewBox="0 0 48 48"><path d="M6 40h10v-8h8v-8h8v-8h10v6h-4v8h-8v8h-8v8H6z"/></svg>',
    flag: '<svg viewBox="0 0 48 48"><path d="M12 6h4v36h-4zM16 8h22l-5 8 5 8H16z"/></svg>',
    dot: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="9"/><circle cx="24" cy="24" r="17" fill="none" stroke="currentColor" stroke-width="3" opacity=".45"/></svg>',
    ask: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="18" fill="none" stroke="currentColor" stroke-width="4"/><path d="M18 19a6 6 0 1 1 8 5.6c-1.4.6-2 1.5-2 3V30" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><circle cx="24" cy="36" r="2.6"/></svg>'
  };

  function viewFloor() {
    if (mapView.manualFloor != null) return mapView.manualFloor;
    if (Nav.state.pos) return Nav.state.pos.floor;
    if (mapView.route) return zoneById[mapView.route.zone].floor;
    return 0;
  }

  function startRoute(r) {
    // Konum otomatik: sensörler bu dokunuşun içinde başlar (iOS izni dokunuş ister);
    // konum bilinmiyorsa girişten başlanır, QR ya da haritaya dokunarak düzeltilebilir.
    if (Nav.state.sensors !== "on") {
      Nav.startSensors().then((res) => {
        if (res === "on") { mapView.heading = true; if (window.Map3D && window.Map3D.active()) window.Map3D.setHeadingMode(true); syncFabs(); }
      });
    } else mapView.heading = true;
    if (!Nav.state.pos) {
      Nav.setPosition(L.anchorById.GIRIS, "assumed");
      setTimeout(() => toast("Girişten başladığını varsaydım. Başka yerdeysen QR okut ya da haritada yerine dokun.", 4200), 700);
    }
    mapView.route = { ...r, label: `${zoneById[r.zone].name} · Raf ${r.shelf}` };
    mapView.selected = null;
    mapView.manualFloor = null;
    mapView.collapsed = false;
    mapView.lastInstr = "";
    const spot = L.shelfSpot(r.zone, r.shelf);
    Nav.setTarget({ floor: spot.floor, x: spot.x, y: spot.y, label: mapView.route.label });
    $("app").classList.add("navigating");
    mapView.follow = true;
    pushLayer("route", () => endRoute(true));
    if (currentTab !== "map") setTab("map"); else refreshMap(true);
  }
  function endRoute(viaBack) {
    if (!mapView.route) return;
    Nav.simulate(false);
    Nav.setTarget(null);
    mapView.route = null;
    mapView.follow = false;
    mapView.heading = false;
    $("app").classList.remove("navigating");
    popLayer("route", viaBack);
    refreshMap(true);
  }
  $("mEnd").addEventListener("click", () => endRoute());
  $("mSearch").addEventListener("click", () => { setTab("search"); setTimeout(() => $("q").focus(), 50); });

  async function enterMap() {
    if (!mapView.route && !store("reyonbul.gestures", false)) {     // rota sırasında bildirimlerle çakışmasın
      $("gestureHint").hidden = false;
      persist("reyonbul.gestures", true);
      const hide = () => { $("gestureHint").hidden = true; $("mapStage").removeEventListener("pointerdown", hide); };
      setTimeout(hide, 5000);
      $("mapStage").addEventListener("pointerdown", hide);
    }
    if (has3D && !window.Map3D) {
      $("mapStage").innerHTML = '<div class="loading">3D harita yükleniyor…</div>';
      renderFloorSeg();
      renderMapState(Nav.state);
      await need3D();
      if (currentTab !== "map") return;
    }
    refreshMap(true);
  }
  function leaveMap() {
    if (window.Map3D) window.Map3D.hide();
    mapView.mountedFloor = null;
    mapView.mountedKey = "";
    Nav.simulate(false);
    stopPick();
  }

  function mountKey(fl) { return `${fl}|${mapView.route ? mapView.route.zone + mapView.route.shelf : "-"}|${JSON.stringify(state.moves)}`; }
  function mount(fl) {
    mapView.mountedFloor = fl;
    mapView.mountedKey = mountKey(fl);
    mapView.lastSig = "";
    const tgt = mapView.route ? { zone: mapView.route.zone, shelf: mapView.route.shelf } : null;
    if (!window.Map3D) { draw2DStage(fl); return; }
    window.Map3D.show($("mapStage"), { store: S, zoneById, shelfRects, products: all(), target: tgt, focusFloor: fl, fill: true, path: Nav.state.path, follow: mapView.follow });
    window.Map3D.onFollowChange((on) => { mapView.follow = on; if (!on) mapView.heading = false; syncFabs(); });
    window.Map3D.onTap(onMapTap);
    window.Map3D.onView((az) => { $("needle").style.transform = `rotate(${az}rad)`; });
    if (mapView.selected && zoneById[mapView.selected.zone].floor === fl) selectShelf(mapView.selected, mapView.focusSelected);
    mapView.focusSelected = false;
    if (mapView.picking) window.Map3D.onPick(onPicked);
    if (mapView.follow) { window.Map3D.follow(true); window.Map3D.setHeadingMode(!!mapView.heading); }
    $("fTilt").textContent = window.Map3D.tilted() ? "2D" : "3D";
  }

  // 3D yoksa: 2D plan (dokunarak raf seçimi de çalışır)
  function draw2DStage(fid) {
    const f = S.floors.find((x) => x.id === fid);
    let svg = `<svg viewBox="-10 -80 ${L.W + 20} ${L.H + 170}" style="width:100%;height:100%" id="stage2d">`;
    f.zones.forEach((z) => {
      svg += `<rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="8" fill="${z.color}" fill-opacity=".16" stroke="${z.color}"/>
        <text x="${z.x + 6}" y="${z.y + 13}" font-size="10" font-weight="700" fill="var(--ink)">${esc(z.name)}</text>`;
      if (!z.service) shelfRects(z).forEach((r) => {
        const sel = mapView.selected && mapView.selected.zone === z.id && mapView.selected.shelf === r.id;
        const tgt = mapView.route && mapView.route.zone === z.id && mapView.route.shelf === r.id;
        svg += `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="3" fill="${tgt ? "var(--hl)" : "var(--surface)"}" stroke="${sel ? "var(--accent)" : z.color}" stroke-width="${sel ? 3 : 1}"/><text x="${r.x + r.w / 2}" y="${r.y + r.h / 2 + 4}" font-size="9" text-anchor="middle" fill="${tgt ? "#fff" : "var(--muted)"}">${r.id}</text>`;
      });
    });
    const pts = Nav.state.path.filter((p) => p.floor === fid);
    if (pts.length > 1) svg += `<polyline class="route" points="${pts.map((q) => `${q.x},${q.y}`).join(" ")}" fill="none" stroke="var(--hl)" stroke-width="3" stroke-linecap="round"/>`;
    const u = Nav.state.pos;
    if (u && u.floor === fid) svg += `<circle cx="${u.x}" cy="${u.y}" r="${Math.max(5, (Nav.state.acc || 1) * 10)}" fill="var(--accent)" opacity=".15"/><circle cx="${u.x}" cy="${u.y}" r="5" fill="var(--accent)" stroke="#fff" stroke-width="2"/>`;
    $("mapStage").innerHTML = svg + "</svg>";
    $("stage2d").onclick = (e) => {
      const pt = $("stage2d").createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
      const q = pt.matrixTransform($("stage2d").getScreenCTM().inverse());
      const p = { floor: fid, x: q.x, y: q.y };
      if (mapView.picking) onPicked(p); else onMapTap(p);
    };
  }

  function refreshMap(force) {
    if (currentTab !== "map") return;
    if (has3D && !window.Map3D) return;               // yükleniyor; bitince enterMap çizer
    const fl = viewFloor();
    if (force || fl !== mapView.mountedFloor || mountKey(fl) !== mapView.mountedKey) mount(fl);
    renderFloorSeg();
    renderMapState(Nav.state);
  }

  function renderFloorSeg() {
    const fl = viewFloor(), me = Nav.state.pos ? Nav.state.pos.floor : null;
    const html = S.floors.map((f) => `<button data-f="${f.id}" class="${f.id === fl ? "active" : ""}" role="tab" aria-selected="${f.id === fl}">${f.id === 0 ? "Zemin" : f.name}${me === f.id ? '<span class="me" aria-label="buradasın"></span>' : ""}</button>`).join("");
    if ($("floorSeg").dataset.h !== html) { $("floorSeg").innerHTML = html; $("floorSeg").dataset.h = html; }
  }
  $("floorSeg").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    buzz();
    mapView.manualFloor = +b.dataset.f;
    mapView.follow = false;
    if (mapView.selected && zoneById[mapView.selected.zone].floor !== mapView.manualFloor) mapView.selected = null;
    refreshMap();
  });

  function shelfAt(p) {
    const f = S.floors.find((x) => x.id === p.floor);
    for (const z of f.zones) {
      if (z.service) continue;
      for (const r of shelfRects(z)) if (p.x >= r.x - 3 && p.x <= r.x + r.w + 3 && p.y >= r.y - 3 && p.y <= r.y + r.h + 3) return { zone: z.id, shelf: r.id };
    }
    return null;
  }
  function selectShelf(sel, focus) {
    mapView.selected = sel ? { zone: sel.zone, shelf: sel.shelf } : null;
    mapView.collapsed = false;
    if (window.Map3D && window.Map3D.active()) {
      const r = sel && shelfRects(zoneById[sel.zone]).find((x) => x.id === sel.shelf);
      window.Map3D.select(r || null);
      if (r && focus) window.Map3D.focusPoint({ floor: zoneById[sel.zone].floor, x: r.x + r.w / 2, y: r.y + r.h / 2 }, 12);
    } else if (!window.Map3D) draw2DStage(viewFloor());
    renderMapState(Nav.state);
  }
  function onMapTap(p) {
    if (mapView.route) return;                      // rota sırasında dokunuş seçimi değiştirmesin
    buzz();
    selectShelf(shelfAt(p), false);
  }

  // ---------- Konumu haritada işaretleme
  function startPick() {
    mapView.picking = true;
    mapView.follow = false;
    toast("Haritada durduğun yere dokun", 4000);
    if (window.Map3D && window.Map3D.active()) window.Map3D.onPick(onPicked);
    syncFabs();
  }
  function stopPick() { mapView.picking = false; if (window.Map3D && window.Map3D.active()) window.Map3D.onPick(null); }
  function onPicked(p) {
    stopPick();
    Nav.setPosition(p, "map");
    mapView.manualFloor = null;
    toast(`Konumun: ${nearestPlace(Nav.state.pos)} yakını`);
  }

  // ---------- Alt kart
  function statusHTML(s) {
    const acc = s.acc ? ` · ±${s.acc < 1.5 ? 1 : Math.round(s.acc)} m` : "";
    if (!s.pos) return '<b class="warn">Konum bilinmiyor</b> · QR okut ya da haritada yerine dokun';
    if (Nav.simulating()) return `<b>Demo yürüyüş</b> · ${esc(nearestPlace(s.pos))}`;
    if (s.source === "qr") return `<b class="ok">QR ile doğrulandı</b>${acc} · ${esc(nearestPlace(s.pos))}`;
    if (s.source === "assumed") return `<b class="warn">Girişten başladığın varsayıldı</b> · QR okutunca kesinleşir`;
    if (s.source === "map") return `<b>Haritada işaretlendi</b>${acc} · ${esc(nearestPlace(s.pos))}`;
    if (s.sensors === "nodata") return `<b class="warn">Sensör verisi yok</b> · konumu QR ile güncelle`;
    if (s.sensors === "on") return `<b>Adım takibi</b>${acc} · ${s.steps} adım`;
    return `<b>Son bilinen konum</b>${acc} · ${esc(nearestPlace(s.pos))}`;
  }
  const btn = (a, label, primary) => `<button class="btn${primary ? " primary" : ""}" data-a="${a}">${label}</button>`;

  function renderMapState(s) {
    if (currentTab !== "map") return;
    const route = mapView.route;
    $("mSearch").hidden = !!route;
    $("mRoute").hidden = !route;
    $("fVoice").hidden = !route;
    if (route) {
      const p = route.product;
      $("mRouteThumb").innerHTML = p ? C.garmentSVG(C.typeOf(p.name, p.cat), p.color) + photo(p) : "";
      $("mRouteThumb").setAttribute("style", p ? tint(p) : "");
      $("mRouteName").textContent = p ? C.splitName(p.name).title : route.label;
      $("mRouteSub").textContent = `${floorName(zoneById[route.zone].floor)} · ${route.label}`;
    }
    if (window.Map3D && window.Map3D.active()) {
      const sig = s.path.length + ":" + s.path.slice(1).map((p) => `${p.floor},${p.x | 0},${p.y | 0}`).join(";") + "|" + (s.path[0] ? `${s.path[0].x | 0},${s.path[0].y | 0}` : "");
      if (sig !== mapView.lastSig) { window.Map3D.setRoute(s.path); mapView.lastSig = sig; }
      window.Map3D.setUser(s.pos, s.heading, s.acc);
    } else if (!has3D && mapView.mountedFloor != null) draw2DStage(viewFloor());

    let icon = "dot", iconCls = "", title = "", meta = "", actions = "", showProgress = false, shelfHTML = null, closable = false;
    if (route) {
      if (!s.pos) {
        icon = "ask"; iconCls = "muted"; title = "Neredesin?"; meta = `Girişten rafa ${Math.round(s.remaining)} m · önce yerini belirle`;
        actions = btn("qr", "QR okut", true) + btn("pick", "Haritada seç") + btn("sim", "Demo");
      } else {
        const ins = Nav.instruction();
        icon = ins.icon; iconCls = s.arrived ? "ok" : ins.icon === "stairs" ? "stairs" : "";
        title = ins.text; meta = ins.sub || "";
        showProgress = true;
        if (s.arrived) actions = btn("done", "Buldum", true) + btn("detail", "Ürün bilgisi");
        else if (Nav.simulating()) actions = btn("simstop", "Demoyu durdur", true);
        else if (s.atStairs) actions = btn("floor", s.target.floor > s.pos.floor ? `${floorName(s.target.floor)}a çıktım` : `${floorName(s.target.floor)}a indim`, true) + btn("qr", "QR okut");
        else actions = (s.sensors === "on" ? btn("qr", "Konumu düzelt") : btn("sensors", "Yürüyüşümü takip et", true)) + btn("sim", "Demo");
        const key = ins.icon + (ins.turnIn != null && ins.turnIn <= 3 ? "now" : "");
        if (key !== mapView.lastInstr) { mapView.lastInstr = key; Nav.speak(ins.text); }
      }
    } else if (mapView.selected) {
      const z = zoneById[mapView.selected.zone];
      const items = all().filter((p) => p.zone === z.id && p.shelf === mapView.selected.shelf);
      icon = null; iconCls = "thumbish";
      title = `${z.name} · Raf ${mapView.selected.shelf}`;
      meta = `${floorName(z.floor)} · ${items.length ? items.length + " ürün" : "kayıtlı ürün yok"}`;
      shelfHTML = items.length ? items.map((p) => `<button class="mini-item" data-sku="${p.sku}">${thumb(p)}<span><b>${esc(C.splitName(p.name).title)}</b>${priceHTML(p)}</span>${badge(p)}</button>`).join("") : '<div class="none">Bu rafta kayıtlı ürün yok. Personel ekranından ürün atanabilir.</div>';
      actions = btn("goShelf", "Buraya git", true);
      closable = true;
    } else {
      icon = s.pos ? "dot" : "ask"; iconCls = s.pos ? "" : "muted";
      title = s.pos ? `${nearestPlace(s.pos)} yakınındasın` : "Mağazada neredesin?";
      meta = s.pos ? `${floorName(s.pos.floor)} · bir rafa dokun, ürünlerini gör` : "Bir rafa dokun, ürünlerini gör";
      actions = s.pos
        ? (s.sensors === "on" ? btn("qr", "QR ile düzelt", true) : btn("sensors", "Yürüyüşümü takip et", true)) + btn("pick", "Yerimi değiştir")
        : btn("qr", "QR okut", true) + btn("atEntrance", "Girişteyim") + btn("pick", "Haritada seç");
    }
    const ic = $("mIcon");
    ic.className = "m-icon " + iconCls;
    const iconHTML = icon ? ICON[icon] : (mapView.selected ? `<i class="dot" style="width:22px;height:22px;background:${zoneById[mapView.selected.zone].color}"></i>` : "");
    if (ic.dataset.h !== iconHTML) { ic.innerHTML = iconHTML; ic.dataset.h = iconHTML; }
    $("mTitle").textContent = title;
    $("mMeta").textContent = meta;
    $("mClose").hidden = !closable;
    $("mProgress").hidden = !showProgress;
    if (showProgress) {
      const totalLen = Math.max(1, Nav.pathLen(Nav.route(Nav.entrance(), s.target)), s.remaining);
      $("mBar").style.width = `${Math.max(3, Math.min(100, 100 * (1 - s.remaining / totalLen)))}%`;
    }
    $("mShelf").hidden = shelfHTML == null;
    if (shelfHTML != null && $("mShelf").dataset.h !== shelfHTML) { $("mShelf").innerHTML = shelfHTML; $("mShelf").dataset.h = shelfHTML; }
    $("mStatus").hidden = shelfHTML != null;
    if (shelfHTML == null) $("mStatus").innerHTML = statusHTML(s);
    if ($("mActions").dataset.h !== actions) { $("mActions").innerHTML = actions; $("mActions").dataset.h = actions; }
    if (!cardSheet.dragging) requestAnimationFrame(() => cardSheet.set(mapView.collapsed ? "peek" : "open", true));
    syncFabs();
  }
  function syncFabs() {
    $("fLocate").classList.toggle("on", mapView.follow);
    $("fLocate").classList.toggle("heading", !!(mapView.follow && mapView.heading));
    $("fVoice").classList.toggle("on", Nav.voice());
  }

  Nav.on((s) => {
    if (currentTab !== "map") return;
    if (viewFloor() !== mapView.mountedFloor) refreshMap();
    else { renderFloorSeg(); renderMapState(s); }
  });

  $("mClose").addEventListener("click", () => selectShelf(null));
  $("mShelf").addEventListener("click", (e) => { const b = e.target.closest("[data-sku]"); if (b) openSheet(b.dataset.sku); });
  $("mActions").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-a]");
    if (!b) return;
    buzz();
    const a = b.dataset.a;
    if (a === "qr") openQR();
    else if (a === "pick") startPick();
    else if (a === "atEntrance") { Nav.setPosition(L.anchorById.GIRIS, "map"); mapView.manualFloor = null; mapView.follow = true; refreshMap(); window.Map3D && window.Map3D.follow(true); }
    else if (a === "sim") { mapView.manualFloor = null; Nav.simulate(true); mapView.follow = true; window.Map3D && window.Map3D.follow(true); syncFabs(); }
    else if (a === "simstop") Nav.simulate(false);
    else if (a === "floor") Nav.changeFloor(Nav.state.target.floor);
    else if (a === "done") { buzz([20, 40, 20]); endRoute(); }
    else if (a === "detail") { const p = mapView.route && mapView.route.product; endRoute(); if (p) openSheet(p.sku); }
    else if (a === "goShelf" && mapView.selected) startRoute({ zone: mapView.selected.zone, shelf: mapView.selected.shelf });
    else if (a === "sensors") {
      const r = await Nav.startSensors();
      if (r === "denied") toast("Hareket sensörü izni verilmedi. Konumu QR ile güncelleyebilirsin.");
      else if (r === "unsupported") toast("Bu cihazda hareket sensörü yok. Demo yürüyüşü deneyebilirsin.");
      else { toast("Takip açık. Telefonu önünde tutarak yürü."); mapView.follow = true; mapView.heading = true; if (window.Map3D) { window.Map3D.follow(true); window.Map3D.setHeadingMode(true); } }
      setTimeout(() => { if (Nav.state.sensors === "nodata") toast("Sensör verisi gelmiyor. QR okut ya da haritada yerine dokun."); }, 4300);
    }
  });

  // Harita kartı: aşağı itince yalnızca başlık kalır, yukarı çekince açılır
  const cardSheet = BottomSheet($("mcard"), {
    snaps: () => {
      const card = $("mcard"), head = card.querySelector(".mcard-head");
      const peek = card.getBoundingClientRect().height - (head.getBoundingClientRect().bottom - card.getBoundingClientRect().top) - 12;
      return { open: 0, peek: Math.max(0, Math.round(peek)) };
    },
    canDrag: (e) => !e.target.closest(".m-shelf") || $("mcard").querySelector(".mcard-body").scrollHeight <= $("mcard").querySelector(".mcard-body").clientHeight + 2,
    onSnap: (v) => { mapView.collapsed = v > 1; }
  });
  $("mGrab").addEventListener("click", () => { mapView.collapsed = !mapView.collapsed; cardSheet.snap(mapView.collapsed ? "peek" : "open"); });

  // Harita düğmeleri
  $("fCompass").addEventListener("click", () => { buzz(); mapView.follow = false; window.Map3D && window.Map3D.overview(); syncFabs(); });
  $("fTilt").addEventListener("click", () => {
    if (!window.Map3D || !window.Map3D.active()) return;
    buzz();
    const on = !window.Map3D.tilted();
    window.Map3D.setTilt(on);
    $("fTilt").textContent = on ? "2D" : "3D";
  });
  $("fLocate").addEventListener("click", () => {
    buzz();
    if (!Nav.state.pos) { toast("Önce yerini belirle: QR okut ya da haritada dokun."); return; }
    mapView.manualFloor = null;
    if (!mapView.follow) { mapView.follow = true; mapView.heading = false; }
    else if (!mapView.heading) {
      mapView.heading = true;
      toast(Nav.state.heading == null ? "Yön modu: 'Yürüyüşümü takip et' açıkken harita baktığın yöne döner." : "Harita yürüdüğün yöne dönüyor");
    } else mapView.heading = false;
    if (viewFloor() !== mapView.mountedFloor) refreshMap();
    if (window.Map3D) { window.Map3D.follow(true); window.Map3D.setHeadingMode(mapView.heading); }
    syncFabs();
  });
  $("fVoice").addEventListener("click", () => { buzz(); Nav.setVoice(!Nav.voice()); syncFabs(); toast(Nav.voice() ? "Sesli yönlendirme açık" : "Sesli yönlendirme kapalı"); });

  // ================================================================ QR
  let qrStream = null, qrRaf = 0, detector = null;
  const loadScript = (src) => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  $("qrList").innerHTML = '<option value="">Kamera açılmazsa bulunduğun noktayı seç…</option>' +
    S.floors.map((f) => `<optgroup label="${f.name}">${L.ANCHORS.filter((a) => a.floor === f.id).map((a) => `<option value="${a.id}">${esc(a.label)}</option>`).join("")}</optgroup>`).join("");
  $("qrList").addEventListener("change", (e) => { const a = L.anchorById[e.target.value]; if (a) gotAnchor(a); });
  $("qrClose").addEventListener("click", () => closeQR());
  async function openQR() {
    $("qr").hidden = false;
    pushLayer("qr", () => closeQR(true));
    $("qrMsg").textContent = "Reyon tabelasındaki QR kodu çerçeveye getir";
    $("qrList").value = "";
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { $("qrMsg").textContent = "Kamera kullanılamıyor. Aşağıdan noktayı seç."; return; }
    try {
      qrStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } }, audio: false });
      if ($("qr").hidden) { qrStream.getTracks().forEach((t) => t.stop()); qrStream = null; return; }
      const v = $("qrVideo");
      v.srcObject = qrStream;
      await v.play();
      if ("BarcodeDetector" in window) { try { detector = new BarcodeDetector({ formats: ["qr_code"] }); } catch (_) { detector = null; } }
      if (!detector && !window.jsQR) await loadScript("vendor/jsQR.js");
      scanLoop();
    } catch (_) {
      $("qrMsg").textContent = "Kamera izni yok. Aşağıdan bulunduğun noktayı seç.";
    }
  }
  function closeQR(viaBack) {
    cancelAnimationFrame(qrRaf);
    if (qrStream) qrStream.getTracks().forEach((t) => t.stop());
    qrStream = null;
    if ($("qr").hidden) return;
    $("qr").hidden = true;
    popLayer("qr", viaBack);
  }
  const qc = document.createElement("canvas"), qx = qc.getContext("2d", { willReadFrequently: true });
  let lastScan = 0;
  function scanLoop(now = 0) {
    qrRaf = requestAnimationFrame(scanLoop);
    if (now - lastScan < 140) return;
    lastScan = now;
    const v = $("qrVideo");
    if (!v.videoWidth) return;
    const handle = (text) => { const a = L.parseAnchor(text); if (a) gotAnchor(a); else $("qrMsg").textContent = "Bu QR bir mağaza noktası değil"; };
    if (detector) detector.detect(v).then((r) => { if (r && r[0]) handle(r[0].rawValue); }).catch(() => {});
    else if (window.jsQR) {
      const w = 400, h = Math.round(v.videoHeight * w / v.videoWidth);
      qc.width = w; qc.height = h;
      qx.drawImage(v, 0, 0, w, h);
      const r = window.jsQR(qx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
      if (r) handle(r.data);
    }
  }
  function gotAnchor(a) {
    closeQR();
    Nav.simulate(false);
    Nav.setAnchor(a);
    buzz([15, 30, 15]);
    mapView.manualFloor = null;
    mapView.follow = true;
    toast(`Konumun: ${a.label}`);
    if (currentTab !== "map") setTab("map"); else { refreshMap(); window.Map3D && window.Map3D.follow(true); }
  }

  // ================================================================ TANITIM TURU
  const slides = [...document.querySelectorAll(".tour-slide")];
  $("tourDots").innerHTML = slides.map(() => "<i></i>").join("");
  let tourIdx = 0;
  function tourGo(i) {
    tourIdx = Math.max(0, Math.min(slides.length - 1, i));
    $("tourTrack").scrollTo({ left: tourIdx * $("tourTrack").clientWidth, behavior: "smooth" });
    tourSync();
  }
  function tourSync() {
    [...$("tourDots").children].forEach((d, k) => d.classList.toggle("on", k === tourIdx));
    $("tourNext").textContent = tourIdx === slides.length - 1 ? "Başla" : "İleri";
  }
  $("tourTrack").addEventListener("scroll", () => {
    const i = Math.round($("tourTrack").scrollLeft / Math.max(1, $("tourTrack").clientWidth));
    if (i !== tourIdx) { tourIdx = i; tourSync(); }
  }, { passive: true });
  function openTour() {
    if (!$("tour").hidden) return;
    $("tour").hidden = false;
    pushLayer("tour", () => closeTour(true));
    tourIdx = 0;
    $("tourTrack").scrollLeft = 0;
    tourSync();
  }
  function closeTour(viaBack) {
    if ($("tour").hidden) return;
    $("tour").hidden = true;
    persist("reyonbul.tour", true);
    popLayer("tour", viaBack);
  }
  $("tourNext").addEventListener("click", () => { buzz(); if (tourIdx >= slides.length - 1) closeTour(); else tourGo(tourIdx + 1); });
  $("tourSkip").addEventListener("click", () => closeTour());
  $("helpBtn").addEventListener("click", () => openTour());

  // ================================================================ PERSONEL
  $("skuList").innerHTML = window.PRODUCTS.map((p) => `<option value="${p.sku}">${esc(p.name)}</option>`).join("");
  $("sZone").innerHTML = sellZones.map((z) => `<option value="${z.id}">${floorName(z.floor)} · ${esc(z.name)}</option>`).join("");
  const fillShelves = () => { $("sShelf").innerHTML = (window.SHELVES[$("sZone").value] || []).map((s) => `<option>${s}</option>`).join(""); };
  $("sZone").addEventListener("change", fillShelves);
  fillShelves();
  $("sSku").addEventListener("input", () => {
    const sku = $("sSku").value.trim().toUpperCase();
    if (!base[sku]) return;
    const p = product(sku);
    $("sZone").value = p.zone; fillShelves(); $("sShelf").value = p.shelf;
  });
  function move(sku, zone, shelf, src) {
    const before = product(sku);
    state.moves[sku] = { zone, shelf, at: Date.now(), src };
    state.log.unshift({ at: Date.now(), sku, from: `${before.zone}/${before.shelf}`, to: `${zone}/${shelf}`, src });
    state.log = state.log.slice(0, 30);
    save();
    renderLog();
    renderResults();
  }
  $("sSave").addEventListener("click", () => {
    const sku = $("sSku").value.trim().toUpperCase();
    const msg = $("sMsg");
    if (!base[sku]) { msg.className = "msg err"; msg.textContent = "Bu SKU bulunamadı. Listeden seç ya da kodu kontrol et."; return; }
    move(sku, $("sZone").value, $("sShelf").value, "Personel (manuel)");
    const z = zoneById[$("sZone").value];
    msg.className = "msg ok";
    msg.textContent = `Kaydedildi: ${base[sku].name} → ${floorName(z.floor)} · ${z.name} · Raf ${$("sShelf").value}`;
    buzz();
  });
  $("sSim").addEventListener("click", () => {
    const p = window.PRODUCTS[Math.floor(Math.random() * window.PRODUCTS.length)];
    const z = sellZones[Math.floor(Math.random() * sellZones.length)];
    const sh = window.SHELVES[z.id];
    move(p.sku, z.id, sh[Math.floor(Math.random() * sh.length)], "RFID tavan okuyucu (simülasyon)");
  });
  $("sReset").addEventListener("click", () => { state = { moves: {}, log: [] }; save(); renderLog(); renderResults(); $("sMsg").textContent = ""; });
  const label = (zs) => { const [zid, sh] = zs.split("/"); return `${zoneById[zid].name} ${sh}`; };
  function renderLog() {
    $("log").innerHTML = state.log.map((l) => `<li><time>${new Date(l.at).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}</time>
      <b>${esc(base[l.sku].name)}</b>: ${esc(label(l.from))} → ${esc(label(l.to))}<br><span class="hint">${esc(l.src)}</span></li>`).join("") || '<li class="hint">Henüz hareket yok.</li>';
  }

  // ================================================================ Klavye
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("tour").hidden) closeTour();
    else if (!$("qr").hidden) closeQR();
    else if (!$("sheet").hidden) closeSheet();
    else if (mapView.route) endRoute();
    else if (mapView.selected) selectShelf(null);
  });

  // ================================================================ Başlangıç
  renderResults();
  (function fromUrl() {
    const q = new URLSearchParams(location.search);
    const hash = /^#at-([A-Za-z0-9-]+)$/.exec(location.hash || "");
    const a = L.parseAnchor(q.get("at") || (hash && hash[1]));
    const sku = (q.get("sku") || "").toUpperCase();
    if (a || base[sku]) { try { history.replaceState(null, "", location.pathname); } catch (_) {} }
    if (a) { Nav.setAnchor(a); persist("reyonbul.tour", true); }
    if (base[sku]) { const p = product(sku); startRoute({ product: p, zone: p.zone, shelf: p.shelf }); }
    else if (a) { setTab("map"); setTimeout(() => toast(`Konumun: ${a.label}`), 400); }
    else if (!store("reyonbul.tour", false)) openTour();
  })();

  if ("serviceWorker" in navigator && /^https?:/.test(location.protocol)) {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }

  window.App = { setTab, openSheet, startRoute, endRoute, mapView };
})();
