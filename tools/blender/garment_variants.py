"""Reyon Bul — ürüne özel kıyafet modelleri (varyantlar) → models/g/<varyant>.glb + js/garment-variants.js

Ürün adındaki ifadelerden kalıp çıkarılır (yaka, kol, kalıp, boy, kapüşon, kapitone, paça…);
aynı özellikleri taşıyan ürünler aynı modeli paylaşır. Her varyant kumaş simülasyonuyla
askıda dökülür (build_garments.garment), ayrıntılar kumaşla birlikte kırışır.

Çalıştırma: blenv/bin/python tools/blender/garment_variants.py [--only anahtar ...] [--list]
"""
import json, hashlib, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import build_garments as BG
import bpy

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "models" / "g"
PRODUCTS = json.loads((Path(__file__).parent / "garment_products.json").read_text())


def low(s): return s.replace("İ", "i").replace("I", "ı").lower()


# ---------------------------------------------------------------- Addan kalıp çıkarımı
def variant_of(p):
    n, t, cat = low(p["name"]), p["type"], p["cat"]
    kid = t.startswith("kids") or cat in ("Çocuk", "Bebek")
    v = {"fam": {"kidsTee": "tee", "kidsSet": "sweater", "kidsCoat": "coat"}.get(t, t), "kid": kid}
    has = lambda *ws: any(w in n for w in ws)
    if v["fam"] in ("tee", "sweater", "shirt", "coat", "onesie"):
        v["neck"] = ("hood" if has("kapüşon") else "fur" if has("kürk") else "lapel" if has("kruvaze") else
                     "polo" if has("polo yaka") else "zip" if has("yarım balıkçı", "fermuarlı") else
                     "mock" if has("dik yaka", "balıkçı") else "shirt" if (has("gömlek yaka") or v["fam"] == "shirt") else
                     "v" if has("v yaka") else "crew")
        v["sleeve"] = ("short" if v["fam"] == "tee" and not has("uzun kollu", "body") else "long")
        if has("balon kol"): v["sleeve"] = "puff"
        v["fit"] = "over" if has("oversize", "relax", "loose") else "slim" if has("slim", "fitilli", "body") else "reg"
        v["len"] = "tunic" if has("tunik") else "short" if (v["fam"] == "coat" and has("mont", "ceket")) else "long" if has("kaban") else "std"
        v["quilt"] = has("şişme", "kapitone")
        v["zip"] = has("fermuarlı", "şişme") or (v["fam"] == "coat" and has("mont") and not has("deri", "kaşe"))
        v["belt"] = has("kuşaklı", "kemerli")
        v["pockets"] = v["fam"] == "coat"
        v["kangaroo"] = has("kapüşon") and v["fam"] == "sweater"
    elif v["fam"] == "dress":
        v["neck"] = "shirt" if has("gömlek elbise") else "mock" if has("dik yaka") else "crew"
        v["len"] = "mini" if has("mini") else "midi"
        v["cut"] = "a" if has("a kesim", "katkat", "şifon") else "straight"
        v["tiers"] = has("katkat"); v["ruffle"] = has("fırfır"); v["belt"] = has("kemerli", "kuşaklı")
        v["sleeve"] = "long" if has("triko", "sweat", "gömlek", "kadife", "şifon") else "none"
    elif v["fam"] == "pants":
        v["leg"] = ("wide" if has("wideleg", "geniş paça") else "flare" if has("flare", "ispanyol") else
                    "baggy" if has("baggy", "loose", "balloon") else "jogger" if has("jogger", "eşofman") else
                    "tight" if has("tayt", "dar fit", "skinny") else "straight")
        v["jean"] = has("jean"); v["elastic"] = has("lastikli", "eşofman", "tayt", "jogger"); v["pleat"] = has("pileli")
        v["sport"] = has("tayt", "eşofman")
    return v


def key_of(v):
    return v["fam"] + "-" + hashlib.md5(json.dumps(v, sort_keys=True).encode()).hexdigest()[:8]


# ---------------------------------------------------------------- Siluetler
def top_half(v):
    """9 noktalı yarım siluet: yaka ortası, yaka yanı, omuz, kol dirseği (dış), manşet dış,
    manşet iç, koltuk altı, etek yanı, etek ortası."""
    s = 0.7 if v["kid"] else 1.0
    fam = v["fam"]
    W = {"tee": 0.19, "sweater": 0.22, "shirt": 0.2, "coat": 0.24, "onesie": 0.11}[fam]
    if v["fit"] == "over": W *= 1.13
    if v["fit"] == "slim": W *= 0.92
    L = {"tee": 0.67, "sweater": 0.63, "shirt": 0.76, "coat": 0.82, "onesie": 0.4}[fam]
    L *= {"tunic": 1.18, "short": 0.86, "long": 1.22, "std": 1.0}[v["len"]]
    nw = {"crew": 0.075, "v": 0.08, "mock": 0.07, "polo": 0.075, "zip": 0.07, "hood": 0.085, "shirt": 0.065, "lapel": 0.09, "fur": 0.09}[v["neck"]]
    nd = {"crew": -0.04, "v": -0.12, "mock": -0.03, "polo": -0.06, "zip": -0.035, "hood": -0.05, "shirt": -0.09, "lapel": -0.14, "fur": -0.08}[v["neck"]]
    sh = (W * 0.9 + (0.03 if v["fit"] == "over" else 0), -0.03)
    if v["sleeve"] == "short":
        elbow, cuffO, cuffI, arm = (W + 0.08, -0.13), (W + 0.11, -0.17), (W + 0.05, -0.25), (W - 0.01, -0.2)
    else:
        sl = 0.6 if fam != "coat" else 0.66
        flare = 0.03 if v["sleeve"] == "puff" else 0.0
        elbow = (W + 0.07 + flare, -0.3)
        cuffO, cuffI, arm = (W + 0.11, -sl), (W + 0.05, -sl - 0.01), (W, -0.27)
    half = [(0, nd), (nw, 0), sh, elbow, cuffO, cuffI, arm, (W, -L), (0, -L - 0.01)]
    return [(x * s, y * s) for x, y in half], [(0, 1), (4, 5), (7, 8)]


def dress_half(v):
    L = 0.86 if v["len"] == "mini" else 1.08
    hem = 0.36 if v["cut"] == "a" else 0.25
    if v["sleeve"] == "long":
        half = [(0, -0.09 if v["neck"] != "mock" else -0.03), (0.07, 0), (0.15, -0.03), (0.22, -0.3), (0.26, -0.6), (0.2, -0.61), (0.15, -0.24), (0.14, -0.36), (hem, -L), (0, -L - 0.02)]
        return half, [(0, 1), (4, 5), (8, 9)]
    half = [(0, -0.1), (0.07, 0), (0.14, -0.03), (0.2, -0.12), (0.15, -0.17), (0.14, -0.36), (hem, -L), (0, -L - 0.02)]
    return half, [(0, 1), (3, 4), (6, 7)]


def pants_half(v):
    s = 0.72 if v["kid"] else 1.0
    leg = v["leg"]
    hip = {"baggy": 0.25, "wide": 0.23, "tight": 0.19}.get(leg, 0.22)
    o, i = {"wide": (0.27, 0.012), "flare": (0.25, 0.02), "baggy": (0.23, 0.025), "jogger": (0.17, 0.07), "tight": (0.155, 0.075), "straight": (0.21, 0.045)}[leg]
    knee = {"flare": (0.19, -0.62), "tight": (0.175, -0.62), "jogger": (0.2, -0.62)}.get(leg)
    half = [(0, 0), (0.2 if leg != "tight" else 0.18, 0), (hip, -0.28)] + ([knee] if knee else []) + [(o, -1.0), (i, -1.0), (0, -0.3)]
    n = len(half)
    return [(x * s, y * s) for x, y in half], [(0, 1), (n - 3, n - 2)]


# ---------------------------------------------------------------- Ayrıntılar
def span_at(poly, y):
    xs = []
    for i in range(len(poly)):
        (x1, y1), (x2, y2) = poly[i - 1], poly[i]
        if (y1 - y) * (y2 - y) <= 0 and y1 != y2:
            xs.append(x1 + (x2 - x1) * (y - y1) / (y2 - y1))
    return (min(xs), max(xs)) if len(xs) >= 2 else None


def details(v):
    R, P, B = BG.ribbon, BG.plate, BG.button
    def make(zf, half, poly, scale):
        D = []
        fam = v["fam"]
        H = half
        nk = [(-H[1][0], H[1][1]), H[0], H[1]]
        if fam == "pants":
            sport = v.get("sport")
            for sd in (1, -1):
                D.append(R(f"wb{sd}", [(-H[1][0], -0.024), (H[1][0], -0.024)], 0.05 if (v["elastic"] or sport) else 0.042, zf, 0.0015, sd, 6 if v["elastic"] else 0, 0.9))
            n = len(H)
            if not sport:
                if v["jean"] or v["leg"] in ("straight", "wide", "flare", "baggy"):
                    D.append(B("btn", 0.0, -0.024, zf, 0.008, 1, 0.45))
                    D.append(R("fly", [(0.035, -0.05), (0.035, -0.19), (0.015, -0.23), (0.0, -0.24)], 0.004, zf, 0.0012, 1, 0, 0.72))
                    for lx in (-0.17, -0.06, 0.06, 0.17):
                        for sd in (1, -1):
                            D.append(P(f"loop{sd}{lx}", [(lx - 0.006, 0.0), (lx + 0.006, 0.0), (lx + 0.006, -0.05), (lx - 0.006, -0.05)], zf, 0.0035, sd, 0.9, 0.002))
                for mx in (1, -1):
                    D.append(R(f"pk{mx}", [(mx * 0.115, -0.048), (mx * 0.16, -0.08), (mx * 0.2, -0.135)], 0.005, zf, 0.0012, 1, 0, 0.72))
                    if v["jean"]:
                        D.append(P(f"bpk{mx}", [(mx * 0.06, -0.11), (mx * 0.17, -0.11), (mx * 0.165, -0.25), (mx * 0.115, -0.275), (mx * 0.065, -0.25)][:: (1 if mx > 0 else -1)], zf, 0.0015, -1, 0.93, 0.0015))
                if v["pleat"]:
                    for mx in (1, -1):
                        D.append(R(f"pleat{mx}", [(mx * 0.09, -0.048), (mx * 0.1, -0.2)], 0.004, zf, 0.0015, 1, 0, 0.8))
            if v["elastic"] or sport:
                D.append(R("drawL", [(-0.02, -0.03), (-0.025, -0.12)], 0.005, zf, 0.004, 1, 0, 0.95))
                D.append(R("drawR", [(0.02, -0.03), (0.026, -0.13)], 0.005, zf, 0.004, 1, 0, 0.95))
            for mx in (1, -1):
                o, i = H[n - 3], H[n - 2]
                c = [(mx * o[0], o[1]), (mx * i[0], i[1])]
                for sd in (1, -1):
                    w = 0.06 if v["leg"] == "jogger" else 0.02
                    D.append(R(f"hem{sd}{mx}", c if mx < 0 else c[::-1], w, zf, 0.0012, sd, 6 if v["leg"] == "jogger" else 0, 0.88, -w / 2))
            return D
        # --- üst giysiler ve elbiseler
        neck = v.get("neck", "crew")
        if neck in ("crew", "v", "mock", "zip", "hood"):
            ribs = 4 if fam == "sweater" or neck == "mock" else 2
            w = 0.05 if neck == "mock" else 0.024
            for sd in (1, -1):
                D.append(R(f"neck{sd}", nk, w, zf, 0.002 if neck == "mock" else 0.0012, sd, ribs, 0.9, -w / 2 if neck != "mock" else 0.0))
        if neck in ("shirt", "polo"):
            for mx in (1, -1):
                k = 0.75 if neck == "polo" else 1.0
                flap = [(0.06 * k, 0.0), (0.09 * k, -0.025), (0.035 * k, -0.12 * k), (0.006, -0.095 * k)]
                fl = [(mx * x, y) for x, y in flap]
                D.append(P(f"collar{mx}", fl if mx > 0 else fl[::-1], zf, 0.003, 1, 0.97))
            D.append(P("collarb", [(-0.065, 0.0), (0.065, 0.0), (0.06, -0.035), (-0.06, -0.035)], zf, 0.003, -1, 0.97))
            bottom = H[-1][1] + 0.02 if neck == "shirt" else -0.2
            D.append(R("placket", [(0, H[0][1]), (0, bottom)], 0.03, zf, 0.0012, 1, 0, 0.93))
            y = H[0][1] - 0.035
            while y > bottom + 0.04:
                D.append(B(f"b{y:.2f}", 0, y, zf, 0.0065, 1, 0.55)); y -= 0.095 if neck == "shirt" else 0.06
            if neck == "shirt" and fam == "shirt":
                D.append(P("pocket", [(0.06, -0.16), (0.15, -0.16), (0.15, -0.27), (0.105, -0.29), (0.06, -0.27)], zf, 0.0015, 1, 0.95, 0.0015))
        if neck == "zip":
            D.append(R("zip", [(0, H[0][1] + 0.01), (0, -0.24)], 0.009, zf, 0.0018, 1, 0, 0.35))
            D.append(P("puller", [(0.004, -0.02), (0.012, -0.02), (0.012, -0.05), (0.004, -0.05)], zf, 0.004, 1, 0.3, 0.002))
        if neck == "lapel":
            for mx in (1, -1):
                lap = [(0.09, 0.0), (0.17, -0.07), (0.13, -0.12), (0.075, -0.34), (0.005, -0.16), (0.04, -0.05)]
                fl = [(mx * x, y) for x, y in lap]
                D.append(P(f"lapel{mx}", fl if mx > 0 else fl[::-1], zf, 0.004, 1, 0.9, 0.004))
                for yb in (-0.4, -0.55, -0.7):
                    D.append(B(f"b{mx}{yb}", mx * 0.075, yb, zf, 0.011, 1, 0.38))
        if neck == "fur":
            for sd in (1, -1):
                D.append(R(f"fur{sd}", [(-0.12, -0.02), (-0.07, -0.1), (0, -0.14), (0.07, -0.1), (0.12, -0.02)], 0.07, zf, 0.012, sd, 9, 1.0))
        if neck == "hood":
            hood = [(-0.12, 0.0), (0.12, 0.0), (0.13, -0.15), (0.08, -0.3), (0, -0.33), (-0.08, -0.3), (-0.13, -0.15)]
            D.append(P("hood", hood, zf, 0.006, -1, 0.92, 0.005))
            D.append(R("hoodrim", [(-0.085, 0.0), (0, 0.025), (0.085, 0.0)], 0.03, zf, 0.004, 1, 3, 0.88))
            D.append(R("drawL", [(-0.04, -0.03), (-0.045, -0.2)], 0.006, zf, 0.004, 1, 0, 0.95))
            D.append(R("drawR", [(0.04, -0.03), (0.046, -0.21)], 0.006, zf, 0.004, 1, 0, 0.95))
        # kol manşetleri
        if fam != "dress" or v.get("sleeve") == "long":
            ci = (4, 5)
            for mx in (1, -1):
                c = [(mx * H[ci[0]][0], H[ci[0]][1]), (mx * H[ci[1]][0], H[ci[1]][1])]
                w = 0.05 if fam in ("sweater", "coat") else 0.024
                for sd in (1, -1):
                    D.append(R(f"cuff{sd}{mx}", c if mx > 0 else c[::-1], w, zf, 0.0012, sd, 5 if fam == "sweater" else 0, 0.88, -w / 2))
        # etek ucu
        hy = H[-1][1]
        sp = span_at(poly, hy + 0.03)
        if sp:
            w = 0.055 if fam == "sweater" else 0.024
            for sd in (1, -1):
                D.append(R(f"hem{sd}", [(sp[0] + 0.01, hy + 0.012 + w / 2), (sp[1] - 0.01, hy + 0.012 + w / 2)], w, zf, 0.0012, sd, 10 if fam == "sweater" else 0, 0.88))
        # kapitone kanallar
        if v.get("quilt"):
            y = -0.12
            while y > hy + 0.06:
                sp = span_at(poly, y)
                if sp:
                    for sd in (1, -1):
                        D.append(R(f"q{sd}{y:.2f}", [(sp[0] + 0.012, y), (sp[1] - 0.012, y)], 0.006, zf, 0.0008, sd, 0, 0.72))
                y -= 0.095
        if v.get("zip") and neck not in ("zip",):
            D.append(R("zipC", [(0, H[0][1]), (0, hy + 0.01)], 0.008, zf, 0.0018, 1, 0, 0.35))
        if v.get("belt"):
            by = -0.42 if fam != "dress" else -0.36
            sp = span_at(poly, by)
            if sp:
                for sd in (1, -1):
                    D.append(R(f"belt{sd}", [(sp[0] + 0.005, by), (sp[1] - 0.005, by)], 0.035, zf, 0.003, sd, 0, 0.9))
                D.append(R("tieL", [(0.03, by), (0.06, by - 0.18)], 0.03, zf, 0.006, 1, 0, 0.9))
                D.append(R("tieR", [(0.04, by), (0.0, by - 0.2)], 0.03, zf, 0.007, 1, 0, 0.9))
        if v.get("pockets"):
            for mx in (1, -1):
                pf = [(0.12, -0.55), (0.24, -0.55), (0.24, -0.6), (0.12, -0.6)]
                pf = [(mx * x, y) for x, y in pf]
                D.append(P(f"pflap{mx}", pf if mx > 0 else pf[::-1], zf, 0.0025, 1, 0.88, 0.003))
        if v.get("kangaroo"):
            D.append(P("kangaroo", [(-0.13, -0.4), (0.13, -0.4), (0.16, -0.58), (-0.16, -0.58)], zf, 0.002, 1, 0.92, 0.002))
        if v.get("tiers"):
            for ty in (-0.62, -0.84):
                sp = span_at(poly, ty)
                if sp:
                    for sd in (1, -1):
                        D.append(R(f"tier{sd}{ty}", [(sp[0] + 0.01, ty), (sp[1] - 0.01, ty)], 0.03, zf, 0.003, sd, 6, 0.9))
        if v.get("ruffle"):
            sp = span_at(poly, hy + 0.04)
            if sp:
                for sd in (1, -1):
                    D.append(R(f"ruf{sd}", [(sp[0] + 0.01, hy + 0.04), (sp[1] - 0.01, hy + 0.04)], 0.06, zf, 0.004, sd, 8, 0.92))
        return D
    return make


def build(key, v):
    BG.clear()
    fam = v["fam"]
    if fam == "pants": half, opens = pants_half(v); fab = "pants"
    elif fam == "dress": half, opens = dress_half(v); fab = "dress"
    else:
        half, opens = top_half(v)
        fab = fam if fam in BG.FABRIC else "tee"
        if v.get("quilt"): fab = "coat"
    ob = BG.garment(key, fam if fam in BG.SIL else "tee", 1.0, half=half, opens=opens, fab=fab, extra=details(v))
    nf = len(ob.data.polygons)
    hi = BG.lod(ob, min(1.0, 6500 / nf), "_hi")
    bpy.data.objects.remove(ob)
    hi.name = key; hi.data.name = key
    for o in list(bpy.context.scene.objects):
        if o is not None: o.select_set(o == hi)
    path = OUT / f"{key}.glb"
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True, export_materials="NONE",
                              export_yup=False, export_apply=True, export_vertex_color="ACTIVE")
    return path


def main():
    args = sys.argv[1:]
    variants, mapping = {}, {}
    for p in PRODUCTS:
        v = variant_of(p); k = key_of(v)
        variants[k] = v; mapping[p["sku"]] = k
    print(f"{len(PRODUCTS)} ürün → {len(variants)} varyant")
    if "--list" in args:
        for k, v in variants.items(): print(k, json.dumps(v, ensure_ascii=False))
        return
    only = set(a for a in args if not a.startswith("--"))
    OUT.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    shard = next((a for a in args if a.startswith("--shard=")), None)
    si, sn = (map(int, shard.split("=")[1].split("/")) if shard else (0, 1))
    for i, (k, v) in enumerate(variants.items()):
        if only and k not in only: continue
        if i % sn != si: continue
        if (OUT / f"{k}.glb").exists() and "--force" not in args: continue
        path = build(k, v)
        print(f"  [{i + 1}/{len(variants)}] {k}: {path.stat().st_size // 1024} KB ({time.time() - t0:.0f} sn)", flush=True)
    js = ("// Ürün → kıyafet varyantı (tools/blender/garment_variants.py üretir)\n"
          "window.GARMENT_VARIANTS = " + json.dumps(mapping, separators=(",", ":")) + ";\n"
          "window.GARMENT_VARIANT_INFO = " + json.dumps(variants, ensure_ascii=False, separators=(",", ":")) + ";\n")
    (ROOT / "js" / "garment-variants.js").write_text(js)
    print("Yazıldı: js/garment-variants.js")


if __name__ == "__main__":
    main()
