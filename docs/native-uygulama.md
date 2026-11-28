# Native uygulama (Android + iOS)

Reyon Bul web uygulaması değişmeden, [Capacitor 6](https://capacitorjs.com/) kabuğuyla Android ve iOS uygulaması olarak paketlenir. Kabuk, tarayıcının veremediği iki sensörü web koduna aktarır:

- **BLE beacon taraması** (gerçek RSSI, saniyede bir) → `reyonbul:beacons` olayı → `js/beacons.js`
- **Barometre** (hava basıncı / göreli irtifa) → `reyonbul:pressure` olayı → kat değişimi algılama

Uygulamanın geri kalanı (arama, harita, 3D, QR, adım sayar) aynı HTML/JS'dir. Normal tarayıcıda köprü hiçbir şey yapmaz.

## Dosyalar

| Yol | Ne işe yarar |
|---|---|
| `native/package.json` | Capacitor 6 + `@capacitor-community/bluetooth-le` bağımlılıkları, `sync` / `android` / `ios` betikleri |
| `native/capacitor.config.json` | appId, uygulama adı, `webDir: www`, `androidScheme: https`, BLE eklentisinin Türkçe metinleri |
| `native/scripts/copy-web.mjs` | Depo kökündeki web uygulamasını `native/www/` içine kopyalar, `index.html` kopyasına köprüyü ekler (bağımlılık yok) |
| `native/www-src/native-bridge.js` | Köprü: BLE tarama, 1 sn pencerede birleştirme, barometre, duraklat/sürdür |
| `native/plugins/barometer/` | Yerel barometre eklentisi: `android/BarometerPlugin.kt`, `android/MainActivity.java`, `ios/BarometerPlugin.swift`, `ios/BarometerPlugin.m`, `ios/MainViewController.swift`, `plugin.d.ts` |
| `native/templates/` | Yapıştırmaya hazır `AndroidManifest` izinleri, `Info.plist` anahtarları, Kotlin Gradle notu |

`native/www/`, `native/node_modules/`, `native/android/`, `native/ios/` üretilir ve git'e girmez (`native/.gitignore`).

> **appId:** `app.reyonbul.lcy2` yer tutucudur. Mağazalara göndermeden önce şirketin ters alan adıyla değiştirin (ör. `com.lcwaikiki.reyonbul`). `npx cap add` **öncesinde** değiştirin; sonradan değiştirirseniz Android paket klasörünü ve `BarometerPlugin.kt` / `MainActivity.java` içindeki `package` satırını da güncellemeniz gerekir.

## Gereksinimler

- **Node.js 18+** (npm ile)
- **Android:** Android Studio (Hedgehog 2023.1.1 veya yenisi), Android SDK 34, JDK 17 (Android Studio ile gelir)
- **iOS:** macOS + **Xcode 15+**, CocoaPods (`sudo gem install cocoapods` ya da `brew install cocoapods`), Apple Developer hesabı (cihaza yükleme ve mağaza için)
- Test için: BLE 4.0+ telefon (Android 8+ / iOS 13+) ve birkaç adı değiştirilebilen BLE beacon

## Kurulum ve derleme

Tüm komutlar `native/` klasöründe çalıştırılır.

```bash
cd native
npm install                 # Capacitor + BLE eklentisi
npm run copy-web            # ../ → www/  (köprüyü index.html'e ekler)

# Platformları bir kez oluştur (android/ ve ios/ klasörleri üretilir)
npx cap add android
npx cap add ios             # yalnız Mac'te
```

### Android: bir kerelik ayarlar

1. `templates/AndroidManifest.permissions.xml` içeriğini `android/app/src/main/AndroidManifest.xml` dosyasına, `<application>` etiketinden önce yapıştırın. Kök `<manifest>` etiketine `xmlns:tools="http://schemas.android.com/tools"` ekleyin.
2. Barometre eklentisi:
   - `plugins/barometer/android/BarometerPlugin.kt` → `android/app/src/main/java/app/reyonbul/lcy2/`
   - `plugins/barometer/android/MainActivity.java` → aynı klasördeki `MainActivity.java`'nın üzerine yazın (eklentiyi `registerPlugin` ile kaydeder)
   - Kotlin derleyicisi için `templates/android-kotlin.gradle.txt` içindeki iki satırı ekleyin.
3. Çalıştırın:

```bash
npm run android             # copy-web + cap sync android + Android Studio'yu açar
# ya da doğrudan USB'deki telefona:
npm run run:android
```

### iOS: bir kerelik ayarlar

1. `templates/Info.plist.snippet.xml` içindeki anahtarları `ios/App/App/Info.plist` içine yapıştırın.
2. Barometre eklentisi: Xcode'da `App` hedefine `BarometerPlugin.swift`, `BarometerPlugin.m` ve `MainViewController.swift` dosyalarını ekleyin (File → Add Files…, "Copy items if needed" + App hedefi işaretli). Xcode köprü başlığı (bridging header) sorarsa "Create" deyin.
3. `Main.storyboard` → Bridge View Controller → Identity Inspector → **Custom Class: `MainViewController`**, Module: `App`. (Capacitor 6 npm paketi olmayan yerel eklentileri kendiliğinden kaydetmez; bunu `MainViewController.capacitorDidLoad()` yapar.)
4. Signing & Capabilities'te ekibi (Team) seçin.
5. Çalıştırın:

```bash
npm run ios                 # copy-web + cap sync ios + Xcode'u açar → ▶
```

### Web kodu değişince

```bash
npm run sync                # copy-web + cap sync (her iki platform)
```

`sync` eklenti değişikliklerini de native projelere işler. Native tarafta yaptığınız elle değişiklikler (manifest, plist, eklenti dosyaları) `android/` ve `ios/` içinde kalır; bu klasörleri silerseniz yukarıdaki bir kerelik adımları tekrarlayın.

## Köprü nasıl çalışır (`native-bridge.js`)

- Yalnızca `window.Capacitor?.isNativePlatform()` doğruysa çalışır; aksi halde hemen çıkar (tarayıcıda no-op).
- `<html>` etiketine `native` ve `native-android` / `native-ios` sınıflarını ekler (CSS'te web'e özgü "uygulamayı yükle" gibi öğeleri gizlemek için).
- `window.ReyonBulNative = { platform, bleState, baroState, lastError, start(), stop() }` yayınlar. `bleState`: `idle | starting | scanning | stopped | denied | off | unavailable | error`. Her durum değişiminde `reyonbul:native` olayı da gönderilir (`detail: { ble, baro, error }`).
- Sayfa yüklenince kendiliğinden başlar. Kapatmak için `index.html`'de köprüden önce `window.ReyonBulNativeConfig = { autoStart: false }` tanımlayın ve uygun anda `ReyonBulNative.start()` çağırın. Diğer ayarlar: `agg: "mean" | "max"`, `windowMs`, `pressureIntervalMs`.
- Uygulama arka plana geçince (`visibilitychange` gizli, iOS'ta ayrıca Capacitor `pause`) tarama ve barometre durur, öne gelince (`resume`) yeniden başlar. Kullanıcı `stop()` dediyse geri açılmaz.

### BLE eklentisinin bulunması

`@capacitor-community/bluetooth-le` kendini `registerPlugin('BluetoothLe')` ile kaydeder. Bundler olmadığı için köprü iki yolu dener:

1. `window.capacitorCommunityBluetoothLe.BleClient` — eklentinin IIFE paketi (`node_modules/@capacitor-community/bluetooth-le/dist/plugin.js`, `@capacitor/core`'un `capacitorExports` globaline ihtiyaç duyar) sayfaya eklenmişse. Varsayılan kurulumda eklenmez.
2. `window.Capacitor.Plugins.BluetoothLe` — Capacitor'ın native tarafı her kayıtlı eklenti için bu vekil nesneyi (`initialize`, `isEnabled`, `requestLEScan`, `stopLEScan`, `addListener` …) sayfaya kendisi enjekte eder. **Varsayılan yol budur.** Tarama sonuçları `addListener("onScanResult", …)` ile gelir (`BleClient.requestLEScan` de içeride aynısını yapar).

Akış: `initialize({ androidNeverForLocation: true })` (izin penceresi burada çıkar) → `isEnabled()` → `requestLEScan({ allowDuplicates: true, scanMode: 2 /* LOW_LATENCY */ })`. Ad filtresi native'e verilmez (Android'de ad filtresi önek değil tam eşleşmedir); her reklam JS'de `localName || device.name` ile süzülür ve yalnız `RB-<kat>-<nn>` biçimindekiler alınır. 1 sn'lik pencerede beacon başına dBm ortalaması (ya da `agg: "max"` ile en güçlüsü) hesaplanır ve şu olay gönderilir:

```js
window.dispatchEvent(new CustomEvent("reyonbul:beacons", { detail: [{ id: "RB-0-07", rssi: -71 }, …] }));
```

`js/beacons.js` bu olayı zaten dinliyor (üstel yumuşatma, kat tespiti, konum çözümü orada).

## Barometre ve kat değişimi: `reyonbul:pressure` sözleşmesi

Capacitor'ın çekirdekte barometre eklentisi yok; `native/plugins/barometer/` küçük bir yerel eklentidir:

| | Android | iOS |
|---|---|---|
| Sensör | `Sensor.TYPE_PRESSURE` (`SENSOR_DELAY_UI`) | `CMAltimeter.startRelativeAltitudeUpdates` |
| `hPa` | sensör değeri, üstel yumuşatılmış (α = 0,2) | `pressure` (kPa) × 10 |
| `relAltM` | `SensorManager.getAltitude(1013,25, p) − başlangıç` | `relativeAltitude` |
| Hız | `intervalMs` (varsayılan 500 ms) | ~1 Hz (iOS sınırı) |
| İzin | gerekmez | `NSMotionUsageDescription` |

JS arayüzü (`plugin.d.ts`): `Barometer.isAvailable()`, `start({ intervalMs })`, `stop()`, `addListener("pressure", cb)`.

Köprü her örneği şu olayla iletir:

```js
window.addEventListener("reyonbul:pressure", (e) => {
  const { hPa, relAltM, t, reset } = e.detail;
  // hPa     : hava basıncı (ör. 1012.4)
  // relAltM : ölçüm başladığından beri göreli irtifa, metre, yukarı pozitif
  // t       : zaman damgası (ms)
  // reset   : true → yeni ölçüm oturumunun ilk örneği; relAltM yeniden 0'dan başladı
});
```

**Web tarafından beklenen davranış** (bağlantıyı başka biri kuracak; öneri):

1. `reset: true` gelince taban irtifayı **o anki kata** sabitle: `base = { floor: Nav.state.pos?.floor, alt: relAltM }`. Uygulama her arka plana gidip geldiğinde `reset` gelir.
2. Kat farkı: `df = Math.round((relAltM − base.alt) / 3.5)`. Kat yüksekliği LCY2 için **≈ 3,5 m** (merdiven ölçüsüne göre ayarlayın). Yukarı pozitif: `+1` = bir kat yukarı.
3. Gürültü ve histerezis: basınç 0,1 hPa ≈ 0,8 m oynayabilir; kapı açılması/klima anlık sıçramalar yapar. Kat değiştir kararını yalnızca fark **±2,5 m eşiğini en az ~2 sn** aştığında ve kullanıcı yürüyorken/merdivene yakınken verin. Karar verince `window.Nav.changeFloor(yeniKat)` çağırın ve `base`'i yeni kata/irtifaya taşıyın.
4. Hava basıncı saatte ~1 hPa (~8 m) kayabilir: kullanıcı aynı katta beklerken tabanı yavaşça izleyin (ör. hareketsizken `base.alt += 0.02 × (relAltM − base.alt)`), ya da beacon kat tespiti emin olduğunda tabanı sıfırlayın.
5. Barometre yoksa (çoğu ucuz Android) olay hiç gelmez; kat tespiti `js/beacons.js` (döşeme zayıflatması) ve merdiven geçişi ile devam eder.

## Telefon ve birkaç beacon ile test

### Beacon'ları hazırlama

1. Beacon üreticisinin uygulamasıyla (Minew BeaconSET+, Feasycom FeasyBeacon, KKM, Blue Charm vb.) her beacon'ın **yayın adını (Device Name / Local Name)** `RB-<kat>-<nn>` yapın: zemin kat `RB-0-01` … `RB-0-15`, 1. kat `RB-1-01` … `RB-1-15`. Konumlar `js/beacons.js`'teki 5×3 ızgaradır (`Beacons.list` ile görülebilir).
2. **Ad yayında olmalı:** "Device name in advertising" / "Scan response" seçeneğini açın, bağlanılabilir (connectable) ya da ad içeren bir yuva (slot) kullanın. Çok yuvalı beacon'larda bir yuva iBeacon, bir yuva ad/Eddystone olabilir.
3. Yayın aralığı **100–200 ms**, TX gücü orta (0 dBm ya da −4 dBm). Aralık uzadıkça 1 sn'lik pencerede daha az örnek gelir.
4. Önce masada 2–3 beacon ile deneyin: `RB-0-01`, `RB-0-02`, `RB-0-06`.

> **iOS uyarısı:** Apple, **iBeacon** çerçevelerini CoreBluetooth'tan gizler; bir beacon yalnız iBeacon yayınlıyorsa iPhone uygulaması onu **hiç görmez** (iBeacon için CoreLocation "ranging" gerekir, bu eklentide yok). Bu yüzden beacon'ların **adını** (ya da Eddystone / service data) yayınlaması şarttır; köprü yalnızca ada bakar. iOS ayrıca cihaz adını önbelleğe alabilir: adı değiştirdikten sonra Bluetooth'u kapatıp açın.

### Uygulamada izleme

Android'de `chrome://inspect` (USB hata ayıklama açık), iOS'ta Safari → Geliştir → [telefon] ile WebView konsoluna bağlanın:

```js
ReyonBulNative                                   // { platform, bleState: "scanning", … }
addEventListener("reyonbul:beacons", e => console.table(e.detail));
addEventListener("reyonbul:pressure", e => console.log(e.detail));
Beacons.estimate()                               // kat, x, y, doğruluk
```

Bir kat yukarı-aşağı yürüyün: `relAltM` ≈ +3,5 / −3,5 m değişmeli.

### TX gücü kalibrasyonu (`CFG.tx`)

Mesafe modeli 1 m'deki RSSI'ya dayanır (`js/beacons.js` → `CFG.tx`, varsayılan −59 dBm):

1. Beacon'ı tavan yüksekliğine ya da en azından engelsiz bir yere koyun, telefonu **tam 1 m** uzakta, normal tutuşla tutun.
2. 30 sn ölçün ve ortalamayı alın:
   ```js
   const s = []; const h = e => e.detail.filter(r => r.id === "RB-0-01").forEach(r => s.push(r.rssi));
   addEventListener("reyonbul:beacons", h);
   setTimeout(() => { removeEventListener("reyonbul:beacons", h); console.log(s.reduce((a, b) => a + b, 0) / s.length); }, 30000);
   ```
3. Bulunan değeri (ör. −63) `js/beacons.js` içinde `CFG.tx`'e yazın. Telefon modelleri arasında 3–8 dB fark olabilir; birkaç yaygın telefonda (bir Samsung, bir iPhone) ölçüp ortalamasını kullanın. Tüm beacon'lar aynı model ve aynı TX gücündeyse tek değer yeterli.
4. Mağazada yürüyüş testi: bilinen noktalarda (QR etiketleri) durup tahmin edilen konumla karşılaştırın. Sistematik olarak uzak/yakın çıkıyorsa `CFG.n` (yol kaybı üssü, 2,0–3,0) ayarlanır.

## Mağaza gönderimi kontrol listesi

### Ortak

- [ ] `appId` gerçek kimlikle değiştirildi; sürüm numaraları (`versionCode`/`versionName`, `CFBundleShortVersionString`) güncel
- [ ] Uygulama simgesi ve açılış ekranı (`npx @capacitor/assets generate` ile `icons/icon-512.png`'den üretilebilir)
- [ ] Gizlilik politikası URL'si ve **KVKK aydınlatma metni** yayında. Önerilen öz:
  > Reyon Bul, mağaza içindeki konumunuzu Bluetooth işaretçileri, hareket ve basınç sensörleriyle **yalnızca telefonunuzda** hesaplar. Konum verisi, Bluetooth tarama sonuçları ve sensör verileri cihazdan çıkmaz, saklanmaz ve üçüncü kişilerle paylaşılmaz. Uygulama kullanımına ilişkin istatistikler (ör. aranan ürün kodu, "Bulamadım" bildirimi) **anonim** olarak, kişiyi tanımlayan bilgi (ad, telefon, reklam kimliği, cihaz kimliği, konum) içermeden toplanır. Kamera yalnızca QR kod okumak için kullanılır; görüntü kaydedilmez. Uygulama arka planda tarama yapmaz.
- [ ] İnceleme notu: "Konum özelliği mağazadaki Bluetooth işaretçileriyle çalışır; mağaza dışında QR/elle konum seçimi ve simülasyon modu ile denenebilir."
- [ ] Mağaza dışında da çalıştığı gösterilen ekran görüntüleri / kısa video

### Google Play

- [ ] Hedef API seviyesi Play'in güncel şartını karşılıyor (Capacitor 6 şablonu: `targetSdkVersion 34`; gerekirse `android/variables.gradle`'da yükseltin)
- [ ] İmzalı **AAB** (Android Studio → Build → Generate Signed Bundle), Play App Signing açık
- [ ] **Veri güvenliği (Data safety)** formu: konum "toplanmıyor" (cihazda işleniyor, gönderilmiyor); anonim kullanım istatistiği gönderiliyorsa "Uygulama etkinliği – analiz, kimlikle ilişkilendirilmemiş"; aktarımda şifreleme var (HTTPS)
- [ ] `BLUETOOTH_SCAN` `neverForLocation` ile beyan edildi → Android 12+'da konum izni istenmiyor; Android ≤11'de konum izni neden istendiği açıklamada belirtildi
- [ ] Arka plan konumu **istenmiyor** (`ACCESS_BACKGROUND_LOCATION` yok)

### App Store

- [ ] `Info.plist` amaç metinleri Türkçe ve somut (şablondaki gibi); İngilizce yerelleştirme için `InfoPlist.strings` (en)
- [ ] **App Privacy** (gizlilik etiketleri): konum "toplanmıyor"; anonim analiz varsa "Kullanım Verileri → Ürün Etkileşimi, kimliğinizle ilişkilendirilmemiş, izleme için kullanılmıyor"
- [ ] App Tracking Transparency gerekmez (reklam kimliği/izleme yok)
- [ ] Background Modes **açılmadı** (Bluetooth arka plan taraması kullanılmıyor)
- [ ] TestFlight ile mağazada en az bir iPhone'da beacon testi

## Sınırlamalar ve bilinen konular

- **iBeacon görünmez (iOS):** yukarıya bakın. Beacon'lar ad yayınlamalı. Ad, iOS'ta önbellekten gelebilir.
- **Yalnız ön planda:** tarama uygulama açıkken çalışır. Arka plan taraması (iOS State Restoration, Android foreground service) kapsam dışı.
- **Android tarama sınırı:** Android, 30 sn içinde 5'ten fazla `startScan` yapan uygulamanın taramasını sessizce durdurur. Köprü yalnız öne/arkaya geçişte başlat/durdur yapar; uygulamayı çok hızlı açıp kapatmak birkaç saniyelik veri kaybına yol açabilir.
- **Android ≤ 11:** BLE taraması için konum izni ve telefonun **Konum (GPS) anahtarının açık** olması gerekir; kapalıysa tarama sonuç vermez.
- **RSSI dalgalanması:** insanlar, askılar ve telefonun tutuluşu 5–10 dB fark yaratır. Doğruluk tipik olarak 2–4 m'dir; QR noktaları kesin sıfırlama için kalmalı.
- **Barometre:** her telefonda yok (çoğu iPhone ve orta/üst segment Android'de var). Klima, kapı ve hava durumu kaymaya yol açar; kat kararı histerezisli ve beacon kat tespitiyle birlikte verilmelidir. iOS ~1 Hz verir.
- **Service worker paketlenmez:** `sw.js` bilerek `www/`'e kopyalanmaz (dosyalar zaten uygulamada; eski önbellek güncellemeyi geciktirmesin). Kayıt denemesi sessizce başarısız olur. Web içeriği güncellemesi için yeni uygulama sürümü gerekir.
- **Sunucu adresi:** `js/api.js` varsayılan olarak "aynı köken"e bağlanır; native uygulamada köken `https://localhost` (Android) / `capacitor://localhost` (iOS) olduğundan sunucu bulunmaz ve uygulama yerel modda çalışır. Paylaşımlı mod için sunucu adresini `Api.init({ base: "https://…" })` ile verin ve sunucuda bu iki köken için CORS'a izin verin.
- **Kamera (QR):** Android'de `CAMERA` izni manifestte olmalı (şablonda var). iOS'ta `getUserMedia` WKWebView'de iOS 14.3+ ile çalışır; eski sürümlerde QR okuyucu yerine elle nokta seçimi kullanılır.
- **Web Bluetooth yolu** (`Beacons.startWebScan`) native uygulamada gerekmez; köprü aynı `feed` fonksiyonunu olay üzerinden besler.
