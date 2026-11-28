/* Reyon Bul — akıllı arama
   - Türkçe karakterden bağımsız ("gomlek" = "gömlek")
   - Eş anlamlılar ("kot" → jean, "bayan" → kadın, "hoodie" → kapüşonlu)
   - Yazım hatası toleransı ("pantolan", "sweatshrt")
   - Doğal dil süzgeçleri: "38 beden", "M", "500 tl altı", "300-600", "indirimli", "stokta", renkler
   Search.run(products, text, zoneName) → { items, facets, fixed, fuzzy } */
(function () {
  "use strict";

  const norm = (s) => String(s).toLocaleLowerCase("tr")
    .replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i").replace(/i̇/g, "i")
    .replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u").replace(/â/g, "a");

  // Her grup tek bir kavram; sorgudaki herhangi bir kelime grubun tüm kelimeleriyle eşleşir.
  const SYN = [
    ["jean", "kot", "denim"],
    ["mont", "kaban", "parka", "sisme", "puffer", "yelek"],
    ["tisort", "t-shirt", "tshirt", "tisört"],
    ["sweatshirt", "sweat", "hoodie", "kapusonlu"],
    ["esofman", "jogger", "esofman alti"],
    ["pantolon", "pantalon", "jogger", "kumas pantolon"],
    ["gomlek", "bluz"],
    ["kazak", "triko", "hirka", "kardigan"],
    ["ayakkabi", "sneaker", "spor ayakkabi", "bot", "babet", "terlik", "cizme"],
    ["canta", "sirt cantasi", "el cantasi"],
    ["pijama", "gecelik", "ic giyim"],
    ["kadin", "bayan"],
    ["erkek", "bay"],
    ["cocuk", "kiz", "erkek cocuk", "kiz cocuk"],
    ["bebek", "body", "zibin"],
    ["etek", "mini etek"],
    ["sort", "bermuda"]
  ].map((g) => g.map(norm));
  const synOf = (t) => { const g = SYN.find((x) => x.includes(t)); return g ? g : [t]; };

  const COLORS = {
    siyah: ["siyah", "black"], beyaz: ["beyaz", "white", "ekru", "krem"], lacivert: ["lacivert", "navy"],
    mavi: ["mavi", "indigo"], kirmizi: ["kirmizi", "bordo"], yesil: ["yesil", "haki"], gri: ["gri", "antrasit"],
    bej: ["bej", "kahve", "camel", "vizon"], kahve: ["kahve", "kahverengi"], pembe: ["pembe", "pudra"],
    mor: ["mor", "murdum", "lila"], sari: ["sari", "hardal"], turuncu: ["turuncu"], bordo: ["bordo"], ekru: ["ekru"],
    krem: ["krem", "ekru"], haki: ["haki"], indigo: ["indigo"], antrasit: ["antrasit", "gri"]
  };
  const SIZES = new Set(["xxs", "xs", "s", "m", "l", "xl", "xxl", "2xl", "3xl", "4xl"]);
  const STOP = new Set(["ve", "ile", "icin", "bir", "en", "olan", "renk", "renkli", "rengi", "urun", "beden", "numara", "tl", "lira", "₺", "fiyat", "fiyatli", "ucuz", "uygun"]);

  // Optimal string alignment mesafesi (komşu harf yer değişimi = 1), erken çıkışlı
  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let pp = null, prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      let best = i;
      for (let j = 1; j <= b.length; j++) {
        let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (pp && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, pp[j - 2] + 1);
        cur[j] = v;
        if (v < best) best = v;
      }
      if (best > max) return max + 1;
      pp = prev; prev = cur;
    }
    return prev[b.length];
  }

  // Sorgudan süzgeçleri ayıkla; kalan kelimeleri döndür.
  function parse(text) {
    let q = " " + norm(text).replace(/[’'`]/g, "'").replace(/[,;]+/g, " ") + " ";
    const f = { sizes: [], colors: [], min: null, max: null, sale: false, stock: false };
    const take = (re, fn) => { q = q.replace(re, (...m) => { fn(...m); return " "; }); };
    take(/(\d{2,5})\s*-\s*(\d{2,5})\s*(tl|lira|₺)?/g, (_, a, b) => { f.min = +a; f.max = +b; });
    take(/(\d{2,5})\s*(tl|lira|₺)?\s*('?(den|dan|ten|tan))?\s*(alti|altinda|asagi|asagisi|ucuz|kadar|az)\b/g, (_, a) => { f.max = +a; });
    take(/(\d{2,5})\s*(tl|lira|₺)?\s*('?(den|dan|ten|tan))?\s*(ustu|ustunde|fazla|pahali)\b/g, (_, a) => { f.min = +a; });
    take(/<\s*(\d{2,5})/g, (_, a) => { f.max = +a; });
    take(/>\s*(\d{2,5})/g, (_, a) => { f.min = +a; });
    take(/(\d{2,5})\s*(tl|lira|₺)/g, (_, a) => { f.max = +a; });
    take(/\b(\d{2})\s*(beden|numara|no)\b/g, (_, a) => f.sizes.push(a));
    take(/\b(beden|numara|no)\s*(\d{2}|xxs|xs|s|m|l|xl|xxl|2xl|3xl)\b/g, (_, __, a) => f.sizes.push(a.toUpperCase()));
    take(/\b(indirimli|indirim|firsat|kampanya|kampanyali|sale)\b/g, () => { f.sale = true; });
    take(/\b(stokta|stoktaki|mevcut|var olan)\b/g, () => { f.stock = true; });
    const words = q.split(/\s+/).filter(Boolean);
    const rest = [];
    words.forEach((w) => {
      if (SIZES.has(w) && w.length <= 3 && w !== "s" && w !== "m" && w !== "l") { f.sizes.push(w.toUpperCase()); return; }
      if ((w === "s" || w === "m" || w === "l") && words.length > 1) { f.sizes.push(w.toUpperCase()); return; }
      if (/^\d{2}$/.test(w) && +w >= 20 && +w <= 48) { f.sizes.push(w); return; }
      if (COLORS[w]) { f.colors.push(w); return; }
      if (STOP.has(w)) return;
      rest.push(w);
    });
    return { f, words: rest };
  }

  // Ürün başına kelime dizini (bir kez)
  const index = new WeakMap();
  function wordsOf(p, zoneName) {
    let w = index.get(p);
    if (!w) {
      const text = norm(`${p.name} ${p.cat} ${p.color} ${zoneName || ""} ${p.shelf}`);
      w = { text, list: [...new Set(text.split(/[^a-z0-9]+/).filter(Boolean))], sku: String(p.sku) };
      index.set(p, w);
    }
    return w;
  }

  // Bir sorgu kelimesinin ürünle eşleşme puanı (0 = yok)
  function termScore(t, w, allowFuzzy) {
    if (/^\d{4,}$/.test(t)) return w.sku.startsWith(t) ? 6 : 0;
    let best = 0;
    for (const s of synOf(t)) {
      if (s.includes(" ")) { if (w.text.includes(s)) best = Math.max(best, 3); continue; }
      for (const x of w.list) {
        if (x === s) { best = Math.max(best, s === t ? 4 : 3); continue; }
        if (x.startsWith(s) && s.length >= 2) best = Math.max(best, 2.5);
        else if (s.length >= 4 && x.includes(s)) best = Math.max(best, 1.5);
      }
    }
    if (best || !allowFuzzy || t.length < 4) return best;
    const max = t.length >= 7 ? 2 : 1;
    for (const x of w.list) {
      if (x.length < 3) continue;
      if (lev(t, x, max) <= max || (x.length > t.length && lev(t, x.slice(0, t.length), max) <= max - (max > 1 ? 1 : 0) && t.length >= 5)) return 1;
    }
    return 0;
  }

  // Yazım düzeltmesi önerisi: her kelimeyi sözlükteki en yakın kelimeyle değiştir
  let vocab = null;
  function suggest(words, products, zoneName) {
    if (!vocab) {
      vocab = new Set();
      products.forEach((p) => wordsOf(p, zoneName(p)).list.forEach((x) => x.length >= 3 && !/^\d+$/.test(x) && vocab.add(x)));
      SYN.flat().forEach((x) => !x.includes(" ") && vocab.add(x));
    }
    let changed = false;
    const out = words.map((t) => {
      if (vocab.has(t) || t.length < 4) return t;
      let best = t, bd = 3;
      vocab.forEach((v) => { const d = lev(t, v, 2); if (d < bd || (d === bd && v.length < best.length)) { bd = d; best = v; } });
      if (bd <= 2 && best !== t) { changed = true; return best; }
      return t;
    });
    return changed ? out.join(" ") : null;
  }

  const sizeKey = (s) => String(s).toUpperCase();
  function passFacets(p, f) {
    if (f.sale && !(p.old && p.old > p.price)) return false;
    if (f.min != null && p.price < f.min) return false;
    if (f.max != null && p.price > f.max) return false;
    const stockTotal = Object.values(p.stock || {}).reduce((a, b) => a + b, 0);
    if (f.stock && !stockTotal) return false;
    if (f.colors.length) {
      const c = norm(p.color);
      if (!f.colors.some((k) => COLORS[k].some((x) => c.includes(x)))) return false;
    }
    if (f.sizes.length) {
      const keys = Object.keys(p.stock || {}).map(sizeKey);
      if (!f.sizes.some((s) => keys.includes(sizeKey(s)) && (p.stock[s] || p.stock[sizeKey(s)] || p.stock[s.toLowerCase()]) > 0)) return false;
    }
    return true;
  }

  function run(products, text, zoneName) {
    const { f, words } = parse(text || "");
    const facets = [];
    if (f.sizes.length) facets.push(`Beden ${f.sizes.join("/")} stokta`);
    if (f.colors.length) facets.push(f.colors.map((c) => c[0].toUpperCase() + c.slice(1)).join(", "));
    if (f.min != null && f.max != null) facets.push(`₺${f.min}–₺${f.max}`);
    else if (f.max != null) facets.push(`₺${f.max} ve altı`);
    else if (f.min != null) facets.push(`₺${f.min} ve üstü`);
    if (f.sale) facets.push("İndirimli");
    if (f.stock) facets.push("Stokta");

    const pool = products.filter((p) => passFacets(p, f));
    if (!words.length) return { items: pool, facets, fixed: null, fuzzy: false };

    const score = (allowFuzzy) => pool.map((p) => {
      const w = wordsOf(p, zoneName(p));
      let s = 0;
      for (const t of words) { const ts = termScore(t, w, allowFuzzy); if (!ts) return null; s += ts; }
      return { p, s };
    }).filter(Boolean).sort((a, b) => b.s - a.s).map((x) => x.p);

    let items = score(false), fuzzy = false, fixed = null;
    if (!items.length) {
      items = score(true);
      fuzzy = items.length > 0;
      fixed = suggest(words, products, zoneName);
    }
    return { items, facets, fixed: fuzzy || !items.length ? fixed : null, fuzzy };
  }

  window.Search = { run, parse, norm, lev };
})();
