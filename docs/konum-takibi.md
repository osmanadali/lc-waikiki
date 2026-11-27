# Mağaza içi konum takibi: seçenekler ve öneri

Amaç: müşteri telefonunu açtığında **mağazanın neresinde olduğunu** görsün ve aradığı rafa adım adım yönlendirilsin.

## Kısa cevap

GPS bina içinde çalışmaz. Telefonun tarayıcısından (uygulama indirmeden) bugün güvenilir şekilde kullanılabilen yöntem:

> **QR noktaları (kesin konum) + adım/pusula takibi (aradaki yürüyüş) + koridorlara oturtma**

Bu depoda bu yöntem çalışır halde. Daha hassas ve tamamen otomatik takip için (BLE beacon, UWB, manyetik iz) **yerel (native) uygulama** gerekir, çünkü tarayıcılar bu sensörlere erişim vermiyor (özellikle iPhone).

## Yöntemler

| Yöntem | Hassasiyet | Web'de (uygulamasız) çalışır mı? | Mağazaya donanım | Not |
|---|---|---|---|---|
| **QR noktası** (raf/reyon/girişte etiket) | ~1 m, okutulan anda | ✅ Tüm telefonlar (kamera) | Kâğıt etiket | Sürekli değil; okutunca kesinleşir. Bu depoda var. |
| **Adım + pusula (PDR)** | Başta ~1 m, her adımda büyür (10 adımda ±2 m civarı) | ✅ Android Chrome; iPhone'da kullanıcı izni ile | Yok | Telefonun ivme ve yön sensörü. Kayma (drift) olur; QR ile sıfırlanır. Bu depoda var. |
| **Haritada dokunma** | ~2 m | ✅ | Yok | Kullanıcı "buradayım" der. Bu depoda var. |
| **BLE beacon** (Bluetooth işaretçi) | 1–3 m | ❌ iPhone Safari'de Web Bluetooth yok; Android Chrome'da kısmi, pasif tarama bayrak arkasında | Beacon (pil) her ~8–10 m | En yaygın perakende çözümü, ama **native uygulama** ister. |
| **Wi-Fi RTT** | 1–3 m | ❌ Yalnızca Android native | RTT destekli erişim noktası | iPhone desteklemiyor. |
| **UWB** (ultra geniş bant) | 10–50 cm | ❌ Native, yeni telefonlar | UWB anten | En hassas, en pahalı; telefonların çoğunda yok. |
| **Manyetik iz** (geomagnetic) | 2–3 m | ❌ Native SDK | Yok (bir kez harita çıkarılır) | Binanın çeliğinden "parmak izi". |
| **Görsel konum (VPS)** | <1 m | ⚠️ Teorik olarak web'de mümkün, ağır | Yok (3D tarama gerekir) | Kamera sürekli açık, pil ve işlem yükü yüksek. |
| **GPS / Geolocation** | 10–50 m | ✅ | Yok | Bina içinde işe yaramaz; yalnızca "mağazada mı?" kontrolü için. |

## Bu depoda ne yapıldı

1. **QR noktaları** (`qr.html`): giriş, merdivenler, kasa ve her rafın önü için yazdırılabilir etiketler. Telefon kamerasıyla okutulunca `index.html?at=K3` açılır ve konum kesinleşir. Uygulama içinde de QR okuyucu var (Android'de yerleşik `BarcodeDetector`, iPhone'da `jsQR`).
2. **Adım + pusula** (`js/nav.js`): ivme büyüklüğünde tepe algılama ile adım sayma; iOS'ta `webkitCompassHeading`, Android'de `deviceorientationabsolute` ile yön.
3. **Koridora oturtma (map-matching)**: adım bir rafın/duvarın içine düşerse kaydırılır, rotaya yakınsa rotaya doğru hafifçe çekilir.
4. **Kendi kendini kalibre etme**: kullanıcı iki QR noktası arasında yürüdüğünde, gerçek mesafe/yön ile adım takibinin ölçtüğü karşılaştırılır; **adım boyu** ve **pusula sapması** otomatik düzeltilir ve telefonda saklanır.
5. **Rota**: 0,5 m ızgarada A*: raflar, podyumlar, kabinler, kasa ve duvarlar engel. Katlar arası merdiven üzerinden. Her konum güncellemesinde yeniden hesaplanır (saniyede en fazla 4 kez).
6. **Yönlendirme**: "8 m sonra sağa dönün", "Merdivenle yukarı çıkın", "Vardınız"; titreşim ve isteğe bağlı **sesli** (Türkçe) yönlendirme.
7. **Demo yürüyüş**: sensörsüz cihazda (masaüstü) rotayı canlandırır.

### Bilinen sınırlar (web)

- **Kat değişimi otomatik algılanmaz** (tarayıcıda barometre yok). Merdivene gelince "1. kata çıktım" butonu çıkar ya da üst kattaki QR okutulur.
- **Pusula sapması**: mağazadaki metal raflar pusulayı saptırabilir. Kalibrasyon ve QR ile sıfırlama bunu azaltır, ama tamamen yok etmez.
- **`STORE.northDeg`** (`js/data.js`): kat planının "yukarı" yönünün pusuladaki karşılığı. Gerçek mağazada bir kez ölçülüp girilmeli (telefon pusulasıyla, planın üst kenarına bakarak).

## Öneri (yol haritası)

1. **Pilot (hemen)**: Bu web sürümü + yazdırılmış QR etiketleri. Ek donanım yok, maliyet ≈ etiket baskısı.
2. **Ölçüm**: Pilotta kaç kişi QR okutuyor, rotayı tamamlıyor; adım takibi ne kadar kayıyor? (Analitik eklenebilir.)
3. **Gelişmiş (gerekirse)**: LC Waikiki'nin mobil uygulamasına bu harita ve rota motoru gömülür; **BLE beacon** veya **manyetik iz** ile tamamen otomatik konum. Beacon başına pil ve bakım maliyeti hesaba katılmalı.

## Kaynaklar

- Web Bluetooth tarayıcı desteği: [caniuse](https://caniuse.com/web-bluetooth), [WHATWG uygulama durumu](https://raw.githubusercontent.com/whatwg/bluetooth/main/implementation-status.md), [WebKit hata kaydı](https://bugs.webkit.org/show_bug.cgi?id=101034)
- İç mekân konum karşılaştırmaları (BLE, Wi-Fi RTT, UWB, manyetik): [Sensors 2024 tablo](https://pmc.ncbi.nlm.nih.gov/articles/PMC11548171/table/sensors-24-06876-t008), [Perakende mağazada BLE ile konum (2019)](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6832989/), [Yardımcı navigasyon teknolojileri taraması](https://arxiv.org/pdf/2611.00671)
- Cihaz yönü / hareket API'si ve izinler: [W3C Device Orientation and Motion](https://www.w3.org/TR/orientation-event/), [web.dev: Device orientation](https://web.dev/articles/device-orientation)
