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

// old: indirimden önceki fiyat (varsa ürün indirimdedir)
window.PRODUCTS = [
  { sku: "W-1001", name: "Basic Bisiklet Yaka Tişört", cat: "Kadın", color: "Beyaz", price: 149.99, zone: "Z-KAD", shelf: "K1", stock: { XS: 4, S: 6, M: 8, L: 3, XL: 0 } },
  { sku: "W-1002", name: "Yüksek Bel Mom Jean", cat: "Kadın", color: "Açık Mavi", price: 449.99, old: 549.99, zone: "Z-KAD", shelf: "K2", stock: { "34": 2, "36": 5, "38": 4, "40": 1 } },
  { sku: "W-1003", name: "Çiçek Desenli Midi Elbise", cat: "Kadın", color: "Lacivert", price: 699.99, zone: "Z-KAD", shelf: "K3", stock: { S: 3, M: 2, L: 0 } },
  { sku: "W-1004", name: "Oversize Örme Kazak", cat: "Kadın", color: "Bej", price: 349.99, old: 499.99, zone: "Z-KAD", shelf: "K4", stock: { S: 5, M: 5, L: 4 } },
  { sku: "W-1005", name: "Kaşe Kaban", cat: "Kadın", color: "Camel", price: 1499.99, zone: "Z-KAD", shelf: "K5", stock: { S: 1, M: 2, L: 2 } },
  { sku: "W-1006", name: "Saten Gömlek", cat: "Kadın", color: "Siyah", price: 399.99, zone: "Z-KAD", shelf: "K6", stock: { S: 0, M: 0, L: 0 } },
  { sku: "W-1007", name: "Kapüşonlu Hırka", cat: "Kadın", color: "Pembe", price: 399.99, zone: "Z-KAD", shelf: "K7", stock: { S: 4, M: 6, L: 3 } },
  { sku: "W-1008", name: "Palazzo Pantolon", cat: "Kadın", color: "Siyah", price: 379.99, old: 459.99, zone: "Z-KAD", shelf: "K8", stock: { "36": 3, "38": 4, "40": 2 } },
  { sku: "W-1009", name: "Kruvaze Ceket Elbise", cat: "Kadın", color: "Kırmızı", price: 799.99, zone: "Z-KAD", shelf: "K9", stock: { S: 2, M: 1, L: 1 } },
  { sku: "U-1101", name: "Pamuklu Pijama Takımı", cat: "İç Giyim", color: "Mint", price: 299.99, old: 379.99, zone: "Z-ICG", shelf: "I1", stock: { S: 6, M: 8, L: 5 } },
  { sku: "U-1102", name: "Basic Atlet 2'li", cat: "İç Giyim", color: "Beyaz", price: 129.99, zone: "Z-ICG", shelf: "I2", stock: { S: 10, M: 12, L: 9 } },
  { sku: "A-2001", name: "Omuz Çantası", cat: "Aksesuar", color: "Siyah", price: 349.99, zone: "Z-AKS", shelf: "A1", stock: { STD: 7 } },
  { sku: "A-2002", name: "Örme Bere", cat: "Aksesuar", color: "Gri", price: 69.99, old: 99.99, zone: "Z-AKS", shelf: "A2", stock: { STD: 12 } },
  { sku: "A-2003", name: "Deri Görünümlü Kemer", cat: "Aksesuar", color: "Kahve", price: 179.99, zone: "Z-AKS", shelf: "A3", stock: { "85": 3, "90": 4, "95": 2 } },
  { sku: "S-3001", name: "Kalın Taban Sneaker", cat: "Ayakkabı", color: "Beyaz", price: 899.99, zone: "Z-AYK", shelf: "Y1", stock: { "37": 2, "38": 3, "39": 1, "40": 0 } },
  { sku: "S-3002", name: "Fermuarlı Bot", cat: "Ayakkabı", color: "Siyah", price: 899.99, old: 1199.99, zone: "Z-AYK", shelf: "Y2", stock: { "38": 1, "39": 2 } },
  { sku: "S-3003", name: "Günlük Babet", cat: "Ayakkabı", color: "Bej", price: 449.99, zone: "Z-AYK", shelf: "Y3", stock: { "37": 0, "38": 0, "39": 0 } },
  { sku: "F-3501", name: "Sezon Sonu Tişört", cat: "Fırsat", color: "Sarı", price: 79.99, old: 149.99, zone: "Z-FRS", shelf: "F1", stock: { S: 9, M: 7, L: 4 } },
  { sku: "F-3502", name: "Sezon Sonu Sweatshirt", cat: "Fırsat", color: "Gri", price: 199.99, old: 399.99, zone: "Z-FRS", shelf: "F2", stock: { M: 3, L: 2 } },
  { sku: "F-3503", name: "Keten Gömlek", cat: "Fırsat", color: "Beyaz", price: 249.99, old: 449.99, zone: "Z-FRS", shelf: "F3", stock: { S: 1, M: 0, L: 2 } },
  { sku: "M-4001", name: "Slim Fit Oxford Gömlek", cat: "Erkek", color: "Mavi", price: 449.99, zone: "Z-ERK", shelf: "E1", stock: { S: 3, M: 6, L: 5, XL: 2 } },
  { sku: "M-4002", name: "Regular Fit Chino Pantolon", cat: "Erkek", color: "Haki", price: 479.99, old: 599.99, zone: "Z-ERK", shelf: "E2", stock: { "30": 2, "32": 4, "34": 3 } },
  { sku: "M-4003", name: "Kapüşonlu Sweatshirt", cat: "Erkek", color: "Antrasit", price: 499.99, zone: "Z-ERK", shelf: "E3", stock: { M: 4, L: 6, XL: 3 } },
  { sku: "M-4004", name: "Basic Polo Tişört", cat: "Erkek", color: "Lacivert", price: 299.99, zone: "Z-ERK", shelf: "E4", stock: { S: 5, M: 7, L: 2 } },
  { sku: "M-4005", name: "Şişme Mont", cat: "Erkek", color: "Siyah", price: 1599.99, zone: "Z-ERK", shelf: "E5", stock: { M: 2, L: 1, XL: 1 } },
  { sku: "M-4006", name: "Slim Fit Jean", cat: "Erkek", color: "Koyu Mavi", price: 649.99, zone: "Z-ERK", shelf: "E6", stock: { "30": 3, "32": 5, "34": 2, "36": 1 } },
  { sku: "M-4007", name: "Triko Kazak", cat: "Erkek", color: "Bej", price: 399.99, old: 549.99, zone: "Z-ERK", shelf: "E7", stock: { M: 3, L: 4, XL: 2 } },
  { sku: "M-4008", name: "Kaşe Kaban", cat: "Erkek", color: "Lacivert", price: 1799.99, zone: "Z-ERK", shelf: "E8", stock: { M: 0, L: 1, XL: 0 } },
  { sku: "M-4009", name: "Kargo Pantolon", cat: "Erkek", color: "Haki", price: 529.99, zone: "Z-ERK", shelf: "E9", stock: { "30": 2, "32": 3, "34": 3 } },
  { sku: "P-4501", name: "Koşu Tişörtü", cat: "Spor", color: "Kırmızı", price: 249.99, zone: "Z-SPR", shelf: "S1", stock: { S: 4, M: 6, L: 5 } },
  { sku: "P-4502", name: "Eşofman Altı", cat: "Spor", color: "Siyah", price: 349.99, old: 429.99, zone: "Z-SPR", shelf: "S2", stock: { S: 3, M: 5, L: 4 } },
  { sku: "P-4503", name: "Spor Ayakkabı", cat: "Spor", color: "Beyaz", price: 999.99, zone: "Z-SPR", shelf: "S3", stock: { "41": 2, "42": 3, "43": 1 } },
  { sku: "K-5001", name: "Kız Çocuk Baskılı Tişört", cat: "Çocuk", color: "Pembe", price: 129.99, zone: "Z-COC", shelf: "C1", stock: { "5-6": 4, "7-8": 3, "9-10": 5 } },
  { sku: "K-5002", name: "Erkek Çocuk Eşofman Takımı", cat: "Çocuk", color: "Gri", price: 319.99, old: 399.99, zone: "Z-COC", shelf: "C2", stock: { "5-6": 2, "7-8": 4 } },
  { sku: "K-5003", name: "Çocuk Okul Montu", cat: "Çocuk", color: "Lacivert", price: 899.99, zone: "Z-COC", shelf: "C3", stock: { "7-8": 1, "9-10": 2, "11-12": 2 } },
  { sku: "K-5004", name: "Kız Çocuk Elbise", cat: "Çocuk", color: "Sarı", price: 279.99, zone: "Z-COC", shelf: "C4", stock: { "5-6": 3, "7-8": 2 } },
  { sku: "K-5005", name: "Erkek Çocuk Jean", cat: "Çocuk", color: "Mavi", price: 299.99, zone: "Z-COC", shelf: "C5", stock: { "7-8": 3, "9-10": 3 } },
  { sku: "B-6001", name: "Bebek Zıbın 3'lü Set", cat: "Bebek", color: "Beyaz", price: 249.99, zone: "Z-BEB", shelf: "B1", stock: { "0-3 Ay": 6, "3-6 Ay": 4 } },
  { sku: "B-6002", name: "Bebek Tulum", cat: "Bebek", color: "Sarı", price: 239.99, old: 299.99, zone: "Z-BEB", shelf: "B2", stock: { "6-9 Ay": 3, "9-12 Ay": 2 } },
  { sku: "H-7001", name: "Pamuklu Nevresim Takımı", cat: "Ev", color: "Gri", price: 799.99, zone: "Z-EV", shelf: "V1", stock: { "Tek": 3, "Çift": 4 } },
  { sku: "H-7002", name: "Banyo Havlusu", cat: "Ev", color: "Mint", price: 149.99, old: 199.99, zone: "Z-EV", shelf: "V2", stock: { STD: 10 } }
];
