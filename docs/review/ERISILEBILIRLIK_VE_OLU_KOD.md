# D5.1 / D5.2 — Ölü kod ve erişilebilirlik ölçümü

**Tarih:** 2 Aralık 2026 · **Yöntem:** ölçüm, tahmin yok · **Hiçbir dosya silinmedi/taşınmadı.**

İnceleme raporunun son sürümü (`tao-github-repository-review(7).zip`) iki şeyi değiştirdi:
`pg_cron` iddiasını geri aldı ve `kahvehaneZonePulse.ts` için **"silme"** talimatını geri
çekti. Ayrıca yeni bir talimat ekledi:

> *"D5.2'deki erişilebilirlik analizini YENİDEN çalıştır ve sonucu raporla; bu kez
> 'sil' demeden ÖNCE sonucu bana göster."*

Bu belge o ölçümün sonucudur. **Karar sende; ben hiçbir şey silmedim.**

---

## 1. Ölü kod taraması

**Araç:** `scripts/audit_dead_code.mjs` (bağımlılık yok, salt okur)
**Yöntem:** `src/frontend` altındaki 113 dosyanın import grafiği çıkarıldı, gerçek giriş
noktasından (`index.html` → `/src/frontend/main.tsx`) erişilebilirlik işaretlendi.

| Ölçüm | Sonuç |
|---|---|
| Taranan dosya | 113 |
| Erişilebilir dosya | **112** |
| Erişilemeyen dosya | **1** → `src/frontend/vite-env.d.ts` (38 B) |
| Hiç kullanılmayan export | 162 (çoğu tip/arayüz adı) |

**Yorum:** `vite-env.d.ts` ölü kod **değil** — ortam tipleri için bildirim dosyasıdır,
import edilmesi gerekmez. Yani **gerçek ölü dosya: 0**.

**`kahvehaneZonePulse.ts` ölçümü** (raporun geri çektiği madde): dosya
`components/YeraltiKahvehaneMap.tsx` tarafından import ediliyor (o da `App.tsx` içinde
lazy olarak render ediliyor) → **erişilebilir**. Silinseydi build kırılırdı.

**162 kullanılmayan export** için de "sil" demiyorum: çoğu `Props`/`Tone`/sabit gibi
tipler; TS derlemesinde `d.ts` üretimi olmadığı için bundle'a girmiyorlar (ölçüm: bütçe
değişmedi). Temizlik istersen ayrı bir turda tek tek elden geçirilir.

---

## 2. Erişilebilirlik (a11y) denetimi

**Araç:** axe-core **4.14.1** (gerçek Chromium'da, `dist/` üretimi üzerinde)
**Kural setleri:** WCAG 2.1 A/AA **+** axe best-practice · **Durumlar:** onay ekranı ve
sonrası × mobil (390×844) + masaüstü (1440×900) = 4 tarama
**Betik:** `scripts/a11y_audit.py` (+ `scripts/axe_scan.js`) → `docs/qa/a11y_report.json`

### Sonuç

| Kural | Standart | Etki | Düğüm | Ne diyor |
|---|---|---|---|---|
| `landmark-one-main` | best-practice | moderate | 4 (her taramada 1) | Sayfada tek bir `<main>` bölgesi yok |
| `region` | best-practice | moderate | 30 | Bazı içerikler landmark (`header`/`nav`/`main`) dışında |

**WCAG 2.1 A/AA ihlali: 0.** Yani: kontrast, form etiketleri, görsel `alt` metinleri,
buton erişilebilir adları, ARIA kullanımı, klavye tuzağı — ölçülen tüm A/AA kuralları
**geçiyor**. Kalan iki madde semantik/landmark düzeyinde.

Örnek hedefler (ilk üç): `.border-amber-500\/35`, `.space-y-1\.5`,
`.h-14 > img[alt="Tefeci Reis"]`.

### Kapsam sınırı (dürüst not)

Tarama onay ekranı ve açılış ekranını kapsıyor; 5 odanın **hepsine** girip taramadım
(odaya giriş akışı oturum/onay gerektiriyor). İstersen bir sonraki turda oda oda
gezinen bir tarama ekleyip raporu genişletirim.

---

## 3. Önerilen (uygulanmadı — onay bekliyor)

İki ihlalin çözümü küçük ve bundle riski düşük:

1. `App.tsx` kök sarmalayıcısında oyun içeriğini `<main>` içine almak
   (`<div>` → `<main>`) → `landmark-one-main` kapanır.
2. Üst şerit `TerminalHeader`'ı `<header>`, alt menü `BottomNav`'ı `<nav>` olarak
   işaretlemek → `region` büyük ölçüde kapanır.

Tahmini etki: ~10 satır, bütçe değişimi yok. **Onay verirsen yaparım; şimdilik
dokunmadım** (talimat: "silmeden/düzeltmeden önce sonucu göster").

---

## 4. Aynı turda eklenen araçlar

| Dosya | Ne yapar |
|---|---|
| `scripts/audit_dead_code.mjs` | Import grafiğinden ölü dosya + kullanılmayan export raporu (salt okur) |
| `scripts/axe_scan.js` | axe taramasının tarayıcı köprüsü (iki kural seti, tekilleştirme) |
| `scripts/a11y_audit.py` | `dist/`'i yerel sunucuda açar, 2 görünüm × 2 durum tarar, JSON yazar |
| `devDependencies: axe-core` | Yalnız denetim için; üretim paketine girmiyor (bütçe aynı kaldı: 70.97 kB) |
