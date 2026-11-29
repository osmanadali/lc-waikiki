# Reyon Bul: mağaza içi ürün konum sistemi

Müşteri telefonundan bir ürünü arar; ürünün **hangi katta, hangi reyonda, hangi rafta** olduğunu kat planında, girişten (veya merdivenden) çizilen rotayla görür. Personel tarafı ürünlerin raf konumunu günceller.

Pilot mağaza: **LCY2 Mersin**. Mersin bölgesinde iletişimi en kolay kurulan mağazaya göre değişebilir.

> **Gerçek olan:** ürünler, fiyatlar ve fotoğraflar (lcw.com'dan). **Sentetik olan:** kat planı, raf yerleri, stoklar, EAN-13 barkodlar, depo stoğu, personel, beacon kaydı ve 30 günlük kullanım istatistikleri (`tools/synth.py` → `js/synth.js`). Gerçek veri geldiğinde aynı biçimde değiştirilir; uygulama kodu değişmez.

## Hazır olanlar (uçtan uca)

| Parça | Nerede | Durum |
|---|---|---|
| Müşteri uygulaması (PWA) | `index.html` | Arama, ürün sayfası, 3D harita, rota, favori turu, "Bulamadım" |
| Barkod okutma (EAN-13) | `js/barcode.js` | Kütüphanesiz okuyucu (iPhone dahil); Android'de yerleşik okuyucu. Müşteri: ürünün beden/renk/stoğu. Personel: barkod → raf QR ile atama |
| Askı etiketleri | `labels.html` | Her ürün × beden için barkodlu etiket, A4'e yazdırma |
| Konum QR etiketleri | `qr.html` | Giriş, merdiven, kasa ve her raf |
| Personel girişi | Personel sekmesi | PIN ile (demo: 1907 müdür, 1111 satış, 4444 depo) |
| Sunucu + canlı senkron | `server/` | Sıfır bağımlılık Node; REST + SSE; personel değişikliği tüm telefonlarda anında. Bkz. `server/README.md` |
| Mağaza paneli | `dashboard.html` | KPI'lar, 30 gün eğilim, saatlik profil, aramalar, reyon yoğunluğu, stok uyarıları, bildirimler, beacon sağlığı |
| Beacon konumu | `js/beacons.js` | Trilaterasyon + adım sayar füzyonu, doğruluk testi |
| Telefon uygulaması | `native/` | Capacitor 6 (Android + iOS), BLE tarama ve barometre köprüsü. Bkz. `docs/native-uygulama.md` |
| Raf önizleme | `js/rack3d.js` | Rafa dokun → raf önünde büyür; kıyafet askıda döner, kaydırarak gez, 360° incele; "Ürün ayrıntısı" ile bölünmüş görünüm |
| Ürüne özel 3B modeller | `tools/blender/` | Blender (bpy) ile: kumaş simülasyonlu kıyafet varyantları (`models/g`), fotoğraftan tarif çıkarılmış ayakkabı/çanta (`models/p`), genel modeller (`models/garments.glb`) |
| Gizlilik | `privacy.html` | KVKK aydınlatma (taslak), anonim istatistik kapatma, "verilerimi sil" |
| Rakip analizi | `docs/rakip-analizi.md` | Moda ve yapı market uygulamaları karşılaştırması, dersler |

**Modelleri yeniden üretmek:** `python -m venv blenv && blenv/bin/pip install bpy==5.3.0`, sonra `blenv/bin/python tools/blender/build_garments.py` (genel), `build_products.py` (ayakkabı/çanta), `garment_variants.py --shard=0/4` … (kıyafet varyantları, paralel çalıştırılabilir).

**Kalite ölçümü (Lighthouse, mobil, Kasım 2026):** performans 84, erişilebilirlik 100, en iyi uygulamalar 100, SEO 100.

Sunucuyla çalıştırma: `node server/server.js` → `http://localhost:8787`. Sunucusuz açılırsa uygulama yerel modda çalışır (veriler yalnızca o telefonda).

## Çalıştırma

Kurulum gerekmez. `index.html` dosyasını tarayıcıda açmak yeterli. Kamera (QR), sensörler ve çevrimdışı mod için sayfa bir sunucudan (telefonda **https**) açılmalı. Aynı ağda denemek için:

```bash
python3 -m http.server 8000
# telefondan: http://<bilgisayar-ip>:8000
```

Mağazada müşteriye açmak için: her reyona / girişe **QR kod** asılır, QR bu sayfayı açar (uygulama indirmek gerekmez).

## Uygulama düzeni (mobil)

- **Ürünler (lcw.com'dan otomatik):** `python3 tools/lcw_import.py` lcw.com'daki 24 kategori sayfasını okur (istekler arası 1,2 sn) ve `js/data.js` içindeki ürün listesini yeniden üretir: ürün kodu, alt marka, ad, güncel fiyat, renk, **ürün fotoğrafı**, puan ve ürün sayfası bağlantısı. Son çekim: 167 ürün. Ham çıktı `tools/lcw-products.json`. Fotoğraflar lcw.com görsel sunucusundan doğrudan gösterilir (kopyalanmaz); yüklenemezse uygulamanın kendi çizimi görünür. Mağaza stoğu ve raf yeri sitede olmadığı için örnektir; liste sayfalarında indirim gösterilmediğinden yalnızca Fırsat Reyonu'nda "örnek kampanya" vardır. Kategori → reyon/raf eşlemesi aracın başındaki `CATEGORIES` listesindedir. Uygulama LC Waikiki'nin resmi uygulaması değildir; görsellerin üretimde kullanımı LC Waikiki'nin iznini gerektirir.
- **Tasarım:** "vitrin" dili: mürekkep siyahı + kırık beyaz, kobalt vurgu, mercan indirim; başlıklar Bricolage Grotesque, metin Inter. Ürün görselleri ürünün kendi rengiyle tonlanmış zeminde; alt marka (LCW VISION, XSIDE, KOOR SPORT…) üst satırda. Alt gezinme yüzen koyu hap.
- **Yol haritası:** en üst düzeye taşımak için gerekenler ve pilot planı: [`docs/yol-haritasi.md`](docs/yol-haritasi.md).

- **Mağaza (örnek):** 56 × 36 m, 2 kat, 10 satış reyonu (Kadın, Aksesuar & Çanta, Ayakkabı, İç Giyim, Fırsat Reyonu, Erkek, Çocuk, Bebek, Spor, Ev & Yaşam), 41 ürün.
- **Stok ve indirim:** her üründe stok rozeti (Stokta / Son N / Tükendi), toplam adet ve hangi bedenlerin olduğu; indirimli ürünlerde eski fiyat üstü çizili + yüzde rozeti. "% İndirimli" ve "Stokta olan" filtreleri. 3D haritada indirimli rafların üstünde kırmızı "%NN İNDİRİM" tabelası. Tükenmiş üründe uyarı.
- **Otomatik konum:** "Beni rafa götür"e basınca adım/pusula sensörleri kendiliğinden başlar; konum bilinmiyorsa girişten başlanır (±5 m, QR veya haritaya dokunarak kesinleşir) ve yol tarifi hemen başlar. Mavi nokta her adımda ilerler; **yön modunda** harita kullanıcının yürüdüğü yöne döner (konum düğmesine ikinci dokunuş).
- **Alt sayfalar:** ürün penceresi yarım ekran açılır, parmakla yukarı çekince tam ekran olur, aşağı atınca kapanır; harita kartı aşağı itilince yalnızca başlık kalır.

- **Alt sekmeler:** Ara · Harita · Personel. Üst barda "?" tanıtım turunu yeniden açar.
- **Ara:** ürün adı/renk/kodla arama, kategori çipleri, son bakılanlar, ürün görseli (kıyafet tipi ve renginde çizim), stok rozeti.
- **Ürün kartı (alt sayfa):** kat/reyon/raf, "Beni rafa götür", "Haritada gör", rotalı kat planı, beden stoğu. Tutamaçtan aşağı çekince ya da telefonun geri tuşuyla kapanır.
- **Harita:** tam ekran 3D. Kat seçici, pusula (dokununca tüm mağaza), 2D/3D görünüm, konumuma odaklan, rotada sesli yönlendirme. Alt kart tutamaçtan çekilerek küçültülür/büyütülür.
  - **Parmak hareketleri:** tek parmak kaydır · iki parmak sıkıştır (yakınlaştır) · iki parmakla çevir (döndür) · çift dokun (o noktaya yaklaş) · rafa dokun (o raftaki ürünler, "Buraya git"). Masaüstünde: sol tık kaydır, sağ tık döndür, tekerlek yakınlaştır.
- **Tanıtım turu:** ilk açılışta 4 adımlık kısa anlatım (kaydırılabilir), haritayı ilk açışta parmak hareketleri ipucu.
- **Görüntü kararlılığı:** derinlik hassasiyeti için kamera yakın/uzak sınırı daraltıldı, saydam katmanlar opak yapıldı ya da sabit çizim sırası verildi, duvar üniteleri duvardan ayrıldı, kenar yumuşatma her cihazda açık, çözünürlük yalnızca düşer (inip çıkmaz), hareketler kare hızından bağımsız.

## Prototipte neler var

- **3D mağaza görünümü (varsayılan):** Katlar üst üste 3D olarak çizilir. Raflar gerçek kutular, hedef raf kırmızı parlar ve üstünde zıplayan bir işaret durur. Girişten (gerekirse merdivenden yukarı) rafa kadar hareketli bir rota çizilir. Parmakla döndürülür / yakınlaştırılır; "Rafa yaklaş" ve "Tüm mağaza" düğmeleri kamerayı uçurur. WebGL olmayan cihazlarda otomatik 2D plana düşer.
- **Gerçekçi mağaza içi (3D):** Her raf alanına ürün tipine göre mobilya kurulur: çift askılık (H stand), yuvarlak askılık, katlı ürün masası, ayakkabı/çanta rafı. Arka ve sol duvarlarda duvar üniteleri (önden asılı ürün + katlı raf), reyon önlerinde manken podyumları, kasa bankosu, deneme kabinleri ve tavandan sarkan reyon tabelaları var. Mankenler kadın, erkek ve çocuk oranlarında, eklemli (omuz, dirsek, kalça, diz) ve üç farklı pozda. Kıyafetler vücudu saran 3D giysiler: elbise eteği, kaban ve gömlek düğmeleri, uzun/kısa kollar, pantolon paçaları. Ürünler gerçek renkleriyle askıda görünür. Aranan ürünün rafındaki kıyafetler o ürünün tipi ve rengindedir.
- **Kıyafet modelleri:** tişört, gömlek, kazak, mont/kaban, elbise, pantolon/jean, çocuk tişört, eşofman ve mont, bebek tulum, sneaker, bot, çanta, katlanmış ürün ve askı. Hepsi kodla üretilir (`js/models3d.js`), dışarıdan model dosyası yok. Yüzlerce kıyafet "instancing" ile tek seferde çizildiği için telefonda akıcı kalır. Tümünü görmek için: `models.html`.
- **Tasarım referansı:** LC Waikiki'nin İstinye Park konsept mağazası için yayımlanan tasarım yazısındaki "shop-in-shop" yaklaşımı: her departman kendi zemin rengi, duvar rengi ve tabelasıyla ayrışır, çocuk reyonu daha renkli. Gerçek LCY2 fotoğrafları/videosu gelirse mobilya ölçüleri ve renkler ona göre ayarlanmalı.
- **Canlı konum ve yol tarifi ("Beni rafa götür"):** Telefonda tam ekran navigasyon. Mavi nokta ve bakış yönü konisi kullanıcının yerini gösterir; raflardan/kabinlerden kaçan en kısa rota (A*) çizilir, katlar arası merdivenden geçer. "8 m sonra sağa dönün", "Merdivenle yukarı çıkın", "Vardınız" gibi talimatlar, titreşim ve isteğe bağlı Türkçe sesli yönlendirme. Ayrıntılar ve yöntem karşılaştırması: [`docs/konum-takibi.md`](docs/konum-takibi.md).
  - **Konum nasıl bulunur:** (1) reyon/raf önündeki **QR etiketi** okutulur (uygulama içinden ya da telefon kamerasıyla, `index.html?at=K3`); (2) **adım + pusula** takibi aradaki yürüyüşü izler, koridorlara oturtulur, iki QR arasında adım boyu ve pusula sapması kendini kalibre eder; (3) kullanıcı **haritada yerine dokunabilir**; (4) sensörsüz cihazlar için **demo yürüyüş**.
  - **"📍 Neredeyim?"** butonu ürün seçmeden konumu gösterir.
  - **QR etiketleri:** `qr.html` (personel ekranından da açılır) tüm noktaların etiketlerini yazdırılabilir halde üretir.
- **Mobil ve performans:** 3D kütüphanesi ilk açılışta değil, harita açılınca yüklenir (ilk açılış ~80 ms). Çizim boşta 30 fps'e iner, sekme gizliyken durur; kare süresi uzarsa çözünürlük kendiliğinden düşer. Mobilyalar ve mankenler malzemeye göre birleştirilir, kıyafetler instancing ile çizilir. Uygulama **PWA**: ana ekrana eklenebilir ve service worker sayesinde **internetsiz de açılır**.
- **Müşteri:** Türkçe karakterden bağımsız arama ("cocuk" = "çocuk"), kategori filtreleri, stok durumu (Stokta / Son N / Tükendi), beden bazlı stok. Kat planında hedef raf yanıp söner, girişten rafa rota çizilir. Ürün üst kattaysa zemin katta merdivene giden yol gösterilir.
- **Akıllı arama** (`js/search.js`): yazım hatası toleransı ("pantolan" → pantolon, "Bunu mu demek istedin?"), eş anlamlılar (kot = jean, bayan = kadın, hoodie = kapüşonlu), doğal dil süzgeçleri ("siyah 38 beden jean", "mont 1000 tl altı", "300-600 erkek", "indirimli tişört", "xl erkek mont"). Anlaşılan süzgeçler çip olarak gösterilir.
- **Favorilerden tek tur:** Favorideki stoktaki ürünler aynı rafta olanlar birleştirilerek duraklara ayrılır, en kısa yürüme sırasına dizilir ("4 ürün · 3 durak · 174 m"). Her durakta "Buldum · sıradaki".
- **"Bulamadım" bildirimi:** Müşteri rafa varıp ürünü bulamazsa personel ekranına bildirim düşer (yanlış raf / tükenmiş). Müşteriye benzer ürünler açılır.
- **BLE beacon konumu** (`js/beacons.js`): Tavan beacon'larıyla otomatik konum, adım sayarla füzyon, kat tespiti. Demo yürüyüş gerçekçi gürültüyle bunu canlandırır ve konum hatasını gösterir. Personel ekranında doğruluk testi var. Ayrıntı: `docs/konum-takibi.md`.
- **Personel:** müşteri "bulamadım" bildirimleri, beacon doğruluk testi, SKU/EPC okutup ürünü bir reyon ve rafa atama, RFID okuyucu okumasını simüle etme, son hareketler kaydı.
- Her ürünün "konum son doğrulama" zamanı ve kaynağı (sayım, personel, RFID okuyucu) gösterilir.

Demo verisi tarayıcıda (`localStorage`) tutulur. Gerçek sistemde bir sunucu/API olacak.

## Ürün konumu nasıl tespit edilir? (donanım planı)

Kıyafetteki beyaz, mıknatıslı alarm etiketi (**EAS hard tag**) kasada sökülür. Bu etiket kendi başına konum bildirmez: yalnızca kapıdaki alarm kapısını öttürür (AM 58 kHz veya RF 8,2 MHz). Konum için etiketin içine/yanına bir kimlik çipi gerekir. Seçenekler (ucuzdan pahalıya):

| Aşama | Yöntem | Hassasiyet | Maliyet / not |
|---|---|---|---|
| **0: Donanımsız MVP** | Her rafa bir raf QR/barkodu yapıştırılır. Personel ürünü rafa koyarken önce raf, sonra ürün barkodunu telefonla okutur. | Raf seviyesi (personel okuttuğu sürece) | Neredeyse sıfır. Prototipteki "Personel" ekranı bu. |
| **1: El terminali + RFID** | Ürünlerde **UHF RFID (EPC Gen2)** etiketi (fiyat etiketine gömülü ya da **EAS+RFID ikili teknoloji hard tag**). Personel günlük sayımda el okuyucuyla rafların önünden geçer; her okuma bir rafla eşleşir. | Raf seviyesi, günde 1–2 güncelleme | Etiket başına kuruş seviyesi (yapışkan RFID) veya hard tag maliyeti; el terminali. |
| **2: Sabit tavan okuyucular** | Tavana reyon başına RFID anten/okuyucu. Etiketler sürekli okunur, konum otomatik güncellenir. | Reyon seviyesi (~1–2 m), gerçek zamanlı | En pahalı kurulum; büyük mağazalar için. |
| (Önerilmez) BLE/beacon her ürüne | Her etikete pil ve Bluetooth çipi | 1–3 m | Etiket başına pahalı, pil derdi var. Binlerce ürün için uygun değil. |

**Öneri:** Pilotu **Aşama 0** ile başlat (bir hafta içinde mağazada denenebilir). Ardından ürünlerde zaten RFID etiketi olup olmadığını mağaza/merkez ile **kontrol et**. Varsa Aşama 1'e geçmek yalnızca el okuyucu ve yazılım entegrasyonu demek.

## Mimari (hedef)

```
[RFID el terminali / tavan okuyucu / personel telefonu]
            │  okuma: EPC + okuyucu/raf kimliği + zaman
            ▼
     [Konum servisi (API)] ── stok/ürün verisi ◄── mağaza stok sistemi
            │  ürün → (kat, reyon, raf, son görülme)
            ▼
 [Reyon Bul web arayüzü]  ← müşteri QR ile açar
```

## Dosyalar

- `index.html`: arayüz iskeleti (müşteri + personel modları, ürün detay paneli)
- `css/style.css`: mobil öncelikli stil, karanlık mod
- `js/data.js`: örnek mağaza planı, raflar, ürünler (**gerçek veriyle değiştirilecek**)
- `js/catalog.js`: ortak renkler, kıyafet tipleri ve siluetler (3D modeller ve ürün görselleri aynı kaynaktan)
- `js/layout.js`: ortak mağaza yerleşimi (raflar, engeller, merdiven, QR noktaları)
- `js/nav.js`: konum takibi (QR, adım + pusula, haritada seçim, beacon füzyonu, demo) ve rota motoru (A*), yönlendirme
- `js/beacons.js`: BLE beacon yerleşimi, RSSI→konum (trilaterasyon), simülasyon ve doğruluk testi
- `js/search.js`: akıllı arama (eş anlamlı, yazım hatası, beden/renk/fiyat süzgeçleri)
- `qr.html`: yazdırılabilir konum QR etiketleri
- `docs/konum-takibi.md`: iç mekân konum yöntemleri araştırması ve öneri
- `manifest.webmanifest`, `sw.js`, `icons/`: PWA (ana ekrana ekleme, çevrimdışı)
- `models.html`: 3D model galerisi (kıyafetler, askılıklar, reyon mobilyaları)
- `js/models3d.js`: kıyafet, askı ve mobilya modelleri (prosedürel)
- `js/map3d.js`: 3D mağaza sahnesi (katlar, raflar, merdiven, rota, kamera)
- `vendor/`: three.js r147, OrbitControls, BufferGeometryUtils, jsQR (QR okuma) ve qrcode-generator (QR üretme) (MIT lisansı, yerel kopya: mağaza wifi'si zayıfsa da çalışır)
- `js/app.js`: arama, 2D kat planı ve rota, 3D/2D geçişi, personel atama, RFID simülasyonu
- `js/synth.js`, `tools/synth.py`: sentetik operasyon verisi (barkod, depo stoğu, personel, istatistik)
- `js/barcode.js`: EAN-13 üretme (SVG) ve kameradan okuma
- `js/api.js`, `server/`: sunucu istemcisi (çevrimdışı yedekli) ve Node sunucusu
- `dashboard.html`, `js/dashboard.js`, `css/dashboard.css`: mağaza müdürü paneli
- `labels.html`: barkodlu askı etiketleri
- `native/`, `docs/native-uygulama.md`: Android/iOS uygulaması (Capacitor)

## Sonraki adımlar

1. LCY2'den (veya seçilen mağazadan) gerçek kat planı ve reyon/raf isimleri.
2. Ürün etiketlerinde RFID var mı, EAS etiketinin tipi ne (AM/RF)? Mağaza ile netleştir.
3. Ürün/stok verisinin nereden alınacağı (mağaza sistemi dışa aktarımı / API).
4. Sunucuyu bir https adresine kurmak (`server/README.md`), uygulamayı mağaza kimlikleriyle (gerçek PIN/SSO) bağlamak.
