// 3D mağaza görünümü (three.js r147, vendor/ altında yerel kopya — internetsiz de çalışır).
// 2D kat planındaki koordinatlar (0..400 x 0..270) 3D'de 1/10 ölçekle kullanılır.
(() => {
  "use strict";
  if (!window.THREE) return;
  const T = window.THREE;

  const SCALE = 0.1, CX = 200, CZ = 135;
  const FLOOR_H = 7;           // katlar arası yükseklik
  const SHELF_H = 1.6;         // raf yüksekliği
  const CORR_X = 200;          // ana koridor (2D x)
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

  /**
   * opts: { store, zoneById, shelfRects(zone), target: { zone, shelf } }
   */
  function show(el, opts) {
    hide();
    const { store, zoneById, shelfRects, target } = opts;
    const tz = zoneById[target.zone];
    const tf = tz.floor;

    const width = el.clientWidth || 340;
    const height = Math.round(Math.min(Math.max(width * 0.95, 300), 520));
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputEncoding = T.sRGBEncoding;
    el.innerHTML = "";
    el.appendChild(renderer.domElement);

    const scene = new T.Scene();
    const bg = getComputedStyle(el).backgroundColor || "#f4f6fa";
    scene.background = new T.Color(bg);
    const dark = scene.background.getHSL({}).l < 0.3;

    scene.add(new T.HemisphereLight(0xffffff, dark ? 0x223040 : 0xb8c2d0, dark ? 0.75 : 0.9));
    const sun = new T.DirectionalLight(0xffffff, 0.7);
    sun.position.set(-15, 40, 25);
    scene.add(sun);

    const animated = [];
    let targetShelfPos = null;

    store.floors.forEach((f) => {
      const active = f.id === tf;
      // Hedef kattan yüksekteki katlar görüşü kapatmasın diye çok saydam
      const op = active ? 1 : (f.id > tf ? 0.12 : 0.35);
      const g = new T.Group();
      g.position.y = Y(f.id);
      scene.add(g);

      // Hedefin üstündeki katlar: yalnızca ince dış çizgi (görüşü kapatmasın)
      if (f.id > tf) {
        const outline = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(40, 0.4, 27)),
          new T.LineBasicMaterial({ color: dark ? 0x5a6a80 : 0x9aa5b1, transparent: true, opacity: 0.35 }));
        outline.position.y = -0.2;
        g.add(outline);
        return;
      }

      const slab = box(40, 0.4, 27, mat(dark ? 0x2a3442 : 0xe9edf3, op));
      slab.position.set(0, -0.2, 0);
      g.add(slab);
      const edges = new T.LineSegments(new T.EdgesGeometry(slab.geometry),
        new T.LineBasicMaterial({ color: dark ? 0x5a6a80 : 0x9aa5b1, transparent: true, opacity: active ? 0.9 : 0.4 }));
      edges.position.copy(slab.position);
      g.add(edges);

      if (active) {
      const floorTag = label(f.name, { size: 1.1, bg: active ? "#1f3a93" : "rgba(120,130,150,0.85)", color: "#fff", opacity: active ? 1 : 0.7 });
      floorTag.position.set(-19.5, 0.8, -12.5);
      floorTag.center.set(0, 0.5);
      g.add(floorTag);
      }

      f.zones.forEach((z) => {
        const isT = z.id === target.zone;
        const zc = new T.Color(z.color);
        const w = z.w * SCALE, d = z.h * SCALE;
        const cx = X(z.x + z.w / 2), cz = Z(z.y + z.h / 2);

        const pad = box(w, 0.06, d, mat(zc, active ? (isT ? 0.55 : 0.32) : op * 0.6));
        pad.position.set(cx, 0.03, cz);
        g.add(pad);

        if (z.service) {
          const hgt = z.id === "Z-DEN" ? 2.4 : 1.1;
          const b = box(w * 0.85, hgt, d * 0.7, mat(0xaab3bf, op));
          b.position.set(cx, hgt / 2, cz);
          g.add(b);
        } else {
          shelfRects(z).forEach((r) => {
            const hit = isT && r.id === target.shelf;
            const sw = r.w * SCALE * 0.92, sd = r.h * SCALE * 0.7;
            const m = hit
              ? mat(HL, 1, { emissive: HL, emissiveIntensity: 0.45 })
              : mat(zc.clone().lerp(new T.Color(0xffffff), dark ? 0.1 : 0.35), op);
            const s = box(sw, SHELF_H, sd, m);
            const px = X(r.x + r.w / 2), pz = Z(r.y + r.h / 2);
            s.position.set(px, SHELF_H / 2, pz);
            g.add(s);
            if (active) {
              const id = label(r.id, { size: 0.55, bg: hit ? "#ff3b6b" : "rgba(255,255,255,0.85)", color: hit ? "#fff" : "#445" });
              id.position.set(px, SHELF_H + 0.35, pz);
              g.add(id);
            }
            if (hit) {
              targetShelfPos = new T.Vector3(px, Y(f.id), pz);
              targetShelfPos.front = Z(r.y + r.h) + 0.25;
              targetShelfPos.cx = px;
              animated.push((t) => { m.emissiveIntensity = 0.3 + 0.35 * (0.5 + 0.5 * Math.sin(t * 4)); });
            }
          });
        }
        if (active) {
          const zl = label(z.name, { size: 0.8 });
          zl.position.set(cx, (z.service ? 2.9 : SHELF_H + 1.3), Z(z.y) + 0.6);
          g.add(zl);
        }
      });

      if (f.entrance) {
        const ex = X(f.entrance.x), ez = 13.5;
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
    const stairMat = mat(dark ? 0x7d8899 : 0xc3cad4, tf === 0 ? 1 : 0.9);
    for (let i = 0; i < steps; i++) {
      const sh = (FLOOR_H / steps);
      const s = box((sx0 - sx1) / steps, sh * (i + 1), 2.6, stairMat);
      s.position.set(sx0 - (i + 0.5) * (sx0 - sx1) / steps, sh * (i + 1) / 2, sz);
      scene.add(s);
    }
    const stl = label("🪜 Merdiven", { size: 0.7 });
    stl.position.set(X(st.x), 2.2, sz + 2);
    scene.add(stl);

    // Rota
    const pts = [];
    const lift = 0.15;
    const ent = store.floors[0].entrance;
    const v = (x, y, z) => new T.Vector3(x, y + lift, z);
    if (targetShelfPos) {
      const cx = X(CORR_X);
      const fz = targetShelfPos.front;
      if (tf === 0) {
        pts.push(v(X(ent.x), 0, 13.2), v(X(ent.x), 0, Z(ent.y)), v(cx, 0, Z(ent.y)), v(cx, 0, fz), v(targetShelfPos.cx, 0, fz));
      } else {
        const fy = Y(tf);
        pts.push(
          v(X(ent.x), 0, 13.2), v(X(ent.x), 0, Z(ent.y)), v(sx0 + 0.6, 0, Z(ent.y)), v(sx0 + 0.6, 0, sz),
          v(sx0, 0, sz), v(sx1, fy, sz), v(cx, fy, sz), v(cx, fy, fz), v(targetShelfPos.cx, fy, fz)
        );
      }
    }
    if (pts.length > 1) {
      const path = new T.CurvePath();
      for (let i = 0; i < pts.length - 1; i++) path.add(new T.LineCurve3(pts[i], pts[i + 1]));
      const tube = new T.Mesh(new T.TubeGeometry(path, 240, 0.12, 8, false),
        new T.MeshBasicMaterial({ color: HL, transparent: true, opacity: 0.55 }));
      scene.add(tube);
      const dotGeo = new T.SphereGeometry(0.26, 16, 12);
      const dotMat = new T.MeshBasicMaterial({ color: HL });
      const N = 7;
      const len = path.getLength();
      for (let i = 0; i < N; i++) {
        const d = new T.Mesh(dotGeo, dotMat);
        scene.add(d);
        animated.push((t) => {
          const u = ((t * 6) / len + i / N) % 1;
          d.position.copy(path.getPointAt(u));
        });
      }
    }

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
      base.y += SHELF_H + 1.4;
      pin.position.copy(base);
      scene.add(pin);
      const ring = new T.Mesh(new T.RingGeometry(0.9, 1.15, 40),
        new T.MeshBasicMaterial({ color: HL, transparent: true, side: T.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(targetShelfPos.x, targetShelfPos.y + 0.08, targetShelfPos.front + 0.3);
      scene.add(ring);
      animated.push((t) => {
        pin.position.y = base.y + Math.abs(Math.sin(t * 3)) * 0.7;
        pin.rotation.y = t * 1.5;
        const s = 1 + ((t * 0.9) % 1) * 1.6;
        ring.scale.set(s, s, s);
        ring.material.opacity = 1 - ((t * 0.9) % 1);
      });
    }

    // Kamera
    const camera = new T.PerspectiveCamera(42, width / height, 0.1, 400);
    const focusY = Y(tf);
    const look = new T.Vector3(0, focusY, 1);
    camera.position.set(-5, focusY + 25, 28);
    const controls = new T.OrbitControls(camera, renderer.domElement);
    controls.target.copy(look);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.minDistance = 8;
    controls.maxDistance = 80;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.6;
    const stopAuto = () => { controls.autoRotate = false; };
    renderer.domElement.addEventListener("pointerdown", stopAuto);
    renderer.domElement.addEventListener("wheel", stopAuto, { passive: true });
    controls.update();

    // Animasyonlu kamera geçişi
    let fly = null;
    function flyTo(pos, tgt, dur = 0.9) {
      fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: tgt, start: clock.getElapsedTime(), dur };
      controls.autoRotate = false;
    }

    const clock = new T.Clock();
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const t = clock.getElapsedTime();
      if (fly) {
        let k = Math.min((t - fly.start) / fly.dur, 1);
        k = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        camera.position.lerpVectors(fly.p0, fly.p1, k);
        controls.target.lerpVectors(fly.t0, fly.t1, k);
        if (k >= 1) fly = null;
      }
      animated.forEach((fn) => fn(t));
      controls.update();
      renderer.render(scene, camera);
    };
    loop();

    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      if (!w) return;
      const h = Math.round(Math.min(Math.max(w * 0.95, 300), 520));
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    });
    ro.observe(el);

    ctx = {
      renderer, scene, controls, ro, raf: () => raf,
      focusShelf() {
        if (!targetShelfPos) return;
        const tgt = new T.Vector3(targetShelfPos.x, targetShelfPos.y + 0.8, targetShelfPos.z);
        flyTo(new T.Vector3(tgt.x - 3, tgt.y + 7, tgt.z + 10), tgt);
      },
      overview() {
        flyTo(new T.Vector3(-5, focusY + 25, 28), look.clone());
      },
      cancel() { cancelAnimationFrame(raf); }
    };
  }

  function hide() {
    if (!ctx) return;
    ctx.cancel();
    ctx.ro.disconnect();
    ctx.controls.dispose();
    ctx.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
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
    overview: () => ctx && ctx.overview()
  };
})();
