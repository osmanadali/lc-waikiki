# Reyon Bul — sunucu

Bağımlılıksız (yalnızca Node yerleşik modülleri) küçük bir arka uç. Birden çok telefonun (müşteri + personel)
aynı raf bilgisini ve "Bulamadım" bildirimlerini **canlı** görmesini sağlar. Sunucu yoksa uygulama eskisi gibi
yalnızca tarayıcıda (localStorage) çalışır; kullanıcı fark etmez.

## Çalıştırma

```sh
node server/server.js            # http://localhost:8787
PORT=3000 node server/server.js  # farklı port
```

Gereken: Node 18 veya üstü. `npm install` yok.

| Ortam değişkeni | Varsayılan | Açıklama |
|---|---|---|
| `PORT` | `8787` | Dinlenen port |
| `HOST` | `0.0.0.0` | Dinlenen adres |
| `DATA_DIR` | `server/data` | Veritabanı klasörü |
| `TRUST_PROXY` | — | `1` ise istemci IP'si `X-Forwarded-For`'dan okunur (ters vekil arkasında hız sınırı için) |

Sunucu, uygulamayı depo kökünden de sunar: `http://localhost:8787/` açmak yeterli.
`server/`, `tools/` ve nokta ile başlayan yollar (`.git` vb.) dışarı açılmaz; `../` reddedilir.

## Veri

- `server/data/db.json` — `{ rev, moves, log, reports }`. İlk çalıştırmada oluşur; örnek bildirimler
  `js/synth.js` içindeki `SYNTH.reports`'tan alınır. Yazma atomiktir (geçici dosya + `rename`).
- `server/data/events.ndjson` — anonim kullanım olayları, satır başına bir JSON. ~5 MB'ı geçince
  `events.1.ndjson`'a döndürülür (en fazla ~10 MB tutulur).
- Reyon/raf ve ürün doğrulaması `js/data.js` (`STORE`, `SHELVES`, `PRODUCTS`) dosyasından yapılır;
  bu dosya değişince sunucuyu yeniden başlatın.
- `server/data/` git'e girmez (`server/.gitignore`). Sıfırlamak için sunucuyu durdurup klasörü silin
  ya da `POST /api/reset` kullanın.

## Uç noktalar

| Yöntem | Yol | Yetki | Gövde | Yanıt |
|---|---|---|---|---|
| GET | `/api/health` | — | — | `{ ok, version, time, rev, n? }` (`?n=` yankılanır) |
| GET | `/api/state` | — | — | `{ moves, log, reports, rev }` |
| GET | `/api/stream` | — | — | SSE: her değişiklikte `event: state` + tam durum; bağlanınca hemen bir kez; 25 sn'de bir kalp atışı yorumu |
| POST | `/api/moves` | Personel | `{ sku, zone, shelf, src? }` | `{ ok, move, rev }` — log'a eklenir (son 200) |
| POST | `/api/reports` | — | `{ sku, zone?, shelf? }` | `201 { ok, report: { id, at, sku, zone, shelf, done }, rev }` |
| POST | `/api/reports/:id/resolve` | Personel | — | `{ ok, report, rev }` |
| POST | `/api/reset` | Müdür | — | `{ ok, rev }` — raf değişiklikleri silinir, bildirimler örnek veriye döner |
| POST | `/api/events` | — | `{ type, data }`, `{ events: [...] }` ya da dizi | `202 { ok, accepted }` |
| GET | `/api/events/summary` | — | — | `{ date, since, total, counts: { [type]: n } }` (bugün, sunucu saatine göre) |

- `moves[sku] = { zone, shelf, at, src, by }`, `log[i] = { at, sku, from: "Z-KAD/K1", to: "Z-ERK/E3", src, by }`.
- Hatalar her zaman JSON: `{ ok: false, error }` — 400 geçersiz veri, 401 PIN yok/hatalı,
  403 müdür değil, 404, 413 gövde > 32 KB, 429 hız sınırı (IP başına dakikada 60 POST).
- Gövde `Content-Type`'a bakılmadan JSON olarak çözülür (`navigator.sendBeacon` `text/plain` gönderir).
- CORS: her kökene açık (`Access-Control-Allow-Origin: *`), `OPTIONS` ön kontrolü yanıtlanır.

## Yetki

Personel işlemleri `X-Staff-Pin` başlığı ister; PIN `js/synth.js` → `SYNTH.staff[].pin` ile eşleşmelidir
(ör. `1111` Satış Danışmanı). `/api/reset` yalnızca rolünde "Müdür" geçen personelle çalışır
(`1907` Mağaza Müdürü, `2024` Müdür Yardımcısı).

> Bunlar **demo PIN'leridir** ve `js/synth.js` herkese açık sunulur. Gerçek kullanımda PIN'leri sunucu
> tarafında ayrı bir dosyada/ortam değişkeninde tutun ve HTTPS zorunlu olsun.

```sh
curl -X POST localhost:8787/api/moves -H 'X-Staff-Pin: 1111' \
     -d '{"sku":"5402816","zone":"Z-ERK","shelf":"E3","src":"El terminali"}'
curl -N localhost:8787/api/stream
```

## Uygulama nasıl bağlanır

`js/api.js` (`window.Api`) açılışta `GET {adres}/api/health`'i 1,5 sn zaman aşımıyla yoklar:

- yanıt gelirse **online**: durumu çeker, `/api/stream`'e bağlanır, değişiklikler `Api.onChange` ile gelir;
- gelmezse **local**: tüm `Api.push*` çağrıları hemen `{ local: true }` döner, uygulama localStorage ile devam eder.

Sunucu adresi önceliği:

1. `?api=https://sunucu.ornek.com` — adres çubuğundan; `localStorage['reyonbul.api']`'ye kaydedilir.
   `?api=off` kaydı siler ve yerel moda zorlar.
2. `localStorage['reyonbul.api']`
3. `Api.init({ base })`
4. Sayfanın kendi kökeni (uygulama bu sunucudan açıldıysa hiçbir ayar gerekmez).

Örnek: uygulama GitHub Pages'te, sunucu başka yerde →
`https://kullanici.github.io/lc-waikiki/?api=https://reyonbul-api.ornek.com`

Ağ kesilirse gönderilemeyen istekler `localStorage['reyonbul.outbox']`'ta bekler ve bağlantı gelince sırayla
gönderilir (PIN kutuya yazılmaz; gönderirken oturumdaki PIN kullanılır).

## Yayına alma

- Herhangi bir Node barındırıcısı olur (VPS + systemd, Render, Fly.io, Railway, mağaza içi mini PC...).
  Tek süreç yeterli; veri yerel dosyada olduğundan **kalıcı disk** gerekir ve birden çok kopya (replica)
  çalıştırılmamalıdır.
- Telefonlarda kamera (QR/barkod) ve hareket sensörleri (adım takibi) yalnızca **HTTPS**'te çalışır.
  Sunucuyu bir TLS sonlandırıcının (Caddy, nginx, barındırıcının kendi HTTPS'i) arkasına koyun ve
  `TRUST_PROXY=1` verin.
- Ters vekilde SSE için tamponlamayı kapatın (nginx: `proxy_buffering off;` — sunucu ayrıca
  `X-Accel-Buffering: no` gönderir) ve okuma zaman aşımını 25 sn'den uzun tutun.
- Not: `sw.js` aynı kökenden gelen tüm GET isteklerini önbelleğe alır; `/api/` yollarını hariç tutmak gerekir
  (`api.js` sağlık yoklamasındaki `n` değeriyle eski önbellek yanıtını zaten ayırt eder).
