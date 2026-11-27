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
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDetail(); });
  $("dFloors").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) drawFloor(+b.dataset.f);
  });

  // 3D / 2D görünüm
  const has3D = !!(window.Map3D && window.Map3D.supported);
  let view = has3D ? "3d" : "2d";
  if (!has3D) $("dView").querySelector('[data-v="3d"]').disabled = true;
  function setView(v) {
    view = v;
    const is3 = v === "3d" && has3D;
    $("map3d").classList.toggle("hidden", !is3);
    $("hint3d").classList.toggle("hidden", !is3);
    $("dCam").classList.toggle("hidden", !is3);
    $("map2d").classList.toggle("hidden", is3);
    $("dView").querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.v === (is3 ? "3d" : "2d")));
    if (is3) {
      window.Map3D.show($("map3d"), {
        store: S, zoneById, shelfRects, products: all(),
        target: { zone: current.zone, shelf: current.shelf }
      });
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

  function shelfRects(z) {
    const ids = window.SHELVES[z.id] || [];
    const cols = Math.min(ids.length, 3);
    const rows = Math.ceil(ids.length / cols);
    const top = 22, pad = 6, gap = 5;
    const w = (z.w - pad * 2 - gap * (cols - 1)) / cols;
    const h = Math.min(30, (z.h - top - pad - gap * (rows - 1)) / rows);
    return ids.map((id, i) => ({
      id,
      x: z.x + pad + (i % cols) * (w + gap),
      y: z.y + top + Math.floor(i / cols) * (h + gap),
      w, h
    }));
  }

  function drawFloor(fid) {
    const f = S.floors.find((x) => x.id === fid);
    const p = current;
    const tz = zoneById[p.zone];
    const CORR_X = 200;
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

    // Rota: giriş (zemin) veya merdiven (üst kat) → koridor → raf
    let start = null, end = null;
    if (fid === tz.floor && target) {
      start = f.entrance || f.stairs;
      end = { x: target.x + target.w / 2, y: target.y + target.h / 2 };
    } else if (fid !== tz.floor && f.entrance) {
      start = f.entrance; end = f.stairs;
    }
    if (start && end) {
      const pts = [start, { x: CORR_X, y: start.y }, { x: CORR_X, y: end.y }, end];
      svg += `<polyline class="route" points="${pts.map((q) => `${q.x},${q.y}`).join(" ")}"
        fill="none" stroke="var(--hl)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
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

  renderResults();
})();
