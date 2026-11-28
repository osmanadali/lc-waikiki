// Ortak ürün kataloğu: renkler, kıyafet tipleri ve siluetler.
// Aynı siluetler hem 3D modellerde (models3d.js) hem uygulamadaki ürün görsellerinde (SVG) kullanılır.
(() => {
  "use strict";

  const COLORS = {
    "Beyaz": 0xf2f2ee, "Siyah": 0x22242a, "Gri": 0x8d939c, "Antrasit": 0x3f444c,
    "Lacivert": 0x1f2d55, "Mavi": 0x4f86c6, "Açık Mavi": 0x9cc3e4, "Koyu Mavi": 0x2c4a77,
    "Bej": 0xd9c7a7, "Camel": 0xb98a55, "Kahve": 0x6b4a33, "Haki": 0x7c7a52,
    "Pembe": 0xf2a7bf, "Sarı": 0xf3d36b, "Mint": 0xa8dcc8, "Kırmızı": 0xc8423d, "Yeşil": 0x4f8a5b,
    "Bordo": 0x7a2433, "Ekru": 0xefe8d8, "Mürdüm": 0x5e2b4f, "İndigo": 0x2e3f6e, "Karışık": 0xc9b8a6
  };
  const PALETTES = {
    "Z-KAD": [0xf2f2ee, 0xd9c7a7, 0xe9b9c2, 0x1f2d55, 0xb98a55, 0x9cc3e4, 0x22242a, 0xc8423d],
    "Z-ERK": [0x1f2d55, 0x8d939c, 0x3f444c, 0x7c7a52, 0xf2f2ee, 0x4f86c6, 0x22242a, 0x6b4a33],
    "Z-COC": [0xf2a7bf, 0x6fc3e8, 0xf3d36b, 0x7fc97f, 0xff8a5b, 0x8d939c, 0xb59cf0],
    "Z-BEB": [0xf6f1e4, 0xf9d9e3, 0xd6ecf7, 0xfbeeb8, 0xd8f0dc],
    "Z-AYK": [0xf2f2ee, 0x22242a, 0x6b4a33, 0xb98a55, 0x8d939c],
    "Z-AKS": [0x22242a, 0x6b4a33, 0xd9c7a7, 0xc8423d, 0x8d939c],
    "Z-EV":  [0xf2f2ee, 0xa8dcc8, 0x8d939c, 0xd9c7a7, 0xf3d36b],
    "Z-ICG": [0xf6e3ec, 0xf2f2ee, 0xa8dcc8, 0xd9c7a7, 0xe9b9c2],
    "Z-FRS": [0xf3d36b, 0x8d939c, 0xf2f2ee, 0xc8423d, 0x4f86c6],
    "Z-SPR": [0x22242a, 0xc8423d, 0xf2f2ee, 0x4f86c6, 0x8d939c]
  };
  const colorOf = (name) => COLORS[name] ?? 0x8d939c;
  const hex = (n) => "#" + n.toString(16).padStart(6, "0");

  // Ürün adından kıyafet tipi (LCW ürün adlarındaki Türkçe anahtar kelimeler)
  function typeOf(name = "", cat = "") {
    const n = name.toLocaleLowerCase("tr");
    const kid = cat === "Çocuk" || cat === "Bebek";
    if (/uyku tulumu|tulum|zıbın/.test(n)) return "onesie";
    if (/topuklu|babet|sneaker|\bbot\b|ayakkabı|loafer|sandalet|terlik|çizme|patik|makosen/.test(n)) return /\bbot\b|çizme/.test(n) ? "boot" : "shoe";
    if (/çanta|valiz/.test(n)) return "bag";
    if (/havlu|nevresim|\bbere\b|\bkemer\b/.test(n)) return "fold";
    if (/elbise/.test(n)) return "dress";
    if (/kaban|mont|ceket/.test(n)) return kid ? "kidsCoat" : "coat";
    if (/jean|pantolon|tayt|jogger|eşofman altı/.test(n)) return "pants";
    if (/eşofman|takım/.test(n)) return kid ? "kidsSet" : "sweater";
    if (/gömlek|tunik/.test(n)) return "shirt";
    if (/kazak|sweatshirt|hırka|pijama|triko/.test(n)) return kid ? "kidsSet" : "sweater";
    if (/tişört|body|polo|atlet/.test(n)) return kid ? "kidsTee" : "tee";
    return kid ? "kidsTee" : "tee";
  }

  // "LCW VISION Kruvaze Yaka Kaban" → { brand: "LCW VISION", title: "Kruvaze Yaka Kaban" }
  function splitName(name = "") {
    const t = name.split(" ");
    let i = 0;
    while (i < t.length - 1 && /^[A-ZÇĞİÖŞÜ]{2,}$/.test(t[i])) i++;
    return i ? { brand: t.slice(0, i).join(" "), title: t.slice(i).join(" ") } : { brand: "", title: name };
  }

  // Yarım siluetler (sağ yarı, metre; üst orta = 0,0, aşağı negatif)
  const SIL = {
    tee:     [[0, -0.07], [0.08, 0], [0.17, -0.03], [0.30, -0.17], [0.24, -0.25], [0.18, -0.20], [0.19, -0.66], [0, -0.67]],
    shirt:   [[0, -0.09], [0.06, 0], [0.18, -0.03], [0.27, -0.30], [0.31, -0.62], [0.25, -0.63], [0.20, -0.28], [0.20, -0.74], [0, -0.78]],
    sweater: [[0, -0.07], [0.09, 0], [0.21, -0.04], [0.31, -0.30], [0.34, -0.60], [0.27, -0.62], [0.22, -0.30], [0.22, -0.62], [0, -0.63]],
    coat:    [[0, -0.14], [0.09, 0], [0.23, -0.04], [0.32, -0.30], [0.35, -0.82], [0.27, -0.83], [0.24, -0.35], [0.26, -1.00], [0, -1.00]],
    dress:   [[0, -0.10], [0.07, 0], [0.14, -0.03], [0.20, -0.12], [0.15, -0.17], [0.14, -0.36], [0.31, -1.05], [0, -1.08]],
    pants:   [[0, 0], [0.20, 0], [0.23, -0.28], [0.21, -1.00], [0.04, -1.00], [0, -0.30]],
    onesie:  [[0, -0.04], [0.05, 0], [0.11, -0.02], [0.18, -0.09], [0.14, -0.14], [0.11, -0.11], [0.11, -0.32], [0.09, -0.40], [0.02, -0.40], [0, -0.35]]
  };
  const HANG = {
    tee: ["tee", 1], shirt: ["shirt", 1], sweater: ["sweater", 1], coat: ["coat", 1],
    dress: ["dress", 1], pants: ["pants", 1], onesie: ["onesie", 1],
    kidsTee: ["tee", 0.68], kidsSet: ["sweater", 0.68], kidsCoat: ["coat", 0.7]
  };

  // Ürün görseli: kıyafet tipine göre siluet, ürünün renginde (SVG metni)
  function garmentSVG(type, colorName) {
    const c = hex(colorOf(colorName));
    const dark = ["Siyah", "Lacivert", "Antrasit", "Koyu Mavi", "Kahve"].includes(colorName);
    const stroke = dark ? "rgba(255,255,255,.35)" : "rgba(0,0,0,.28)";
    let body;
    if (HANG[type]) {
      const [sil] = HANG[type];
      const h = SIL[sil];
      const pts = [...h, ...h.slice().reverse().filter((p) => p[0] !== 0).map(([x, y]) => [-x, y])];
      body = `<path d="M${pts.map(([x, y]) => `${(x * 100).toFixed(1)} ${(-y * 100).toFixed(1)}`).join("L")}Z" fill="${c}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>`;
      const minY = Math.min(...h.map((p) => p[1])) * 100;
      return `<svg viewBox="-40 -12 80 ${-minY + 24}" aria-hidden="true">
        <path d="M-20 -3 Q0 -12 20 -3" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".55"/>
        <path d="M0 -10 q0 -4 3 -4" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".55"/>${body}</svg>`;
    }
    if (type === "shoe" || type === "boot") {
      const p = type === "boot" ? "M2 40 L58 40 L60 33 L48 27 L24 24 L22 4 L2 4 Z" : "M2 40 L60 40 L62 32 L52 25 L28 21 L16 14 L2 15 Z";
      return `<svg viewBox="-4 -4 72 50" aria-hidden="true"><path d="${p}" fill="${c}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/><rect x="2" y="37" width="58" height="4" rx="2" fill="currentColor" opacity=".25"/></svg>`;
    }
    if (type === "bag") {
      return `<svg viewBox="-4 -4 72 66" aria-hidden="true"><path d="M20 22 Q20 2 32 2 Q44 2 44 22" fill="none" stroke="${c}" stroke-width="4"/><rect x="6" y="20" width="52" height="38" rx="8" fill="${c}" stroke="${stroke}" stroke-width="2"/></svg>`;
    }
    return `<svg viewBox="-4 -4 72 60" aria-hidden="true">${[0, 1, 2].map((i) => `<rect x="${6 + i * 2}" y="${36 - i * 15}" width="${52 - i * 4}" height="13" rx="3" fill="${c}" stroke="${stroke}" stroke-width="2"/>`).join("")}</svg>`;
  }

  window.Catalog = { COLORS, PALETTES, colorOf, hex, typeOf, splitName, SIL, HANG, garmentSVG };
})();
