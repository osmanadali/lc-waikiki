/* Reyon Bul — EAN-13 barkod: üretme (SVG) ve kamera görüntüsünden okuma
   Kütüphanesiz. Okuyucu, görüntünün birkaç yatay çizgisini tarar; her çizgide eşik → çubuk
   genişlikleri → başlangıç/orta/bitiş korumaları → 12 rakam (L/G/R tabloları) → ilk rakam
   (parite deseni) → kontrol hanesi. Aynı kod iki kare üst üste okununca kabul edilir.
   Android Chrome'da yerleşik BarcodeDetector varsa önce o kullanılır (app.js). */
(function () {
  "use strict";
  const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
  // R = L'nin tümleyeni, G = R'nin aynası
  const R = L.map((p) => p.split("").map((b) => (b === "1" ? "0" : "1")).join(""));
  const G2 = R.map((p) => p.split("").reverse().join(""));
  const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

  function check(d12) {
    let s = 0;
    for (let i = 0; i < 12; i++) s += +d12[i] * (i % 2 ? 3 : 1);
    return String((10 - (s % 10)) % 10);
  }
  const valid = (c) => /^\d{13}$/.test(c) && check(c.slice(0, 12)) === c[12];

  // ---------------------------------------------------------------- Üret
  function bits(code) {
    const first = +code[0], par = PARITY[first];
    let b = "101";
    for (let i = 1; i <= 6; i++) b += par[i - 1] === "L" ? L[+code[i]] : G2[+code[i]];
    b += "01010";
    for (let i = 7; i <= 12; i++) b += R[+code[i]];
    return b + "101";
  }
  // SVG: modül genişliği 1 birim; altta insan okunur rakamlar
  function svg(code, o = {}) {
    if (!valid(code)) throw new Error("Geçersiz EAN-13: " + code);
    const b = bits(code), q = 11, W = b.length + q * 2, H = o.height || 60, txt = o.text !== false;
    const guard = (i) => i < 3 || (i >= 45 && i < 50) || i >= 92;
    let rects = "";
    for (let i = 0; i < b.length; ) {
      if (b[i] !== "1") { i++; continue; }
      let j = i; while (j < b.length && b[j] === "1") j++;
      const h = guard(i) && txt ? H + 5 : H;
      rects += `<rect x="${q + i}" y="0" width="${j - i}" height="${h}"/>`;
      i = j;
    }
    const t = txt ? `<g font-family="ui-monospace,Menlo,Consolas,monospace" font-size="9" text-anchor="middle">
      <text x="${q - 5}" y="${H + 9}">${code[0]}</text>
      <text x="${q + 24}" y="${H + 9}" letter-spacing="2.2">${code.slice(1, 7)}</text>
      <text x="${q + 70}" y="${H + 9}" letter-spacing="2.2">${code.slice(7)}</text></g>` : "";
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H + (txt ? 11 : 0)}" class="${o.cls || "ean"}" role="img" aria-label="Barkod ${code}"><rect width="100%" height="100%" fill="#fff"/><g fill="#000">${rects}</g>${t}</svg>`;
  }

  // ---------------------------------------------------------------- Oku
  // Bir satırdaki (gri tonlu) değerlerden çubuk koşuları.
  // Yerel tepe/çukurlar bulunur (histerezisli); her kenar, komşu tepe ile çukurun tam ortasından
  // geçtiği noktada alt-piksel hassasiyetle ölçülür. Bulanıklık ince çizgileri daraltmaz.
  function runs(row, x0, x1) {
    let mn = 255, mx = 0;
    for (let x = x0; x < x1; x++) { const v = row[x]; if (v < mn) mn = v; if (v > mx) mx = v; }
    if (mx - mn < 40) return null;
    const delta = (mx - mn) * 0.1;
    // 1) uç noktalar
    const ext = [];               // {x, v, max}
    let lookMax = true, cx = x0, cv = row[x0];
    for (let x = x0 + 1; x < x1; x++) {
      const v = row[x];
      if (lookMax) {
        if (v > cv) { cv = v; cx = x; }
        else if (v < cv - delta) { ext.push({ x: cx, v: cv, max: true }); lookMax = false; cv = v; cx = x; }
      } else {
        if (v < cv) { cv = v; cx = x; }
        else if (v > cv + delta) { ext.push({ x: cx, v: cv, max: false }); lookMax = true; cv = v; cx = x; }
      }
    }
    ext.push({ x: cx, v: cv, max: lookMax });
    if (ext.length < 20) return null;
    // 2) kenarlar: ardışık uçların ortalama seviyesini kestiği yer (doğrusal ara değer)
    const edges = [];
    for (let k = 0; k + 1 < ext.length; k++) {
      const a = ext[k], b = ext[k + 1], lvl = (a.v + b.v) / 2;
      let e = (a.x + b.x) / 2;
      for (let x = a.x; x < b.x; x++) {
        const v0 = row[x], v1 = row[x + 1];
        if ((v0 - lvl) * (v1 - lvl) <= 0 && v0 !== v1) { e = x + (lvl - v0) / (v1 - v0); break; }
      }
      edges.push({ x: e, toDark: a.max });
    }
    // 3) koşular
    const out = [{ dark: !edges[0].toDark, len: edges[0].x - x0 }];
    for (let k = 0; k + 1 < edges.length; k++) out.push({ dark: edges[k].toDark, len: edges[k + 1].x - edges[k].x });
    const last = edges[edges.length - 1];
    out.push({ dark: last.toDark, len: x1 - last.x });
    return out;
  }

  // Desen → 4 koşu genişliği (modül). Rakam, ölçülen genişliklerin her desene olan
  // ağırlıklı sapmasına göre seçilir (ZXing yaklaşımı); yuvarlamadan çok daha sağlam.
  const widths = (p) => { const w = []; let c = p[0], n = 0; for (const b of p) { if (b === c) n++; else { w.push(n); c = b; n = 1; } } w.push(n); return w; };
  const WL = L.map(widths), WG = G2.map(widths), WR = R.map(widths);
  function best(w, tables) {
    const tot = w[0] + w[1] + w[2] + w[3], u = tot / 7;
    let bd = 1e9, bt = -1, bi = -1, second = 1e9;
    tables.forEach((tab, t) => tab.forEach((pw, d) => {
      let v = 0;
      for (let k = 0; k < 4; k++) v += Math.abs(w[k] / u - pw[k]);
      if (v < bd) { second = bd; bd = v; bt = t; bi = d; } else if (v < second) second = v;
    }));
    if (bd > 1.7) return null;                  // hiçbirine benzemiyor
    return { t: bt, d: bi, u, v: bd };
  }
  function decodeRuns(rs) {
    // 59 koşu: 3 (başlangıç) + 24 + 5 (orta) + 24 + 3 (bitiş)
    for (let s = 1; s + 59 <= rs.length; s++) {
      if (!rs[s].dark || rs[s - 1].dark) continue;
      const g = [rs[s].len, rs[s + 1].len, rs[s + 2].len];
      const unit = (g[0] + g[1] + g[2]) / 3;
      if (g.some((x) => Math.abs(x - unit) > unit * 0.9 + 1)) continue;
      if (rs[s - 1].len < unit * 3) continue;                                   // sessiz bölge
      // toplam uzunluk kontrolü: 95 modül
      let total = 0;
      for (let k = s; k < s + 59; k++) total += rs[k].len;
      const mod = total / 95;
      if (Math.abs(mod - unit) > unit * 0.6 + 1) continue;
      let p = s + 3, digits = "", par = "", ok = true;
      for (let i = 0; i < 6; i++, p += 4) {
        const m = best([rs[p].len, rs[p + 1].len, rs[p + 2].len, rs[p + 3].len], [WL, WG]);
        if (!m || Math.abs(m.u - mod) > mod * 0.5) { ok = false; break; }
        par += m.t ? "G" : "L"; digits += m.d;
      }
      if (!ok) continue;
      p += 5;
      for (let i = 0; i < 6; i++, p += 4) {
        const m = best([rs[p].len, rs[p + 1].len, rs[p + 2].len, rs[p + 3].len], [WR]);
        if (!m || Math.abs(m.u - mod) > mod * 0.5) { ok = false; break; }
        digits += m.d;
      }
      if (!ok) continue;
      const first = PARITY.indexOf(par);
      if (first < 0) continue;
      const code = first + digits;
      if (valid(code)) return code;
    }
    return null;
  }

  // ImageData (veya {data,width,height}) içinde barkod ara; birkaç satır, iki yön
  function decode(img) {
    const { data, width: W, height: H } = img;
    const lines = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74];
    const row = new Uint8Array(W);
    const votes = {};
    for (const f of lines) {
      const y = Math.round(H * f);
      // 5 komşu satırın ortalaması: sensör gürültüsünü √5 kat azaltır, dikey çubukları bozmaz
      const y0 = Math.max(0, y - 2), y1 = Math.min(H - 1, y + 2), n = y1 - y0 + 1;
      for (let x = 0; x < W; x++) {
        let v = 0;
        for (let yy = y0; yy <= y1; yy++) { const i = (yy * W + x) * 4; v += data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114; }
        row[x] = v / 1000 / n;
      }
      for (const rev of [false, true]) {
        const r = rev ? Uint8Array.from(row).reverse() : row;
        const rs = runs(r, 0, W);
        if (!rs) continue;
        const c = decodeRuns(rs);
        if (c) { votes[c] = (votes[c] || 0) + 1; if (votes[c] >= 2) return c; }
      }
    }
    return null;                                   // tek satırda okunan kod kabul edilmez (yanlış okuma koruması)
  }

  window.Barcode = { svg, decode, valid, check, bits, _runs: runs };
})();
