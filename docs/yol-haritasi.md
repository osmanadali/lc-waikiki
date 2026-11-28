# Reyon Bul: en üst düzeye taşımak için yol haritası

Bugünkü durum: çalışan bir web prototipi. 3D mağaza, rafa yol tarifi, QR + adım takibiyle konum, stok/indirim gösterimi, gerçek LCW ürün adları ve fiyatları (lcw.com, 28.11.2026). Eksik olan, **gerçek verinin ve gerçek konumun** bağlanması ve bunun bir mağazada kanıtlanması.

Öncelik sırası: önce "doğru ürün, doğru rafta, doğru stokla" (güven), sonra "kendiliğinden konum" (sihir), en son "ölçek" (1.000+ mağaza).

## 1. Veri: uygulamanın söylediği doğru olmalı (en kritik)

| İhtiyaç | Neden | Nasıl |
|---|---|---|
| **Canlı ürün kataloğu** | Ad, görsel, fiyat, kampanya her gün değişiyor | LC Waikiki'nin ürün yönetim sistemi (PIM) veya e-ticaret API'si. Bugünkü veri elle toplandı. |
| **Mağaza bazında canlı stok** | "Stokta var" yanlışsa müşteri güveni gider | Mağaza stok sistemi / ERP, beden kırılımında, dakikalık güncelleme |
| **Ürün → raf eşlemesi** | Uygulamanın asıl değeri bu | 1. aşama: personel raf QR'ı + ürün barkodu okutur (bu prototipte var). 2. aşama: RFID el terminali. 3. aşama: tavan RFID okuyucular (otomatik) |
| **Gerçek kat planı** | Rota ve 3D bunun üstünde çalışıyor | Mağaza CAD/DWG planı. LCW'nin **VDP** (sanal tasarım ve planlama) projesindeki 3D mağaza verisi doğrudan kullanılabilir |
| **Gerçek kampanyalar** | İndirimler şu an örnek | Fiyat/kampanya motoru entegrasyonu |

## 2. Konum: kullanıcı hiçbir şey yapmadan yerini görmeli

Tarayıcı sınırları yüzünden tam otomatik konum **yerel (native) uygulama** gerektirir. Seçenekler, mağaza altyapısına göre:

1. **Mağaza Wi-Fi'ı ile ağ tarafı konum** (Cisco Spaces, Aruba/HPE, Juniper Mist, Meraki): erişim noktaları telefonun yerini hesaplar, uygulama sorar. Web'de de çalışabilir; müşteri mağaza Wi-Fi'ına bağlanmalı. ±3–5 m.
2. **BLE beacon** (mağaza başına ~30–60 adet, pilli): native uygulamada ±1–3 m. En yaygın perakende çözümü.
3. **Manyetik iz + adım takibi** (ör. IndoorAtlas tipi SDK'lar): ek donanım yok, bir kez harita çıkarılır. ±2–3 m.
4. **UWB**: santimetre düzeyi ama telefonların çoğunda yok; ileride.

Öneri: pilotta **Wi-Fi (varsa) + QR + adım takibi**, LCW uygulamasına geçişte **BLE veya manyetik iz**.

## 3. Ürün: müşteriye gerçekten zaman kazandırmalı

- **LC Waikiki uygulamasına gömme**: ayrı uygulama indirtmek yerine mevcut uygulamada "Mağazada bul" düğmesi. Ürün sayfasından tek dokunuşla rafa yol.
- **Beden + stok bildirimi**: "38 bedeni bu mağazada bitti, Forum Mersin'de 3 adet var" ve "gelince haber ver".
- **Rafa ayırt / kabine getir**: müşteri ürünü uygulamadan ayırır, personel kabine getirir.
- **Personel çağır**: bulunduğu reyona personel çağırma düğmesi (konumla birlikte).
- **Kamerayla ürün tanıma**: üründeki etiketi veya ürünün kendisini okut → diğer bedenler/renkler hangi rafta.
- **AR yön oku**: kamerada yerdeki ok ile yönlendirme (ARKit/ARCore; native).
- **Kişiselleştirme**: favoriler, "senin bedeninde stokta olanlar" filtresi, mağazaya girince kampanya bildirimi (izinli).

## 4. Personel ve operasyon (mağazaya doğrudan katkı)

- **Yanlış rafa konmuş ürün tespiti** (RFID okuması ↔ planogram karşılaştırması)
- **Reyon doldurma listesi**: depoda var, rafta yok
- **Sayım hızlandırma**: RFID el terminaliyle raf bazında sayım
- **Isı haritası**: en çok aranan ama bulunamayan ürünler, en çok gezilen reyonlar (anonim)

## 5. Teknik altyapı

- **Arka uç (backend)**: ürün/stok/konum servisleri, mağaza başına yapılandırma (kat planı, QR noktaları, pusula açısı)
- **Uygulama**: native (React Native / Flutter) veya LCW uygulamasına modül; 3D harita için mevcut kod (three.js) WebView'de ya da native 3D motoruna taşınabilir
- **Çevrimdışı**: mağaza içi zayıf bağlantıda önbellekli çalışma (bu prototipte PWA olarak var)
- **Ölçek**: 1.000+ mağaza için kat planından otomatik 3D ve rota ızgarası üretimi
- **İzleme**: hata raporlama, performans (düşük cihazlarda 30 fps altı uyarısı)

## 6. Güven, hukuk ve erişilebilirlik

- **KVKK**: konum ve sensör verisi için açık rıza, anonimleştirme, saklama süresi
- **Erişilebilirlik**: ekran okuyucu ile sesli yönlendirme (bu prototipte temel düzeyde var), yüksek kontrast, büyük yazı
- **Dil**: Türkçe + İngilizce + Arapça (Mersin'de turist ve yerleşik nüfus için)
- **Marka**: resmi LC Waikiki tasarım sistemi (renk, yazı tipi, ikonlar) ve onay süreci

## 7. Pilot planı (öneri)

| Hafta | İş |
|---|---|
| 1–2 | LCY2 kat planı, raf numaralandırma, QR etiketleri; personelle raf eşlemesi |
| 3 | Mağaza stok verisinin günlük aktarımı (ilk adım: dosya; sonra API) |
| 4–6 | 50–100 müşteriyle saha testi; QR + adım takibi doğruluğu ölçümü |
| 7–8 | Wi-Fi konum entegrasyonu (altyapı uygunsa) |

**Ölçülecekler (KPI)**: ürün bulma süresi (önce/sonra), "bulunamadı" şikâyeti, rotayı tamamlama oranı, uygulamadan gelen satış, personele sorulan "nerede?" sorusu sayısı.
