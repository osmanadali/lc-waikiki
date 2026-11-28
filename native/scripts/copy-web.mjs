#!/usr/bin/env node
// Reyon Bul web uygulamasını (depo kökü) native/www/ içine kopyalar; bağımlılık yok (Node 18+).
// index.html kopyasına js/app.js'ten hemen önce <script src="native-bridge.js"></script> ekler.
// Kullanım: node native/scripts/copy-web.mjs   (ya da native/ içinde: npm run copy-web)
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const NATIVE = resolve(here, "..");
const ROOT = resolve(NATIVE, "..");
const OUT = join(NATIVE, "www");

// sw.js bilerek kopyalanmaz: uygulama içinde dosyalar zaten pakette; service worker eski sürümü
// önbellekte tutup mağaza güncellemelerini geciktirebilir. (app.js kaydı başarısız olur ve sessizce yutulur.)
const DIRS = ["css", "js", "vendor", "icons", "img"];
const FILES = ["index.html", "manifest.webmanifest", "qr.html", "models.html", "dashboard.html", "labels.html"];
const REQUIRED = new Set(["index.html", "css", "js"]);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const copied = [];
for (const name of [...DIRS, ...FILES]) {
  const src = join(ROOT, name);
  if (!existsSync(src)) {                       // existsSync izler: kırık sembolik bağ = yok
    if (REQUIRED.has(name)) throw new Error(`Gerekli dosya/klasör yok: ${src}`);
    continue;
  }
  // dereference: img/ gibi sembolik bağların içeriği kopyalanır (bağın kendisi değil)
  cpSync(src, join(OUT, name), {
    recursive: true,
    dereference: true,
    filter: (p) => !/(^|[\\/])\.(DS_Store|git)/.test(p)
  });
  copied.push(statSync(src).isDirectory() ? name + "/" : name);
}

// Köprü betiği
cpSync(join(NATIVE, "www-src", "native-bridge.js"), join(OUT, "native-bridge.js"));
copied.push("native-bridge.js");

// index.html'e köprüyü enjekte et (yalnız kopyada)
const indexPath = join(OUT, "index.html");
let html = readFileSync(indexPath, "utf8");
const TAG = '<script src="native-bridge.js"></script>';
if (!html.includes(TAG)) {
  const re = /([ \t]*)<script\b[^>]*\bsrc=["'](?:\.\/)?js\/app\.js[^"']*["'][^>]*>\s*<\/script>/i;
  const m = html.match(re);
  if (m) {
    html = html.replace(re, `${m[1]}${TAG}\n${m[0]}`);
  } else if (/<\/body>/i.test(html)) {
    console.warn("Uyarı: js/app.js etiketi bulunamadı; köprü </body> öncesine eklendi.");
    html = html.replace(/<\/body>/i, `  ${TAG}\n</body>`);
  } else {
    throw new Error("index.html içinde js/app.js etiketi ya da </body> yok");
  }
  writeFileSync(indexPath, html);
}

console.log(`www/ hazır (${OUT}):\n  ${copied.join("  ")}`);
