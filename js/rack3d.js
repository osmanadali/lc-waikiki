/* Reyon Bul — Raf önizleme ("askıdan çek, çevir, bak")
   Rafa dokununca raf kullanıcının önünde büyür: dokunulan noktadan açılan dairesel pencere,
   kamera haritadan rafın önüne süzülür, kıyafetler askılara iner. Ortadaki kıyafet kancası raydan
   ayrılmadan dönüp tam genişlikte bakar; yandakiler raydaki gibi yan durur (Cover Flow düzeni).
   Parmak rayı doğrudan sürükler; bırakınca hız yansıtılır (iOS yavaşlama oranı 0,998/ms), en
   yakın kıyafete yayla oturur (gerilim 170 / sürtünme 26), uçlarda kauçuk bant direnci vardır.
   Askılar sarkaç fiziğiyle sallanır: θ'' = −(g/L)·θ − 2ζω·θ' − a/L.
   Rack3D.open({ items, title, sub, start, origin, card(p), onAction(act, p), onClose }) */
(function () {
  "use strict";
  const T = window.THREE, MD = window.Models3D, C = window.Catalog;
  if (!T || !MD) return;

  // ---------------------------------------------------------------- Fizik sabitleri
  const SPRING = { k: 170, c: 26 };          // react-spring "default": dengeli, yumuşak ama çabuk
  // Apple "tasarım yayı" (tepki süresi, sönüm) → fizik: k = (2π/r)², c = 4π·ζ/r   (WWDC18 Fluid Interfaces)
  const design = (r, z) => ({ k: (2 * Math.PI / r) ** 2, c: (4 * Math.PI * z) / r });
  const INTRO = design(0.85, 1);             // kamera inişi: kritik sönümlü, ~0,85 sn
  const YAW = design(0.5, 0.6);              // askının dönüşü: tek küçük aşma (burulma yayı)
  const DECEL = 0.998;                       // iOS UIScrollView normal yavaşlama (ms başına)
  const RUBBER = 0.55;                       // UIScrollView kauçuk bant katsayısı
  const G = 9.81, PEND_L = 0.35, PEND_Z = 0.15, PEND_MAX = 0.14;  // askı sarkacı: 35 cm, ζ 0,15, en çok ±8°
  const PEND_W = Math.sqrt(G / PEND_L);
  const rubber = (x, d) => (1 - 1 / ((x * RUBBER) / d + 1)) * d;
  const project = (v) => (v * DECEL) / (1 - DECEL);          // v: birim/ms → durana kadar gidilecek yol
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hex = (n) => "#" + n.toString(16).padStart(6, "0");
  const reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  let st = null;

  // ---------------------------------------------------------------- Kumaş dokusu
  // Düz renk yerine: dikey kıvrım gölgeleri, örgü grenli yüzey, yaka gölgesi, alt dikiş.
  const texCache = {};
  // Desen: ürün adından (ekose, çizgili, çiçek/desenli, baskılı, nakışlı, kadife, denim, triko)
  function patternOf(name) {
    const n = (name || "").toLocaleLowerCase("tr");
    return /ekose|kareli/.test(n) ? "plaid" : /çizgili/.test(n) ? "stripe" : /çiçek|desenli|baklava/.test(n) ? "floral" :
      /baskılı|baskı/.test(n) ? "print" : /nakış/.test(n) ? "embroid" : /kadife|fitilli/.test(n) ? "cord" :
      /jean|denim/.test(n) ? "denim" : /triko|kazak/.test(n) ? "knit" : "";
  }
  function fabricTex(color, type, name) {
    const pat = patternOf(name);
    const key = color + type + pat;
    if (texCache[key]) return texCache[key];
    const c = document.createElement("canvas"); c.width = 256; c.height = 352;
    const x = c.getContext("2d");
    x.fillStyle = hex(color); x.fillRect(0, 0, 256, 352);
    drawPattern(x, pat, color);
    const lum = ((color >> 16) & 255) * 0.3 + ((color >> 8) & 255) * 0.59 + (color & 255) * 0.11;
    const shade = lum > 140 ? 0.13 : 0.22, light = lum > 140 ? 0.05 : 0.09;
    // kıvrımlar (kumaşın askıda dökülmesi)
    for (let k = 0; k < 7; k++) {
      const cx = 20 + k * 36 + Math.sin(k * 2.3) * 9, w = 14 + (k % 3) * 8;
      const g = x.createLinearGradient(cx - w, 0, cx + w, 0);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.45, `rgba(0,0,0,${shade * 0.6})`);
      g.addColorStop(0.55, `rgba(255,255,255,${light})`); g.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = g; x.fillRect(cx - w, 70 + (k % 2) * 30, w * 2, 352);
    }
    // omuz ve yaka gölgesi
    const sh = x.createRadialGradient(128, 0, 6, 128, 0, 120);
    sh.addColorStop(0, `rgba(0,0,0,${shade * 1.6})`); sh.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = sh; x.fillRect(0, 0, 256, 140);
    // örgü greni
    const img = x.getImageData(0, 0, 256, 352), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = ((i >> 2) % 2 ? 1 : -1) * 3 + (Math.random() - 0.5) * 10;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    x.putImageData(img, 0, 0);
    // alt dikiş ve kenar
    x.strokeStyle = `rgba(0,0,0,${shade})`; x.setLineDash([4, 3]); x.lineWidth = 1.5;
    x.beginPath(); x.moveTo(0, 340); x.lineTo(256, 340); x.stroke();
    if (type === "shirt" || type === "coat") {               // ön patlı ve düğmeler
      x.setLineDash([]); x.strokeStyle = `rgba(0,0,0,${shade * 1.2})`;
      x.beginPath(); x.moveTo(128, 30); x.lineTo(128, 352); x.stroke();
      x.fillStyle = `rgba(255,255,255,${0.35})`;
      for (let y = 60; y < 340; y += 46) { x.beginPath(); x.arc(136, y, 3.2, 0, Math.PI * 2); x.fill(); }
    }
    const t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.ClampToEdgeWrapping;
    // ExtrudeGeometry ön yüz UV'si = şekil koordinatı (metre): x ∈ [-0.4, 0.4], y ∈ [-1.1, 0]
    t.repeat.set(1 / 0.8, 1 / 1.1); t.offset.set(0.5, 1);
    return (texCache[key] = t);
  }

  function drawPattern(x, pat, color) {
    const lum = ((color >> 16) & 255) * 0.3 + ((color >> 8) & 255) * 0.59 + (color & 255) * 0.11;
    const ink = lum > 140 ? "rgba(30,30,40," : "rgba(255,255,255,";
    const rnd = (k) => { const v = Math.sin(k * 127.1) * 43758.5; return v - Math.floor(v); };
    if (pat === "plaid") {
      for (let i = 0; i < 256; i += 32) { x.fillStyle = ink + ".16)"; x.fillRect(i, 0, 12, 352); x.fillStyle = ink + ".1)"; x.fillRect(i + 18, 0, 3, 352); }
      for (let j = 0; j < 352; j += 32) { x.fillStyle = ink + ".16)"; x.fillRect(0, j, 256, 12); x.fillStyle = ink + ".1)"; x.fillRect(0, j + 18, 256, 3); }
      x.fillStyle = "rgba(200,40,40,.18)"; for (let i = 6; i < 256; i += 64) x.fillRect(i, 0, 2, 352); for (let j = 6; j < 352; j += 64) x.fillRect(0, j, 256, 2);
    } else if (pat === "stripe") {
      for (let j = 0; j < 352; j += 18) { x.fillStyle = ink + ".32)"; x.fillRect(0, j, 256, 7); }
    } else if (pat === "floral") {
      for (let k = 0; k < 70; k++) {
        const cx = rnd(k) * 256, cy = rnd(k + 9) * 352, r = 4 + rnd(k + 3) * 5;
        x.fillStyle = ["rgba(236,180,190,.85)", "rgba(250,240,220,.85)", "rgba(150,190,150,.8)"][k % 3];
        for (let a = 0; a < 5; a++) { x.beginPath(); x.arc(cx + Math.cos(a * 1.257) * r, cy + Math.sin(a * 1.257) * r, r * 0.7, 0, 7); x.fill(); }
        x.fillStyle = "rgba(240,200,80,.9)"; x.beginPath(); x.arc(cx, cy, r * 0.45, 0, 7); x.fill();
      }
    } else if (pat === "print") {
      x.fillStyle = ink + ".75)"; x.font = "800 30px Outfit, system-ui, sans-serif"; x.textAlign = "center";
      x.fillText("ORIGINAL", 128, 120); x.font = "700 16px Nunito, system-ui, sans-serif"; x.fillText("EST. 1988 · STUDIO", 128, 144);
      x.strokeStyle = ink + ".6)"; x.lineWidth = 3; x.strokeRect(70, 88, 116, 66);
    } else if (pat === "embroid") {
      x.strokeStyle = ink + ".7)"; x.lineWidth = 2.5;
      x.beginPath(); x.moveTo(150, 110); x.bezierCurveTo(140, 92, 116, 100, 128, 122); x.bezierCurveTo(140, 100, 164, 92, 150, 110); x.stroke();
    } else if (pat === "cord") {
      for (let i = 0; i < 256; i += 6) { x.fillStyle = "rgba(0,0,0,.12)"; x.fillRect(i, 0, 2, 352); x.fillStyle = "rgba(255,255,255,.07)"; x.fillRect(i + 3, 0, 1, 352); }
    } else if (pat === "denim") {
      for (let k = -352; k < 256; k += 4) { x.strokeStyle = "rgba(255,255,255,.07)"; x.beginPath(); x.moveTo(k, 352); x.lineTo(k + 352, 0); x.stroke(); }
      const g = x.createRadialGradient(128, 200, 10, 128, 200, 160); g.addColorStop(0, "rgba(255,255,255,.14)"); g.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = g; x.fillRect(0, 0, 256, 352);
      x.strokeStyle = "rgba(220,150,60,.6)"; x.setLineDash([4, 3]); x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, 344); x.lineTo(256, 344); x.stroke(); x.setLineDash([]);
    } else if (pat === "knit") {
      for (let j = 0; j < 352; j += 8) for (let i = 0; i < 256; i += 8) { x.fillStyle = (i + j) % 16 ? "rgba(0,0,0,.08)" : "rgba(255,255,255,.06)"; x.fillRect(i, j, 4, 7); }
      x.strokeStyle = "rgba(0,0,0,.12)"; x.lineWidth = 3;
      for (const cx of [70, 186]) { x.beginPath(); for (let y = 40; y < 352; y += 22) { x.moveTo(cx - 10, y); x.quadraticCurveTo(cx, y + 11, cx + 10, y + 22); } x.stroke(); }
    }
  }

  // Askı etiketi (fiyat kartonu): ürünün kendi fiyatı, indirim varsa kırmızı
  function tagTex(p) {
    const c = document.createElement("canvas"); c.width = 160; c.height = 256;
    const x = c.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, 160, 256);
    x.fillStyle = "#193db0"; x.fillRect(0, 0, 160, 46);
    x.fillStyle = "#fff"; x.font = "800 17px Outfit, system-ui, sans-serif"; x.textAlign = "center";
    x.fillText((C.splitName(p.name).brand || "LCW").slice(0, 14), 80, 30);
    x.beginPath(); x.arc(80, 62, 6, 0, Math.PI * 2); x.fillStyle = "#c9ced6"; x.fill();
    const sale = p.old && p.old > p.price;
    if (sale) {
      x.fillStyle = "#6b7280"; x.font = "600 18px Nunito, system-ui, sans-serif";
      const o = Math.round(p.old) + " TL"; x.fillText(o, 80, 104);
      const w = x.measureText(o).width; x.fillRect(80 - w / 2, 98, w, 2);
    }
    x.fillStyle = sale ? "#e3000f" : "#141917"; x.font = "800 34px Outfit, system-ui, sans-serif";
    x.fillText(Math.round(p.price) + " TL", 80, sale ? 144 : 126);
    const total = Object.values(p.stock || {}).reduce((a, b) => a + b, 0);
    x.fillStyle = total ? "#1e7b4c" : "#e3000f"; x.font = "800 16px Nunito, system-ui, sans-serif";
    x.fillText(total ? `Stokta ${total}` : "Tükendi", 80, 190);
    x.fillStyle = "#141917"; x.font = "700 13px Nunito, system-ui, sans-serif";
    x.fillText(Object.keys(p.stock || {}).slice(0, 5).join(" · "), 80, 222);
    const t = new T.CanvasTexture(c);
    return t;
  }

  // ---------------------------------------------------------------- Sahne
  function build(o) {
    const el = document.createElement("div");
    el.className = "rack";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", `${o.title} raf önizleme`);
    el.innerHTML = `<canvas class="rack-gl"></canvas>
      <div class="rack-top"><div class="rack-title"><b></b><small></small></div><button class="rack-x" aria-label="Kapat">✕</button></div>
      <button class="rack-back" aria-label="Rafa dön">‹ Rafa dön</button>
      <div class="rack-insp" aria-hidden="true">Sürükle: döndür · İki parmak / tekerlek: yakınlaştır</div>
      <button class="rack-nav prev" aria-label="Önceki ürün">‹</button><button class="rack-nav next" aria-label="Sonraki ürün">›</button>
      <div class="rack-hint" aria-hidden="true"><i></i>Kaydırarak diğer ürünlere bak</div>
      <div class="rack-bottom"><div class="rack-dots"></div><div class="rack-card" aria-live="polite"></div></div>`;
    el.querySelector(".rack-title b").textContent = o.title;
    el.querySelector(".rack-title small").textContent = o.sub || "";
    document.body.appendChild(el);
    return el;
  }

  function open(o) {
    if (st) close(true);
    const items = o.items || [];
    if (!items.length) return;
    const el = build(o);
    const canvas = el.querySelector("canvas");
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.outputEncoding = T.LinearEncoding;
    renderer.setClearColor(0x000000, 0);
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(30, 1, 0.05, 60);
    const dark = matchMedia("(prefers-color-scheme: dark)").matches;

    scene.add(new T.HemisphereLight(0xffffff, dark ? 0x30363f : 0xb9b2a6, dark ? 0.75 : 0.7));
    const key = new T.DirectionalLight(0xfff6ea, 0.75); key.position.set(-1.6, 3, 2.6); scene.add(key);
    const rim = new T.DirectionalLight(0xdfe8ff, 0.45); rim.position.set(1.2, 2.2, -2.5); scene.add(rim);

    let types = items.map((p) => C.typeOf(p.name, p.cat));
    const hangingCount = types.filter((t) => MD.isHanging(t)).length;
    const shelfMode = hangingCount < types.length / 2;         // ayakkabı / çanta / katlı ürün rafı
    if (shelfMode) types = types.map((t) => (MD.isHanging(t) ? "fold" : t));   // rafta askı yok: katlanmış durur
    const railY = shelfMode ? 0.92 : 1.62;
    const SIDE = shelfMode ? 0.44 : 0.105;                     // yan duran ürünler arası
    const GAP = shelfMode ? 0.52 : 0.44;                         // odaktaki ürünün iki yanındaki boşluk
    const n = items.length;
    const m = MD.mats();

    // Ray / raf ve ayaklar
    const fixture = new T.Group(); scene.add(fixture);
    const span = GAP * 2 + SIDE * Math.max(0, n - 1) * 2 + 3;
    if (shelfMode) {
      const plank = new T.Mesh(new T.BoxGeometry(span, 0.04, 0.42), m.wood); plank.position.set(0, railY - 0.02, 0); fixture.add(plank);
      const back = new T.Mesh(new T.BoxGeometry(span, 1.6, 0.03), m.white); back.position.set(0, railY + 0.4, -0.24); fixture.add(back);
    } else {
      const bar = new T.Mesh(new T.CylinderGeometry(0.014, 0.014, span, 16), m.chrome);
      bar.rotation.z = Math.PI / 2; bar.position.set(0, railY, 0); fixture.add(bar);
      [-1, 1].forEach((s) => {
        const up = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, railY, 12), m.chrome); up.position.set(s * span / 2, railY / 2, 0); fixture.add(up);
      });
    }
    // zemin ve yumuşak gölge
    const fc = document.createElement("canvas"); fc.width = fc.height = 128;
    const fx = fc.getContext("2d"), gr = fx.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, "rgba(0,0,0,.28)"); gr.addColorStop(1, "rgba(0,0,0,0)"); fx.fillStyle = gr; fx.fillRect(0, 0, 128, 128);
    const floorShadow = new T.Mesh(new T.PlaneGeometry(3.2, 1.1), new T.MeshBasicMaterial({ map: new T.CanvasTexture(fc), transparent: true, depthWrite: false }));
    floorShadow.rotation.x = -Math.PI / 2; floorShadow.position.y = 0.002; scene.add(floorShadow);

    // Ürünler: pivot (kanca, raya bağlı) → salınım → dönüş → askı + giysi + etiket
    const mats = [], texs = [];
    const nodes = items.map((p, i) => {
      const type = types[i];
      const pivot = new T.Group(); scene.add(pivot);
      const swing = new T.Group(); pivot.add(swing);
      const turn = new T.Group(); swing.add(turn);
      const color = C.colorOf(p.color);
      const realModel = MD.hasGlb && MD.hasGlb(type);       // Blender modelinde düğme/pat gerçek geometri
      const mat = new T.MeshStandardMaterial({ color: 0xffffff, map: MD.isHanging(type) ? fabricTex(color, realModel ? "plain" : type, p.name) : null,
        roughness: /deri görünümlü/i.test(p.name) ? 0.42 : /süet/i.test(p.name) ? 0.97 : /şifon|saten/i.test(p.name) ? 0.55 : 0.88 });
      if (!MD.isHanging(type)) { mat.color.set(color); mat.roughness = 0.5; }
      mats.push(mat);
      const geo = MD.garmentGeo(type, true);
      if (geo.attributes.color) mat.vertexColors = true;
      const g = new T.Mesh(geo, mat);
      const glbModel = MD.hasGlb && MD.hasGlb(type);
      g.userData.idx = i;
      if (MD.isHanging(type)) {
        const hanger = new T.Mesh(MD.garmentGeo("hanger", true), m.black);
        turn.add(hanger);
        // fiyat kartonu: boyun etiketinden ipe asılı
        const tt = tagTex(p); texs.push(tt);
        const tm = new T.MeshBasicMaterial({ map: tt }); mats.push(tm);
        const tag = new T.Mesh(new T.PlaneGeometry(0.075, 0.12), tm);
        tag.position.set(0.11, -0.2, 0.075); tag.rotation.set(0, -0.25, 0.08);
        tag.userData.idx = i;
        turn.add(tag);
        const str = new T.Mesh(new T.CylinderGeometry(0.0012, 0.0012, 0.12, 4), m.black);
        str.position.set(0.085, -0.11, 0.045); str.rotation.z = 0.55; turn.add(str);
      } else {
        g.position.y = 0.002;
        g.scale.setScalar(type === "fold" ? 1.1 : 1.3);
      }
      turn.add(g);
      const accGeo = MD.hasGlb && MD.hasGlb(type + "_acc") ? MD.garmentGeo(type + "_acc", true) : null;
      if (accGeo) {
        const am = new T.MeshStandardMaterial({ color: (MD.ACC && MD.ACC[type]) || 0xf2efe9, roughness: 0.55 });
        mats.push(am);
        const a = new T.Mesh(accGeo, am); a.position.copy(g.position); a.scale.copy(g.scale); a.userData.idx = i;
        turn.add(a);
      }
      return { glb: glbModel, p, type, pivot, swing, turn, mesh: g, mat, base: mat.color.clone(), th: 0, w: 0, thx: 0, wx: 0, drop: 0.55 + i * 0.07, dropV: 0, x: 0, vx: 0, ry: Math.PI / 2, ryV: 0 };
    });

    // Askılı ürünler: ürüne özel kıyafet varyantı (models/g/<varyant>.glb) → geometri değişir, kumaş aynı
    nodes.forEach((nd) => {
      if (!MD.isHanging(nd.type) || !MD.loadVariant || !window.GARMENT_VARIANTS) return;
      const key = window.GARMENT_VARIANTS[nd.p.sku];
      if (!key) return;
      MD.loadVariant(key).then((geo) => {
        if (!geo || st !== s) return;
        nd.mesh.geometry = geo;
        nd.mesh.scale.set(1, 1, 1);
        nd.glb = true;
        if (geo.attributes.color) { nd.mat.vertexColors = true; nd.mat.needsUpdate = true; }
      });
    });
    // Ürüne özel Blender modeli varsa (models/p/<kod>.glb) prosedürel modelin yerine geçer
    nodes.forEach((nd, i) => {
      if (MD.isHanging(nd.type) || !MD.loadProduct) return;
      MD.loadProduct(nd.p.sku).then((sceneObj) => {
        if (!sceneObj || st !== s) return;
        const m = sceneObj.clone(true);
        const k = nd.type === "bag" ? 1.15 : 1.5;
        m.scale.setScalar(k);
        m.traverse((o) => { if (o.isMesh) o.userData.idx = i; });
        nd.turn.children.slice().forEach((c) => { if (c !== nd.mesh || true) nd.turn.remove(c); });
        nd.turn.add(m);
        nd.model = m;
      });
    });

    // ---------------------------------------------------------------- Durum
    const s = st = {
      o, el, renderer, scene, camera, nodes, mats, texs, shelfMode, railY,
      pos: clamp(o.start || 0, 0, n - 1), vel: 0, target: clamp(o.start || 0, 0, n - 1),
      dragging: false, focus: -1, intro: 0, introV: 0, introTarget: 1, closing: false, raf: 0, last: performance.now(),
      spin: 0,
      insp: 0, inspV: 0, inspTarget: 0, yaw: 0, yawV: 0, pitch: 0.15, zoom: 1, docked: false
    };
    if (reduceMotion) { s.intro = 1; nodes.forEach((nd) => (nd.drop = 0)); }

    // ---------------------------------------------------------------- Yerleşim (Cover Flow)
    function layoutAt(i, pos) {
      const d = i - pos, ad = Math.abs(d), sg = Math.sign(d);
      const x = sg * (ad < 1 ? ad * GAP : GAP + (ad - 1) * SIDE);
      const turnAmt = Math.min(ad, 1);
      const ry = shelfMode ? -sg * turnAmt * 0.95 - (1 - turnAmt) * 0.35 + (1 - turnAmt) * s.spin
        : -sg * turnAmt * (Math.PI / 2) * 0.86;                 // yandakiler önünü hafif gösterir
      const z = (1 - turnAmt) * (shelfMode ? 0.06 : 0.1);       // odaktaki biraz öne (askıdan çekilmiş gibi)
      return { x, ry, z, ad };
    }

    // ---------------------------------------------------------------- Kamera
    let W = 1, H = 1;
    function resize() {
      const r = el.getBoundingClientRect();
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      const card = el.querySelector(".rack-bottom").getBoundingClientRect().height;
      const f = s && s.docked ? 0.02 : clamp(card / H, 0.2, 0.55);
      camera.setViewOffset(W, H, 0, (H * f) / 2 - 20, W, H);     // sahneyi kartın üstündeki alana ortala
      camera.updateProjectionMatrix();
      const vt = Math.tan((camera.fov * Math.PI) / 360);
      const ht = vt * camera.aspect;
      const needW = shelfMode ? 1.45 : 1.3, needH = (shelfMode ? 0.8 : 1.55) / (1 - f);
      s.camD = Math.max(needW / 2 / ht, needH / 2 / vt);
    }
    resize();
    s.resize = resize;
    const ro = new ResizeObserver(resize); ro.observe(el);
    s.ro = ro;
    const lookY = shelfMode ? railY + 0.1 : railY - 0.5;

    function placeCamera() {
      const t = s.intro;                                          // 0: haritadan bakış, 1: rafın önü
      const e = t;
      const d = s.camD * (1 - 0.42 * s.insp) * (s.insp > 0.01 ? s.zoom : 1);
      const from = new T.Vector3(0, 6.5, d + 6), to = new T.Vector3(0, lookY + (shelfMode ? 0.75 : 0.08), d);
      camera.position.lerpVectors(from, to, clamp(e, 0, 1.08));
      camera.position.y += Math.sin(Math.PI * clamp(e, 0, 1)) * 0.6;    // yay biçimli iniş
      camera.lookAt(0, lookY - (1 - clamp(e, 0, 1)) * 1.2, 0);
    }

    // ---------------------------------------------------------------- Kart
    const cardEl = el.querySelector(".rack-card");
    const dotsEl = el.querySelector(".rack-dots");
    dotsEl.innerHTML = n > 1 ? items.map((_, i) => `<i data-i="${i}"></i>`).join("") : "";
    function setFocus(i, dir) {
      if (i === s.focus) return;
      const first = s.focus < 0;
      s.focus = i;
      cardEl.innerHTML = o.card(items[i], i, n);
      if (!first && !reduceMotion && cardEl.animate) {
        cardEl.animate([{ transform: `translateX(${dir * 10}px)`, opacity: 0, filter: "blur(2px)" }, { transform: "none", opacity: 1, filter: "blur(0)" }], { duration: 200, easing: "cubic-bezier(.23,1,.32,1)" });
      }
      dotsEl.querySelectorAll("i").forEach((d, k) => d.classList.toggle("on", k === i));
      el.querySelector(".prev").disabled = i === 0;
      el.querySelector(".next").disabled = i === n - 1;
      if (!first) { try { navigator.vibrate && navigator.vibrate(6); } catch (_) {} }
      if (!first && o.onFocus) o.onFocus(items[i], s.docked);
    }
    setFocus(Math.round(s.pos), 0);
    cardEl.addEventListener("click", (e) => {
      const b = e.target.closest("[data-act]");
      if (b) o.onAction && o.onAction(b.dataset.act, items[s.focus]);
    });
    dotsEl.addEventListener("click", (e) => { const d = e.target.closest("[data-i]"); if (d) goTo(+d.dataset.i); });
    el.querySelector(".prev").addEventListener("click", () => goTo(Math.round(s.target) - 1));
    el.querySelector(".next").addEventListener("click", () => goTo(Math.round(s.target) + 1));
    el.querySelector(".rack-x").addEventListener("click", () => close());
    function goTo(i) { s.target = clamp(i, 0, n - 1); hideHint(); }
    let hintShown = true;
    function hideHint() { if (hintShown) { hintShown = false; el.querySelector(".rack-hint").classList.add("gone"); } }
    setTimeout(hideHint, 4200);

    // ---------------------------------------------------------------- Sürükleme
    const samples = [];
    let startX = 0, startY = 0, startPos = 0, moved = false, pid = null;
    const pxPerItem = () => Math.max(90, W * 0.42);
    const pts = new Map();
    let pinch0 = 0, zoom0 = 1;
    canvas.addEventListener("pointerdown", (e) => {
      if (s.closing) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (s.inspTarget && pts.size === 2) {
        const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); zoom0 = s.zoom;
      }
      pid = e.pointerId; canvas.setPointerCapture(pid);
      s.dragging = true; moved = false;
      startX = e.clientX; startY = e.clientY; startPos = s.pos;
      samples.length = 0; samples.push({ t: e.timeStamp, x: e.clientX });
    });
    canvas.addEventListener("pointermove", (e) => {
      const prevPt = pts.get(e.pointerId);
      if (prevPt) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (s.inspTarget) {                       // 360° inceleme: sürükle döndür, iki parmak yakınlaştır
        if (pts.size >= 2 && pinch0) {
          const [a, b] = [...pts.values()];
          s.zoom = clamp(zoom0 * pinch0 / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), 0.55, 1.35);
          moved = true; return;
        }
        if (!s.dragging || e.pointerId !== pid || !prevPt) return;
        const ddx = e.clientX - prevPt.x, ddy = e.clientY - prevPt.y;
        if (Math.abs(e.clientX - startX) + Math.abs(e.clientY - startY) > 6) moved = true;
        s.yaw += ddx * 0.012; s.yawV = ddx * 0.012 / Math.max(1, e.timeStamp - (s.lastMoveT || e.timeStamp - 16)) * 16;
        s.lastMoveT = e.timeStamp;
        s.pitch = clamp(s.pitch + ddy * 0.008, -0.9, 1.1);
        return;
      }
      if (!s.dragging || e.pointerId !== pid) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 6 || Math.abs(e.clientY - startY) > 6) { moved = true; hideHint(); }
      let p = startPos - dx / pxPerItem();
      if (p < 0) p = -rubber(-p, 1);
      else if (p > n - 1) p = n - 1 + rubber(p - (n - 1), 1);
      s.vel = (p - s.pos) / Math.max(1, e.timeStamp - (samples[samples.length - 1] || { t: e.timeStamp - 16 }).t) * 1000;
      s.pos = p;
      samples.push({ t: e.timeStamp, x: e.clientX });
      while (samples.length > 2 && e.timeStamp - samples[0].t > 100) samples.shift();
    });
    const end = (e) => {
      pts.delete(e.pointerId); if (pts.size < 2) pinch0 = 0;
      if (!s.dragging || e.pointerId !== pid) return;
      if (s.inspTarget) { s.dragging = false; try { canvas.releasePointerCapture(pid); } catch (_) {} if (!moved) tapAt(e); return; }
      s.dragging = false;
      try { canvas.releasePointerCapture(pid); } catch (_) {}
      if (!moved) { tapAt(e); return; }
      const a = samples[0], b = samples[samples.length - 1];
      const v = b && a && b.t > a.t ? -(b.x - a.x) / (b.t - a.t) / pxPerItem() : 0;   // ürün/ms
      const proj = s.pos + project(v);
      s.target = clamp(Math.round(proj), 0, n - 1);
      // bilinçli gezinme: tek hamlede en çok 2 ürün; hızlı fiske (>0,11 px/ms) en az 1 ürün ilerletir
      const pxv = b && a && b.t > a.t ? (b.x - a.x) / (b.t - a.t) : 0;
      if (Math.abs(pxv) > 0.11 && s.target === Math.round(startPos)) s.target = clamp(Math.round(startPos) - Math.sign(pxv), 0, n - 1);
      if (Math.abs(s.target - Math.round(startPos)) > 2) s.target = clamp(Math.round(startPos) + Math.sign(s.target - startPos) * 2, 0, n - 1);
      s.vel = v * 1000;
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("wheel", (e) => { if (!s.inspTarget) return; e.preventDefault(); s.zoom = clamp(s.zoom * (1 + e.deltaY * 0.0012), 0.55, 1.35); }, { passive: false });
    function setInspect(on) {
      s.inspTarget = on ? 1 : 0;
      if (on) { s.yaw = 0; s.yawV = 0; s.pitch = 0.15; s.zoom = 1; s.target = Math.round(s.pos); }
      el.classList.toggle("inspecting", on);
      hideHint();
      try { navigator.vibrate && navigator.vibrate(8); } catch (_) {}
    }
    s.setInspect = setInspect;
    el.querySelector(".rack-back").addEventListener("click", () => setInspect(false));
    canvas.addEventListener("pointercancel", end);
    const ray = new T.Raycaster(), ndc = new T.Vector2();
    function tapAt(e) {
      const r = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(nodes.map((nd) => nd.turn), true).find((h) => h.object.userData.idx != null);
      if (!hit) return;
      const i = hit.object.userData.idx;
      if (i === s.focus) setInspect(!s.inspTarget);
      else if (!s.inspTarget) goTo(i);
    }
    s.onKey = (e) => {
      if (e.key === "ArrowLeft") goTo(Math.round(s.target) - 1);
      else if (e.key === "ArrowRight") goTo(Math.round(s.target) + 1);
      else if (e.key === "Escape") { if (s.inspTarget) setInspect(false); else close(); }
    };
    document.addEventListener("keydown", s.onKey);

    // ---------------------------------------------------------------- Döngü
    function step(dt) {
      // giriş/çıkış yayı
      const ia = INTRO.k * (s.introTarget - s.intro) - INTRO.c * s.introV;
      s.introV += ia * dt; s.intro += s.introV * dt;
      // inceleme yayı
      const qa = INTRO.k * 1.4 * (s.inspTarget - s.insp) - INTRO.c * 1.2 * s.inspV;
      s.inspV += qa * dt; s.insp += s.inspV * dt;
      if (!s.dragging && s.inspTarget) { s.yaw += s.yawV; s.yawV *= Math.pow(0.0025, dt); }
      // ray konumu yayı (sürüklenmiyorsa)
      const prevPos = s.pos;
      if (!s.dragging) {
        const a = SPRING.k * (s.target - s.pos) - SPRING.c * s.vel;
        s.vel += a * dt; s.pos += s.vel * dt;
        if (Math.abs(s.target - s.pos) < 0.0005 && Math.abs(s.vel) < 0.002) { s.pos = s.target; s.vel = 0; }
      }
      const f = clamp(Math.round(s.pos), 0, n - 1);
      if (f !== s.focus) setFocus(f, Math.sign(f - s.focus));
      if (shelfMode) s.spin = Math.sin(performance.now() / 1600) * 0.35;
      nodes.forEach((nd, i) => {
        const L = layoutAt(i, s.pos);
        const ox = nd.x;
        nd.x = L.x;
        const vx = (nd.x - ox) / dt;
        const ax = (vx - nd.vx) / dt;
        nd.vx = vx;
        // askıya iniş (zıplamalı yay)
        if (nd.drop || nd.dropV) {
          const k = 140, c = 13, delay = Math.max(0, (i - s.pos + 3) * 0.05);
          if (s.intro > 0.35 + delay) { const a = -k * nd.drop - c * nd.dropV; nd.dropV += a * dt; nd.drop += nd.dropV * dt; }
          if (Math.abs(nd.drop) < 0.0004 && Math.abs(nd.dropV) < 0.002) { nd.drop = 0; nd.dropV = 0; }
          else if (nd.drop < 0.02 && nd.dropV < -0.4) nd.w += nd.dropV * 0.4;   // çarpınca sallan
        }
        // sarkaç: rayın ivmesiyle ve dönüşle sallanır
        // dönüş: burulma yayı (anında değil; hafif aşıp oturur)
        const ya = YAW.k * (L.ry - nd.ry) - YAW.c * nd.ryV;
        nd.ryV += ya * dt; nd.ry += nd.ryV * dt;
        if (!shelfMode && !reduceMotion) {
          const acc = clamp(ax, -30, 30);
          nd.w += (-PEND_W * PEND_W * nd.th - 2 * PEND_Z * PEND_W * nd.w - acc / PEND_L) * dt;
          nd.th += nd.w * dt; nd.th = clamp(nd.th, -PEND_MAX, PEND_MAX);
          nd.wx += (-PEND_W * PEND_W * nd.thx - 2 * PEND_Z * PEND_W * nd.wx + ya * 0.012) * dt;   // dönerken öne-arkaya
          nd.thx += nd.wx * dt; nd.thx = clamp(nd.thx, -PEND_MAX, PEND_MAX);
        }
        nd.pivot.position.set(L.x, railY + nd.drop, L.z);
        nd.swing.rotation.set(nd.thx, 0, nd.th);
        nd.turn.rotation.y = nd.ry;
        // 360° inceleme: odaktaki ürün raftan öne çıkar ve döner; diğerleri aşağı iner
        const q = clamp(s.insp, 0, 1.2);
        if (q > 0.001) {
          if (i === Math.round(s.target)) {
            const cy = shelfMode ? railY + 0.1 : railY - 0.42;
            nd.pivot.position.lerp(new T.Vector3(0, (shelfMode ? cy : railY) + 0.02, 0.18), Math.min(1, q));
            nd.turn.rotation.y = nd.ry + s.yaw * Math.min(1, q);
            nd.pivot.rotation.x = s.pitch * Math.min(1, q) * (shelfMode ? 1 : 0.5);
            nd.swing.rotation.set(nd.thx * (1 - q), 0, nd.th * (1 - q));
            const sc = 1 + 0.35 * Math.min(1, q); nd.pivot.scale.setScalar(sc);
          } else {
            nd.pivot.position.y -= 2.4 * q * q;
            nd.pivot.scale.setScalar(1);
          }
        } else { nd.pivot.rotation.x = 0; nd.pivot.scale.setScalar(1); }
        if (MD.isHanging(nd.type) && !nd.glb) nd.mesh.scale.z = 1 + 1.3 * (1 - Math.min(L.ad, 1));   // (prosedürel modelde) kumaşa hacim
        // kenardakiler hafif kararır (Cover Flow gölgesi)
        const dim = 1 - 0.25 * Math.min(L.ad, 1.6);
        nd.mat.color.copy(nd.base).multiplyScalar(dim);
      });
      void prevPos;
      placeCamera();
    }
    function loop(now) {
      s.raf = requestAnimationFrame(loop);
      let dt = Math.min(0.05, (now - s.last) / 1000); s.last = now;
      // kararlı tümleme için küçük adımlar
      const N = Math.ceil(dt / (1 / 120));
      for (let k = 0; k < N; k++) step(dt / N);
      renderer.render(scene, camera);
      if (s.closing && s.intro < 0.02) finish();
    }
    s.raf = requestAnimationFrame(loop);

    // ---------------------------------------------------------------- Giriş geçişi
    const ox = o.origin ? o.origin.x : innerWidth / 2, oy = o.origin ? o.origin.y : innerHeight / 2;
    const er = el.getBoundingClientRect();
    s.clipFrom = `circle(0px at ${ox - er.left}px ${oy - er.top}px)`;
    s.clipTo = `circle(${Math.hypot(er.width, er.height) * 1.05}px at ${ox - er.left}px ${oy - er.top}px)`;
    window.Map3DPaused = false;
    document.documentElement.classList.add("rack-open");
    if (!reduceMotion && el.animate) {
      el.querySelector(".rack-bottom").animate([{ transform: "translateY(110%)" }, { transform: "none" }], { duration: 420, delay: 380, easing: "cubic-bezier(.32,.72,0,1)", fill: "backwards" });
      el.animate([{ clipPath: s.clipFrom, opacity: 0.6 }, { clipPath: s.clipTo, opacity: 1 }], { duration: 620, easing: "cubic-bezier(.23,1,.32,1)" })
        .finished.then(() => { if (st === s) window.Map3DPaused = true; }).catch(() => {});
    } else window.Map3DPaused = true;
  }

  function close(instant) {
    const s = st;
    if (!s || s.closing) return;
    s.closing = true;
    window.Map3DPaused = false;
    document.documentElement.classList.remove("rack-open");
    if (instant || reduceMotion || !s.el.animate) { finish(); return; }
    s.introTarget = 0;
    s.el.animate([{ clipPath: s.clipTo, opacity: 1 }, { clipPath: s.clipFrom, opacity: 0.4 }], { duration: 420, easing: "cubic-bezier(.77,0,.175,1)", fill: "forwards" })
      .finished.then(finish).catch(finish);
  }
  function finish() {
    const s = st;
    if (!s) return;
    st = null;
    cancelAnimationFrame(s.raf);
    s.ro && s.ro.disconnect();
    document.removeEventListener("keydown", s.onKey);
    s.mats.forEach((m) => m.dispose());
    s.texs.forEach((t) => t.dispose());
    s.renderer.dispose();
    try { s.renderer.forceContextLoss(); } catch (_) {}
    s.el.remove();
    window.Map3DPaused = false;
    s.o.onClose && s.o.onClose();
  }

  // Kenara çekilme: ürün ayrıntısı açıkken raf ekranın yanında (geniş) ya da üstünde (dar) kalır
  function dock(on) {
    const s = st;
    if (!s) return;
    s.docked = !!on;
    s.el.classList.toggle("docked", s.docked);
    setTimeout(() => s.resize && s.resize(), 470);
    if (s.docked && s.inspTarget) s.setInspect(false);
  }
  function inspect(on) { if (st && st.setInspect) st.setInspect(on); }
  window.Rack3D = { open, close, dock, inspect, active: () => !!st, docked: () => !!(st && st.docked), focused: () => (st ? st.o.items[st.focus] : null) };
})();
