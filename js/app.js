(() => {
  "use strict";

  const S = window.STORE;
  const $ = (id) => document.getElementById(id);
  const zoneById = {};
  S.floors.forEach((f) => f.zones.forEach((z) => (zoneById[z.id] = { ...z, floor: f.id })));
  const sellZones = Object.values(zoneById).filter((z) => !z.service);

  // ---------- Kalıcı durum (demo: tarayıcıda; gerçek sistemde sunucuda) ----------
  const KEY = "reyonbul.v1";
  let state = { moves: {}, log: [] };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) state = JSON.parse(raw);
  } catch (_) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (_) {} };

  const base = Object.fromEntries(window.PRODUCTS.map((p) => [p.sku, p]));
  const seedTime = Date.now() - 1000 * 60 * 47;
  function product(sku) {
    const p = base[sku];
    const m = state.moves[sku];
    return m ? { ...p, zone: m.zone, shelf: m.shelf, seen: m.at, src: m.src }
             : { ...p, seen: seedTime, src: "Sayım (örnek)" };
  }
  const all = () => window.PRODUCTS.map((p) => product(p.sku));

  // ---------- Yardımcılar ----------
  const norm = (s) => s.toLocaleLowerCase("tr")
    .replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i")
    .replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u");
  const total = (p) => Object.values(p.stock).reduce((a, b) => a + b, 0);
  const tl = (n) => n.toLocaleString("tr-TR", { style: "currency", currency: "TRY" });
  const ago = (t) => {
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return "az önce";
    if (m < 60) return `${m} dk önce`;
    const h = Math.round(m / 60);
    return h < 24 ? `${h} sa önce` : new Date(t).toLocaleString("tr-TR");
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function stockBadge(p) {
    const t = total(p);
    if (t === 0) return '<span class="badge out">Tükendi</span>';
    if (t <= 4) return `<span class="badge low">Son ${t}</span>`;
    return '<span class="badge ok">Stokta</span>';
  }
  const floorName = (id) => S.floors.find((f) => f.id === id).name;

  // ---------- Mod geçişi ----------
  document.querySelectorAll(".mode-btn").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll(".mode-btn").forEach((x) => {
      x.classList.toggle("active", x === b);
      x.setAttribute("aria-selected", x === b);
    });
    $("customer").classList.toggle("hidden", b.dataset.mode !== "customer");
    $("staff").classList.toggle("hidden", b.dataset.mode !== "staff");
    if (b.dataset.mode === "customer") renderResults(); else renderLog();
  }));

  // ---------- Müşteri: arama ----------
  $("storeName").textContent = S.name;
  const cats = ["Tümü", ...new Set(window.PRODUCTS.map((p) => p.cat))];
  let cat = "Tümü";
  $("chips").innerHTML = cats.map((c) => `<button class="chip${c === cat ? " active" : ""}" data-c="${esc(c)}">${esc(c)}</button>`).join("");
  $("chips").addEventListener("click", (e) => {
    const b = e.target.closest(".chip");
    if (!b) return;
    cat = b.dataset.c;
    document.querySelectorAll(".chip").forEach((x) => x.classList.toggle("active", x === b));
    renderResults();
  });
  $("q").addEventListener("input", renderResults);

  function renderResults() {
    const terms = norm($("q").value.trim()).split(/\s+/).filter(Boolean);
    const list = all().filter((p) => {
      if (cat !== "Tümü" && p.cat !== cat) return false;
      const hay = norm(`${p.name} ${p.sku} ${p.cat} ${p.color} ${zoneById[p.zone].name}`);
      return terms.every((t) => hay.includes(t));
    });
    $("count").textContent = `${list.length} ürün`;
    $("results").innerHTML = list.map((p) => {
      const z = zoneById[p.zone];
      return `<li class="item" data-sku="${p.sku}" tabindex="0">
        <h3>${esc(p.name)}</h3><span class="price">${tl(p.price)}</span>
        <span class="sub">${esc(p.color)} · ${p.sku}</span>${stockBadge(p)}
        <span class="loc"><i class="dot" style="background:${z.color}"></i>${floorName(z.floor)} · ${esc(z.name)} · Raf ${esc(p.shelf)}</span>
      </li>`;
    }).join("") || '<li class="hint">Sonuç yok. Farklı bir kelime deneyin.</li>';
  }
  $("results").addEventListener("click", (e) => {
    const li = e.target.closest(".item");
    if (li) openDetail(li.dataset.sku);
  });
  $("results").addEventListener("keydown", (e) => {
    const li = e.target.closest(".item");
    if (li && e.key === "Enter") openDetail(li.dataset.sku);
  });

  // ---------- Detay + harita ----------
  let current = null;
  function openDetail(sku) {
    const p = product(sku);
    const z = zoneById[p.zone];
    current = p;
    $("dTitle").textContent = p.name;
    $("dMeta").textContent = `${p.color} · ${p.sku} · ${tl(p.price)}`;
    $("dWhere").innerHTML = `
      <div><small>Kat</small><strong>${floorName(z.floor)}</strong></div>
      <div><small>Reyon</small><strong>${esc(z.name)}</strong></div>
      <div><small>Raf</small><strong>${esc(p.shelf)}</strong></div>`;
    $("dSizes").innerHTML = Object.entries(p.stock).map(([s, n]) =>
      `<div class="size${n === 0 ? " zero" : ""}"><b>${esc(s)}</b>${n} adet</div>`).join("");
    $("dSeen").textContent = `Konum son doğrulama: ${ago(p.seen)} · Kaynak: ${p.src}`;
    $("dFloors").innerHTML = S.floors.map((f) =>
      `<button data-f="${f.id}">${f.name}${f.id === z.floor ? " ●" : ""}</button>`).join("");
    drawFloor(z.floor);
    $("sheet").classList.remove("hidden");
    document.body.style.overflow = "hidden";
    setView(view);
  }
  function closeDetail() {
    if (window.Map3D) window.Map3D.hide();
    $("sheet").classList.add("hidden");
    document.body.style.overflow = "";
  }
  $("dClose").addEventListener("click", closeDetail);
  $("sheet").addEventListener("click", (e) => { if (e.target.id === "sheet") closeDetail(); });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!$("qr").classList.contains("hidden")) closeQR();
    else if (navOpen) closeNav();
    else closeDetail();
  });
  $("dFloors").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) drawFloor(+b.dataset.f);
  });

  // 3D / 2D görünüm
  // 3D kütüphanesi (~650 KB) sayfa açılışında değil, harita ilk açıldığında yüklenir
  const has3D = (() => {
    try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (_) { return false; }
  })();
  let view = has3D ? "3d" : "2d";
  if (!has3D) $("dView").querySelector('[data-v="3d"]').disabled = true;
  let loading3D = null;
  function need3D() {
    if (window.Map3D) return Promise.resolve(true);
    if (!loading3D) {
      const files = ["vendor/three.min.js", "vendor/OrbitControls.js", "vendor/BufferGeometryUtils.js", "js/models3d.js", "js/map3d.js"];
      loading3D = files.reduce((pr, src) => pr.then(() => new Promise((res, rej) => {
        const sc = document.createElement("script"); sc.src = src; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc);
      })), Promise.resolve()).then(() => !!window.Map3D).catch(() => false);
    }
    return loading3D;
  }
  async function setView(v) {
    view = v;
    if (v === "3d" && has3D && !window.Map3D) {
      $("map3d").innerHTML = '<div class="loading">3D harita yükleniyor…</div>';
      const ok = await need3D();
      if (!ok) { view = "2d"; }
    }
    if ($("sheet").classList.contains("hidden") || navOpen) return;
    const is3 = view === "3d" && has3D && !!window.Map3D;
    $("map3d").classList.toggle("hidden", !is3);
    $("hint3d").classList.toggle("hidden", !is3);
    $("dCam").classList.toggle("hidden", !is3);
    $("map2d").classList.toggle("hidden", is3);
    $("dView").querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.v === (is3 ? "3d" : "2d")));
    if (is3) {
      window.Map3D.show($("map3d"), {
        store: S, zoneById, shelfRects, products: all(),
        target: { zone: current.zone, shelf: current.shelf },
        path: window.Nav.route(window.Nav.state.pos || window.Nav.entrance(), spotOf(current))
      });
      window.Map3D.setUser(window.Nav.state.pos, window.Nav.state.heading, window.Nav.state.acc);
    } else if (window.Map3D) {
      window.Map3D.hide();
    }
  }
  $("dView").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b && !b.disabled) setView(b.dataset.v);
  });
  $("dCam").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.c === "shelf") window.Map3D.focusShelf(); else window.Map3D.overview();
  });

  const shelfRects = window.Layout.shelfRects;

  function drawFloor(fid) {
    const f = S.floors.find((x) => x.id === fid);
    const p = current;
    const tz = zoneById[p.zone];
    let svg = `<rect x="0" y="0" width="400" height="270" rx="10" fill="none" stroke="var(--line)" stroke-width="2"/>`;
    let target = null;

    f.zones.forEach((z) => {
      const isT = z.id === p.zone;
      const dim = !isT && tz.floor === fid;
      svg += `<g opacity="${dim ? 0.45 : 1}">
        <rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="8"
          fill="${z.color}" fill-opacity="${isT ? 0.28 : 0.14}" stroke="${z.color}" stroke-width="${isT ? 2.5 : 1}"/>
        <text x="${z.x + 8}" y="${z.y + 15}" font-size="11" font-weight="700" fill="var(--ink)">${esc(z.name)}</text>`;
      if (!z.service) {
        shelfRects(z).forEach((r) => {
          const hit = isT && r.id === p.shelf;
          if (hit) target = r;
          svg += `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="4"
              fill="${hit ? "var(--hl)" : "var(--card)"}" stroke="${hit ? "var(--hl)" : z.color}" stroke-width="1"/>
            <text x="${r.x + r.w / 2}" y="${r.y + r.h / 2 + 4}" font-size="10" text-anchor="middle"
              fill="${hit ? "#fff" : "var(--muted)"}" font-weight="${hit ? 700 : 400}">${r.id}</text>`;
        });
      }
      svg += `</g>`;
    });

    const marker = (pt, emoji) => `<circle cx="${pt.x}" cy="${pt.y}" r="11" fill="var(--card)" stroke="var(--ink)"/>
      <text x="${pt.x}" y="${pt.y + 4}" font-size="12" text-anchor="middle">${emoji}</text>
      <text x="${pt.x}" y="${pt.y - 16}" font-size="10" text-anchor="middle" fill="var(--muted)">${pt.label}</text>`;

    // Rota: rota motorundan (engellerden kaçan en kısa yol)
    const navPath = window.Nav.route(window.Nav.state.pos || window.Nav.entrance(), spotOf(p)).filter((q) => q.floor === fid);
    if (navPath.length > 1) {
      svg += `<polyline class="route" points="${navPath.map((q) => `${q.x},${q.y}`).join(" ")}"
        fill="none" stroke="var(--hl)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    const me = window.Nav.state.pos;
    if (me && me.floor === fid) svg += `<circle cx="${me.x}" cy="${me.y}" r="6" fill="#2f6fed" stroke="#fff" stroke-width="2"/>`;
    if (target && fid === tz.floor) {
      svg += `<rect class="pulse" x="${target.x - 3}" y="${target.y - 3}" width="${target.w + 6}" height="${target.h + 6}" rx="6"
        fill="none" stroke="var(--hl)" stroke-width="2.5"/>`;
    }
    if (f.entrance) svg += marker(f.entrance, "🚪");
    if (f.stairs) svg += marker(f.stairs, "🪜");
    if (fid !== tz.floor) {
      svg += `<text x="200" y="262" font-size="11" text-anchor="middle" fill="var(--hl)" font-weight="700">
        Ürün ${floorName(tz.floor)}'ta — merdivenle çıkın</text>`;
    }

    $("map").innerHTML = svg;
    $("map").setAttribute("aria-label", `${f.name} kat planı, hedef: ${tz.name} raf ${p.shelf}`);
    document.querySelectorAll("#dFloors button").forEach((b) => b.classList.toggle("active", +b.dataset.f === fid));
  }

  // ---------- Personel ----------
  $("skuList").innerHTML = window.PRODUCTS.map((p) => `<option value="${p.sku}">${esc(p.name)}</option>`).join("");
  $("sZone").innerHTML = sellZones.map((z) => `<option value="${z.id}">${floorName(z.floor)} · ${esc(z.name)}</option>`).join("");
  const fillShelves = () => {
    $("sShelf").innerHTML = (window.SHELVES[$("sZone").value] || []).map((s) => `<option>${s}</option>`).join("");
  };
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
    if (!base[sku]) { msg.className = "msg err"; msg.textContent = "Bu SKU bulunamadı."; return; }
    move(sku, $("sZone").value, $("sShelf").value, "Personel (manuel)");
    const z = zoneById[$("sZone").value];
    msg.className = "msg ok";
    msg.textContent = `✓ ${base[sku].name} → ${floorName(z.floor)} · ${z.name} · Raf ${$("sShelf").value}`;
  });
  $("sSim").addEventListener("click", () => {
    const p = window.PRODUCTS[Math.floor(Math.random() * window.PRODUCTS.length)];
    const z = sellZones[Math.floor(Math.random() * sellZones.length)];
    const shelves = window.SHELVES[z.id];
    move(p.sku, z.id, shelves[Math.floor(Math.random() * shelves.length)], "RFID tavan okuyucu (simülasyon)");
  });
  $("sReset").addEventListener("click", () => {
    state = { moves: {}, log: [] };
    save(); renderLog(); renderResults();
    $("sMsg").textContent = "";
  });
  function label(zs) {
    const [zid, sh] = zs.split("/");
    return `${zoneById[zid].name} ${sh}`;
  }
  function renderLog() {
    $("log").innerHTML = state.log.map((l) =>
      `<li><time>${new Date(l.at).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}</time>
        <b>${esc(base[l.sku].name)}</b>: ${esc(label(l.from))} → ${esc(label(l.to))}
        <br><span class="hint">${esc(l.src)}</span></li>`).join("") || '<li class="hint">Henüz hareket yok.</li>';
  }

  // =====================================================================
  //  NAVİGASYON MODU — tam ekran 3D harita, canlı konum, adım adım yönlendirme
  // =====================================================================
  const Nav = window.Nav, L = window.Layout;
  const ICONS = {
    up: '<path d="M24 6l10 12h-7v22h-6V18h-7z"/>',
    left: '<path d="M8 20l12-11v7h12a8 8 0 0 1 8 8v16h-6V24a2 2 0 0 0-2-2H20v8z"/>',
    right: '<path d="M40 20L28 9v7H16a8 8 0 0 0-8 8v16h6V24a2 2 0 0 1 2-2h12v8z"/>',
    stairs: '<path d="M6 40h10v-8h8v-8h8v-8h10v6h-4v8h-8v8h-8v8H6z"/>',
    flag: '<path d="M12 6h4v36h-4zM16 8h22l-5 8 5 8H16z"/>',
    dot: '<circle cx="24" cy="24" r="9"/><circle cx="24" cy="24" r="17" fill="none" stroke="currentColor" stroke-width="3" opacity=".4"/>'
  };
  let navOpen = false, navProduct = null, navFocus = null, lastInstr = "", lastSig = "", follow = true, pushed = false;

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
    return best ? `${best.label} yakını` : "";
  }

  async function openNav(p) {
    navProduct = p || null;
    Nav.setTarget(p ? spotOf(p) : null);
    $("nTitle").textContent = p ? p.name : "Neredeyim?";
    $("nSub").textContent = p ? `${floorName(zoneById[p.zone].floor)} · ${zoneById[p.zone].name} · Raf ${p.shelf}` : S.name;
    $("nShelf").classList.toggle("hidden", !p);
    $("navv").classList.remove("hidden");
    document.body.style.overflow = "hidden";
    navOpen = true;
    follow = !!Nav.state.pos;
    $("nFollow").classList.toggle("on", follow);
    // Telefonun geri tuşu navigasyonu kapatsın (yalnızca kayıt eklenebildiyse geri gidilir)
    pushed = false;
    try { history.pushState({ nav: 1 }, ""); pushed = true; } catch (_) {}
    if (has3D) {
      $("navMap").innerHTML = '<div class="loading">3D harita yükleniyor…</div>';
      if (window.Map3D) window.Map3D.hide();
      const ok = await need3D();
      if (!ok || !navOpen) return;
    }
    navFocus = null;
    renderNav(Nav.state, true);
  }
  function closeNav(fromPop) {
    if (!navOpen) return;
    navOpen = false;
    Nav.simulate(false);
    if (window.Map3D) window.Map3D.hide();
    $("navv").classList.add("hidden");
    document.body.style.overflow = $("sheet").classList.contains("hidden") ? "" : "hidden";
    if (!fromPop && pushed) { try { history.back(); } catch (_) {} }
    pushed = false;
    if (!$("sheet").classList.contains("hidden") && current) setView(view);
  }
  window.addEventListener("popstate", () => { if (navOpen) closeNav(true); });

  function mountMap(focus) {
    navFocus = focus;
    const tgt = navProduct ? { zone: navProduct.zone, shelf: navProduct.shelf } : { zone: "Z-KAD", shelf: "__none" };
    if (!has3D || !window.Map3D) { draw2DNav(focus); return; }
    window.Map3D.show($("navMap"), {
      store: S, zoneById, shelfRects, products: all(), target: tgt,
      focusFloor: focus, fill: true, path: Nav.state.path, follow
    });
    window.Map3D.onFollowChange((on) => { follow = on; $("nFollow").classList.toggle("on", on); });
    lastSig = "";
  }

  // 3D yoksa: 2D plan üzerinde kullanıcı + rota
  function draw2DNav(fid) {
    const f = S.floors.find((x) => x.id === fid);
    let svg = `<svg viewBox="0 0 400 270" class="nav2d">`;
    f.zones.forEach((z) => {
      svg += `<rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="8" fill="${z.color}" fill-opacity=".16" stroke="${z.color}"/>
        <text x="${z.x + 6}" y="${z.y + 13}" font-size="10" font-weight="700" fill="var(--ink)">${esc(z.name)}</text>`;
      if (!z.service) shelfRects(z).forEach((r) => {
        svg += `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="3" fill="var(--card)" stroke="${z.color}"/>`;
      });
    });
    const pts = Nav.state.path.filter((p) => p.floor === fid);
    if (pts.length > 1) svg += `<polyline class="route" points="${pts.map((q) => `${q.x},${q.y}`).join(" ")}" fill="none" stroke="var(--hl)" stroke-width="3" stroke-linecap="round"/>`;
    const u = Nav.state.pos;
    if (u && u.floor === fid) svg += `<circle cx="${u.x}" cy="${u.y}" r="${Math.max(4, (Nav.state.acc || 1) * 10)}" fill="#2f6fed" opacity=".15"/><circle cx="${u.x}" cy="${u.y}" r="5" fill="#2f6fed" stroke="#fff" stroke-width="2"/>`;
    $("navMap").innerHTML = svg + "</svg>";
  }

  function statusText(s) {
    const acc = s.acc ? ` · ±${s.acc < 1.5 ? 1 : Math.round(s.acc)} m` : "";
    if (!s.pos) return '<b class="warn">Konum bilinmiyor</b> · QR okutun veya haritada yerinize dokunun';
    const where = nearestPlace(s.pos);
    if (Nav.simulating()) return `<b>▶ Demo yürüyüş</b> · ${where}`;
    if (s.source === "qr") return `<b class="ok">QR ile doğrulandı</b>${acc} · ${where}`;
    if (s.source === "map") return `<b>Haritada işaretlendi</b>${acc} · ${where}`;
    if (s.sensors === "nodata" && s.source === "pdr") return `<b class="warn">Sensör verisi yok</b> · QR ile konumu güncelleyin · ${where}`;
    if (s.source === "pdr") return `<b>${s.sensors === "on" ? "Adım + pusula takibi" : "Son bilinen konum"}</b>${acc}${s.sensors === "on" ? ` · ${s.steps} adım` : ""} · ${where}`;
    return where;
  }

  function actionsFor(s) {
    const b = (id, label, cls = "") => `<button data-a="${id}" class="${cls}">${label}</button>`;
    if (s.arrived) return b("done", "✓ Buldum", "primary") + b("detail", "Ürün bilgisi");
    if (Nav.simulating()) return b("simstop", "■ Demoyu durdur", "primary");
    if (s.atStairs) {
      const up = s.target.floor > s.pos.floor;
      return b("floor", up ? `⬆ ${floorName(s.target.floor)}a çıktım` : `⬇ ${floorName(s.target.floor)}a indim`, "primary") + b("qr", "QR okut");
    }
    if (!s.pos) return b("qr", "📷 QR okut", "primary") + b("pick", "✋ Yerimi seçeyim") + (s.target ? b("sim", "▶ Demo") : "");
    let out = "";
    if (s.sensors !== "on") out += b("sensors", "🚶 Yürüyüşümü takip et", "primary");
    else out += b("qr", "📷 Konumu düzelt (QR)");
    if (s.target) out += b("sim", "▶ Demo yürüyüş");
    return out;
  }

  function renderNav(s, force) {
    if (!navOpen) return;
    const focus = s.pos ? s.pos.floor : (s.target ? s.target.floor : 0);
    if (focus !== navFocus) mountMap(focus);
    if (has3D && window.Map3D && window.Map3D.active()) {
      const sig = s.path.length + ":" + s.path.slice(1).map((p) => `${p.floor},${p.x | 0},${p.y | 0}`).join(";") + "|" + (s.path[0] ? `${s.path[0].x | 0},${s.path[0].y | 0}` : "");
      if (sig !== lastSig) { window.Map3D.setRoute(s.path); lastSig = sig; }
      window.Map3D.setUser(s.pos, s.heading, s.acc);
    } else if (!has3D) draw2DNav(focus);

    const ins = s.target && !s.pos
      ? { icon: "dot", text: "Önce konumunuzu belirleyin", sub: `Girişten rafa ${Math.round(s.remaining)} m` }
      : s.target ? Nav.instruction() : { icon: "dot", text: s.pos ? nearestPlace(s.pos) || "Konumunuz" : "Neredesiniz?", sub: s.pos ? floorName(s.pos.floor) : "En yakın reyon tabelasındaki QR'ı okutun" };
    $("nIcon").innerHTML = ICONS[ins.icon] || ICONS.dot;
    $("nCard").dataset.state = s.arrived ? "arrived" : ins.icon;
    $("nText").textContent = ins.text;
    $("nMeta").textContent = ins.sub || "";
    const total = s.target ? Nav.pathLen(Nav.route(Nav.entrance(), s.target)) || 1 : 1;
    $("nBar").style.width = s.target ? `${Math.max(3, Math.min(100, 100 * (1 - s.remaining / Math.max(total, s.remaining))))}%` : "0%";
    $("nStatus").innerHTML = statusText(s);
    const acts = actionsFor(s);
    if ($("nActions").dataset.html !== acts) { $("nActions").innerHTML = acts; $("nActions").dataset.html = acts; }
    $("nFloor").textContent = floorName(s.pos ? s.pos.floor : focus);
    $("nVoice").classList.toggle("on", Nav.voice());
    // Sesli: yalnızca talimat değişince (mesafe sayacı her adımda konuşmasın)
    const key = ins.icon + (ins.turnIn != null && ins.turnIn <= 3 ? "now" : "");
    if (key !== lastInstr) { lastInstr = key; if (s.pos) Nav.speak(ins.text); }
  }
  Nav.on((s) => renderNav(s));

  $("nActions").addEventListener("click", async (e) => {
    const a = e.target.closest("button") && e.target.closest("button").dataset.a;
    if (!a) return;
    if (a === "qr") openQR();
    else if (a === "pick") startPick();
    else if (a === "sim") { Nav.simulate(true); setFollow(true); }
    else if (a === "simstop") Nav.simulate(false);
    else if (a === "floor") Nav.changeFloor(Nav.state.target.floor);
    else if (a === "done") closeNav();
    else if (a === "detail") { closeNav(); if (navProduct) openDetail(navProduct.sku); }
    else if (a === "sensors") {
      const r = await Nav.startSensors();
      if (r === "denied") toast("Hareket sensörü izni verilmedi. Konumu QR ile güncelleyebilirsiniz.");
      else if (r === "nodata") toast("Sensör verisi gelmiyor. QR veya demo yürüyüşü kullanın.");
      else if (r === "unsupported") toast("Bu cihazda hareket sensörü yok. Demo yürüyüşü deneyin.");
      else { toast("Takip açık: telefonu önünüzde tutarak yürüyün."); setFollow(true); }
    }
  });
  function setFollow(on) { follow = on; $("nFollow").classList.toggle("on", on); if (window.Map3D) window.Map3D.follow(on); }
  $("nFollow").addEventListener("click", () => {
    if (!Nav.state.pos) { toast("Önce konumunuzu belirleyin."); return; }
    setFollow(true);
  });
  $("nShelf").addEventListener("click", () => { setFollow(false); window.Map3D && window.Map3D.focusShelf(); });
  $("nQR").addEventListener("click", () => openQR());
  $("nPick").addEventListener("click", () => startPick());
  $("nVoice").addEventListener("click", () => { Nav.setVoice(!Nav.voice()); $("nVoice").classList.toggle("on", Nav.voice()); toast(Nav.voice() ? "Sesli yönlendirme açık" : "Sesli yönlendirme kapalı"); });
  $("nBack").addEventListener("click", () => closeNav());

  function startPick() {
    if (!window.Map3D || !window.Map3D.active()) { toast("Harita yüklenmedi."); return; }
    toast("Haritada bulunduğunuz yere dokunun", 4000);
    $("nPick").classList.add("on");
    setFollow(false);
    window.Map3D.onPick((p) => {
      window.Map3D.onPick(null);
      $("nPick").classList.remove("on");
      if (!Nav.free(p.floor, p.x, p.y)) toast("Rafın yanına yerleştirildi");
      Nav.setPosition(p, "map");
    });
  }

  let toastT = 0;
  function toast(msg, ms = 2600) {
    const t = $("nToast");
    t.textContent = msg;
    t.classList.remove("hidden");
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.add("hidden"), ms);
  }

  // ---------- QR okuyucu ----------
  let qrStream = null, qrRaf = 0, detector = null;
  function loadScript(src) {
    return new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  }
  $("qrList").innerHTML = '<option value="">Kamera yok mu? Bulunduğunuz noktayı seçin…</option>' +
    S.floors.map((f) => `<optgroup label="${f.name}">${L.ANCHORS.filter((a) => a.floor === f.id).map((a) => `<option value="${a.id}">${esc(a.label)}</option>`).join("")}</optgroup>`).join("");
  $("qrList").addEventListener("change", (e) => { const a = L.anchorById[e.target.value]; if (a) gotAnchor(a); });
  $("qrClose").addEventListener("click", () => closeQR());

  async function openQR() {
    $("qr").classList.remove("hidden");
    $("qrMsg").textContent = "Reyon tabelasındaki QR kodu çerçeveye getirin";
    $("qrList").value = "";
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { $("qrMsg").textContent = "Kamera kullanılamıyor. Aşağıdan noktayı seçin."; return; }
    try {
      qrStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } }, audio: false });
      const v = $("qrVideo");
      v.srcObject = qrStream;
      await v.play();
      if ("BarcodeDetector" in window) {
        try { detector = new BarcodeDetector({ formats: ["qr_code"] }); } catch (_) { detector = null; }
      }
      if (!detector && !window.jsQR) await loadScript("vendor/jsQR.js");
      scanLoop();
    } catch (_) {
      $("qrMsg").textContent = "Kamera izni yok. Aşağıdan bulunduğunuz noktayı seçin.";
    }
  }
  function closeQR() {
    cancelAnimationFrame(qrRaf);
    if (qrStream) qrStream.getTracks().forEach((t) => t.stop());
    qrStream = null;
    $("qr").classList.add("hidden");
  }
  const qc = document.createElement("canvas"), qx = qc.getContext("2d", { willReadFrequently: true });
  let lastScan = 0;
  function scanLoop(now = 0) {
    qrRaf = requestAnimationFrame(scanLoop);
    if (now - lastScan < 140) return;                  // ~7 kare/sn yeter, pil dostu
    lastScan = now;
    const v = $("qrVideo");
    if (!v.videoWidth) return;
    const handle = (text) => {
      const a = L.parseAnchor(text);
      if (a) gotAnchor(a); else $("qrMsg").textContent = "Bu QR bir mağaza noktası değil";
    };
    if (detector) {
      detector.detect(v).then((r) => { if (r && r[0]) handle(r[0].rawValue); }).catch(() => {});
    } else if (window.jsQR) {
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
    toast(`📍 Konumunuz: ${a.label}`);
    setFollow(true);
  }

  // ---------- Girişler ----------
  $("dGo").addEventListener("click", () => { if (current) openNav(current); });
  $("whereBtn").addEventListener("click", () => openNav(null));

  // Basılı QR telefon kamerasıyla okutulunca: index.html?at=K3
  (function fromUrl() {
    const q = new URLSearchParams(location.search);
    const hash = /^#at-([A-Za-z0-9-]+)$/.exec(location.hash || "");      // #at-K3 (paylaşılan bağlantılar)
    const a = L.parseAnchor(q.get("at") || (hash && hash[1]));
    const sku = (q.get("sku") || "").toUpperCase();
    if (a) Nav.setAnchor(a);
    if (a || base[sku]) {
      try { history.replaceState(null, "", location.pathname); } catch (_) { try { location.hash = ""; } catch (__) {} }
      openNav(base[sku] ? product(sku) : null).then(() => a && toast(`📍 Konumunuz: ${a.label}`));
    }
  })();

  // ---------- Çevrimdışı çalışma (PWA) ----------
  if ("serviceWorker" in navigator && /^https?:/.test(location.protocol)) {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }

  renderResults();
})();
