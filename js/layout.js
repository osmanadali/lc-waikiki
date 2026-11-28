// Mağaza yerleşimi — 2D plan, 3D sahne ve rota motoru aynı veriyi buradan okur.
// Koordinatlar: kat planı pikseli (0..400 x 0..270). 1 px = 0,1 m.
(() => {
  "use strict";
  const S = window.STORE;
  const W = (S.size && S.size.w) || 400, H = (S.size && S.size.h) || 270, M_PER_PX = 0.1;

  const zoneById = {};
  S.floors.forEach((f) => f.zones.forEach((z) => (zoneById[z.id] = { ...z, floor: f.id })));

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

  // Reyonun önündeki manken podyumu (yer varsa)
  const PODIUM_ZONES = new Set(["Z-KAD", "Z-ERK", "Z-COC", "Z-SPR"]);
  function podium(z) {
    if (!PODIUM_ZONES.has(z.id)) return null;
    const rs = shelfRects(z);
    if (!rs.length) return null;
    const lowest = Math.max(...rs.map((r) => r.y + r.h));
    const free = (z.y + z.h - lowest) * M_PER_PX;
    if (free <= 2) return null;
    const w = Math.min(z.w * M_PER_PX - 2, 4.2) / M_PER_PX;
    return { cx: z.x + z.w / 2, cy: lowest + (z.y + z.h - lowest) / 2, w, h: 12, lowest };
  }

  // Merdiven: zeminde doğu ucundan girilir, 1. katta batı ucundan çıkılır
  const st = S.floors[0].stairs;
  const STAIRS = {
    rect: { x: st.x - 25, y: st.y - 13, w: 60, h: 26 },
    bottom: { floor: 0, x: st.x + 42, y: st.y },
    top: { floor: 1, x: st.x - 32, y: st.y }
  };

  // Yürünemeyen alanlar (her kat için dikdörtgen listesi)
  function obstacles(fid) {
    const f = S.floors.find((x) => x.id === fid);
    const out = [];
    f.zones.forEach((z) => {
      if (z.service) {
        if (z.id === "Z-KAS") {
          const w = Math.min(z.w * M_PER_PX - 1.2, 4) / M_PER_PX;
          out.push({ x: z.x + z.w / 2 - w / 2 - 2, y: z.y + z.h / 2 + 4 - 5, w: w + 4, h: 10 });
        } else {
          out.push({ x: z.x + 3, y: z.y + 4, w: z.w - 6, h: z.h - 8 });
        }
        return;
      }
      shelfRects(z).forEach((r) => out.push({ x: r.x + 4, y: r.y + 5, w: r.w - 8, h: r.h - 10 }));
      const p = podium(z);
      if (p) out.push({ x: p.cx - p.w / 2, y: p.cy - p.h / 2, w: p.w, h: p.h });
    });
    out.push({ x: 0, y: 0, w: W, h: 9 });           // arka duvar + duvar üniteleri
    out.push({ x: 0, y: 0, w: 9, h: H });           // sol duvar + duvar üniteleri
    out.push(STAIRS.rect);                          // merdiven gövdesi / boşluğu
    return out;
  }

  // Konum noktaları (QR etiketleri): giriş, merdivenler, kasa ve her rafın önü
  function anchors() {
    const list = [];
    const ent = S.floors[0].entrance;
    list.push({ id: "GIRIS", floor: 0, x: ent.x, y: ent.y + 14, label: "Giriş" });
    list.push({ id: "MERDIVEN-0", floor: 0, x: STAIRS.bottom.x, y: STAIRS.bottom.y, label: "Merdiven (Zemin Kat)" });
    list.push({ id: "MERDIVEN-1", floor: 1, x: STAIRS.top.x, y: STAIRS.top.y, label: "Merdiven (1. Kat)" });
    Object.values(zoneById).forEach((z) => {
      if (z.id === "Z-KAS") list.push({ id: "KASA", floor: z.floor, x: z.x + z.w / 2, y: z.y + z.h + 6, label: "Kasa" });
      if (z.service) return;
      shelfRects(z).forEach((r) => list.push({
        id: r.id, floor: z.floor, x: r.x + r.w / 2, y: r.y + r.h + 3, label: `${z.name} · Raf ${r.id}`, zone: z.id
      }));
    });
    return list;
  }
  const ANCHORS = anchors();
  const anchorById = Object.fromEntries(ANCHORS.map((a) => [a.id, a]));

  // Bir rafın konumu ve ön yüzü (rota hedefi)
  function shelfSpot(zoneId, shelfId) {
    const z = zoneById[zoneId];
    const r = shelfRects(z).find((s) => s.id === shelfId);
    if (!r) return null;
    return { floor: z.floor, x: r.x + r.w / 2, y: r.y + r.h + 3, rect: r, zone: z };
  }

  // QR içeriğini konuma çevir: "https://…/index.html?at=K3", "LCY2:K3" veya "K3"
  function parseAnchor(text) {
    if (!text) return null;
    let id = String(text).trim();
    try {
      const u = new URL(id);
      id = u.searchParams.get("at") || id;
    } catch (_) {}
    id = id.replace(/^LCY2[:/]/i, "").toUpperCase();
    return anchorById[id] || null;
  }

  window.Layout = { W, H, M_PER_PX, zoneById, shelfRects, podium, obstacles, STAIRS, ANCHORS, anchorById, shelfSpot, parseAnchor };
})();
