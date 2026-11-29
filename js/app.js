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
  // Müşteri bildirimleri: ilk açılışta örnek (sentetik) bildirimlerle başla
  if (localStorage.getItem("reyonbul.reports") == null && window.SYNTH) persist("reyonbul.reports", window.SYNTH.reports.map((r, i) => ({ ...r, id: "seed-" + i })));
  // Anonim kullanım ölçümü (sunucu varsa gönderilir, yoksa sessizce yok sayılır)
  function track(type, data) {
    try { if (localStorage.getItem("reyonbul.optout") === "1") return; } catch (_) {}
    try { if (window.Api) window.Api.track(type, data || {}); } catch (_) {}
  }
  // Hata takibi: beklenmeyen hatalar anonim olarak bildirilir (konum/kişisel veri içermez)
  let errCount = 0;
  const reportErr = (msg, src, line) => { if (errCount++ < 5) track("error", { msg: String(msg).slice(0, 200), src: String(src || "").split("/").pop(), line: line || 0, v: "1.0" }); };
  window.addEventListener("error", (e) => reportErr(e.message, e.filename, e.lineno));
  window.addEventListener("unhandledrejection", (e) => reportErr(e.reason && (e.reason.message || e.reason), "promise", 0));
  let recent = store("reyonbul.recent", []);
  let favs = new Set(store("reyonbul.favs", []));
  const saveFavs = () => persist("reyonbul.favs", [...favs]);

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
  const PIN = '<svg viewBox="0 0 24 24"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.6A2.6 2.6 0 1 1 12 6.4a2.6 2.6 0 0 1 0 5.2z"/></svg>';
  const HEART = '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>';

  // Ürün fotoğrafı: önce yerel kopya (img/<kod>.jpg), olmazsa lcw.com görsel sunucusu, o da olmazsa çizim
  // Kartlarda küçük (img/t/, ~11 KB), ürün sayfasında büyük fotoğraf; yoksa büyüğe, o da yoksa uzak kaynağa düşer
  const photo = (p, big, eager) => {
    if (!p.img && !p.sku) return "";
    const remote = p.img && /^https:\/\//.test(p.img) ? p.img : "";
    return `<img class="ph" src="img/${big ? "" : "t/"}${esc(p.sku)}.jpg" alt="" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" referrerpolicy="no-referrer" data-fb${remote ? ` data-remote="${esc(remote)}"` : ""}>`;
  };
  document.addEventListener("error", (e) => {
    const t = e.target;
    if (!t || t.tagName !== "IMG" || !t.hasAttribute("data-fb")) return;
    if (/\/img\/t\//.test(t.src)) { t.src = t.src.replace("/img/t/", "/img/"); return; }
    const r = t.getAttribute("data-remote");
    if (r && t.src !== r) { t.removeAttribute("data-remote"); t.src = r; } else t.remove();
  }, true);
  const svgOf = (p) => C.garmentSVG(C.typeOf(p.name, p.cat), p.color);
  const thumb = (p, cls = "") => `<div class="thumb ${cls}" style="${tint(p)}">${svgOf(p)}${photo(p)}</div>`;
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
  function toast(msg, ms = 2600, action) {
    const t = $("toast");
    t.textContent = msg;
    if (action) {
      const b = document.createElement("button");
      b.className = "toast-act"; b.textContent = action.label;
      b.addEventListener("click", () => { t.hidden = true; action.fn(); }, { once: true });
      t.appendChild(b);
      ms = Math.max(ms, 5000);
    }
    t.classList.toggle("top", currentTab === "map");
    t.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(() => (t.hidden = true), ms);
  }

  // Ürün kartı (ızgara, şerit, raf listesi ortak)
  function card(p) {
    const z = zoneById[p.zone], d = pct(p), t = total(p), nm = C.splitName(p.name), fav = favs.has(p.sku);
    return `<div class="pcard${t ? "" : " out"}" data-sku="${p.sku}" role="button" tabindex="0" aria-label="${esc(p.name)}, ${tl(p.price)}${d ? `, yüzde ${d} indirim` : ""}, ${t ? "stokta" : "tükendi"}, ${esc(floorName(z.floor))} ${esc(z.name)} raf ${esc(p.shelf)}">
      <div class="img" style="${tint(p)}">${svgOf(p)}${photo(p)}${d ? `<span class="tagl">%${d}</span>` : ""}<span class="tagr">${badge(p)}</span></div>
      <button class="heart${fav ? " on" : ""}" data-fav="${p.sku}" aria-label="${fav ? "Favorilerden çıkar" : "Favorilere ekle"}" aria-pressed="${fav}">${HEART}</button>
      <div class="body"><span class="brandln">${esc(nm.brand || p.cat)}</span><h3>${esc(nm.title)}</h3>${priceHTML(p)}
        <span class="loc">${PIN}<span>${floorShort(z.floor)} · ${esc(z.name)} · ${esc(p.shelf)}</span></span></div>
    </div>`;
  }
  function toggleFav(sku) {
    if (favs.has(sku)) favs.delete(sku); else favs.add(sku);
    saveFavs();
    buzz(favs.has(sku) ? [12, 30, 12] : 8);
    document.querySelectorAll(`[data-fav="${sku}"]`).forEach((b) => { const on = favs.has(sku); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    syncFavUI();
    if (currentTab === "favs") renderFavs();
    if (current && current.sku === sku) syncSheetFav();
  }
  function syncFavUI() {
    $("favCount").hidden = !favs.size;
    $("favCount").textContent = favs.size;
  }
  // Kart tıklamaları (tüm ekranlarda tek dinleyici)
  document.addEventListener("click", (e) => {
    const f = e.target.closest("[data-fav]");
    if (f) { e.stopPropagation(); toggleFav(f.dataset.fav); return; }
    const c = e.target.closest(".pcard");
    if (c && !e.target.closest("#sheetPanel .pd-bar")) openSheet(c.dataset.sku);
  });
  document.addEventListener("keydown", (e) => {
    const c = e.target.closest && e.target.closest(".pcard");
    if (c && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openSheet(c.dataset.sku); }
  });

  // ================================================================ Geri tuşu
  // Açık katmanlar bir yığında; geçmişe tek "koruma" kaydı eklenir, geri tuşu en üsttekini kapatır.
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
  let currentTab = "home";
  const SCREENS = ["home", "list", "cats", "map", "favs", "staff"];
  function setTab(name) {
    if (name === currentTab) { if (name === "home") $("tab-home").scrollTo({ top: 0, behavior: "smooth" }); return; }
    const prev = currentTab;
    currentTab = name;
    const tabName = name === "list" ? "home" : name;
    document.querySelectorAll(".tab").forEach((b) => {
      const on = b.dataset.tab === tabName;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", on);
    });
    SCREENS.forEach((t) => ($("tab-" + t).hidden = t !== name));
    if (name === "map") enterMap(); else if (prev === "map") leaveMap();
    if (name === "staff") renderLog();
    if (name === "favs") renderFavs();
    if (name === "staff") {
      const cs = getComputedStyle(document.documentElement), pr = document.createElement("div");
      pr.style.cssText = "position:fixed;top:0;left:0;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);visibility:hidden";
      document.body.appendChild(pr); const ps = getComputedStyle(pr), envT = ps.paddingTop, envB = ps.paddingBottom; pr.remove();
      const vv = window.visualViewport;
      $("diag").textContent = `Ekran: ${innerWidth}×${innerHeight} · görünür ${vv ? Math.round(vv.height) : "-"} · uygulama ${cs.getPropertyValue("--app-top").trim() || 0}/${cs.getPropertyValue("--app-h").trim() || "-"} · çentik ${envT}/${envB} · ${document.documentElement.classList.contains("embedded") ? "gömülü" : "tam ekran"} · ${screen.width}×${screen.height}`;
    }
    if (name === "cats") renderCats();
    if (name === "home") renderHome();
    if (name === "list") pushLayer("list", () => setTab("home"));
    else popLayer("list");
  }
  document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => { buzz(); setTab(b.dataset.tab); }));
  $("storeName").textContent = `${S.code} · Mersin`;
  if (window.PRODUCTS_FETCHED_AT) $("fetchedAt").textContent = window.PRODUCTS_FETCHED_AT;
  $("storeBtn").addEventListener("click", () => toast("Pilot mağaza: LCY2 Mersin. Diğer mağazalar kat planları gelince eklenecek."));

  // ================================================================ KEŞFET (vitrin)
  const PRESETS = {
    sale: { title: "Fırsat Reyonu", pred: (p) => pct(p) > 0 },
    top: { title: "En beğenilenler", pred: (p) => (p.rating || 0) >= 4, sort: "rate" },
    coats: { title: "Kadın dış giyim", pred: (p) => p.zone === "Z-KAD" && /kaban|mont|ceket|trençkot/i.test(p.name) },
    mjeans: { title: "Erkek jean", pred: (p) => p.zone === "Z-ERK" && /jean/i.test(p.name) },
    kids: { title: "Çocuk & Bebek", pred: (p) => p.zone === "Z-COC" || p.zone === "Z-BEB" },
    home: { title: "Ev & Yaşam", pred: (p) => p.zone === "Z-EV" }
  };
  const BANNERS = [
    { key: "coats", eye: "Yeni sezon", title: "Kaban & Mont", sub: "Kadın Giyim · Zemin Kat", col: "#193db0" },
    { key: "sale", eye: "Fırsat Reyonu", title: "%30'a varan indirim", sub: "Zemin Kat · örnek kampanya", col: "#c8102e" },
    { key: "mjeans", eye: "Erkek", title: "Jean koleksiyonu", sub: "Erkek Giyim · 1. Kat", col: "#0f2a85" },
    { key: "kids", eye: "Çocuk & Bebek", title: "Okul ve oyun için", sub: "1. Kat", col: "#0a7a6a" }
  ];
  function rail(list, max = 12) { return list.slice(0, max).map(card).join(""); }
  function renderHome() {
    const ps = all();
    // Konum şeridi
    const pos = Nav.state.pos;
    $("storeStrip").innerHTML = `<span class="si">${PIN}</span><span class="st"><b>${pos ? `${esc(nearestPlace(pos))} yakınındasın` : "LCY2 Mersin mağazasındasın"}</b><small><span class="open">Açık</span> · 10:00–22:00 · ${S.floors.length} kat · ${ps.length} ürün</small></span><span class="go">Harita ›</span>`;
    // Kampanya şeridi: her pano o grubun gerçek ürün fotoğraflarıyla
    $("banners").innerHTML = BANNERS.map((b, bi) => {
      const items = ps.filter(PRESETS[b.key].pred).slice(0, 2);
      return `<button class="banner" data-open="${b.key}" style="--bcol:${b.col};background:${b.col}">
        <span class="bimgs">${items.map((p) => `<img src="img/t/${esc(p.sku)}.jpg" alt="" ${bi === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" data-fb${p.img ? ` data-remote="${esc(p.img)}"` : ""}>`).join("")}</span>
        <span class="btxt"><span class="beye">${esc(b.eye)}</span><span class="btitle">${esc(b.title)}</span><span class="bsub">${esc(b.sub)}</span><span class="bcta">Ürünlere bak</span></span>
      </button>`;
    }).join("");
    $("bannerDots").innerHTML = BANNERS.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("");
    document.querySelector(".home-body").classList.add("ready");
    // Reyon çemberleri
    $("catCircles").innerHTML = sellZones.map((z) => {
      const p = ps.find((x) => x.zone === z.id);
      return `<button class="cat-circle${z.id === "Z-FRS" ? " sale" : ""}" data-zone="${z.id}"><div class="cc"><div style="${p ? tint(p) : ""}">${p ? svgOf(p) + photo(p) : ""}</div></div><span>${esc(z.name.replace(" Giyim", ""))}</span></button>`;
    }).join("");
    $("railSale").innerHTML = rail(ps.filter(PRESETS.sale.pred));
    $("railTop").innerHTML = rail(ps.filter((p) => p.rating).sort((a, b) => b.rating - a.rating));
    $("railCoats").innerHTML = rail(ps.filter(PRESETS.coats.pred));
    const rec = recent.filter((s) => base[s]).map(product);
    $("recentBlock").hidden = !rec.length;
    $("railRecent").innerHTML = rail(rec);
  }
  $("banners").addEventListener("scroll", () => {
    const el = $("banners"), i = Math.round(el.scrollLeft / Math.max(1, el.firstElementChild ? el.firstElementChild.offsetWidth + 10 : 1));
    [...$("bannerDots").children].forEach((d, k) => d.classList.toggle("on", k === i));
  }, { passive: true });
  document.addEventListener("click", (e) => {
    const o = e.target.closest("[data-open]");
    if (o) { buzz(); openList({ preset: o.dataset.open }); return; }
    const z = e.target.closest("[data-zone]");
    if (z) { buzz(); openList({ zone: z.dataset.zone }); }
  });
  $("storeStrip").addEventListener("click", () => setTab("map"));
  $("searchOpen").addEventListener("click", () => { openList({ focus: true }); });

  // ================================================================ ÜRÜN LİSTESİ
  const cats = ["Tümü", ...new Set(window.PRODUCTS.map((p) => p.cat))];
  const list = { cat: "Tümü", sale: false, stock: false, zone: null, preset: null };
  function openList(o = {}) {
    list.cat = "Tümü"; list.sale = false; list.stock = false;
    list.zone = o.zone || null; list.preset = o.preset || null;
    $("q").value = o.q || "";
    $("sort").value = (o.preset && PRESETS[o.preset].sort) || "rec";
    renderChips();
    renderResults();
    setTab("list");
    $("tab-list").scrollTop = 0;
    if (o.focus) setTimeout(() => $("q").focus(), 60);
  }
  $("listBack").addEventListener("click", () => setTab("home"));
  // Filtre satırı arama çubuğunun hemen altına yapışsın (yükseklik ölçülür; arada boşluk kalmasın)
  (function () {
    const lb = document.querySelector("#tab-list .list-bar"), fb = document.querySelector("#tab-list .filter-bar");
    if (!lb || !fb) return;
    const fit = () => { fb.style.top = Math.floor(lb.getBoundingClientRect().height) - 1 + "px"; };
    fit();
    if ("ResizeObserver" in window) new ResizeObserver(fit).observe(lb);
  })();
  function renderChips() {
    const ctx = list.zone ? `<button class="chip active" data-clear="zone">${esc(zoneById[list.zone].name)} ✕</button>` :
      list.preset ? `<button class="chip active" data-clear="preset">${esc(PRESETS[list.preset].title)} ✕</button>` : "";
    $("chips").innerHTML = ctx +
      `<button class="chip toggle sale${list.sale ? " active" : ""}" data-t="sale" aria-pressed="${list.sale}">% İndirimli</button>` +
      `<button class="chip toggle stock${list.stock ? " active" : ""}" data-t="stock" aria-pressed="${list.stock}">Stokta</button><i class="chip-sep"></i>` +
      cats.map((c) => `<button class="chip${c === list.cat ? " active" : ""}" data-c="${esc(c)}">${esc(c)}</button>`).join("");
  }
  $("chips").addEventListener("click", (e) => {
    const b = e.target.closest(".chip");
    if (!b) return;
    buzz();
    if (b.dataset.t === "sale") list.sale = !list.sale;
    else if (b.dataset.t === "stock") list.stock = !list.stock;
    else if (b.dataset.clear) list[b.dataset.clear] = null;
    else list.cat = b.dataset.c;
    renderChips();
    renderResults();
  });
  $("q").addEventListener("input", renderResults);
  $("q").addEventListener("keydown", (e) => { if (e.key === "Enter") e.target.blur(); });
  $("qClear").addEventListener("click", () => { $("q").value = ""; renderResults(); $("q").focus(); });
  $("sort").addEventListener("change", renderResults);
  function renderResults() {
    const raw = $("q").value.trim();
    $("qClear").hidden = !raw;
    let ps = all().filter((p) => {
      if (list.cat !== "Tümü" && p.cat !== list.cat) return false;
      if (list.zone && p.zone !== list.zone) return false;
      if (list.preset && !PRESETS[list.preset].pred(p)) return false;
      if (list.sale && !pct(p)) return false;
      if (list.stock && !total(p)) return false;
      return true;
    });
    // Akıllı arama: eş anlamlı, yazım hatası, "38 beden", "500 tl altı", renk…
    const sr = window.Search.run(ps, raw, (p) => zoneById[p.zone].name);
    ps = sr.items;
    clearTimeout(renderResults.t);
    if (raw.length > 1) renderResults.t = setTimeout(() => track("search", { q: raw.slice(0, 60), n: ps.length }), 1500);
    const s = $("sort").value;
    if (s === "asc") ps.sort((a, b) => a.price - b.price);
    else if (s === "desc") ps.sort((a, b) => b.price - a.price);
    else if (s === "rate") ps.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    else if (s === "off") ps.sort((a, b) => pct(b) - pct(a));
    $("listTitle").textContent = raw ? `"${raw}"` : list.zone ? zoneById[list.zone].name : list.preset ? PRESETS[list.preset].title : list.cat === "Tümü" ? "Tüm ürünler" : list.cat;
    $("count").textContent = `${ps.length} ürün`;
    const info = (sr.facets.length ? `<div class="sinfo"><span>Anladığım:</span>${sr.facets.map((f) => `<b>${esc(f)}</b>`).join("")}</div>` : "") +
      (sr.fixed ? `<div class="sinfo fix">${sr.fuzzy ? "Benzer sonuçlar gösteriliyor." : "Sonuç yok."} Bunu mu demek istedin: <button class="linkish" data-w="${esc(sr.fixed)}">${esc(sr.fixed)}</button></div>` : "");
    $("results").innerHTML = info + (ps.length ? ps.map(card).join("") :
      `<div class="empty"><b>${raw ? `"${esc(raw)}" için sonuç yok` : "Bu filtrelerle ürün yok"}</b>Başka bir kelime dene:
        <div class="chips">${["jean", "kaban", "elbise", "babet", "pijama", "sweatshirt"].map((w) => `<button class="chip" data-w="${w}">${w}</button>`).join("")}</div></div>`);
  }
  $("results").addEventListener("click", (e) => {
    const w = e.target.closest("[data-w]");
    if (w) { e.stopPropagation(); $("q").value = w.dataset.w; list.cat = "Tümü"; list.sale = list.stock = false; list.zone = list.preset = null; renderChips(); renderResults(); }
  });

  // ================================================================ REYONLAR
  function renderCats() {
    const ps = all();
    $("catList").innerHTML = S.floors.map((f) => `<div class="cat-floor">${f.name}</div>` + f.zones.filter((z) => !z.service).map((z) => {
      const items = ps.filter((p) => p.zone === z.id);
      const sale = items.filter((p) => pct(p)).length;
      return `<button class="cat-row" data-zone="${z.id}">
        <span class="cimgs">${items.slice(0, 3).map((p) => thumb(p)).join("")}</span>
        <span class="ct"><b><i class="zone-dot" style="background:${z.color}"></i>${esc(z.name)}</b><small>${items.length} ürün · ${(window.SHELVES[z.id] || []).length} raf${sale ? ` · ${sale} indirimli` : ""}</small></span>
        <span class="arr">›</span></button>`;
    }).join("")).join("");
  }

  // ================================================================ FAVORİLER
  function renderFavs() {
    const ps = [...favs].filter((s) => base[s]).map(product);
    const avail = ps.filter((p) => total(p) > 0);
    $("favTour").hidden = avail.length < 2;
    if (avail.length >= 2) {
      const { order, total: m } = planTour(avail);
      $("favTourTitle").textContent = "Hepsini tek turda topla";
      $("favTourSub").textContent = `${avail.length} ürün · ${order.length} durak · ${Math.round(m)} m · ~${Math.max(1, Math.round(m / 60))} dk yürüme`;
    }
    $("favGrid").innerHTML = ps.length ? ps.map(card).join("") :
      `<div class="empty"><b>Henüz favorin yok</b>Ürün kartlarındaki ♥ ile ekle; mağazada hangi rafta olduklarını burada görürsün.</div>`;
  }

  $("favTour").addEventListener("click", () => { buzz(); startTour(); });

  // ================================================================ ÜRÜN SAYFASI
  let current = null, sheetFloor = 0, selSize = null;
  function syncSheetFav() {
    const on = current && favs.has(current.sku);
    ["dFav", "dFav2"].forEach((id) => { $(id).classList.toggle("on", !!on); $(id).setAttribute("aria-label", on ? "Favorilerden çıkar" : "Favorilere ekle"); });
  }
  function openSheet(sku) {
    buzz();
    const p = product(sku);
    const z = zoneById[p.zone];
    current = p;
    selSize = null;
    recent = [sku, ...recent.filter((s) => s !== sku)].slice(0, 12);
    persist("reyonbul.recent", recent);
    const nm = C.splitName(p.name);
    $("dThumb").innerHTML = svgOf(p) + photo(p, true, true);
    setupHero(p);
    $("dThumb").setAttribute("style", tint(p));
    $("dBrand").textContent = nm.brand || p.cat;
    $("dTitle").textContent = nm.title;
    $("dMeta").innerHTML = `Ürün kodu ${esc(p.sku)}${p.rating ? ` · <span class="stars"><i>★</i> ${String(p.rating).replace(".", ",")}</span>` : ""}`;
    $("dPrice").innerHTML = priceHTML(p) + (pct(p) ? `<span class="off">%${pct(p)} indirim${p.promo ? " · örnek kampanya" : ""}</span>` : "");
    const t = total(p), avail = Object.entries(p.stock).filter(([, n]) => n > 0).map(([sz]) => sz);
    $("dStock").innerHTML = `${badge(p)}<span>${t ? `Bu mağazada ${t} adet · ${avail.length}/${Object.keys(p.stock).length} beden` : "Bu mağazada şu an yok"}</span>`;
    $("dNotice").hidden = t > 0;
    $("dNotice").textContent = "Bu ürün bu mağazada tükendi. Benzer ürünler aşağıda; personelden depo kontrolü isteyebilirsin.";
    // Renk seçenekleri: aynı ad, farklı renk
    const variants = all().filter((x) => x.name === p.name);
    $("dColorsWrap").hidden = variants.length < 2;
    $("dColorName").textContent = p.color;
    $("dColors").innerHTML = variants.map((v) => `<button class="swatch-btn${v.sku === p.sku ? " on" : ""}" data-variant="${v.sku}" aria-label="${esc(v.color)}">${thumb(v)}</button>`).join("");
    renderSizes();
    $("dWhereText").textContent = `${floorName(z.floor)} · ${z.name} · Raf ${p.shelf}`;
    $("dWhere").innerHTML = `<div><small>Kat</small><strong>${floorShort(z.floor)}</strong></div><div><small>Reyon</small><strong>${esc(z.name)}</strong></div><div><small>Raf</small><strong>${esc(p.shelf)}</strong></div>`;
    $("dFloors").innerHTML = S.floors.map((f) => `<button data-f="${f.id}">${floorShort(f.id)}</button>`).join("");
    sheetFloor = z.floor;
    drawMini(sheetFloor);
    const sim = all().filter((x) => x.zone === p.zone && x.sku !== p.sku && x.name !== p.name).slice(0, 10);
    $("dSimilarWrap").hidden = !sim.length;
    $("dSimilar").innerHTML = sim.map(card).join("");
    $("dSeen").textContent = `Raf bilgisi son doğrulama: ${ago(p.seen)} · ${p.src}`;
    $("dLink").hidden = !(p.url && /^https:\/\/www\.lcw\.com\//.test(p.url));
    if (p.url) $("dLink").href = p.url;
    syncSheetFav();
    const wasOpen = !$("sheet").hidden;
    $("sheet").hidden = false;
    document.querySelector(".sheet-scroll").scrollTop = 0;
    if (!wasOpen) { productSheet.open("full"); pushLayer("sheet", () => closeSheet(true)); }
    if (currentTab === "home") renderHome();
    $("dSpec").innerHTML = specHTML(p, false);
    $("dSpecWrap").hidden = !$("dSpec").innerHTML;
  }
  function renderSizes() {
    const p = current;
    $("dSizes").innerHTML = Object.entries(p.stock).map(([s, n]) =>
      `<button class="size${n === 0 ? " zero" : n <= 2 ? " low" : ""}${selSize === s ? " on" : ""}" data-size="${esc(s)}" aria-label="${esc(s)} beden, ${n ? n + " adet" : "yok"}">${esc(s)}</button>`).join("");
    const more = $("dSizeMore");
    if (selSize == null) { $("dSizeInfo").textContent = "Stoğu görmek için beden seç"; more.hidden = true; }
    else {
      const n = p.stock[selSize];
      $("dSizeInfo").textContent = n ? `${selSize}: ${n} adet · Raf ${p.shelf}` : `${selSize}: rafta yok`;
      const code = window.SYNTH && window.SYNTH.barcodes[p.sku] && window.SYNTH.barcodes[p.sku][selSize];
      const depot = (window.SYNTH && window.SYNTH.backroom[p.sku] && window.SYNTH.backroom[p.sku][selSize]) || 0;
      more.hidden = false;
      more.innerHTML = (code && window.Barcode ? window.Barcode.svg(code, { height: 40 }) : "") +
        (n ? `<span>${depot ? `Depoda da ${depot} adet var.` : "Depoda yok."}</span>` : depot ? `<span class="depot">Depoda ${depot} adet var.</span><button class="btn small primary" data-depot="1">Personelden iste</button>` : `<span>Depoda da yok. Diğer bedenlere ya da benzerlere bak.</span>`);
    }
  }
  $("dSizeMore").addEventListener("click", (e) => {
    if (!e.target.closest("[data-depot]") || !current) return;
    buzz();
    const reps = store("reyonbul.reports", []);
    reps.unshift({ at: Date.now(), sku: current.sku, zone: current.zone, shelf: current.shelf, done: false, id: "loc-" + Date.now(), kind: "depo", size: selSize });
    persist("reyonbul.reports", reps.slice(0, 50));
    if (window.Api) window.Api.pushReport({ sku: current.sku, zone: current.zone, shelf: current.shelf });
    track("depot", { sku: current.sku, size: selSize });
    renderReports();
    toast(`Talebin iletildi: ${selSize} beden depodan getirilecek. ${C.splitName(current.name).title} rafının (${current.shelf}) yanında bekleyebilirsin.`, 4200);
  });
  $("dSizes").addEventListener("click", (e) => { const b = e.target.closest("[data-size]"); if (!b) return; buzz(); selSize = selSize === b.dataset.size ? null : b.dataset.size; renderSizes(); });
  $("dColors").addEventListener("click", (e) => { const b = e.target.closest("[data-variant]"); if (b && b.dataset.variant !== current.sku) openSheet(b.dataset.variant); });
  // ---- 3D görüntüleyici (model-viewer): döndür, yakınlaştır, ön/arka/yan; "Odanda gör" (AR)
  let mvLoading = null, heroMode = "photo", heroSku = null;
  const loadMV = () => mvLoading || (mvLoading = new Promise((res, rej) => {
    const sc = document.createElement("script"); sc.src = "vendor/model-viewer.min.js"; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc);
  }));
  function modelOf(p) {
    if ((window.PRODUCT_MODELS || []).includes(p.sku)) return { url: `models/p/${p.sku}.glb`, kind: "product" };
    const v = window.GARMENT_VARIANTS && window.GARMENT_VARIANTS[p.sku];
    if (v) return { url: `models/g/${v}.glb`, kind: "garment" };
    return null;
  }
  const blobCache = {};
  async function resolveModel(url) {
    if (blobCache[url]) return blobCache[url];
    try { const r = await fetch(url, { method: "HEAD" }); if (r.ok) return (blobCache[url] = url); } catch (_) {}
    const t = await fetch(url + ".txt").then((r) => (r.ok ? r.text() : Promise.reject(new Error("model yok"))));
    const bin = atob(t.trim()), buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    return (blobCache[url] = URL.createObjectURL(new Blob([buf], { type: "model/gltf-binary" })));
  }
  function setupHero(p) {
    const m = modelOf(p);
    heroSku = p.sku;
    $("dHeroTabs").hidden = !m;
    setHero("photo");
  }
  async function setHero(mode) {
    heroMode = mode;
    $("dHeroTabs").querySelectorAll("button").forEach((b) => { const on = b.dataset.v === mode; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
    $("dThumb").hidden = mode === "3d";
    $("d3d").hidden = mode !== "3d";
    $("d3dBar").hidden = mode !== "3d";
    if (mode !== "3d" || !current) return;
    const p = current, m = modelOf(p);
    if (!m) return;
    $("d3d").innerHTML = '<div class="mv-hint">3D model yükleniyor…</div>';
    try {
      await loadMV();
      const src = await resolveModel(m.url);
      if (heroSku !== p.sku || heroMode !== "3d") return;
      const mv = document.createElement("model-viewer");
      mv.setAttribute("src", src);
      mv.setAttribute("alt", `${p.name} 3D modeli`);
      mv.setAttribute("camera-controls", ""); mv.setAttribute("touch-action", "pan-y");
      mv.setAttribute("shadow-intensity", "1"); mv.setAttribute("exposure", "1.05");
      mv.setAttribute("environment-image", "neutral"); mv.setAttribute("interaction-prompt", "auto");
      mv.setAttribute("camera-orbit", "-30deg 75deg auto");
      mv.setAttribute("ar", ""); mv.setAttribute("ar-modes", "webxr scene-viewer quick-look");
      mv.setAttribute("ar-placement", "floor"); mv.setAttribute("ar-scale", "fixed");
      mv.setAttribute("min-camera-orbit", "auto 5deg auto"); mv.setAttribute("max-camera-orbit", "auto 170deg auto");
      mv.addEventListener("load", () => {
        // Kıyafet modelleri renksiz gelir: ürünün rengini uygula
        if (m.kind === "garment" && mv.model) {
          const c = C.colorOf(p.color);
          const rgb = [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255].map((x) => Math.pow(x, 2.2));
          mv.model.materials.forEach((mat) => { mat.pbrMetallicRoughness.setBaseColorFactor([...rgb, 1]); mat.pbrMetallicRoughness.setRoughnessFactor(0.85); });
        }
        track("view3d", { sku: p.sku });
      });
      $("d3d").innerHTML = '<div class="mv-hint">Sürükle: döndür · iki parmak: yakınlaştır</div>';
      $("d3d").prepend(mv);
      $("dAR").hidden = false;
    } catch (e) {
      $("d3d").innerHTML = '<div class="mv-hint">3D model yüklenemedi</div>';
    }
  }
  $("dHeroTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { buzz(); setHero(b.dataset.v); } });
  $("d3dBar").addEventListener("click", (e) => {
    const mv = $("d3d").querySelector("model-viewer");
    const b = e.target.closest("button");
    if (!b || !mv) return;
    buzz();
    if (b.id === "dAR") {
      if (mv.canActivateAR) { track("ar", { sku: current && current.sku }); mv.activateAR(); }
      else toast("Bu cihazda/ortamda AR desteklenmiyor. Android'de Chrome, iPhone'da Safari ile ve https adresinde açın.", 4200);
      return;
    }
    mv.cameraOrbit = `${b.dataset.cam} auto`;
  });

  function closeSheet(viaBack) {
    if ($("sheet").hidden) return;
    if (document.documentElement.classList.contains("rack-split")) {          // bölünmüş görünümden çık: raf tam ekrana döner
      document.documentElement.classList.remove("rack-split");
      if (window.Rack3D && window.Rack3D.active()) window.Rack3D.dock(false);
    }
    productSheet.close(() => { $("sheet").hidden = true; });
    popLayer("sheet", viaBack);
  }
  $("dClose").addEventListener("click", () => closeSheet());
  $("sheetBackdrop").addEventListener("click", () => closeSheet());
  ["dFav", "dFav2"].forEach((id) => $(id).addEventListener("click", (e) => { e.stopPropagation(); if (current) toggleFav(current.sku); }));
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

  // ---------- Alt sayfa denetleyicisi: parmağı takip eder, duraklara oturur, hızlı atınca kapanır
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
      if (done) timer = setTimeout(done, anim ? 300 : 0);
    }
    panel.addEventListener("pointerdown", (e) => {
      moved = false;
      if (e.button > 0 || (o.canDrag && !o.canDrag(e, y))) return;
      y0 = e.clientY; startY = y; lastY = e.clientY; lastT = performance.now(); vel = 0; active = false;
    });
    window.addEventListener("pointermove", (e) => {
      if (y0 == null) return;
      const dy = e.clientY - y0;
      if (!active) { if (Math.abs(dy) < 7) return; active = moved = true; }
      let v = startY + dy;
      if (v < 0) v = -Math.sqrt(-v) * 3;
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
      if (o.onDismiss && proj > pts[pts.length - 1] + 110) { o.onDismiss(); return; }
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
  // Ürün sayfası tam ekran açılır; üst bölümden (fotoğraf / tutamaç) aşağı çekince kapanır
  const productSheet = BottomSheet($("sheetPanel"), {
    snaps: () => ({ full: 0 }),
    canDrag: (e, y) => {
      if (e.target.closest && e.target.closest(".hero3d, model-viewer, .hero-3dbar, .hero-tabs")) return false;   // 3D modeli döndürmek sayfayı sürüklemesin
      if (e.target.closest(".pd-bar") || e.target.closest("button:not(.sheet-grab)")) return false;
      const sc = document.querySelector(".sheet-scroll");
      return !!e.target.closest(".sheet-top") || (sc.scrollTop <= 0 && !!e.target.closest(".hero"));
    },
    onMove: (v, h) => { $("sheetBackdrop").style.opacity = String(Math.max(0, Math.min(1, 1 - v / h))); },
    onDismiss: () => closeSheet()
  });

  // Kat planı önizlemesi (2D)
  function drawMini(fid) {
    const p = current;
    const f = S.floors.find((x) => x.id === fid);
    const tz = zoneById[p.zone];
    let svg = `<rect x="1" y="1" width="${L.W - 2}" height="${L.H - 2}" rx="12" fill="none" stroke="var(--line)" stroke-width="2"/>`;
    let target = null;
    f.zones.forEach((z) => {
      const isT = z.id === p.zone;
      svg += `<g opacity="${!isT && tz.floor === fid ? 0.55 : 1}">
        <rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="6" fill="${z.color}" fill-opacity="${isT ? 0.24 : 0.12}" stroke="${z.color}" stroke-width="${isT ? 2 : 1}"/>
        <text x="${z.x + 8}" y="${z.y + 15}" font-size="11" font-weight="800" fill="var(--ink)">${esc(z.name)}</text>`;
      if (!z.service) shelfRects(z).forEach((r) => {
        const hit = isT && r.id === p.shelf;
        if (hit) target = r;
        svg += `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="3" fill="${hit ? "#e3000f" : "var(--surface)"}" stroke="${hit ? "#e3000f" : z.color}"/>
          <text x="${r.x + r.w / 2}" y="${r.y + r.h / 2 + 4}" font-size="10" text-anchor="middle" fill="${hit ? "#fff" : "var(--muted)"}" font-weight="${hit ? 800 : 600}">${r.id}</text>`;
      });
      svg += "</g>";
    });
    const path = Nav.route(Nav.state.pos || Nav.entrance(), spotOf(p)).filter((q) => q.floor === fid);
    if (path.length > 1) svg += `<polyline class="route" points="${path.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(" ")}" fill="none" stroke="#193db0" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (target && fid === tz.floor) svg += `<rect class="pulse" x="${target.x - 3}" y="${target.y - 3}" width="${target.w + 6}" height="${target.h + 6}" rx="5" fill="none" stroke="#e3000f" stroke-width="2.5"/>`;
    const me = Nav.state.pos;
    if (me && me.floor === fid) svg += `<circle cx="${me.x}" cy="${me.y}" r="11" fill="#193db0" opacity=".18"/><circle cx="${me.x}" cy="${me.y}" r="6" fill="#193db0" stroke="#fff" stroke-width="2"/>`;
    else if (fid === 0) { const g = L.anchorById.GIRIS; svg += `<text x="${g.x}" y="${g.y + 10}" font-size="10.5" text-anchor="middle" fill="var(--muted)" font-weight="800">Giriş ▲</text>`; }
    if (fid !== tz.floor) svg += `<text x="${L.W / 2}" y="${L.H - 8}" font-size="11.5" text-anchor="middle" fill="#e3000f" font-weight="800">Ürün ${floorName(tz.floor)}'ta · merdivenle ${tz.floor > fid ? "çıkın" : "inin"}</text>`;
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
      const files = ["vendor/three.min.js", "vendor/OrbitControls.js", "vendor/BufferGeometryUtils.js", "vendor/GLTFLoader.js", "js/garment-variants.js", "js/models3d.js", "js/map3d.js", "js/rack3d.js"];
      loading3D = files.reduce((pr, src) => pr.then(() => new Promise((res, rej) => {
        const sc = document.createElement("script"); sc.src = src; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc);
      })), Promise.resolve())
        // Blender modelleri: en çok 6 sn beklenir; gelmezse prosedürel modellerle açılır
        .then(() => window.Models3D && Promise.race([window.Models3D.load(), new Promise((r) => setTimeout(r, 6000))]))
        .then(() => !!window.Map3D).catch(() => !!window.Map3D);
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
    const continuing = !!mapView.route;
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
    track("route", { sku: r.product && r.product.sku, shelf: r.shelf });
    mapView.selected = null;
    mapView.manualFloor = null;
    mapView.collapsed = false;
    mapView.lastInstr = "";
    const spot = L.shelfSpot(r.zone, r.shelf);
    Nav.setTarget({ floor: spot.floor, x: spot.x, y: spot.y, label: mapView.route.label });
    $("app").classList.add("navigating");
    mapView.follow = true;
    if (!continuing) pushLayer("route", () => endRoute(true));
    if (currentTab !== "map") setTab("map"); else refreshMap(true);
  }

  // ---- Çok duraklı tur (favoriler) ve "Bulamadım"
  function nextStopOrEnd() {
    const r = mapView.route;
    const q = (r && r.queue) || [];
    if (!q.length) { if (r && r.stop) toast("Tur tamamlandı. İyi alışverişler!"); endRoute(); return; }
    const [next, ...rest] = q;
    Nav.simulate(false);
    startRoute({ ...next, queue: rest });
    toast(`Sıradaki: ${C.splitName(next.product.name).title}`);
  }
  function planTour(ps) {
    // Aynı raftakiler tek durak; en yakın komşu sıralaması (A* yürüme mesafesiyle)
    const stops = [];
    ps.forEach((p) => { const st = stops.find((x) => x.zone === p.zone && x.shelf === p.shelf); if (st) st.items.push(p); else stops.push({ zone: p.zone, shelf: p.shelf, product: p, items: [p] }); });
    let at = Nav.state.pos || Nav.entrance(), total = 0;
    const order = [], left = stops.slice();
    while (left.length) {
      let bi = 0, bd = Infinity;
      left.forEach((st, i) => { const sp = L.shelfSpot(st.zone, st.shelf); const d = Nav.pathLen(Nav.route(at, sp)); if (d < bd) { bd = d; bi = i; } });
      const st = left.splice(bi, 1)[0];
      total += bd; order.push(st); at = L.shelfSpot(st.zone, st.shelf);
    }
    order.forEach((st, i) => (st.stop = { i: i + 1, n: order.length }));
    return { order, total };
  }
  function startTour() {
    const ps = [...favs].filter((x) => base[x]).map(product).filter((p) => total(p) > 0);
    if (!ps.length) { toast("Favorilerindeki ürünlerin stoğu yok."); return; }
    const { order } = planTour(ps);
    const [first, ...rest] = order;
    startRoute({ ...first, queue: rest });
  }
  function reportNotFound() {
    const r = mapView.route, p = r && r.product;
    if (!p) return;
    const reps = store("reyonbul.reports", []);
    reps.unshift({ at: Date.now(), sku: p.sku, zone: r.zone, shelf: r.shelf, done: false, id: "loc-" + Date.now() });
    persist("reyonbul.reports", reps.slice(0, 50));
    if (window.Api) window.Api.pushReport({ sku: p.sku, zone: r.zone, shelf: r.shelf });
    track("notfound", { sku: p.sku, shelf: r.shelf });
    renderReports();
    toast("Personele iletildi. Benzer ürünlere bakabilirsin.", 3200);
    if ((r.queue || []).length) { nextStopOrEnd(); return; }
    endRoute();
    setTimeout(() => openSheet(p.sku), 250);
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
  $("mSearch").addEventListener("click", () => openList({ focus: true }));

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
    setWalk(false);
  }

  // ---------- Gezinti modu: mağazanın 3D ikizinde birinci şahıs dolaş, raftaki ürüne dokun → ürün sayfası
  function setWalk(on) {
    on = !!on;
    if (on && !(window.Map3D && window.Map3D.active())) { toast("Gezinti için 3D harita gerekli."); return; }
    mapView.walking = on;
    if (!on) mapView.walkAt = null;
    document.documentElement.classList.toggle("walk-mode", on);
    $("walkExit").hidden = !on;
    if (window.Map3D && window.Map3D.active() && window.Map3D.walking() !== on) window.Map3D.walk(on);
    if (on) { stopPick(); track("walk"); }
  }
  function onWalkPick(res) {
    const f = S.floors.find((x) => x.id === res.floor);
    let best = null, bd = 1e9;
    for (const z of f.zones) {
      if (z.service) continue;
      for (const r of shelfRects(z)) {
        const dx = Math.max(r.x - res.x, 0, res.x - (r.x + r.w)), dy = Math.max(r.y - res.y, 0, res.y - (r.y + r.h));
        const d = Math.hypot(dx, dy);
        if (d < bd) { bd = d; best = { zone: z.id, shelf: r.id }; }
      }
    }
    if (!best || bd > 9) { toast("Bu ünitede vitrin ürünleri var. Ürün bilgisi için bir rafa ya da askılığa dokun.", 2600); return; }
    const items = all().filter((p) => p.zone === best.zone && p.shelf === best.shelf);
    if (!items.length) { toast("Bu raf şu an boş.", 2000); return; }
    let pick = items[0];
    if (res.color != null && window.Models3D && window.Models3D.colorOf) {
      const c = new THREE.Color(res.color);
      let md = 1e9;
      items.forEach((p) => {
        const q = new THREE.Color(window.Models3D.colorOf(p.color));
        const d = (q.r - c.r) ** 2 + (q.g - c.g) ** 2 + (q.b - c.b) ** 2;
        if (d < md) { md = d; pick = p; }
      });
    }
    buzz();
    track("walk_pick", { sku: pick.sku, zone: best.zone, shelf: best.shelf });
    selectShelf(best, false);
    openSheet(pick.sku);
  }
  $("fWalk").addEventListener("click", () => { buzz(); setWalk(!mapView.walking); });
  $("walkExit").addEventListener("click", () => { buzz(); setWalk(false); });

  function mountKey(fl) { return `${fl}|${mapView.route ? mapView.route.zone + mapView.route.shelf : "-"}|${JSON.stringify(state.moves)}`; }
  function mount(fl) {
    mapView.mountedFloor = fl;
    mapView.mountedKey = mountKey(fl);
    mapView.lastSig = "";
    const tgt = mapView.route ? { zone: mapView.route.zone, shelf: mapView.route.shelf } : null;
    if (!window.Map3D) { draw2DStage(fl); return; }
    if (mapView.walking && window.Map3D.walking()) mapView.walkAt = window.Map3D.walkState();   // yeniden kurulumda yerini koru
    window.Map3D.show($("mapStage"), { store: S, zoneById, shelfRects, products: all(), target: tgt, targetSku: mapView.route && mapView.route.product ? mapView.route.product.sku : null, focusFloor: fl, fill: true, path: Nav.state.path, follow: mapView.follow });
    window.Map3D.onFollowChange((on) => { mapView.follow = on; if (!on) mapView.heading = false; syncFabs(); });
    window.Map3D.onTap(onMapTap);
    window.Map3D.onWalkPick(onWalkPick);
    window.Map3D.onWalkExit(() => setWalk(false));
    if (mapView.walking) window.Map3D.walk(true, mapView.walkAt);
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
    const sel = shelfAt(p);
    selectShelf(sel, false);
    if (sel) openRack(sel.zone, sel.shelf, null, lastTap);
  }

  // ---------- Raf önizleme: raf kullanıcının önünde büyür, kıyafetler askıda döner
  let lastTap = null;
  $("mapStage").addEventListener("pointerdown", (e) => { lastTap = { x: e.clientX, y: e.clientY }; }, true);
  let rackViaBack = false;
  // Kumaş, kalıp, ağırlık, bakım (sentetik: SYNTH.details)
  const CARE_ICON = {
    yika: '<svg viewBox="0 0 24 24"><path d="M3 7l2 12h14l2-12"/><path d="M3 7c2 1.6 4 1.6 6 0s4-1.6 6 0 4 1.6 6 0"/></svg>',
    utu: '<svg viewBox="0 0 24 24"><path d="M4 17h16l-2-7a3 3 0 0 0-3-2H8"/><path d="M4 17c0-4 3-7 7-7"/></svg>',
    kuru: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="12" cy="12" r="5"/></svg>',
    sil: '<svg viewBox="0 0 24 24"><path d="M4 16c4-6 12-6 16 0"/><path d="M6 20h12"/></svg>'
  };
  const careIcon = (t) => /yıka/i.test(t) ? CARE_ICON.yika : /ütü/i.test(t) ? CARE_ICON.utu : /kuru|kurut/i.test(t) ? CARE_ICON.kuru : CARE_ICON.sil;
  function specHTML(p, compact) {
    const d = window.SYNTH && window.SYNTH.details && window.SYNTH.details[p.sku];
    if (!d) return "";
    const fab = d.fabric.map(([k, v]) => `<span class="sp-fab">${k === "Kumaş" ? "" : `<em>${esc(k)}</em>`}${esc(v)}</span>`).join("");
    const rows = [
      `<div class="sp"><small>Kumaş</small><b>${fab}</b></div>`,
      d.fit ? `<div class="sp"><small>Kalıp</small><b>${esc(d.fit)}</b></div>` : "",
      `<div class="sp"><small>Renk</small><b><i class="sw" style="background:${C.hex(C.colorOf(p.color))}"></i>${esc(p.color)}</b></div>`,
      d.weight ? `<div class="sp"><small>Ağırlık</small><b>${esc(d.weight)}</b></div>` : "",
      `<div class="sp care"><small>Bakım</small><b>${d.care.map((c) => `<span class="ci">${careIcon(c)}${esc(c)}</span>`).join("")}</b></div>`,
      d.note ? `<div class="sp"><small>Not</small><b>${esc(d.note)}</b></div>` : "",
      compact ? "" : `<div class="sp"><small>Ürün kodu</small><b>${esc(p.sku)}</b></div>`
    ].join("");
    return `<div class="spec-grid${compact ? " compact" : ""}">${rows}</div>`;
  }
  function rackCard(p, i, n) {
    const nm = C.splitName(p.name), t = total(p), fav = favs.has(p.sku);
    const sizes = Object.entries(p.stock).map(([sz, k]) =>
      `<span class="rc-size${k === 0 ? " zero" : k <= 2 ? " low" : ""}" title="${esc(sz)}: ${k ? k + " adet" : "yok"}">${esc(sz)}${k > 0 && k <= 2 ? `<i>${k}</i>` : ""}</span>`).join("");
    return `<div class="rc-head">
        <span class="rc-img" style="${tint(p)}">${svgOf(p)}${photo(p)}</span>
        <div class="rc-t">${nm.brand ? `<small>${esc(nm.brand)}</small>` : ""}<b>${esc(nm.title)}</b><div class="rc-price">${priceHTML(p)}</div></div>
        <button class="rc-fav${fav ? " on" : ""}" data-act="fav" aria-pressed="${fav}" aria-label="Favorilere ekle">${HEART}</button>
      </div>
      <div class="rc-stock"><span class="${t ? "ok" : "no"}">${t ? `Bu rafta ${t} adet` : "Bu mağazada tükendi"}</span><span class="rc-count">${i + 1} / ${n}</span></div>
      <div class="rc-sizes">${sizes}</div>
      ${specHTML(p, true)}
      <div class="rc-act"><button class="btn primary" data-act="route">Beni bu rafa götür</button><button class="btn" data-act="sheet">Ürün ayrıntısı</button><button class="btn icon360" data-act="inspect" aria-label="360° incele">360°</button></div>`;
  }
  function openRack(zone, shelf, sku, origin) {
    if (!window.Rack3D) return;
    const items = all().filter((p) => p.zone === zone && p.shelf === shelf);
    if (!items.length) return;
    const z = zoneById[zone];
    const start = Math.max(0, sku ? items.findIndex((p) => p.sku === sku) : Math.floor((items.length - 1) / 2));
    track("rack", { zone, shelf });
    window.Rack3D.open({
      items, start, origin,
      title: `${z.name} · Raf ${shelf}`,
      sub: `${floorName(z.floor)} · ${items.length} ürün`,
      card: rackCard,
      onAction(act, p) {
        buzz();
        if (act === "fav") {
          toggleFav(p.sku);
          const b = document.querySelector(".rack .rc-fav");
          if (b) { const on = favs.has(p.sku); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); }
        } else if (act === "sheet") {
          // Bölünmüş görünüm: raf kenarda kalır (kaydırılabilir), ürün ayrıntısı yanında büyük
          document.documentElement.classList.add("rack-split");
          window.Rack3D.dock(true);
          openSheet(p.sku);
        } else if (act === "inspect") {
          if (window.Rack3D && window.Rack3D.inspect) window.Rack3D.inspect(true);
        }
        else if (act === "route") {
          window.Rack3D.close();
          if (mapView.route && mapView.route.zone === p.zone && mapView.route.shelf === p.shelf) return;
          setTimeout(() => startRoute({ product: p, zone: p.zone, shelf: p.shelf }), 380);
        }
      },
      onFocus(p, docked) { if (docked) openSheet(p.sku); },
      onClose() {
        popLayer("rack", rackViaBack); rackViaBack = false;
        if (document.documentElement.classList.contains("rack-split")) { document.documentElement.classList.remove("rack-split"); closeSheet(); }
      }
    });
    pushLayer("rack", () => { rackViaBack = true; window.Rack3D.close(); });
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
    if (s.sim && s.sim.n) {
      const mean = (s.sim.err / s.sim.n).toFixed(1);
      return Nav.simulating() ? `<b>Demo · beacon + adım</b>${acc} · anlık hata ${(s.sim.now || 0).toFixed(1)} m · ort. ${mean} m`
        : `<b>Demo bitti</b> · ortalama konum hatası ${mean} m · en çok ${s.sim.max.toFixed(1)} m`;
    }
    if (Nav.simulating()) return `<b>Demo yürüyüş</b> · ${esc(nearestPlace(s.pos))}`;
    if (s.source === "ble") return `<b class="ok">Beacon${s.sensors === "on" ? " + adım" : ""}</b>${acc} · ${esc(nearestPlace(s.pos))}`;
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
      $("mRouteThumb").innerHTML = p ? svgOf(p) + photo(p) : "";
      $("mRouteThumb").setAttribute("style", p ? tint(p) : "");
      $("mRouteName").textContent = p ? C.splitName(p.name).title : route.label;
      $("mRouteSub").innerHTML = (route.stop ? `<span class="stop-badge">${route.stop.i}/${route.stop.n}</span>` : "") + esc(`${floorName(zoneById[route.zone].floor)} · ${route.label}`);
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
        const more = (route.queue || []).length;
        if (s.arrived) actions = btn("done", more ? `Buldum · sıradaki (${more})` : "Buldum", true) + btn("rack", "Rafa bak") + (route.product ? btn("notfound", "Bulamadım") : "");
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
      shelfHTML = items.length ? items.map(card).join("") : '<div class="none">Bu rafta kayıtlı ürün yok. Personel ekranından ürün atanabilir.</div>';
      actions = btn("goShelf", "Buraya git", true) + (items.length ? btn("rackSel", "Rafı aç") : "");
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
    if (route && s.arrived && mapView.collapsed && !mapView.openedOnArrive) { mapView.collapsed = false; mapView.openedOnArrive = true; }   // vardın: butonlar görünsün
    if (route && !s.arrived) mapView.openedOnArrive = false;
    syncToggle();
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
  $("mActions").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-a]");
    if (!b) return;
    buzz();
    const a = b.dataset.a;
    if (a === "qr") openQR();
    else if (a === "pick") startPick();
    else if (a === "atEntrance") { Nav.setPosition(L.anchorById.GIRIS, "map"); mapView.manualFloor = null; mapView.follow = true; refreshMap(); window.Map3D && window.Map3D.follow(true); }
    else if (a === "sim") { mapView.manualFloor = null; Nav.simulate(true, "beacon"); mapView.follow = true; window.Map3D && window.Map3D.follow(true); syncFabs(); }
    else if (a === "simstop") Nav.simulate(false);
    else if (a === "floor") Nav.changeFloor(Nav.state.target.floor);
    else if (a === "done") { buzz([20, 40, 20]); track("found", { sku: mapView.route && mapView.route.product && mapView.route.product.sku }); nextStopOrEnd(); }
    else if (a === "notfound") reportNotFound();
    else if (a === "rack" && mapView.route) { const r = b.getBoundingClientRect(); openRack(mapView.route.zone, mapView.route.shelf, mapView.route.product && mapView.route.product.sku, { x: r.left + r.width / 2, y: r.top }); }
    else if (a === "detail") { const p = mapView.route && mapView.route.product; endRoute(); if (p) openSheet(p.sku); }
    else if (a === "rackSel" && mapView.selected) { const r = b.getBoundingClientRect(); openRack(mapView.selected.zone, mapView.selected.shelf, null, { x: r.left + r.width / 2, y: r.top }); }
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
    onSnap: (v) => { mapView.collapsed = v > 1; syncToggle(); }
  });
  // iPhone'da alt kenardan aşağı kaydırmak "tek el modu"nu açar; kart bu yüzden dokunarak
  // küçültülüp büyütülür, haritayla oynayınca da kendiliğinden küçülür.
  function setCollapsed(v) {
    if (mapView.collapsed === v) return;
    mapView.collapsed = v;
    syncToggle();
    cardSheet.snap(v ? "peek" : "open");
  }
  function syncToggle() {
    $("mcard").classList.toggle("collapsed", !!mapView.collapsed);
    $("mToggle").setAttribute("aria-expanded", String(!mapView.collapsed));
    $("mToggle").setAttribute("aria-label", mapView.collapsed ? "Kartı büyüt" : "Kartı küçült");
  }
  $("mGrab").addEventListener("click", () => { buzz(); setCollapsed(!mapView.collapsed); });
  $("mToggle").addEventListener("click", (e) => { e.stopPropagation(); buzz(); setCollapsed(!mapView.collapsed); });
  document.querySelector("#mcard .mcard-head").addEventListener("click", (e) => {
    if (e.target.closest("button")) return;
    buzz(); setCollapsed(!mapView.collapsed);
  });
  // Haritada kaydırma / yakınlaştırma başlayınca kartı küçült
  (function () {
    let sx = 0, sy = 0, down = false, done = false;
    const st = $("mapStage");
    st.addEventListener("pointerdown", (e) => { down = true; done = false; sx = e.clientX; sy = e.clientY; }, true);
    st.addEventListener("pointermove", (e) => {
      if (!down || done || mapView.collapsed) return;
      if (Math.hypot(e.clientX - sx, e.clientY - sy) > 14) { done = true; setCollapsed(true); }
    }, true);
    const up = () => { down = false; };
    st.addEventListener("pointerup", up, true); st.addEventListener("pointercancel", up, true);
  })();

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
  $("qrList").addEventListener("change", (e) => { const a = L.anchorById[e.target.value]; if (a) handleScan(a.id); });

  $("qrClose").addEventListener("click", () => closeQR());
  $("qrX").addEventListener("click", () => closeQR());

  // ---- Barkod dizini (EAN-13 → ürün + beden)
  const eanIndex = {};
  if (window.SYNTH) Object.entries(window.SYNTH.barcodes).forEach(([sku, m]) => Object.entries(m).forEach(([size, code]) => { if (base[sku]) eanIndex[code] = { sku, size }; }));
  const findEan = (text) => eanIndex[String(text).trim()] || null;

  // Tarayıcı modları: "any" (konum QR + ürün barkodu), "product" (müşteri barkodu), "assign" (personel: ürün → raf)
  let scanMode = "any", assignSku = null, assignSize = null;
  const SCAN_MSG = {
    any: "Raf QR'ını ya da ürün etiketindeki barkodu çerçeveye getir",
    product: "Ürün etiketindeki barkodu çerçeveye getir (yatay tut)",
    assign: "1/2 · Ürün etiketindeki barkodu okut"
  };
  async function openQR(mode) {
    scanMode = typeof mode === "string" ? mode : "any";
    assignSku = null; assignSize = null;
    $("qr").hidden = false;
    $("qr").classList.toggle("wide", scanMode !== "any");
    pushLayer("qr", () => closeQR(true));
    $("qrMsg").textContent = SCAN_MSG[scanMode];
    $("qrList").hidden = scanMode === "product";
    $("qrList").value = "";
    seenCode = ""; seenN = 0;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { $("qrMsg").textContent = "Kamera kullanılamıyor. Ürün kodunu aramadan yazabilir ya da noktayı listeden seçebilirsin."; return; }
    try {
      qrStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      if ($("qr").hidden) { qrStream.getTracks().forEach((t) => t.stop()); qrStream = null; return; }
      const v = $("qrVideo");
      v.srcObject = qrStream;
      await v.play();
      try { const t = qrStream.getVideoTracks()[0], c = t.getCapabilities ? t.getCapabilities() : {}; if (c.focusMode && c.focusMode.includes("continuous")) await t.applyConstraints({ advanced: [{ focusMode: "continuous" }] }); } catch (_) {}
      if ("BarcodeDetector" in window && !detector) {
        try {
          const sup = BarcodeDetector.getSupportedFormats ? await BarcodeDetector.getSupportedFormats() : ["qr_code"];
          detector = new BarcodeDetector({ formats: ["qr_code", "ean_13"].filter((f) => sup.includes(f)) });
          detector.ean = sup.includes("ean_13");
        } catch (_) { detector = null; }
      }
      if (!window.jsQR) await loadScript("vendor/jsQR.js").catch(() => {});
      scanLoop();
    } catch (_) {
      $("qrMsg").textContent = "Kamera izni yok. " + (scanMode === "product" ? "Ürün kodunu aramaya yazabilirsin." : "Aşağıdan bulunduğun noktayı seç.");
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
  let lastScan = 0, busy = false, seenCode = "", seenN = 0;
  // Aynı kod art arda iki karede okunmadan kabul edilmez (yanlış okumaya karşı)
  function confirmCode(text) {
    if (text === seenCode) seenN++; else { seenCode = text; seenN = 1; }
    return seenN >= 2 || !/^\d{13}$/.test(text);
  }
  function scanLoop(now = 0) {
    qrRaf = requestAnimationFrame(scanLoop);
    if (busy || now - lastScan < 120) return;
    lastScan = now;
    const v = $("qrVideo");
    if (!v.videoWidth) return;
    const take = (text) => { if (text && confirmCode(text)) handleScan(text); };
    if (detector) {
      busy = true;
      detector.detect(v).then((r) => { busy = false; if (r && r[0]) take(r[0].rawValue); else if (!detector.ean) softDecode(v, take); }).catch(() => { busy = false; });
      return;
    }
    softDecode(v, take);
  }
  let flip = 0;
  function softDecode(v, take) {
    flip++;
    // Barkod: görüntünün orta bandı yüksek çözünürlükte; QR: küçültülmüş tam kare (dönüşümlü)
    if (scanMode !== "any" || flip % 2) {
      const sw = v.videoWidth * 0.9, sh = v.videoHeight * 0.45, sx = (v.videoWidth - sw) / 2, sy = (v.videoHeight - sh) / 2;
      const w = Math.min(1100, Math.round(sw)), h = Math.round(sh * w / sw);
      qc.width = w; qc.height = h;
      qx.drawImage(v, sx, sy, sw, sh, 0, 0, w, h);
      const code = window.Barcode && window.Barcode.decode(qx.getImageData(0, 0, w, h));
      if (code) { take(code); return; }
      if (scanMode === "product") return;
    }
    if (window.jsQR) {
      const w = 400, h = Math.round(v.videoHeight * w / v.videoWidth);
      qc.width = w; qc.height = h;
      qx.drawImage(v, 0, 0, w, h);
      const r = window.jsQR(qx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
      if (r) take(r.data);
    }
  }
  function handleScan(text) {
    const hit = findEan(text);
    const a = hit ? null : L.parseAnchor(text);
    if (scanMode === "assign") {
      if (!assignSku) {
        if (!hit) { $("qrMsg").textContent = a ? "Önce ürün barkodunu okut, sonra rafın QR'ını." : "Bu barkod sistemde yok."; return; }
        assignSku = hit.sku; assignSize = hit.size;
        buzz([15, 30, 15]);
        seenCode = ""; seenN = 0;
        $("qr").classList.remove("wide");
        $("qrMsg").innerHTML = `<b>${esc(C.splitName(base[hit.sku].name).title)}</b> · ${esc(hit.size)}<br>2/2 · Şimdi ürünü koyduğun rafın QR'ını okut`;
        $("qrList").hidden = false;
        return;
      }
      if (!a || !a.zone) { $("qrMsg").textContent = hit ? "Bu bir ürün barkodu; rafın QR'ını okut." : "Bu bir raf QR'ı değil."; return; }
      const sku = assignSku;
      closeQR();
      move(sku, a.zone, a.id, `${staffLabel()} · barkod + raf QR`);
      $("sSku").value = sku; $("sZone").value = a.zone; fillShelves(); $("sShelf").value = a.id;
      $("sMsg").className = "msg ok";
      $("sMsg").textContent = `Kaydedildi: ${base[sku].name} (${assignSize}) → ${floorName(a.floor)} · ${a.label}`;
      toast(`Rafa atandı: ${a.label}`);
      buzz([20, 40, 20]);
      track("assign", { sku, shelf: a.id });
      return;
    }
    if (hit) { closeQR(); scannedProduct(hit); return; }
    if (a && scanMode !== "product") { gotAnchor(a); return; }
    $("qrMsg").textContent = /^\d{8,14}$/.test(text) ? "Bu barkod bu mağazanın ürünlerinde yok." : "Bu kod bir mağaza noktası ya da ürün değil.";
  }
  function scannedProduct(hit) {
    buzz([15, 30, 15]);
    track("scan", { sku: hit.sku, size: hit.size });
    openSheet(hit.sku);
    selSize = hit.size;
    renderSizes();
    const n = product(hit.sku).stock[hit.size] || 0;
    toast(`${hit.size} beden · ${n ? `bu mağazada ${n} adet` : "bu mağazada kalmadı, diğer bedenlere bak"}`, 3200);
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
  function move(sku, zone, shelf, src, isUndo) {
    const before = product(sku);
    const prev = state.moves[sku] ? { ...state.moves[sku] } : null;
    state.moves[sku] = { zone, shelf, at: Date.now(), src };
    state.log.unshift({ at: Date.now(), sku, from: `${before.zone}/${before.shelf}`, to: `${zone}/${shelf}`, src });
    state.log = state.log.slice(0, 30);
    save();
    if (window.Api) window.Api.pushMove({ sku, zone, shelf, src }).then((r) => { if (r && r.ok === false) toast(r.status === 401 ? "Sunucu PIN'i kabul etmedi; değişiklik yalnızca bu telefonda." : "Sunucu değişikliği reddetti: " + (r.error || r.status)); });
    if (!isUndo) {
      lastMove = { sku, prevZone: before.zone, prevShelf: before.shelf, hadOverride: !!prev };
      setTimeout(() => toast(`Kaydedildi: Raf ${shelf}`, 5000, { label: "Geri al", fn: undoMove }), 50);
    }
    renderLog();
    refreshLists();
  }
  let lastMove = null;
  function undoMove() {
    if (!lastMove) return;
    const m = lastMove; lastMove = null;
    move(m.sku, m.prevZone, m.prevShelf, `${staffLabel()} · geri alındı`, true);
    if (!m.hadOverride) { delete state.moves[m.sku]; save(); refreshLists(); }
    toast("Geri alındı");
  }
  $("wipeLocal").addEventListener("click", () => {
    if (!confirm("Favoriler, son bakılanlar, konum ve tercihler bu telefondan silinsin mi?")) return;
    try { Object.keys(localStorage).filter((k) => k.startsWith("reyonbul.")).forEach((k) => localStorage.removeItem(k)); sessionStorage.clear(); } catch (_) {}
    location.reload();
  });
  $("sSave").addEventListener("click", () => {
    const sku = $("sSku").value.trim().toUpperCase();
    const msg = $("sMsg");
    if (!base[sku]) { msg.className = "msg err"; msg.textContent = "Bu SKU bulunamadı. Listeden seç ya da kodu kontrol et."; return; }
    move(sku, $("sZone").value, $("sShelf").value, `${staffLabel()} · elle`);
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
  $("sReset").addEventListener("click", () => { state = { moves: {}, log: [] }; save(); renderLog(); refreshLists(); $("sMsg").textContent = ""; });
  function renderReports() {
    const reps = store("reyonbul.reports", []).filter((r) => base[r.sku]);
    const open = reps.filter((r) => !r.done).length;
    $("repCount").hidden = !open; $("repCount").textContent = open;
    $("reports").innerHTML = reps.map((r, i) => `<li class="rep${r.done ? " done" : ""}"><span><time>${new Date(r.at).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}</time>
      <b>${esc(base[r.sku].name)}</b><br><span class="hint">${esc(zoneById[r.zone].name)} · Raf ${esc(r.shelf)} · ${r.kind === "depo" ? `depodan ${esc(r.size || "")} beden istendi` : "müşteri bulamadı"}${r.done && r.doneBy ? ` · ${esc(r.doneBy)}` : ""}</span></span>
      ${r.done ? '<span class="hint">Çözüldü</span>' : `<button class="btn small" data-rep="${i}">Kontrol ettim</button>`}</li>`).join("") || '<li class="hint">Bildirim yok.</li>';
  }
  $("reports").addEventListener("click", (e) => {
    const b = e.target.closest("[data-rep]"); if (!b) return;
    const reps = store("reyonbul.reports", []), r = reps[+b.dataset.rep];
    if (r) { r.done = true; r.doneBy = staff && staff.id; if (window.Api && r.id && !/^(seed|loc)-/.test(r.id)) window.Api.resolveReport(r.id); }
    persist("reyonbul.reports", reps); renderReports();
  });
  if (window.Beacons) {
    $("bnTotal").textContent = Beacons.list.length;
    $("bnCount").textContent = Beacons.list.filter((b) => b.floor === 0).length;
    $("bnTest").addEventListener("click", () => {
      $("bnOut").hidden = false; $("bnOut").innerHTML = '<p>Hesaplanıyor…</p>';
      setTimeout(() => {
        const r = Beacons.benchmark(300);
        $("bnOut").innerHTML = `<div><b>${r.median.toFixed(1)} m</b><span>ortanca hata</span></div><div><b>${r.p90.toFixed(1)} m</b><span>%90 bu hatanın altında</span></div>
          <div><b>%${Math.round(r.floor * 100)}</b><span>kat doğru tespit</span></div><div><b>${r.beacons}</b><span>beacon</span></div>
          <p>Yalnızca beacon ile, 3 sn ölçüm. Adım sayarla birleşince ve rafa yaklaştıkça hata düşer. Gerçek değerler kurulumdan sonra kalibrasyon turuyla ölçülmeli.</p>`;
      }, 30);
    });
    $("bnScan").addEventListener("click", async () => {
      const r = await Beacons.startWebScan();
      toast(r === "on" ? "Tarama açık: RB-… adlı beacon'lar dinleniyor." : r === "denied" ? "Bluetooth taraması reddedildi." : "Bu tarayıcı BLE taramasını desteklemiyor. Native uygulamada çalışacak.", 3600);
    });
  }
  function refreshLists() { if (currentTab === "list") renderResults(); renderHome(); }
  const label = (zs) => { const [zid, sh] = zs.split("/"); return `${zoneById[zid].name} ${sh}`; };
  function renderLog() {
    $("log").innerHTML = state.log.map((l) => `<li><time>${new Date(l.at).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}</time>
      <b>${esc(base[l.sku].name)}</b>: ${esc(label(l.from))} → ${esc(label(l.to))}<br><span class="hint">${esc(l.src)}</span></li>`).join("") || '<li class="hint">Henüz hareket yok.</li>';
  }

  // ================================================================ PERSONEL GİRİŞİ
  let staff = null;
  try { const id = sessionStorage.getItem("reyonbul.staff"); staff = window.SYNTH && window.SYNTH.staff.find((x) => x.id === id) || null; } catch (_) {}
  function staffLabel() { return staff ? `${staff.name} (${staff.role})` : "Personel"; }
  function renderStaffGate() {
    $("staffLogin").hidden = !!staff;
    $("staffBody").hidden = !staff;
    if (!staff) return;
    $("whoAv").textContent = staff.name.split(" ").map((w) => w[0]).join("").slice(0, 2);
    $("whoName").textContent = staff.name;
    $("whoRole").textContent = `${staff.role} · ${staff.zones === "*" ? "tüm reyonlar" : staff.zones.map((z) => zoneById[z] ? zoneById[z].name : z).join(", ")}`;
    renderSync();
  }
  $("pinForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const pin = $("pin").value.trim();
    const who = window.SYNTH && window.SYNTH.staff.find((x) => x.pin === pin);
    if (!who) { $("pinMsg").className = "msg err"; $("pinMsg").textContent = "PIN hatalı."; buzz([40, 30, 40]); return; }
    staff = who;
    try { sessionStorage.setItem("reyonbul.staff", who.id); } catch (_) {}
    if (window.Api) window.Api.setStaffPin(pin);
    $("pin").value = ""; $("pinMsg").textContent = "";
    track("staff_login", { role: who.role });
    renderStaffGate();
    toast(`Hoş geldin ${who.name.split(" ")[0]}`);
  });
  $("logout").addEventListener("click", () => {
    staff = null;
    try { sessionStorage.removeItem("reyonbul.staff"); } catch (_) {}
    if (window.Api) window.Api.setStaffPin(null);
    renderStaffGate();
  });
  $("sScan").addEventListener("click", () => openQR("assign"));
  $("scanBtn").addEventListener("click", () => openQR("product"));
  $("listScan").addEventListener("click", () => openQR("product"));
  renderStaffGate();

  // ================================================================ SUNUCU SENKRONU
  function renderSync() {
    const m = window.Api ? window.Api.mode() : "local";
    const el = $("syncLine");
    el.className = "sync" + (m === "online" ? " on" : m === "reconnecting" ? " re" : "");
    el.innerHTML = `<i></i>${m === "online" ? "Sunucuya bağlı · değişiklikler tüm telefonlarda anında görünür" : m === "reconnecting" ? "Sunucuya yeniden bağlanıyor…" : "Yerel mod · sunucu yok, değişiklikler yalnızca bu telefonda"}`;
  }
  if (window.Api) {
    window.Api.onMode(() => renderSync());
    window.Api.onChange((st) => {
      state.moves = st.moves || {};
      state.log = (st.log || []).slice().sort((x, y) => y.at - x.at).slice(0, 30);
      save();
      persist("reyonbul.reports", (st.reports || []).map((r) => ({ ...r, doneBy: r.doneBy })));
      renderLog(); renderReports(); refreshLists();
      if (currentTab === "map") refreshMap();
    });
    window.Api.init().then(renderSync).catch(() => {});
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

  // ================================================================ Görünür alan
  let embedded = false;
  try { embedded = window.top !== window.self; } catch (_) { embedded = true; }
  document.documentElement.classList.toggle("embedded", embedded);
  // iOS/gömülü görüntüleyicide belge kayabiliyor ve dvh yanlış ölçülebiliyor: yüksekliği gerçek
  // görünür alandan al, belge kaydırmasını hep sıfırla.
  // Gömülü görüntüleyici iframe'i ekrandan uzun ya da kaymış yerleştirebilir: IntersectionObserver
  // (kök verilmezse en üst pencereye göre ölçer) sayfanın ekranda gerçekten görünen kısmını verir.
  let visible = null;
  try {
    if (window.top !== window && "IntersectionObserver" in window) {
      const probe = document.createElement("div");
      probe.setAttribute("aria-hidden", "true");
      probe.style.cssText = "position:fixed;left:0;top:0;width:2px;height:100%;opacity:0;pointer-events:none;z-index:-1";
      document.body.appendChild(probe);
      new IntersectionObserver(([e]) => {
        const r = e.intersectionRect, full = e.boundingClientRect.height;
        visible = e.isIntersecting && r.height > 240 && full - r.height > 8 ? { top: Math.max(0, Math.round(r.top)), h: Math.round(r.height) } : null;
        fitViewport();
      }, { threshold: Array.from({ length: 101 }, (_, i) => i / 100) }).observe(probe);
    }
  } catch (_) {}
  function fitViewport() {
    const vv = window.visualViewport;
    let h = Math.round(Math.min(window.innerHeight || 1e9, document.documentElement.clientHeight || 1e9, vv ? vv.height + vv.offsetTop : 1e9));
    let top = 0;
    if (visible) { top = visible.top; h = Math.min(h - top, visible.h); }
    document.documentElement.style.setProperty("--app-top", top + "px");
    if (h > 200 && h < 1e9) document.documentElement.style.setProperty("--app-h", h + "px");
    if (window.scrollY || window.scrollX || document.scrollingElement.scrollTop) window.scrollTo(0, 0);
    if (window.Map3D && window.Map3D.active() && window.Map3D.resize) window.Map3D.resize();
  }
  fitViewport();
  ["resize", "orientationchange", "pageshow"].forEach((ev) => window.addEventListener(ev, () => { fitViewport(); setTimeout(fitViewport, 250); }));
  if (window.visualViewport) { visualViewport.addEventListener("resize", fitViewport); visualViewport.addEventListener("scroll", fitViewport); }
  window.addEventListener("scroll", () => { if (window.scrollY) window.scrollTo(0, 0); }, { passive: true });
  document.addEventListener("focusout", () => setTimeout(fitViewport, 120));

  // ================================================================ Çevrimdışı göstergesi
  const offEl = document.createElement("div");
  offEl.className = "offline-chip"; offEl.setAttribute("role", "status");
  offEl.textContent = "Çevrimdışı · harita ve ürünler önbellekten";
  document.body.appendChild(offEl);
  const syncOnline = () => offEl.classList.toggle("on", navigator.onLine === false);
  addEventListener("online", syncOnline); addEventListener("offline", syncOnline); syncOnline();

  // ================================================================ Başlangıç
  renderHome();
  syncFavUI();
  renderReports();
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

  window.App = { setTab, openSheet, startRoute, endRoute, mapView, openRack };
})();
