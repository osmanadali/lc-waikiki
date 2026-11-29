"""Hunyuan3D çıktısını uygulamaya hazırla → models/p/<kod>.glb

- Seyreltme (decimate): ~45 bin üçgen (yakından incelemeye yeter, telefonda akıcı)
- Doku: 1024 px JPEG
- Gerçek ölçü: ayakkabı boyu 25 cm, çanta genişliği ürün tipine göre (AR'de doğru boyut)
- Yön: ayakkabıda boy x ekseninde, topuk −x, burun +x; çantada genişlik x, ön yüz +z; taban y=0
Kullanım: blenv/bin/python tools/blender/optimize_h3d.py <ham_klasör> [kod ...]
"""
import bpy, sys, os, math
from mathutils import Vector, Matrix
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "models" / "p"
SIZE = {  # en uzun yatay ölçü (m)
    "shoe": 0.25,
    "5634154": 0.30, "5684286": 0.27, "5443488": 0.30, "5513908": 0.26, "5455675": 0.24,
    "5420632": 0.28, "5669427": 0.45, "5468699": 0.38, "5417059": 0.24,
}
SHOES = {"5593745", "5593744", "5593494", "5595580", "5602404", "5056106", "5606734", "5602246", "5636257"}
TARGET_TRIS = 45000


def process(raw, sku):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(raw))
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for o in bpy.context.scene.objects: o.select_set(o in meshes)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # glTF içe aktarımı Y-yukarı → Blender Z-yukarı çevirir; bizim uygulama ekseni için geri dön (y yukarı)
    ob.data.transform(Matrix.Rotation(-math.pi / 2, 4, "X"))
    me = ob.data
    vs = [v.co.copy() for v in me.vertices]
    mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    ext = mx - mn
    # boy/genişlik x ekseninde olsun
    if ext.z > ext.x:
        me.transform(Matrix.Rotation(math.pi / 2, 4, "Y"))
    vs = [v.co.copy() for v in me.vertices]
    mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    ctr = (mn + mx) / 2
    me.transform(Matrix.Translation(Vector((-ctr.x, -mn.y, -ctr.z))))
    if sku in SHOES:
        # topuk (daha yüksek uç) −x tarafına
        vs = [v.co for v in me.vertices]
        L = mx.x - mn.x
        hi_neg = max((v.y for v in vs if v.x < -L * 0.3), default=0)
        hi_pos = max((v.y for v in vs if v.x > L * 0.3), default=0)
        if hi_pos > hi_neg:
            me.transform(Matrix.Rotation(math.pi, 4, "Y"))
    vs = [v.co for v in me.vertices]
    lx = max(v.x for v in vs) - min(v.x for v in vs)
    target = SIZE["shoe"] if sku in SHOES else SIZE.get(sku, 0.3)
    s = target / max(lx, 1e-6)
    me.transform(Matrix.Scale(s, 4))
    # seyreltme
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    if tris > TARGET_TRIS:
        d = ob.modifiers.new("dec", "DECIMATE"); d.ratio = TARGET_TRIS / tris
        bpy.ops.object.modifier_apply(modifier="dec")
    for p in me.polygons: p.use_smooth = True
    # doku boyutu
    for img in bpy.data.images:
        if img.size[0] > 1024:
            img.scale(1024, int(1024 * img.size[1] / img.size[0]))
    ob.name = sku; me.name = sku
    OUT.mkdir(parents=True, exist_ok=True)
    dst = OUT / f"{sku}.glb"
    bpy.ops.export_scene.gltf(filepath=str(dst), export_format="GLB", use_selection=True, export_yup=False,
                              export_apply=True, export_image_format="JPEG", export_jpeg_quality=85)
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    print(f"  {sku}: {tris} üçgen, {dst.stat().st_size // 1024} KB, ölçü {target * 100:.0f} cm")


def main():
    raw_dir = Path(sys.argv[1])
    want = sys.argv[2:]
    for f in sorted(raw_dir.glob("*.glb")):
        sku = f.stem
        if want and sku not in want: continue
        process(f, sku)


if __name__ == "__main__":
    main()
