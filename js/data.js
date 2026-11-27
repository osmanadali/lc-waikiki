// ÖRNEK VERİ — LCY2 (Mersin) mağazasının gerçek yerleşimi değildir.
// Gerçek kat planı ve reyon bilgisi mağazadan alındığında bu dosya güncellenecek.
// İleride bu veri bir API'den (RFID okuyucu / stok sistemi) gelecek.

window.STORE = {
  code: "LCY2",
  name: "LCY2 Mersin (örnek yerleşim)",
  // Kat planının "yukarı" kenarının pusula yönü (derece, kuzey = 0). Mağazada bir kez ölçülmeli;
  // adım takibi bu açıyla planın üzerine oturur. Kullanıcı iki QR arasında yürüdükçe ince ayar otomatik.
  northDeg: 0,
  floors: [
    {
      id: 0,
      name: "Zemin Kat",
      zones: [
        { id: "Z-KAD", name: "Kadın Giyim", x: 20, y: 20, w: 170, h: 120, color: "#e86a92" },
        { id: "Z-AKS", name: "Aksesuar & Çanta", x: 210, y: 20, w: 170, h: 70, color: "#f2a541" },
        { id: "Z-AYK", name: "Ayakkabı", x: 210, y: 100, w: 170, h: 70, color: "#8a6fdf" },
        { id: "Z-KAS", name: "Kasa", x: 20, y: 160, w: 110, h: 60, color: "#9aa5b1", service: true },
        { id: "Z-DEN", name: "Kabinler", x: 140, y: 160, w: 55, h: 60, color: "#9aa5b1", service: true }
      ],
      entrance: { x: 280, y: 240, label: "Giriş" },
      stairs: { x: 330, y: 205, label: "Merdiven" }
    },
    {
      id: 1,
      name: "1. Kat",
      zones: [
        { id: "Z-ERK", name: "Erkek Giyim", x: 20, y: 20, w: 170, h: 130, color: "#3d8bd9" },
        { id: "Z-COC", name: "Çocuk", x: 210, y: 20, w: 170, h: 80, color: "#2bb39a" },
        { id: "Z-BEB", name: "Bebek", x: 210, y: 110, w: 170, h: 60, color: "#7fc97f" },
        { id: "Z-EV", name: "Ev & Yaşam", x: 20, y: 160, w: 170, h: 60, color: "#c98f5a" }
      ],
      stairs: { x: 330, y: 205, label: "Merdiven" }
    }
  ]
};

// Raf = reyon içindeki alt bölüm. Haritada reyon kutusunun içinde ızgara olarak çizilir.
window.SHELVES = {
  "Z-KAD": ["K1", "K2", "K3", "K4", "K5", "K6"],
  "Z-AKS": ["A1", "A2", "A3"],
  "Z-AYK": ["Y1", "Y2", "Y3"],
  "Z-ERK": ["E1", "E2", "E3", "E4", "E5", "E6"],
  "Z-COC": ["C1", "C2", "C3", "C4"],
  "Z-BEB": ["B1", "B2", "B3"],
  "Z-EV": ["V1", "V2", "V3"]
};

window.PRODUCTS = [
  { sku: "W-1001", name: "Basic Bisiklet Yaka Tişört", cat: "Kadın", color: "Beyaz", price: 149.99, zone: "Z-KAD", shelf: "K1", stock: { XS: 4, S: 6, M: 8, L: 3, XL: 0 } },
  { sku: "W-1002", name: "Yüksek Bel Mom Jean", cat: "Kadın", color: "Açık Mavi", price: 549.99, zone: "Z-KAD", shelf: "K2", stock: { "34": 2, "36": 5, "38": 4, "40": 1 } },
  { sku: "W-1003", name: "Çiçek Desenli Midi Elbise", cat: "Kadın", color: "Lacivert", price: 699.99, zone: "Z-KAD", shelf: "K3", stock: { S: 3, M: 2, L: 0 } },
  { sku: "W-1004", name: "Oversize Örme Kazak", cat: "Kadın", color: "Bej", price: 499.99, zone: "Z-KAD", shelf: "K4", stock: { S: 5, M: 5, L: 4 } },
  { sku: "W-1005", name: "Kaşe Kaban", cat: "Kadın", color: "Camel", price: 1499.99, zone: "Z-KAD", shelf: "K5", stock: { S: 1, M: 2, L: 2 } },
  { sku: "W-1006", name: "Saten Gömlek", cat: "Kadın", color: "Siyah", price: 399.99, zone: "Z-KAD", shelf: "K6", stock: { S: 0, M: 0, L: 0 } },
  { sku: "A-2001", name: "Omuz Çantası", cat: "Aksesuar", color: "Siyah", price: 349.99, zone: "Z-AKS", shelf: "A1", stock: { STD: 7 } },
  { sku: "A-2002", name: "Örme Bere", cat: "Aksesuar", color: "Gri", price: 99.99, zone: "Z-AKS", shelf: "A2", stock: { STD: 12 } },
  { sku: "A-2003", name: "Deri Görünümlü Kemer", cat: "Aksesuar", color: "Kahve", price: 179.99, zone: "Z-AKS", shelf: "A3", stock: { "85": 3, "90": 4, "95": 2 } },
  { sku: "S-3001", name: "Kalın Taban Sneaker", cat: "Ayakkabı", color: "Beyaz", price: 899.99, zone: "Z-AYK", shelf: "Y1", stock: { "37": 2, "38": 3, "39": 1, "40": 0 } },
  { sku: "S-3002", name: "Fermuarlı Bot", cat: "Ayakkabı", color: "Siyah", price: 1199.99, zone: "Z-AYK", shelf: "Y2", stock: { "38": 1, "39": 2 } },
  { sku: "M-4001", name: "Slim Fit Oxford Gömlek", cat: "Erkek", color: "Mavi", price: 449.99, zone: "Z-ERK", shelf: "E1", stock: { S: 3, M: 6, L: 5, XL: 2 } },
  { sku: "M-4002", name: "Regular Fit Chino Pantolon", cat: "Erkek", color: "Haki", price: 599.99, zone: "Z-ERK", shelf: "E2", stock: { "30": 2, "32": 4, "34": 3 } },
  { sku: "M-4003", name: "Kapüşonlu Sweatshirt", cat: "Erkek", color: "Antrasit", price: 499.99, zone: "Z-ERK", shelf: "E3", stock: { M: 4, L: 6, XL: 3 } },
  { sku: "M-4004", name: "Basic Polo Tişört", cat: "Erkek", color: "Lacivert", price: 299.99, zone: "Z-ERK", shelf: "E4", stock: { S: 5, M: 7, L: 2 } },
  { sku: "M-4005", name: "Şişme Mont", cat: "Erkek", color: "Siyah", price: 1599.99, zone: "Z-ERK", shelf: "E5", stock: { M: 2, L: 1, XL: 1 } },
  { sku: "M-4006", name: "Slim Fit Jean", cat: "Erkek", color: "Koyu Mavi", price: 649.99, zone: "Z-ERK", shelf: "E6", stock: { "30": 3, "32": 5, "34": 2, "36": 1 } },
  { sku: "K-5001", name: "Kız Çocuk Baskılı Tişört", cat: "Çocuk", color: "Pembe", price: 129.99, zone: "Z-COC", shelf: "C1", stock: { "5-6": 4, "7-8": 3, "9-10": 5 } },
  { sku: "K-5002", name: "Erkek Çocuk Eşofman Takımı", cat: "Çocuk", color: "Gri", price: 399.99, zone: "Z-COC", shelf: "C2", stock: { "5-6": 2, "7-8": 4 } },
  { sku: "K-5003", name: "Çocuk Okul Montu", cat: "Çocuk", color: "Lacivert", price: 899.99, zone: "Z-COC", shelf: "C3", stock: { "7-8": 1, "9-10": 2, "11-12": 2 } },
  { sku: "B-6001", name: "Bebek Zıbın 3'lü Set", cat: "Bebek", color: "Beyaz", price: 249.99, zone: "Z-BEB", shelf: "B1", stock: { "0-3 Ay": 6, "3-6 Ay": 4 } },
  { sku: "B-6002", name: "Bebek Tulum", cat: "Bebek", color: "Sarı", price: 299.99, zone: "Z-BEB", shelf: "B2", stock: { "6-9 Ay": 3, "9-12 Ay": 2 } },
  { sku: "H-7001", name: "Pamuklu Nevresim Takımı", cat: "Ev", color: "Gri", price: 799.99, zone: "Z-EV", shelf: "V1", stock: { "Tek": 3, "Çift": 4 } },
  { sku: "H-7002", name: "Banyo Havlusu", cat: "Ev", color: "Mint", price: 199.99, zone: "Z-EV", shelf: "V2", stock: { STD: 10 } }
];
