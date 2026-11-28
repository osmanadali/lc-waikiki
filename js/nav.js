// Mağaza içi konum ve rota motoru.
//
// Konum kaynakları (web'de bugün çalışanlar):
//   1) QR noktası  — raf/reyon/girişteki QR okutulur → konum kesin (±1 m)
//   2) Haritada dokunma — kullanıcı kendini işaretler (±2 m)
//   3) Adım + pusula (PDR) — telefonun ivme ve yön sensörleriyle yürüyüş takibi.
//      Her adımda belirsizlik büyür; koridorlara oturtma (map-matching) ve
//      iki QR arasında otomatik kalibrasyon (adım boyu + pusula sapması) ile düzeltilir.
//   4) Demo yürüyüş — sensörü olmayan cihazda rotayı canlandırır.
//
// Rota: 0,5 m'lik ızgarada A* (8 yön) + görüş hattı yumuşatma. Raflardan, podyumlardan,
// kabinlerden ve duvarlardan kaçar. Kat değişimi merdiven üzerinden.
(() => {
  "use strict";
  const L = window.Layout;
  const CELL = 5;                                   // px (0,5 m)
  const GW = Math.ceil(L.W / CELL), GH = Math.ceil(L.H / CELL);
  const STEP_DEFAULT = 0.68;                        // m
  const LS_KEY = "reyonbul.nav.v1";

  // ------------------------------------------------------------------ Izgara
  const grids = {};
  function grid(fid) {
    if (grids[fid]) return grids[fid];
    const g = new Uint8Array(GW * GH);
    const mark = (r, infl) => {
      const x0 = Math.max(0, Math.floor((r.x - infl) / CELL)), x1 = Math.min(GW - 1, Math.floor((r.x + r.w + infl - 0.01) / CELL));
      const y0 = Math.max(0, Math.floor((r.y - infl) / CELL)), y1 = Math.min(GH - 1, Math.floor((r.y + r.h + infl - 0.01) / CELL));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[y * GW + x] = 1;
    };
    L.obstacles(fid).forEach((r) => mark(r, 2));    // 0,2 m güvenlik payı
    for (let x = 0; x < GW; x++) { g[x] = 1; g[(GH - 1) * GW + x] = 1; }
    for (let y = 0; y < GH; y++) { g[y * GW] = 1; g[y * GW + GW - 1] = 1; }
    return (grids[fid] = g);
  }
  const cellOf = (x, y) => [Math.min(GW - 1, Math.max(0, Math.floor(x / CELL))), Math.min(GH - 1, Math.max(0, Math.floor(y / CELL)))];
  const free = (fid, x, y) => { const [cx, cy] = cellOf(x, y); return !grid(fid)[cy * GW + cx]; };

  function nearestFree(fid, x, y) {
    const g = grid(fid);
    let [cx, cy] = cellOf(x, y);
    if (!g[cy * GW + cx]) return { x, y };
    for (let r = 1; r < 20; r++) {
      let best = null, bd = 1e9;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH || g[ny * GW + nx]) continue;
        const d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = { x: nx * CELL + CELL / 2, y: ny * CELL + CELL / 2 }; }
      }
      if (best) return best;
    }
    return { x, y };
  }

  // ------------------------------------------------------------------ A*
  function astar(fid, a, b) {
    const g = grid(fid);
    const A = nearestFree(fid, a.x, a.y), B = nearestFree(fid, b.x, b.y);
    const [sx, sy] = cellOf(A.x, A.y), [tx, ty] = cellOf(B.x, B.y);
    const N = GW * GH, start = sy * GW + sx, goal = ty * GW + tx;
    const gs = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const heap = [];                                   // ikili yığın [f, idx]
    const push = (f, i) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    const h = (i) => { const dx = Math.abs((i % GW) - tx), dy = Math.abs(((i / GW) | 0) - ty); return (dx + dy) + (Math.SQRT2 - 2) * Math.min(dx, dy); };
    gs[start] = 0; push(h(start), start);
    const D = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
    while (heap.length) {
      const [, cur] = pop();
      if (cur === goal) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const cx = cur % GW, cy = (cur / GW) | 0;
      for (const [dx, dy, c] of D) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        const ni = ny * GW + nx;
        if (g[ni] || closed[ni]) continue;
        if (dx && dy && (g[cy * GW + nx] || g[ny * GW + cx])) continue;   // köşe kesme yok
        const ng = gs[cur] + c;
        if (ng < gs[ni]) { gs[ni] = ng; came[ni] = cur; push(ng + h(ni), ni); }
      }
    }
    if (came[goal] === -1 && goal !== start) return [a, b];      // yol yok: düz çizgi
    const cells = [];
    for (let i = goal; i !== -1; i = came[i]) cells.push(i);
    cells.reverse();
    const pts = cells.map((i) => ({ x: (i % GW) * CELL + CELL / 2, y: ((i / GW) | 0) * CELL + CELL / 2 }));
    pts[0] = A; pts[pts.length - 1] = B;
    return smooth(fid, pts);
  }

  function lineFree(fid, p, q) {
    const d = Math.hypot(q.x - p.x, q.y - p.y), n = Math.ceil(d / (CELL / 2));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (!free(fid, p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t)) return false;
    }
    return true;
  }
  function smooth(fid, pts) {
    if (pts.length < 3) return pts;
    const out = [pts[0]];
    let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !lineFree(fid, pts[i], pts[j])) j--;
      out.push(pts[j]);
      i = j;
    }
    return out;
  }

  // Katlar arası rota → [{floor,x,y}, …]
  function route(from, to) {
    if (!from || !to) return [];
    const tag = (fid) => (p) => ({ floor: fid, x: p.x, y: p.y });
    if (from.floor === to.floor) return astar(from.floor, from, to).map(tag(from.floor));
    const up = to.floor > from.floor;
    const exitA = up ? L.STAIRS.bottom : L.STAIRS.top, entB = up ? L.STAIRS.top : L.STAIRS.bottom;
    return [...astar(from.floor, from, exitA).map(tag(from.floor)), ...astar(to.floor, entB, to).map(tag(to.floor))];
  }
  const segLen = (p, q) => (p.floor !== q.floor ? 8 : Math.hypot(q.x - p.x, q.y - p.y) * L.M_PER_PX);
  const pathLen = (pts) => pts.reduce((s, p, i) => (i ? s + segLen(pts[i - 1], p) : 0), 0);

  // ------------------------------------------------------------------ Durum
  const listeners = new Set();
  const st = {
    pos: null,           // {floor,x,y}
    heading: null,       // derece, harita "yukarı" = 0, saat yönü
    acc: null,           // m (belirsizlik yarıçapı)
    source: null,        // "qr" | "map" | "pdr" | "sim"
    target: null,        // {floor,x,y,label}
    path: [],
    remaining: 0,
    sensors: "off",      // off | on | denied | unsupported | nodata
    steps: 0,
    arrived: false,
    atStairs: false,
    cal: { stepLen: STEP_DEFAULT, headingOffset: 0 },
    pdrSinceAnchor: { dx: 0, dy: 0, n: 0, from: null },
    bleAt: 0,            // son beacon düzeltmesinin zamanı
    sim: null            // gerçekçi demoda: { truth, err, n, max }
  };
  try {
    const saved = JSON.parse(localStorage.getItem(LS_KEY) || "null");
    if (saved && saved.cal) st.cal = { ...st.cal, ...saved.cal };
    if (saved && saved.pos && Date.now() - saved.at < 15 * 60 * 1000) { st.pos = saved.pos; st.acc = 4; st.source = "pdr"; }
  } catch (_) {}
  const persist = () => { try { localStorage.setItem(LS_KEY, JSON.stringify({ cal: st.cal, pos: st.pos, at: Date.now() })); } catch (_) {} };

  let emitQueued = false;
  function emit() {
    if (emitQueued) return;
    emitQueued = true;
    requestAnimationFrame(() => { emitQueued = false; listeners.forEach((fn) => fn(st)); });
  }

  let lastRoute = 0, routeTimer = 0;
  function recompute(force) {
    const now = performance.now();
    if (!force && now - lastRoute < 250) {               // en çok saniyede 4 kez
      clearTimeout(routeTimer); routeTimer = setTimeout(() => recompute(true), 260);
      return;
    }
    lastRoute = now;
    const from = st.pos || entrance();
    st.path = st.target ? route(from, st.target) : [];
    st.remaining = pathLen(st.path);
    if (st.pos && st.target) {
      const wasArrived = st.arrived;
      const near = Math.max(1.6, Math.min(3, (st.acc || 1) * 0.9));   // belirsizlik büyükse varış yarıçapı da biraz büyür
      st.arrived = st.pos.floor === st.target.floor && Math.hypot(st.pos.x - st.target.x, st.pos.y - st.target.y) * L.M_PER_PX < near;
      if (st.arrived && !wasArrived) { buzz([60, 40, 120]); speak("Hedefe vardınız."); }
      const stairs = st.pos.floor === L.STAIRS.bottom.floor ? L.STAIRS.bottom : L.STAIRS.top;
      st.atStairs = st.target.floor !== st.pos.floor && Math.hypot(st.pos.x - stairs.x, st.pos.y - stairs.y) * L.M_PER_PX < 2.5;
    }
    emit();
  }
  function entrance() { const a = L.anchorById.GIRIS; return { floor: a.floor, x: a.x, y: a.y }; }

  // ------------------------------------------------------------------ Talimatlar
  function instruction() {
    const p = st.path;
    if (!st.target) return { icon: "dot", text: "Bir ürün seçin", sub: "" };
    if (st.arrived) return { icon: "flag", text: "Vardınız", sub: st.target.label };
    if (p.length < 2) return { icon: "up", text: "Hedef çok yakın", sub: "" };
    const meters = Math.round(st.remaining);
    const eta = Math.max(5, Math.round(st.remaining / 1.1));
    const sub = `${meters} m · ~${eta < 60 ? eta + " sn" : Math.round(eta / 60) + " dk"}`;
    if (st.atStairs) return { icon: "stairs", text: st.target.floor > st.pos.floor ? "Merdivenle yukarı çıkın" : "Merdivenle aşağı inin", sub };
    // İlk anlamlı dönüş
    let acc = segLen(p[0], p[1]);
    for (let i = 1; i < p.length - 1; i++) {
      const a = p[i - 1], b = p[i], c = p[i + 1];
      if (b.floor !== c.floor || a.floor !== b.floor) {
        return { icon: "stairs", text: `${Math.round(acc)} m sonra merdiven`, sub };
      }
      const v1x = b.x - a.x, v1y = b.y - a.y, v2x = c.x - b.x, v2y = c.y - b.y;
      const ang = Math.atan2(v1x * v2y - v1y * v2x, v1x * v2x + v1y * v2y) * 180 / Math.PI;
      if (Math.abs(ang) > 28) {
        const dir = ang > 0 ? "sağa" : "sola";
        const d = Math.max(1, Math.round(acc));
        return { icon: ang > 0 ? "right" : "left", text: d <= 2 ? `Şimdi ${dir} dönün` : `${d} m sonra ${dir} dönün`, sub, turnIn: d };
      }
      acc += segLen(b, c);
    }
    return { icon: "up", text: `${Math.round(acc)} m düz ilerleyin`, sub };
  }

  // ------------------------------------------------------------------ Ses / titreşim
  let voice = false, lastSpoken = "";
  function speak(text) {
    if (!voice || !("speechSynthesis" in window) || text === lastSpoken) return;
    lastSpoken = text;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "tr-TR"; u.rate = 1.05;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (_) {}
  }
  const buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch (_) {} };

  // ------------------------------------------------------------------ Konum ayarlama
  function setPosition(p, source = "map") {
    const fp = nearestFree(p.floor, p.x, p.y);
    const pos = { floor: p.floor, x: fp.x, y: fp.y };
    // İki QR noktası arasında yürüdüysek: adım boyu ve pusula sapmasını kalibre et
    if (source === "qr" && st.pdrSinceAnchor.from && st.pdrSinceAnchor.n >= 8 && st.pdrSinceAnchor.from.floor === pos.floor) {
      const tx = pos.x - st.pdrSinceAnchor.from.x, ty = pos.y - st.pdrSinceAnchor.from.y;
      const ex = st.pdrSinceAnchor.dx, ey = st.pdrSinceAnchor.dy;
      const tl = Math.hypot(tx, ty), el = Math.hypot(ex, ey);
      if (tl > 50 && el > 30) {
        const scale = Math.min(1.35, Math.max(0.7, tl / el));
        let dAng = (Math.atan2(tx, -ty) - Math.atan2(ex, -ey)) * 180 / Math.PI;
        dAng = ((dAng + 540) % 360) - 180;
        st.cal.stepLen = Math.min(0.95, Math.max(0.45, st.cal.stepLen * (0.5 + 0.5 * scale)));
        if (Math.abs(dAng) < 60) st.cal.headingOffset = ((st.cal.headingOffset + dAng * 0.6) + 540) % 360 - 180;
      }
    }
    st.pos = pos;
    st.source = source;
    st.acc = source === "qr" ? 1 : source === "sim" ? 0.5 : source === "assumed" ? 5 : 2;
    st.pdrSinceAnchor = { dx: 0, dy: 0, n: 0, from: source === "qr" ? { ...pos } : null };
    st.arrived = false;
    persist();
    buzz(30);
    recompute(true);
  }
  function setAnchor(anchor) { setPosition(anchor, "qr"); }
  function setTarget(t) { st.target = t; st.arrived = false; lastSpoken = ""; recompute(true); }
  function changeFloor(fid) {
    const p = fid === L.STAIRS.top.floor ? L.STAIRS.top : L.STAIRS.bottom;
    st.pos = { floor: fid, x: p.x, y: p.y };
    st.acc = 1.5; st.source = st.source === "sim" ? "sim" : "pdr";
    st.atStairs = false;
    st.pdrSinceAnchor = { dx: 0, dy: 0, n: 0, from: null };
    persist();
    recompute(true);
  }

  // ------------------------------------------------------------------ Mutlak konum düzeltmesi (beacon / Wi-Fi)
  // Adım sayarın biriken hatasını, ölçümün güvenine göre ağırlıklı olarak düzeltir (1 boyutlu Kalman kazancı).
  let floorVotes = 0;
  function fix(p, accM, source = "ble") {
    st.bleAt = Date.now();
    if (!st.pos || st.source === "assumed" || st.source == null) {
      const fp = nearestFree(p.floor, p.x, p.y);
      st.pos = { floor: p.floor, x: fp.x, y: fp.y }; st.acc = accM; st.source = source;
      floorVotes = 0; persist(); recompute(true); return;
    }
    if (p.floor !== st.pos.floor) {                 // kat değişimi: üst üste 3 ölçüm aynı şeyi söylemeli
      if (++floorVotes >= 3) { floorVotes = 0; const fp = nearestFree(p.floor, p.x, p.y); st.pos = { floor: p.floor, x: fp.x, y: fp.y }; st.acc = accM; st.atStairs = false; recompute(true); }
      return;
    }
    floorVotes = 0;
    if (st.source === "qr" && st.pdrSinceAnchor.n < 6) return;   // taze QR daha güvenilir
    const a = st.acc || 3, k = (a * a) / (a * a + accM * accM);
    const tx = st.pos.x + (p.x - st.pos.x) * k, ty = st.pos.y + (p.y - st.pos.y) * k;
    const fp = free(st.pos.floor, tx, ty) ? { x: tx, y: ty } : nearestFree(st.pos.floor, tx, ty);
    st.pos = { floor: st.pos.floor, x: fp.x, y: fp.y };
    st.acc = Math.max(0.8, Math.sqrt((a * a * accM * accM) / (a * a + accM * accM)) + 0.15);
    if (st.source !== "sim") st.source = source;
    recompute();
  }

  // ------------------------------------------------------------------ Adım + pusula (PDR)
  let rawHeading = null;
  const north = () => (window.STORE.northDeg || 0);
  function onOrientation(e) {
    if (e.type === "deviceorientation" && e.absolute !== true && typeof e.webkitCompassHeading !== "number" && "ondeviceorientationabsolute" in window) return;
    let h = null;
    if (typeof e.webkitCompassHeading === "number") h = e.webkitCompassHeading;         // iOS
    else if (e.absolute && typeof e.alpha === "number") h = 360 - e.alpha;              // Android
    if (h == null) return;
    gotHeading = true;
    // Ekran yönü (yatay tutuş) düzeltmesi
    const so = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    h = (h + so + 360) % 360;
    // Dairesel alçak geçiren filtre
    if (rawHeading == null) rawHeading = h;
    else {
      let d = ((h - rawHeading + 540) % 360) - 180;
      rawHeading = (rawHeading + d * 0.2 + 360) % 360;
    }
    st.heading = (rawHeading - north() + st.cal.headingOffset + 360) % 360;
    emit();
  }

  // Adım algılama: yerçekimli ivme büyüklüğünde tepe noktası
  let lp = 9.81, lastStep = 0, above = false, peak = 0;
  function onMotion(e) {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x == null) return;
    gotMotion = true;
    const m = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
    lp = lp * 0.75 + m * 0.25;
    const t = performance.now();
    if (lp > 10.9) { above = true; peak = Math.max(peak, lp); }
    else if (above && lp < 10.1) {
      above = false;
      if (t - lastStep > 280) {                         // insan en fazla ~3,5 adım/sn atar
        lastStep = t;
        step(Math.min(1.2, Math.max(0.85, 0.85 + (peak - 11) * 0.06)));   // sert adım = biraz daha uzun
      }
      peak = 0;
    }
  }

  function step(lenFactor = 1) {
    if (!st.pos || st.heading == null) return;
    const len = st.cal.stepLen * lenFactor / L.M_PER_PX;            // px
    const rad = st.heading * Math.PI / 180;
    const dx = Math.sin(rad) * len, dy = -Math.cos(rad) * len;
    move(dx, dy);
    st.steps++;
    st.pdrSinceAnchor.dx += dx; st.pdrSinceAnchor.dy += dy; st.pdrSinceAnchor.n++;
    st.acc = Math.min(8, (st.acc || 2) + 0.07);
    st.source = Date.now() - st.bleAt < 4000 ? "ble" : "pdr";
    if (st.steps % 10 === 0) persist();
    recompute();
  }

  // Koridora oturtma: engelin içine düşen adımı kaydır, rotaya yakınsa hafifçe çek
  function move(dx, dy) {
    const p = st.pos, f = p.floor;
    const cand = [[dx, dy], [dx, 0], [0, dy], [dx * 0.5, dy * 0.5]];
    let np = null;
    for (const [mx, my] of cand) {
      const nx = Math.min(L.W - 6, Math.max(6, p.x + mx)), ny = Math.min(L.H - 6, Math.max(6, p.y + my));
      if (free(f, nx, ny)) { np = { x: nx, y: ny }; break; }
    }
    if (!np) return;
    const near = nearestOnPath(np, f);
    if (near && near.d < 15) { np.x += (near.x - np.x) * 0.18; np.y += (near.y - np.y) * 0.18; }
    st.pos = { floor: f, x: np.x, y: np.y };
  }
  function nearestOnPath(q, f) {
    let best = null;
    for (let i = 1; i < st.path.length; i++) {
      const a = st.path[i - 1], b = st.path[i];
      if (a.floor !== f || b.floor !== f) continue;
      const vx = b.x - a.x, vy = b.y - a.y, L2 = vx * vx + vy * vy || 1;
      const t = Math.max(0, Math.min(1, ((q.x - a.x) * vx + (q.y - a.y) * vy) / L2));
      const x = a.x + vx * t, y = a.y + vy * t, d = Math.hypot(q.x - x, q.y - y);
      if (!best || d < best.d) best = { x, y, d };
    }
    return best;
  }

  let gotMotion = false, gotHeading = false, watchdog = 0;
  async function startSensors() {
    if (st.sensors === "on") return st.sensors;
    if (!("DeviceMotionEvent" in window) || !("DeviceOrientationEvent" in window)) { st.sensors = "unsupported"; emit(); return st.sensors; }
    // iOS 13+: izin, kullanıcının dokunuşuyla istenmeli. Yalnızca açık "denied" yanıtında vazgeç;
    // diğer hatalarda dinlemeye başla, veri gelmezse aşağıdaki bekçi haber verir.
    const ask = async (C) => {
      if (typeof C.requestPermission !== "function") return "granted";
      try { return await C.requestPermission(); } catch (_) { return "unknown"; }
    };
    const r1 = await ask(DeviceMotionEvent), r2 = await ask(DeviceOrientationEvent);
    if (r1 === "denied" || r2 === "denied") { st.sensors = "denied"; emit(); return st.sensors; }
    gotMotion = gotHeading = false;
    window.addEventListener("devicemotion", onMotion, { passive: true });
    if ("ondeviceorientationabsolute" in window) window.addEventListener("deviceorientationabsolute", onOrientation, { passive: true });
    window.addEventListener("deviceorientation", onOrientation, { passive: true });
    st.sensors = "on";
    clearTimeout(watchdog);
    watchdog = setTimeout(() => {
      if (!gotMotion || !gotHeading) { stopSensors(); st.sensors = "nodata"; emit(); }
    }, 4000);
    emit();
    return st.sensors;
  }
  function stopSensors() {
    window.removeEventListener("devicemotion", onMotion);
    window.removeEventListener("deviceorientationabsolute", onOrientation);
    window.removeEventListener("deviceorientation", onOrientation);
    if (st.sensors === "on") st.sensors = "off";
  }

  // ------------------------------------------------------------------ Demo yürüyüş
  let simTimer = 0;
  function simulate(on = true, mode = "smooth") {
    clearInterval(simTimer);
    simTimer = 0;
    if (!on) { st.sim = null; emit(); return; }
    if (!st.target) return;
    if (mode === "beacon" && window.Beacons) return simulateBeacon();
    if (!st.pos) setPosition(entrance(), "sim");
    st.source = "sim";
    const SPEED = 1.25 / L.M_PER_PX;                       // px/sn
    let last = performance.now();
    simTimer = setInterval(() => {
      const now = performance.now(), dt = Math.min(0.2, (now - last) / 1000);
      last = now;
      if (st.arrived || st.path.length < 2) { simulate(false); return; }
      if (st.atStairs) { setTimeout(() => changeFloor(st.target.floor), 600); st.atStairs = false; return; }
      const a = st.path[0], b = st.path[1];
      if (a.floor !== b.floor) { changeFloor(b.floor); return; }
      let dx = b.x - st.pos.x, dy = b.y - st.pos.y, d = Math.hypot(dx, dy);
      if (d < 0.5 && st.path.length > 2) { const c = st.path[2]; dx = c.x - b.x; dy = c.y - b.y; d = Math.hypot(dx, dy); }
      const stepPx = Math.min(d, SPEED * dt);
      const want = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
      st.heading = st.heading == null ? want : (st.heading + (((want - st.heading + 540) % 360) - 180) * 0.35 + 360) % 360;
      if (d > 0.01) st.pos = { floor: st.pos.floor, x: st.pos.x + dx / d * stepPx, y: st.pos.y + dy / d * stepPx };
      st.acc = 0.5;
      recompute();
    }, 50);
    emit();
  }
  // Gerçekçi demo: görünmeyen "gerçek" yürüyüşçü rotada yürür; uygulama yalnızca
  // gürültülü adım (±%10 boy, ±7° pusula + sabit sapma) ve gürültülü beacon ölçümü görür.
  function simulateBeacon() {
    const B = window.Beacons;
    B.reset();
    const start = st.pos && st.source !== "assumed" ? { ...st.pos } : entrance();
    const truth = { ...start };
    const path = route(truth, st.target);
    let seg = 1, stepAcc = 0, scanAcc = 0.9, tail = 0;
    const bias = (Math.random() - 0.5) * 10;               // pusula sabit sapması (derece)
    st.sim = { truth, err: 0, n: 0, max: 0 };
    if (!st.pos) { st.pos = { ...start }; st.acc = 4; }
    st.source = "sim";
    st.heading = null;
    const SPEED = 1.2 / L.M_PER_PX;
    let last = performance.now();
    const g = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    simTimer = setInterval(() => {
      const now = performance.now(), dt = Math.min(0.2, (now - last) / 1000);
      last = now;
      // 1) gerçek yürüyüşçü
      let walked = 0;
      if (seg < path.length) {
        let left = SPEED * dt;
        while (left > 0 && seg < path.length) {
          const b = path[seg];
          if (b.floor !== truth.floor) { truth.floor = b.floor; truth.x = b.x; truth.y = b.y; seg++; changeFloor(b.floor); continue; }   // merdiven (barometre ile algılanır)
          const dx = b.x - truth.x, dy = b.y - truth.y, d = Math.hypot(dx, dy);
          if (d <= left) { truth.x = b.x; truth.y = b.y; left -= d; walked += d; seg++; }
          else { truth.x += dx / d * left; truth.y += dy / d * left; walked += left; truth.hd = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360; left = 0; }
        }
      } else tail += dt;
      // 2) adım algılama (gürültülü)
      stepAcc += walked * L.M_PER_PX;
      const stepM = 0.68;
      while (stepAcc >= stepM) {
        stepAcc -= stepM;
        if (truth.hd != null) st.heading = (truth.hd + bias + g() * 7 + 360) % 360;
        step((stepM / st.cal.stepLen) * (1 + g() * 0.1));
        st.source = "sim";
      }
      // 3) saniyede bir beacon taraması
      scanAcc += dt;
      if (scanAcc >= 1) { scanAcc = 0; B.feed(B.scanAt(truth)); st.source = "sim"; }
      // 4) hata istatistiği
      if (st.pos && st.pos.floor === truth.floor) {
        const e = Math.hypot(st.pos.x - truth.x, st.pos.y - truth.y) * L.M_PER_PX;
        st.sim.err += e; st.sim.n++; st.sim.max = Math.max(st.sim.max, e); st.sim.now = e;
      }
      if (seg >= path.length && (st.arrived || tail > 1.5)) {
        if (!st.arrived) { st.pos = { ...truth }; recompute(true); }   // kullanıcı rafa ulaştı
        clearInterval(simTimer); simTimer = 0; emit();
        return;
      }
      emit();
    }, 50);
    emit();
  }
  const simulating = () => !!simTimer;

  // ------------------------------------------------------------------ Barometre (native uygulama)
  // reyonbul:pressure {hPa, relAltM, reset}: ~3,5 m yükseklik farkı = bir kat. Fark ±2,5 m'yi
  // 2 sn boyunca aşarsa kat değiştirilir ve yeni kat referans alınır.
  let baroRef = null, baroSince = 0;
  window.addEventListener("reyonbul:pressure", (e) => {
    const d = e.detail || {};
    if (typeof d.relAltM !== "number") return;
    if (d.reset || baroRef == null) { baroRef = d.relAltM; baroSince = 0; return; }
    if (!st.pos) { baroRef = d.relAltM; return; }
    const diff = d.relAltM - baroRef;
    if (Math.abs(diff) < 2.5) { baroSince = 0; return; }
    const now = Date.now();
    if (!baroSince) { baroSince = now; return; }
    if (now - baroSince < 2000) return;
    const floors = window.STORE.floors.map((f) => f.id);
    const next = st.pos.floor + (diff > 0 ? 1 : -1);
    baroSince = 0; baroRef = d.relAltM;
    if (floors.includes(next)) { changeFloor(next); speak(next > 0 ? "Üst kata çıktınız." : "Zemin kata indiniz."); }
  });

  window.Nav = {
    state: st,
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    route, pathLen, instruction, setPosition, setAnchor, setTarget, changeFloor, fix,
    startSensors, stopSensors, simulate, simulating,
    setVoice(v) { voice = v; lastSpoken = ""; if (v) speak(instruction().text); },
    voice: () => voice,
    speak, entrance, free,
    clearPosition() { st.pos = null; st.acc = null; st.source = null; persist(); recompute(true); }
  };
})();
