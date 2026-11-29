// 3D mağaza görünümü (three.js r147, vendor/ altında yerel kopya — internetsiz de çalışır).
// 2D kat planındaki koordinatlar (STORE.size, px) 3D'de 1/10 ölçekle (metre) kullanılır.
(() => {
  "use strict";
  if (!window.THREE) return;
  const T = window.THREE;

  const SZ = (window.STORE && window.STORE.size) || { w: 400, h: 270 };
  const SCALE = 0.1, CX = SZ.w / 2, CZ = SZ.h / 2;
  const SW = SZ.w * SCALE, SD = SZ.h * SCALE;   // mağaza genişliği / derinliği (m)
  const FLOOR_H = 7;           // katlar arası yükseklik
  const SHELF_H = 1.6;         // raf yüksekliği
  const HL = 0xff3b6b;

  const X = (x) => (x - CX) * SCALE;
  const Z = (y) => (y - CZ) * SCALE;
  const Y = (floor) => floor * FLOOR_H;

  let ctx = null; // aktif sahne

  function webglOK() {
    try {
      const c = document.createElement("canvas");
      return !!(c.getContext("webgl2") || c.getContext("webgl"));
    } catch (_) { return false; }
  }

  function label(text, opts = {}) {
    const fs = 44, padX = 18;
    const c = document.createElement("canvas");
    const g = c.getContext("2d");
    g.font = `700 ${fs}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
    const w = Math.ceil(g.measureText(text).width) + padX * 2;
    const h = fs + 24;
    c.width = w; c.height = h;
    g.font = `700 ${fs}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
    g.fillStyle = opts.bg || "rgba(255,255,255,0.92)";
    const r = 16;
    g.beginPath();
    g.moveTo(r, 0); g.arcTo(w, 0, w, h, r); g.arcTo(w, h, 0, h, r); g.arcTo(0, h, 0, 0, r); g.arcTo(0, 0, w, 0, r);
    g.fill();
    g.fillStyle = opts.color || "#1b2330";
    g.textBaseline = "middle";
    g.fillText(text, padX, h / 2 + 2);
    const tex = new T.CanvasTexture(c);
    tex.anisotropy = 4;
    const mat = new T.SpriteMaterial({ map: tex, depthTest: false, transparent: true, opacity: opts.opacity ?? 1 });
    const s = new T.Sprite(mat);
    const k = (opts.size || 1) * 0.022;
    s.scale.set(w * k, h * k, 1);
    s.renderOrder = 10;
    return s;
  }

  function mat(color, op = 1, extra = {}) {
    return new T.MeshStandardMaterial({
      color, roughness: 0.75, metalness: 0.05,
      transparent: op < 1, opacity: op, depthWrite: op >= 0.5, ...extra
    });
  }

  function box(w, h, d, m) {
    return new T.Mesh(new T.BoxGeometry(w, h, d), m);
  }

  const MD = window.Models3D;
  const DEFAULT_TYPES = {
    "Z-KAD": ["tee", "pants", "dress", "sweater", "coat", "shirt"],
    "Z-ERK": ["shirt", "pants", "sweater", "tee", "coat", "pants"],
    "Z-COC": ["kidsTee", "kidsSet", "kidsCoat", "kidsTee"],
    "Z-BEB": ["onesie", "onesie", "fold"],
    "Z-AYK": ["shoe", "boot", "shoe"],
    "Z-AKS": ["bag", "fold", "bag"],
    "Z-EV": ["fold", "fold", "fold"],
    "Z-ICG": ["sweater", "tee", "fold"],
    "Z-FRS": ["tee", "sweater", "shirt"],
    "Z-SPR": ["tee", "pants", "shoe"]
  };
  const MANNEQUIN = {
    "Z-KAD": [{ gender: "f", pose: 0, top: "dress", topColor: 0x1f2d55 }, { gender: "f", pose: 1, top: "coat", bottom: "pants", topColor: 0xb98a55, bottomColor: 0x22242a }, { gender: "f", pose: 2, top: "sweater", bottom: "pants", topColor: 0xd9c7a7, bottomColor: 0x9cc3e4, shoeColor: 0xf2f2ee }],
    "Z-ERK": [{ gender: "m", pose: 2, top: "shirt", bottom: "pants", topColor: 0x4f86c6, bottomColor: 0x7c7a52 }, { gender: "m", pose: 0, top: "coat", bottom: "pants", topColor: 0x22242a, bottomColor: 0x2c4a77 }, { gender: "m", pose: 1, top: "sweater", bottom: "pants", topColor: 0x3f444c, bottomColor: 0x8d939c, shoeColor: 0x6b4a33 }],
    "Z-SPR": [{ gender: "m", pose: 2, top: "tee", bottom: "pants", topColor: 0xc8423d, bottomColor: 0x22242a, shoeColor: 0xf2f2ee }, { gender: "f", pose: 1, top: "sweater", bottom: "pants", topColor: 0x4f86c6, bottomColor: 0x22242a, shoeColor: 0xf2f2ee }],
    "Z-COC": [{ kid: true, pose: 2, top: "kidsTee", bottom: "pants", topColor: 0xf3d36b, bottomColor: 0x4f86c6, shoeColor: 0xf2f2ee }, { kid: true, pose: 1, top: "kidsCoat", bottom: "pants", topColor: 0xc8423d, bottomColor: 0x1f2d55 }, { kid: true, pose: 0, top: "dress", gender: "f", topColor: 0xf2a7bf }]
  };

  // Bir raf alanına (rect) kıyafet tipine uygun mobilya yerleştir
  function buildFixture(g, batch, type, ri, px, pz, rw, rd, colors, seed) {
    if (type === "shoe" || type === "boot" || type === "bag") {
      const len = Math.min(rw - 0.6, 3);
      // sırt sırta iki raf: biri koridora (kameraya), biri arkaya bakar
      MD.shelfUnit(g, batch, { x: px, z: pz + 0.25, len, type, colors, seed });
      MD.shelfUnit(g, batch, { x: px, z: pz - 0.25, ry: Math.PI, len, type, colors, seed: seed + 5 });
      return;
    }
    const tables = type === "fold" || ((type === "tee" || type === "sweater" || type === "kidsTee") && ri % 3 === 2);
    if (tables) {
      const n = rw > 3.6 ? 2 : 1;
      for (let i = 0; i < n; i++)
        MD.table(g, batch, { x: px + (n === 1 ? 0 : (i - 0.5) * rw / 2), z: pz, colors, seed: seed + i, stack: type === "fold" ? 5 : 4 });
      return;
    }
    if (ri % 2 === 1) {
      const kid = /kids|onesie/.test(type);
      const n = rw > 3.5 ? 2 : 1;
      for (let i = 0; i < n; i++)
        MD.round(g, batch, { x: px + (n === 1 ? 0 : (i - 0.5) * rw / 2), z: pz, r: kid ? 0.45 : 0.6, type, colors, seed: seed + i });
      return;
    }
    MD.rail(g, batch, { x: px, z: pz, len: Math.min(rw - 0.9, 3), type, colors, seed });
  }

  // Mobilya parçalarını malzemeye göre tek geometride birleştir (yüzlerce çizim çağrısı → birkaç tane)
  function bakeStatic(g) {
    g.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(g.matrixWorld).invert();
    const byMat = new Map();
    const remove = [];
    g.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material)) return;
      let p = o.parent, fx = false;
      while (p && p !== g) { if (p.userData.fixture) { fx = true; break; } p = p.parent; }
      if (!fx) return;
      const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
      geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      ["uv2"].forEach((a) => geo.deleteAttribute(a));
      if (!byMat.has(o.material)) byMat.set(o.material, []);
      byMat.get(o.material).push(geo);
      remove.push(o);
    });
    remove.forEach((o) => { o.parent.remove(o); o.geometry.dispose(); });
    byMat.forEach((geos, m) => {
      const merged = T.BufferGeometryUtils.mergeBufferGeometries(geos);
      geos.forEach((x) => x.dispose());
      if (merged) g.add(new T.Mesh(merged, m));
    });
  }

  // Zemin: 60×60 cm mat porselen karo. Orta-açık sıcak gri (göz almaz), karolar arasında hafif ton farkı,
  // ince taneli doku ve yumuşak derz. Tek doku; reyon zeminleri aynı dokuyu renk tonuyla kullanır.
  let tileCanvas = null;
  function tileImage(dark) {
    if (tileCanvas && tileCanvas.dark === dark) return tileCanvas;
    const N = 4, P = 256, c = document.createElement("canvas");
    c.width = c.height = N * P; c.dark = dark;
    const x = c.getContext("2d");
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const base = dark ? [62, 68, 78] : [152, 147, 140];
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const v = (rnd() - 0.5) * (dark ? 8 : 12);
      x.fillStyle = `rgb(${base[0] + v},${base[1] + v},${base[2] + v * 0.9})`;
      x.fillRect(i * P, j * P, P, P);
      // hafif bulutlanma (doğal taş/beton izi)
      for (let k = 0; k < 5; k++) {
        const gx = i * P + rnd() * P, gy = j * P + rnd() * P, r = 40 + rnd() * 90;
        const gr = x.createRadialGradient(gx, gy, 0, gx, gy, r);
        const a = 0.025 + rnd() * 0.03, w = rnd() > 0.5 ? 255 : 0;
        gr.addColorStop(0, `rgba(${w},${w},${w},${a})`); gr.addColorStop(1, `rgba(${w},${w},${w},0)`);
        x.fillStyle = gr; x.fillRect(i * P, j * P, P, P);
      }
    }
    // ince tane
    const id = x.getImageData(0, 0, c.width, c.height), d = id.data;
    for (let q = 0; q < d.length; q += 4) { const n = (rnd() - 0.5) * 10; d[q] += n; d[q + 1] += n; d[q + 2] += n; }
    x.putImageData(id, 0, 0);
    // derz: 3 px, düşük kontrast; karo kenarında çok hafif pah gölgesi
    x.fillStyle = dark ? "rgba(20,24,30,.55)" : "rgba(120,114,106,.55)";
    for (let i = 0; i <= N; i++) { x.fillRect(i * P - 1.5, 0, 3, c.height); x.fillRect(0, i * P - 1.5, c.width, 3); }
    x.fillStyle = dark ? "rgba(255,255,255,.04)" : "rgba(255,255,255,.18)";
    for (let i = 0; i < N; i++) { x.fillRect(i * P + 2, 0, 2, c.height); x.fillRect(0, i * P + 2, c.width, 2); }
    return (tileCanvas = c);
  }
  const TILE_M = 2.4;                    // dokunun kapladığı alan (4 karo × 0,6 m)
  function tileTex(dark, w, d) {
    const tex = new T.CanvasTexture(tileImage(dark));
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(w / TILE_M, d / TILE_M);
    tex.anisotropy = 8;
    return tex;
  }
  function floorMat(dark) {
    return new T.MeshStandardMaterial({ map: tileTex(dark, SW, SD), roughness: 0.62, metalness: 0.0 });
  }
  // Reyon zemini: aynı karo, departman rengiyle hafifçe tonlanmış (shop-in-shop hissi, parlak beyaz yok)
  function padMat(dark, tint, k, w, d) {
    const tex = tileTex(dark, w, d);
    tex.offset.set(((w / 2) % TILE_M) / TILE_M, ((d / 2) % TILE_M) / TILE_M);
    const col = new T.Color(0xffffff).lerp(tint, k);
    return new T.MeshStandardMaterial({ map: tex, color: col, roughness: 0.62 });
  }

  const WALL_H = 4.6;
  function buildWalls(g, dark) {
    const wm = new T.MeshStandardMaterial({ color: dark ? 0x5b6472 : 0xf7f5f1, roughness: 0.9 });
    const back = new T.Mesh(new T.BoxGeometry(SW, WALL_H, 0.2), wm);
    back.position.set(0, WALL_H / 2, -SD / 2 + 0.1);
    const left = new T.Mesh(new T.BoxGeometry(0.2, WALL_H, SD), wm);
    left.position.set(-SW / 2 + 0.1, WALL_H / 2, 0);
    // Duvar dibi süpürgelik (mavi bant) — mağaza kimliği
    const band = new T.MeshStandardMaterial({ color: 0x193db0, roughness: 0.6 });
    const bb = new T.Mesh(new T.BoxGeometry(SW, 0.14, 0.24), band); bb.position.set(0, 0.07, -SD / 2 + 0.12);
    const lb = new T.Mesh(new T.BoxGeometry(0.24, 0.14, SD), band); lb.position.set(-SW / 2 + 0.12, 0.07, 0);
    g.add(back, left, bb, lb);
  }

  // ---------- Gerçekçilik yardımcıları
  // Fiksür altı yumuşak gölge: tek doku, tüm gölgeler tek geometride
  let shadowTex = null;
  function shadowMat() {
    if (!shadowTex) {
      const c = document.createElement("canvas"); c.width = c.height = 64;
      const x = c.getContext("2d"), gr = x.createRadialGradient(32, 32, 2, 32, 32, 32);
      gr.addColorStop(0, "rgba(0,0,0,0.5)"); gr.addColorStop(0.55, "rgba(0,0,0,0.28)"); gr.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      shadowTex = new T.CanvasTexture(c);
    }
    return new T.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.6, polygonOffset: true, polygonOffsetFactor: -1 });
  }
  function shadowPlane(list, w, d, x, z) { const pg = new T.PlaneGeometry(w, d); pg.rotateX(-Math.PI / 2); pg.translate(x, 0.032, z); list.push(pg); }
  function flushShadows(g, list) {
    if (!list.length || !T.BufferGeometryUtils) return;
    const m = new T.Mesh(T.BufferGeometryUtils.mergeBufferGeometries(list), shadowMat());
    m.renderOrder = 0;
    g.add(m);
    list.forEach((x) => x.dispose());
  }
  // Ürün fotoğrafı dokusu (yerel img/<kod>.jpg; yoksa düz renk kalır)
  const texCache = {};
  function photoMat(sku, fallback = 0xe9ecf1) {
    const m = new T.MeshBasicMaterial({ color: fallback });
    const done = (tex) => { m.map = tex; m.color.set(0xffffff); m.needsUpdate = true; };
    if (texCache[sku]) { if (texCache[sku].image) done(texCache[sku]); else texCache[sku].cbs.push(done); return m; }
    const entry = { cbs: [done] };
    texCache[sku] = entry;
    new T.TextureLoader().load(`img/${sku}.jpg`, (tex) => { tex.anisotropy = 4; Object.assign(entry, { image: tex.image }); texCache[sku] = tex; entry.cbs.forEach((f) => f(tex)); }, undefined, () => { delete texCache[sku]; });
    return m;
  }
  // Işıklı kampanya panoları: reyonun gerçek ürün fotoğrafları, üçlü gruplar halinde duvarın üst bandında
  function lightbox(g, items, a0, a1, fixed, ry, title) {
    const PW = 1.05, PH = 1.4, GAP = 0.08, GROUP = 3, GG = 0.7, Y0 = 3.62;
    const groupW = PW * GROUP + GAP * (GROUP - 1);
    const n = Math.max(0, Math.min(5, Math.floor((a1 - a0 + GG) / (groupW + GG))));
    if (!n) return;
    const used = n * groupW + (n - 1) * GG, start = a0 + (a1 - a0 - used) / 2;
    const frameM = new T.MeshStandardMaterial({ color: 0x1b1f27, roughness: 0.5 });
    const place = (o, along, out) => {
      if (ry === 0) o.position.set(along, o.position.y, fixed + out);
      else { o.rotation.y = ry; o.position.set(fixed + out, o.position.y, along); }
    };
    let k = 0;
    for (let gi = 0; gi < n; gi++) {
      const gx = start + gi * (groupW + GG);
      const fr = new T.Mesh(new T.BoxGeometry(groupW + 0.16, PH + 0.16, 0.06), frameM);
      fr.position.y = Y0;
      if (ry !== 0) fr.rotation.y = ry;
      place(fr, gx + groupW / 2, 0);
      g.add(fr);
      for (let i = 0; i < GROUP; i++) {
        const isBrand = gi % 2 === 1 && i === 1;            // her ikinci grupta ortada mavi kampanya paneli
        let m;
        if (isBrand) {
          const c = document.createElement("canvas"); c.width = 256; c.height = 340;
          const x = c.getContext("2d");
          x.fillStyle = "#193db0"; x.fillRect(0, 0, 256, 340);
          x.fillStyle = "#fff"; x.textAlign = "center";
          x.font = "800 30px Outfit, system-ui, sans-serif"; x.fillText("YENİ", 128, 140);
          x.font = "800 44px Outfit, system-ui, sans-serif"; x.fillText("SEZON", 128, 190);
          x.font = "700 20px Nunito, system-ui, sans-serif"; x.fillText(title.toLocaleUpperCase("tr"), 128, 240, 230);
          m = new T.MeshBasicMaterial({ map: new T.CanvasTexture(c) });
        } else {
          const p = items[k++ % items.length];
          m = photoMat(p.sku);
        }
        const pl = new T.Mesh(new T.PlaneGeometry(PW, PH), m);
        pl.position.y = Y0;
        place(pl, gx + PW / 2 + i * (PW + GAP), 0.04);
        g.add(pl);
      }
    }
  }
  // Giriş: cam vitrin, vitrin mankenleri, alarm (EAS) kapıları, saksılar
  function storefront(g, batch, ex) {
    const z = SD / 2;
    const glass = new T.MeshStandardMaterial({ color: 0xcfe2ef, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.2, depthWrite: false });
    const frame = new T.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.4, metalness: 0.5 });
    const H = 3.2, open = 2.4;
    [[-SW / 2, ex - open], [ex + open, SW / 2]].forEach(([a, b]) => {
      if (b - a < 0.5) return;
      const gm = new T.Mesh(new T.BoxGeometry(b - a, H, 0.04), glass); gm.position.set((a + b) / 2, H / 2, z); gm.renderOrder = 5; g.add(gm);
      const top = new T.Mesh(new T.BoxGeometry(b - a, 0.12, 0.12), frame); top.position.set((a + b) / 2, H, z); g.add(top);
      for (let x = a; x <= b + 0.01; x += 3) { const mu = new T.Mesh(new T.BoxGeometry(0.08, H, 0.1), frame); mu.position.set(Math.min(x, b), H / 2, z); g.add(mu); }
    });
    // Alarm kapıları (EAS): girişte iki ayak, mavi ışık şeridi
    const ped = new T.MeshStandardMaterial({ color: 0xf4f6f8, transparent: true, opacity: 0.75, roughness: 0.2 });
    const led = new T.MeshBasicMaterial({ color: 0x3d6bff });
    [-1.05, 1.05].forEach((dx) => {
      const p = new T.Mesh(new T.BoxGeometry(0.1, 1.55, 0.5), ped); p.position.set(ex + dx, 0.78, z - 0.9); g.add(p);
      const l = new T.Mesh(new T.BoxGeometry(0.11, 1.3, 0.03), led); l.position.set(ex + dx, 0.8, z - 0.9); g.add(l);
    });
    // Vitrin: girişin solunda podyum + mankenler (sokağa bakar)
    if (window.Models3D) {
      const px = ex - open - 3.2;
      const pod = new T.Mesh(new T.BoxGeometry(4.2, 0.2, 1.4), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }));
      pod.position.set(px, 0.1, z - 1.0); g.add(pod);
      const g2 = new T.Group(); g2.position.y = 0.2; g.add(g2);
      [{ gender: "f", pose: 0, top: "coat", bottom: "pants", topColor: 0xb98a55, bottomColor: 0x22242a },
       { gender: "m", pose: 2, top: "coat", bottom: "pants", topColor: 0x2c4a77, bottomColor: 0x7c7a52 },
       { gender: "f", pose: 1, top: "dress", topColor: 0x7a2433 }].forEach((mq, i) =>
        window.Models3D.mannequin(g2, batch, { x: px - 1.3 + i * 1.3, z: z - 1.0, ry: (i - 1) * 0.2, ...mq }));
    }
    // Saksı bitkileri
    const pot = new T.MeshStandardMaterial({ color: 0xe9e6e0, roughness: 0.7 }), leaf = new T.MeshStandardMaterial({ color: 0x3f7a4a, roughness: 0.8 });
    [ex - open - 0.6, ex + open + 0.6].forEach((x) => {
      const pt = new T.Mesh(new T.CylinderGeometry(0.28, 0.22, 0.5, 14), pot); pt.position.set(x, 0.25, z - 0.5); g.add(pt);
      const lf = new T.Mesh(new T.SphereGeometry(0.5, 12, 10), leaf); lf.position.set(x, 0.95, z - 0.5); lf.scale.set(1, 1.3, 1); g.add(lf);
    });
  }

  // Çift yüzlü, tavandan sarkan reyon tabelası
  function sign(text, color, w, x, z) {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 96;
    const g = c.getContext("2d");
    g.fillStyle = "#193db0"; g.fillRect(0, 0, 512, 96);              // LCW mavisi
    g.fillStyle = color; g.fillRect(0, 86, 512, 10);                 // reyon rengi alt şerit
    g.fillStyle = "#fff";
    g.font = "800 52px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(text.toLocaleUpperCase("tr"), 256, 52, 480);
    const tex = new T.CanvasTexture(c);
    tex.anisotropy = 4;
    const face = new T.MeshBasicMaterial({ map: tex });
    const side = new T.MeshBasicMaterial({ color: 0x193db0 });
    const h = w * 96 / 512;
    const grp = new T.Group();
    const b = new T.Mesh(new T.BoxGeometry(w, h, 0.06), [side, side, side, side, face, face]);
    b.position.y = 3.1;
    grp.add(b);
    const cm = new T.MeshBasicMaterial({ color: 0x888888 });
    [-w / 2 + 0.2, w / 2 - 0.2].forEach((cx) => {
      const cb = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.6, 4), cm);
      cb.position.set(cx, 3.1 + h / 2 + 0.3, 0);
      grp.add(cb);
    });
    grp.position.set(x, 0, z);
    return grp;
  }

  /**
   * opts: { store, zoneById, shelfRects(zone), target: { zone, shelf } }
   */
  function show(el, opts) {
    hide();
    const { store, zoneById, shelfRects } = opts;
    const target = opts.target || { zone: null, shelf: null };   // hedef olmadan da çalışır (keşif)
    const products = opts.products || [];
    const tz = target.zone ? zoneById[target.zone] : null;
    const tf = tz ? tz.floor : (opts.focusFloor ?? 0);     // hedefin katı
    const ff = opts.focusFloor ?? tf;                      // ayrıntılı çizilen (odak) kat
    const fill = !!opts.fill;                              // tam ekran navigasyon modu

    const sizeOf = () => {
      const w = el.clientWidth || 340;
      const h = fill ? (el.clientHeight || 600) : Math.round(Math.min(Math.max(w * 0.95, 300), 520));
      return [w, h];
    };
    const [width, height] = sizeOf();
    // Zayıf cihazlarda daha düşük çözünürlükle başla; kare süresine göre otomatik ayarlanır
    const lowEnd = (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 4) <= 2;
    let dpr = Math.min(window.devicePixelRatio || 1, lowEnd ? 1.5 : 2);
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height);
    renderer.outputEncoding = T.LinearEncoding; // renkler tasarlandığı gibi (sRGB çıkışı soluklaştırıyordu)
    el.innerHTML = "";
    el.appendChild(renderer.domElement);

    const scene = new T.Scene();
    const bg = getComputedStyle(el).backgroundColor || "#f4f6fa";
    scene.background = new T.Color(bg);
    const dark = scene.background.getHSL({}).l < 0.3;

    scene.add(new T.HemisphereLight(0xffffff, dark ? 0x223040 : 0x9aa3b0, dark ? 0.85 : 0.75));
    const sun = new T.DirectionalLight(0xffffff, 0.7);
    sun.position.set(-15, 40, 25);
    scene.add(sun);
    const warm = new T.DirectionalLight(0xfff4e6, 0.22);        // sıcak dolgu ışığı (mağaza aydınlatması)
    warm.position.set(20, 25, -15);
    scene.add(warm);

    const animated = [];
    let targetShelfPos = null;
    const spot = tz && window.Layout && window.Layout.shelfSpot(target.zone, target.shelf);
    if (spot) {
      targetShelfPos = new T.Vector3(X(spot.rect.x + spot.rect.w / 2), Y(tf), Z(spot.rect.y + spot.rect.h / 2));
      targetShelfPos.front = Z(spot.rect.y + spot.rect.h) + 0.25;
      targetShelfPos.cx = targetShelfPos.x;
    }

    store.floors.forEach((f) => {
      const active = f.id === ff;
      // Hedef kattan yüksekteki katlar görüşü kapatmasın diye çok saydam
      const op = active ? 1 : (f.id > ff ? 0.12 : 0.35);
      const g = new T.Group();
      g.position.y = Y(f.id);
      scene.add(g);

      // Hedefin üstündeki katlar: yalnızca ince dış çizgi (görüşü kapatmasın)
      if (f.id > ff) {
        const outline = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(SW, 0.4, SD)),
          new T.LineBasicMaterial({ color: dark ? 0x5a6a80 : 0x9aa5b1, transparent: true, opacity: 0.35 }));
        outline.position.y = -0.2;
        g.add(outline);
        return;
      }

      const slab = box(SW, 0.4, SD, active ? floorMat(dark) : mat(dark ? 0x2a3442 : 0xe9edf3, op));
      slab.position.set(0, -0.2, 0);
      g.add(slab);
      const edges = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(SW + 0.04, 0.44, SD + 0.04)),
        new T.LineBasicMaterial({ color: dark ? 0x5a6a80 : 0x9aa5b1, transparent: true, opacity: active ? 0.9 : 0.4 }));
      edges.position.copy(slab.position);
      g.add(edges);

      if (active) {
        const floorTag = label(f.name, { size: 1.1, bg: "#1f3a93", color: "#fff" });
        floorTag.position.set(-SW / 2 + 0.5, 4.2, -SD / 2 + 1);
        floorTag.center.set(0, 0.5);
        g.add(floorTag);
        buildWalls(g, dark);
      }

      const batch = active && MD ? new MD.Batch() : null;
      const shadows = [];
      f.zones.forEach((z, zi) => {
        const isT = z.id === target.zone;
        const zc = new T.Color(z.color);
        const w = z.w * SCALE, d = z.h * SCALE;
        const cx = X(z.x + z.w / 2), cz = Z(z.y + z.h / 2);

        // Reyon zemini: departmanın renginde hafif bir halı (shop-in-shop)
        // Opak, zemin rengiyle önceden karıştırılmış renk: saydam katmanlar kamera döndükçe sıra değiştirip titriyordu
        const floorC = new T.Color(dark ? 0x39424f : 0xc9c5be);
        const padC = floorC.clone().lerp(zc, active ? (isT ? 0.38 : 0.24) : 0.14);
        const pad = box(w, 0.02, d, active ? padMat(dark, zc, isT ? 0.1 : 0.045, w, d) : f.id < ff ? mat(padC, 1) : mat(padC, op * 0.5));
        pad.position.set(cx, 0.012, cz);
        g.add(pad);
        if (!active) return;

        if (!batch) {                         // modeller yüklenemezse basit kutular
          if (!z.service) shelfRects(z).forEach((r) => {
            const s = box(r.w * SCALE * 0.9, SHELF_H, r.h * SCALE * 0.7, mat(zc, 1));
            s.position.set(X(r.x + r.w / 2), SHELF_H / 2, Z(r.y + r.h / 2)); g.add(s);
          });
        } else if (z.service) {
          if (z.id === "Z-KAS") MD.cashDesk(g, { x: cx, z: cz + 0.4, w: Math.min(w - 1.2, 4) });
          else MD.fittingRooms(g, { x: cx, z: cz, w: w - 0.6, d: d - 0.8, n: Math.max(2, Math.round((w - 0.6) / 1.5)), accent: 0x1f3a93 });
        } else {
          const pal = MD.PALETTES[z.id] || [0x8d939c];
          const defs = DEFAULT_TYPES[z.id] || ["tee"];
          let lowest = 0;
          shelfRects(z).forEach((r, ri) => {
            const hit = isT && r.id === target.shelf;
            const px = X(r.x + r.w / 2), pz = Z(r.y + r.h / 2);
            const rw = r.w * SCALE, rd = r.h * SCALE;
            lowest = Math.max(lowest, r.y + r.h);
            const here = products.filter((p) => p.zone === z.id && p.shelf === r.id);
            const type = here.length ? MD.typeOf(here[0].name, here[0].cat) : defs[ri % defs.length];
            const colors = here.length ? here.map((p) => MD.colorOf(p.color)) : pal;
            buildFixture(g, batch, type, ri, px, pz, rw, rd, colors, zi * 31 + ri);
            shadowPlane(shadows, rw * 0.9, rd * 0.85, px, pz);

            const id = label(r.id, { size: 0.55, bg: hit ? "#ff3b6b" : "rgba(255,255,255,0.88)", color: hit ? "#fff" : "#445" });
            id.position.set(px, 2.25, pz + rd / 2 - 0.2);
            g.add(id);
            // İndirimli ürün varsa rafın üstünde kırmızı yüzde tabelası
            const sale = here.filter((p) => p.old > p.price);
            if (sale.length) {
              const pct = Math.max(...sale.map((p) => Math.round((1 - p.price / p.old) * 100)));
              const tag = label(`%${pct} İNDİRİM`, { size: 0.6, bg: "#e5484d", color: "#fff" });
              tag.position.set(px, 2.85, pz + rd / 2 - 0.2);
              g.add(tag);
            }

            if (hit) {
              const hm = mat(HL, 0.55, { emissive: HL, emissiveIntensity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
              const hp = box(rw - 0.25, 0.04, rd - 0.25, hm);
              hp.position.set(px, 0.05, pz);
              hp.renderOrder = 1;
              g.add(hp);
              animated.push((t) => { hm.opacity = 0.35 + 0.35 * (0.5 + 0.5 * Math.sin(t * 4)); });
            }
          });

          // Duvar üniteleri (arka ve sol duvar boyunca)
          const accent = zc.clone().lerp(new T.Color(0xffffff), 0.55).getHex();
          const wallType = defs[0];
          const zoneItems = products.filter((p) => p.zone === z.id);
          if (z.y <= 25) {
            shadowPlane(shadows, w, 1.4, cx, -SD / 2 + 0.6);
            if (zoneItems.length) lightbox(g, zoneItems, X(z.x) + 0.3, X(z.x + z.w) - 0.3, -SD / 2 + 0.22, 0, z.name);
            const n = Math.floor((w - 0.4) / 1.25);
            for (let i = 0; i < n; i++)
              MD.wallBay(g, batch, { x: X(z.x) + 0.2 + 0.625 + i * 1.25, z: -SD / 2 + 0.3, type: wallType, colors: pal, seed: zi * 13 + i, accent });
          }
          if (z.x <= 25) {
            shadowPlane(shadows, 1.4, d, -SW / 2 + 0.6, cz);
            if (zoneItems.length) lightbox(g, zoneItems.slice().reverse(), Z(z.y) + 0.3, Z(z.y + z.h) - 0.3, -SW / 2 + 0.22, Math.PI / 2, z.name);
            const n = Math.floor((d - 0.4) / 1.25);
            for (let i = 0; i < n; i++)
              MD.wallBay(g, batch, { x: -SW / 2 + 0.3, z: Z(z.y) + 0.2 + 0.625 + i * 1.25, ry: Math.PI / 2, type: defs[1 % defs.length], colors: pal, seed: zi * 17 + i, accent });
          }
          // Reyon önünde boş alan varsa manken podyumu
          const free = (z.y + z.h - lowest) * SCALE;
          if (free > 2 && MANNEQUIN[z.id]) {
            const mz = Z(lowest) + free / 2;
            const pod = box(Math.min(w - 2, 4.2), 0.15, 1.2, mat(0xf5f5f2, 1));
            pod.position.set(cx, 0.075, mz);
            g.add(pod);
            shadowPlane(shadows, Math.min(w - 2, 4.2) + 0.8, 2, cx, mz);
            MANNEQUIN[z.id].forEach((mq, i, arr) => {
              const mx = cx + (i - (arr.length - 1) / 2) * 1.2;
              const g2 = new T.Group(); g2.position.y = 0.15; g.add(g2);
              MD.mannequin(g2, batch, { x: mx, z: mz, ry: (i - 1) * 0.25, ...mq });
            });
          }
        }
        // Tavandan sarkan reyon tabelası
        g.add(sign(z.name, z.color, Math.min(w - 1.2, 5.5), cx, Z(z.y) + 0.8));
      });
      if (f.entrance && active && batch) storefront(g, batch, X(f.entrance.x));
      if (batch) { bakeStatic(g); batch.build(g); }
      flushShadows(g, shadows);

      if (f.entrance && active) {            // giriş yalnızca kendi katı görüntülenirken
        const ex = X(f.entrance.x), ez = SD / 2;
        const fm = mat(0x1f3a93, op);
        const l = box(0.3, 3, 0.3, fm); l.position.set(ex - 1.6, 1.5, ez);
        const rr = box(0.3, 3, 0.3, fm); rr.position.set(ex + 1.6, 1.5, ez);
        const top = box(3.5, 0.35, 0.35, fm); top.position.set(ex, 3, ez);
        g.add(l, rr, top);
        const el2 = label("🚪 Giriş", { size: 0.8 });
        el2.position.set(ex, 3.9, ez);
        g.add(el2);
      }
    });

    // Merdiven (zemin → 1. kat)
    const st = store.floors[0].stairs;
    const steps = 14, sx0 = X(st.x) + 3.5, sx1 = X(st.x) - 2.5, sz = Z(st.y);
    const stairMat = mat(dark ? 0x7d8899 : 0xc3cad4, ff === 0 ? 1 : 0.9);
    for (let i = 0; i < steps; i++) {
      const sh = (FLOOR_H / steps);
      const s = box((sx0 - sx1) / steps, sh * (i + 1), 2.6, stairMat);
      s.position.set(sx0 - (i + 0.5) * (sx0 - sx1) / steps, sh * (i + 1) / 2, sz);
      scene.add(s);
    }
    const stl = label("🪜 Merdiven", { size: 0.7 });
    stl.position.set(ff === 0 ? X(st.x) : sx1 - 1, Y(ff) + 2.2, sz + 2);   // etiket görüntülenen katta
    scene.add(stl);

    // Rota (rota motorundan gelen yol; katlar arası merdiven boyunca)
    const routeGroup = new T.Group();
    scene.add(routeGroup);
    const routeMat = new T.MeshBasicMaterial({ color: 0xff6f90 });        // opak: saydam sıralama titremesi yok
    const dotMat = new T.MeshBasicMaterial({ color: HL });
    const dotGeo = new T.SphereGeometry(0.22, 12, 8);
    let routeCurve = null, routeLen = 1, routeDots = [];
    function setRoute(path) {
      routeGroup.children.forEach((o) => { if (o.geometry !== dotGeo) o.geometry.dispose(); });
      routeGroup.clear();
      routeDots = []; routeCurve = null;
      if (!path || path.length < 2) { dirty = true; return; }
      const pts = path.map((p) => new T.Vector3(X(p.x), Y(p.floor) + 0.12, Z(p.y)));
      const curve = new T.CurvePath();
      for (let i = 0; i < pts.length - 1; i++) if (pts[i].distanceToSquared(pts[i + 1]) > 1e-6) curve.add(new T.LineCurve3(pts[i], pts[i + 1]));
      if (!curve.curves.length) return;
      routeCurve = curve;
      routeLen = curve.getLength();
      routeGroup.add(new T.Mesh(new T.TubeGeometry(curve, Math.min(400, Math.max(24, Math.round(routeLen * 6))), 0.11, 6, false), routeMat));
      const N = Math.max(3, Math.min(24, Math.round(routeLen / 3)));
      for (let i = 0; i < N; i++) { const d = new T.Mesh(dotGeo, dotMat); routeGroup.add(d); routeDots.push(d); }
      dirty = true;
    }
    animated.push((t) => {
      if (!routeCurve) return;
      routeDots.forEach((d, i) => d.position.copy(routeCurve.getPointAt(((t * 1.6) / routeLen * 4 + i / routeDots.length) % 1)));
    });

    // Kullanıcı işareti: mavi nokta + bakış yönü konisi + belirsizlik halkası
    const user = new T.Group();
    user.visible = false;
    scene.add(user);
    const blue = 0x2f6fed;
    const dot = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 0.12, 28), new T.MeshBasicMaterial({ color: blue }));
    dot.position.y = 0.2;
    const rim = new T.Mesh(new T.CylinderGeometry(0.55, 0.55, 0.1, 28), new T.MeshBasicMaterial({ color: 0xffffff }));
    rim.position.y = 0.17;
    const beam = new T.Mesh(new T.CircleGeometry(2.6, 24, Math.PI / 2 - Math.PI / 6, Math.PI / 3),
      new T.MeshBasicMaterial({ color: blue, transparent: true, opacity: 0.28, side: T.DoubleSide, depthWrite: false }));
    beam.rotation.x = -Math.PI / 2;
    beam.position.y = 0.14;
    const beamPivot = new T.Group(); beamPivot.add(beam); beamPivot.visible = false;
    const accRing = new T.Mesh(new T.CircleGeometry(1, 40),
      new T.MeshBasicMaterial({ color: blue, transparent: true, opacity: 0.14, depthWrite: false }));
    accRing.rotation.x = -Math.PI / 2; accRing.position.y = 0.1;
    const halo = new T.Mesh(new T.RingGeometry(0.6, 0.75, 32), new T.MeshBasicMaterial({ color: blue, transparent: true, side: T.DoubleSide, depthWrite: false }));
    halo.rotation.x = -Math.PI / 2; halo.position.y = 0.22;
    const pole = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 2.2, 6), new T.MeshBasicMaterial({ color: blue, transparent: true, opacity: 0.5 }));
    pole.position.y = 1.2;
    accRing.renderOrder = 2; beam.renderOrder = 3; halo.renderOrder = 4;
    user.add(accRing, beamPivot, rim, dot, halo, pole);
    const userTarget = new T.Vector3();
    let userHeading = null, userAcc = 2, userAccS = 2, userFloor = null, userInit = false, follow = !!opts.follow;
    // Ölü hesap: konum adım adım (≈0,5–1 sn) gelir; son güncellemelerden yürüme hızı tahmin edilir,
    // nokta iki güncelleme arasında bu hızla akıcı ilerler, kritik sönümlü yay ile hedefe oturur.
    const lastFix = new T.Vector3(), velo = new T.Vector3(), predicted = new T.Vector3(), userVel = new T.Vector3();
    let lastFixT = 0;
    function setUser(pos, heading, acc) {
      if (!pos) { user.visible = false; dirty = true; return; }
      const now = performance.now();
      userTarget.set(X(pos.x), Y(pos.floor), Z(pos.y));
      const jump = !userInit || pos.floor !== userFloor || userTarget.distanceTo(lastFix) > 4;
      if (jump) { velo.set(0, 0, 0); if (!userInit || pos.floor !== userFloor) { user.position.copy(userTarget); userVel.set(0, 0, 0); } }
      else if (lastFixT) {
        const dts = Math.max(0.05, (now - lastFixT) / 1000);
        const v = userTarget.clone().sub(lastFix).divideScalar(dts);
        v.y = 0;
        if (v.length() > 2.2) v.setLength(2.2);                  // insan yürüyüşü üst sınırı
        velo.lerp(v, 0.55);
      }
      lastFix.copy(userTarget); lastFixT = now;
      userInit = true;
      userFloor = pos.floor;
      user.visible = !walk.on;
      userHeading = heading;
      userAcc = Math.max(0.6, acc || 1);
      dirty = true;
    }
    animated.push((t, dt = 0.016) => {
      if (!user.visible) return;
      const since = Math.min(1.1, (performance.now() - lastFixT) / 1000);
      predicted.copy(lastFix).addScaledVector(velo, since * (since < 1.1 ? 1 : 0));
      // kritik sönümlü yay (k=70, c=2√k)
      // kararlı tümleme: uzun karede (yavaş cihaz) küçük adımlara böl; çok uzaksa doğrudan atla
      const kS = 70, cS = 2 * Math.sqrt(kS);
      if (user.position.distanceTo(predicted) > 6 || !isFinite(user.position.x)) { user.position.copy(predicted); userVel.set(0, 0, 0); }
      const nSub = Math.min(30, Math.ceil(dt / 0.008)), h = dt / nSub;
      for (let k = 0; k < nSub; k++) {
        const ax = (predicted.x - user.position.x) * kS - userVel.x * cS, az = (predicted.z - user.position.z) * kS - userVel.z * cS;
        userVel.x += ax * h; userVel.z += az * h;
        user.position.x += userVel.x * h; user.position.z += userVel.z * h;
      }
      user.position.y += (predicted.y - user.position.y) * (1 - Math.exp(-dt * 10));
      userAccS += (userAcc - userAccS) * (1 - Math.exp(-dt * 3));
      if (velo.lengthSq() > 0.01 || userVel.lengthSq() > 0.001) dirty = true;
      const s = userAccS; accRing.scale.set(s, s, 1);
      if (userHeading != null) {
        beamPivot.visible = true;
        const want = -userHeading * Math.PI / 180;
        let d = want - beamPivot.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
        beamPivot.rotation.y += d * (1 - Math.exp(-dt * 8));
      }
      const k = (t * 0.8) % 1;
      halo.scale.set(1 + k * 1.8, 1 + k * 1.8, 1);
      halo.material.opacity = 0.7 * (1 - k);
    });

    // Hedefin üstünde zıplayan işaret
    if (targetShelfPos) {
      const pin = new T.Group();
      const head = new T.Mesh(new T.SphereGeometry(0.55, 24, 16), mat(HL, 1, { emissive: HL, emissiveIntensity: 0.3 }));
      head.position.y = 0.9;
      const tip = new T.Mesh(new T.ConeGeometry(0.45, 1.1, 24), mat(HL, 1, { emissive: HL, emissiveIntensity: 0.3 }));
      tip.rotation.x = Math.PI;
      tip.position.y = 0.15;
      pin.add(head, tip);
      const base = targetShelfPos.clone();
      base.y += 2.9;
      pin.position.copy(base);
      scene.add(pin);
      const ring = new T.Mesh(new T.RingGeometry(0.9, 1.15, 40),
        new T.MeshBasicMaterial({ color: HL, transparent: true, side: T.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(targetShelfPos.x, targetShelfPos.y + 0.08, targetShelfPos.front + 0.3);
      scene.add(ring);
      // Hedef ürünün kendi fotoğrafı: rafın üstünde süzülen kart (fotoğraf yoksa kırmızı iğne kalır)
      let card = null;
      if (opts.targetSku && tf === ff) {
        const im = new Image();
        im.onload = () => {
          if (!ctx) return;
          const c = document.createElement("canvas"); c.width = 280; c.height = 400;
          const x = c.getContext("2d");
          const r = 22;
          x.fillStyle = "#ffffff";
          x.beginPath(); x.moveTo(r, 0); x.arcTo(280, 0, 280, 360, r); x.arcTo(280, 360, 0, 360, r); x.arcTo(0, 360, 0, 0, r); x.arcTo(0, 0, 280, 0, r); x.fill();
          x.beginPath(); x.moveTo(110, 358); x.lineTo(140, 398); x.lineTo(170, 358); x.fill();
          x.save(); x.beginPath(); x.rect(12, 12, 256, 300); x.clip();
          const s = Math.max(256 / im.width, 300 / im.height);
          x.drawImage(im, 140 - im.width * s / 2, 12, im.width * s, im.height * s); x.restore();
          x.fillStyle = "#e3000f"; x.fillRect(12, 316, 256, 34);
          x.fillStyle = "#fff"; x.font = "800 22px Outfit, system-ui, sans-serif"; x.textAlign = "center"; x.fillText("BURADA", 140, 341);
          const sp = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), depthTest: false }));
          sp.scale.set(1.75, 2.5, 1); sp.renderOrder = 20; sp.center.set(0.5, 0);
          sp.position.copy(targetShelfPos); sp.position.y += 2.2;
          scene.add(sp);
          card = sp;
          pin.visible = false;
        };
        im.src = `img/${opts.targetSku}.jpg`;
      }
      animated.push((t) => {
        if (card) card.position.y = targetShelfPos.y + 2.2 + (0.5 + 0.5 * Math.sin(t * 2.2)) * 0.25;
        pin.position.y = base.y + (0.5 + 0.5 * Math.sin(t * 2.4)) * 0.35;   // yumuşak süzülme
        pin.rotation.y = t * 0.8;
        const s = 1 + ((t * 0.9) % 1) * 1.6;
        ring.scale.set(s, s, s);
        ring.material.opacity = 1 - ((t * 0.9) % 1);
      });
    }

    // ------------------------------------------------------------ Kamera
    // Yakın/uzak sınırı dar tutulur: derinlik hassasiyeti artar, üst üste duran yüzeyler titremez.
    const camera = new T.PerspectiveCamera(fill ? 50 : 42, width / height, 0.4, 260);
    const focusY = Y(ff);
    const look = new T.Vector3(0, focusY, 1);
    let tilted = true;
    const overviewPos = () => {
      // Dikey ekranda mağaza genişliği sığsın; büyük mağazada orantılı uzaklaş
      const [w, h] = sizeOf(), sizeK = SW / 40, k = fill ? Math.min(2.4, Math.max(0.9, 0.78 / (w / h))) * sizeK : sizeK;
      return tilted ? new T.Vector3(-3 * k, focusY + 22 * k, 17 * k) : new T.Vector3(0, focusY + 33 * k, 2.5 * k);
    };
    camera.position.copy(overviewPos());
    const controls = new T.OrbitControls(camera, renderer.domElement);
    controls.target.copy(look);
    controls.enableDamping = true;
    controls.dampingFactor = 0.14;
    controls.screenSpacePanning = false;          // kaydırma zemin düzleminde kalır
    controls.minPolarAngle = 0.04;
    controls.maxPolarAngle = Math.PI * 0.42;
    controls.minDistance = 3;
    controls.maxDistance = 70 * (SW / 40);
    controls.rotateSpeed = 0.55;
    // Harita uygulaması gibi: tek parmak kaydır · iki parmak sıkıştır (yakınlaştır) · iki parmak çevir (döndür, aşağıda)
    controls.touches = { ONE: T.TOUCH.PAN, TWO: T.TOUCH.DOLLY_PAN };
    controls.mouseButtons = { LEFT: T.MOUSE.PAN, MIDDLE: T.MOUSE.DOLLY, RIGHT: T.MOUSE.ROTATE };
    controls.autoRotate = false;
    let interacting = false, lastInteract = performance.now(), dirty = true, viewCb = null, lastAz = 99, headingMode = false;
    let pickCb = null, tapCb = null, onFollow = null;
    const stopFollow = () => { headingMode = false; if (follow) { follow = false; onFollow && onFollow(false); } };
    controls.addEventListener("start", () => { interacting = true; stopFollow(); });
    controls.addEventListener("end", () => { interacting = false; lastInteract = performance.now(); });
    controls.addEventListener("change", () => { clampTarget(); dirty = true; });
    renderer.domElement.addEventListener("wheel", () => { lastInteract = performance.now(); }, { passive: true });
    renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault());

    // Kamera mağazanın dışına kaymasın
    function clampTarget() {
      const t = controls.target;
      const nx = Math.max(-SW / 2, Math.min(SW / 2, t.x)), nz = Math.max(-SD / 2, Math.min(SD / 2, t.z));
      const dx = nx - t.x, dz = nz - t.z;
      if (dx || dz) { t.x = nx; t.z = nz; camera.position.x += dx; camera.position.z += dz; }
    }

    // İki parmakla çevirerek döndürme (twist)
    const UP = new T.Vector3(0, 1, 0);
    let twist = null;
    const tAngle = (ts) => Math.atan2(ts[1].clientY - ts[0].clientY, ts[1].clientX - ts[0].clientX);
    renderer.domElement.addEventListener("touchstart", (e) => { if (e.touches.length === 2) twist = tAngle(e.touches); }, { passive: true });
    renderer.domElement.addEventListener("touchmove", (e) => {
      if (e.touches.length !== 2 || twist == null) return;
      const a = tAngle(e.touches);
      let d = a - twist; d = Math.atan2(Math.sin(d), Math.cos(d));
      twist = a;
      if (Math.abs(d) < 0.002) return;
      const off = camera.position.clone().sub(controls.target).applyAxisAngle(UP, d);   // parmaklarla aynı yönde döner
      camera.position.copy(controls.target).add(off);
      lastInteract = performance.now(); dirty = true;
    }, { passive: true });
    renderer.domElement.addEventListener("touchend", (e) => { if (e.touches.length < 2) twist = null; }, { passive: true });

    // Dokunma: tek dokunuş = seç / konum işaretle, çift dokunuş = oraya yakınlaş
    const ray = new T.Raycaster(), ndc = new T.Vector2();
    function floorPoint(cx, cy) {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = new T.Vector3();
      if (!ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -focusY), hit)) return null;
      const px = hit.x / SCALE + CX, py = hit.z / SCALE + CZ;
      if (px < 0 || py < 0 || px > SZ.w || py > SZ.h) return null;
      return { floor: ff, x: px, y: py, v: hit };
    }
    let down = null, multi = false, lastTap = null, tapTimer = 0;
    renderer.domElement.addEventListener("pointerdown", (e) => {
      if (!e.isPrimary) { multi = true; return; }
      multi = false;
      down = { x: e.clientX, y: e.clientY, t: e.timeStamp };     // olay zamanı: ağır karede de doğru süre
    });
    renderer.domElement.addEventListener("pointerup", (e) => {
      if (!e.isPrimary || !down || multi || walk.on) { down = null; return; }
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = e.timeStamp - down.t, downT = down.t;
      down = null;
      if (moved > 10 || dt > 500) return;
      const pt = floorPoint(e.clientX, e.clientY);
      const now = e.timeStamp;
      // Çift dokunuş: ikinci dokunuşun başladığı an ile ilkinin bittiği an arası (yavaş cihazlarda da güvenilir)
      if (lastTap && downT - lastTap.t < 450 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40) {
        clearTimeout(tapTimer); lastTap = null;
        if (pt) {                                         // çift dokunuş: yarı mesafeye yakınlaş
          stopFollow();
          const off = camera.position.clone().sub(controls.target).multiplyScalar(0.5);
          if (off.length() < controls.minDistance) off.setLength(controls.minDistance);
          flyTo(pt.v.clone().add(off), pt.v.clone(), 0.45);
        }
        return;
      }
      lastTap = { x: e.clientX, y: e.clientY, t: now };
      clearTimeout(tapTimer);
      tapTimer = setTimeout(() => {
        lastTap = null;
        if (!pt) return;
        const p = { floor: pt.floor, x: pt.x, y: pt.y };
        if (pickCb) pickCb(p); else if (tapCb) tapCb(p);
      }, 330);
    });

    // Animasyonlu kamera geçişi
    let fly = null;
    function flyTo(pos, tgt, dur = 0.9) {
      fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: tgt, start: clock.getElapsedTime(), dur };
    }
    function setTilt(on) {
      tilted = on;
      const sph = new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
      sph.phi = on ? 0.95 : 0.06;
      flyTo(new T.Vector3().setFromSpherical(sph).add(controls.target), controls.target.clone(), 0.6);
    }

    // Seçili raf vurgusu (mavi çerçeve)
    const selMat = new T.MeshBasicMaterial({ color: 0x2f6fed, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    let selMesh = null;
    function select(rect) {
      if (selMesh) { scene.remove(selMesh); selMesh.geometry.dispose(); selMesh = null; }
      if (rect) {
        const w = rect.w * SCALE, d = rect.h * SCALE, b = 0.14;
        const sh = new T.Shape(); sh.moveTo(-w / 2, -d / 2); sh.lineTo(w / 2, -d / 2); sh.lineTo(w / 2, d / 2); sh.lineTo(-w / 2, d / 2); sh.closePath();
        const hole = new T.Path(); hole.moveTo(-w / 2 + b, -d / 2 + b); hole.lineTo(-w / 2 + b, d / 2 - b); hole.lineTo(w / 2 - b, d / 2 - b); hole.lineTo(w / 2 - b, -d / 2 + b); hole.closePath();
        sh.holes.push(hole);
        selMesh = new T.Mesh(new T.ShapeGeometry(sh), selMat);
        selMesh.rotation.x = -Math.PI / 2;
        selMesh.position.set(X(rect.x + rect.w / 2), Y(ff) + 0.06, Z(rect.y + rect.h / 2));
        scene.add(selMesh);
      }
      dirty = true;
    }


    // ------------------------------------------------------------ Gezinti (birinci şahıs) modu
    // Göz yüksekliği 1,62 m. Masaüstü: sürükle = bak, WASD/oklar = yürü (Shift koş). Telefon/tablet:
    // sol altta joystick ile yürü, ekranın kalanında parmakla bak. Raflara çarpılmaz (yol bulma ızgarası).
    // Raftaki bir ürüne dokun: o ürünün sayfası açılır (örnek rengi + raf konumundan ürün bulunur).
    const EYE = 1.62;
    const walk = { on: false, yaw: 0, pitch: -0.08, keys: new Set(), joy: null, look: null, vel: new T.Vector3(), saved: null, pickCb: null, ui: null, bob: 0 };
    // Tavan + ışık panelleri (yalnızca gezintide görünür)
    const ceiling = new T.Group(); ceiling.visible = false; scene.add(ceiling);
    {
      const cm = new T.MeshBasicMaterial({ color: dark ? 0x3a414d : 0xe4e5e3, side: T.DoubleSide });
      const cp = new T.Mesh(new T.PlaneGeometry(SW, SD), cm); cp.rotation.x = Math.PI / 2; cp.position.y = Y(ff) + WALL_H; ceiling.add(cp);
      const panels = [];
      for (let x = -SW / 2 + 2; x < SW / 2 - 1; x += 3.2) for (let z = -SD / 2 + 2; z < SD / 2 - 1; z += 3.2) {
        const pg = new T.PlaneGeometry(1.2, 0.3); pg.rotateX(Math.PI / 2); pg.translate(x, Y(ff) + WALL_H - 0.01, z); panels.push(pg);
      }
      if (T.BufferGeometryUtils && panels.length) ceiling.add(new T.Mesh(T.BufferGeometryUtils.mergeBufferGeometries(panels), new T.MeshBasicMaterial({ color: 0xfffdf6, side: T.DoubleSide })));
      panels.forEach((x) => x.dispose());
    }
    const storeOf = (v) => ({ floor: ff, x: v.x / SCALE + CX, y: v.z / SCALE + CZ });
    const canStand = (x, z) => {
      const p = storeOf({ x, z });
      if (p.x < 4 || p.y < 4 || p.x > SZ.w - 4 || p.y > SZ.h - 2) return false;
      return !window.Nav || !window.Nav.free || window.Nav.free(ff, p.x, p.y);
    };
    function walkUI(on) {
      if (walk.ui) { walk.ui.remove(); walk.ui = null; }
      if (!on) return;
      if (getComputedStyle(el).position === "static") el.style.position = "relative";
      const ui = document.createElement("div"); ui.className = "walk-ui";
      ui.innerHTML = `<div class="walk-joy" aria-label="Yürümek için sürükle"><i></i></div>
        <div class="walk-hint">${matchMedia("(pointer: coarse)").matches ? "Sol altta sürükle: yürü · Ekranı kaydır: bak · Ürüne dokun: sayfası açılır" : "WASD / oklar: yürü · Sürükle: bak · Ürüne tıkla: sayfası açılır"}</div>
        <div class="walk-dot"></div>`;
      el.appendChild(ui);
      walk.ui = ui;
      setTimeout(() => ui.querySelector(".walk-hint") && ui.querySelector(".walk-hint").classList.add("fade"), 4500);
      const pad = ui.querySelector(".walk-joy"), knob = pad.querySelector("i");
      const upd = (e) => {
        const r = pad.getBoundingClientRect(), R = r.width / 2;
        let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R);
        const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        walk.joy = { x: dx / R, y: dy / R };
      };
      pad.addEventListener("pointerdown", (e) => { e.stopPropagation(); pad.setPointerCapture(e.pointerId); upd(e); });
      pad.addEventListener("pointermove", (e) => { if (walk.joy) upd(e); });
      const end = () => { walk.joy = null; knob.style.transform = ""; };
      pad.addEventListener("pointerup", end); pad.addEventListener("pointercancel", end);
    }
    function setWalk(on, start) {
      if (on === walk.on) return;
      walk.on = on;
      fly = null; stopFollow();
      if (on) {
        walk.saved = { p: camera.position.clone(), t: controls.target.clone(), near: camera.near, fov: camera.fov };
        controls.enabled = false;
        let p = start ? new T.Vector3(X(start.x), 0, Z(start.y)) : user.visible ? user.position.clone() : null;
        let face = null;
        if (!p && targetShelfPos) { p = new T.Vector3(targetShelfPos.x, 0, targetShelfPos.front + 1.6); face = targetShelfPos; }
        if (!p) { const en = store.floors[ff] && store.floors[ff].entrance; p = new T.Vector3(en ? X(en.x) : 0, 0, SD / 2 - 2.5); }
        if (!canStand(p.x, p.z)) {                         // rafın içinde başlama: en yakın boş noktaya
          let best = null;
          for (let r = 0.5; r < 6 && !best; r += 0.5) for (let a = 0; a < 16; a++) {
            const x = p.x + Math.cos(a / 16 * Math.PI * 2) * r, z = p.z + Math.sin(a / 16 * Math.PI * 2) * r;
            if (canStand(x, z)) { best = new T.Vector3(x, 0, z); break; }
          }
          if (best) p = best;
        }
        walk.yaw = face ? Math.atan2(-(face.x - p.x), -(face.z - p.z)) : (userHeading != null && user.visible ? -userHeading * Math.PI / 180 : 0);
        walk.pitch = -0.1;
        if (start && start.yaw != null) { walk.yaw = start.yaw; walk.pitch = start.pitch || 0; }
        camera.position.set(p.x, Y(ff) + EYE, p.z);
        camera.near = 0.05; camera.fov = 68; camera.updateProjectionMatrix();
        ceiling.visible = true; user.visible = false;
        // Kuşbakışı için büyük tutulan etiketler göz hizasında küçülür
        scene.traverse((o) => { if (o.isSprite && !o.userData.s0) { o.userData.s0 = o.scale.clone(); o.scale.multiplyScalar(0.38); } });
        walkUI(true);
        renderer.domElement.style.cursor = "grab";
      } else {
        controls.enabled = true;
        if (walk.saved) {
          camera.near = walk.saved.near; camera.fov = walk.saved.fov; camera.updateProjectionMatrix();
          flyTo(walk.saved.p, walk.saved.t, 0.6);
        }
        ceiling.visible = false; user.visible = userInit;
        scene.traverse((o) => { if (o.isSprite && o.userData.s0) { o.scale.copy(o.userData.s0); delete o.userData.s0; } });
        walkUI(false);
        renderer.domElement.style.cursor = pickCb ? "crosshair" : "";
        walk.keys.clear(); walk.joy = null;
      }
      dirty = true;
    }
    const keyOf = (e) => ({ KeyW: "f", ArrowUp: "f", KeyS: "b", ArrowDown: "b", KeyA: "l", ArrowLeft: "l", KeyD: "r", ArrowRight: "r", ShiftLeft: "run", ShiftRight: "run" })[e.code];
    const onKey = (e) => {
      if (!walk.on || /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || "")) return;
      const sh = document.getElementById("sheet");
      if ((sh && !sh.hidden) || (window.Rack3D && window.Rack3D.active())) { walk.keys.clear(); return; }
      const k = keyOf(e); if (!k) { if (e.type === "keydown" && e.code === "Escape" && walk.exitCb) walk.exitCb(); return; }
      e.preventDefault();
      if (e.type === "keydown") walk.keys.add(k); else walk.keys.delete(k);
    };
    window.addEventListener("keydown", onKey); window.addEventListener("keyup", onKey);
    window.addEventListener("blur", () => walk.keys.clear());
    // Bakış: sürükleme (fare ya da parmak)
    renderer.domElement.addEventListener("pointerdown", (e) => {
      if (!walk.on) return;
      walk.look = { x: e.clientX, y: e.clientY, id: e.pointerId, sx: e.clientX, sy: e.clientY, t: e.timeStamp };
      renderer.domElement.style.cursor = "grabbing";
    });
    renderer.domElement.addEventListener("pointermove", (e) => {
      if (!walk.on || !walk.look || walk.look.id !== e.pointerId) return;
      const k = e.pointerType === "touch" ? 0.0065 : 0.0045;
      walk.yaw += (e.clientX - walk.look.x) * k;               // içeriği sürükle (dokunmatik alışkanlığı)
      walk.pitch = Math.max(-1.2, Math.min(1.0, walk.pitch + (e.clientY - walk.look.y) * k));
      walk.look.x = e.clientX; walk.look.y = e.clientY; dirty = true;
    });
    const lookEnd = (e) => {
      if (!walk.on || !walk.look || walk.look.id !== e.pointerId) return;
      const L0 = walk.look; walk.look = null; renderer.domElement.style.cursor = "grab";
      if (e.type === "pointerup" && Math.hypot(e.clientX - L0.sx, e.clientY - L0.sy) < 8 && e.timeStamp - L0.t < 450) walkPick(e.clientX, e.clientY);
    };
    renderer.domElement.addEventListener("pointerup", lookEnd);
    renderer.domElement.addEventListener("pointercancel", lookEnd);
    // Ürün seçimi: ışın → örnekli kıyafet/ayakkabı/çanta → renk + raf konumu
    function walkPick(cx, cy) {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      ray.far = 12;
      const targets = [];
      scene.traverse((o) => { if (o.isInstancedMesh && o.visible) targets.push(o); });
      const hits = ray.intersectObjects(targets, false);
      ray.far = Infinity;
      const solid = ray.intersectObjects(scene.children.filter((o) => o !== ceiling && o !== user && o !== routeGroup), true).filter((h) => !h.object.isSprite && !h.object.isLine)[0];
      let h = hits.find((x) => x.object.name && !/hanger|_acc/.test(x.object.name));
      if (h && solid && solid.distance < h.distance - 0.25) h = null;    // önünde duvar/raf var
      const pt = (h || solid || {}).point;
      if (!pt) return;
      const c = new T.Color();
      if (h && h.instanceId != null && h.object.instanceColor) h.object.getColorAt(h.instanceId, c);
      const p = storeOf(pt);
      const res = { floor: ff, x: p.x, y: p.y, color: h ? c.getHex() : null, type: h ? h.object.name : null, dist: (h || solid).distance };
      if (walk.pickCb) walk.pickCb(res);
    }
    function walkStep(dt) {
      const fwd = (walk.keys.has("f") ? 1 : 0) - (walk.keys.has("b") ? 1 : 0) + (walk.joy ? -walk.joy.y : 0);
      const str = (walk.keys.has("r") ? 1 : 0) - (walk.keys.has("l") ? 1 : 0) + (walk.joy ? walk.joy.x : 0);
      const speed = walk.keys.has("run") ? 2.6 : 1.35;
      const sy = Math.sin(walk.yaw), cy = Math.cos(walk.yaw);
      const want = new T.Vector3(-sy * fwd + cy * str, 0, -cy * fwd - sy * str);
      if (want.lengthSq() > 1) want.normalize();
      want.multiplyScalar(speed);
      walk.vel.lerp(want, 1 - Math.exp(-dt * 9));                 // yumuşak hızlanma/durma
      const moving = walk.vel.lengthSq() > 0.0004;
      if (moving) {
        const nx = camera.position.x + walk.vel.x * dt, nz = camera.position.z + walk.vel.z * dt;
        if (canStand(nx, nz)) { camera.position.x = nx; camera.position.z = nz; }
        else if (canStand(nx, camera.position.z)) { camera.position.x = nx; walk.vel.z = 0; }        // duvar boyunca kay
        else if (canStand(camera.position.x, nz)) { camera.position.z = nz; walk.vel.x = 0; }
        else walk.vel.set(0, 0, 0);
        walk.bob += dt * walk.vel.length() * 5.2;
      }
      camera.position.y = Y(ff) + EYE + Math.sin(walk.bob) * 0.012 * Math.min(1, walk.vel.length());
      camera.rotation.set(walk.pitch, walk.yaw, 0, "YXZ");
      return moving || walk.look || walk.joy;
    }

    setRoute(opts.path);

    // ------------------------------------------------------------ Çizim döngüsü (pil dostu)
    //  • etkileşim / geçiş / takip varken 60 fps, boşta 30 fps, sekme gizliyken hiç
    //  • kare süresi uzun kalırsa çözünürlük kademeli düşer; geri yükseltilmez (titreme yapmasın)
    const clock = new T.Clock();
    let raf = 0, lastRender = 0, slow = 0, prevT = 0;
    const tmp = new T.Vector3();
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || window.Map3DPaused) return;     // raf önizlemesi açıkken harita çizilmez
      const busy = interacting || fly || (walk.on && (walk.keys.size || walk.joy || walk.look || walk.vel.lengthSq() > 0.0004)) || twist != null || (follow && user.visible) || now - lastInteract < 900;
      if (!busy && now - lastRender < 1000 / 30 - 1) return;
      const frame = now - lastRender;
      lastRender = now;
      const t = clock.getElapsedTime(), dt = Math.min(0.1, t - prevT); prevT = t;
      if (walk.on) { if (walkStep(dt)) lastInteract = now; }
      else if (fly) {
        let k = Math.min((t - fly.start) / fly.dur, 1);
        k = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        camera.position.lerpVectors(fly.p0, fly.p1, k);
        controls.target.lerpVectors(fly.t0, fly.t1, k);
        if (k >= 1) fly = null;
      } else if (follow && user.visible) {
        tmp.copy(user.position).sub(controls.target).multiplyScalar(1 - Math.exp(-dt * 5));
        tmp.y = 0;
        controls.target.add(tmp); camera.position.add(tmp);
        // Yön modu: harita, kullanıcının baktığı yön ekranın yukarısı olacak şekilde döner
        if (headingMode && userHeading != null) {
          const want = -userHeading * Math.PI / 180;
          let d = want - controls.getAzimuthalAngle(); d = Math.atan2(Math.sin(d), Math.cos(d));
          const off = camera.position.clone().sub(controls.target).applyAxisAngle(UP, d * (1 - Math.exp(-dt * 4)));
          camera.position.copy(controls.target).add(off);
        }
      }
      animated.forEach((fn) => fn(t, dt));
      if (!walk.on) controls.update();
      renderer.render(scene, camera);
      dirty = false;
      if (viewCb) { const az = controls.getAzimuthalAngle(); if (Math.abs(az - lastAz) > 0.005) { lastAz = az; viewCb(az, controls.getPolarAngle()); } }
      if (busy && frame < 200) {
        if (frame > 28) slow++; else slow = Math.max(0, slow - 2);
        if (slow > 60 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); renderer.setPixelRatio(dpr); slow = 0; }
      }
    };
    raf = requestAnimationFrame(loop);

    const ro = new ResizeObserver(() => {
      const [w, h] = sizeOf();
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      dirty = true;
    });
    ro.observe(el);

    ctx = {
      renderer, scene, controls, ro, raf: () => raf,
      setRoute, setUser, select,
      focusFloor: ff,
      onPick(cb) { pickCb = cb; renderer.domElement.style.cursor = cb ? "crosshair" : ""; },
      onTap(cb) { tapCb = cb; },
      onView(cb) { viewCb = cb; lastAz = 99; },
      onFollowChange(cb) { onFollow = cb; },
      setTilt, tilted: () => tilted,
      walk(on, start) { setWalk(!!on, start); },
      walking: () => walk.on,
      onWalkPick(cb) { walk.pickCb = cb; },
      onWalkExit(cb) { walk.exitCb = cb; },
      walkState: () => ({ on: walk.on, ...storeOf(camera.position), yaw: walk.yaw, pitch: walk.pitch }),
      setHeadingMode(on) { headingMode = !!on; },
      follow(on) {
        follow = on;
        if (on && user.visible) {
          const tgt = userTarget.clone();
          const off = camera.position.clone().sub(controls.target);
          off.setLength(Math.min(off.length(), 20));
          flyTo(tgt.clone().add(off), tgt, 0.7);
        }
      },
      focusShelf() {
        if (!targetShelfPos) return;
        stopFollow();
        const tgt = new T.Vector3(targetShelfPos.x, targetShelfPos.y + 1.0, targetShelfPos.z);
        flyTo(new T.Vector3(tgt.x - 2.2, tgt.y + 4, tgt.z + 6.5), tgt);
      },
      focusPoint(p, dist = 14) {
        stopFollow();
        const tgt = new T.Vector3(X(p.x), Y(p.floor ?? ff), Z(p.y));
        const off = camera.position.clone().sub(controls.target).setLength(dist);
        flyTo(tgt.clone().add(off), tgt, 0.7);
      },
      overview() {
        stopFollow();
        flyTo(overviewPos(), look.clone());
      },
      info: () => ({ dpr, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
      debug: () => ({ dist: +camera.position.distanceTo(controls.target).toFixed(2), az: +controls.getAzimuthalAngle().toFixed(3), tx: +controls.target.x.toFixed(2), tz: +controls.target.z.toFixed(2) }),
      cancel() { cancelAnimationFrame(raf); clearTimeout(tapTimer); window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onKey); walkUI(false); }
    };
  }

  function hide() {
    if (!ctx) return;
    ctx.cancel();
    ctx.ro.disconnect();
    ctx.controls.dispose();
    ctx.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      ms.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
    });
    ctx.renderer.dispose();
    ctx.renderer.domElement.remove();
    ctx = null;
  }

  window.Map3D = {
    supported: webglOK(),
    show,
    hide,
    focusShelf: () => ctx && ctx.focusShelf(),
    overview: () => ctx && ctx.overview(),
    setRoute: (p) => ctx && ctx.setRoute(p),
    setUser: (p, h, a) => ctx && ctx.setUser(p, h, a),
    follow: (on) => ctx && ctx.follow(on),
    onPick: (cb) => ctx && ctx.onPick(cb),
    onTap: (cb) => ctx && ctx.onTap(cb),
    onView: (cb) => ctx && ctx.onView(cb),
    select: (r) => ctx && ctx.select(r),
    setTilt: (on) => ctx && ctx.setTilt(on),
    setHeadingMode: (on) => ctx && ctx.setHeadingMode(on),
    tilted: () => !!(ctx && ctx.tilted()),
    focusPoint: (p, d) => ctx && ctx.focusPoint(p, d),
    onFollowChange: (cb) => ctx && ctx.onFollowChange(cb),
    focusFloor: () => ctx && ctx.focusFloor,
    walk: (on, start) => ctx && ctx.walk(on, start),
    walking: () => !!(ctx && ctx.walking()),
    onWalkPick: (cb) => ctx && ctx.onWalkPick(cb),
    onWalkExit: (cb) => ctx && ctx.onWalkExit(cb),
    walkState: () => ctx && ctx.walkState(),
    active: () => !!ctx,
    info: () => ctx && ctx.info(),
    debug: () => ctx && ctx.debug()
  };
})();
