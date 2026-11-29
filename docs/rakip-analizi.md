# Rakip ve emsal uygulama analizi

Kasım 2026. Kaynaklar: resmi yardım sayfaları, App Store listeleri ve yorumları, basın. Bazı sayfalar erişime kapalıydı; doğrulanamayan maddeler "?" ile işaretli.

## Kısa sonuç

- Moda uygulamaları **mağaza ve beden stoğunu** gösteriyor (LC Waikiki, H&M, Uniqlo, Primark, Koton) ama **ürünün mağazanın neresinde olduğunu göstermiyor**.
- Zara "Store Mode" ürünü planda gösteriyor, ancak bölge düzeyinde (raf değil).
- **Raf/koridor düzeyinde konum + harita** yalnızca moda dışı perakendede var: Home Depot, Lowe's, Walmart, Target, IKEA.
- Hiçbir moda uygulamasında **mağaza içi yol tarifi** (mavi nokta + rota) bulunamadı.
- Yorumlardaki ortak şikâyet **stok güvenilirliği**: "stokta görünüyordu, yok çıktı" (LCW), mağaza stok sorgusu donuyor (H&M), "düşük stok garanti değil" (Uniqlo).

## Karşılaştırma

E = var, K = kısmi, H = yok, ? = doğrulanamadı.

| Uygulama | Mağaza stoğu | Beden bazlı | Raf/koridor | Harita | Yol tarifi | Barkod | Kabin/rezerv | Personel |
|---|---|---|---|---|---|---|---|---|
| LC Waikiki | E | E | H | H | H | E | ? | H |
| Koton | E | ? | H | H | H | E | gel-al | H |
| Zara | E | E | K (bölge) | E | H | ? | E (kabin sırası) | ? |
| H&M | E | E | H | H | H | E (Scan & Find) | H | H |
| Uniqlo | E | E | H | H | H | E | gel-al | H |
| Nike | E | E | H | H | H | E | E | E (getirme) |
| Home Depot | E | – | E (koridor + bölme) | E | H | E | – | E (YZ asistan) |
| Lowe's | E | – | E (~60 cm bölme) | E | K (AR pilotu) | E | – | K (çağrı butonu) |
| Walmart | E | – | E | E | H | E | – | ? |
| Target | E | – | E | E | K (BLE mavi nokta) | E | – | ? |
| IKEA | E | – | E | E | K | E | – | ? |
| **Reyon Bul** | E | E | **E (raf)** | **E (3B)** | **E (adım adım)** | E | – | **E** |

## Dersler ve uygulamadaki karşılığı

| # | Ders (emsal / eleştiri) | Reyon Bul'da | Durum |
|---|---|---|---|
| 1 | Mağazaya girince otomatik "mağaza modu" (Home Depot) | Ana sayfa mağaza şeridi; konum otomatik başlar, girişten varsayılır | Kısmen: konum izni yoksa QR ile giriş |
| 2 | Arama sonucunda konum satırı (Walmart, Lowe's) | Her kartta "Kat · Reyon · Raf" | Var |
| 3 | Beden ızgarası: bu mağazada var / az / yok (LCW çoklu beden) | Beden çipleri: az kalan turuncu, olmayan çizili | Var |
| 4 | Veri tazeliği damgası (LCW güven sorunu) | "Raf bilgisi son doğrulama: 12 dk önce · kaynak" | Var |
| 5 | Barkod her ekrandan bir dokunuşla (H&M Scan & Find) | Ana sayfa ve liste çubuğunda barkod butonu; okutunca beden + stok + raf | Var |
| 6 | Haritada tek hedef pini + ilerleme + konum güveni (Target, Walmart) | Hedef rafın üstünde ürün fotoğraflı kart, ilerleme çubuğu, güven halkası | Var |
| 7 | Alışveriş listesi toplama modu (IKEA'nın kaldırınca eleştirildiği özellik) | Favorilerden tek tur: en kısa sıra, "Buldum · sıradaki" | Var (okutunca "toplandı" işareti eklenecek) |
| 8 | Raf düzeyinde görsel (Lowe's bölme hassasiyetinin ötesi) | Raf önizleme: askıda dönen kıyafet, 360° inceleme | Var |
| 9 | "Bulamadım" + alternatif (Nike getirme, Lowe's çağrı) | Bildirim personele düşer, benzer ürünler açılır, "Personelden iste" (depodan) | Var |
| 10 | Kabin sırası ancak gerçekçi süreyle (Zara kuyruk eleştirisi) | Ana akışa bağlanmadı | Bilinçli olarak yok |
| 11 | Personel raf atama: üç adım, tek el, geri al | Barkod → raf QR → onay | Var (toplu okutma ve geri al eklenecek) |
| 12 | Yönetici analitiği: sonuçsuz aramalar, bulunamayanlar (Pointr) | Mağaza paneli: sonuçsuz aramalar, bildirimler, stok uyarıları, beacon sağlığı | Var ("eskiyen raf verisi" eklenecek) |
| 13 | Konumu bilinmeyen ürüne "muhtemelen bu reyon" (Lowe's), açıkça tahmin olarak | — | Eklenecek |
| 14 | Çevrimdışı dayanıklılık (rakiplerde doğrulanamadı) | PWA önbelleği: plan, modeller, QR noktaları çevrimdışı | Var |
| 15 | Wi-Fi koridor düzeyi için yetersiz (Lowe's tespiti) | QR + adım sayar + BLE beacon füzyonu | Var |

## Konumlandırma

- **Mesaj:** "Markanızın uygulamasına mağaza katmanı ekliyoruz." Yeni bir müşteri uygulaması değil; marka uygulamasındaki "Mağazada bul" butonundan, mağaza girişindeki QR'dan ya da etiket barkodundan açılan hizmet.
- **Marka tarafsızlığı:** Renk, logo, yazı tipi tema ile değişir. Gerçek bir markanın görünümünü kopyalamamak, "X ile çalışıyoruz" izlenimi vermemek.
- **Satış argümanları:** Primark web ziyaretçilerinin %25'i stok kontrolü kullanıyor (talep kanıtı). Zara'nın RFID ile yaptığını RFID yatırımı olmadan raf QR'ı ve personel akışıyla sağlamak.
- **Kaçınılacaklar:** Doğrulanmamış doğruluk iddiası ("1 m hassasiyet"); konum verisinin pazarlamada kullanılacağı imasi. Doğrusu: "raf düzeyi, QR ile düzeltilen; konum yalnızca mağaza içinde ve izinle".

## Kaynaklar (seçme)

- LC Waikiki App Store: https://apps.apple.com/tr/app/id806222359
- Zara Store Mode: https://www.zara.com/mx/en/help-center/StoreMode , https://retail-systems.com/rs/Zara_Rolls_Out_Store_Mode_App_In_The_UK.php
- H&M App Store: https://apps.apple.com/gb/app/id834465911
- Uniqlo stok: https://faq-us.uniqlo.com/articles/en_US/Knowledge/How-can-I-find-out-if-a-particular-item-is-available-in-store
- Home Depot: https://corporate.homedepot.com/news/company/hammers-nails-and-code-interconnected-shopping-experience
- Lowe's: https://www.computerworld.com/article/2486318/app-helps-lowe-s-shoppers-find-products-without-asking.html
- Walmart: https://corporate.walmart.com/news/2019/11/27/walmart-apps-store-maps-help-customers-find-time-and-products-this-holiday-season
- Target: https://techcrunch.com/2017/09/20/target-rolls-out-bluetooth-beacon-technology-in-stores-to-power-new-indoor-maps-in-its-app
- IKEA: https://www.ikea.com/es/en/ikea-app/
- Pointr: https://www.pointr.tech/sectors/retail
- Primark: https://corporate.primark.com/en-ie/a/news/corporate-news/primarks-first-mobile-app-launches-in-northern-ireland
