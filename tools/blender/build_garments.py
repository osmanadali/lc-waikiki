"""Reyon Bul — Blender ile giysi ve ürün modelleri (garments.glb)

Çalıştırma (Blender'ın Python modülü bpy ile; arayüz gerekmez):
    python -m venv blenv && blenv/bin/pip install bpy==5.3.0
    blenv/bin/python tools/blender/build_garments.py [tip ...]

Askılı giysiler (tişört, gömlek, kazak, kaban, elbise, pantolon, tulum, çocuk):
  1. Siluet (js/catalog.js → silhouettes.json) eşit aralıklı kenar noktaları + iç ızgara ile
     kısıtlı Delaunay üçgenlemesine çevrilir (temiz, düzgün ağ).
  2. Ön ve arka panel kenarlardan dikilir (açıklıklar hariç: yaka, kol ağzı, etek ucu, paça),
     iç kısım kenara uzaklığa göre yastık gibi şişirilir → gövde hacmi.
  3. Omuzlar (pantolonda bel) askıya sabitlenir; kumaş simülasyonu yerçekimiyle döker:
     kollar sarkar, etek ve paçalar kırışır.
  4. UV = kumaşın düz (simülasyon öncesi) konumu (metre) → uygulamadaki kumaş dokusu oturur.
  5. İki ayrıntı düzeyi: <tip> (raf önizleme) ve <tip>_lod (mağaza haritası, yüzlerce kopya).
Diğerleri (ayakkabı, bot, çanta, katlı ürün, askı): kafes + alt bölümleme (subdivision).

Koordinat: x sağ, y yukarı, z ön; birim metre. Askılı ürünlerde kanca noktası (0,0,0).
"""
import bpy, bmesh, json, math, sys, time
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = json.loads((Path(__file__).parent / "silhouettes.json").read_text())
SIL, HANG = DATA["SIL"], DATA["HANG"]
OUT = ROOT / "models" / "garments.glb"

# Açık kenarlar (yarım siluetteki nokta indisleri) ve kumaş karakteri
OPEN = {
    "tee": [(0, 1), (3, 4), (6, 7)], "shirt": [(0, 1), (4, 5), (7, 8)], "sweater": [(0, 1), (4, 5), (7, 8)],
    "coat": [(0, 1), (4, 5), (7, 8)], "dress": [(0, 1), (3, 4), (6, 7)], "pants": [(0, 1), (3, 4)],
    "onesie": [(0, 1), (3, 4), (7, 8)],
}
# kalınlık (iki panel arası, m), eğilme sertliği, kütle, iç basınç
FABRIC = {
    "tee": (0.05, 0.4, 0.18, 1.2), "shirt": (0.045, 1.2, 0.2, 1.0), "sweater": (0.07, 0.8, 0.3, 1.6),
    "coat": (0.09, 6.0, 0.5, 2.2), "dress": (0.05, 0.3, 0.2, 0.9), "pants": (0.05, 2.0, 0.35, 1.0),
    "onesie": (0.045, 0.5, 0.12, 1.2),
}
Y_OFF = -0.055          # siluetin üstü kancanın 5,5 cm altında (uygulamadaki ile aynı)


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.gravity = (0.0, -9.81, 0.0)        # bizim eksenimizde yukarı = +y
    sc.render.fps = 30
    return sc


def full_outline(sil, s):
    half = [(x * s, y * s) for x, y in SIL[sil]]
    mirror = [(-x, y) for x, y in reversed(half) if x != 0]
    return half, half + mirror


def resample(poly, step, open_segs_half, nhalf):
    """Kapalı çokgeni eşit aralıklarla örnekle; her nokta için 'açık kenar' bayrağı."""
    n = len(poly)
    # tam çokgendeki kenar k: poly[k] → poly[k+1]; yarım indisle eşle
    def is_open(k):
        a, b = k, (k + 1) % n
        def h(i):  # tam indis → yarım indis (aynalı taraf)
            return i if i < nhalf else (n - i)
        ha, hb = h(a), h(b)
        return (min(ha, hb), max(ha, hb)) in open_segs_half or (ha, hb) in open_segs_half or (hb, ha) in open_segs_half
    pts, flags = [], []
    for k in range(n):
        a, b = Vector(poly[k]), Vector(poly[(k + 1) % n])
        L = (b - a).length
        m = max(1, round(L / step))
        op = is_open(k)
        for j in range(m):
            pts.append(a.lerp(b, j / m))
            flags.append(op and j > 0)            # köşe noktaları dikili kalsın
    return pts, flags


def point_in_poly(p, poly):
    x, y, inside = p[0], p[1], False
    for i in range(len(poly)):
        (x1, y1), (x2, y2) = poly[i], poly[i - 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1 + 1e-12) + x1:
            inside = not inside
    return inside


def dist_to_poly(p, poly):
    best = 1e9
    for i in range(len(poly)):
        a, b = Vector(poly[i - 1]), Vector(poly[i])
        ab = b - a
        t = max(0, min(1, (Vector(p) - a).dot(ab) / (ab.length_squared or 1)))
        best = min(best, (Vector(p) - (a + ab * t)).length)
    return best


# ---------------------------------------------------------------- Ayrıntı parçaları (simülasyondan önce düz kumaşa)
def set_shade(ob, shade):
    me = ob.data
    ca = me.color_attributes.get("Col") or me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    for d in ca.data: d.color = (shade, shade, shade, 1.0)
    me.color_attributes.active_color = ca


def mk(name, verts, faces, shade=1.0, solid=0.0):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.validate()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    if solid:
        m = ob.modifiers.new("sol", "SOLIDIFY"); m.thickness = solid; m.offset = 1.0
        with bpy.context.temp_override(object=ob, active_object=ob):
            bpy.ops.object.modifier_apply(modifier="sol")
    for p in ob.data.polygons: p.use_smooth = True
    set_shade(ob, shade)
    lay = ob.data.uv_layers.new(name="UVMap")
    for poly in ob.data.polygons:
        for li in poly.loop_indices:
            co = ob.data.vertices[ob.data.loops[li].vertex_index].co
            lay.data[li].uv = (co.x, co.y - Y_OFF)
    return ob


def ribbon(name, pts, width, zf, lift, side=1, ribs=0, shade=0.92, inset=0.0):
    """Çizgi boyunca kumaş şerit (bant, biye, dikiş). ribs>0: ribana (enine oluklar)."""
    P = [Vector(p) for p in pts]
    # yoğunlaştır
    dense = []
    for a, b in zip(P, P[1:]):
        m = max(1, int((b - a).length / 0.008))
        dense += [a.lerp(b, k / m) for k in range(m)]
    dense.append(P[-1])
    cols = max(2, 2 * ribs + 1)
    verts, faces = [], []
    for i, c in enumerate(dense):
        t = (dense[min(i + 1, len(dense) - 1)] - dense[max(i - 1, 0)]).normalized()
        n = Vector((-t.y, t.x))
        base = c + n * inset
        for j in range(cols):
            u = j / (cols - 1) - 0.5
            q = base + n * (u * width)
            rib = (0.0014 if (ribs and j % 2) else 0.0)
            z = side * (zf(q.x, q.y) + lift + rib)
            verts.append((q.x, q.y + Y_OFF, z))
    for i in range(len(dense) - 1):
        for j in range(cols - 1):
            a, b = i * cols + j, (i + 1) * cols + j
            f = [a, b, b + 1, a + 1]
            faces.append(f if side > 0 else f[::-1])
    return mk(name, verts, faces, shade, 0.0)


def plate(name, outline, zf, lift, side=1, shade=0.95, solid=0.0025):
    """Kumaş üstüne düz parça (yaka kanadı, cep, kapak)."""
    out = delaunay_2d_cdt([Vector(p) for p in outline], [], [list(range(len(outline)))], 1, 1e-6)
    vco, faces = out[0], out[2]
    # biraz yoğunlaştırılmış ızgara noktası ekleyip tekrar üçgenle (eğilsin diye)
    xs = [p[0] for p in outline]; ys = [p[1] for p in outline]
    extra = []
    y = min(ys)
    while y < max(ys):
        x = min(xs)
        while x < max(xs):
            if point_in_poly((x, y), outline) and dist_to_poly((x, y), outline) > 0.006: extra.append(Vector((x, y)))
            x += 0.012
        y += 0.012
    out = delaunay_2d_cdt([Vector(p) for p in outline] + extra, [], [list(range(len(outline)))], 1, 1e-6)
    vco, faces = out[0], out[2]
    verts = [(v.x, v.y + Y_OFF, side * (zf(v.x, v.y) + lift)) for v in vco]
    faces = [list(f) if side > 0 else list(f)[::-1] for f in faces]
    return mk(name, verts, faces, shade, solid)


def button(name, x, y, zf, r=0.0075, side=1, shade=0.42):
    n = 14
    z0 = side * (zf(x, y) + 0.0015)
    verts = [(x, y + Y_OFF, z0 + side * 0.0035)]
    for k in range(n):
        a = 2 * math.pi * k / n
        verts.append((x + r * math.cos(a), y + Y_OFF + r * math.sin(a), z0 + side * 0.003))
        verts.append((x + r * math.cos(a), y + Y_OFF + r * math.sin(a), z0))
    faces = []
    for k in range(n):
        a, b = 1 + 2 * k, 1 + 2 * ((k + 1) % n)
        faces.append([0, a, b] if side > 0 else [0, b, a])
        faces.append([a, a + 1, b + 1, b] if side > 0 else [a, b, b + 1, a + 1])
    return mk(name, verts, faces, shade)


def mirror_pts(pts): return [(-x, y) for x, y in pts]


def details_for(sil, s, zf, half):
    """Siluete göre ayrıntılar (yarım siluet indisleri catalog.js SIL ile aynı)."""
    D = []
    H = [(x, y) for x, y in half]
    def line_inset(a, b, d):   # a→b kenarını içe kaydır
        return [a, b]
    if sil in ("tee", "sweater", "shirt", "coat", "dress", "onesie"):
        nk = [(-H[1][0], H[1][1]), H[0], H[1]]
        if sil != "shirt" and sil != "coat":
            ribs = 4 if sil == "sweater" else 2
            D.append(ribbon("neck_f", nk, 0.022 * s, zf, 0.0012, 1, ribs, 0.9, -0.011 * s))
            D.append(ribbon("neck_b", nk, 0.022 * s, zf, 0.0012, -1, ribs, 0.9, -0.011 * s))
    if sil == "tee":
        for sd in (1, -1):
            for mx in (1, -1):
                c = [(mx * H[3][0], H[3][1]), (mx * H[4][0], H[4][1])]
                D.append(ribbon(f"cuff{sd}{mx}", c if mx > 0 else c[::-1], 0.022 * s, zf, 0.001, sd, 0, 0.92, -0.011 * s))
            D.append(ribbon(f"hem{sd}", [(-H[6][0], H[6][1]), (0, H[7][1]), (H[6][0], H[6][1])][::-1], 0.024 * s, zf, 0.001, sd, 0, 0.93, -0.012 * s))
    if sil == "sweater":
        for sd in (1, -1):
            for mx in (1, -1):
                c = [(mx * H[4][0], H[4][1]), (mx * H[5][0], H[5][1])]
                D.append(ribbon(f"cuff{sd}{mx}", c if mx > 0 else c[::-1], 0.05 * s, zf, 0.0012, sd, 5, 0.88, -0.025 * s))
            D.append(ribbon(f"hem{sd}", [(-H[7][0], H[7][1]), (0, H[8][1]), (H[7][0], H[7][1])][::-1], 0.055 * s, zf, 0.0012, sd, 12, 0.88, -0.027 * s))
    if sil == "shirt":
        for mx in (1, -1):
            flap = [(0.06, 0.0), (0.085, -0.025), (0.03, -0.125), (0.006, -0.095)]
            fl = [(mx * x * s, y * s) for x, y in flap]
            D.append(plate(f"collar{mx}", fl if mx > 0 else fl[::-1], zf, 0.003, 1, 0.97))
            for sd in (1, -1):
                c = [(mx * H[4][0], H[4][1]), (mx * H[5][0], H[5][1])]
                D.append(ribbon(f"cuff{sd}{mx}", c if mx > 0 else c[::-1], 0.06 * s, zf, 0.0015, sd, 0, 0.94, -0.03 * s))
        D.append(plate("collar_back", [(-0.065 * s, 0.0), (0.065 * s, 0.0), (0.06 * s, -0.035 * s), (-0.06 * s, -0.035 * s)], zf, 0.003, -1, 0.97))
        D.append(ribbon("placket", [(0, -0.09 * s), (0, H[8][1] + 0.01)], 0.032 * s, zf, 0.0012, 1, 0, 0.93))
        y = -0.13 * s
        while y > H[8][1] + 0.05:
            D.append(button(f"b{y:.2f}", 0, y, zf, 0.0065 * s, 1, 0.55)); y -= 0.1 * s
        D.append(plate("pocket", [(0.06 * s, -0.16 * s), (0.15 * s, -0.16 * s), (0.15 * s, -0.27 * s), (0.105 * s, -0.29 * s), (0.06 * s, -0.27 * s)], zf, 0.0015, 1, 0.95, 0.0015))
    if sil == "coat":
        for mx in (1, -1):
            lap = [(0.09, 0.0), (0.17, -0.07), (0.13, -0.12), (0.075, -0.34), (0.005, -0.16), (0.04, -0.05)]
            fl = [(mx * x * s, y * s) for x, y in lap]
            D.append(plate(f"lapel{mx}", fl if mx > 0 else fl[::-1], zf, 0.004, 1, 0.9, 0.004))
            for yb in (-0.40, -0.55, -0.70):
                D.append(button(f"b{mx}{yb}", mx * 0.075 * s, yb * s, zf, 0.011 * s, 1, 0.38))
            pf = [(0.13, -0.60), (0.26, -0.60), (0.26, -0.655), (0.13, -0.655)]
            pf = [(mx * x * s, y * s) for x, y in pf]
            D.append(plate(f"pflap{mx}", pf if mx > 0 else pf[::-1], zf, 0.0025, 1, 0.88, 0.003))
            for sd in (1, -1):
                c = [(mx * H[4][0], H[4][1]), (mx * H[5][0], H[5][1])]
                D.append(ribbon(f"cuff{sd}{mx}", c if mx > 0 else c[::-1], 0.07 * s, zf, 0.002, sd, 0, 0.9, -0.035 * s))
        D.append(plate("collar_back", [(-0.1 * s, 0.0), (0.1 * s, 0.0), (0.09 * s, -0.07 * s), (-0.09 * s, -0.07 * s)], zf, 0.004, -1, 0.9, 0.004))
    if sil == "dress":
        wy = -0.36 * s
        for sd in (1, -1):
            D.append(ribbon(f"waist{sd}", [(-0.135 * s, wy), (0.135 * s, wy)], 0.014 * s, zf, 0.0012, sd, 0, 0.86))
        for sd in (1, -1):
            for mx in (1, -1):
                c = [(mx * H[3][0], H[3][1]), (mx * H[4][0], H[4][1])]
                D.append(ribbon(f"arm{sd}{mx}", c if mx > 0 else c[::-1], 0.014 * s, zf, 0.001, sd, 0, 0.9, -0.007 * s))
    if sil == "pants":
        for sd in (1, -1):
            D.append(ribbon(f"wb{sd}", [(-0.2 * s, -0.024 * s), (0.2 * s, -0.024 * s)], 0.046 * s, zf, 0.0015, sd, 0, 0.92))
            for lx in (-0.17, -0.06, 0.06, 0.17):
                D.append(plate(f"loop{sd}{lx}", [(lx * s - 0.006, 0.0), (lx * s + 0.006, 0.0), (lx * s + 0.006, -0.052 * s), (lx * s - 0.006, -0.052 * s)], zf, 0.0035, sd, 0.9, 0.002))
        D.append(button("btn", 0.0, -0.024 * s, zf, 0.008 * s, 1, 0.45))
        D.append(ribbon("fly", [(0.035 * s, -0.05 * s), (0.035 * s, -0.2 * s), (0.015 * s, -0.24 * s), (0.0, -0.25 * s)], 0.004, zf, 0.0012, 1, 0, 0.72))
        for mx in (1, -1):
            pk = [(mx * 0.115 * s, -0.048 * s), (mx * 0.16 * s, -0.08 * s), (mx * 0.205 * s, -0.135 * s)]
            D.append(ribbon(f"pk{mx}", pk, 0.005, zf, 0.0012, 1, 0, 0.72))
            D.append(plate(f"bpk{mx}", [(mx * 0.06 * s, -0.11 * s), (mx * 0.17 * s, -0.11 * s), (mx * 0.165 * s, -0.25 * s), (mx * 0.115 * s, -0.275 * s), (mx * 0.065 * s, -0.25 * s)][:: (1 if mx > 0 else -1)], zf, 0.0015, -1, 0.93, 0.0015))
            for sd in (1, -1):
                c = [(mx * H[3][0], H[3][1]), (mx * H[4][0], H[4][1])]
                D.append(ribbon(f"hemleg{sd}{mx}", c if mx < 0 else c[::-1], 0.02 * s, zf, 0.001, sd, 0, 0.9, -0.01 * s))
    if sil == "onesie":
        for k in range(3):
            D.append(button(f"snap{k}", 0, (-0.08 - 0.05 * k) * s, zf, 0.006, 1, 0.8))
    return D


def garment(name, sil, scale, half=None, opens=None, fab=None, extra=None):
    """half/opens/fab/extra verilirse ürüne özel varyant: özel siluet (metre), açık kenarlar,
    kumaş karakteri ve ayrıntı fonksiyonu extra(zf, half, poly, scale) → [nesneler]."""
    t0 = time.time()
    key = fab or sil
    thick, bend, mass, press = FABRIC[key]
    thick *= scale ** 0.5
    if half is None:
        half, poly = full_outline(sil, scale)
    else:
        half = [tuple(p) for p in half]
        poly = half + [(-x, y) for x, y in reversed(half) if x != 0]
    step = 0.0095 * (scale ** 0.7)
    bpts, bopen = resample(poly, step, set(opens if opens is not None else OPEN[key]), len(half))
    nb = len(bpts)
    # iç ızgara (altıgen düzen)
    xs = [p[0] for p in poly]; ys = [p[1] for p in poly]
    inner = []
    row = 0
    y = min(ys) + step * 0.5
    while y < max(ys):
        x = min(xs) + (step * 0.5 if row % 2 else 0)
        while x < max(xs):
            if point_in_poly((x, y), poly) and dist_to_poly((x, y), poly) > step * 0.6:
                inner.append(Vector((x, y)))
            x += step
        y += step * 0.866; row += 1
    verts2 = bpts + inner
    out = delaunay_2d_cdt([v.to_2d() for v in verts2], [], [list(range(nb))], 1, 1e-6)
    vco, faces, orig_v = out[0], out[2], out[3]
    # çıktı köşelerini giriş indisleriyle eşle
    idx_of = {}
    for oi, origs in enumerate(orig_v):
        for o in origs:
            idx_of[o] = oi
    is_boundary = [False] * len(vco)
    is_open_b = [False] * len(vco)
    for i in range(nb):
        if i in idx_of:
            is_boundary[idx_of[i]] = True
            is_open_b[idx_of[i]] = bopen[i]

    # 3B: ön (+z) ve arka (−z) panel; dikili kenar ortak, açık kenar hafif aralıklı
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    front, back = [], []
    shared = {}
    for i, co in enumerate(vco):
        d = 0.0 if is_boundary[i] else dist_to_poly(co, poly)
        bulge = (thick / 2) * min(1.0, d / (0.06 * scale ** 0.5)) ** 0.55
        if is_boundary[i] and not is_open_b[i]:
            v = bm.verts.new((co.x, co.y + Y_OFF, 0.0))
            front.append(v); back.append(v); shared[i] = v
        else:
            z = 0.006 if is_boundary[i] else bulge
            front.append(bm.verts.new((co.x, co.y + Y_OFF, z)))
            back.append(bm.verts.new((co.x, co.y + Y_OFF, -z)))
    for f in faces:
        for side, arr, rev in ((0, front, False), (1, back, True)):
            vs = [arr[k] for k in (reversed(f) if rev else f)]
            if len(set(vs)) < 3:
                continue
            try:
                face = bm.faces.new(vs)
            except ValueError:
                continue
            for loop in face.loops:
                c = loop.vert.co
                loop[uv_layer].uv = (c.x, c.y - Y_OFF)
    bm.normal_update()
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)

    # Sabitleme: omuz çizgisi (siluetin üst kenarı) ya da pantolon beli
    pin = ob.vertex_groups.new(name="pin")
    top = [(x, y) for x, y in half[:3]]           # yaka ucu → omuz
    def top_y(x):
        ax = abs(x)
        for (x1, y1), (x2, y2) in zip(top, top[1:]):
            if min(x1, x2) <= ax <= max(x1, x2) and x2 != x1:
                return y1 + (y2 - y1) * (ax - x1) / (x2 - x1)
        return None
    pins = []
    shoulder_x = half[2][0]
    for v in me.vertices:
        x, y = v.co.x, v.co.y - Y_OFF
        if key == "pants":
            if y > -0.025 * scale: pins.append(v.index)
        else:
            ty = top_y(x)
            if ty is not None and abs(x) <= shoulder_x * 0.92 and y > ty - 0.022 * scale and abs(x) > 0.02:
                pins.append(v.index)
    pin.add(pins, 1.0, "REPLACE")

    set_shade(ob, 1.0)
    def zf(x, y):
        d = dist_to_poly((x, y), poly)
        return (thick / 2) * min(1.0, d / (0.06 * scale ** 0.5)) ** 0.55
    parts = extra(zf, half, poly, scale) if extra else details_for(sil, scale, zf, half)

    # Kumaş simülasyonu
    mod = ob.modifiers.new("cloth", "CLOTH")
    cs = mod.settings
    cs.quality = 8
    cs.mass = mass
    cs.air_damping = 2.0
    cs.tension_stiffness = 20; cs.compression_stiffness = 20; cs.shear_stiffness = 8
    cs.bending_stiffness = bend
    cs.vertex_group_mass = "pin"
    cs.pin_stiffness = 1.0
    cs.use_pressure = True
    cs.uniform_pressure_force = press
    cs.pressure_factor = 1.0
    cc = mod.collision_settings
    cc.use_collision = False
    cc.use_self_collision = True
    cc.self_distance_min = 0.004
    mod.point_cache.frame_start = 1
    mod.point_cache.frame_end = 70
    sc = bpy.context.scene
    sc.frame_set(1)
    for pt in parts:                       # ayrıntıları kumaşa bağla: kumaşla birlikte dökülsün
        sd = pt.modifiers.new("sd", "SURFACE_DEFORM"); sd.target = ob; sd.falloff = 4
        with bpy.context.temp_override(object=pt, active_object=pt):
            bpy.ops.object.surfacedeform_bind(modifier="sd")
    for fr in range(1, 71):
        sc.frame_set(fr)
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    me2 = bpy.data.meshes.new_from_object(ev)
    finals = []
    for pt in parts:
        pm = bpy.data.meshes.new_from_object(pt.evaluated_get(dg))
        po = bpy.data.objects.new(pt.name + "_f", pm); bpy.context.collection.objects.link(po)
        finals.append(po)
    for pt in parts: bpy.data.objects.remove(pt)
    ob.modifiers.clear()
    ob.data = me2
    bpy.data.meshes.remove(me)
    if finals:
        ob = join([ob] + finals, name)
        me2 = ob.data
    for p in me2.polygons:
        p.use_smooth = True
    print(f"  {name}: {len(me2.vertices)} köşe, {len(me2.polygons)} yüz, {time.time() - t0:.1f} sn")
    return ob


def lod(ob, ratio, suffix):
    c = ob.copy(); c.data = ob.data.copy(); c.name = ob.name + suffix
    bpy.context.collection.objects.link(c)
    d = c.modifiers.new("dec", "DECIMATE"); d.ratio = ratio
    bpy.context.view_layer.objects.active = c
    with bpy.context.temp_override(object=c, active_object=c):
        bpy.ops.object.modifier_apply(modifier="dec")
    return c


# ---------------------------------------------------------------- Katı ürünler (kafes + alt bölümleme)
def subd_object(name, verts, faces, levels=2, crease_edges=()):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    m = ob.modifiers.new("s", "SUBSURF"); m.levels = levels; m.render_levels = levels
    bpy.context.view_layer.objects.active = ob
    with bpy.context.temp_override(object=ob, active_object=ob):
        bpy.ops.object.modifier_apply(modifier="s")
    for p in ob.data.polygons: p.use_smooth = True
    return ob


def box_cage(nx, ny, nz, f):
    """nx×ny×nz kafes; f(i,j,k) → (x,y,z). Yalnızca dış yüzeyler."""
    idx, verts = {}, []
    def V(i, j, k):
        key = (i, j, k)
        if key not in idx:
            idx[key] = len(verts); verts.append(f(i, j, k))
        return idx[key]
    faces = []
    for i in range(nx):
        for j in range(ny):
            faces.append([V(i, j, 0), V(i + 1, j, 0), V(i + 1, j + 1, 0), V(i, j + 1, 0)][::-1])
            faces.append([V(i, j, nz), V(i + 1, j, nz), V(i + 1, j + 1, nz), V(i, j + 1, nz)])
    for i in range(nx):
        for k in range(nz):
            faces.append([V(i, 0, k), V(i + 1, 0, k), V(i + 1, 0, k + 1), V(i, 0, k + 1)])
            faces.append([V(i, ny, k), V(i + 1, ny, k), V(i + 1, ny, k + 1), V(i, ny, k + 1)][::-1])
    for j in range(ny):
        for k in range(nz):
            faces.append([V(0, j, k), V(0, j + 1, k), V(0, j + 1, k + 1), V(0, j, k + 1)][::-1])
            faces.append([V(nx, j, k), V(nx, j + 1, k), V(nx, j + 1, k + 1), V(nx, j, k + 1)])
    return verts, faces


def loft(name, sections, n=20, cap=True, levels=2):
    """Kesitlerden gövde: her kesit (x, alt, üst, genişlik, üst-yuvarlaklık). Düz taban, yuvarlak üst."""
    bm = bmesh.new()
    rings = []
    for (x, y0, y1, w, k) in sections:
        ring = []
        for a in range(n):
            t = 2 * math.pi * a / n
            c, sn = math.cos(t), math.sin(t)
            z = (w / 2) * math.copysign(abs(c) ** 0.7, c)
            if sn >= 0:  # üst yarı: süper elips
                y = y0 + (y1 - y0) * (0.25 + 0.75 * abs(sn) ** k)
            else:        # alt yarı: düz tabana yakın
                y = y0 + (y1 - y0) * 0.25 * (1 - abs(sn) ** 0.35)
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for a in range(n):
            b = (a + 1) % n
            bm.faces.new((r0[a], r0[b], r1[b], r1[a]))
    if cap:
        bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    if levels:
        m = ob.modifiers.new("s", "SUBSURF"); m.levels = levels
        with bpy.context.temp_override(object=ob, active_object=ob):
            bpy.ops.object.modifier_apply(modifier="s")
    for p in ob.data.polygons: p.use_smooth = True
    return ob


def shoe(name, boot=False):
    """Ayrıntılı ayakkabı: içi boş üst saya (bilek ağzı), dolgulu yaka, dil, bağcık + kuşgözü,
    topuk kulağı; ayrı taban (+ bağcıklar) '<ad>_acc' nesnesi: uygulamada kendi renginde.
    Bot: konç, yan fermuar, çekme kulağı."""
    upper = [(-0.128, 0.020, 0.052, 0.052, 0.6), (-0.118, 0.020, 0.074, 0.070, 0.5),
             (-0.095, 0.020, 0.074, 0.078, 0.5), (-0.060, 0.020, 0.068, 0.084, 0.7),
             (-0.015, 0.020, 0.070, 0.090, 0.9), (0.035, 0.020, 0.066, 0.095, 1.0),
             (0.080, 0.020, 0.052, 0.092, 1.1), (0.112, 0.020, 0.040, 0.076, 1.2),
             (0.130, 0.022, 0.030, 0.048, 1.4), (0.137, 0.024, 0.024, 0.014, 1.4)]
    ob = loft(name, upper, 24, True, 0)
    # bilek ağzı: topuk–orta bölgede üst yüzleri sil
    bm = bmesh.new(); bm.from_mesh(ob.data)
    kill = [f for f in bm.faces if -0.112 < f.calc_center_median().x < (0.0 if not boot else -0.03) and f.normal.y > 0.35 and f.calc_center_median().y > 0.05]
    bmesh.ops.delete(bm, geom=kill, context="FACES")
    bm.to_mesh(ob.data); bm.free()
    for m, kw in (("SUBSURF", {"levels": 2}), ("SOLIDIFY", {"thickness": 0.0035, "offset": -1.0})):
        md = ob.modifiers.new(m.lower(), m)
        for k, v in kw.items(): setattr(md, k, v)
        with bpy.context.temp_override(object=ob, active_object=ob):
            bpy.ops.object.modifier_apply(modifier=md.name)
    parts = [ob]
    # yaka dolgusu: ağız kenarı boyunca boru
    rim = []
    for a in range(0, 25):
        t = math.pi * a / 24
        x = -0.11 + 0.105 * (1 - math.cos(t)) / 2 if not boot else -0.11 + 0.075 * (1 - math.cos(t)) / 2
        rim.append(x)
    def rim_pt(x, side):
        # üst kenar yüksekliği ve genişlik (kesitlerden ara değer)
        xs = [u[0] for u in upper]
        for (x0, _, h0, w0, _), (x1, _, h1, w1, _) in zip(upper, upper[1:]):
            if x0 <= x <= x1:
                t = (x - x0) / (x1 - x0); h = h0 + (h1 - h0) * t; w = w0 + (w1 - w0) * t; break
        else:
            h, w = upper[0][2], upper[0][3]
        return (x, h - 0.006, side * w * 0.42)
    for side in (1, -1):
        parts.append(curve_tube(f"{name}_rim{side}", [rim_pt(x, side) for x in rim[::3]], 0.0055))
    # dil
    tongue = [(x, 0.0, 0.0) for x in ()]
    tv, tf = box_cage(3, 1, 1, lambda i, j, k: (-0.045 + 0.05 * i / 3, 0.072 + 0.018 * (1 - i / 3) + 0.004 * j, (k - 0.5) * 0.045 * (0.9 if i == 0 else 1)))
    parts.append(subd_object(f"{name}_tongue", tv, tf, 2))
    acc = []
    # bağcıklar ve kuşgözleri (aksesuar nesnesi)
    if not boot:
        for k in range(5):
            x = -0.002 + 0.016 * k
            h = 0.071 - 0.004 * k
            acc.append(curve_tube(f"{name}_lace{k}", [(x, h, -0.026), (x + 0.004, h + 0.0045, 0.0), (x, h, 0.026)], 0.0022))
            for z in (-0.028, 0.028):
                bpy.ops.mesh.primitive_torus_add(major_radius=0.0035, minor_radius=0.0011, major_segments=10, minor_segments=5, location=(x, h - 0.001, z))
    # topuk kulağı
    tab_v, tab_f = box_cage(1, 2, 1, lambda i, j, k: (-0.131 + 0.008 * i, 0.05 + 0.02 * j, (k - 0.5) * 0.018))
    parts.append(subd_object(f"{name}_tab", tab_v, tab_f, 2))
    if boot:
        # konç: topuk üstünden yükselen, üstü açık elips tüp
        shaft = []
        for k in range(7):
            y = 0.06 + 0.026 * k
            shaft.append((y, 0.052 + 0.002 * k, 0.04 + 0.001 * k))
        bm = bmesh.new(); rings = []
        for (y, rx, rz) in shaft:
            ring = [bm.verts.new((-0.07 + rx * math.cos(2 * math.pi * a / 20), y, rz * math.sin(2 * math.pi * a / 20) * 1.15)) for a in range(20)]
            rings.append(ring)
        for r0, r1 in zip(rings, rings[1:]):
            for a in range(20):
                b = (a + 1) % 20; bm.faces.new((r0[a], r0[b], r1[b], r1[a]))
        me = bpy.data.meshes.new(name + "_shaft"); bm.to_mesh(me); bm.free()
        so = bpy.data.objects.new(name + "_shaft", me); bpy.context.collection.objects.link(so)
        for m, kw in (("SUBSURF", {"levels": 2}), ("SOLIDIFY", {"thickness": 0.004, "offset": -1.0})):
            md = so.modifiers.new(m.lower(), m)
            for k2, v in kw.items(): setattr(md, k2, v)
            with bpy.context.temp_override(object=so, active_object=so):
                bpy.ops.object.modifier_apply(modifier=md.name)
        for p in so.data.polygons: p.use_smooth = True
        parts.append(so)
        acc.append(curve_tube(f"{name}_zip", [(-0.07, 0.07, 0.047), (-0.07, 0.14, 0.05), (-0.07, 0.215, 0.052)], 0.0025))
        acc.append(curve_tube(f"{name}_pull", [(-0.12, 0.2, 0.0), (-0.13, 0.225, 0.0), (-0.122, 0.235, 0.0)], 0.004))
    torii = [o for o in bpy.context.scene.objects if o.name.startswith("Torus")]
    acc += torii
    # taban: kalın, burun kalkık (toe spring), yan şerit
    sole = [(-0.134, 0.0, 0.024, 0.058, 2.5), (-0.12, 0.0, 0.025, 0.076, 2.5), (-0.06, 0.0, 0.022, 0.086, 2.5),
            (0.03, 0.0, 0.022, 0.1, 2.5), (0.09, 0.003, 0.024, 0.096, 2.5), (0.125, 0.008, 0.028, 0.064, 2.5), (0.141, 0.014, 0.03, 0.02, 2.5)]
    acc.append(loft(name + "_sole", sole, 20, True, 2))
    body = join(parts, name)
    accj = join(acc, name + "_acc")
    for o in (body, accj): set_shade(o, 1.0)
    return body, accj


def bag(name):
    W, H, D = 0.34, 0.25, 0.1
    v, f = box_cage(3, 3, 1, lambda i, j, k: ((i / 3 - 0.5) * W * (0.93 if j == 3 else 1), j / 3 * H, (k - 0.5) * D * (0.78 if j == 3 else 1)))
    body = subd_object(name, v, f, 3)
    parts, acc = [body], []
    # kenar biyeleri
    for sx in (-1, 1):
        parts.append(curve_tube(f"{name}_pip{sx}", [(sx * W * 0.44, 0.03, 0.0), (sx * W * 0.465, H * 0.5, 0.0), (sx * W * 0.43, H - 0.03, 0.0)], 0.003))
    # fermuar (aksesuar)
    acc.append(curve_tube(f"{name}_zip", [(-W * 0.42, H + 0.001, 0.0), (0.0, H + 0.003, 0.0), (W * 0.42, H + 0.001, 0.0)], 0.0028))
    acc.append(curve_tube(f"{name}_puller", [(W * 0.3, H + 0.002, 0.0), (W * 0.31, H - 0.03, 0.012)], 0.003))
    for sidx, s in enumerate((-1, 1)):
        arc = [(math.cos(a) * 0.085, H - 0.012 + math.sin(a) * 0.09, s * D * 0.22) for a in [math.pi * k / 10 for k in range(11)]]
        parts.append(curve_tube(f"{name}_h{sidx}", arc, 0.0075))
        for x in (-0.085, 0.085):
            bpy.ops.mesh.primitive_torus_add(major_radius=0.011, minor_radius=0.0025, major_segments=16, minor_segments=6, location=(x, H - 0.018, s * D * 0.25), rotation=(math.pi / 2, 0, 0))
    acc += [o for o in bpy.context.scene.objects if o.name.startswith("Torus")]
    b = join(parts, name); a = join(acc, name + "_acc")
    for o in (b, a): set_shade(o, 1.0)
    return b, a


def folded(name):
    """Katlanmış kazak: iki kat, katlanmış kol çizgileri, önde ribana kenar."""
    W, D = 0.32, 0.26
    lv, lf = box_cage(4, 1, 3, lambda i, j, k: ((i / 4 - 0.5) * W, j * 0.03 * (0.85 if i in (0, 4) else 1), (k / 3 - 0.5) * D))
    low = subd_object(name, lv, lf, 2)
    uv_, uf = box_cage(4, 1, 3, lambda i, j, k: ((i / 4 - 0.5) * W * 0.98, 0.028 + j * 0.03 * (0.8 if i in (0, 4) else 1) + (0.004 if 0 < i < 4 and j else 0), (k / 3 - 0.5) * D * 0.97))
    up = subd_object(name + "_up", uv_, uf, 2)
    parts = [low, up]
    for sx in (-1, 1):
        parts.append(curve_tube(f"{name}_sl{sx}", [(sx * 0.12, 0.0595, -0.1), (sx * 0.075, 0.0605, 0.02), (sx * 0.05, 0.06, 0.11)], 0.0018))
    parts.append(curve_tube(f"{name}_rib", [(-0.155, 0.032, 0.128), (0.0, 0.034, 0.131), (0.155, 0.032, 0.128)], 0.006))
    ob = join(parts, name); set_shade(ob, 1.0)
    return ob


def curve_tube(name, pts3, radius):
    cu = bpy.data.curves.new(name + "_c", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = radius; cu.bevel_resolution = 2
    sp = cu.splines.new("NURBS"); sp.points.add(len(pts3) - 1)
    for i, p in enumerate(pts3): sp.points[i].co = (*p, 1)
    sp.use_endpoint_u = True; sp.order_u = 3
    ob = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(ob)
    return to_mesh(ob)


def to_mesh(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    name = ob.name
    m = bpy.data.objects.new(name + "_m", me); bpy.context.collection.objects.link(m)
    bpy.data.objects.remove(ob)
    m.name = name
    for p in m.data.polygons: p.use_smooth = True
    return m


def hanger(name):
    pts = [(-0.2, -0.065), (-0.1, -0.035), (0, -0.012), (0.1, -0.035), (0.2, -0.065)]
    cu = bpy.data.curves.new(name + "_c", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = 0.007; cu.bevel_resolution = 2
    sp = cu.splines.new("POLY"); sp.points.add(len(pts) - 1)
    for i, (x, y) in enumerate(pts): sp.points[i].co = (x, y, 0, 1)
    sp2 = cu.splines.new("POLY"); sp2.points.add(1)
    sp2.points[0].co = (-0.19, -0.068, 0, 1); sp2.points[1].co = (0.19, -0.068, 0, 1)
    hook = cu.splines.new("NURBS"); hp = [(0, -0.012), (0, 0.006), (0.004, 0.024), (0.02, 0.03), (0.03, 0.016)]
    hook.points.add(len(hp) - 1)
    for i, (x, y) in enumerate(hp): hook.points[i].co = (x, y, 0, 1)
    hook.use_endpoint_u = True; hook.order_u = 3
    ob = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(ob)
    ob = to_mesh(ob)
    return ob


def join(obs, name):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    with bpy.context.temp_override(active_object=obs[0], selected_editable_objects=obs, selected_objects=obs, object=obs[0]):
        bpy.ops.object.join()
    obs[0].name = name
    return obs[0]


def planar_uv(ob):
    """Katı ürünler için basit UV (x,y metre)."""
    me = ob.data
    while len(me.uv_layers): me.uv_layers.remove(me.uv_layers[0])
    lay = me.uv_layers.new(name="UVMap")
    uv = lay.data
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uv[li].uv = (co.x, co.y)


def main():
    want = set(sys.argv[1:])
    sc = clear()
    made = []
    for t, (sil, s) in HANG.items():
        if want and t not in want: continue
        print("Simülasyon:", t)
        ob = garment(t, sil, s)
        nf = len(ob.data.polygons)
        hi = lod(ob, min(1.0, 7000 / nf), "_hi")            # raf önizleme
        lo = lod(ob, min(1.0, 450 / nf), "_lod")             # mağaza haritası (yüzlerce kopya)
        bpy.data.objects.remove(ob)
        hi.name = t; hi.data.name = t; lo.data.name = t + "_lod"
        made += [hi, lo]
        # bir sonraki simülasyon temiz sahnede kalsın diye zaman çizelgesini başa al
        sc.frame_set(1)
    solids = {"shoe": lambda: shoe("shoe"), "boot": lambda: shoe("boot", True), "bag": lambda: bag("bag"), "fold": lambda: folded("fold"), "hanger": lambda: hanger("hanger")}
    for t, fn in solids.items():
        if want and t not in want: continue
        res = fn()
        obs = list(res) if isinstance(res, tuple) else [res]
        for ob in obs:
            planar_uv(ob)
            if not ob.data.color_attributes: set_shade(ob, 1.0)
            nm = ob.name
            nf = len(ob.data.polygons)
            if nf > 6000:
                hi = lod(ob, 6000 / nf, "_tmp"); bpy.data.objects.remove(ob); hi.name = nm; ob = hi
            lo = lod(ob, min(1.0, 380 / len(ob.data.polygons)), "_lod")
            ob.data.name = nm; lo.name = nm + "_lod"; lo.data.name = nm + "_lod"
            made += [ob, lo]
            print(f"  {nm}: {len(ob.data.polygons)} yüz")
    for o in bpy.context.scene.objects: o.select_set(o in made)
    OUT.parent.mkdir(exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", use_selection=True, export_materials="NONE",
                              export_yup=False, export_apply=True, export_vertex_color="ACTIVE")
    print("Yazıldı:", OUT, f"{OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
