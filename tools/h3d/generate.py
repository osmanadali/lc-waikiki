"""Ürün fotoğrafından dokulu 3B model (Hunyuan3D 2.1, Hugging Face Space) → <çıktı>/<kod>.glb

Kullanım: python tools/h3d/generate.py <kaynak_klasör> <çıktı_klasör> [kod ...]
  Kaynakta <kod>_crop.jpg varsa o kullanılır (mankenli fotoğraftan kırpılmış ürün), yoksa <kod>.jpg.
  Arka plan Space tarafında silinir. Bir ürün ~2 dk sürer. Var olan çıktı atlanır.
Not: Tek fotoğraftan üretilen model fotoğrafa çok yakındır ama ölçüsel olarak birebir değildir;
birebir ikiz için ürün taraması (fotogrametri) ya da markanın CAD dosyası gerekir.
"""
import os, sys, shutil, time
from gradio_client import Client, handle_file

SPACE = "https://tencent-hunyuan3d-2-1.hf.space/"
src, out = sys.argv[1], sys.argv[2]
want = sys.argv[3:]
os.makedirs(out, exist_ok=True)
skus = want or sorted({f.split("_")[0].split(".")[0] for f in os.listdir(src) if f.endswith(".jpg")})
client = Client(SPACE, verbose=False)
for s in skus:
    dst = os.path.join(out, f"{s}.glb")
    if os.path.exists(dst): continue
    img = os.path.join(src, f"{s}_crop.jpg")
    if not os.path.exists(img): img = os.path.join(src, f"{s}.jpg")
    for attempt in range(3):
        try:
            t = time.time()
            r = client.predict(handle_file(img), None, None, None, None, 30, 5.0, 1234, 256, True, 8000, False, api_name="/generation_all")
            glb = r[1]["value"] if isinstance(r[1], dict) else r[1]
            shutil.copy(glb, dst)
            print(f"{s}: {os.path.getsize(dst) // 1024} KB, {time.time() - t:.0f} sn", flush=True)
            break
        except Exception as e:
            print(f"{s}: deneme {attempt + 1} hata: {e}", flush=True); time.sleep(20)
