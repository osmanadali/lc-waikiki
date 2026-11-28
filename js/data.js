// ÖRNEK VERİ — LCY2 (Mersin) mağazasının gerçek yerleşimi değildir.
// Gerçek kat planı ve reyon bilgisi mağazadan alındığında bu dosya güncellenecek.
// İleride bu veri bir API'den (RFID okuyucu / stok sistemi) gelecek.
//
// Koordinatlar: kat planı pikseli, 1 px = 0,1 m. Mağaza 56 × 36 m, 2 kat.

window.STORE = {
  code: "LCY2",
  name: "LCY2 Mersin (örnek yerleşim)",
  size: { w: 560, h: 360 },
  // Kat planının "yukarı" kenarının pusula yönü (derece, kuzey = 0). Mağazada bir kez ölçülmeli;
  // adım takibi bu açıyla planın üzerine oturur. İki QR arasında yürüdükçe ince ayar otomatik.
  northDeg: 0,
  floors: [
    {
      id: 0,
      name: "Zemin Kat",
      zones: [
        { id: "Z-KAD", name: "Kadın Giyim", x: 20, y: 20, w: 250, h: 190, color: "#e86a92" },
        { id: "Z-AKS", name: "Aksesuar & Çanta", x: 290, y: 20, w: 250, h: 90, color: "#f2a541" },
        { id: "Z-AYK", name: "Ayakkabı", x: 290, y: 125, w: 250, h: 95, color: "#8a6fdf" },
        { id: "Z-ICG", name: "İç Giyim", x: 20, y: 230, w: 150, h: 75, color: "#c77dbb" },
        { id: "Z-DEN", name: "Kabinler", x: 185, y: 230, w: 85, h: 75, color: "#9aa5b1", service: true },
        { id: "Z-FRS", name: "Fırsat Reyonu", x: 20, y: 315, w: 250, h: 40, color: "#e5484d" },
        { id: "Z-KAS", name: "Kasa", x: 290, y: 240, w: 130, h: 55, color: "#9aa5b1", service: true }
      ],
      entrance: { x: 380, y: 340, label: "Giriş" },
      stairs: { x: 490, y: 290, label: "Merdiven" }
    },
    {
      id: 1,
      name: "1. Kat",
      zones: [
        { id: "Z-ERK", name: "Erkek Giyim", x: 20, y: 20, w: 250, h: 190, color: "#3d8bd9" },
        { id: "Z-COC", name: "Çocuk", x: 290, y: 20, w: 250, h: 110, color: "#2bb39a" },
        { id: "Z-BEB", name: "Bebek", x: 290, y: 145, w: 250, h: 75, color: "#7fc97f" },
        { id: "Z-SPR", name: "Spor Giyim", x: 20, y: 230, w: 250, h: 75, color: "#f08a24" },
        { id: "Z-EV", name: "Ev & Yaşam", x: 290, y: 240, w: 150, h: 60, color: "#c98f5a" }
      ],
      stairs: { x: 490, y: 290, label: "Merdiven" }
    }
  ]
};

// Raf = reyon içindeki alt bölüm. Haritada reyon kutusunun içinde ızgara olarak çizilir.
window.SHELVES = {
  "Z-KAD": ["K1", "K2", "K3", "K4", "K5", "K6", "K7", "K8", "K9"],
  "Z-AKS": ["A1", "A2", "A3"],
  "Z-AYK": ["Y1", "Y2", "Y3"],
  "Z-ICG": ["I1", "I2"],
  "Z-FRS": ["F1", "F2", "F3"],
  "Z-ERK": ["E1", "E2", "E3", "E4", "E5", "E6", "E7", "E8", "E9"],
  "Z-COC": ["C1", "C2", "C3", "C4", "C5", "C6"],
  "Z-BEB": ["B1", "B2", "B3"],
  "Z-SPR": ["S1", "S2", "S3"],
  "Z-EV": ["V1", "V2", "V3"]
};

// 95 ürün · ad, fiyat ve renk: lcw.com kategori sayfaları (28.11.2026).
// Raf yerleşimi, stok adetleri ve "promo" işaretli indirimler PROTOTİP İÇİN ÖRNEKTİR.
window.PRODUCTS = [
  {"sku": "W-1001", "name": "LCW EVERYDAY Yüksek Bel Wideleg Kadın Jean Pantolon", "cat": "Kadın", "color": "Siyah", "price": 1099.99, "zone": "Z-KAD", "shelf": "K1", "stock": {"36": 6, "38": 0, "40": 6, "42": 3}},
  {"sku": "W-1002", "name": "LCW JEANS Kate Flare Jean", "cat": "Kadın", "color": "Kahve", "price": 879.99, "zone": "Z-KAD", "shelf": "K1", "stock": {"36": 8, "38": 0, "40": 6, "42": 8}, "old": 1099.99, "promo": true},
  {"sku": "W-1003", "name": "LCW MODEST Leopar Desenli Wideleg Jean", "cat": "Kadın", "color": "Haki", "price": 1199.99, "zone": "Z-KAD", "shelf": "K1", "stock": {"36": 0, "38": 6, "40": 5, "42": 9}},
  {"sku": "W-1004", "name": "LCW JEANS Jüpiter Süper Skinny Fit Kadın Jean Pantolon", "cat": "Kadın", "color": "Siyah", "price": 799.99, "zone": "Z-KAD", "shelf": "K1", "stock": {"36": 7, "38": 8, "40": 6, "42": 9}},
  {"sku": "W-1005", "name": "LCW STUDIO Dik Yaka Desenli Katkat Şifon Elbise", "cat": "Kadın", "color": "Bordo", "price": 1299.99, "zone": "Z-KAD", "shelf": "K2", "stock": {"XS": 5, "S": 0, "M": 5, "L": 7, "XL": 3}},
  {"sku": "W-1006", "name": "LCW MODEST Fiyonk Nakışlı Sweat Elbise", "cat": "Kadın", "color": "Kahve", "price": 1099.99, "zone": "Z-KAD", "shelf": "K2", "stock": {"XS": 0, "S": 0, "M": 9, "L": 6, "XL": 8}},
  {"sku": "W-1007", "name": "LCW COMFORT Taşlı Mini Triko Elbise", "cat": "Kadın", "color": "Bordo", "price": 449.99, "zone": "Z-KAD", "shelf": "K2", "stock": {"XS": 0, "S": 0, "M": 0, "L": 0, "XL": 0}},
  {"sku": "W-1008", "name": "LCW MODEST Beli Kemerli Ekose Gömlek Elbise", "cat": "Kadın", "color": "Lacivert", "price": 1799.99, "zone": "Z-KAD", "shelf": "K2", "stock": {"XS": 5, "S": 0, "M": 5, "L": 5, "XL": 8}},
  {"sku": "W-1009", "name": "LCW VISION Kruvaze Yaka Kadın Kaşe Kaban", "cat": "Kadın", "color": "Siyah", "price": 2799.99, "zone": "Z-KAD", "shelf": "K3", "stock": {"XS": 2, "S": 7, "M": 6, "L": 7, "XL": 7}},
  {"sku": "W-1010", "name": "LCW VISION Kürklü Yaka Kadın Süet Görünümlü Mont", "cat": "Kadın", "color": "Bej", "price": 2299.99, "zone": "Z-KAD", "shelf": "K3", "stock": {"XS": 0, "S": 6, "M": 6, "L": 9, "XL": 0}},
  {"sku": "W-1011", "name": "LCW VISION Dik Yaka Oversize Kadın Deri Görünümlü Ceket", "cat": "Kadın", "color": "Siyah", "price": 2069.99, "zone": "Z-KAD", "shelf": "K3", "stock": {"XS": 6, "S": 3, "M": 9, "L": 7, "XL": 5}},
  {"sku": "W-1012", "name": "XSIDE Oversize Kadın Süet Görünümlü Mont", "cat": "Kadın", "color": "Kahve", "price": 2999.99, "zone": "Z-KAD", "shelf": "K3", "stock": {"XS": 4, "S": 8, "M": 2, "L": 8, "XL": 4}},
  {"sku": "W-1013", "name": "LC WAIKIKI Baklava Desenli Kadın Triko Kazak", "cat": "Kadın", "color": "Gri", "price": 539.99, "zone": "Z-KAD", "shelf": "K4", "stock": {"XS": 7, "S": 6, "M": 9, "L": 5, "XL": 0}, "old": 719.99, "promo": true},
  {"sku": "W-1014", "name": "LCW VISION V Yaka Oversize Kadın Triko Kazak", "cat": "Kadın", "color": "Kahve", "price": 899.99, "zone": "Z-KAD", "shelf": "K4", "stock": {"XS": 6, "S": 0, "M": 8, "L": 0, "XL": 2}},
  {"sku": "W-1015", "name": "LC WAIKIKI Polo Yaka Çizgili Kadın Triko Kazak", "cat": "Kadın", "color": "Lacivert", "price": 809.99, "zone": "Z-KAD", "shelf": "K4", "stock": {"XS": 8, "S": 3, "M": 6, "L": 8, "XL": 7}},
  {"sku": "W-1016", "name": "LCW COMFORT Polo Yaka Kadın Triko Kazak", "cat": "Kadın", "color": "Bordo", "price": 989.99, "zone": "Z-KAD", "shelf": "K4", "stock": {"XS": 7, "S": 8, "M": 3, "L": 8, "XL": 9}},
  {"sku": "W-1017", "name": "LCW EVERYDAY Basic Kadın Gömlek", "cat": "Kadın", "color": "Beyaz", "price": 809.99, "zone": "Z-KAD", "shelf": "K5", "stock": {"XS": 0, "S": 5, "M": 3, "L": 6, "XL": 8}},
  {"sku": "W-1018", "name": "LCW STUDIO Dik Yaka Çizgili Kadın Gömlek", "cat": "Kadın", "color": "Pembe", "price": 629.99, "zone": "Z-KAD", "shelf": "K5", "stock": {"XS": 6, "S": 0, "M": 9, "L": 8, "XL": 2}},
  {"sku": "W-1019", "name": "LCW VISION Oversize Poplin Kadın Gömlek", "cat": "Kadın", "color": "Kırmızı", "price": 899.99, "zone": "Z-KAD", "shelf": "K5", "stock": {"XS": 0, "S": 9, "M": 6, "L": 9, "XL": 0}},
  {"sku": "W-1020", "name": "LCW EVERYDAY Bisiklet Yaka Kadın Body", "cat": "Kadın", "color": "Siyah", "price": 499.99, "zone": "Z-KAD", "shelf": "K6", "stock": {"XS": 6, "S": 8, "M": 7, "L": 9, "XL": 8}},
  {"sku": "W-1021", "name": "LCW MODEST Dik Yaka Kadın Fitilli Body", "cat": "Kadın", "color": "Ekru", "price": 499.99, "zone": "Z-KAD", "shelf": "K6", "stock": {"XS": 6, "S": 3, "M": 0, "L": 5, "XL": 4}},
  {"sku": "W-1022", "name": "LCW EVERYDAY Yüksek Bel İspanyol Paça Kadın Pantolon", "cat": "Kadın", "color": "Lacivert", "price": 899.99, "zone": "Z-KAD", "shelf": "K7", "stock": {"36": 7, "38": 2, "40": 4, "42": 4}},
  {"sku": "W-1023", "name": "LCW EVERYDAY Geniş Paça Ekose Kadın Kumaş Pantolon", "cat": "Kadın", "color": "Kahve", "price": 1199.99, "zone": "Z-KAD", "shelf": "K7", "stock": {"36": 0, "38": 0, "40": 0, "42": 9}},
  {"sku": "W-1024", "name": "LCW VISION Yüksek Bel Kadın Cigarette Pantolon", "cat": "Kadın", "color": "Kahve", "price": 599.99, "zone": "Z-KAD", "shelf": "K7", "stock": {"36": 5, "38": 6, "40": 6, "42": 8}},
  {"sku": "W-1025", "name": "LCW CURVE Büyük Beden Taşlı Elbise", "cat": "Kadın", "color": "Siyah", "price": 1499.99, "zone": "Z-KAD", "shelf": "K8", "stock": {"XS": 4, "S": 6, "M": 8, "L": 2, "XL": 0}},
  {"sku": "W-1026", "name": "LCW MODEST Kadın Gömlek Tunik", "cat": "Kadın", "color": "Bordo", "price": 999.99, "zone": "Z-KAD", "shelf": "K8", "stock": {"XS": 4, "S": 0, "M": 9, "L": 9, "XL": 3}},
  {"sku": "W-1027", "name": "LCW VISION Kuşaklı Yün Karışımlı Kadın Kaşe Kaban", "cat": "Kadın", "color": "Siyah", "price": 3149.99, "zone": "Z-KAD", "shelf": "K9", "stock": {"XS": 0, "S": 6, "M": 6, "L": 8, "XL": 4}},
  {"sku": "W-1028", "name": "XSIDE Kürk Yaka Kadın Süet Görünümlü Mont", "cat": "Kadın", "color": "Siyah", "price": 2249.99, "zone": "Z-KAD", "shelf": "K9", "stock": {"XS": 5, "S": 7, "M": 4, "L": 2, "XL": 5}},
  {"sku": "A-1001", "name": "LCW ACCESSORIES Süet Görünümlü Kadın Omuz Çantası", "cat": "Aksesuar", "color": "Kahve", "price": 699.99, "zone": "Z-AKS", "shelf": "A1", "stock": {"STD": 5}},
  {"sku": "A-1002", "name": "LCW ACCESSORIES Süet Kadın Omuz Çantası", "cat": "Aksesuar", "color": "Kahve", "price": 799.99, "zone": "Z-AKS", "shelf": "A1", "stock": {"STD": 4}},
  {"sku": "A-1003", "name": "LCW ACCESSORIES Deri Görünümlü Kadın Omuz Çantası", "cat": "Aksesuar", "color": "Kahve", "price": 719.99, "zone": "Z-AKS", "shelf": "A2", "stock": {"STD": 3}},
  {"sku": "A-1004", "name": "LCW ACCESSORIES Süet Görünümlü Kadın El ve Omuz Çantası", "cat": "Aksesuar", "color": "Kahve", "price": 799.99, "zone": "Z-AKS", "shelf": "A2", "stock": {"STD": 6}},
  {"sku": "A-1005", "name": "LCW ACCESSORIES Fular Aksesuarlı Deri Görünümlü Kadın Omuz Çantası", "cat": "Aksesuar", "color": "Bej", "price": 549.99, "zone": "Z-AKS", "shelf": "A3", "stock": {"STD": 5}},
  {"sku": "S-1001", "name": "LCW STEPS Küt Burun Kadın Topuklu Ayakkabı", "cat": "Ayakkabı", "color": "Bej", "price": 1299.99, "zone": "Z-AYK", "shelf": "Y1", "stock": {"36": 0, "37": 3, "38": 7, "39": 5, "40": 6}},
  {"sku": "S-1002", "name": "LCW STEPS Sivri Burun Kadın Topuklu Ayakkabı", "cat": "Ayakkabı", "color": "Bordo", "price": 1299.99, "zone": "Z-AYK", "shelf": "Y1", "stock": {"36": 8, "37": 7, "38": 6, "39": 4, "40": 5}},
  {"sku": "S-1003", "name": "LCW STEPS Zımba Detaylı Kadın Babet", "cat": "Ayakkabı", "color": "Siyah", "price": 1799.99, "zone": "Z-AYK", "shelf": "Y2", "stock": {"36": 8, "37": 0, "38": 0, "39": 0, "40": 7}},
  {"sku": "S-1004", "name": "LCW STEPS Metal Aksesuar Detaylı Kadın Babet", "cat": "Ayakkabı", "color": "Siyah", "price": 994.99, "zone": "Z-AYK", "shelf": "Y2", "stock": {"36": 8, "37": 8, "38": 8, "39": 0, "40": 4}, "old": 1169.99, "promo": true},
  {"sku": "S-1005", "name": "KOOR Süet Görünümlü Kadın Babet", "cat": "Ayakkabı", "color": "Siyah", "price": 999.99, "zone": "Z-AYK", "shelf": "Y3", "stock": {"36": 7, "37": 9, "38": 8, "39": 2, "40": 7}},
  {"sku": "U-1001", "name": "LCW DREAM Ekose Kadın Pijama Takım", "cat": "İç Giyim", "color": "Kırmızı", "price": 1299.99, "zone": "Z-ICG", "shelf": "I1", "stock": {"XS": 9, "S": 9, "M": 4, "L": 5, "XL": 4}},
  {"sku": "U-1002", "name": "LCW DREAM Ayı Teddy Baskılı Kadın Pijama Takımı", "cat": "İç Giyim", "color": "Bordo", "price": 1099.99, "zone": "Z-ICG", "shelf": "I1", "stock": {"XS": 7, "S": 9, "M": 0, "L": 0, "XL": 3}},
  {"sku": "U-1003", "name": "LCW YOUNG Bisiklet Yaka Baskılı Kadın Pijama Takım", "cat": "İç Giyim", "color": "Siyah", "price": 809.99, "zone": "Z-ICG", "shelf": "I2", "stock": {"XS": 8, "S": 9, "M": 5, "L": 5, "XL": 3}},
  {"sku": "U-1004", "name": "LCW DREAM Yeni Yıl Temalı Kadın Pijama Takımı", "cat": "İç Giyim", "color": "Lacivert", "price": 899.99, "zone": "Z-ICG", "shelf": "I2", "stock": {"XS": 5, "S": 2, "M": 9, "L": 5, "XL": 7}},
  {"sku": "F-1001", "name": "LCW EVERYDAY Bisiklet Yaka Kadın Body", "cat": "Fırsat", "color": "Mürdüm", "price": 314.99, "zone": "Z-FRS", "shelf": "F1", "stock": {"XS": 0, "S": 3, "M": 4, "L": 8, "XL": 3}, "old": 449.99, "promo": true},
  {"sku": "F-1002", "name": "LCW VISION Beli Lastikli Krep Kadın Balon Pantolon", "cat": "Fırsat", "color": "Kahve", "price": 377.99, "zone": "Z-FRS", "shelf": "F1", "stock": {"36": 8, "38": 8, "40": 8, "42": 5}, "old": 539.99, "promo": true},
  {"sku": "F-1003", "name": "LCW GRACE Beli Lastikli Kadın Pantolon", "cat": "Fırsat", "color": "Siyah", "price": 503.99, "zone": "Z-FRS", "shelf": "F2", "stock": {"36": 3, "38": 9, "40": 7, "42": 9}, "old": 719.99, "promo": true},
  {"sku": "F-1004", "name": "LC WAIKIKI Beli Lastikli Wideleg Jean", "cat": "Fırsat", "color": "Siyah", "price": 629.99, "zone": "Z-FRS", "shelf": "F2", "stock": {"36": 6, "38": 4, "40": 0, "42": 9}, "old": 899.99, "promo": true},
  {"sku": "F-1005", "name": "SOUTHBLUE Slim Fit Erkek Gömlek", "cat": "Fırsat", "color": "Kahve", "price": 314.99, "zone": "Z-FRS", "shelf": "F3", "stock": {"XS": 0, "S": 6, "M": 3, "L": 8, "XL": 9}, "old": 449.99, "promo": true},
  {"sku": "M-1001", "name": "LCW JEANS 745 Baggy Jean", "cat": "Erkek", "color": "İndigo", "price": 1299.99, "zone": "Z-ERK", "shelf": "E1", "stock": {"30": 5, "32": 5, "34": 0, "36": 9}},
  {"sku": "M-1002", "name": "LCW JEANS 780 Jogger Jean", "cat": "Erkek", "color": "İndigo", "price": 799.99, "zone": "Z-ERK", "shelf": "E1", "stock": {"30": 6, "32": 5, "34": 8, "36": 0}},
  {"sku": "M-1003", "name": "LCW JEANS 779 Regular Fit Erkek Jean Pantolon", "cat": "Erkek", "color": "Gri", "price": 1299.99, "zone": "Z-ERK", "shelf": "E2", "stock": {"30": 9, "32": 3, "34": 5, "36": 3}},
  {"sku": "M-1004", "name": "LCW JEANS 700 Straight Fit Erkek Jean Pantolon", "cat": "Erkek", "color": "İndigo", "price": 799.99, "zone": "Z-ERK", "shelf": "E2", "stock": {"30": 6, "32": 9, "34": 7, "36": 0}},
  {"sku": "M-1005", "name": "LCW CLASSIC Regular Fit Gabardin Erkek Gömlek", "cat": "Erkek", "color": "Lacivert", "price": 764.99, "zone": "Z-ERK", "shelf": "E3", "stock": {"XS": 0, "S": 7, "M": 4, "L": 3, "XL": 6}, "old": 899.99, "promo": true},
  {"sku": "M-1006", "name": "XSIDE Relax Fit Ekose Kadife Erkek Gömlek", "cat": "Erkek", "color": "Lacivert", "price": 1349.99, "zone": "Z-ERK", "shelf": "E3", "stock": {"XS": 6, "S": 8, "M": 7, "L": 0, "XL": 2}},
  {"sku": "M-1007", "name": "LCW BUSINESS Slim Fit Armürlü Erkek Gömlek", "cat": "Erkek", "color": "Beyaz", "price": 899.99, "zone": "Z-ERK", "shelf": "E3", "stock": {"XS": 9, "S": 5, "M": 7, "L": 4, "XL": 4}},
  {"sku": "M-1008", "name": "LCW VISION Regular Fit Kapüşonlu Erkek Şişme Mont", "cat": "Erkek", "color": "Mavi", "price": 2999.99, "zone": "Z-ERK", "shelf": "E4", "stock": {"XS": 6, "S": 0, "M": 7, "L": 5, "XL": 8}},
  {"sku": "M-1009", "name": "LCW VISION Dik Yaka Erkek Şişme Mont", "cat": "Erkek", "color": "Yeşil", "price": 1999.99, "zone": "Z-ERK", "shelf": "E4", "stock": {"XS": 2, "S": 4, "M": 8, "L": 6, "XL": 0}, "old": 2499.99, "promo": true},
  {"sku": "M-1010", "name": "LCW VISION Regular Fit Gömlek Yaka Erkek Kaşe Mont", "cat": "Erkek", "color": "Kahve", "price": 2499.99, "zone": "Z-ERK", "shelf": "E5", "stock": {"XS": 5, "S": 8, "M": 8, "L": 8, "XL": 0}},
  {"sku": "M-1011", "name": "SOUTHBLUE Regular Fit Kapitone Erkek Mont", "cat": "Erkek", "color": "Kahve", "price": 2499.99, "zone": "Z-ERK", "shelf": "E5", "stock": {"XS": 0, "S": 3, "M": 5, "L": 4, "XL": 5}},
  {"sku": "M-1012", "name": "LCW VISION Dik Yaka Baskılı Erkek Kalın Sweatshirt", "cat": "Erkek", "color": "Bej", "price": 1199.99, "zone": "Z-ERK", "shelf": "E6", "stock": {"XS": 0, "S": 0, "M": 0, "L": 0, "XL": 0}},
  {"sku": "M-1013", "name": "LCW VISION Bisiklet Yaka Fitilli Erkek Sweatshirt", "cat": "Erkek", "color": "Bordo", "price": 899.99, "zone": "Z-ERK", "shelf": "E6", "stock": {"XS": 5, "S": 0, "M": 0, "L": 8, "XL": 4}},
  {"sku": "M-1014", "name": "XSIDE Bisiklet Yaka Nakışlı Erkek Sweatshirt", "cat": "Erkek", "color": "Siyah", "price": 809.99, "zone": "Z-ERK", "shelf": "E6", "stock": {"XS": 9, "S": 0, "M": 0, "L": 4, "XL": 8}},
  {"sku": "M-1015", "name": "LCW CLASSIC Bisiklet Yaka Uzun Kollu Penye Erkek Tişört", "cat": "Erkek", "color": "Lacivert", "price": 404.99, "zone": "Z-ERK", "shelf": "E7", "stock": {"XS": 3, "S": 0, "M": 5, "L": 0, "XL": 7}},
  {"sku": "M-1016", "name": "LCW CLASSIC Bisiklet Yaka Uzun Kollu Penye Erkek Tişört", "cat": "Erkek", "color": "Yeşil", "price": 449.99, "zone": "Z-ERK", "shelf": "E7", "stock": {"XS": 2, "S": 9, "M": 6, "L": 0, "XL": 9}},
  {"sku": "M-1017", "name": "SOUTHBLUE Regular Fit %100 Yün Pantolon", "cat": "Erkek", "color": "Kahve", "price": 1799.99, "zone": "Z-ERK", "shelf": "E8", "stock": {"36": 7, "38": 0, "40": 6, "42": 4}},
  {"sku": "M-1018", "name": "LCW VISION Regular Fit Gabardin Erkek Pileli Pantolon", "cat": "Erkek", "color": "Lacivert", "price": 1299.99, "zone": "Z-ERK", "shelf": "E8", "stock": {"36": 6, "38": 9, "40": 8, "42": 5}},
  {"sku": "M-1019", "name": "LCW VISION Standart Kalıp Erkek Pantolon", "cat": "Erkek", "color": "Antrasit", "price": 999.99, "zone": "Z-ERK", "shelf": "E9", "stock": {"36": 2, "38": 0, "40": 6, "42": 3}},
  {"sku": "M-1020", "name": "SOUTHBLUE Regular Fit Erkek Pantolon", "cat": "Erkek", "color": "Gri", "price": 1499.99, "zone": "Z-ERK", "shelf": "E9", "stock": {"36": 0, "38": 7, "40": 5, "42": 3}},
  {"sku": "P-1001", "name": "KOOR SPORT Soft Touch Oversize Kadın Sweatshirt", "cat": "Spor", "color": "Siyah", "price": 719.99, "zone": "Z-SPR", "shelf": "S1", "stock": {"XS": 5, "S": 8, "M": 0, "L": 0, "XL": 5}},
  {"sku": "P-1002", "name": "KOOR SPORT Dik Yaka Kadın Fermuarlı Sweatshirt", "cat": "Spor", "color": "Mürdüm", "price": 899.99, "zone": "Z-SPR", "shelf": "S1", "stock": {"XS": 4, "S": 8, "M": 0, "L": 8, "XL": 6}},
  {"sku": "P-1003", "name": "KOOR SPORT Yüksek Bel Kadın Spor Tayt Pantolon", "cat": "Spor", "color": "Kahve", "price": 584.99, "zone": "Z-SPR", "shelf": "S2", "stock": {"36": 4, "38": 5, "40": 7, "42": 9}},
  {"sku": "P-1004", "name": "KOOR SPORT İspanyol Paça Kadın Spor Tayt Pantolon", "cat": "Spor", "color": "Siyah", "price": 599.99, "zone": "Z-SPR", "shelf": "S2", "stock": {"36": 3, "38": 7, "40": 0, "42": 3}},
  {"sku": "P-1005", "name": "KOOR SPORT Yüksek Bel Kadın Spor Tayt", "cat": "Spor", "color": "Mürdüm", "price": 323.99, "zone": "Z-SPR", "shelf": "S3", "stock": {"XS": 0, "S": 7, "M": 3, "L": 0, "XL": 0}, "old": 404.99, "promo": true},
  {"sku": "K-1001", "name": "LCW KIDS Sırt Baskılı Kız Çocuk Sweatshirt", "cat": "Çocuk", "color": "Ekru", "price": 449.99, "zone": "Z-COC", "shelf": "C1", "stock": {"5-6": 3, "7-8": 0, "9-10": 8, "11-12": 0}},
  {"sku": "K-1002", "name": "LCW KIDS Kapüşonlu Baskılı Kız Çocuk Kalın Sweatshirt", "cat": "Çocuk", "color": "Gri", "price": 759.99, "zone": "Z-COC", "shelf": "C1", "stock": {"5-6": 5, "7-8": 9, "9-10": 3, "11-12": 3}},
  {"sku": "K-1003", "name": "LCW KIDS Bisiklet Yaka Fırfırlı Nakışlı Kız Çocuk Eşofman Takımı", "cat": "Çocuk", "color": "Mürdüm", "price": 629.99, "zone": "Z-COC", "shelf": "C2", "stock": {"5-6": 3, "7-8": 4, "9-10": 7, "11-12": 3}},
  {"sku": "K-1004", "name": "LCW KIDS Kız Çocuk Eşofman Takım", "cat": "Çocuk", "color": "Bordo", "price": 742.99, "zone": "Z-COC", "shelf": "C2", "stock": {"5-6": 0, "7-8": 5, "9-10": 5, "11-12": 7}, "old": 989.99, "promo": true},
  {"sku": "K-1005", "name": "LCW KIDS Çiçekli Kız Çocuk Kadife Elbise", "cat": "Çocuk", "color": "Haki", "price": 989.99, "zone": "Z-COC", "shelf": "C3", "stock": {"5-6": 8, "7-8": 3, "9-10": 7, "11-12": 0}},
  {"sku": "K-1006", "name": "LCW KIDS Bisiklet Yaka Çiçekli Kız Çocuk Elbise", "cat": "Çocuk", "color": "Ekru", "price": 404.99, "zone": "Z-COC", "shelf": "C3", "stock": {"5-6": 7, "7-8": 0, "9-10": 6, "11-12": 5}},
  {"sku": "K-1007", "name": "LCW KIDS 3'lü Erkek Çocuk Kalın Eşofman Altı", "cat": "Çocuk", "color": "İndigo", "price": 1079.99, "zone": "Z-COC", "shelf": "C4", "stock": {"5-6": 6, "7-8": 4, "9-10": 8, "11-12": 9}},
  {"sku": "K-1008", "name": "LCW KIDS 2'li Erkek Çocuk Jogger Eşofman Altı", "cat": "Çocuk", "color": "Antrasit", "price": 674.99, "zone": "Z-COC", "shelf": "C4", "stock": {"5-6": 0, "7-8": 0, "9-10": 0, "11-12": 0}},
  {"sku": "K-1009", "name": "LCW KIDS Bisiklet Yaka Çizgili Erkek Çocuk 2'li Sweatshirt", "cat": "Çocuk", "color": "Bej", "price": 809.99, "zone": "Z-COC", "shelf": "C5", "stock": {"5-6": 0, "7-8": 5, "9-10": 5, "11-12": 7}},
  {"sku": "K-1010", "name": "LCW KIDS Bisiklet Yaka Çizgili Kız Çocuk Sweatshirt 2'li", "cat": "Çocuk", "color": "Lacivert", "price": 809.99, "zone": "Z-COC", "shelf": "C5", "stock": {"5-6": 4, "7-8": 3, "9-10": 4, "11-12": 6}},
  {"sku": "K-1011", "name": "LCW KIDS Beli Lastikli Kız Çocuk Tayt 2'li", "cat": "Çocuk", "color": "Lacivert", "price": 719.99, "zone": "Z-COC", "shelf": "C6", "stock": {"5-6": 2, "7-8": 8, "9-10": 6, "11-12": 9}},
  {"sku": "K-1012", "name": "LCW KIDS Dantel Detaylı Kız Çocuk Takım", "cat": "Çocuk", "color": "Lacivert", "price": 899.99, "zone": "Z-COC", "shelf": "C6", "stock": {"5-6": 2, "7-8": 9, "9-10": 8, "11-12": 8}},
  {"sku": "B-1001", "name": "LCW BABY 1 Tog Desenli Kız Bebek Uyku Tulumu", "cat": "Bebek", "color": "Bej", "price": 809.99, "zone": "Z-BEB", "shelf": "B1", "stock": {"6-9 Ay": 0, "9-12 Ay": 7, "12-18 Ay": 8, "18-24 Ay": 8}},
  {"sku": "B-1002", "name": "LCW BABY Gömlek Yaka Ekose Erkek Bebek Tulum", "cat": "Bebek", "color": "Kırmızı", "price": 649.99, "zone": "Z-BEB", "shelf": "B1", "stock": {"6-9 Ay": 8, "9-12 Ay": 4, "12-18 Ay": 6, "18-24 Ay": 4}},
  {"sku": "B-1003", "name": "LCW BABY Çizgili Erkek Bebek Takım", "cat": "Bebek", "color": "Kahve", "price": 719.99, "zone": "Z-BEB", "shelf": "B2", "stock": {"6-9 Ay": 5, "9-12 Ay": 0, "12-18 Ay": 9, "18-24 Ay": 5}},
  {"sku": "B-1004", "name": "LCW BABY 2'li Kız Bebek Balon Kollu Sweatshirt", "cat": "Bebek", "color": "Bordo", "price": 809.99, "zone": "Z-BEB", "shelf": "B2", "stock": {"6-9 Ay": 3, "9-12 Ay": 0, "12-18 Ay": 7, "18-24 Ay": 5}},
  {"sku": "B-1005", "name": "LCW BABY Fırfırlı Kız Bebek Kalın Sweatshirt", "cat": "Bebek", "color": "Ekru", "price": 359.99, "zone": "Z-BEB", "shelf": "B3", "stock": {"6-9 Ay": 0, "9-12 Ay": 8, "12-18 Ay": 0, "18-24 Ay": 5}},
  {"sku": "B-1006", "name": "LCW BABY 2'li Fiyonk Baskılı Kız Bebek Sweatshirt", "cat": "Bebek", "color": "Pembe", "price": 899.99, "zone": "Z-BEB", "shelf": "B3", "stock": {"6-9 Ay": 7, "9-12 Ay": 9, "12-18 Ay": 8, "18-24 Ay": 3}},
  {"sku": "H-1001", "name": "LCW HOME Ayı Teddy Baskılı Çift Kişilik Nevresim Seti", "cat": "Ev", "color": "Karışık", "price": 1499.99, "zone": "Z-EV", "shelf": "V1", "stock": {"Tek": 3, "Çift": 4}},
  {"sku": "H-1002", "name": "LCW HOME Atlı Karınca Baskılı Pamuklu Tek Kişilik Nevresim Seti", "cat": "Ev", "color": "Pembe", "price": 1299.99, "zone": "Z-EV", "shelf": "V1", "stock": {"Tek": 8, "Çift": 7}},
  {"sku": "H-1003", "name": "LCW HOME Ayı Teddy Nakışlı Yüz Havlusu 50x80", "cat": "Ev", "color": "Yeşil", "price": 359.99, "zone": "Z-EV", "shelf": "V2", "stock": {"STD": 5}},
  {"sku": "H-1004", "name": "LCW HOME Ekose Desenli Pamuklu Yüz Havlusu 50x80 cm", "cat": "Ev", "color": "Kırmızı", "price": 199.99, "zone": "Z-EV", "shelf": "V2", "stock": {"STD": 3}, "old": 249.99, "promo": true},
  {"sku": "H-1005", "name": "LCW HOME Pamuklu El Havlusu 30x30 cm", "cat": "Ev", "color": "Karışık", "price": 299.99, "zone": "Z-EV", "shelf": "V3", "stock": {"STD": 8}}
];
