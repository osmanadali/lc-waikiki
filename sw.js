// Çevrimdışı önbellek: mağaza wifi'si zayıf olsa da uygulama ve 3D harita açılır.
// Dosyalar değişince sürümü artırın.
const VERSION = "reyonbul-v24";
const CORE = [
  "./", "./index.html", "./css/style.css", "./manifest.webmanifest",
  "./js/data.js", "./js/synth.js", "./js/barcode.js", "./js/api.js", "./js/catalog.js", "./js/layout.js", "./js/nav.js", "./js/beacons.js", "./js/search.js", "./js/app.js",
  "./icons/icon.svg", "./icons/icon-192.png"
];
const LAZY = [
  "./vendor/three.min.js", "./vendor/OrbitControls.js", "./vendor/BufferGeometryUtils.js", "./vendor/GLTFLoader.js", "./models/garments.glb",
  "./js/garment-variants.js", "./js/product-models.js", "./vendor/model-viewer.min.js", "./js/models3d.js", "./js/map3d.js", "./js/rack3d.js", "./privacy.html", "./vendor/jsQR.js"
];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE).then(() => c.addAll(LAZY).catch(() => {}))));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Önce önbellek, arka planda güncelle (stale-while-revalidate)
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (u.pathname.includes("/api/")) return;                 // canlı sunucu verisi asla önbelleğe alınmaz
  e.respondWith(caches.open(VERSION).then(async (c) => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
