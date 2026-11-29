"""Reyon Bul — ürüne özel 3B modeller (ayakkabı, çanta) → models/p/<ürün kodu>.glb

Her ürün, fotoğrafından çıkarılan tarifle (SPEC) ayrı modellenir: burun biçimi, topuk tipi
ve yüksekliği, slingback, kontrast burun, biye, zımba, bant/toka, loafer dikişi; çantada
biçim, sap/askı, metal aksam, fular, püskül… Malzemeler (renk, pürüzlülük, metal) GLB'ye
gömülür; uygulama modeli olduğu gibi gösterir (raf önizleme + 360° inceleme).

Çalıştırma: blenv/bin/python tools/blender/build_products.py [ürün kodu ...]
Koordinat: x arka(−)→ön(+), y yukarı, z genişlik; metre. Taban/zemin y=0.
"""
import bpy, bmesh, math, sys, random
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "models" / "p"

HEX = {"Siyah": "1c1d21", "Bej": "e8dcc4", "Krem": "efe6d4", "Bordo": "6a1f2b", "Kırmızı": "c8202c", "Kahve": "4a3127",
       "Beyaz": "f4f2ee", "Altın": "c9a45c", "Gümüş": "c9ccd2", "Taba": "8a5a3a", "Koyu Kahve": "3a2620"}

# ---------------------------------------------------------------- Ürün tarifleri (fotoğraflardan)
SPEC = {
    # Ayakkabılar
    "5593745": dict(kind="shoe", style="slingback", toe="square", heel="block", heel_h=0.045, body="Bej", cap="Siyah", finish="leather", buckle="Altın"),
    "5593744": dict(kind="shoe", style="slingback", toe="square", heel="block", heel_h=0.022, body="Siyah", piping="Beyaz", finish="leather", buckle="Gümüş"),
    "5593494": dict(kind="shoe", style="slingback", toe="pointed", heel="kitten", heel_h=0.055, body="Bordo", cap="Siyah", finish="leather", buckle="Altın"),
    "5595580": dict(kind="shoe", style="ballet", toe="square", heel="flat", body="Siyah", studs="scatter", finish="leather"),
    "5602404": dict(kind="shoe", style="ballet", toe="square", heel="flat", body="Siyah", studs="toe_row", finish="patent"),
    "5056106": dict(kind="shoe", style="maryjane", toe="square", heel="flat", body="Siyah", straps=3, finish="suede", buckle="Gümüş"),
    "5606734": dict(kind="shoe", style="maryjane", toe="round", heel="flat", body="Kırmızı", straps=1, finish="patent", buckle="Altın"),
    "5602246": dict(kind="shoe", style="loafer", toe="round", heel="flat", body="Siyah", finish="leather"),
    "5636257": dict(kind="shoe", style="maryjane", toe="round", heel="flat", body="Siyah", straps=1, finish="knit", buckle="Altın"),
    # Çantalar
    "5634154": dict(kind="bag", shape="east_west", body="Kahve", finish="suede", handles="short_strap", hw="Altın", front_buckles=2, tassels=True),
    "5684286": dict(kind="bag", shape="halfmoon", body="Kahve", finish="suede", handles="crossbody", hw="Altın", seam=True),
    "5443488": dict(kind="bag", shape="hobo", body="Koyu Kahve", finish="suede", handles="hobo", hw="Altın", tassels=True),
    "5513908": dict(kind="bag", shape="bucket", body="Kahve", finish="suede", handles="single_long", hw="Gümüş", turnlock=True),
    "5455675": dict(kind="bag", shape="mini_tote", body="Koyu Kahve", finish="leather", handles="two_short", hw="Altın", turnlock=True, long_strap=True),
    "5420632": dict(kind="bag", shape="baguette", body="Krem", finish="leather", handles="thin_shoulder", hw="Gümüş", scarf=True),
    "5669427": dict(kind="bag", shape="duffel", body="Taba", finish="nylon", handles="two_long", hw="Gümüş", drawstring=True),
    "5468699": dict(kind="bag", shape="tote_large", body="Siyah", finish="pebble", handles="two_long", hw="Gümüş", seam=True),
    "5417059": dict(kind="bag", shape="halfmoon", body="Koyu Kahve", finish="leather", handles="thin_shoulder", hw="Altın", scarf=True, small=True),
}

FINISH = {"leather": (0.42, 0.0, 0.25), "patent": (0.08, 0.0, 1.0), "suede": (0.97, 0.0, 0.0), "knit": (0.92, 0.0, 0.0),
          "nylon": (0.55, 0.0, 0.2), "pebble": (0.6, 0.0, 0.15)}


# ---------------------------------------------------------------- Yardımcılar
def rgb(name_or_hex):
    h = HEX.get(name_or_hex, name_or_hex)
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x ** 2.2 for x in c]      # sRGB → doğrusal


_mats = {}
def mat(key, color, rough=0.5, metal=0.0, coat=0.0, image=None):
    k = (key, color, rough, metal, image)
    if k in _mats: return _mats[k]
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb(color), 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if coat and "Coat Weight" in b.inputs: b.inputs["Coat Weight"].default_value = coat
    if image is not None:
        tex = m.node_tree.nodes.new("ShaderNodeTexImage"); tex.image = image
        m.node_tree.links.new(tex.outputs["Color"], b.inputs["Base Color"])
    _mats[k] = m
    return m


def body_mat(spec):
    r, mtl, coat = FINISH[spec.get("finish", "leather")]
    return mat("govde", spec["body"], r, mtl, coat)


def metal_mat(name):
    return mat("metal", name, 0.22, 1.0)


def obj_from_bm(name, bm, material=None, smooth=True):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    if material: ob.data.materials.append(material)
    for p in ob.data.polygons: p.use_smooth = smooth
    return ob


def apply_mod(ob, kind, **kw):
    m = ob.modifiers.new(kind.lower(), kind)
    for k, v in kw.items(): setattr(m, k, v)
    with bpy.context.temp_override(object=ob, active_object=ob):
        bpy.ops.object.modifier_apply(modifier=m.name)
    return ob


def tube(name, pts, r, material, closed=False, res=3):
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = r; cu.bevel_resolution = res
    sp = cu.splines.new("NURBS"); sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts): sp.points[i].co = (*p, 1)
    sp.order_u = min(4, len(pts)); sp.use_endpoint_u = not closed; sp.use_cyclic_u = closed
    cu.use_fill_caps = True
    ob = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bpy.data.objects.remove(ob)
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    o.data.materials.clear(); o.data.materials.append(material)
    for p in o.data.polygons: p.use_smooth = True
    return o


def strap(name, pts, width, thick, material, up=Vector((0, 0, 1))):
    """Yassı kayış/sap: yol boyunca şerit + kalınlık."""
    P = [Vector(p) for p in pts]
    dense = []
    for a, b in zip(P, P[1:]):
        m = max(1, int((b - a).length / 0.006))
        dense += [a.lerp(b, k / m) for k in range(m)]
    dense.append(P[-1])
    bm = bmesh.new(); rows = []
    for i, c in enumerate(dense):
        t = (dense[min(i + 1, len(dense) - 1)] - dense[max(i - 1, 0)]).normalized()
        side = t.cross(up)
        if side.length < 1e-4: side = t.cross(Vector((1, 0, 0)))
        side.normalize()
        rows.append((bm.verts.new(c - side * width / 2), bm.verts.new(c + side * width / 2)))
    for (a, b), (c2, d) in zip(rows, rows[1:]):
        bm.faces.new((a, b, d, c2))
    ob = obj_from_bm(name, bm, material)
    apply_mod(ob, "SOLIDIFY", thickness=thick, offset=0.0)
    apply_mod(ob, "SUBSURF", levels=1)
    return ob


def ring(name, center, radius, minor, material, rot=(0, 0, 0)):
    bm = bmesh.new()
    n, m = 20, 8
    rows = []
    for i in range(n):
        a = 2 * math.pi * i / n
        row = []
        for j in range(m):
            b = 2 * math.pi * j / m
            p = Vector(((radius + minor * math.cos(b)) * math.cos(a), (radius + minor * math.cos(b)) * math.sin(a), minor * math.sin(b)))
            row.append(bm.verts.new(p))
        rows.append(row)
    for i in range(n):
        for j in range(m):
            bm.faces.new((rows[i][j], rows[(i + 1) % n][j], rows[(i + 1) % n][(j + 1) % m], rows[i][(j + 1) % m]))
    ob = obj_from_bm(name, bm, material)
    ob.rotation_euler = rot; ob.location = center
    with bpy.context.temp_override(object=ob, active_object=ob, selected_editable_objects=[ob]):
        bpy.ops.object.transform_apply(location=True, rotation=True)
    return ob


def box(name, center, size, material, bevel=0.002, rot=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    ob = obj_from_bm(name, bm, material, smooth=False)
    if bevel: apply_mod(ob, "BEVEL", width=bevel, segments=2)
    ob.rotation_euler = rot; ob.location = center
    with bpy.context.temp_override(object=ob, active_object=ob, selected_editable_objects=[ob]):
        bpy.ops.object.transform_apply(location=True, rotation=True)
    return ob


def buckle(name, center, w, h, material, rot=(0, 0, 0)):
    """Dikdörtgen toka çerçevesi + dil."""
    r = 0.0012
    pts = [(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)]
    fr = tube(name, pts + [pts[0]], r, material, closed=False, res=2)
    pin = tube(name + "_dil", [(0, -h / 2, 0), (0, h / 2 * 0.9, 0)], r * 0.8, material, res=2)
    ob = join([fr, pin], name)
    ob.rotation_euler = rot; ob.location = center
    with bpy.context.temp_override(object=ob, active_object=ob, selected_editable_objects=[ob]):
        bpy.ops.object.transform_apply(location=True, rotation=True)
    return ob


def sphere(name, c, r, material, flat=0.55):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=5, radius=r)
    for v in bm.verts: v.co.y *= flat
    ob = obj_from_bm(name, bm, material); ob.location = c
    with bpy.context.temp_override(object=ob, active_object=ob, selected_editable_objects=[ob]):
        bpy.ops.object.transform_apply(location=True)
    return ob


def join(obs, name):
    obs = [o for o in obs if o]
    for o in bpy.context.view_layer.objects: o.select_set(False)
    for o in obs: o.select_set(True)
    with bpy.context.temp_override(active_object=obs[0], selected_editable_objects=obs, selected_objects=obs, object=obs[0]):
        bpy.ops.object.join()
    obs[0].name = name
    return obs[0]


def bvh_of(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    return BVHTree.FromObject(ob, dg)


def project_down(bvh, x, z, y0=0.4):
    hit = bvh.ray_cast(Vector((x, y0, z)), Vector((0, -1, 0)))
    return hit if hit[0] is not None else None


# ---------------------------------------------------------------- Ayakkabı
def smooth01(t): t = max(0.0, min(1.0, t)); return t * t * (3 - 2 * t)


def shoe(sku, sp):
    L = 0.25
    heel_h = sp.get("heel_h", 0.0) if sp.get("heel") != "flat" else 0.0
    toe = sp.get("toe", "round")
    tip = 0.125 if toe != "pointed" else 0.142
    def sole_y(x):                     # topuk yüksekliğinden burna eğim + burun kalkıklığı
        y = heel_h * (1 - smooth01((x + 0.07) / 0.115))
        return y + 0.007 * max(0.0, (x - 0.085) / (tip - 0.085)) ** 2
    def half_w(x):                     # tabanın üstten görünüş yarı genişliği
        if x < -0.11: return 0.026 + 0.008 * smooth01((x + 0.125) / 0.015)
        if x < -0.02: return 0.034 - 0.004 * math.sin((x + 0.11) / 0.09 * math.pi)
        if x < 0.05: return 0.034 + 0.011 * smooth01((x + 0.02) / 0.07)
        u = (x - 0.05) / (tip - 0.05)
        if toe == "square": return 0.045 * (1 - 0.35 * u) if u < 0.88 else 0.045 * 0.65 * max(0.0, 1 - (u - 0.88) / 0.12) ** 0.5
        if toe == "pointed": return 0.045 * max(0.0, 1 - u) ** 0.85
        return 0.045 * max(0.0, 1 - u ** 2.2) ** 0.5
    style = sp.get("style")
    def top_h(x):                      # üst yüzün tabandan yüksekliği (kapalı kalıp)
        if x < -0.1: return 0.052 if style != "loafer" else 0.05
        u = (x + 0.1) / (tip + 0.1)
        return (0.062 - 0.042 * u ** 1.6) if style != "loafer" else (0.066 - 0.046 * u ** 1.5)
    # topline: ağız kenarı yüksekliği (bunun üstü silinir); boğaz noktasından öne kapalı
    throat = {"ballet": 0.045, "maryjane": 0.04, "slingback": 0.052, "loafer": -0.015}[style]
    def topline(x, zrel):
        if x > throat: return 1.0
        if style == "loafer": return 0.044 - 0.006 * abs(zrel)
        base = 0.038 if style != "slingback" else 0.03
        side_dip = 0.01 * (1 - abs(zrel)) if style in ("ballet", "maryjane") else 0.0
        return base - side_dip * smooth01((x + 0.08) / 0.1)

    # 1) Kapalı kalıp gövdesi (kesitlerden)
    xs = [-0.125 + k * (tip + 0.125) / 64 for k in range(65)]
    n = 36
    bm = bmesh.new(); rings = []
    for x in xs:
        y0, h, w = sole_y(x), top_h(x), half_w(x)
        w = max(w, 0.0015)
        ring_ = []
        for a in range(n):
            t = 2 * math.pi * a / n
            c, s = math.cos(t), math.sin(t)
            z = w * math.copysign(abs(c) ** 0.55, c)
            y = y0 + (h * (0.18 + 0.82 * abs(s) ** 0.9) if s >= 0 else h * 0.18 * (1 - abs(s) ** 0.3))
            ring_.append(bm.verts.new((x, y, z)))
        rings.append(ring_)
    for r0, r1 in zip(rings, rings[1:]):
        for a in range(n):
            b = (a + 1) % n
            bm.faces.new((r0[a], r0[b], r1[b], r1[a]))
    bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # 2) Ağız: köşeleri ağız çizgisine kıstır (pürüzsüz kenar), tamamen kıstırılmış yüzleri sil.
    #    Slingback'te topuk arkası da açık (arka bant ayrı parça).
    cut = set()
    for v in bm.verts:
        x, y, z = v.co
        zrel = z / max(half_w(x), 1e-3)
        lim = topline(x, zrel)
        if style == "slingback" and x < -0.085: lim = min(lim, 0.014 + 0.02 * smooth01((x + 0.085) / -0.04) * 0)
        top = sole_y(x) + lim
        if y > top + 1e-4 and y - sole_y(x) > 0.012:
            v.co.y = top
            cut.add(v)
    kill = [f for f in bm.faces if all(v in cut for v in f.verts)]
    bmesh.ops.delete(bm, geom=kill, context="FACES")
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context="VERTS")
    # ağız kenarı (biye ve büzgü için)
    rim_edges = [e for e in bm.edges if e.is_boundary]
    rim_pts = order_loop(rim_edges)
    upper = obj_from_bm("ust", bm, body_mat(sp))
    lining = mat("astar", "Bej" if sp["body"] != "Bej" else "Krem", 0.8)
    upper.data.materials.append(lining)
    if sp.get("finish") == "knit":   # örgü: boyuna ince kanallar
        for v in upper.data.vertices:
            v.co.z += 0.0
    # kesitler yeterince sık: ek alt bölümleme yok (dosya boyutu)
    if sp.get("finish") == "knit":
        for v in upper.data.vertices:
            v.co += v.normal * 0.0007 * math.sin(v.co.z * 900)
    apply_mod(upper, "SOLIDIFY", thickness=0.0028, offset=-1.0, material_offset=1, material_offset_rim=1)
    parts = [upper]
    # 3) Kontrast burun ucu: gövdeyi burunda böl
    if sp.get("cap"):
        cap_m = mat("burun", sp["cap"], FINISH[sp.get("finish", "leather")][0])
        upper.data.materials.append(cap_m)
        cx = tip - (0.05 if toe != "pointed" else 0.058)
        for p in upper.data.polygons:
            c = p.center
            if p.material_index == 0 and c.x > cx + 0.008 * (abs(c.z) / 0.045):
                p.material_index = 2
    # 4) Taban + topuk
    sole_m = mat("taban", "Siyah" if sp["body"] != "Siyah" else "Koyu Kahve", 0.6)
    bm = bmesh.new(); rings = []
    for x in xs:
        y0, w = sole_y(x), half_w(x) * 1.04 + 0.0015
        ring_ = [bm.verts.new((x, y0 - 0.006 if heel_h else y0 - 0.009, z)) for z in (-w, w)] + \
                [bm.verts.new((x, y0 + 0.002, z)) for z in (w, -w)]
        rings.append(ring_)
    for r0, r1 in zip(rings, rings[1:]):
        for a in range(4):
            b = (a + 1) % 4
            bm.faces.new((r0[a], r0[b], r1[b], r1[a]))
    bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    sole = obj_from_bm("taban", bm, sole_m)
    apply_mod(sole, "BEVEL", width=0.002, segments=2)
    parts.append(sole)
    if heel_h:
        if sp["heel"] == "block":
            hb = bmesh.new()
            top = [(-0.124, -0.024), (-0.088, -0.026), (-0.088, 0.026), (-0.124, 0.024)]
            bot = [(-0.12, -0.016), (-0.095, -0.018), (-0.095, 0.018), (-0.12, 0.016)]
            vt = [hb.verts.new((x, heel_h - 0.004, z)) for x, z in top]
            vb = [hb.verts.new((x, 0.0, z)) for x, z in bot]
            hb.faces.new(vt); hb.faces.new(list(reversed(vb)))
            for i in range(4):
                j = (i + 1) % 4; hb.faces.new((vb[i], vb[j], vt[j], vt[i]))
            bmesh.ops.recalc_face_normals(hb, faces=hb.faces)
            heel = obj_from_bm("topuk", hb, sole_m, smooth=False)
            apply_mod(heel, "BEVEL", width=0.0025, segments=3)
        else:   # kitten: ince, hafif kavisli
            pts = [(-0.108, heel_h - 0.002, 0), (-0.112, heel_h * 0.55, 0), (-0.106, 0.008, 0), (-0.1, 0.002, 0)]
            heel = tube("topuk", pts, 0.0065, sole_m)
            for v in heel.data.vertices:
                k = max(0.45, min(1.0, v.co.y / heel_h + 0.35))
                v.co.z *= k * 1.6
            lift = box("topluk_ucu", (-0.1, 0.002, 0), (0.012, 0.004, 0.01), sole_m, 0.001)
            parts.append(lift)
        parts.append(heel)
    metal = metal_mat(sp.get("buckle", "Gümüş"))
    bvh = bvh_of(upper)
    # 5) Slingback bandı + toka
    if style == "slingback":
        hy = 0.045 + heel_h * 0.85
        band = [(-0.07, sole_y(-0.07) + 0.03, -0.031), (-0.112, hy - 0.004, -0.028), (-0.129, hy, 0.0), (-0.112, hy - 0.004, 0.028), (-0.07, sole_y(-0.07) + 0.03, 0.031)]
        parts.append(strap("bant", band, 0.007, 0.0016, upper.data.materials[0], up=Vector((0, 1, 0))))
        parts.append(buckle("toka", (-0.09, hy - 0.003, 0.03), 0.009, 0.007, metal, rot=(0, 0, 0)))
    # 6) Biye (kontrast kenar)
    if sp.get("piping") and rim_pts:
        pm = mat("biye", sp["piping"], 0.4)
        parts.append(tube("biye", [tuple(p) for p in rim_pts[::2]] + [tuple(rim_pts[0])], 0.0016, pm, closed=False, res=2))
        if style == "slingback":
            parts.append(tube("biye2", [(0.06, sole_y(0.06) + 0.022, -0.04), (0.1, sole_y(0.1) + 0.016, -0.03)], 0.0014, pm, res=2))
    # 7) Mary Jane bantları
    if style == "maryjane":
        k = sp.get("straps", 1)
        xs_ = [-0.015] if k == 1 else [-0.03, -0.008, 0.014]
        for i, sx in enumerate(xs_):
            path = []
            for z in [-0.036, -0.024, -0.012, 0.0, 0.012, 0.024, 0.036]:
                y = sole_y(sx) + top_h(sx) * 0.98 + 0.003 - 0.012 * (abs(z) / 0.036) ** 2
                path.append((sx, y, z))
            path = [(sx, sole_y(sx) + 0.03, -0.037)] + path + [(sx, sole_y(sx) + 0.028, 0.04)]
            parts.append(strap(f"mj{i}", path, 0.01 if k == 1 else 0.008, 0.0018, upper.data.materials[0], up=Vector((1, 0, 0))))
            parts.append(buckle(f"mjtoka{i}", (sx, sole_y(sx) + 0.03, 0.039), 0.011, 0.009, metal, rot=(0, math.pi / 2, 0)))
    # 8) Zımba / çiviler
    if sp.get("studs"):
        rnd = random.Random(int(sku))
        placed = []
        def put(c, nrm, r):
            if any((c - q).length < r * 3.2 for q in placed): return
            placed.append(c)
            parts.append(sphere(f"civi{len(placed)}", c + nrm * (r * 0.35), r, metal))
        if sp["studs"] == "scatter":
            r = 0.0034
            # burun/üst: yukarıdan ışın, yalnızca dış yüze (normal yukarı) ve ağzın önüne
            for _ in range(400):
                x = rnd.uniform(throat + 0.004, tip - 0.006); z = rnd.uniform(-1, 1) * half_w(x) * 0.92
                hit = project_down(bvh, x, z)
                if hit and hit[1].y > 0.25: put(hit[0], hit[1], r)
                if len(placed) >= 22: break
            # yanlar: dışarıdan içeri yatay ışın
            for _ in range(500):
                x = rnd.uniform(-0.112, throat + 0.03); side = rnd.choice((-1, 1))
                y = sole_y(x) + rnd.uniform(0.011, max(0.013, topline(x, 1.0) - 0.006))
                h = bvh.ray_cast(Vector((x, y, side * 0.2)), Vector((0, 0, -side)))
                if h[0] is not None and h[1].z * side > 0.3: put(h[0], h[1], r)
                if len(placed) >= 58: break
        else:
            for k2 in range(6):
                x = tip - 0.014 - 0.003 * abs(k2 - 2.5); z = (k2 - 2.5) * 0.0068
                hit = project_down(bvh, x, z)
                if hit: put(hit[0], hit[1], 0.0019)
    # 9) Loafer: önlük dikişi, arka büzgü, bağcık fiyonk
    if style == "loafer":
        seam_m = mat("dikis", "Siyah", 0.5)
        apron = []
        for k2 in range(25):
            t = math.pi * k2 / 24
            x = 0.035 + 0.06 * math.sin(t); z = -0.03 * math.cos(t)
            hit = project_down(bvh, x, z)
            if hit: apron.append(tuple(hit[0] + hit[1] * 0.0015))
        if len(apron) > 4: parts.append(tube("onluk", apron, 0.0016, seam_m))
        if rim_pts:
            back = [p for p in rim_pts if p.x < -0.07]
            wav = [(p.x, p.y + 0.0018 * math.sin(i * 1.3), p.z) for i, p in enumerate(back)]
            if len(wav) > 4: parts.append(tube("buzgu", wav[::2], 0.0035, upper.data.materials[0]))
        x0 = -0.012; y0 = sole_y(x0) + top_h(x0) + 0.004
        bow = [(x0, y0, 0), (x0 + 0.012, y0 + 0.004, -0.014), (x0 + 0.004, y0 + 0.002, -0.004), (x0, y0, 0), (x0 + 0.012, y0 + 0.004, 0.014), (x0 + 0.004, y0 + 0.002, 0.004), (x0, y0, 0)]
        parts.append(tube("fiyonk", bow, 0.0018, upper.data.materials[0]))
        parts.append(tube("bagcik1", [(x0, y0, 0), (x0 + 0.02, y0 - 0.004, -0.008), (x0 + 0.032, y0 - 0.012, -0.012)], 0.0014, upper.data.materials[0]))
        parts.append(tube("bagcik2", [(x0, y0, 0), (x0 + 0.022, y0 - 0.005, 0.009), (x0 + 0.03, y0 - 0.014, 0.014)], 0.0014, upper.data.materials[0]))
    # 10) İç taban (astar rengi, logo yeri)
    ins = []
    for x in xs[2:-3]:
        ins.append((x, sole_y(x) + 0.0045, 0))
    return join(parts, sku)


def order_loop(edges):
    """Sınır kenarlarından sıralı nokta listesi (en uzun zincir)."""
    if not edges: return []
    adj = {}
    for e in edges:
        a, b = e.verts
        adj.setdefault(a, []).append(b); adj.setdefault(b, []).append(a)
    start = min(adj, key=lambda v: v.co.x)
    loop, prev, cur = [start.co.copy()], None, start
    for _ in range(len(adj) + 2):
        nxt = [v for v in adj[cur] if v is not prev]
        if not nxt: break
        prev, cur = cur, nxt[0]
        if cur is start: break
        loop.append(cur.co.copy())
    return loop


# ---------------------------------------------------------------- Çanta
def bag(sku, sp):
    shape = sp["shape"]
    S = 0.8 if sp.get("small") else 1.0
    # kesit fonksiyonları: x boyunca (alt y, üst y, derinlik, köşelilik)
    if shape == "halfmoon":
        W, H, D = 0.15 * S, 0.17 * S, 0.06 * S
        def sec(u): c = math.sqrt(max(0.0, 1 - u * u)); return (H * (1 - c) * 0.95, H, D * (0.45 + 0.55 * c), 0.35)
        open_top = False
    elif shape == "hobo":
        W, H, D = 0.15, 0.24, 0.07
        def sec(u): c = math.sqrt(max(0.0, 1 - u * u)); return (H * (1 - c) * 0.55, H * (0.62 + 0.38 * u * u), D * (0.4 + 0.6 * c), 0.2)
        open_top = True
    elif shape == "bucket":
        W, H, D = 0.13, 0.26, 0.11
        def sec(u): return (0.0, H, D * (1 - 0.1 * u * u), 0.72)
        open_top = True
    elif shape == "tote_large":
        W, H, D = 0.19, 0.27, 0.1
        def sec(u): return (0.0, H * (0.82 + 0.18 * u * u), D * (0.75 + 0.25 * (1 - u * u)), 0.62)
        open_top = True
    elif shape == "mini_tote":
        W, H, D = 0.12, 0.16, 0.08
        def sec(u): return (0.0, H, D, 0.9)
        open_top = False
    elif shape == "baguette":
        W, H, D = 0.14, 0.1, 0.05
        def sec(u): return (0.0, H, D, 0.78)
        open_top = False
    elif shape == "duffel":
        W, H, D = 0.21, 0.24, 0.14
        def sec(u): c = math.sqrt(max(0.0, 1 - u ** 4)); return (0.0, H * (0.9 + 0.1 * c), D * (0.85 + 0.15 * c), 0.45)
        open_top = False
    else:  # east_west
        W, H, D = 0.15, 0.15, 0.07
        def sec(u): return (0.0, H, D, 0.82)
        open_top = False
    n, m = 32, 36
    bm = bmesh.new(); rings = []
    for k in range(m + 1):
        u = -1 + 2 * k / m
        x = u * W
        y0, y1, d, sq = sec(u)
        ring_ = []
        for a in range(n):
            t = 2 * math.pi * a / n
            c, s = math.cos(t), math.sin(t)
            p = 1.0 - 0.78 * sq         # süper elips üssü: 0 yuvarlak … 1 köşeli
            z = (d / 2) * math.copysign(abs(c) ** p, c)
            y = (y0 + y1) / 2 + (y1 - y0) / 2 * math.copysign(abs(s) ** p, s)
            ring_.append(bm.verts.new((x, y, z)))
        rings.append(ring_)
    for r0, r1 in zip(rings, rings[1:]):
        for a in range(n):
            b = (a + 1) % n
            bm.faces.new((r0[a], r0[b], r1[b], r1[a]))
    # uç kapakları (yuvarlatılmış)
    for rr, rev in ((rings[0], True), (rings[-1], False)):
        c = sum((v.co for v in rr), Vector()) / len(rr)
        cv = bm.verts.new(c + Vector((-0.012 if rev else 0.012, 0, 0)))
        for a in range(n):
            b = (a + 1) % n
            bm.faces.new((cv, rr[b], rr[a]) if rev else (cv, rr[a], rr[b]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if open_top:
        kill = [f for f in bm.faces if f.normal.y > 0.7 and f.calc_center_median().y > sec(f.calc_center_median().x / W)[1] * 0.85]
        bmesh.ops.delete(bm, geom=kill, context="FACES")
    rim = order_loop([e for e in bm.edges if e.is_boundary])
    bodyM = body_mat(sp)
    ob = obj_from_bm("govde", bm, bodyM)
    lining = mat("astar", "Bej", 0.8)
    ob.data.materials.append(lining)
    apply_mod(ob, "SUBSURF", levels=1)
    if sp.get("finish") == "pebble":
        rnd = random.Random(7)
        for v in ob.data.vertices: v.co += v.normal * 0.0006 * rnd.random()
    apply_mod(ob, "SOLIDIFY", thickness=0.003, offset=-1.0, material_offset=1, material_offset_rim=1)
    parts = [ob]
    hw = metal_mat(sp.get("hw", "Altın"))
    stitch = mat("dikis", "Bej" if sp["body"] in ("Siyah", "Kahve", "Koyu Kahve", "Taba") else "Kahve", 0.6)
    def top_y(x): return sec(max(-1, min(1, x / W)))[1]
    # Saplar
    hd = sp.get("handles")
    if hd in ("short_strap", "hobo", "single_long", "thin_shoulder"):
        span = {"short_strap": 0.85, "hobo": 0.9, "single_long": 0.95, "thin_shoulder": 0.92}[hd]
        rise = {"short_strap": 0.18, "hobo": 0.13, "single_long": 0.3, "thin_shoulder": 0.2}[hd] * S
        wdt = {"short_strap": 0.022, "hobo": 0.024, "single_long": 0.024, "thin_shoulder": 0.011}[hd]
        xe = W * span
        pts = [(math.cos(t) * xe, top_y(xe) * 0.97 + math.sin(t) * rise, 0.0) for t in [math.pi * k / 16 for k in range(17)]]
        parts.append(strap("sap", pts, wdt, 0.003, bodyM))
        for sx in (-1, 1):
            parts.append(ring(f"halka{sx}", (sx * xe, top_y(xe) * 0.97, 0), 0.011, 0.0022, hw, rot=(0, 0, 0)))
    if hd in ("two_short", "two_long"):
        rise = 0.09 if hd == "two_short" else 0.2
        xe = W * (0.45 if hd == "two_short" else 0.6)
        for zs in (-1, 1):
            z = zs * sec(0.0)[2] * 0.42
            pts = [(math.cos(t) * xe, top_y(xe) * 0.98 + math.sin(t) * rise, z) for t in [math.pi * k / 14 for k in range(15)]]
            parts.append(tube(f"sap{zs}", pts, 0.0055 if hd == "two_short" else 0.007, bodyM))
            for sx in (-1, 1):
                parts.append(ring(f"halka{zs}{sx}", (sx * xe, top_y(xe) * 0.98, z), 0.009, 0.002, hw, rot=(0, 0, 0)))
    if hd == "crossbody" or sp.get("long_strap"):
        xe = W * 0.98
        y0 = top_y(xe) * 0.8; peak = 0.36 if hd == "crossbody" else 0.3
        pts = []
        for k in range(25):
            t = -1 + 2 * k / 24
            pts.append((t * xe * (1.06 - 0.5 * (1 - abs(t)) ** 2 * 0.6), y0 + peak * (1 - t * t) ** 0.8, 0.02 * (1 - t * t)))
        parts.append(strap("aski", pts, 0.016, 0.0025, bodyM))
        for sx in (-1, 1):
            parts.append(ring(f"dhalka{sx}", (sx * xe, top_y(xe) * 0.8, 0), 0.01, 0.0022, hw, rot=(0, math.pi / 2, 0)))
    # Fermuar (kapalı üst)
    if not open_top:
        zp = []
        for k in range(21):
            x = -W * 0.78 + W * 1.56 * k / 20
            zp.append((x, top_y(x) + 0.0015, 0.0))
        parts.append(tube("fermuar", zp, 0.0022, mat("fermuar", "Siyah", 0.5)))
        parts.append(box("cekec", (W * 0.6, top_y(W * 0.6) - 0.012, 0.004), (0.006, 0.022, 0.003), hw, 0.001))
    # Ağız kenarı dikişi / biye
    if rim:
        parts.append(tube("agiz", [tuple(p) for p in rim[::3]], 0.0025, bodyM))
    # Orta dikiş
    if sp.get("seam"):
        pts = []
        for k in range(12):
            y = top_y(0) * (0.98 - 0.9 * k / 11)
            pts.append((0.0, y, sec(0.0)[2] / 2 + 0.002))
        parts.append(tube("ortadikis", pts, 0.0018, stitch))
    # Ön kemer tokaları
    for i in range(sp.get("front_buckles", 0)):
        x = (i - 0.5) * W * 0.9
        zf = sec(x / W)[2] / 2 + 0.004
        parts.append(strap(f"onkayis{i}", [(x, top_y(x) + 0.01, zf - 0.006), (x, top_y(x) * 0.62, zf), (x, top_y(x) * 0.35, zf)], 0.016, 0.0025, bodyM, up=Vector((0, 0, 1))))
        parts.append(buckle(f"ontoka{i}", (x, top_y(x) * 0.5, zf + 0.004), 0.02, 0.016, hw))
    # Döner kilit
    if sp.get("turnlock"):
        zf = sec(0.0)[2] / 2 + 0.003
        parts.append(box("kilit", (0, top_y(0) * 0.78, zf), (0.026, 0.016, 0.004), hw, 0.0015))
        parts.append(ring("kilitdis", (0, top_y(0) * 0.78, zf + 0.004), 0.004, 0.0012, hw))
    # Püskül
    if sp.get("tassels"):
        for sx in ((1,) if shape == "hobo" else (-1, 1)):
            ax = sx * W * (0.75 if shape == "hobo" else 1.0)
            ay = top_y(ax) * (0.9 if shape == "hobo" else 0.7)
            az = sec(min(1, abs(ax) / W))[2] / 2 + 0.01
            for k in range(7):
                ang = k / 7 * 2 * math.pi
                dx, dz = 0.0035 * math.cos(ang), 0.0035 * math.sin(ang)
                parts.append(tube(f"pus{sx}{k}", [(ax + dx, ay, az + dz), (ax + dx * 1.8, ay - 0.06, az + dz * 1.8)], 0.0012, bodyM, res=1))
            parts.append(ring(f"pushalka{sx}", (ax, ay + 0.004, az), 0.006, 0.0015, hw))
    # Büzgü ipi (yanlarda)
    if sp.get("drawstring"):
        for sx in (-1, 1):
            ax = sx * W * 1.0
            parts.append(tube(f"ip{sx}", [(ax, top_y(ax) * 0.8, 0), (ax + sx * 0.01, top_y(ax) * 0.55, 0.01), (ax + sx * 0.012, top_y(ax) * 0.35, 0.0)], 0.0022, stitch))
            parts.append(sphere(f"stoper{sx}", (ax + sx * 0.012, top_y(ax) * 0.35, 0.0), 0.006, hw, 1.2))
    # Puantiyeli fular
    if sp.get("scarf"):
        img = bpy.data.images.new("puantiye", 64, 64)
        px = []
        for yy in range(64):
            for xx in range(64):
                d = math.hypot((xx % 16) - 8, (yy % 16) - 8)
                c = (0.25, 0.14, 0.1) if d < 3.2 else (0.96, 0.93, 0.88)
                px += [c[0], c[1], c[2], 1.0]
        img.pixels = px; img.pack()
        sm = mat("fular", "f4efe6", 0.85, image=img)
        ax = W * 0.88; ay = top_y(ax) * 0.95
        knot = sphere("dugum", (ax, ay, 0.0), 0.012, sm, 0.8)
        t1 = strap("fular1", [(ax, ay, 0.01), (ax + 0.015, ay - 0.06, 0.03), (ax + 0.03, ay - 0.13, 0.035)], 0.03, 0.0015, sm, up=Vector((0, 0, 1)))
        t2 = strap("fular2", [(ax, ay, 0.012), (ax - 0.01, ay - 0.05, 0.034), (ax - 0.005, ay - 0.1, 0.04)], 0.026, 0.0015, sm, up=Vector((0, 0, 1)))
        for o in (knot, t1, t2):
            uvl = o.data.uv_layers.new(name="UVMap")
            for poly in o.data.polygons:
                for li in poly.loop_indices:
                    co = o.data.vertices[o.data.loops[li].vertex_index].co
                    uvl.data[li].uv = (co.x * 14, co.y * 14)
        parts += [knot, t1, t2]
    return join(parts, sku)


def main():
    want = set(sys.argv[1:])
    OUT.mkdir(parents=True, exist_ok=True)
    for sku, sp in SPEC.items():
        if want and sku not in want: continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        _mats.clear()
        ob = shoe(sku, sp) if sp["kind"] == "shoe" else bag(sku, sp)
        # UV (planar) yoksa ekle
        if not ob.data.uv_layers:
            ob.data.uv_layers.new(name="UVMap")
        for o in bpy.context.view_layer.objects: o.select_set(o == ob)
        path = OUT / f"{sku}.glb"
        bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True, export_yup=False,
                                  export_apply=True, export_materials="EXPORT", export_image_format="AUTO")
        print(f"  {sku} ({sp['kind']}/{sp.get('style') or sp.get('shape')}): {len(ob.data.polygons)} yüz, {path.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
