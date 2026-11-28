#!/usr/bin/env python3
"""
lcw.com kategori sayfalarından ürünleri çekip js/data.js içindeki PRODUCTS listesini üretir.

Kullanım:   python3 tools/lcw_import.py            (çeker, js/data.js'i günceller)
            python3 tools/lcw_import.py --dry-run  (yalnızca özet basar)

Alınanlar (liste sayfasındaki ürün kartlarından): ürün kodu (optionId), alt marka, ad, güncel fiyat,
renk (ürün adresinden), görsel adresi, puan ve ürün sayfası bağlantısı.
Alınamayanlar: mağaza stoğu ve raf yeri (sitede yok) → örnek değer üretilir ve öyle işaretlenir.
Liste sayfalarında indirimli/eski fiyat gösterilmiyor; Fırsat Reyonu'ndaki indirimler "örnek kampanya"dır.
Nazik çekim: istekler arasında 1,2 sn beklenir, kategori başına tek sayfa okunur.
"""
import html, json, re, sys, time, hashlib, urllib.request, datetime, os

BASE = "https://www.lcw.com"
UA = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36 ReyonBul-prototip"

# (kategori adresi, reyon, uygulamadaki kategori, raflar, en fazla ürün)
CATEGORIES = [
    ("/kadin-jean-t-196",       "Z-KAD", "Kadın", ["K1"], 6),
    ("/elbise-t-149",           "Z-KAD", "Kadın", ["K2", "K8"], 10),
    ("/kadin-dis-giyim-t-9867", "Z-KAD", "Kadın", ["K3", "K9"], 10),
    ("/kadin-kazak-t-202",      "Z-KAD", "Kadın", ["K4"], 6),
    ("/kadin-gomlek-t-176",     "Z-KAD", "Kadın", ["K5"], 6),
    ("/kadin-tisort-t-348",     "Z-KAD", "Kadın", ["K6"], 6),
    ("/kadin-pantolon-t-263",   "Z-KAD", "Kadın", ["K7"], 6),
    ("/kadin-canta-t-126",      "Z-AKS", "Aksesuar", ["A1", "A2", "A3"], 9),
    ("/kampanyalar/ayakkabi-modellerinde-indirim-kadin", "Z-AYK", "Ayakkabı", ["Y1", "Y2", "Y3"], 9),
    ("/kadin-pijama-t-269",     "Z-ICG", "İç Giyim", ["I1", "I2"], 8),
    ("/erkek-jean-t-194",       "Z-ERK", "Erkek", ["E1", "E2"], 8),
    ("/erkek-gomlek-t-158",     "Z-ERK", "Erkek", ["E3"], 6),
    ("/erkek-dis-giyim-t-1005", "Z-ERK", "Erkek", ["E4", "E5"], 10),
    ("/erkek-sweatshirt-t-300", "Z-ERK", "Erkek", ["E6"], 6),
    ("/erkek-tisort-t-345",     "Z-ERK", "Erkek", ["E7"], 6),
    ("/erkek-pantolon-t-260",   "Z-ERK", "Erkek", ["E8", "E9"], 8),
    ("/kadin-spor-giyim-t-297", "Z-SPR", "Spor", ["S1", "S2", "S3"], 9),
    ("/genc-kiz-sweatshirt-t-10097", "Z-COC", "Çocuk", ["C1", "C2"], 6),
    ("/genc-kiz-jean-t-10092",  "Z-COC", "Çocuk", ["C3", "C4"], 6),
    ("/cocuk-t-3",              "Z-COC", "Çocuk", ["C5", "C6"], 6),
    ("/kiz-bebek-sweatshirt-t-304", "Z-BEB", "Bebek", ["B1", "B2"], 6),
    ("/kiz-bebek-pantolon-t-264",   "Z-BEB", "Bebek", ["B3"], 4),
    ("/nevresim-t-223",         "Z-EV", "Ev", ["V1"], 4),
    ("/havlu-t-217",            "Z-EV", "Ev", ["V2", "V3"], 6),
]
# Fırsat Reyonu: çekilen kadın/erkek tişört ve sweatshirtlerden en uygun fiyatlı birkaçı, ÖRNEK kampanyayla
FIRSAT = {"from_zones": ["Z-KAD", "Z-ERK"], "pick": 6, "shelves": ["F1", "F2", "F3"], "discount": 0.30}
SKIP = re.compile(r"valiz|parfüm|kozmetik|ruj|oje|şampuan", re.I)
MAX_COLORS_PER_NAME = 2

COLOR_SLUGS = {
    "siyah": "Siyah", "beyaz": "Beyaz", "ekru": "Ekru", "krem": "Ekru", "bej": "Bej", "vizon": "Bej", "tas": "Bej",
    "kahverengi": "Kahve", "acik-kahverengi": "Camel", "koyu-kahverengi": "Kahve", "camel": "Camel", "tarcin": "Camel",
    "gri": "Gri", "acik-gri": "Gri", "koyu-gri": "Antrasit", "antrasit": "Antrasit", "gri-melanj": "Gri",
    "lacivert": "Lacivert", "koyu-lacivert": "Lacivert", "mavi": "Mavi", "acik-mavi": "Açık Mavi", "koyu-mavi": "Koyu Mavi",
    "indigo": "İndigo", "haki": "Haki", "yesil": "Yeşil", "koyu-yesil": "Yeşil", "mint": "Mint", "su-yesili": "Mint",
    "kirmizi": "Kırmızı", "bordo": "Bordo", "pembe": "Pembe", "acik-pembe": "Pembe", "pudra": "Pembe", "fusya": "Pembe",
    "mor": "Mürdüm", "murdum": "Mürdüm", "lila": "Mürdüm", "sari": "Sarı", "hardal": "Sarı", "turuncu": "Kırmızı",
    "karisik": "Karışık", "desenli": "Karışık", "cok-renkli": "Karışık",
}

CARD_RE = re.compile(
    r'data-optionid="(?P<id>\d+)"\s+data-score="(?P<score>[^"]*)".*?href="(?P<href>[^"]+)".*?'
    r'<img[^>]+src="(?P<img>[^"]+)".*?product-card-info__brand">(?P<brand>[^<]*)<.*?'
    r'product-card-info__description">(?P<desc>[^<]*)<.*?current-price">(?P<price>[^<]*)<', re.S)


def fetch(path):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": UA, "Accept-Language": "tr-TR,tr;q=0.9"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "ignore")


def color_of(href):
    slug = href.rsplit("-o-", 1)[0].strip("/")
    parts = slug.split("-")
    for n in (3, 2, 1):
        key = "-".join(parts[-n:])
        if key in COLOR_SLUGS:
            return COLOR_SLUGS[key]
    return "Karışık"


def price_of(txt):
    t = txt.replace("TL", "").strip().replace(".", "").replace(",", ".")
    try:
        return round(float(t), 2)
    except ValueError:
        return None


def small_img(url):
    # 600x800 yerine 320x426 boyutunu kullan (mobilde yeterli, daha hızlı)
    return re.sub(r"/mnpadding/\d+/\d+/", "/mnpadding/320/426/", url)


def sizes_for(cat, name):
    n = name.lower()
    if cat == "Ayakkabı": return ["36", "37", "38", "39", "40"]
    if cat == "Aksesuar": return ["STD"]
    if cat == "Ev": return ["Tek", "Çift"] if "nevresim" in n else ["STD"]
    if cat == "Bebek": return ["6-9 Ay", "9-12 Ay", "12-18 Ay", "18-24 Ay"]
    if cat == "Çocuk": return ["7-8", "9-10", "11-12", "13-14"]
    if "jean" in n and cat == "Erkek": return ["30", "32", "34", "36"]
    if "jean" in n or "pantolon" in n: return ["36", "38", "40", "42"]
    return ["XS", "S", "M", "L", "XL"]


def demo_stock(key, sizes):
    out = {}
    for i, s in enumerate(sizes):
        r = int(hashlib.md5(f"{key}{i}".encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
        out[s] = 0 if r < 0.18 else int(1 + r * 9)
    if int(hashlib.md5(key.encode()).hexdigest()[:2], 16) < 8:      # ~%3 ürün tamamen tükenmiş (örnek)
        out = {k: 0 for k in out}
    return out


def main(dry=False):
    seen, products, report = set(), [], []
    for path, zone, cat, shelves, limit in CATEGORIES:
        try:
            page = fetch(path)
        except Exception as e:
            report.append(f"HATA {path}: {e}")
            continue
        per_name, n = {}, 0
        for m in CARD_RE.finditer(page):
            if n >= limit:
                break
            oid = m["id"]
            brand = html.unescape(m["brand"]).strip()
            desc = html.unescape(m["desc"]).strip()
            name = f"{brand} {desc}".strip()
            if oid in seen or SKIP.search(name):
                continue
            if per_name.get(name, 0) >= MAX_COLORS_PER_NAME:
                continue
            price = price_of(m["price"])
            if price is None:
                continue
            seen.add(oid)
            per_name[name] = per_name.get(name, 0) + 1
            products.append({
                "sku": oid, "name": name, "cat": cat, "color": color_of(m["href"]), "price": price,
                "zone": zone, "shelf": shelves[n % len(shelves)],
                "stock": demo_stock(oid, sizes_for(cat, name)),
                "img": small_img(m["img"]), "url": BASE + m["href"],
                "rating": float(m["score"].replace(",", ".") or 0) or None,
            })
            n += 1
        report.append(f"{path}: {n} ürün")
        time.sleep(1.2)

    # Fırsat Reyonu (örnek kampanya)
    pool = sorted([p for p in products if p["zone"] in FIRSAT["from_zones"] and re.search(r"tişört|sweatshirt|body", p["name"], re.I)], key=lambda p: p["price"])
    left = {}
    for p in products:
        left[(p["zone"], p["shelf"])] = left.get((p["zone"], p["shelf"]), 0) + 1
    picked = []
    for p in pool:                                    # hiçbir rafı boşaltma: rafta en az 2 ürün kalsın
        k = (p["zone"], p["shelf"])
        if len(picked) < FIRSAT["pick"] and left[k] > 2:
            left[k] -= 1
            picked.append(p)
    for i, p in enumerate(picked):
        p["zone"], p["shelf"], p["cat"] = "Z-FRS", FIRSAT["shelves"][i % 3], "Fırsat"
        p["old"] = p["price"]
        p["price"] = round(int(p["price"] * (1 - FIRSAT["discount"])) + 0.99, 2)
        p["promo"] = True

    today = datetime.date.today().strftime("%d.%m.%Y")
    print("\n".join(report), file=sys.stderr)
    print(f"Toplam {len(products)} ürün", file=sys.stderr)
    if dry:
        return
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    with open(os.path.join(root, "tools", "lcw-products.json"), "w", encoding="utf-8") as f:
        json.dump({"fetchedAt": today, "source": BASE, "products": products}, f, ensure_ascii=False, indent=1)
    data_path = os.path.join(root, "js", "data.js")
    src = open(data_path, encoding="utf-8").read()
    m = re.search(r"^// \d+ ürün", src, re.M)          # önceki ürün bloğunun başlangıcı
    head = src[: m.start()] if m else src[: src.index("window.PRODUCTS")]
    body = ",\n".join("  " + json.dumps(p, ensure_ascii=False) for p in products)
    block = (f"// {len(products)} ürün · lcw.com'dan otomatik çekildi ({today}, tools/lcw_import.py).\n"
             f"// Ad, alt marka, fiyat, renk, görsel ve ürün bağlantısı sitedendir. Raf yeri, stok ve \"promo\" işaretli indirimler ÖRNEKTİR.\n"
             f"window.PRODUCTS_FETCHED_AT = {json.dumps(today)};\n"
             f"window.PRODUCTS = [\n{body}\n];\n")
    with open(data_path, "w", encoding="utf-8") as f:
        f.write(head + block)


if __name__ == "__main__":
    main("--dry-run" in sys.argv)
