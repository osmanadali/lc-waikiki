# Reyon Bul: mağaza içi ürün konum sistemi

Müşteri telefonundan bir ürünü arar; ürünün **hangi katta, hangi reyonda, hangi rafta** olduğunu kat planında, girişten (veya merdivenden) çizilen rotayla görür. Personel tarafı ürünlerin raf konumunu günceller.

Pilot mağaza: **LCY2 Mersin**. Mersin bölgesinde iletişimi en kolay kurulan mağazaya göre değişebilir.

> Bu depo şu an bir **arayüz prototipi**. Kat planı, reyonlar ve ürünler `js/data.js` içinde **örnek veri**. Gerçek mağaza planı alınınca güncellenecek.

## Çalıştırma

Kurulum gerekmez. `index.html` dosyasını tarayıcıda açmak yeterli. Telefonda denemek için aynı ağda:

```bash
python3 -m http.server 8000
# telefondan: http://<bilgisayar-ip>:8000
```

Mağazada müşteriye açmak için: her reyona / girişe **QR kod** asılır, QR bu sayfayı açar (uygulama indirmek gerekmez).

## Prototipte neler var

- **3D mağaza görünümü (varsayılan):** Katlar üst üste 3D olarak çizilir. Raflar gerçek kutular, hedef raf kırmızı parlar ve üstünde zıplayan bir işaret durur. Girişten (gerekirse merdivenden yukarı) rafa kadar hareketli bir rota çizilir. Parmakla döndürülür / yakınlaştırılır; "Rafa yaklaş" ve "Tüm mağaza" düğmeleri kamerayı uçurur. WebGL olmayan cihazlarda otomatik 2D plana düşer.
- **Müşteri:** Türkçe karakterden bağımsız arama ("cocuk" = "çocuk"), kategori filtreleri, stok durumu (Stokta / Son N / Tükendi), beden bazlı stok. Kat planında hedef raf yanıp söner, girişten rafa rota çizilir. Ürün üst kattaysa zemin katta merdivene giden yol gösterilir.
- **Personel:** SKU/EPC okutup ürünü bir reyon ve rafa atama, RFID okuyucu okumasını simüle etme, son hareketler kaydı.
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
- `js/map3d.js`: 3D mağaza sahnesi (katlar, raflar, merdiven, rota, kamera)
- `vendor/`: three.js r147 ve OrbitControls (MIT lisansı, yerel kopya: mağaza wifi'si zayıfsa da çalışır)
- `js/app.js`: arama, 2D kat planı ve rota, 3D/2D geçişi, personel atama, RFID simülasyonu

## Sonraki adımlar

1. LCY2'den (veya seçilen mağazadan) gerçek kat planı ve reyon/raf isimleri.
2. Ürün etiketlerinde RFID var mı, EAS etiketinin tipi ne (AM/RF)? Mağaza ile netleştir.
3. Ürün/stok verisinin nereden alınacağı (mağaza sistemi dışa aktarımı / API).
4. Küçük bir backend (konum servisi) ve personel girişleri için yetkilendirme.
