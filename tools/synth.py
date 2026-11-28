#!/usr/bin/env python3
"""Reyon Bul — sentetik operasyon verisi üretici.

Gerçek olan: ürünler (lcw.com'dan, js/data.js).
Sentetik olan (bu betik üretir, js/synth.js):
  - Her ürün + beden için geçerli EAN-13 barkod (869 = Türkiye GS1 öneki, şirket kodu UYDURMA)
  - Depo (arka oda) stoğu, son 7 gün satış, yeniden sipariş eşiği
  - Personel listesi ve PIN'ler (demo)
  - Beacon kurulum kaydı (pil, son görülme)
  - 30 günlük kullanım istatistikleri: ziyaret, arama, rota, bulundu / bulunamadı,
    en çok arananlar, sonuçsuz aramalar, reyon yoğunluğu, saatlik dağılım
  - Örnek "bulamadım" bildirimleri ve raf hareketleri

Belirlenimci (sabit tohum): aynı girdiyle hep aynı çıktı.
Kullanım: python3 tools/synth.py
"""
import json, math, random, re, subprocess, datetime as dt
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
rng = random.Random(20261128)

# ---------------------------------------------------------------- ürünleri oku
src = (ROOT / "js/data.js").read_text()
prod_json = re.search(r"window\.PRODUCTS = (\[.*?\n\]);", src, re.S).group(1)
PRODUCTS = json.loads(prod_json)
store_js = subprocess.run(["node", "-e", """
global.window=globalThis; eval(require('fs').readFileSync(process.argv[1],'utf8'));
console.log(JSON.stringify({store: STORE, shelves: SHELVES}));""", str(ROOT / "js/data.js")],
    capture_output=True, text=True, check=True).stdout
S = json.loads(store_js)
STORE, SHELVES = S["store"], S["shelves"]
ZONES = [z for f in STORE["floors"] for z in f["zones"]]
SELL = [z for z in ZONES if not z.get("service")]

# ---------------------------------------------------------------- EAN-13
COMPANY = "8690000"   # 869 + uydurma şirket kodu (gerçek bir GS1 kaydı değildir)
def ean13(body12):
    s = sum(int(d) * (3 if i % 2 else 1) for i, d in enumerate(body12))
    return body12 + str((10 - s % 10) % 10)

barcodes, used = {}, set()
for p in PRODUCTS:
    barcodes[p["sku"]] = {}
    for i, size in enumerate(p["stock"].keys()):
        item = (int(p["sku"]) * 7 + i * 131) % 100000
        while True:
            code = ean13(COMPANY + f"{item:05d}")
            if code not in used: break
            item = (item + 1) % 100000
        used.add(code)
        barcodes[p["sku"]][size] = code

# ---------------------------------------------------------------- stok, satış
backroom, sales7, reorder = {}, {}, {}
for p in PRODUCTS:
    pop = (p.get("rating") or 4) / 5 * (1.6 if p.get("old") else 1.0)
    backroom[p["sku"]] = {s: max(0, int(rng.gauss(6, 4))) if rng.random() > 0.15 else 0 for s in p["stock"]}
    sales7[p["sku"]] = int(max(0, rng.gauss(9 * pop, 4)))
    reorder[p["sku"]] = 3 if sales7[p["sku"]] < 8 else 5

# ---------------------------------------------------------------- personel (demo kimlikleri)
STAFF = [
    {"id": "P01", "name": "Elif Y.", "role": "Mağaza Müdürü", "pin": "1907", "zones": "*"},
    {"id": "P02", "name": "Burak K.", "role": "Müdür Yardımcısı", "pin": "2024", "zones": "*"},
    {"id": "P03", "name": "Zeynep A.", "role": "Satış Danışmanı", "pin": "1111", "zones": ["Z-KAD", "Z-AKS", "Z-ICG"]},
    {"id": "P04", "name": "Emre D.", "role": "Satış Danışmanı", "pin": "2222", "zones": ["Z-ERK", "Z-SPR"]},
    {"id": "P05", "name": "Selin T.", "role": "Satış Danışmanı", "pin": "3333", "zones": ["Z-COC", "Z-BEB", "Z-EV"]},
    {"id": "P06", "name": "Mert Ö.", "role": "Depo Sorumlusu", "pin": "4444", "zones": "*"},
    {"id": "P07", "name": "Ayşe N.", "role": "Kasa", "pin": "5555", "zones": ["Z-KAS", "Z-FRS"]},
]

# ---------------------------------------------------------------- beacon kurulum kaydı
BEACONS = []
for f in STORE["floors"]:
    for k in range(1, 16):
        BEACONS.append({"id": f"RB-{f['id']}-{k:02d}", "battery": max(8, min(100, int(rng.gauss(78, 16)))),
                        "lastSeenMin": int(abs(rng.gauss(0, 2))) if rng.random() > 0.04 else int(rng.uniform(90, 600)),
                        "installed": "2026-10-14", "model": "BLE 5.0 tavan tipi, 2×AA"})

# ---------------------------------------------------------------- 30 günlük kullanım
TODAY = dt.date(2026, 11, 28)
HOURS = list(range(10, 22))
HOUR_W = [0.45, 0.6, 0.8, 0.85, 0.75, 0.7, 0.8, 0.95, 1.0, 0.95, 0.75, 0.45]
def day_factor(d):
    wd = d.weekday()
    f = [0.75, 0.7, 0.75, 0.8, 0.95, 1.35, 1.25][wd]
    if d >= dt.date(2026, 11, 24): f *= 1.45          # "Efsane Kasım" haftası (kampanya etkisi)
    return f

days = []
adoption = 0.0
for i in range(29, -1, -1):
    d = TODAY - dt.timedelta(days=i)
    adoption = min(1.0, 0.35 + (29 - i) * 0.025)          # uygulama kullanımı haftalar içinde artıyor
    footfall = int(rng.gauss(1450, 110) * day_factor(d))
    users = int(footfall * 0.11 * adoption)
    searches = int(users * rng.uniform(2.2, 2.8))
    routes = int(users * rng.uniform(0.95, 1.2))
    found = int(routes * rng.uniform(0.9, 0.95))
    notfound = int(routes * rng.uniform(0.025, 0.05))
    days.append({"date": d.isoformat(), "footfall": footfall, "users": users, "searches": searches, "routes": routes,
                 "found": found, "notFound": notfound, "avgFindSec": int(rng.gauss(96 - (29 - i) * 0.9, 8)),
                 "scans": int(users * rng.uniform(0.3, 0.45)), "staffCalls": int(users * rng.uniform(0.02, 0.04))})

hourly = [round(w * 100) for w in HOUR_W]

QUERIES = [("jean", 0), ("mont", 0), ("kaban", 0), ("sweatshirt", 0), ("elbise", 0), ("pijama", 0), ("bot", 0),
           ("eşofman", 0), ("çocuk mont", 0), ("gömlek", 0), ("triko", 0), ("çanta", 0), ("babet", 0),
           ("siyah 38 beden jean", 0), ("indirimli tişört", 0), ("bebek tulum", 0), ("termal içlik", 1),
           ("kar botu", 1), ("şapka", 1), ("eldiven", 1), ("pantolan", 0), ("hırka", 0), ("takım elbise", 1)]
topq = []
for k, (q, zero) in enumerate(QUERIES):
    n = int(900 / (k + 1.6) * rng.uniform(0.8, 1.2))
    topq.append({"q": q, "n": n, "zero": bool(zero)})
topq.sort(key=lambda x: -x["n"])

zone_heat = {}
for z in SELL:
    base = {"Z-KAD": 1.0, "Z-ERK": 0.8, "Z-COC": 0.65, "Z-FRS": 0.9, "Z-AYK": 0.55, "Z-AKS": 0.45, "Z-ICG": 0.4,
            "Z-BEB": 0.35, "Z-SPR": 0.5, "Z-EV": 0.3}.get(z["id"], 0.4)
    zone_heat[z["id"]] = int(base * rng.uniform(900, 1100))

# Örnek bildirimler (son 3 gün)
reports = []
for _ in range(9):
    p = rng.choice(PRODUCTS)
    t = dt.datetime(2026, 11, 28, 21, 0) - dt.timedelta(minutes=rng.randint(20, 60 * 60))
    reports.append({"at": int(t.timestamp() * 1000), "sku": p["sku"], "zone": p["zone"], "shelf": p["shelf"],
                    "done": rng.random() < 0.55, "by": "müşteri"})
reports.sort(key=lambda r: -r["at"])

devices = {"iOS": 46, "Android": 52, "Diğer": 2}

# ---------------------------------------------------------------- ürün ayrıntıları (kumaş, kalıp, bakım)
# Ürün adındaki anahtar kelimelerden makul değerler; gerçek etiket verisi gelince değiştirilir.
def low(x): return x.lower().replace("İ", "i").replace("I", "ı")
FITS = [("wideleg", "Geniş paça (Wide Leg)"), ("wide leg", "Geniş paça (Wide Leg)"), ("flare", "İspanyol paça (Flare)"),
        ("mom", "Mom Fit"), ("skinny", "Skinny Fit"), ("slim", "Slim Fit"), ("oversize", "Oversize"), ("relaxed", "Rahat kesim"),
        ("regular", "Regular Fit"), ("standart", "Standart kalıp"), ("kruvaze", "Kruvaze"), ("crop", "Crop (kısa)")]
CARE = {
    "pamuk": ["40°C yıkama", "Orta ısıda ütü", "Ağartıcı kullanmayın"],
    "denim": ["30°C ters yıkama", "Orta ısıda ütü", "Kurutma makinesi önerilmez"],
    "yun": ["30°C hassas yıkama", "Düşük ısıda ütü", "Kuru temizleme"],
    "sentetik": ["30°C yıkama", "Düşük ısıda ütü", "Kurutma makinesi önerilmez"],
    "mont": ["30°C hassas yıkama", "Ütülemeyin", "Düz kurutun"],
    "deri": ["Yıkamayın", "Nemli bezle silin", "Kuru temizleme"],
    "ayakkabi": ["Yıkamayın", "Nemli bezle silin", "Isı kaynağından uzak kurutun"],
    "triko": ["30°C hassas yıkama", "Sermeden düz kurutun", "Düşük ısıda ütü"],
}
def details(p):
    n, t = low(p["name"]), p["cat"]
    fit = next((v for k, v in FITS if k in n), None)
    d = {}
    if any(k in n for k in ["babet", "sneaker", "bot", "ayakkabı", "loafer", "topuklu", "terlik", "sandalet"]):
        upper = "Süet görünümlü tekstil" if "süet" in n else "Suni deri (poliüretan)"
        d = {"fabric": [["Dış", upper], ["İç", "Tekstil"], ["Taban", "TPR (kaymaz)"]], "care": CARE["ayakkabi"]}
    elif "çanta" in n or "valiz" in n:
        d = {"fabric": [["Dış", "%100 Poliüretan"], ["Astar", "%100 Polyester"]], "care": CARE["deri"]}
    elif "şişme" in n or "kapitone" in n or "puf" in n:
        d = {"fabric": [["Dış", "%100 Polyamid (su itici)"], ["Dolgu", "%100 Polyester elyaf"], ["Astar", "%100 Polyester"]], "care": CARE["mont"], "weight": "Dolgu 180 g/m²"}
    elif "deri görünümlü" in n:
        d = {"fabric": [["Dış", "%100 Poliüretan kaplama"], ["Astar", "%100 Polyester"]], "care": CARE["deri"]}
    elif "kaşe" in n or "kaban" in n:
        d = {"fabric": [["Dış", "%55 Polyester, %25 Viskon, %20 Yün"], ["Astar", "%100 Polyester"]], "care": CARE["yun"], "weight": "420 g/m²"}
    elif "mont" in n or "ceket" in n or "trençkot" in n:
        d = {"fabric": [["Dış", "%100 Pamuk gabardin"], ["Astar", "%100 Polyester"]], "care": CARE["pamuk"]}
    elif "jean" in n or "denim" in n:
        d = {"fabric": [["Kumaş", "%98 Pamuk, %2 Elastan"]], "care": CARE["denim"], "weight": "12 oz denim"}
    elif "triko" in n or "kazak" in n or "hırka" in n:
        d = {"fabric": [["Kumaş", "%50 Akrilik, %30 Polyester, %20 Pamuk"]], "care": CARE["triko"]}
    elif "sweatshirt" in n or "eşofman" in n or "jogger" in n:
        d = {"fabric": [["Kumaş", "%60 Pamuk, %40 Polyester (içi şardonlu)"]], "care": CARE["pamuk"], "weight": "320 g/m²"}
    elif "elbise" in n:
        d = {"fabric": [["Kumaş", "%95 Viskon, %5 Elastan"]], "care": CARE["sentetik"]}
    elif "gömlek" in n or "tunik" in n:
        fab = "%100 Pamuk flanel" if ("ekose" in n or "oduncu" in n) else "%100 Pamuk poplin"
        d = {"fabric": [["Kumaş", fab]], "care": CARE["pamuk"]}
    elif "pijama" in n or "gecelik" in n:
        d = {"fabric": [["Kumaş", "%100 Pamuk"]], "care": CARE["pamuk"]}
    elif "pantolon" in n or "tayt" in n:
        d = {"fabric": [["Kumaş", "%64 Polyester, %33 Viskon, %3 Elastan"]], "care": CARE["sentetik"]}
    elif "havlu" in n:
        d = {"fabric": [["Kumaş", "%100 Pamuk havlu"]], "care": CARE["pamuk"], "weight": "450 g/m²"}
    elif "nevresim" in n:
        d = {"fabric": [["Kumaş", "%100 Pamuk ranforce"]], "care": CARE["pamuk"]}
    else:
        d = {"fabric": [["Kumaş", "%100 Pamuk"]], "care": CARE["pamuk"], "weight": "160 g/m² penye"}
    if t in ("Bebek",):
        d["fabric"] = [["Kumaş", "%100 Pamuk (organik)"]] if "Kumaş" == d["fabric"][0][0] else d["fabric"]
        d["note"] = "Bebek cildine uygun, nikel içermeyen çıtçıt"
    if fit: d["fit"] = fit
    return d
DETAILS = {p["sku"]: details(p) for p in PRODUCTS}

out = {
    "generatedAt": TODAY.isoformat(),
    "note": "Bu dosyadaki tüm değerler sentetiktir (demo). Ürün adları, fiyatlar ve fotoğraflar lcw.com'dan.",
    "store": {"areaM2": 2 * (STORE["size"]["w"] / 10) * (STORE["size"]["h"] / 10), "floors": len(STORE["floors"]),
              "hours": "10:00–22:00", "city": "Mersin", "code": STORE.get("code", "LCY2")},
    "barcodes": barcodes, "backroom": backroom, "sales7": sales7, "reorder": reorder,
    "staff": STAFF, "beacons": BEACONS, "details": DETAILS,
    "analytics": {"days": days, "hourly": hourly, "hours": HOURS, "topQueries": topq, "zoneHeat": zone_heat, "devices": devices},
    "reports": reports,
}
js = ("// Sentetik operasyon verisi — tools/synth.py üretir, elle düzenleme.\n"
      "// Barkodlar, depo stoğu, satışlar, personel, beacon kaydı ve istatistikler UYDURMADIR (demo).\n"
      "window.SYNTH = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
(ROOT / "js/synth.js").write_text(js)
nb = sum(len(v) for v in barcodes.values())
print(f"js/synth.js: {nb} barkod, {len(STAFF)} personel, {len(BEACONS)} beacon, {len(days)} gün, {len(js)//1024} KB")
