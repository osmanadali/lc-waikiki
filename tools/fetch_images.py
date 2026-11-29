#!/usr/bin/env python3
"""
Ürün fotoğraflarını lcw.com görsel sunucusundan indirip yerel klasöre koyar (img/<ürün kodu>.jpg).
Panel (claude.ai) gibi dış görsel yüklemeye izin vermeyen ortamlar ve 3D sahnedeki fotoğraf panoları için gerekir.
Görseller LC Waikiki'ye aittir: depoya eklenmez (.gitignore), yalnızca prototip sunumunda kullanılır.

Kullanım: python3 tools/fetch_images.py [hedef_klasör]   (varsayılan: img/)
"""
import json, os, re, sys, time, urllib.request

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, "img")
os.makedirs(out, exist_ok=True)
data = json.load(open(os.path.join(root, "tools", "lcw-products.json"), encoding="utf-8"))
UA = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36 ReyonBul-prototip"
ok = skip = fail = 0
for p in data["products"]:
    url = p.get("img")
    if not url:
        continue
    url = re.sub(r"/mnpadding/\d+/\d+/", "/mnpadding/480/640/", url)   # kart + ürün sayfası için yeterli
    dest = os.path.join(out, f"{p['sku']}.jpg")
    if os.path.exists(dest) and os.path.getsize(dest) > 1000:
        skip += 1
        continue
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Referer": "https://www.lcw.com/"})
        with urllib.request.urlopen(req, timeout=30) as r, open(dest, "wb") as f:
            f.write(r.read())
        ok += 1
        time.sleep(0.15)
    except Exception as e:
        fail += 1
        print("HATA", p["sku"], e, file=sys.stderr)
print(f"indirilen {ok}, zaten var {skip}, hata {fail} → {out}")

# Kart görselleri: 300×400 küçük sürüm (img/t/), ~11 KB — liste ve raf ekranları hızlı açılsın
try:
    from PIL import Image
    tdir = os.path.join(out, "t"); os.makedirs(tdir, exist_ok=True)
    n = 0
    for f in os.listdir(out):
        if not f.endswith(".jpg"): continue
        d = os.path.join(tdir, f)
        if os.path.exists(d): continue
        im = Image.open(os.path.join(out, f)).convert("RGB"); im.thumbnail((300, 400))
        im.save(d, quality=78, optimize=True, progressive=True); n += 1
    print(f"küçük görsel: {n} yeni → {tdir}")
except ImportError:
    print("Pillow yok: küçük görseller üretilmedi (pip install pillow); uygulama büyük görsele düşer")
