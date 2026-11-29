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

  // Renkler, paletler ve kıyafet tipleri ortak katalogdan (js/catalog.js)
  const { COLORS, PALETTES, colorOf, typeOf, SIL, HANG } = window.Catalog;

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
  // Blender modelleri (models/garments.glb): kumaş simülasyonuyla dökülmüş giysiler, ayakkabı,
  // çanta… Yüklenirse prosedürel geometrinin yerini alır. <tip> = ayrıntılı, <tip>_lod = hafif,
  // <tip>_acc = ayrı renkte parçalar (taban, bağcık, fermuar, metal).
  const glb = {};
  const ACC = { shoe: 0xf2efe9, boot: 0x3a2e24, bag: 0xc9b27a };     // taban / fermuar-metal rengi
  let glbPromise = null;
  function load(url = "models/garments.glb") {
    if (glbPromise) return glbPromise;
    if (!T.GLTFLoader) return (glbPromise = Promise.resolve(false));
    glbPromise = new Promise((res) => {
      const loader = new T.GLTFLoader();
      const onLoad = (g) => {
        g.scene.traverse((o) => {
          if (!o.isMesh) return;
          const geo = o.geometry;
          // glTF'de V ekseni ters: kumaş dokusu için metre cinsinden (x, y) koordinata geri çevir
          const uv = geo.attributes.uv;
          if (uv) { for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); uv.needsUpdate = true; }
          if (geo.attributes.color && geo.attributes.color.itemSize === 4) {     // RGBA → RGB (örnekli renkle çarpılır)
            const c = geo.attributes.color, rgb = new Float32Array(c.count * 3);
            for (let i = 0; i < c.count; i++) { rgb[i * 3] = c.getX(i); rgb[i * 3 + 1] = c.getY(i); rgb[i * 3 + 2] = c.getZ(i); }
            geo.setAttribute("color", new T.BufferAttribute(rgb, 3));
          }
          // Askıya oturtma: askı kolları omuzların içinde kalsın, yalnızca kanca boyundan çıksın
          const base = o.name.replace(/_lod$|_acc$/, "");
          if (HANG[base] && base !== "pants" && !o.userData.fitted) { geo.translate(0, 0.034 * (HANG[base][1] || 1) ** 0.5, 0); o.userData.fitted = true; }
          geo.computeBoundingSphere();
          glb[o.name] = geo;
        });
        res(true);
      };
      // Yedek: .glb sunmayan barındırıcılar için base64 metin sürümü (<url>.txt)
      const fallback = () => fetch(url + ".txt").then((r) => (r.ok ? r.text() : Promise.reject()))
        .then((b64) => {
          const bin = atob(b64.trim()), buf = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
          loader.parse(buf.buffer, "", onLoad, () => res(false));
        }).catch(() => res(false));
      loader.load(url, onLoad, undefined, fallback);
    });
    return glbPromise;
  }
  const hasGlb = (name) => !!glb[name];
  // Ürüne özel kıyafet varyantı (models/g/<anahtar>.glb): yalnızca geometri (kumaş uygulamada)
  const varCache = {};
  function loadVariant(key) {
    if (varCache[key]) return varCache[key];
    const url = `models/g/${key}.glb`, loader = T.GLTFLoader ? new T.GLTFLoader() : null;
    if (!loader) return Promise.resolve(null);
    const info = (window.GARMENT_VARIANT_INFO || {})[key] || {};
    const take = (g) => {
      let geo = null;
      g.scene.traverse((o) => { if (o.isMesh && !geo) geo = o.geometry; });
      if (!geo) return null;
      const uv = geo.attributes.uv;
      if (uv) { for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); uv.needsUpdate = true; }
      if (geo.attributes.color && geo.attributes.color.itemSize === 4) {
        const c = geo.attributes.color, rgb = new Float32Array(c.count * 3);
        for (let i = 0; i < c.count; i++) { rgb[i * 3] = c.getX(i); rgb[i * 3 + 1] = c.getY(i); rgb[i * 3 + 2] = c.getZ(i); }
        geo.setAttribute("color", new T.BufferAttribute(rgb, 3));
      }
      if (info.fam !== "pants") geo.translate(0, 0.034 * (info.kid ? 0.84 : 1), 0);   // askı omuzların içinde
      geo.computeBoundingSphere();
      return geo;
    };
    varCache[key] = new Promise((res) => {
      loader.load(url, (g) => res(take(g)), undefined, () => {
        fetch(url + ".txt").then((r) => (r.ok ? r.text() : Promise.reject())).then((b64) => {
          const bin = atob(b64.trim()), buf = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
          loader.parse(buf.buffer, "", (g) => res(take(g)), () => res(null));
        }).catch(() => res(null));
      });
    });
    return varCache[key];
  }

  // Ürüne özel model (models/p/<ürün kodu>.glb): kendi malzemeleriyle; yoksa null
  const prodCache = {};
  function loadProduct(sku) {
    if (prodCache[sku]) return prodCache[sku];
    if (!T.GLTFLoader) return Promise.resolve(null);
    const url = `models/p/${sku}.glb`, loader = new T.GLTFLoader();
    const fix = (g) => {
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach((m) => {            // uygulama doğrusal çıkışla çiziyor: glTF (doğrusal) renkleri sRGB'ye
          if (m.color) m.color.convertLinearToSRGB();
          if (m.map) m.map.encoding = T.LinearEncoding;
          m.envMapIntensity = 1;
        });
      });
      return g.scene;
    };
    prodCache[sku] = new Promise((res) => {
      loader.load(url, (g) => res(fix(g)), undefined, () => {
        fetch(url + ".txt").then((r) => (r.ok ? r.text() : Promise.reject())).then((b64) => {
          const bin = atob(b64.trim()), buf = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
          loader.parse(buf.buffer, "", (g) => res(fix(g)), () => res(null));
        }).catch(() => res(null));
      });
    });
    return prodCache[sku];
  }
  // Haritada hafif sürüm; raf önizlemede ayrıntılı (hq)
  function garmentGeo(type, hq) {
    const fromGlb = hq ? (glb[type] || glb[type + "_lod"]) : (glb[type + "_lod"] || glb[type]);
    if (fromGlb) return fromGlb;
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
      if (glb[type + "_acc_lod"] || glb[type + "_acc"]) (this.items[type + "_acc"] ||= []).push({ m: matrix.clone(), c: new T.Color(ACC[type] || 0xf2efe9) });
    }
    build(parent) {
      const meshes = [];
      Object.entries(this.items).forEach(([type, list]) => {
        const geo = garmentGeo(type);
        const matl = new T.MeshStandardMaterial({
          vertexColors: !!geo.attributes.color,
          roughness: type === "hanger" ? 0.4 : (type === "bag" || type === "shoe" || type === "boot" ? 0.55 : 0.92),
          metalness: 0.0
        });
        const im = new T.InstancedMesh(geo, matl, list.length);
        im.name = type;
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

  // 6) Manken — gerçekçi oranlı, eklemli, pozlanabilir vitrin mankeni.
  //    Kıyafetler vücut hatlarını saran 3D kabuklar olarak giydirilir.
  //    opts: { x, z, ry, gender: "f"|"m", kid, pose: 0|1|2, top, bottom, topColor, bottomColor, shoeColor }
  const BODY = {
    // Gövde profili: [yarıçap (yan), yükseklik] — alttan (kasık) boyna
    f: { torso: [[0, 0.84], [0.11, 0.85], [0.165, 0.9], [0.182, 0.97], [0.165, 1.04], [0.128, 1.11], [0.132, 1.17], [0.155, 1.25], [0.162, 1.3],
                 [0.15, 1.35], [0.152, 1.4], [0.13, 1.45], [0.07, 1.485], [0.045, 1.5], [0, 1.505]],
         depth: 0.74, shoulderX: 0.155, shoulderY: 1.415, hipX: 0.083, hipY: 0.88, thigh: 0.074, calf: 0.05, upper: 0.04, fore: 0.032, neckY: 1.49, headY: 1.66, head: 0.098, heel: 0.05 },
    m: { torso: [[0, 0.88], [0.11, 0.89], [0.16, 0.94], [0.17, 1.0], [0.162, 1.07], [0.15, 1.14], [0.158, 1.22], [0.18, 1.3], [0.188, 1.36],
                 [0.185, 1.42], [0.175, 1.47], [0.13, 1.52], [0.075, 1.55], [0.05, 1.56], [0, 1.565]],
         depth: 0.7, shoulderX: 0.19, shoulderY: 1.475, hipX: 0.09, hipY: 0.92, thigh: 0.082, calf: 0.056, upper: 0.047, fore: 0.038, neckY: 1.55, headY: 1.73, head: 0.105, heel: 0 }
  };

  function lathe(profile, seg = 28) {
    const g = new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(Math.max(r, 0.0001), y)), seg);
    g.computeVertexNormals();
    return g;
  }
  // Profilin [y0, y1] aralığını kes, yarıçapı büyüt (kıyafet kabuğu için)
  function slice(prof, y0, y1, grow = 1.07, add = 0.006) {
    const at = (y) => {
      for (let i = 0; i < prof.length - 1; i++) {
        const [r0, a] = prof[i], [r1, b] = prof[i + 1];
        if (y >= a && y <= b) return r0 + (r1 - r0) * ((y - a) / (b - a || 1));
      }
      return prof[prof.length - 1][0];
    };
    const pts = [[at(y0), y0], ...prof.filter(([, y]) => y > y0 && y < y1), [at(y1), y1]];
    return pts.map(([r, y]) => [r * grow + add, y]);
  }
  // Konik uzuv (alt yarıçap → üst yarıçap), üst ucu orijinde, aşağı uzanır
  function limb(rTop, rMid, rBot, len) {
    return lathe([[0, -len], [rBot, -len + 0.01], [rBot * 1.05, -len * 0.75], [rMid, -len * 0.35], [rTop, -0.02], [rTop * 0.6, 0], [0, 0.005]], 16);
  }
  function tube(rTop, rBot, len, open = true) {
    const g = new T.CylinderGeometry(rTop, rBot, len, 18, 1, open);
    g.translate(0, -len / 2, 0);
    return g;
  }

  function mannequin(parent, batch, opts) {
    const { x, z, ry = 0, kid = false, pose = 0, top = "tee", bottom = "pants" } = opts;
    const gender = kid ? "m" : (opts.gender || (top === "dress" ? "f" : "f"));
    const B = BODY[gender];
    const fx = fixtureGroup(parent, x, z, ry);
    // Pozlu parçalar dahil tüm manken malzemeye göre tek geometride birleştirilir (bakeStatic)
    const root = new T.Group();
    const S = kid ? 0.66 : 1;
    root.scale.setScalar(S);
    fx.add(root);

    const skin = new T.MeshStandardMaterial({ color: 0xf2f0eb, roughness: 0.32, metalness: 0.02, side: T.DoubleSide });
    const cloth = (c) => new T.MeshStandardMaterial({ color: c, roughness: 0.88, side: T.DoubleSide });
    const topM = cloth(opts.topColor ?? 0x8d939c);
    const botM = cloth(opts.bottomColor ?? 0x2c4a77);
    const shoeM = new T.MeshStandardMaterial({ color: opts.shoeColor ?? 0x22242a, roughness: 0.45 });
    const add = (g, m, px = 0, py = 0, pz = 0, p = root) => { const o = new T.Mesh(g, m); o.position.set(px, py, pz); p.add(o); return o; };
    const flat = (o, d) => { o.scale.z = d; return o; };

    // Kaide: cam disk + çubuk
    const glass = new T.MeshStandardMaterial({ color: 0xdfe8ee, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.6 });
    add(new T.CylinderGeometry(0.2 / S * (kid ? 0.8 : 1), 0.2 / S * (kid ? 0.8 : 1), 0.02 / S, 32), glass, 0, 0.01 / S, 0.04);

    // Gövde, boyun, baş
    flat(add(lathe(B.torso), skin), B.depth);
    add(new T.CylinderGeometry(0.042, 0.05, B.headY - B.neckY - 0.03, 16), skin, 0, (B.neckY + B.headY) / 2 - 0.04, 0.005);
    const head = add(new T.SphereGeometry(B.head, 28, 20), skin, 0, B.headY, 0.012);
    head.scale.set(kid ? 0.95 : 0.84, 1.16, 0.98);
    head.rotation.x = -0.08;
    const jaw = add(new T.SphereGeometry(B.head * 0.62, 20, 14), skin, 0, B.headY - B.head * 0.52, 0.035);
    jaw.scale.set(1.05, 0.9, 0.95);
    [-1, 1].forEach((s) => add(new T.SphereGeometry(B.upper * 1.35, 16, 12), skin, s * B.shoulderX, B.shoulderY, 0));

    // Pozlar: [omuz açısı z, omuz öne x, dirsek bükümü] sol/sağ; bacak duruşu
    const POSES = [
      { arms: [[0.14, 0.05, 0.12], [0.12, -0.04, 0.1]], legs: [0.04, -0.05], hipTwist: 0 },
      { arms: [[0.55, -0.2, 1.7], [0.12, 0.1, 0.2]], legs: [0.1, -0.02], hipTwist: 0.06 },     // el belde
      { arms: [[0.1, 0.35, 0.5], [0.18, -0.15, 0.15]], legs: [-0.02, 0.14], hipTwist: -0.05 } // adım
    ];
    const P = POSES[pose % POSES.length];
    root.rotation.y = P.hipTwist;

    const sleeveLong = /shirt|sweater|coat|kidsSet|kidsCoat/.test(top);
    const sleeveShort = /tee|kidsTee|dress/.test(top);
    const upperLen = gender === "m" ? 0.31 : 0.29, foreLen = gender === "m" ? 0.27 : 0.25;

    [-1, 1].forEach((s, i) => {
      const [az, ax, bend] = P.arms[i];
      const sh = new T.Group();
      sh.position.set(s * B.shoulderX, B.shoulderY, 0);
      sh.rotation.set(ax, 0, s * az);
      root.add(sh);
      add(limb(B.upper * 1.1, B.upper, B.upper * 0.78, upperLen), skin, 0, 0, 0, sh);
      const el = new T.Group();
      el.position.y = -upperLen;
      el.rotation.x = -bend;
      sh.add(el);
      add(new T.SphereGeometry(B.upper * 0.8, 12, 10), skin, 0, 0, 0, el);
      if (sleeveLong || (sleeveShort && top !== "dress")) {
        const cap = add(new T.SphereGeometry(B.upper * 1.55, 16, 12), topM, 0, 0.005, 0, sh);
        cap.scale.set(1, 0.85, 0.95);
        if (sleeveLong) add(new T.SphereGeometry(B.upper * 1.05, 12, 10), topM, 0, -upperLen, 0, sh);
      }
      add(limb(B.fore * 1.1, B.fore, B.fore * 0.68, foreLen), skin, 0, 0, 0, el);
      const hand = add(new T.SphereGeometry(0.045, 14, 10), skin, 0, -foreLen - 0.06, 0.005, el);
      hand.scale.set(0.55, 1.45, 0.95);
      const thumb = add(new T.SphereGeometry(0.016, 8, 6), skin, -s * 0.02, -foreLen - 0.035, 0.022, el);
      thumb.scale.set(1, 2, 1);
      // Kollar: kıyafet kolu
      if (top !== "dress" || false) {
        if (sleeveLong) {
          add(tube(B.upper * 1.45, B.upper * 1.2, upperLen + 0.02), topM, 0, 0.01, 0, sh);
          add(tube(B.fore * 1.5, B.fore * 1.25, foreLen - 0.02), topM, 0, 0, 0, el);
        } else if (sleeveShort && top !== "dress") {
          add(tube(B.upper * 1.5, B.upper * 1.38, top === "dress" ? 0.06 : 0.13), topM, 0, 0.01, 0, sh);
        }
      }
    });

    // Bacaklar
    const thighLen = gender === "m" ? 0.45 : 0.43, calfLen = gender === "m" ? 0.45 : 0.42;
    const legRoots = [];
    [-1, 1].forEach((s, i) => {
      const hip = new T.Group();
      hip.position.set(s * B.hipX, B.hipY, 0);
      hip.rotation.set(P.legs[i], 0, s * 0.03);
      root.add(hip);
      add(limb(B.thigh, B.thigh * 0.92, B.thigh * 0.65, thighLen), skin, 0, 0, 0, hip);
      const knee = new T.Group();
      knee.position.y = -thighLen;
      knee.rotation.x = Math.max(0, -P.legs[i]) * 0.6 + 0.02;
      hip.add(knee);
      add(new T.SphereGeometry(B.thigh * 0.62, 12, 10), skin, 0, 0, 0.005, knee);
      add(lathe([[0, -calfLen], [B.calf * 0.5, -calfLen + 0.01], [B.calf * 0.55, -calfLen + 0.07], [B.calf * 1.05, -calfLen * 0.55],
                 [B.calf * 1.1, -calfLen * 0.25], [B.calf * 0.95, -0.02], [0, 0.005]], 16), skin, 0, 0, 0, knee);
      const foot = new T.Group();
      foot.position.set(0, -calfLen, 0);
      foot.rotation.x = -knee.rotation.x - hip.rotation.x;   // ayak yere paralel
      knee.add(foot);
      const fm = bottom || top === "dress" || top === "coat" ? shoeM : skin;
      const f = add(new T.SphereGeometry(0.05, 18, 12), fm, 0, -0.03 + B.heel * 0.3, 0.055, foot);
      f.scale.set(gender === "m" ? 1.0 : 0.8, 0.85, 2.3);
      const ank = add(new T.CylinderGeometry(B.calf * 0.62, B.calf * 0.75, 0.07, 14), fm, 0, -0.01, 0, foot);
      ank.visible = fm === shoeM;
      f.rotation.x = B.heel ? 0.35 : 0;
      if (B.heel) add(new T.CylinderGeometry(0.01, 0.007, B.heel, 8), fm, 0, -0.04 - B.heel * 0.3, -0.03, foot);
      legRoots.push({ hip, knee, thighLen, calfLen });
    });

    // ---- Kıyafet kabukları
    const tor = B.torso;
    const neckTop = tor[tor.length - 4][1];
    // Kalçanın en geniş noktasının altında kumaş daralmaz, düz düşer (üstler ve kaban için)
    const hipPeak = tor.slice(0, 6).reduce((a, p) => (p[0] > a[0] ? p : a));
    const torsoShell = (y0, y1, m, grow, drape = true) => {
      let prof = slice(tor, y0, y1, grow);
      if (drape) prof = prof.map(([r, y]) => [y < hipPeak[1] ? hipPeak[0] * grow + 0.006 : r, y]);
      return flat(add(lathe(prof), m), B.depth);
    };
    if (top === "dress") {
      const waist = gender === "f" ? 1.11 : 1.14;
      torsoShell(waist, neckTop - 0.01, topM, 1.06);
      const hem = 0.48;
      const sk = add(lathe([[0.15, waist + 0.04], [0.15, waist], [0.2, 0.98], [0.25, 0.75], [0.3, hem]].reverse(), 30), topM);
      sk.scale.z = 0.78;
    } else {
      const hemY = top === "coat" || top === "kidsCoat" ? 0.5 : (top === "shirt" ? 0.86 : 0.9);
      if (top === "coat" || top === "kidsCoat") {
        torsoShell(0.97, neckTop - 0.005, topM, 1.12);
        const sk = add(lathe([[0.215, 0.97], [0.22, 0.8], [0.23, hemY]].reverse(), 30), topM);
        sk.scale.z = 0.8;
        const lap = add(new T.TorusGeometry(0.07, 0.018, 8, 20), topM, 0, neckTop - 0.02, 0.01);
        lap.rotation.x = Math.PI / 2; lap.scale.set(1.2, 1, 1);
      } else {
        torsoShell(hemY, neckTop - 0.005, topM, top === "sweater" || top === "kidsSet" ? 1.13 : 1.1);
        if (top === "shirt") {
          const col = add(new T.TorusGeometry(0.052, 0.014, 8, 20), topM, 0, neckTop + 0.012, 0.008);
          col.rotation.x = Math.PI / 2;
        }
      }
    }
    // Düğmeler (gömlek ve kaban önü)
    const btnAt = (y, grow) => (slice(tor, y, y + 0.001, grow)[0][0]) * B.depth + 0.004;
    if (top === "shirt") {
      const bm = new T.MeshStandardMaterial({ color: 0xf5f5f2, roughness: 0.4 });
      for (let i = 0; i < 5; i++) { const y = 1.36 - i * 0.1; add(new T.SphereGeometry(0.006, 8, 6), bm, 0, y, btnAt(y, 1.1)); }
    }
    if (top === "coat" || top === "kidsCoat") {
      const bm = new T.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.35, metalness: 0.3 });
      const strip = new T.MeshStandardMaterial({ color: new T.Color(opts.topColor ?? 0x8d939c).multiplyScalar(0.7), roughness: 0.9 });
      [1.3, 1.18, 1.06].forEach((y) => add(new T.SphereGeometry(0.011, 10, 8), bm, 0.025, y, btnAt(y, 1.12) + 0.002));
      [0.92, 0.78].forEach((y) => add(new T.SphereGeometry(0.011, 10, 8), bm, 0.025, y, 0.22 * 0.8 + 0.006));
      add(new T.BoxGeometry(0.008, 0.42, 0.004), strip, 0, 0.74, 0.22 * 0.8 + 0.003);
    }
    if (bottom && top !== "dress") {
      const waistY = gender === "f" ? 1.06 : 1.08;
      torsoShell(B.torso[0][1] + 0.005, waistY, botM, 1.05, false);
      legRoots.forEach(({ hip, knee, thighLen, calfLen }) => {
        add(tube(B.thigh * 1.18, B.thigh * 0.92, thighLen + 0.04), botM, 0, 0.04, 0, hip);
        add(tube(B.thigh * 1.0, B.calf * 1.35, calfLen + 0.01), botM, 0, 0.04, 0, knee);
      });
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
    COLORS, PALETTES, colorOf, typeOf, isHanging, garmentGeo, garmentLength, Batch, mats, load, hasGlb, ACC, loadProduct, loadVariant,
    rail, round, table, shelfUnit, wallBay, mannequin, cashDesk, fittingRooms
  };
})();
