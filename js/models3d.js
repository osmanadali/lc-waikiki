// Kıyafet, askı ve reyon mobilyası 3D modelleri — tamamen kodla (prosedürel) üretilir,
// dışarıdan model dosyası gerekmez. Ölçü birimi: metre.
//
// Kıyafetler "örnekli çizim" (InstancedMesh) ile çizilir: aynı tipteki yüzlerce kıyafet
// tek çizim çağrısıyla ekrana gelir, telefonda akıcı kalır.
(() => {
  "use strict";
  if (!window.THREE) return;
  const T = window.THREE;
  const merge = (gs) => T.BufferGeometryUtils.mergeBufferGeometries(gs.map((g) => (g.index ? g.toNonIndexed() : g)));

  // ---------------------------------------------------------------- Renkler
  const COLORS = {
    "Beyaz": 0xf2f2ee, "Siyah": 0x22242a, "Gri": 0x8d939c, "Antrasit": 0x3f444c,
    "Lacivert": 0x1f2d55, "Mavi": 0x4f86c6, "Açık Mavi": 0x9cc3e4, "Koyu Mavi": 0x2c4a77,
    "Bej": 0xd9c7a7, "Camel": 0xb98a55, "Kahve": 0x6b4a33, "Haki": 0x7c7a52,
    "Pembe": 0xf2a7bf, "Sarı": 0xf3d36b, "Mint": 0xa8dcc8, "Kırmızı": 0xc8423d, "Yeşil": 0x4f8a5b
  };
  const PALETTES = {
    "Z-KAD": [0xf2f2ee, 0xd9c7a7, 0xe9b9c2, 0x1f2d55, 0xb98a55, 0x9cc3e4, 0x22242a, 0xc8423d],
    "Z-ERK": [0x1f2d55, 0x8d939c, 0x3f444c, 0x7c7a52, 0xf2f2ee, 0x4f86c6, 0x22242a, 0x6b4a33],
    "Z-COC": [0xf2a7bf, 0x6fc3e8, 0xf3d36b, 0x7fc97f, 0xff8a5b, 0x8d939c, 0xb59cf0],
    "Z-BEB": [0xf6f1e4, 0xf9d9e3, 0xd6ecf7, 0xfbeeb8, 0xd8f0dc],
    "Z-AYK": [0xf2f2ee, 0x22242a, 0x6b4a33, 0xb98a55, 0x8d939c],
    "Z-AKS": [0x22242a, 0x6b4a33, 0xd9c7a7, 0xc8423d, 0x8d939c],
    "Z-EV":  [0xf2f2ee, 0xa8dcc8, 0x8d939c, 0xd9c7a7, 0xf3d36b]
  };
  const colorOf = (name) => COLORS[name] ?? 0x8d939c;

  // ---------------------------------------------------------------- Kıyafet tipleri
  // Ürün adından kıyafet tipini çıkarır (Türkçe anahtar kelimeler).
  function typeOf(name = "", cat = "") {
    const n = name.toLocaleLowerCase("tr");
    if (/zıbın|tulum/.test(n)) return "onesie";
    if (/sneaker|bot|ayakkabı/.test(n)) return /bot/.test(n) ? "boot" : "shoe";
    if (/çanta/.test(n)) return "bag";
    if (/bere|kemer|nevresim|havlu/.test(n)) return "fold";
    if (/elbise/.test(n)) return "dress";
    if (/kaban|mont/.test(n)) return cat === "Çocuk" ? "kidsCoat" : "coat";
    if (/jean|pantolon/.test(n)) return "pants";
    if (/eşofman/.test(n)) return "kidsSet";
    if (/gömlek/.test(n)) return "shirt";
    if (/kazak|sweatshirt|hırka/.test(n)) return "sweater";
    if (/tişört|polo|tshirt/.test(n)) return cat === "Çocuk" ? "kidsTee" : "tee";
    return "tee";
  }

  // Yarım siluet (sağ taraf, üst ortadan başlayıp alta) → simetrik tam siluet
  function symShape(half, s = 1) {
    const sh = new T.Shape();
    sh.moveTo(half[0][0] * s, half[0][1] * s);
    for (let i = 1; i < half.length; i++) sh.lineTo(half[i][0] * s, half[i][1] * s);
    for (let i = half.length - 1; i >= 0; i--) {
      if (half[i][0] === 0) continue;
      sh.lineTo(-half[i][0] * s, half[i][1] * s);
    }
    sh.closePath();
    return sh;
  }

  const SIL = {
    tee:     [[0, -0.07], [0.08, 0], [0.17, -0.03], [0.30, -0.17], [0.24, -0.25], [0.18, -0.20], [0.19, -0.66], [0, -0.67]],
    shirt:   [[0, -0.09], [0.06, 0], [0.18, -0.03], [0.27, -0.30], [0.31, -0.62], [0.25, -0.63], [0.20, -0.28], [0.20, -0.74], [0, -0.78]],
    sweater: [[0, -0.07], [0.09, 0], [0.21, -0.04], [0.31, -0.30], [0.34, -0.60], [0.27, -0.62], [0.22, -0.30], [0.22, -0.62], [0, -0.63]],
    coat:    [[0, -0.14], [0.09, 0], [0.23, -0.04], [0.32, -0.30], [0.35, -0.82], [0.27, -0.83], [0.24, -0.35], [0.26, -1.00], [0, -1.00]],
    dress:   [[0, -0.10], [0.07, 0], [0.14, -0.03], [0.20, -0.12], [0.15, -0.17], [0.14, -0.36], [0.31, -1.05], [0, -1.08]],
    pants:   [[0, 0], [0.20, 0], [0.23, -0.28], [0.21, -1.00], [0.04, -1.00], [0, -0.30]],
    onesie:  [[0, -0.04], [0.05, 0], [0.11, -0.02], [0.18, -0.09], [0.14, -0.14], [0.11, -0.11], [0.11, -0.32], [0.09, -0.40], [0.02, -0.40], [0, -0.35]]
  };
  const HANG = {               // [siluet, ölçek]
    tee: ["tee", 1], shirt: ["shirt", 1], sweater: ["sweater", 1], coat: ["coat", 1],
    dress: ["dress", 1], pants: ["pants", 1], onesie: ["onesie", 1],
    kidsTee: ["tee", 0.68], kidsSet: ["sweater", 0.68], kidsCoat: ["coat", 0.7]
  };
  const isHanging = (t) => t in HANG;
  const garmentLength = (t) => {
    const [sil, s] = HANG[t];
    return -Math.min(...SIL[sil].map((p) => p[1])) * s + 0.05;
  };

  const cache = {};
  function extrude(shape, depth, bevel) {
    const g = new T.ExtrudeGeometry(shape, {
      depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 1, curveSegments: 4
    });
    g.translate(0, 0, -depth / 2);
    return g;
  }

  // Askıda duran kıyafet: kanca noktası (0,0,0), kıyafet aşağı sarkar, ön yüz +Z
  function garmentGeo(type) {
    if (cache[type]) return cache[type];
    let g;
    if (isHanging(type)) {
      const [sil, s] = HANG[type];
      g = extrude(symShape(SIL[sil], s), 0.018, 0.012);
      g.translate(0, -0.055, 0);
      if (sil === "shirt" || sil === "coat") {          // yaka
        const c = new T.Shape();
        c.moveTo(-0.075 * s, 0); c.lineTo(0, -0.11 * s); c.lineTo(0.075 * s, 0); c.lineTo(0.05 * s, 0.015 * s); c.lineTo(0, -0.07 * s); c.lineTo(-0.05 * s, 0.015 * s);
        const cg = extrude(c, 0.01, 0.006);
        cg.translate(0, -0.055, 0.03);
        g = merge([g, cg]);
      }
    } else if (type === "shoe" || type === "boot") {
      const p = type === "boot"
        ? [[0, 0], [0.27, 0], [0.28, 0.035], [0.22, 0.07], [0.11, 0.09], [0.1, 0.24], [0, 0.25]]
        : [[0, 0], [0.28, 0], [0.29, 0.04], [0.24, 0.075], [0.13, 0.095], [0.07, 0.13], [0, 0.125]];
      const sh = new T.Shape();
      sh.moveTo(p[0][0], p[0][1]); p.slice(1).forEach((q) => sh.lineTo(q[0], q[1])); sh.closePath();
      g = extrude(sh, 0.075, 0.012);
      g.translate(-0.145, 0, 0);
    } else if (type === "bag") {
      const sh = new T.Shape(); const w = 0.17, h = 0.24, r = 0.04;
      sh.moveTo(-w + r, 0); sh.lineTo(w - r, 0); sh.quadraticCurveTo(w, 0, w, r); sh.lineTo(w - 0.02, h - r);
      sh.quadraticCurveTo(w - 0.02, h, w - 0.02 - r, h); sh.lineTo(-w + 0.02 + r, h); sh.quadraticCurveTo(-w + 0.02, h, -w + 0.02, h - r);
      sh.lineTo(-w, r); sh.quadraticCurveTo(-w, 0, -w + r, 0);
      const body = extrude(sh, 0.08, 0.015);
      const handle = new T.TorusGeometry(0.09, 0.008, 6, 20, Math.PI);
      handle.translate(0, h, 0);
      g = merge([body, handle]);
    } else if (type === "fold") {          // katlanmış ürün (kazak, havlu, nevresim…)
      g = new T.BoxGeometry(0.32, 0.055, 0.26);
      g.translate(0, 0.0275, 0);
    } else if (type === "hanger") {
      const tube = (pts, r) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)), false, "catmullrom", 0), 12, r, 5);
      const arms = tube([[-0.2, -0.065, 0], [-0.1, -0.035, 0], [0, -0.012, 0], [0.1, -0.035, 0], [0.2, -0.065, 0]], 0.008);
      const bar = tube([[-0.2, -0.07, 0], [0.2, -0.07, 0]], 0.005);
      const hook = new T.TorusGeometry(0.022, 0.004, 5, 12, Math.PI * 1.4);
      hook.rotateZ(-Math.PI * 0.2); hook.translate(0, 0.008, 0);
      const stem = tube([[0, -0.012, 0], [0, 0.008, 0]], 0.004);
      g = merge([arms, bar, hook, stem]);
    }
    return (cache[type] = g);
  }

  // ---------------------------------------------------------------- Örnekli çizim (batch)
  class Batch {
    constructor() { this.items = {}; }
    add(type, matrix, color) {
      (this.items[type] ||= []).push({ m: matrix.clone(), c: new T.Color(color) });
    }
    build(parent) {
      const meshes = [];
      Object.entries(this.items).forEach(([type, list]) => {
        const matl = new T.MeshStandardMaterial({
          roughness: type === "hanger" ? 0.4 : (type === "bag" || type === "shoe" || type === "boot" ? 0.55 : 0.92),
          metalness: 0.0
        });
        const im = new T.InstancedMesh(garmentGeo(type), matl, list.length);
        list.forEach((it, i) => { im.setMatrixAt(i, it.m); im.setColorAt(i, it.c); });
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        parent.add(im);
        meshes.push(im);
      });
      return meshes;
    }
  }

  // ---------------------------------------------------------------- Malzemeler
  const M = {};
  function mats() {
    if (M.ready) return M;
    M.chrome = new T.MeshStandardMaterial({ color: 0xc9ced6, metalness: 0.75, roughness: 0.28 });
    M.black = new T.MeshStandardMaterial({ color: 0x2a2d33, metalness: 0.4, roughness: 0.5 });
    M.white = new T.MeshStandardMaterial({ color: 0xf5f5f2, roughness: 0.6 });
    M.wood = new T.MeshStandardMaterial({ color: 0xc9a47b, roughness: 0.7 });
    M.woodDark = new T.MeshStandardMaterial({ color: 0x8a6a4c, roughness: 0.7 });
    M.mannequin = new T.MeshStandardMaterial({ color: 0xf1efea, roughness: 0.35 });
    M.ready = true;
    return M;
  }

  // Yardımcı: fixture'ın yerel koordinatında bir kıyafet matrisi
  const _o = new T.Object3D();
  function local(fx, x, y, z, ry = 0, rx = 0, rz = 0, s = 1) {
    _o.position.set(x, y, z); _o.rotation.set(rx, ry, rz); _o.scale.setScalar(s); _o.updateMatrix();
    return new T.Matrix4().multiplyMatrices(fx.matrix, _o.matrix);
  }
  const rnd = (seed) => { let x = Math.sin(seed * 999.7) * 43758.5453; return x - Math.floor(x); };
  const mesh = (geo, mat, x, y, z) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); return m; };
  const cyl = (r, h) => new T.CylinderGeometry(r, r, h, 10);

  function fixtureGroup(parent, x, z, ry) {
    const g = new T.Group();
    g.position.set(x, 0, z); g.rotation.y = ry;
    g.userData.fixture = true;
    g.updateMatrix();
    parent.add(g);
    return g;
  }
  function pick(colors, i, seed) {
    return colors[Math.floor(rnd(i * 7.13 + seed) * colors.length) % colors.length];
  }

  // Kıyafetleri bir çubuk boyunca yandan as (gerçek mağazadaki gibi)
  function hangAlong(batch, fx, type, colors, x0, x1, y, z, seed, step = 0.1) {
    let i = 0;
    for (let x = x0; x <= x1; x += step, i++) {
      const jitter = (rnd(i + seed) - 0.5) * 0.25;
      const m = local(fx, x, y, z, Math.PI / 2 + jitter);
      batch.add(type, m, pick(colors, i, seed));
      batch.add("hanger", m, 0x2a2d33);
    }
  }

  // 1) Çift askılık (H tipi raylı stand)
  function rail(parent, batch, { x, z, ry = 0, len = 2.4, type = "tee", colors, seed = 1, double = true }) {
    const m = mats(), fx = fixtureGroup(parent, x, z, ry);
    const h = Math.min(1.75, garmentLength(type) + 0.55);
    const rows = double ? [-0.42, 0.42] : [0];
    rows.forEach((rz) => {
      [-len / 2, len / 2].forEach((ex) => {
        fx.add(mesh(cyl(0.02, h), m.chrome, ex, h / 2, rz));
      });
      const bar = mesh(cyl(0.015, len), m.chrome, 0, h, rz);
      bar.rotation.z = Math.PI / 2;
      fx.add(bar);
      hangAlong(batch, fx, type, colors, -len / 2 + 0.12, len / 2 - 0.12, h - 0.01, rz, seed + rz * 10);
    });
    [-len / 2, len / 2].forEach((ex) => fx.add(mesh(new T.BoxGeometry(0.06, 0.04, double ? 1.1 : 0.5), m.chrome, ex, 0.02, 0)));
    if (double) {
      const tb = mesh(new T.BoxGeometry(0.04, 0.04, 0.84), m.chrome, -len / 2, h, 0); fx.add(tb);
      const tb2 = tb.clone(); tb2.position.x = len / 2; fx.add(tb2);
    }
    return fx;
  }

  // 2) Yuvarlak askılık
  function round(parent, batch, { x, z, r = 0.6, type = "tee", colors, seed = 1 }) {
    const m = mats(), fx = fixtureGroup(parent, x, z, 0);
    const h = Math.min(1.55, garmentLength(type) + 0.5);
    fx.add(mesh(cyl(0.35, 0.03), m.chrome, 0, 0.015, 0));
    fx.add(mesh(cyl(0.025, h), m.chrome, 0, h / 2, 0));
    const ring = mesh(new T.TorusGeometry(r, 0.014, 6, 40), m.chrome, 0, h, 0);
    ring.rotation.x = Math.PI / 2;
    fx.add(ring);
    [0, Math.PI / 2].forEach((a) => {
      const arm = mesh(new T.BoxGeometry(r * 2, 0.02, 0.02), m.chrome, 0, h, 0); arm.rotation.y = a; fx.add(arm);
    });
    const n = Math.round((2 * Math.PI * r) / 0.11);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const mm = local(fx, Math.cos(a) * r, h - 0.01, Math.sin(a) * r, -a + (rnd(i + seed) - 0.5) * 0.2);
      batch.add(type, mm, pick(colors, i, seed));
      batch.add("hanger", mm, 0x2a2d33);
    }
    return fx;
  }

  // 3) Katlanmış ürün masası (iki katlı "nesting" masa)
  function table(parent, batch, { x, z, ry = 0, w = 1.6, d = 0.9, colors, seed = 1, stack = 4 }) {
    const m = mats(), fx = fixtureGroup(parent, x, z, ry);
    const top = (tw, td, th, tx, tz) => {
      fx.add(mesh(new T.BoxGeometry(tw, 0.05, td), m.wood, tx, th, tz));
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) =>
        fx.add(mesh(new T.BoxGeometry(0.05, th, 0.05), m.white, tx + sx * (tw / 2 - 0.05), th / 2, tz + sz * (td / 2 - 0.05))));
      const cols = Math.max(1, Math.floor((tw - 0.1) / 0.38)), rows = Math.max(1, Math.floor((td - 0.1) / 0.32));
      let k = 0;
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++, k++) {
        const px = tx - tw / 2 + 0.05 + (i + 0.5) * (tw - 0.1) / cols;
        const pz = tz - td / 2 + 0.05 + (j + 0.5) * (td - 0.1) / rows;
        const c = pick(colors, k, seed);
        const hgt = stack - Math.floor(rnd(k + seed) * 2);
        for (let s = 0; s < hgt; s++)
          batch.add("fold", local(fx, px + (rnd(s + k) - 0.5) * 0.02, th + 0.025 + s * 0.056, pz, (rnd(s * 3 + k) - 0.5) * 0.06), c);
      }
    };
    top(w, d, 0.72, 0, 0);
    top(w * 0.55, d * 0.6, 0.92, 0, 0);
    return fx;
  }

  // 4) Ayakkabı / çanta rafı (3 katlı açık raf)
  function shelfUnit(parent, batch, { x, z, ry = 0, len = 2.4, type = "shoe", colors, seed = 1 }) {
    const m = mats(), fx = fixtureGroup(parent, x, z, ry);
    const H = 1.6, D = 0.42;
    fx.add(mesh(new T.BoxGeometry(len, H, 0.04), m.white, 0, H / 2, -D / 2));
    [-len / 2, len / 2].forEach((ex) => fx.add(mesh(new T.BoxGeometry(0.04, H, D), m.white, ex, H / 2, 0)));
    const levels = [0.12, 0.62, 1.12];
    levels.forEach((ly, li) => {
      fx.add(mesh(new T.BoxGeometry(len, 0.03, D), m.wood, 0, ly, 0));
      const step = type === "bag" ? 0.45 : 0.36;
      let i = 0;
      for (let px = -len / 2 + step / 2 + 0.05; px < len / 2 - 0.1; px += step, i++) {
        const c = pick(colors, i + li * 10, seed);
        if (type === "bag") {
          batch.add("bag", local(fx, px, ly + 0.015, 0, (rnd(i) - 0.5) * 0.3), c);
        } else {
          batch.add(type, local(fx, px - 0.05, ly + 0.015, 0, -Math.PI / 2 + 0.25), c);
          batch.add(type, local(fx, px + 0.06, ly + 0.015, 0.02, -Math.PI / 2 + 0.1), c);
        }
      }
    });
    return fx;
  }

  // 5) Duvar ünitesi: önden görünen (face-out) askı + üstte katlanmış ürün rafı
  function wallBay(parent, batch, { x, z, ry = 0, w = 1.2, type = "tee", colors, seed = 1, accent = 0xffffff }) {
    const m = mats(), fx = fixtureGroup(parent, x, z, ry);
    const acc = new T.MeshStandardMaterial({ color: accent, roughness: 0.8 });
    fx.add(mesh(new T.BoxGeometry(w - 0.04, 2.8, 0.05), acc, 0, 1.4, 0));
    fx.add(mesh(new T.BoxGeometry(w - 0.1, 0.03, 0.35), m.wood, 0, 2.15, 0.18));
    for (let i = 0; i < 3; i++) {
      const c = pick(colors, i + 20, seed);
      for (let s = 0; s < 4; s++) batch.add("fold", local(fx, -w / 3 + i * (w / 3), 2.165 + s * 0.056, 0.2), c);
    }
    if (isHanging(type)) {
      const y = Math.min(1.85, garmentLength(type) + 0.3);
      const arm = mesh(cyl(0.012, 0.55), m.chrome, 0, y, 0.28); arm.rotation.x = Math.PI / 2; fx.add(arm);
      for (let i = 0; i < 4; i++) {
        const mm = local(fx, 0, y - 0.01, 0.12 + i * 0.09, 0);
        batch.add(type, mm, pick(colors, i, seed));
        batch.add("hanger", mm, 0x2a2d33);
      }
    } else {
      [0.5, 1.1].forEach((ly, li) => {
        fx.add(mesh(new T.BoxGeometry(w - 0.1, 0.03, 0.35), m.wood, 0, ly, 0.18));
        for (let i = 0; i < 3; i++) {
          const c = pick(colors, i + li * 5, seed);
          const px = -w / 3 + i * (w / 3);
          if (type === "bag") batch.add("bag", local(fx, px, ly + 0.015, 0.2), c);
          else if (type === "fold") for (let s = 0; s < 3; s++) batch.add("fold", local(fx, px, ly + 0.015 + s * 0.056, 0.2), c);
          else batch.add(type, local(fx, px, ly + 0.015, 0.2, -Math.PI / 2 + 0.3), c);
        }
      });
    }
    return fx;
  }

  // 6) Manken
  function mannequin(parent, batch, { x, z, ry = 0, top = "tee", bottom = "pants", topColor, bottomColor, kid = false }) {
    const m = mats(), fx = fixtureGroup(parent, x, z, ry);
    const s = kid ? 0.68 : 1;
    fx.add(mesh(cyl(0.22 * s, 0.03), m.black, 0, 0.015, 0));
    fx.add(mesh(cyl(0.015, 0.4 * s), m.chrome, 0, 0.2 * s, 0));
    [-0.09, 0.09].forEach((lx) => fx.add(mesh(new T.CapsuleGeometry(0.055 * s, 0.75 * s, 4, 8), m.mannequin, lx * s, 0.5 * s + 0.4 * s, 0)));
    fx.add(mesh(new T.CapsuleGeometry(0.15 * s, 0.42 * s, 4, 10), m.mannequin, 0, 1.4 * s, 0));
    fx.add(mesh(new T.SphereGeometry(0.1 * s, 14, 10), m.mannequin, 0, 1.78 * s, 0));
    fx.add(mesh(cyl(0.04 * s, 0.1 * s), m.mannequin, 0, 1.66 * s, 0));
    const shoulder = 1.66 * s;
    if (top === "dress") {
      batch.add("dress", local(fx, 0, shoulder + 0.055 * s, 0.13 * s, 0, 0, 0, s), topColor);
    } else {
      if (bottom) batch.add("pants", local(fx, 0, 1.12 * s, 0.13 * s, 0, 0, 0, s), bottomColor);
      batch.add(top, local(fx, 0, shoulder + 0.055 * s, 0.17 * s, 0, 0, 0, kid ? 1 : s), topColor);
    }
    return fx;
  }

  // 7) Kasa bankosu
  function cashDesk(parent, { x, z, w = 3.5 }) {
    const m = mats(), fx = fixtureGroup(parent, x, z, 0);
    fx.add(mesh(new T.BoxGeometry(w, 1.0, 0.7), m.white, 0, 0.5, 0));
    fx.add(mesh(new T.BoxGeometry(w + 0.1, 0.05, 0.8), m.wood, 0, 1.02, 0));
    for (let i = 0; i < 2; i++) {
      const sc = mesh(new T.BoxGeometry(0.35, 0.25, 0.03), m.black, -w / 4 + i * (w / 2), 1.22, -0.1);
      sc.rotation.x = -0.25; fx.add(sc);
    }
    return fx;
  }

  // 8) Deneme kabinleri
  function fittingRooms(parent, { x, z, w = 5, d = 4, n = 3, accent = 0x1f3a93 }) {
    const m = mats(), fx = fixtureGroup(parent, x, z, 0);
    const cur = new T.MeshStandardMaterial({ color: accent, roughness: 0.95 });
    const bw = w / n;
    fx.add(mesh(new T.BoxGeometry(w, 2.3, 0.06), m.white, 0, 1.15, -d / 2));
    for (let i = 0; i <= n; i++) fx.add(mesh(new T.BoxGeometry(0.06, 2.3, d * 0.8), m.white, -w / 2 + i * bw, 1.15, -d * 0.1));
    for (let i = 0; i < n; i++) {
      const c = mesh(new T.BoxGeometry(bw - 0.12, 2.0, 0.03), cur, -w / 2 + (i + 0.5) * bw, 1.15, d * 0.3);
      fx.add(c);
    }
    return fx;
  }

  window.Models3D = {
    COLORS, PALETTES, colorOf, typeOf, isHanging, garmentGeo, garmentLength, Batch, mats,
    rail, round, table, shelfUnit, wallBay, mannequin, cashDesk, fittingRooms
  };
})();
