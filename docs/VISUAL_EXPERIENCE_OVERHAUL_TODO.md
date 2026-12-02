# TAO (Tefeci'nin Ağı) — AAA Oyun Görsel Deneyimi Dönüşümü: Master Denetim & TODO Planı

> **Belge Durumu:** Master Görsel Denetim & Uygulama Yol Haritası — **Sprint 1 (`TODO-VIS-001`, `002`, `006`, `005`, `003`) TAMAMLANDI & DOĞRULANDI (5/5 Kapı Geçti)**  
> **Başlangıç Denetim Sürümü:** `02770cc` (Wave 6 Canlı — `https://tao-mocha-eight.vercel.app`)  
> **Tarih:** 27 Kasım 2026  
> **Denetim Ekibi:** 8 Uzmanlı Multidisipliner Tasarım & Mühendislik Konseyi (Creative Director, Senior UI/UX Designer, Senior Motion Designer, 2D/2.5D/3D Game Artist, Senior React Architecture Engineer, Canvas & Graphics Engineer, Game Audio & Immersion Designer, QA & Performance Engineer)  
> **Kapsam:** Kod tabanı (`src/frontend/`, 50 bileşen, 117 `public/` varlığı), canlı üretim DOM telemetrisi ve 18 adet gerçek masaüstü (`1440×900`) + mobil (`390×844`) ekran görüntüsü üzerinden sıfır varsayımlı kanıta dayalı denetim.

---

## İçindekiler

1. [Yönetici Özeti & AAA Görsel Vizyon](#1-yönetici-özeti--aaa-görsel-vizyon)
2. [Kanıta Dayalı Mevcut Durum Denetimi (`02770cc` Telemetri & Ekran Görüntüsü Bulguları)](#2-kanıta-dayalı-mevcut-durum-denetimi-02770cc-telemetri--ekran-görüntüsü-bulguları)
3. [8 Uzmanlı Konsey Ortak Değerlendirmesi](#3-8-uzmanlı-konsey-ortak-değerlendirmesi)
4. [5 Oda Derinlikli Analizi (8 Standart Soru Bazlı)](#4-5-oda-derinlikli-analizi-8-standart-soru-bazlı)
5. [Global UI & Deneyim Yüzeyleri Analizi](#5-global-ui--deneyim-yüzeyleri-analizi)
6. [2026 Görsel & Animasyon Teknolojileri Araştırması ve Mimari Karar Matrisi](#6-2026-görsel--animasyon-teknolojileri-araştırması-ve-mimari-karar-matrisi)
7. [Performans, Mobil GPU & Kalite Mimarisi Bütçesi](#7-performans-mobil-gpu--kalite-mimarisi-bütçesi)
8. [Mevcut ve Tamamlanmış Özellikler Envanteri (Tekrar Yapılmayacaklar)](#8-mevcut-ve-tamamlanmış-özellikler-envanteri-tekrar-yapılmayacaklar)
9. [Önceliklendirilmiş Master TODO Listesi (`TODO-VIS-001` – `TODO-VIS-024`)](#9-önceliklendirilmiş-master-todo-listesi-todo-vis-001--todo-vis-024)
10. [Teknik Bağımlılık Grafiği & Tahmini Uygulama Fazları](#10-teknik-bağımlılık-grafiği--tahmini-uygulama-fazları)
11. [Değişmez Repo Kuralları & Regresyon Koruma Kalkanı](#11-değişmez-repo-kuralları--regresyon-koruma-kalkanı)

---

## 1. Yönetici Özeti & AAA Görsel Vizyon

### 1.1 Mevcut Seviye Değerlendirmesi
TAO (`02770cc`), veri dürüstlüğü (sıfır sahte bot, canlı Binance Futures + OKX + Supabase Realtime), 46 kimlik-tutarlı WebP portre, 3-kare piksel-hizalı lip-sync, 40 statik Türkçe AI MP3 + ücretsiz dinamik `tefeci-tts` v2 motoru ve `76/76` pytest regresyon disipliniyle **çok güçlü bir teknik ve tematik temele** sahiptir.

Bununla birlikte canlı masaüstü (`1440×900`) ve mobil (`390×844`) ekran görüntüleri incelendiğinde kritik bir gerçek ortaya çıkmaktadır: **uygulama şu anda hâlâ "%65 koyu temalı kripto dashboard + %35 oyun öğesi" hissi vermektedir.** Gerçek bir AAA tarayıcı finans/strateji oyununa ("yaşayan yeraltı İstanbul kahvehanesi ve borsa imparatorluğu") sıçraması için önündeki temel engeller yeni özellik eksikliği değil; **mekânsal yoğunluk, görsel hiyerarşi, ekran alanı disiplini, 2.5D sahne mimarisi, motion tutarlılığı ve oda-bazlı ses/ışık atmosferidir.**

### 1.2 Hedeflenen AAA Görsel Vizyon — *"Yaşayan Yeraltı İstanbul Borsa İmparatorluğu"*
- **Dashboard Değil, Fiziksel Mekân:** Kullanıcı 5 sekme arasında "sayfa değiştiriyormuş" gibi değil; yağmurlu bir İstanbul gecesinde beş odalı bir yeraltı mekânının (**Komuta Odası → Kahvehane Masası → Fitil Ringi → Tefeci Kasası → Adli Arşiv Odası**) kapılarından yürüyormuş gibi hissetmelidir.
- **Diegetik Oyun Arayüzü:** Veriler soğuk SaaS kartlarında değil; pirinç kenarlı döviz tabelalarında, tüten ince belli çay bardaklarının yanındaki çuha masada, kıvılcım atan dinamit fitilinde, balmumu mühürlü senet masasında ve fosfor parıltılı VHS kaset monitöründe yaşamalıdır.
- **Kompakt, Nefes Alan, Çakışmasız Çerçeve:** 10.000 piksellik bitmeyen dikey kaydırmalar ve mobilde grafiği ekran dışına iten 457 piksellik üst başlık yığınları yerine, her odanın ana sahnesi **ilk ekranda (above-the-fold)** net odakla karşılamalı; ikincil veriler sekmeli kasa çekmecelerinde düzenli yaşamalıdır.
- **Tek Motor, Sıfır Şişkinlik:** Paralel ağır oyun motorları (Three.js/PixiJS/Rive) eklemek yerine mevcut `useCanvasLifecycle` + `cinematicDirector` + `LazyMotion` + sıfır-bağımlılık hafif WebGL2/Canvas2D shader katmanı + 5-odalı prosedürel `ambientAudio` ile mobil 30 FPS / masaüstü 60 FPS akıcılığı korunmalıdır.

---

## 2. Kanıta Dayalı Mevcut Durum Denetimi (`02770cc` Telemetri & Ekran Görüntüsü Bulguları)

Tüm bulgular canlı üretim (`https://tao-mocha-eight.vercel.app`) üzerinde Playwright ile yakalanan 18 ekran görüntüsü, DOM ölçümleri ve `src/frontend/` statik taramasıyla doğrulanmıştır (`0` konsol/sayfa hatası, `0` mobil yatay taşma `overflowX`).

### 2.1 Canlı Üretim DOM & Viewport Telemetrisi

| Yüzey / Oda | Desktop `1440×900` Yükseklik | Ekran Katı (Desktop) | Mobile `390×844` Yükseklik | Ekran Katı (Mobile) | Canvas Sayısı | Kritik Görsel / UX Tespiti |
| --- | --- | --- | --- | --- | --- | --- |
| **HeroGate** | `947 px` | `1.05x` | `1,182 px` | `1.40x` | `1` | `1440×900` dizüstünde alt güven şeridi yarım kesiliyor (`+47px` taşma). |
| **ODA 01 — Piyasa** | `4,402 px` | `4.89x` | **`9,321 px`** | **`11.04x`** | `3` | Çifte sembol/zaman çubuğu; mobilde **457px üst yığın** grafiği ilk ekran dışına itiyor; `ActiveSpeakerHud` mum grafiğini örtüyor. |
| **ODA 02 — Kahvehane** | `4,082 px` | `4.54x` | `8,273 px` | `9.80x` | `1` | 2.5D masada portreler ovalin dışında yüzen daireler; mobilde `$2.0K/$1.2K/$180290` etiketleri çarpışıyor; yarış pistinde **%85 boş siyah alan**; radar etiket çarpışması. |
| **ODA 03 — Fitil & Kupa** | `2,240 px` | `2.49x` | `4,115 px` | `4.88x` | **`0`** | Üst %55'i `Mahalle Kupası` CRUD formu işgal ediyor; ana oyun (`Fitil Avı`) ekranın altında kalıyor; Tutarlılık Panosu'nda **0 avatar**. |
| **ODA 04 — Senetler** | **`9,926 px`** | **`11.03x`** | `8,043 px` | `9.53x` | **`0`** | `DebtLedger` 128+ satırı ham ve sayfasız dökerek sayfayı ~10.000px'e şişiriyor; `LoanModal` anlık kapanıyor (mühür damga animasyonu yok). |
| **ODA 05 — Mum Tekrarı** | `2,510 px` | `2.79x` | `4,320 px` | `5.12x` | **`0`** | SVG mum grafiğinin sol ve sağında ~%25'er boş siyah kenarlık; oynatma anında olay darbe halkası/suç-panosu kartı ve VHS fosfor taraması eksik. |

### 2.2 Statik Kod & Varlık Denetimi Kanıtları
1. **Kullanılmayan Varlık (`1 / 117`):** `public/scenes/kahvehane-table-felt-mobile.webp` (`25.2 KB`) kod tabanında **0 kez** referanslanmaktadır. `IsometricKahvehaneCanvas.tsx:256` mobil cihazlarda dahi `82.5 KB`'lık masaüstü görselini (`/scenes/kahvehane-table-felt.webp`) yüklemektedir. Diğer `116/117` dosya aktiftir.
2. **Eager Bundle Şişkinliği (`App.tsx`):** Toplam 50 bileşenin **36'sı** `App.tsx` içine eager (eşzamanlı) import edilmektedir (`IsometricKahvehaneCanvas` 50.7 KB, `KahvehaneSocialDeck` 27.3 KB + `canvas-confetti`, `TraderIntelligenceDashboard` 32 KB, `AudioVisualSettingsSheet` 25 KB, `TraderDossierSheet` 20.3 KB dahil). Yalnızca 9 bileşen `React.lazy` kullanmaktadır; ana `index` chunk **`441.22 kB` (`126.46 kB gz`)** boyutuna ulaşmıştır.
3. **Motion Yayılım Eksikliği:** `framer-motion` yalnızca **8 / 50** bileşende kullanılmaktadır (`ActiveSpeakerHud`, `BottomNav`, `BottomSheet`, `FitilAvi`, `HeroGate`, `LiveQuotesTicker`, `WhaleCinematicBanner`, `YeraltiKahvehaneMap`). `LoanModal`, `KpiBar`, `NotificationFeed`, `DarkPatternAlerts`, `WantedLedgerCards`, `DebtLedger`, `WeeklyLeagueBoard`, `KahvehaneSocialDeck`, `TraderDossierSheet` sıfır motion primitifine sahiptir.
4. **Arka Plan Görünürlük Darboğazı (`AtmosphereBackdrop.tsx`):** Varsayılan `balanced` kalitede sahne WebP'leri `opacity: 0.28–0.30` ile çizilip üstüne `from-*/60 via-*/76 to-*/92` koyu perde çekilmektedir (efektif görünürlük **~%6–7**). ODA 01, 03, 04 ve 05'te hareketli ortam ışık/parçacık katmanı yoktur.
5. **Canvas Yaşam Döngüsü Tutarsızlıkları:** 4 ana Canvas `useCanvasLifecycle` kullansa da `HeroAmbientCanvas.tsx` kendi manuel `IntersectionObserver` + `rAF` tekrarını barındırmakta; `AnimatedNumber`, `AudioVisualSettingsSheet`, `LiquidationShow` ve `LivePnL` içinde `useCanvasLifecycle`/görünürlük koruması dışındaki ham `requestAnimationFrame` çağrıları bulunmaktadır.
6. **Global Sistem Eksiklikleri:** 18 bileşende düz HTML `title="..."` kullanılmakta (`role="tooltip"` = **0**); özel oyunlaştırılmış `ConfirmDialog` = **0**; `EmptyState` bileşen standardı = **0**; `TerminalSkeleton.tsx` (30 satır) oda-farkındalığı olmayan tek spinner + 2 gri çubuktur.
7. **Ses Katmanı Tekdüzeliği (`ambientAudio.ts`):** Tek bir sabit yağmur+110Hz uğultu döngüsü 5 odada aynı çalar; oda bazlı akustik geçiş ve `voiceBus` konuşma anında otomatik ses kısma (`ducking`) yoktur.

---

## 3. 8 Uzmanlı Konsey Ortak Değerlendirmesi

| Uzman Rolü | Temel Teşhis (`02770cc`) | Birinci Öncelikli Müdahale |
| --- | --- | --- |
| **1. Creative Director** | 5 oda renk aksanıyla ayrışmış ama mekân mimarisi ve ışık hikâyesi zayıf; `AtmosphereBackdrop` %6 görünürlükte kayboluyor, ODA 01 hâlâ Binance klonu gibi duruyor. | Her odaya karakterli ışık/doku/ortam shader'ı + diegetik masa nesneleri + mekânsal oda geçişi. |
| **2. Senior UI/UX Designer** | ODA 04 `9,926 px` (11 ekran), mobil ODA 01'de `457 px` üst başlık yığını grafiği gizliyor; `ActiveSpeakerHud` grafik, 2.5D masa ve radar etiketlerini kapatıyor; ODA 03'te form oyunun önünde. | Mobil kompakt HUD (`≤ 136px`), çakışmasız konuşmacı HUD'ı, ODA 04 sekmeli kasa çekmeceleri, ODA 03 Arena-öncelikli yerleşim, çifte sembol barı birleştirme. |
| **3. Senior Motion Designer** | 50 bileşenin yalnızca 8'inde motion var; `LoanModal` mühür basmadan anlık kapanıyor; oda geçişleri düz `opacity/y:8`; `LivePnL` "Basılı Tut" düz buton. | Yönlü mekânsal oda geçişi + `View Transitions`, 420ms balmumu mühür darbe ritüeli, mekanik Kill-Switch şalteri; **sayısal bileşen adedi yerine her animasyonun somut kullanıcı etkileşimi veya oyun olayıyla gerekçelendirilmesi**. |
| **4. 2D/2.5D/3D Game Artist** | `IsometricKahvehaneCanvas` masasında karakterler oval dışında yüzen daireler; sandalye, çay bardağı, fener ışık konisi yok; mobilde yazılar üst üste biniyor; `Fitil` ve `DebtLedger`'da avatar yok. | 2.5D mimari masa sahnesi (sandalyeler, tüten çay bardakları, pirinç fener ışık konisi, pencere yağmuru, çarpışmasız etiketler) + eksik tüm listelere portre entegrasyonu. |
| **5. Senior React Architecture Engineer** | `App.tsx` 2.545 satır ve 36 eager component import'uyla ana paketi `126.46 kB gz`'ye taşımış; `DebtLedger` 128+ DOM satırını tek seferde basıyor. | Oda-bazlı `React.lazy` bölünmesi (`≤ 70 kB gz` hedefi), sayfalı/sanal `DebtLedger`, `cinematicDirector` ve `roomThemes` tek çekirdek üzerinden genişletme. |
| **6. Canvas & Graphics Engineer** | ODA 03/04/05'te 0 Canvas; `HeroAmbientCanvas` manuel IO/DPR kopyası taşıyor; `TraderRacetrackGauge` %85 siyah boşluk; `TraderRadarChart` etiket çakışması var. | 0-bağımlılık hafif WebGL2/Canvas2D oda atmosfer shader'ı, ODA 03 kıvılcımlı Fitil Canvas'ı, adaptif yarış pisti ölçeği, `useCanvasLifecycle` tam standardizasyonu. |
| **7. Game Audio & Immersion Designer** | `ambientAudio.ts` 5 odada aynı tek döngü; AI karakter konuşurken yağmur sesi kısılmıyor; mühür basma / oda geçişi / fitil cızırtısı foleyleri eksik. | 5-odalı prosedürel Web Audio ses manzarası + `voiceBus` bağlantılı `-8dB` otomatik ducking + sıfır-indirmeli prosedürel foley paketi. |
| **8. QA & Performance Engineer** | `0` hata ve `76/76` pytest mükemmel, ancak görsel çakışma (occlusion), dikey yükseklik bütçesi, kullanılmayan asset ve gerçek FPS eşikleri için otomatik QA kapısı yok. | Playwright görsel-bütçe, sıfır-çakışma, asset kullanım ve FPS regresyon süiti (`test_visual_overhaul_qa.py`) + responsive AVIF/WebP `<picture>` optimizasyonu. |

---

## 4. 5 Oda Derinlikli Analizi (8 Standart Soru Bazlı)

### 4.1 ODA 01 — Yeraltı Borsa Masası (`activeTab === "market"`)
1. **Şu an nasıl görünüyor?** Koyu lacivert/siyah fon üstünde üst üste dizilmiş kurumsal kripto panelleri (`LiveCandlestickBoard`, `MarketLiquidationMap`, `OrderbookDepthVisualizer`, `LiquidationRadarVisualizer`, `LivePnL`, `KpiBar`, `LiveEquityChart`, `LiveQuotesTicker`, `NotificationFeed`). Desktop `4,402 px`, Mobile `9,321 px`.
2. **Hangi unsurlar "standart dashboard" hissi veriyor?** Üst kontrol çubuğu ile `UNIFIED QUANT TRADING CHART` araç çubuğunun `BTC/ETH/SOL` ve `1m/5m/15m/1h` düğmelerini birebir tekrarlaması; `LivePnL` kartlarının düz gri kenarlıklı metin kutuları olması; sağdaki boş likidasyon kutusunun dev boş siyah alan oluşturması; `AtmosphereBackdrop` arka planının ~%6 görünürlükte tamamen kaybolması.
3. **Hangi unsurlar gerçekten güçlü?** `lightweight-charts` canlı mum grafiği, `OrderbookDepthVisualizer` ve `LiquidationRadarVisualizer` gerçek Binance verisi, `GERÇEK PİYASA` vs `SİMÜLASYON` veri kökeni rozeti dürüstlüğü.
4. **Hangi alanlar boş, sıkıcı veya düşük etkili?** Likidasyon penceresi boşken sağdaki `MarketLiquidationMap` dev siyah boşluk üretiyor; `KpiBar` 4 statik kutu (`AnimatedNumber` veya canlı değişim darbesi yok); mobilde ilk `457 px` başlık/bar yığını olduğu için **ilk ekranda tek bir mum bile görünmüyor**.
5. **Nasıl yaşayan bir oyun sahnesine dönüştürülmeli?** Çifte araç çubuğu tek pirinç-çerçeveli "Komuta Şeridi"nde birleştirilmeli; arka planda hafif mavi radar tarama/veri tozu atmosferi çalışmalı; `LivePnL` kartları likidasyon ısı barı + mini sparkline + kapaklı mekanik **Kill-Switch** düğmesine yükseltilmeli; alt analiz panelleri kompakt sekmeli çekmecelere (`Pozisyonlar & KPI` / `Emir & Radar` / `Canlı Akış`) bölünerek dikey şişkinlik yarıya indirilmeli.
6. **Hangi mikro-animasyonlar eklenmeli?** Fiyat tik yönüne göre 250ms kenar parıltısı; Kill-Switch basılı tutmada güvenlik kapağı açılışı + dairesel kıvılcım dolumu; `Orderbook` sahte duvar çekilmesinde amber tarama çizgisi; `KpiBar` tutar güncellemelerinde `AnimatedNumber` + yumuşak vurgu.
7. **Mobil deneyimde nasıl sadeleştirilip güçlendirilmeli?** Üst header mobilde tek satır kompakt bar + katlanabilir ses/ticker çekmecesine (`≤ 136 px`) inmeli; grafik ilk ekranda görünür olmalı; `Orderbook`/`Radar` dokunmatik sürükleme (touch-scrub) fiyat okuma desteklemeli.
8. **Görsel + ses + veri uyumu nasıl olmalı?** Düşük sunucu uğultusu + hafif borsa tıkırtısı ortam sesi (`ambientAudio` ODA 01 profili), büyük balina veya likidasyon anında grafikte 1.5sn odak şoku + radar sonar halkası + konuşan karakter için `ActiveSpeakerHud` grafiği kapatmayacak üst/köşe konumda.

---

### 4.2 ODA 02 — Yeraltı Kahvehanesi (`activeTab === "traders"`)
1. **Şu an nasıl görünüyor?** TAO'nun en güçlü oyun kimliğine sahip odası: `IsometricKahvehaneCanvas` yeşil çuha masa + `YeraltiKahvehaneMap` + `PlayerSeatDesk` + `KahvehaneSocialDeck` + `TraderRacetrackGauge` + `TraderRadarChart` + `TraderRoster` + `TraderIntelligenceDashboard`. Desktop `4,082 px`, Mobile `8,273 px`.
2. **Hangi unsurlar "standart dashboard" hissi veriyor?** 2.5D masanın altında uzanan 7 panelin dikey yığını; `TraderRacetrackGauge` yarış pistinde `$88–$190` bakiyelerin `$1,600` ölçeğe sıkışıp **%85 boş siyah alan** üretmesi; `TraderIntelligenceDashboard` tablo ağırlığı.
3. **Hangi unsurlar gerçekten güçlü?** Canlı 3-kare lip-sync portreler, `cinematicDirector` olay kamera odağı, Çırak koşusu/tahsilat FX'leri, 6. Koltuk oyuncu arenası, canlı sohbet & Senet Düellosu.
4. **Hangi alanlar boş, sıkıcı veya düşük etkili?** **Kritik bulgu:** 2.5D Canvas'ta yeşil oval koyu ızgara boşluğunda yüzüyor; 5 karakter masanın dışındaki boşlukta ince kesikli çizgilerle bağlı yuvarlak rozetler gibi duruyor; sandalye, çay bardağı, masa üstü fiş/kâğıt, arka duvar/pencere yağmuru yok; mobilde `$2.0K / $1.2K / $180290 / $0.3K` metinleri birbirinin üstüne biniyor; `TraderRadarChart` `Hayatta Kalma` etiketi beşgen kenarına çarpıyor; `kahvehane-table-felt-mobile.webp` hiç kullanılmıyor.
5. **Nasıl yaşayan bir oyun sahnesine dönüştürülmeli?** 2.5D Canvas gerçek bir **mimari iç mekâna** yükseltilmeli: ahşap tabureler/koltuklar, her trader önünde ince belli Türk çayı bardağı + yükselen buhar, masada yığılı çip/senet kâğıtları, tavandan sarkan pirinç fener hacimsel ışık konisi, üst arka duvarda yağmurlu İstanbul penceresi + canlı neon döviz panosu, çarpışmasız (collision-free) etiket yerleşimi ve aktif Senet Düellosu için masa ortasında düello bahis kemeri.
6. **Hangi mikro-animasyonlar eklenmeli?** 6. koltuğa oturulduğunda 2.5D masada "seat-in" kamera odağı; çay buharı + fener toz motesi; `TraderRacetrackGauge` adaptif yakınlaştırma + kulvar geçiş yayları; bölge kartına tıklayınca masada hedef bölgeye kamera kayması.
7. **Mobil deneyimde nasıl sadeleştirilip güçlendirilmeli?** Mobilde `kahvehane-table-felt-mobile.webp` (`25.2 KB`, `-57 KB`) devreye alınmalı; portre/etiket boyutları ekran genişliğine göre çarpışmasız kompakt pill'e geçmeli; `ActiveSpeakerHud` alt portreleri kapatmayacak şekilde üst-kompakt moda alınmalı; alt 6 analiz paneli 2-3 sekmeli kahvehane çekmecesinde (`Masa & 6. Koltuk` / `Sohbet & Düello` / `Analiz & Podyum`) toplanmalı.
8. **Görsel + ses + veri uyumu nasıl olmalı?** Yağmur + aralıklı çay bardağı şıngırtısı + uzaktan hafif tavla zarı ortam sesi (`ambientAudio` ODA 02 profili), AI konuşmada `-8dB` ducking, piyasa volatilitesi yükselince fener ışığının sıcak titreşimi ve çay buharının hızlanması.

---

### 4.3 ODA 03 — Fitil Arenası & Mahalle Kupası (`activeTab === "fitil"`)
1. **Şu an nasıl görünüyor?** En üstte `MahalleKupasi` kupa oluşturma/katılma formu (viewport'un **%55'i**), onun altında `FitilAvi` 10sn tahmin alanı, onun altında `Tutarlılık Skor Panosu` ve en altta `LiquidationShow`. `0` Canvas.
2. **Hangi unsurlar "standart dashboard" hissi veriyor?** Odaya girildiğinde oyuncuyu bir oyun arenası değil, 4 input/butonluk koyu bir SaaS/CRUD formu (`KUPA ADI`, `TAKMA ADIN`, `KUPA SÜRESİ`) karşılıyor; `Tutarlılık Skor Panosu` sıfır portreli düz metin listesi; `LiquidationShow` boşken tek satır gri `bekleniyor...` çubuğu.
3. **Hangi unsurlar gerçekten güçlü?** Gerçek `bookTicker` 10sn kilit mekaniği, `FitilResultOverlay` zafer/yenilgi sahnesi, `mahalle-kupasi-trophy.webp` ve `wick-win/loss-emblem.webp` özel sanat varlıkları, Top-3 kupa podyumu.
4. **Hangi alanlar boş, sıkıcı veya düşük etkili?** `FitilAvi` sparkline alanı geniş siyah bir kutuda ince mavi çizgi gibi duruyor; 10 saniyelik gerilimi hissettiren fiziksel yanan fitil/kıvılcım Canvas'ı yok; `Tutarlılık Skor Panosu`nda 5 trader'ın avatarı ve ruh hali görünmüyor.
5. **Nasıl yaşayan bir oyun sahnesine dönüştürülmeli?** Hiyerarşi tersine çevrilmeli: **10 Sn Canlı Fitil Arenası en üstte (above-the-fold)** açılmalı, `Mahalle Kupası` formu kompakt yan/üst geçişli "Kupa Odası" sekmesine veya daraltılabilir başlık kartına alınmalı. Arena içinde gerçek fiyat hareketiyle kıvılcım saçan, son 3 saniyede kızaran **Canlı Kıvılcımlı Fitil Canvas 2D** eklenmeli; `Tutarlılık Skor Panosu` tüm 5 karakterin canlı `CharacterAvatar` portrelerini taşımalı.
6. **Hangi mikro-animasyonlar eklenmeli?** Fitil ucunda deterministik kıvılcım parçacıkları (`AmbientParticlePool`), giriş fiyat çizgisini geçince yeşil/kızıl anlık arena ışık yansıması, `MahalleKupasi` sıralama değişiminde Framer Motion `layout` kayması + #1 taç parıltısı, `LiquidationShow`'da `$10K/$100K/$1M+` kademeli darbe kartı girişi.
7. **Mobil deneyimde nasıl sadeleştirilip güçlendirilmeli?** Mobilde YUKARI / AŞAĞI butonları başparmak bölgesinde yüksek kontrastlı arcade şalteri gibi konumlanmalı; kupa formu yalnızca "Kupa Kur / Katıl" düğmesine dokunulunca açılan temiz bir çekmece olmalı (`4,115 px` → `≤ 1,800 px`).
8. **Görsel + ses + veri uyumu nasıl olmalı?** Düşük arena gerilim nabzı (`ambientAudio` ODA 03), aktif 10sn turda son 3 saniyede hızlanan prosedürel fitil cızırtısı/tik-tak sesi, zafer/yenilgide mevcut `FitilResultOverlay` + AI karakter yorumu senkronu.

---

### 4.4 ODA 04 — Tefeci Masası & Senet Kasası (`activeTab === "debts"`)
1. **Şu an nasıl görünüyor?** `PatronCareerPanel`, `WeeklyLeagueBoard` + Günlük Kontratlar, `DarkPatternAlerts`, `WantedLedgerCards`, `DebtNetworkGraph`, `DebtEndurancePanel`, `EconomicSimulationSuite` ve en altta 128+ satırlık açık `DebtLedger` tablosu tek dikey kolonda yığılı. **Desktop `9,926 px` (`11.03` ekran!), Mobile `8,043 px` (`9.53` ekran), `0` Canvas.**
2. **Hangi unsurlar "standart dashboard" hissi veriyor?** `DebtLedger` (ekran görüntüsü `d_oda04_senetler_mid.png`) ham siyah satırlı, sıfır portreli, sonsuz bir CSV/spreadsheet dökümü; `LoanModal` içinde standart beyaz tarayıcı range slider track'i ve animasyonsuz anlık kapanış; `DarkPatternAlerts` portresiz düz uyarı şeritleri.
3. **Hangi unsurlar gerçekten güçlü?** `WantedLedgerCards` "ARANIYOR // WANTED" poster konsepti ve `wanted-stamp.webp` / `senet-wax-seal.webp` özel varlıkları, `PatronCareerPanel` + `MÜHÜRLÜ PNG KARNE`, gerçek çok oyunculu `WeeklyLeagueBoard`.
4. **Hangi alanlar boş, sıkıcı veya düşük etkili?** `9,926 px` uzunluk kullanıcının odanın altındaki `DebtNetworkGraph` ve `EconomicSimulationSuite`'i bulmasını neredeyse imkânsız kılıyor; `WeeklyLeagueBoard` boş haftada büyük sade çerçeve bırakıyor; senet imzalama ritüeli ("MÜHÜRLE & İMZALAT") hiç dramatik tatmin vermiyor.
5. **Nasıl yaşayan bir oyun sahnesine dönüştürülmeli?** ODA 04 fiziksel bir **"Tefeci Masası & 3 Çekmeceli Kasa"** yapısına geçmeli: üstte sabit kompakt Kasa Özeti + 3 sekmeli çekmece (**1. Aktif Senetler & Arananlar**, **2. Patron Kariyeri & Haftalık Lig**, **3. İntikam Defteri & Borç Ağı**). `DebtLedger` 20 satır/sayfa sayfalı + karakter portreli + mühür rozetli defter yapısına alınarak sayfa yüksekliği **`9,926 px` → `≤ 2,200 px`** seviyesine düşürülmeli. `LoanModal` özel pirinç sürgüler ve 420ms **Fiziksel Balmumu Mühür Damga Ritüeli** kazanmalı.
6. **Hangi mikro-animasyonlar eklenmeli?** `LoanModal` mühür basma darbesi (`scale 2.4 → 1.0`, kırmızı kıvılcım, tok damga sesi); `DebtNetworkGraph` borç bağlantılarında canlı bileşik faiz akış çizgisi; `PatronCareerPanel` rütbe atlama altın mühür parıltısı; `DarkPatternAlerts` vade kritik ateş ilerleme çubuğu.
7. **Mobil deneyimde nasıl sadeleştirilip güçlendirilmeli?** 3 çekmece sekmesi mobilde tek dokunuşla geçiş sağlar; mobil `DebtLedger` zaten `BottomSheet` içinde açıldığı için sayfalı + portreli kart görünümü mobilde 10x daha okunabilir olur.
8. **Görsel + ses + veri uyumu nasıl olmalı?** Ağır kasa akustiği + sakin mekanik duvar saati tıkırtısı (`ambientAudio` ODA 04), senet mühürlenince tok balmumu mühür sesi + `senet-wax-seal.webp` darbe animasyonu, tahsilatta kasa zili + altın parıltı.

---

### 4.5 ODA 05 — Olay Yeri & Mum Tekrarı (`activeTab === "replay"`)
1. **Şu an nasıl görünüyor?** `CandleReplay` adli laboratuvarı (`KARE DONDURULDU · 2X · KARE 36/120`, sprocket delikleri, OHLCV, oynatma kontrolleri, olay öncesi/sonrası Forensics kartı, sanal strateji testi) + `FundingOIMatrix` + `LiquidationHeatmap`. Desktop `2,510 px`, Mobile `4,320 px`, `0` Canvas.
2. **Hangi unsurlar "standart dashboard" hissi veriyor?** SVG mum grafiğinin sol ve sağında **%25'er boş siyah kenarlık** (mumlar ortaya sıkışmış); oynatma sırasında grafik yalnızca sabit çizgi üzerinde ilerliyor, adli "olay yeri incelemesi" draması veya CRT/VHS atmosferi hareketlenmiyor.
3. **Hangi unsurlar gerçekten güçlü?** Gerçek OKX/Binance 24s mum yeniden oluşturma, `KARE DONDURULDU` VHS üst şeridi ve film şeridi delikleri, `Madam Sevil` sakin bant yorum çubuğu, Forensics `-5/+5` mum kıyaslaması.
4. **Hangi alanlar boş, sıkıcı veya düşük etkili?** Olay mumuna (`< Olay` / `Olay >`) atlandığında grafikte vurucu bir şok halkası veya olay mumuna kırmızı suç-panosu çizgisiyle bağlanan karakter tepki dosyası yok; arka plan arşivi (`replay-archive-bg.webp`, `140.2 KB`) neredeyse görünmez.
5. **Nasıl yaşayan bir oyun sahnesine dönüştürülmeli?** Mum SVG'si tam genişliğe hizalanmalı; oynatma modunda hafif fosforlu VHS tarama/tracking parıltısı (düşük güçte kapalı) aktif olmalı; kritik bir simülasyon/likidasyon mumuna gelindiğinde grafik üzerinde genişleyen darbe halkası + o mumla kırmızı suç-panosu ipiyle bağlı yüzen **Olay Yeri Karakter Tepki Kartı** (duygu portresi + PnL + tek tık AI ses) açılmalı.
6. **Hangi mikro-animasyonlar eklenmeli?** Oynatma başlarken 180ms kaset kilitleme parıltısı; olay mumunda 600ms genişleyen SVG şok halkası; hız değişiminde (`1x/2x/4x/8x`) fosfor zaman damgası mikro-titremesi.
7. **Mobil deneyimde nasıl sadeleştirilip güçlendirilmeli?** Mobilde zaman aralığı (`Son Mumlar / Bugün / Dün`) yatay kaydırılabilir tek satır çip şeridine indirgenerek mum grafiği ilk ekranda görünür yapılmalı (`m_oda05_replay_top.png`'de şu an mumlar ekranın altında kalıyor!).
8. **Görsel + ses + veri uyumu nasıl olmalı?** Hafif kaset teyp hışırtısı + projektör uğultusu (`ambientAudio` ODA 05), oynat/durdur/olay-atla anında mekanik kaset tuşu tıklama foleyi, olay mumunda opsiyonel karakter sesli yorumu.

---

## 5. Global UI & Deneyim Yüzeyleri Analizi

| Global Yüzey | Mevcut Dosya(lar) | Kanıtlanmış Eksiklik (`02770cc`) | Hedef Yükseltme (`TODO-VIS`) |
| --- | --- | --- | --- |
| **Giriş Ekranı (`HeroGate`)** | `HeroGate.tsx`, `HeroAmbientCanvas.tsx` | `1440×900` dizüstünde `scrollH = 947px` (alt şerit kesiliyor); arka plan karanlık/düz; `HeroAmbientCanvas` manuel IO/DPR tekrarı. | Tek ekran `≤ 860px` sıkı ritim, ön/orta fener-yağmur parallax derinliği, `useCanvasLifecycle` birleşimi (`TODO-VIS-012`, `022`). |
| **Yükleme / İskelet Ekranı** | `TerminalSkeleton.tsx` (30L) | Oda-agnostik tek spinner + 2 gri çubuk. | 5 odaya özel yapısal kemik iskelet (`market`/`traders`/`fitil`/`debts`/`replay`) (`TODO-VIS-013`). |
| **Üst Header & Mobil Bar** | `TerminalHeader.tsx`, `SimulationDisclaimerBanner.tsx`, `RoomHeaderBanner.tsx` | Mobilde toplam `317px` (+ ODA 01'de `+140px` = **`457px`**) üst yığın; tüm ana sahneyi ekran dışına itiyor. | Mobilde kompakt 2-katmanlı oyun HUD (`≤ 136px`), katlanabilir disclaimer/ses barı, tek sembol çubuğu (`TODO-VIS-002`, `006`). |
| **Konuşmacı HUD (`ActiveSpeakerHud`)** | `ActiveSpeakerHud.tsx` | Desktop'ta mum grafiğini ve radar etiketini, mobilde 2.5D masanın alt 3 karakterini örtüyor. | İçerik üstüne binmeyen daraltılabilir/köşe-kenetli kompakt şerit + dokunarak küçültme (`TODO-VIS-002`). |
| **Alt Navigasyon (`BottomNav`)** | `BottomNav.tsx` | Temiz `layoutId` hapı mevcut, ancak olay rozeti mikro-zıplaması ve oda geçişiyle yönlü senkron eksik. | Rozet yaylı vurgu + mekânsal oda geçiş yönü bağlantısı (`TODO-VIS-013`, `014`). |
| **Modallar & Bottom Sheets** | `BottomSheet.tsx`, `LoanModal.tsx`, `TraderDossierSheet.tsx`, `AudioVisualSettingsSheet.tsx` | `LoanModal` anlık kapanıyor (sıfır damga animasyonu, beyaz tarayıcı range track); `TraderDossierSheet` statik kutular; Stüdyo'da kalite kademelerinin canlı etkisi görünmüyor. | Balmumu mühür ritüeli + özel pirinç slider (`TODO-VIS-010`), canlı DNA/ifade dosyası (`TODO-VIS-017`), Stüdyo kalite matrisi & önizleme (`TODO-VIS-023`). |
| **Bildirimler, Alıntılar & Uyarılar** | `NotificationFeed.tsx`, `LiveQuotesTicker.tsx`, `DarkPatternAlerts.tsx`, `WhaleCinematicBanner.tsx` | `NotificationFeed` ve `DarkPatternAlerts` sıfır motion; `DarkPatternAlerts` portresiz; yeni olay gelişinde görsel vurgu zayıf. | `AnimatePresence` satır girişleri, `DarkPatternAlerts` portre + ateş baskı barı (`TODO-VIS-010`, `014`). |
| **Tooltip, Onay, Boş & Hata Durumları** | 18 dosyada `title=`, `TerminalErrorBoundary.tsx`, `ChartPrimitives.tsx` | `role="tooltip"` = `0`, `ConfirmDialog` = `0`, `EmptyState` bileşen standardı = `0`. | `GameTooltip`, `ConfirmDialog` ve `SceneStateCard` (`empty-tea-glass`/`offline-lantern`/`error-fuse`) birleşik kütüphanesi (`TODO-VIS-016`). |
| **Oda Geçişleri & Buton Sistemi** | `App.tsx:1732`, `index.css` | Tek tip 180ms `opacity/y:8` geçiş; buton hiyerarşisi sayfa bazlı dağınık. | `ROOM_ORDER` yönlü mekânsal geçiş + `View Transitions` API + 3 kademeli dokunsal oyun buton dili (`TODO-VIS-013`, `014`). |

---

## 6. 2026 Görsel & Animasyon Teknolojileri Araştırması ve Mimari Karar Matrisi

Kasım 2026 itibarıyla React 19 + Vite 6 + Tailwind v4 + mobil tarayıcı (iOS Safari / orta segment Android) ekosisteminde güncel görsel teknolojiler kıyaslanmış; TAO'nun mevcut paket bütçesi (`126.46 kB gz` → hedef `≤ 70 kB gz`) ve 5-oda mimarisiyle uyumuna göre kesin kararlar alınmıştır.

| Teknoloji | Kullanım Amacı | Görsel Kazanç | Paket & Perf Maliyeti (2026) | Mobil Uyum | TAO Entegrasyon Maliyeti | Karar & Gerekçe |
| --- | --- | --- | --- | --- | --- | --- |
| **Framer Motion (`LazyMotion` + `m`)** *(Mevcut `v12`)* | UI geçişleri, `AnimatePresence`, FLIP `layout`, yaylı mikro-etkileşimler | Yüksek — doğal fiziksel HUD & kart hareketleri | `~15–18 kB gz` (`domAnimation`, zaten kurulu; `0 kB` ek) | Çok iyi (S-Tier `transform`/`opacity` GPU) | Çok düşük (zaten `main.tsx`'te kurulu, 8 → 28+ bileşene yayılacak) | **KULLAN & GENİŞLET (Zorunlu Çekirdek)** — React 19 ile yerel uyum, exit/layout animasyonlarında rakipsiz. |
| **Native Canvas 2D + `useCanvasLifecycle`** *(Mevcut)* | 2.5D Kahvehane sahnesi, Emir Defteri, Likidasyon Radarı, yeni Fitil Kıvılcım Barı | Çok yüksek — 40'tan az hareketli öğede piksel-tam kontrol | **`0 kB`** harici kütüphane; tek draw döngüsü `≤ 4ms/frame` | Mükemmel (`DPR` & `FPS` tavanlı + `IO` pause) | Çok düşük (mevcut motorun doğrudan uzantısı) | **KULLAN & YÜKSELT (Ana 2.5D Motor)** — TAO sahnelerinde `< 60` dinamik öğe olduğu için Canvas 2D darboğaz sınırının (`>300` sprite) çok altındadır. |
| **Hafif Özel WebGL2 Fragment Shader (0-Bağımlılık) + Canvas2D Fallback** | Oda arka plan atmosferi (yağmur izleri, fener hacimsel ışık huzmesi, CRT fosfor taraması) | Çok yüksek — gerçek AAA ışık/doku derinliği | **`~3 kB gz`** (saf GLSL, sıfır kütüphane); GPU'da `< 1.5ms` | İyi (WebGL2 iOS Safari 15+ & Android Chrome %97+; `low` modda kapalı/fallback) | Orta (tek `RoomAtmosphereCanvas` modülü, `useCanvasLifecycle` bağlı) | **KULLAN (Seçici Yüksek Etki)** — `Three.js` yükü olmadan tam GPU fragment shader kalitesi verir. |
| **CSS View Transitions API (Same-Document SPA) + CSS GPU Transforms** | Oda geçişlerinde pürüzsüz ekran kesiti / ışık perdesi geçişi (progressive enhancement) | Orta-Yüksek — sıfır JS jank ile yerel tarayıcı kompozisyonu | **`0 kB`** (Chrome 111+, Safari 18+, Firefox 144+ Baseline 2025/2026) | Mükemmel (desteklemeyen tarayıcıda Framer Motion fallback) | Çok düşük (`App.tsx` sekme geçiş sarmalayıcısı) | **KULLAN (Progressive Enhancement)** — Sıfır paket maliyetiyle yerel uygulama hissi. |
| **Prosedürel Web Audio API (`ambientAudio.ts` + `sfx.ts`)** | 5-odalı dinamik ortam sesi, `-8dB` konuşma ducking, mühür/fitil/kaset foleyi | Yüksek — görsel-işitsel daldırma çarpanı | **`0 kB`** medya indirmesi, `< %1` CPU | Mükemmel (ilk tıklamada `AudioContext.resume`) | Düşük (mevcut `ambientAudio.ts` & `sfx.ts` uzantısı) | **KULLAN & GENİŞLET** — MP3 indirmeden her odaya özgün akustik kimlik kazandırır. |
| **Prosedürel Doku & Deterministik Parçacık Havuzu (`particlePool.ts`)** | Çay buharı, fener tozu, fitil kıvılcımı, balmumu sıçraması | Yüksek — "yaşayan hava" hissi | **`0 kB`** (sıfır GC alloc, sıfır `Math.random(`) | Mükemmel (`QualityTier` 0/16/34 bütçeli) | Çok düşük (mevcut `AmbientParticlePool` genişletmesi) | **KULLAN & GENİŞLET** — Sıfır garbage collection, deterministik ve test edilebilir. |
| **SVG Animasyon & `stroke-dashoffset` Akış** | `DebtNetworkGraph` bileşik faiz akışı, `CandleReplay` şok halkası, mini sparkline | Orta-Yüksek — keskin vektör telemetri | **`0 kB`** | Çok iyi (az sayıda düğümde 60fps) | Çok düşük | **KULLAN (Telemetri & Vektör Vurgular)** |
| **GSAP (`3.15+`)** | Karmaşık imperatif timeline / scroll storytelling | Orta (Framer Motion'la örtüşüyor) | `+23–35 kB gz` ek çifte motor yükü | İyi | Orta (ikinci animasyon paradigması) | **REDDET** — Framer Motion zaten kurulu; ikinci animasyon kütüphanesi gereksiz paket ve bakım borcu üretir. |
| **PixiJS v8** | Binlerce sprite'lı WebGL/WebGPU 2D oyunlar | Orta (TAO'da <50 sprite var) | `+150–412 kB gz` ağır paket | İyi ama aşırı mühendislik | Yüksek (mevcut 1.363 satırlık Canvas'ı yeniden yazma) | **REDDET** — 5 trader + 34 parçacık için Canvas 2D + hafif GLSL katmanı 100x daha hafif ve mevcut `useCanvasLifecycle` ile uyumlu. |
| **Three.js / React Three Fiber** | Tam 3D sahne/model render | Yüksek ama TAO'nun 2.5D illüstrasyon sanat diliyle çelişir | `+155–600 kB gz` + ağır 3D GLTF varlık + mobil ısınma | Riskli (orta segment telefonda pil/termal düşüş) | Çok yüksek | **REDDET** — TAO'nun güçlü 2D/2.5D neo-noir illüstrasyon kimliğini bozar ve mobil bütçeyi aşar. |
| **Rive (`@rive-app/react-canvas`) / dotLottie** | Harici editörde çizilmiş vektör state-machine / AE klipleri | Orta (TAO'nun boyalı neo-noir WebP sanat diliyle uyumsuz) | Rive `~200 kB gz` WASM; Lottie `~40–60 kB gz` + harici `.riv`/`.lottie` üretim hattı | İyi ama ağır WASM başlangıcı | Yüksek (harici editör bağımlılığı) | **REDDET** — TAO'da piksel-hizalı boyalı WebP lip-sync + Canvas 2D + Framer Motion çok daha tutarlı ve sıfır WASM maliyetli. |

---

## 7. Performans, Mobil GPU & Kalite Mimarisi Bütçesi

| Performans / Kalite Metriği | Mevcut Durum (`02770cc`) | Hedef Bütçe (Overhaul Sonrası) | Uygulama Mekanizması |
| --- | --- | --- | --- |
| **Ana `index` JS Chunk (Gzip)** | `126.46 kB gz` (`441.22 kB` raw) | **`≤ 70 kB gz`** (`≤ 240 kB` raw) | `TODO-VIS-001`: 36 eager import → aktif oda ve modal bazlı `React.lazy` + `canvas-confetti` lazy import. |
| **İlk Ekran Görsel Yükü (Mobil)** | Desktop `82.5 KB` masa + `96–140 KB` sahne WebP | **Mobil `-40%` veri** (`25.2 KB` mobil masa + AVIF/WebP `<picture>`) | `TODO-VIS-001`, `TODO-VIS-022`: Kullanılmayan `kahvehane-table-felt-mobile.webp` bağlantısı + responsive `<picture>`. |
| **Aktif Canvas Sayısı / Oda** | ODA 01: 3, ODA 02: 1, ODA 03/04/05: 0 | **ODA başına ≤ 2 aktif eşzamanlı Canvas** (+ görünmeyenler `IO` ile `0 FPS`) | `useCanvasLifecycle`: `IntersectionObserver` + `document.hidden` + tek ortak `RoomAtmosphereCanvas`. |
| **DPR & FPS Tavanı (`cinematicDirector`)** | `high`: ≤2.0 / 60fps; `balanced`: ≤1.5 / 30fps; `low`: 1.0 / 15fps | **Korunur + %100 `rAF` uyumu** (4 ham `rAF` bileşeni dahil) | `TODO-VIS-022`: Otomatik 5sn FPS bekçisi (`<20 fps` × 2 → otomatik kademe düşüşü). |
| **Mobil Above-the-Fold (390×844)** | ODA 01 üst yığın `457 px` (0 mum görünür) | **Üst HUD `≤ 136 px`**; 5 odanın 5'inde de ana sahne ilk ekranda | `TODO-VIS-002`, `006`, `007`, `011`. |
| **Dikey Yükseklik Bütçesi** | ODA 04 `9,926 px` (11 ekran), Mobil ODA 01 `9,321 px` | **Desktop `≤ 2,600 px` (≤ 2.9 ekran)**, **Mobile `≤ 3,600 px`** | `TODO-VIS-005`, `006`, `007`: Kasa çekmeceleri, sayfalı `DebtLedger`, kompakt sekmeler. |
| **Erişilebilirlik (`prefers-reduced-motion`)** | `MotionConfig reducedMotion="user"` kısmen kurulu | **%100 kapsama** (tüm parallax, shader, şok, kamera zoom, sarsıntı kapalı) | Tüm yeni `TODO-VIS` öğelerinde zorunlu `reduced-motion` dalı ve QA testi. |
| **Core Web Vitals & Hata Sıfırlığı** | `0` konsol hatası, `0` `overflowX` | **`LCP ≤ 2.2s`, `CLS = 0`, `INP ≤ 150ms`, `0` hata, `0` çakışma** | `TODO-VIS-024` Playwright regresyon kapısı. |

---

## 8. Mevcut ve Tamamlanmış Özellikler Envanteri (Tekrar Yapılmayacaklar)

Aşağıdaki sistemler `02770cc` sürümünde **halihazırda üretimde çalışmaktadır**; bu nedenle aşağıda listelenen `TODO-VIS` görevlerinde **tekrar edilmemiş**, yalnızca eksik kalan veya görsel olarak yetersiz olduğu kanıtlanan katmanları üzerine inşa edilmiştir:

- ✅ **46 WebP Karakter & İfade Varlığı:** 5 trader (`base`/`fear`/`profit`/`liquidated`/`tilt`), `tefeci` (`base`/`angry`/`collect`), `cirak` (`base`/`raid`), 6 karakter × 2 piksel-hizalı lip-sync karesi (`*_talk_half`, `*_talk_open`) ve 4 adet 6. Koltuk oyuncu portresi.
- ✅ **Tam Türkçe AI Ses Motoru (Sıfır Ücretli API Anahtarı):** 40 statik AI MP3 + `tefeci-tts` v2 (`free_google_tr` + kalıcı Supabase Storage `tts-cache`), `voiceBus` 300–3400Hz konuşma bandı lip-sync motoru.
- ✅ **5-Oda Renk & Kimlik Çekirdeği:** `roomThemes.ts`, `AtmosphereBackdrop.tsx`, `RoomHeaderBanner.tsx`, `BottomNav.tsx` oda renkli yaylı `layoutId` hapı, `1–5`/`M`/`Space`/`Esc` kısayolları.
- ✅ **Merkezi Performans & Koreografi Çekirdeği:** `useCanvasLifecycle.ts`, `cinematicDirector.ts` pub-sub olay yönetmeni & otomatik FPS bekçisi, `particlePool.ts` deterministik parçacık havuzu, `vercel.json` 1 yıllık `immutable` önbellek.
- ✅ **Mevcut Oyun Modülleri:** `HeroGate` karakter spotlight + 420ms kapı dalışı, `TraderDossierSheet`, `FitilResultOverlay`, `MahalleKupasi` Top-3 podyum, `WantedLedgerCards` baskı barları, `CandleReplay` VHS üst rozeti & OHLCV crosshair, `PlayerSeatDesk`, `PatronCareerPanel` + PNG karne, `WeeklyLeagueBoard`, `KahvehaneSocialDeck` (canlı sohbet + Senet Düellosu), `ambientAudio.ts` temel yağmur motoru, PWA `sw.js` + `pwaNotifications.ts`, Stüdyo FPS telemetrisi, `76/76` pytest regresyon paketi.

---

## 9. Önceliklendirilmiş Master TODO Listesi (`TODO-VIS-001` – `TODO-VIS-024`)

---

### BÖLÜM A — Temel Mimari, Performans & Ekran Alanı Kurtarma (`P0`)

#### `TODO-VIS-001` — Oda-Bazlı `React.lazy` Paket Ayrıştırması & Kullanılmayan Mobil Varlık Aktivasyonu
- **Öncelik:** `P0`
- **İlgili oda:** Global / Mimari & ODA 02
- **Mevcut durum:** `src/frontend/App.tsx` 36 bileşeni eager import etmektedir (`IsometricKahvehaneCanvas` 50.7 KB, `KahvehaneSocialDeck` 27.3 KB + `canvas-confetti`, `TraderIntelligenceDashboard` 32 KB, `AudioVisualSettingsSheet` 25 KB, `TraderDossierSheet` 20.3 KB vb.); ana `index` chunk `441.22 kB` (`126.46 kB gz`). Ayrıca `public/scenes/kahvehane-table-felt-mobile.webp` (`25.2 KB`) kod tabanında 0 kez kullanılmaktadır (`IsometricKahvehaneCanvas.tsx:256` mobilde de `82.5 KB` masaüstü dosyasını indirir).
- **Tespit edilen eksiklik:** İlk açılışta (`HeroGate` ve ODA 01) hiç görünmeyen ODA 02/03/04 bileşenleri ve modal paneller ilk JS yükünü ~%80 şişiriyor; hazır mobil masa görseli atıl duruyor.
- **Hedef:** İlk açılış JS paketini `≤ 70 kB gz` bütçesine indirmek, oda değişimlerinde anlık (prefetch destekli) akıcı yükleme sağlamak ve `public/` altındaki kullanılmayan dosya sayısını `0` yapmak.
- **Tasarım yaklaşımı:** Kullanıcı farkında olmadan yükleme pürüzsüz olmalı; oda düğmesine hover/touchstart anında ilgili oda chunk'ı sessizce ön-yüklenmeli (`prefetch`), gecikme olursa oda-temalı `TerminalSkeleton` çıkmalı.
- **Animasyonlar:** Chunk geçişinde layout kayması (`CLS = 0`) olmadan yumuşak opaklık devri (`150ms easeOut`); `prefers-reduced-motion` altında anlık geçiş.
- **Teknik yaklaşım:** `App.tsx` içinde ODA 02 (`IsometricKahvehaneCanvas`, `KahvehaneSocialDeck`, `TraderIntelligenceDashboard`, `YeraltiKahvehaneMap`, `PlayerSeatDesk`, `TraderRoster`, `TraderRacetrackGauge`), ODA 03 (`LiquidationShow`), ODA 04 (`WantedLedgerCards`, `DebtEndurancePanel`, `DebtLedger`, `PatronCareerPanel`, `WeeklyLeagueBoard`) ve modal/sheet'leri (`AudioVisualSettingsSheet`, `TraderDossierSheet`, `LoanModal`) `React.lazy` ile ayır (tüm React hook'ları `<HeroGate` üstünde kalır); `canvas-confetti`'yi yalnızca kazanma anında dinamik `import()` yap; `IsometricKahvehaneCanvas.tsx:256` içinde `window.innerWidth < 768` için `/scenes/kahvehane-table-felt-mobile.webp` seç.
- **Bağımlılıklar:** `TODO-VIS-013` (oda-temalı `TerminalSkeleton` önerilir, zorunlu değil).
- **Performans etkisi:** Çok yüksek pozitif — ana JS chunk `-50..56 kB gz` (`-45%`), mobil ODA 02 görsel indirmesi `-57.3 KB`.
- **Kabul kriterleri:** `npm run build` ana `index-*.js` chunk `≤ 72 kB gz`; `public/` altında 0 referanssız dosya; `390px` mobilde `kahvehane-table-felt-mobile.webp` HTTP 200 ile yüklenir; React Error #310 ve hook kuralı testleri `%100` geçer.
- **Test yöntemi:** `npm run build` chunk boyut denetimi + Python asset referans tarayıcı + `pytest` + Playwright 5-oda geçiş ve mobil ağ isteği kontrolü.

---

#### `TODO-VIS-002` — Mobil Above-the-Fold Kurtarma (`457px` Üst Yığın Çözümü) & Çakışmasız `ActiveSpeakerHud`
- **Öncelik:** `P0`
- **İlgili oda:** Global / Header, Mobil HUD & Tüm Odalar
- **Mevcut durum:** Canlı `m_oda01_market_top.png` kanıtına göre mobilde `TerminalHeader` (`165px`) + `SimulationDisclaimerBanner` (`56px`) + `RoomHeaderBanner` (`96px`) + ODA 01 kontrol barı (`140px`) = **`457 px`** yer kaplıyor; `844 px` iPhone ekranında mum grafiği hiç görünmüyor. Ek olarak `ActiveSpeakerHud.tsx` (`fixed bottom-20 left-3` / `lg:bottom-5 lg:left-5`) masaüstünde mum grafiğinin sol altını ve `TraderRadarChart` etiketini, mobilde ise 2.5D Kahvehane masasının alt 3 karakterini (`Madam`, `Fonlama`, `Tahta`) doğrudan örtüyor.
- **Tespit edilen eksiklik:** Mobil ekranın yarısından fazlası chrome/başlık tarafından tüketiliyor; sesli konuşma kartı en kritik oyun sahnelerinin üstüne biniyor.
- **Hedef:** Mobilde üst chrome toplamını `≤ 136 px`'e düşürerek **5 odanın 5'inde de ana sahnenin ilk ekranda görünmesini sağlamak**; `ActiveSpeakerHud`'ın hiçbir grafik, masa portresi veya etkileşimli butonu örtmemesini garanti altına almak.
- **Tasarım yaklaşımı:**
  1. Mobilde `TerminalHeader` tek satır kompakt başlık (`52px`: Tefeci avatarı + `TEFECİ` + canlı `BTC` mini-hap + `Borç` + `Stüdyo/Ses` açılır düğmesi) + 1 ince `32px` oda şeridi (`ODA 0X` + canlı 2 metrik) olarak düzenlenir; `SimulationDisclaimerBanner` ilk onay sonrası tek satır `24px` ince şeride veya alt bilgi rozetine küçülür (yasal metin görünürlüğü korunur).
  2. `ActiveSpeakerHud`: Masaüstünde üst-sağ `Header` altı (`top-[74px] right-5`) veya alt-sağ daraltılabilir kompakt "radyo şeridi"ne alınır; mobilde `TerminalHeader` hemen altında `44px` yüksekliğinde tek satır **Dinamik Ses Telsizi (Compact Radio Pill)** olarak açılır — tam altyazı dokunulunca genişler, asla 2.5D masayı veya `BottomNav`'ı örtmez.
- **Animasyonlar:** Kompakt telsiz açılışı `200ms` yaylı (`stiffness: 380, damping: 30`), daralt/genişlet `layout` geçişi; `prefers-reduced-motion` altında yumuşak fade.
- **Teknik yaklaşım:** `TerminalHeader.tsx`, `SimulationDisclaimerBanner.tsx`, `RoomHeaderBanner.tsx` ve `ActiveSpeakerHud.tsx` mobil/masaüstü yerleşim refaktörü (mevcut tüm ses/stüdyo/borç erişimi 1 tık uzaklıkta kalır).
- **Bağımlılıklar:** Yok.
- **Performans etkisi:** Nötr / hafif pozitif (mobilde daha az sticky backdrop-blur yüzeyi).
- **Kabul kriterleri:** `390×844` mobilde ODA 01'de mum grafiği kanvasının en az `%45`'i scroll yapmadan görünür; ODA 02'de 2.5D masanın tüm 5 karakteri `ActiveSpeakerHud` açıkken `%0` örtülme (`boundingBox` kesişimi `0 px²`) ile görünür; tüm mobil butonlar `≥ 44×44 px`.
- **Test yöntemi:** Playwright `390×844` ve `1440×900` bounding-box kesişim testi (`ActiveSpeakerHud` vs ana sahne) + ekran görüntüsü doğrulaması.

---

#### `TODO-VIS-003` — Yaşayan Oda Atmosferi: `AtmosphereBackdrop` Kalibrasyonu & 0-Bağımlılık WebGL2/Canvas2D Işık-Parçacık Katmanı
- **Öncelik:** `P0`
- **İlgili oda:** Global & ODA 01, 02, 03, 04, 05
- **Mevcut durum:** `AtmosphereBackdrop.tsx` varsayılan `balanced` modda sahne WebP'lerini `opacity: 0.28–0.30` ile çizip üzerine `from-*/60 via-*/76 to-*/92` perde çektiğinden efektif görünürlük `~%6–7`'dir. ODA 01, 03, 04 ve 05'te hareketli atmosferik ışık/parçacık katmanı hiç yoktur (`0` ortam kanvası).
- **Tespit edilen eksiklik:** 5 odanın görsel sahne sanatları (`hero-kahvehane-bg`, `senet-desk-texture`, `replay-archive-bg`, `fitil-arena-bg`) kullanıcıya ulaşamadan siyah perdede boğuluyor; odalar "yaşayan fiziksel mekân" yerine düz siyah web sayfası gibi görünüyor.
- **Hedef:** Veri okunabilirliğini ve WCAG kontrastını bozmadan her odanın kendine özgü canlı ışık, derinlik ve hava hissini (yağmur, fener huzmesi, radar taraması, kıvılcım tozu, CRT fosfor taraması) hissettirmek.
- **Tasarım yaklaşımı:** Kenarları koyu vinyetli, üst-merkez odak bölgesi **radyal ışık penceresiyle** açılmış katmanlı arka plan (`balanced` efektif görünürlük `%16–22`, kartların altında `backdrop-blur` + yüksek kontrast). Her odaya özgü tek paylaşımlı `RoomAtmosphereCanvas` efekti:
  - **ODA 01 (Piyasa):** İnce yatay mavi radar tarama ışığı + yavaş yükselen siber veri moteleri.
  - **ODA 02 (Kahvehane):** Sıcak kehribar fener ışık konisi titreşimi + yavaş süzülen çay dumanı/toz.
  - **ODA 03 (Fitil):** Alt kenardan yükselen kırmızı-amber kıvılcım kıymıkları + arena spot huzmesi.
  - **ODA 04 (Senet):** Altın kasa ışık huzmesi + ağır havada süzülen altın toz parçacıkları.
  - **ODA 05 (Tekrar):** Çok hafif fosfor mavi-cyan CRT tarama çizgisi + film tozu.
- **Animasyonlar:** Masaüstünde ince fare parallax'ı (`±8px` GPU `translate3d`, `high` modda); piyasa `marketRegime` (`liquidation_alert`, `profit_boom`) değişiminde 2.4sn'lik oda atmosfer rengi tepkisi; `low` kalite veya `prefers-reduced-motion` altında statik vinyetli arka plan (`0 FPS`).
- **Teknik yaklaşım:** Mevcut `AtmosphereBackdrop.tsx` içine tek paylaşımlı `RoomAtmosphereCanvas` (`useCanvasLifecycle` + `AmbientParticlePool` + opsiyonel `<3 KB` saf WebGL2 fragment shader / Canvas2D otomatik fallback) ekle; `cinematicDirector.subscribeCues` ile piyasa rejimine bağla. Sıfır harici kütüphane, sıfır `Math.random(`.
- **Bağımlılıklar:** Yok.
- **Performans etkisi:** Çok düşük — tek arka plan katmanı (`DPR ≤ 1.0`, `24 FPS` cap, `low` modda tamamen kapalı, `≤ 1.5ms/frame`).
- **Kabul kriterleri:** 5 odanın 5'inde de sahne dokusu ekran görüntüsünde çıplak gözle ayırt edilir; tüm metin/sayı kontrastı `≥ 4.5:1` korunur; `low` ve `reduced-motion` modlarında `0` parçacık ve `0` shader döngüsü çalışır; mobilde `≥ 28 FPS`.
- **Test yöntemi:** Playwright 5-oda ekran görüntüsü kıyaslaması + `high/balanced/low` kalite geçiş testi + `reduced-motion` FPS=0 doğrulaması.

---

#### `TODO-VIS-004` — 2.5D Kahvehane İç Mekân Mimari Yükseltmesi, Masa Üstü Eşyalar & Çarpışmasız Mobil Etiket Sistemi `[TAMAMLANDI — Sprint 2 Task 1]`
- **Öncelik:** `P0`
- **İlgili oda:** ODA 02 — Yeraltı Kahvehanesi
- **Mevcut durum:** Canlı `d_oda02_kahvehane_top.png` ve `m_oda02_kahvehane_top.png` ekran görüntülerinde: (1) yeşil oval masa boş siyah baklava ızgarasında yüzüyor, (2) 5 karakter (`Selo`, `Fitilci`, `Fonlama`, `Tahta`, `Madam`) masanın dışında ince kesikli çizgilerle bağlı düz daireler halinde, (3) sandalye, çay bardağı, masa üstü eşya ve arka duvar derinliği yok, (4) mobilde `$2.0K (75x)`, `$1.2K (25x)`, `TEFECİ KASA · $180290`, `$1.0K (15x)`, `$0.4K (20x)` ve `$0.3K (10x)` etiketleri birbirinin üstüne biniyor.
- **Tespit edilen eksiklik:** TAO'nun amiral gemisi 2.5D oyun sahnesi "yaşayan bir yeraltı kahvehane odası" yerine "masanın etrafına yerleştirilmiş grafik düğümleri" gibi görünüyor ve mobilde etiket çakışması okunabilirliği bozuyor.
- **Hedef:** `IsometricKahvehaneCanvas`'ı gerçek bir izometrik/2.5D oyun sahnesine dönüştürmek ve masaüstü + mobilde `%0` etiket çarpışması sağlamak.
- **Tasarım yaklaşımı:**
  1. **Arka Duvar & Derinlik Katmanı:** Masa arkasında karanlık ahşap lambri duvar silueti, üst-sol/sağda yağmur izli İstanbul penceresi (mavi gece parıltısı) ve üst duvarda canlı `BTC / ETH / SOL` rakamlarını gösteren minyatür **Neon Döviz Panosu**.
  2. **Fiziksel Oturma & Masa Eşyaları:** Her karakterin altında perspektifli ceviz tabure/koltuk gölgesi, karakter portresi masa kenarına oturacak şekilde yakınlaştırılmış (kopuk kesikli çizgi yerine fiziksel temas), her koltuğun masa önündeki noktasında **ince belli Türk çayı bardağı** (yükselen deterministik çay buharı), pozisyonu olanların önünde renkli fiş/senet destesi ve merkez Tefeci önünde pirinç kasa/hesap defteri.
  3. **Hacimsel Pirinç Fener Işığı:** Üst merkezden masaya dökülen sıcak radyal hacimsel ışık konisi (`lighter` blend) ve masa etrafında yumuşak düşme gölgesi.
  4. **Çarpışmasız Responsive Etiket Yerleşimi:** Mobilde (`width < 520px`) portre yarıçapı ve etiket yörüngesi dış-kapsül moduna geçer, orta kasa tutarı masa üst-bandına sabitlenir, çakışan metin kutuları deterministik AABB çarpışma çözücüsüyle ayrıştırılır.
- **Animasyonlar:** Çay bardaklarından yükselen duman spiralleri (`AmbientParticlePool`), piyasa volatilitesinde hafif fener salınımı, konuşan karakterin önüne düşen sıcak ışık demeti, kâr/zararda masa üstündeki fiş yığınının yüksekliğinin değişmesi.
- **Teknik yaklaşım:** Mevcut `IsometricKahvehaneCanvas.tsx` (1.363L) çizim katmanlarını saf alt-renderer yardımcı modüllerine (`kahvehaneRoomRenderer.ts`, `kahvehaneLabelLayout.ts`) bölerek hem okunabilirliği artır hem mevcut kamera rig'i, `voiceBus` lip-sync, Çırak baskını ve tıklama hit-test'ini `%100` koru. Sıfır yeni kütüphane, sıfır `Math.random(`.
- **Bağımlılıklar:** `TODO-VIS-001` (`kahvehane-table-felt-mobile.webp` bağlantısı).
- **Performans etkisi:** Düşük — statik oda arka duvar/pencere katmanı tek seferlik offscreen canvas'a (`cacheCanvas`) çizilir; kare başına yalnızca hareketli ışık/buhar/portre/fiş çizilir (`≤ 4ms/frame`).
- **Kabul kriterleri:** `390×844` ve `1440×900` ekran görüntülerinde **0 adet üst üste binen metin etiketi** (`kahvehaneLabelLayout` birim testiyle de kanıtlanır); 5 koltukta sandalye + çay bardağı + buhar görünür; tıklama hit-test'i zoom altında `%100` isabetli; mobil `≥ 28 FPS`.
- **Test yöntemi:** `kahvehaneLabelLayout` AABB sıfır-çakışma birim testi + Playwright Masaüstü & Mobil 2.5D ekran görüntüsü ve koltuk tıklama E2E testi.

---

#### `TODO-VIS-005` — ODA 04 "11 Ekran (`9,926 px`)" Dikey Şişkinlik Reformu: 3 Çekmeceli Tefeci Kasası & Sayfalı/Portreli `DebtLedger`
- **Öncelik:** `P0`
- **İlgili oda:** ODA 04 — Tefeci Masası & Senet Kasası
- **Mevcut durum:** Canlı `d_oda04_senetler_mid.png` ve DOM telemetrisi, ODA 04'ün desktopta **`9,926 px` (`11.03` ekran)**, mobilde `8,043 px` (`9.53` ekran) olduğunu kanıtlamaktadır. Ana sebep `DebtLedger.tsx`'in 128+ kapalı pozisyonu sayfalamasız, portresiz ham siyah satırlar halinde doğrudan ana sayfaya dökmesi ve 8 dev bileşenin tek kolonda yığılmasıdır.
- **Tespit edilen eksiklik:** Kullanıcı 10 ekran aşağı kaydırmak zorunda kalıyor; ODA 04 bir "Tefeci Kasası" değil, sonsuz bir muhasebe dökümü hissi veriyor; `DebtLedger` satırlarında kimlik/avatar yok.
- **Hedef:** ODA 04 dikey yüksekliğini **`9,926 px` → `≤ 2,200 px`** (≤ 2.5 ekran) seviyesine indirmek, odayı 3 taktiksel kasa bölmesine ayırmak ve `DebtLedger`'ı görsel olarak yaşayan "Mühürlü İntikam Defteri"ne dönüştürmek.
- **Tasarım yaklaşımı:**
  1. **Üst Sabit Kasa Özeti + 3 Fiziksel Kasa Sekmesi (`vaultTab`):**
     - **Çekmece 1 — Tahsilat & Arananlar:** `DarkPatternAlerts` (Aktif Senetler) + `WantedLedgerCards` ("ARANIYOR" Posterleri) + hızlı `Yeni Senet Kes` düğmesi.
     - **Çekmece 2 — Patron Kariyeri & Haftalık Lig:** `PatronCareerPanel` + `WeeklyLeagueBoard` & Günlük Kontratlar.
     - **Çekmece 3 — İntikam Defteri & Borç Ağı:** `DebtNetworkGraph` + `DebtEndurancePanel` + `DebtLedger` + daraltılabilir `EconomicSimulationSuite`.
  2. **Görsel & Sayfalı `DebtLedger`:** Varsayılan **20 kayıt/sayfa** (sayfalama + "Sonraki 20" / hızlı filtreler), her satırda borçlu/trader `CharacterAvatar` (`28px`), kâr/zarar/likidasyon mühür rozeti ve deri/parşömen vurgulu üst çerçeve.
- **Animasyonlar:** Kasa çekmecesi geçişinde `180ms` yumuşak Framer Motion kayması ve pirinç sekme alt-çizgisi (`layoutId="vault-drawer-tab"`).
- **Teknik yaklaşım:** `App.tsx` ODA 04 bloğunu `TefeciVaultHub.tsx` oda kabuğuna ayır; `DebtLedger.tsx` içine `pageSize = 20` sayfalama + `CharacterAvatar` + `AnimatedNumber` ekle; mevcut JSON/Markdown dışa aktarım ve tüm Supabase komutlarını `%100` koru.
- **Bağımlılıklar:** `TODO-VIS-001`.
- **Performans etkisi:** Çok yüksek pozitif — ODA 04 ilk render DOM düğüm sayısı `~1,800 → ~320` (`-%82` DOM yükü).
- **Kabul kriterleri:** Desktop ODA 04 yüksekliği her 3 çekmecede `≤ 2,400 px`; `DebtLedger` başlangıçta en fazla 20 satır render eder ve her satırda ilgili trader'ın `CharacterAvatar` portresi görünür; JSON/MD export filtrelenmiş tüm kayıtları eksiksiz verir; `pytest tests/test_faz1.py tests/test_faz2.py` geçer.
- **Test yöntemi:** Playwright ODA 04 yükseklik ve 3 çekmece geçiş testi + `DebtLedger` sayfalama/filtre/export testi.

---

#### `TODO-VIS-006` — ODA 01 Çifte Kontrol Çubuğu Temizliği & "Komuta Masası" Yerleşim Reformu
- **Öncelik:** `P0`
- **İlgili oda:** ODA 01 — Yeraltı Borsa Masası
- **Mevcut durum:** Canlı `d_oda01_market_top.png` ekran görüntüsü, `App.tsx` üst kontrol barındaki `BTC/ETH/SOL` + `1m/5m/15m/1h` düğmelerinin hemen altındaki `LiveCandlestickBoard` üst çubuğunda **birebir kopyalandığını** kanıtlamaktadır. Ayrıca ODA 01 `4,402 px` (mobil `9,321 px`) dikey uzunluğa sahiptir ve sağdaki `MarketLiquidationMap` boşken dev siyah kutu bırakır.
- **Tespit edilen eksiklik:** Tekrarlanan kontroller hem dikey alan (`~92px`) hem de görsel ciddiyet kaybettiriyor; 9 bileşenin alt alta yığılması "oyun komuta odası" yerine uzun bir analiz sayfası yaratıyor.
- **Hedef:** Tek birleşik "Borsa Komuta Şeridi" kurmak, boş likidasyon kutusunu canlı veri nabzıyla doldurmak ve ODA 01'i 2 ana katman + alt sekmeli çekmecelerle `≤ 2,400 px` (mobil `≤ 3,200 px`) kompakt bir savaş odasına dönüştürmek.
- **Tasarım yaklaşımı:**
  1. `LiveCandlestickBoard` içindeki mükerrer sembol/zaman aralığı butonları kaldırılır (tek kaynak üst Komuta Şeridi olur; grafik üstüne yalnızca OHLCV + aktif indikatör hapları kalır).
  2. Sağdaki `MarketLiquidationMap` $10K+ küme yokken cansız siyah kutu yerine canlı **Emir Baskısı (OBI) + 24s Volatilite + Likidasyon Tarama Radarı** kompakt durum kartını gösterir (gerçek Binance verisi, sıfır sahte likidasyon!).
  3. Ana grafik + yan radarın altındaki ikincil paneller 3 sekmeli Komuta Çekmecesi'nde toplanır: **Açık Masalar & KPI** (`LivePnL` + `KpiBar`), **Emir & Derinlik** (`OrderbookDepthVisualizer` + `LiquidationRadarVisualizer`), **Borsa Akışı & Özsermaye** (`LiveQuotesTicker` + `NotificationFeed` + `LiveEquityChart`).
- **Animasyonlar:** Çekmece sekmesinde `layoutId="market-deck-tab"` kayan mavi neon gösterge; sembol değişiminde grafik çerçevesinde 220ms ince ışık taraması.
- **Teknik yaklaşım:** `LiveCandlestickBoard.tsx` içine `hideDuplicateControls` prop'u veya tek kontrol şeridi birleşimi; `MarketLiquidationMap.tsx` canlı gerçek-veri bekleme telemetrisi; `App.tsx` ODA 01 alt sekme durumu.
- **Bağımlılıklar:** `TODO-VIS-002`.
- **Performans etkisi:** Pozitif — aynı anda yalnızca aktif alt çekmecedeki Canvas'lar mount edilir (ODA 01 eşzamanlı Canvas sayısı `3 → ≤ 2`).
- **Kabul kriterleri:** ODA 01'de `BTC/ETH/SOL` ve `1m/5m/15m/1h` yalnızca **1 kez** görünür; Desktop ODA 01 yüksekliği `≤ 2,500 px`, Mobile `≤ 3,400 px`; gerçek piyasa vs simülasyon rozet ayrımı korunur; `pytest tests/test_visual_intelligence.py` geçer.
- **Test yöntemi:** Playwright DOM tekrar sayımı (`1m` butonu sayısı `=== 1`) + desktop/mobil yükseklik ve görsel doğrulama.

---

### BÖLÜM B — Oda Bazlı AAA Oyun Deneyimi Yükseltmeleri (`P1`)

#### `[x] TODO-VIS-007` — ODA 03 Hiyerarşi Reformu (Arena Önce!), Canlı Kıvılcımlı Fitil Canvas'ı & Portreli Tutarlılık Panosu *(TAMAMLANDI — Sprint 2)*
- **Öncelik:** `P1`
- **Durum:** `[x] TAMAMLANDI` — `FitilFuseCanvas.tsx`, `FitilAvi.tsx`, `MahalleKupasi.tsx`, `CharacterAvatar.tsx`, `App.tsx`, `tests/test_visual_overhaul_sprint2_vis007.py` (`90/90` pytest).
- **İlgili oda:** ODA 03 — Fitil Arenası & Mahalle Kupası
- **Mevcut durum:** Canlı `d_oda03_fitil_top.png` ve `d_oda03_fitil_mid.png` ekran görüntülerinde: (1) `MahalleKupasi` kupa oluşturma formu viewport'un üst `%55`'ini kaplayarak asıl oyun olan `FitilAvi`'yi ekran dışına itiyor, (2) ODA 03'te `0` Canvas var ve `FitilAvi` sparkline alanı sade bir mavi çizgi, (3) `Tutarlılık Skor Panosu`nda 5 trader'ın hiçbiri `CharacterAvatar` portresine sahip değil.
- **Tespit edilen eksiklik:** Arena odasına giren oyuncu oyun yerine form görüyor; 10 saniyelik gerilimin fiziksel görsel/kıvılcım karşılığı eksik; liderlik listesi karaktersiz metin tablosu.
- **Hedef:** ODA 03'e girer girmez oyuncuyu **10 Sn Canlı Fitil Arenası** ile karşılamak, fiziksel yanan kıvılcımlı dinamit/fitil Canvas'ı eklemek ve tüm skor satırlarını karakter portreleriyle canlandırmak.
- **Tasarım yaklaşımı:**
  1. ODA 03 üst düzeni 2 modlu Arena başlığına geçer: varsayılan açık **Fitil Arenası (10sn Düello)** üstte, **Mahalle Kupası (Arkadaşla Yarış)** ise aktif kupa yoksa kompakt tek satırlık altın davet şeridi ("Kupa Kur / Kodla Katıl" → tıklayınca açılan çekmece), aktif kupa varsa canlı kompakt podyum şeridi olarak yer alır (`?cup=XXXX` davet linkiyle girildiyse otomatik Kupa sekmesi önde açılır!).
  2. **Canlı Kıvılcımlı Fitil Canvas (`FitilFuseCanvas.tsx`):** 10 saniyelik geri sayım boyunca sağdan sola yanan dokulu halat fitil, ucunda `AmbientParticlePool` kıvılcım saçılımı, canlı fiyat giriş fiyatının üstünde/altında oldukça yeşil/kızıl arena enerji dalgası ve son 3 saniyede kritik kırmızı aşırı-ısınma titreşimi.
  3. **Portreli Tutarlılık Panosu:** `Tahta Kemal`, `Fonlama Nuri`, `Madam Sevil`, `Fitilci Mehmet`, `Selo Roket` satırlarına `32px` canlı duygu `CharacterAvatar` + oyuncu satırına seçili 6. Koltuk avatarı eklenir.
- **Animasyonlar:** Kıvılcım parçacıkları (`30 FPS` balanced / `60 FPS` high, `low` & `reduced-motion`'da temiz ilerleme çubuğu); YUKARI/AŞAĞI kilitleme anında 250ms şalter ışığı.
- **Teknik yaklaşım:** `FitilFuseCanvas.tsx` (`useCanvasLifecycle` + `AmbientParticlePool`, sıfır `Math.random(`); `FitilAvi.tsx` içine entegrasyon + `CharacterAvatar` satırları; `App.tsx` ODA 03 düzen sırası (`inviteCupCode` öncelik kuralı korunur).
- **Bağımlılıklar:** `TODO-VIS-002`.
- **Performans etkisi:** Düşük — tek hafif Canvas (`≤ 1.5ms/frame`, tur aktif değilken düşük kare hızında idle).
- **Kabul kriterleri:** `1440×900` ve `390×844` ekranlarda ODA 03 açıldığında YUKARI/AŞAĞI arena butonları scroll yapmadan görünür; `Tutarlılık Skor Panosu`nda `6/6` satırda kırık olmayan avatar görünür; `?cup=` davet bağlantısı Kupa akışını bozmaz; `pytest tests/test_tur1_rules.py tests/test_tur2_rules.py` `%100` geçer.
- **Test yöntemi:** `pytest` Fitil/Kupa testleri + Playwright ODA 03 masaüstü/mobil above-the-fold ve tur oynatma testi.

---

#### `TODO-VIS-008` — `LivePnL` Taktiksel Pozisyon Kartları, Mekanik Kill-Switch Kapak Şalteri & Mini Sparkline Nabzı ✅ TAMAMLANDI
- **Öncelik:** `P1`
- **Durum:** Tamamlandı (`src/frontend/utils/tickHistoryRing.ts`, `src/frontend/components/LivePnL.tsx`, `src/frontend/utils/sfx.ts`, `src/frontend/App.tsx`, `tests/test_visual_overhaul_sprint2_vis008.py`). Mevcut tek `binanceStreamHub.subscribeBookTicker` akışından beslenen `Float64Array(20)` sembol bazlı (`BTCUSDT`/`ETHUSDT`/`SOLUSDT`) dairesel tampon (`TickHistoryRing`, `<= 5 Hz` / `220ms` hız sınırlı, `React.memo` izole SVG `<PositionSparkline>` + kesikli giriş referans çizgisi + dürüst boş durum), sarı-siyah çizgili kayar emniyet kapaklı 900ms mekanik Kill-Switch (`hapticMedium`, `playKillSwitchSnap`, GPU `scaleX` dolum, `pointercancel`/`pointerleave`/`blur`/`document.hidden` + mobil sürükleme iptali) ve GPU `transform: scaleX()` likidasyon barı (`width` animasyonu sıfır, olay bazlı kritik vurgu, `0` `animate-pulse`, `0` sahte veri) uygulandı; `LivePnL` `React.lazy` bölünerek ana `index-*.js` gzip **`70.75 kB → 69.78 kB`** (`<= 72.00 kB`) düzeyine indi (`123/123` pytest).
- **İlgili oda:** ODA 01 — Yeraltı Borsa Masası
- **Mevcut durum:** Canlı `d_oda01_market_mid.png` ekran görüntüsünde `LivePnL` pozisyon kartları düz siyah dikdörtgenler, ince düz barlar ve sıradan kırmızı `BASILI TUT` butonundan oluşmaktadır; `LivePnL.tsx` içinde ham `requestAnimationFrame` vardır.
- **Tespit edilen eksiklik:** Pozisyonların likidasyona ne kadar yakın olduğu, fiyatın son saniyelerde ne yöne ivmelendiği ve "Zorla Kapat" patron müdahalesinin dramatik ağırlığı görsel olarak hissedilmiyor.
- **Hedef:** Her açık pozisyon kartını yüksek gerilimli bir "taktiksel kokpit kartı"na ve `BASILI TUT` eylemini fiziksel hisli bir mekanik **Kill-Switch** şalterine dönüştürmek.
- **Tasarım yaklaşımı:**
  1. Her kartta trader'ın canlı duygu `CharacterAvatar` portresi (likidasyona `<%25` kalınca `fear`/`tilt` ifadesi + kenar kızıl nabzı), son 20 gerçek fiyat tikinden çizilen **mini SVG fiyat sparkline'ı** (giriş çizgisi kesikli referansla), ve kalın ısı-geçişli **Likidasyon Mesafesi Barı** (`yeşil → kehribar → kızıl tehlike`).
  2. **Mekanik Kill-Switch Düğmesi:** Basılı tutulduğunda üstündeki çizgili sarı-siyah emniyet kapağı kayarak açılır, düğme içinde dolan kırmızı kıvılcım barı `%100`'e ulaşınca kısa titreşim (`hapticMedium`) + şalter kapanma sesi + kart çıkış animasyonu tetiklenir.
- **Animasyonlar:** Basılı tutma dolum halkası (`transform: scaleX` GPU), likidasyona `<%15` mesafede tek seferlik dikkat ışığı (`animate-pulse` YASAK!), kart kapanışında `AnimatePresence` sağa kayarak mühürlenme.
- **Teknik yaklaşım:** `LivePnL.tsx` güncellemesi + son 20 tiklik dairesel fiyat tamponu (`App.tsx` mevcut `ticks` akışından beslenir); mevcut ham `rAF` görünürlük korumalı zamanlayıcıya taşınır.
- **Bağımlılıklar:** `TODO-VIS-006`, `TODO-VIS-022`.
- **Performans etkisi:** İhmal edilebilir (kart başına tek hafif `<svg>` polyline, `< 0.3ms`).
- **Kabul kriterleri:** `LivePnL` içinde `0` `animate-pulse` ve `0` sahte veri; basılı tutma `≥ 900ms` kazara dokunmayı önler; mobilde dokunmatik `onPointerDown/Up/Cancel` kesintisiz çalışır.
- **Test yöntemi:** Playwright pozisyon kartı basılı-tut testi + mobil dokunma iptal testi + görsel inceleme.

---

#### `TODO-VIS-009` — `TraderRacetrackGauge` Adaptif Ölçek (%85 Ölü Alan Giderimi) & `TraderRadarChart` Etiket Çakışma Düzeltmesi ✅ TAMAMLANDI
- **Durum:** Tamamlandı (`TraderRacetrackGauge.tsx`, `TraderRadarChart.tsx`, `tests/test_visual_overhaul_sprint2_vis009.py`). `computeAdaptiveRacetrackScale` ile her pozitif özkaynak dağılımında liderin `%65–88` bandında konumlanması (canlı `$196` liderde `%12.2 → %78.4` genişlik kullanımı, `%87.8 → %21.6` sağ boşluk düşüşü), sağ kenar kesikli damalı bayrak (`Sonraki Hedef: $1,600+`), lider rüzgâr izi, podyum madalyaları ve `prefers-reduced-motion` uyumlu yaylı geçişler eklendi; `TraderRadarChart` `viewBox="0 0 500 320"` + açıya duyarlı `textAnchor` + `20px` güvenli tamponla 5/5 eksen etiketindeki çakışma (`5 → 0`) hem `Tümü` hem tekil trader odak modunda (260ms poligon morph + parıltı filtresiyle) masaüstü ve `390×844` mobilde sıfırlandı.
- **Öncelik:** `P1`
- **İlgili oda:** ODA 02 — Yeraltı Kahvehanesi
- **Mevcut durum:** Canlı `d_oda02_kahvehane_mid.png` ekran görüntüsü iki somut görsel kusuru kanıtlamaktadır: (1) `TraderRacetrackGauge` `$0 – $1,600` sabit lineer ölçekte olduğundan tüm 5 trader (`$88 – $190`) sol `%12`'ye sıkışmış, kartın sağ **`%85`'i tamamen boş siyah boşluk** kalmıştır; (2) `TraderRadarChart` beşgenindeki `Hayatta Kalma` etiketi grafiğin sol kenar çizgisiyle doğrudan üst üste binmektedir.
- **Tespit edilen eksiklik:** İki veri görselleştirmesi görsel olarak bozuk ve okunması zor görünmektedir.
- **Hedef:** Yarış pistinin tüm genişliğini dinamik rekabet alanına çevirmek ve radar grafiğindeki tüm 5 eksen etiketini `%0` çarpışmayla netleştirmek.
- **Tasarım yaklaşımı:**
  1. **Adaptif Yarış Pisti (`TraderRacetrackGauge`):** Ölçek üst sınırı `max(400, ceil(maxTraderEquity * 1.25))` dinamik pencereye (artı sağ uçta "Sonraki Hedef: $1,600" kesikli bayrak göstergesine) geçer; böylece lider her zaman pistin `%75–82`'sinde yarışır, ölü alan sıfırlanır. Her kulvarda ince ahşap/neon şerit zemini + 1./2./3. sıra rozeti + liderin önünde sıcak rüzgâr izi bulunur.
  2. **Temiz Radar Geometrisi (`TraderRadarChart`):** SVG `viewBox` yatay padding'i genişletilir, 5 köşe etiketi (`Kâr Faktörü`, `İsabet`, `Disiplin`, `Kaldıraç Kontrolü`, `Hayatta Kalma`) açıya göre `textAnchor` (`start`/`middle`/`end`) ve `radius + 26px` güvenli tamponla yerleştirilir; seçili trader poligonunda yumuşak dolgu parıltısı gösterilir.
- **Animasyonlar:** Pist sıralama ve pozisyon değişiminde Framer Motion yaylı `x` geçişi; radar trader seçimi değişiminde poligon noktalarının `260ms` yumuşak morph geçişi.
- **Teknik yaklaşım:** `TraderRacetrackGauge.tsx` ve `TraderRadarChart.tsx` güncellemeleri.
- **Bağımlılıklar:** Yok.
- **Performans etkisi:** İhmal edilebilir.
- **Kabul kriterleri:** `TraderRacetrackGauge`'da lider trader her gerçek bakiye dağılımında pist genişliğinin `%65–88` aralığında konumlanır; `TraderRadarChart` etiketlerinin hiçbiri poligon veya konteyner sınırıyla kesişmez (`0 px²` çakışma).
- **Test yöntemi:** Playwright SVG bounding-box çakışma kontrolü + ekran görüntüsü doğrulaması.

---

#### `TODO-VIS-010` — `LoanModal` Balmumu Mühür Damga Ritüeli (Wax-Seal Slam) & `DarkPatternAlerts` Portre/Baskı Yükseltmesi ✅ TAMAMLANDI
- **Durum:** Tamamlandı (`LoanModal.tsx`, `DarkPatternAlerts.tsx`, `sfx.ts`, `index.css`, `App.tsx`, `tests/test_visual_overhaul_sprint2_vis010.py`). 420ms balmumu mühür damga ritüeli (`senet-wax-seal.webp` + kırmızı/altın halka + `MÜHÜRLENDİ` + `playWaxSealStamp`), `120ms` `prefers-reduced-motion` onayı, senkron çift tıklama koruması, başarısız Supabase yazımında mühür/kapanış koruması, özel pirinç/kızıl `.tao-slider` sürgüleri ve `DarkPatternAlerts` canlı borçlu `CharacterAvatar` (`fear`/`tilt`) + `<60s` kritik kırmızı ateş baskı çubuğu + `AnimatePresence` geçişleri doğrulandı.
- **Öncelik:** `P1`
- **İlgili oda:** ODA 04 & Global Modal (`LoanModal`)
- **Mevcut durum:** `LoanModal.tsx:199–215` ve canlı `d_modal_loan.png` doğrulaması: (1) `MÜHÜRLE & İMZALAT` düğmesine basıldığında `onSubmit` ve `onClose` aynı milisaniyede çalışıyor, sıfır mühürleme animasyonu var, (2) faiz slider'ı varsayılan beyaz HTML track ile karanlık temayı bozuyor, (3) `DarkPatternAlerts.tsx` aktif senet kartlarında hiç `CharacterAvatar` ve vade ateş çubuğu yok.
- **Tespit edilen eksiklik:** TAO'nun en ikonik patron eylemi olan "tefeci senedi mühürleme" anı kuru bir form gönderimine indirgenmiş; acil tahsilat kartları görsel olarak düz.
- **Hedef:** Senet kesmeyi unutulmaz, dokunsal 420ms'lik bir **"Balmumu Mühür Damgalama Ritüeli"**ne çevirmek ve aktif tahsilat kartlarını karakter portreleriyle yüksek tansiyonlu hale getirmek.
- **Tasarım yaklaşımı:**
  1. **Özel Pirinç & Kızıl Sürgüler (`LoanModal`):** Tarayıcı varsayılan beyaz range track'leri kaldırılıp koyu ray + kehribar/kızıl dolgu barı + pirinç tutamaç (`index.css` `.tao-slider`) uygulanır.
  2. **420ms Mühür Damga Sekansı:** `MÜHÜRLE & İMZALAT` tıklandığında buton `stamping` fazına geçer: `senet-wax-seal.webp` `scale: 2.4, rotate: -18deg, opacity: 0 → scale: 1.0, rotate: 0deg, opacity: 1` (spring darbesi) ile senet kartının üstüne basılır, etrafında kırmızı/altın halka genişler, prosedürel tok damga sesi (`playWaxSealStamp`) + `hapticMedium` çalar, `"MÜHÜRLENDİ"` ışığı yanar ve `420ms` sonra modal yumuşakça kapanır (`reduced-motion`'da `120ms` temiz onay).
  3. **`DarkPatternAlerts` Yükseltmesi:** Her aktif/gecikmiş senet kartına borçlunun canlı duygu `CharacterAvatar` portresi (`fear`/`tilt`), üstte vade dolumunu gösteren canlı ateş baskı çubuğu ve kart giriş/çıkışında `AnimatePresence` eklenir.
- **Animasyonlar:** `framer-motion` damga darbe fiziği + GPU halka genişlemesi; vade `< 60sn` kaldığında çubuk kırmızıya döner.
- **Teknik yaklaşım:** `LoanModal.tsx`, `DarkPatternAlerts.tsx`, `index.css` (`.tao-slider`) ve `sfx.ts` (`playWaxSealStamp` prosedürel Web Audio darbe sesi).
- **Bağımlılıklar:** `TODO-VIS-015` (opsiyonel foley paketiyle senkron).
- **Performans etkisi:** İhmal edilebilir (yalnızca onay anında 420ms).
- **Kabul kriterleri:** `LoanModal` içinde beyaz tarayıcı range track'i kalmaz; damgalama sırasında çift tıklama koruması (`disabled`) aktiftir; Supabase borç kaydı eksiksiz oluşur; `DarkPatternAlerts` tüm kartlarında portre görünür.
- **Test yöntemi:** Playwright `LoanModal` aç→mühürle akışı + `DarkPatternAlerts` ekran görüntüsü ve `pytest tests/test_faz1.py`.

---

#### `TODO-VIS-011` — `CandleReplay` Tam-Genişlik Grafik, Olay Yeri Suç-Panosu Tepki Kartı & Fosfor VHS Katmanı ✅ TAMAMLANDI
- **Durum:** Tamamlandı (`CandleReplay.tsx`, `ReplayEvidenceCard.tsx`, `App.tsx`, `tests/test_visual_overhaul_sprint2_vis011.py`). `ResizeObserver` tabanlı tam genişlikli SVG mum grafiği (`paddingX = 16`, masaüstünde `%47.4 → %96.2` ve mobilde `%89.5` kaplama), olay mumlarında `600ms` kızıl/kehribar şok halkası (`prefers-reduced-motion` uyumlu), kırmızı suç-panosu ipiyle bağlı `ReplayEvidenceCard` (`CharacterAvatar` duygu portresi + gerçek PnL/tutar + olay özeti + tek tık sesli tepki), VHS CRT fosfor katmanı + gerçek zamanlı SMPTE `FRAME` sayacı ve `390×844` mobilde yatay kaydırılabilir tek satır çip şeridi (mum grafiği `svgTop: 766px → 370px`, ilk ekranda %100 görünür) doğrulandı; `evaluateReplayCandle` matematiği ve `test_tur3_replay.py` %100 korundu.
- **Öncelik:** `P1`
- **İlgili oda:** ODA 05 — Olay Yeri & Mum Tekrarı
- **Mevcut durum:** Canlı `d_oda05_replay_top.png` ve `m_oda05_replay_top.png` kanıtları: (1) SVG mum grafiğinin sol ve sağında ~%25'er boş siyah alan var, (2) oynatma imleci simülasyon/likidasyon olay mumundan geçerken grafikte genişleyen şok halkası veya olay mumuna bağlı karakter tepki kartı yok, (3) mobilde üst zaman/filtre kontrolleri çok yer kapladığından mum grafiği ilk ekranın dışında kalıyor.
- **Tespit edilen eksiklik:** "Olay Yeri Adli Laboratuvarı" teması yalnızca başlık metninde kalıyor; oynatma anında adli sahne gerilimi oluşmuyor.
- **Hedef:** Tam genişlikli, olay anında grafik üstü şok halkası + kırmızı suç-panosu ipiyle bağlı yüzen karakter dosyası açan, VHS fosfor atmosferli canlı bir adli tekrar masası oluşturmak.
- **Tasarım yaklaşımı:**
  1. SVG mum aralığı ve ölçek hesaplaması görünür tüm karelere göre tam genişliğe (`paddingX: 16px`) yayılır — sol/sağ %25 boşluk tamamen kalkar.
  2. Oynatma sırasında bir olay mumuna (`eventIdx`) gelindiğinde: (a) mum tepesinde 600ms genişleyen kızıl/amber SVG şok halkası, (b) olay mumuna ince kırmızı suç-panosu çizgisiyle bağlanan kompakt **`ReplayEvidenceCard`** (ilgili trader'ın `CharacterAvatar` duygu portresi, işlem PnL'i, sebep özeti ve tek tık sesli tepki düğmesi).
  3. Oynatma aktifken (`playing === true` & `quality !== "low"`) monitör kenarında çok hafif CRT fosfor vinyeti + üst zaman kodunda gerçek zamanlı VHS frame sayacı; mobilde `Gün Yeniden Oluşturma` kontrolleri yatay kaydırılabilir tek satır çip şeridine alınır.
- **Animasyonlar:** SVG `<circle>` darbe halkası (`600ms`), `ReplayEvidenceCard` `AnimatePresence` yaylı açılış (`220ms`), kaset tuşu tıklama foleyi.
- **Teknik yaklaşım:** `CandleReplay.tsx` güncellemesi (`evaluateReplayCandle` hesaplamasına dokunulmaz, `test_tur3_replay.py` %100 korunur).
- **Bağımlılıklar:** `TODO-VIS-003`.
- **Performans etkisi:** Düşük — tek SVG katmanı + olay anı kartı.
- **Kabul kriterleri:** Mumlar grafik genişliğinin `≥ %85`'ini doldurur; `< Olay` / `Olay >` tıklandığında şok halkası ve `ReplayEvidenceCard` senkron görünür; mobilde mum grafiği ilk ekranda görünür; `pytest tests/test_tur3_replay.py` `%100` geçer.
- **Test yöntemi:** `pytest tests/test_tur3_replay.py` + Playwright ODA 05 oynatma ve mobil above-the-fold testi.

---

#### `TODO-VIS-012` — `HeroGate` `1440×900` Tek-Ekran Uyumu & Zenginleştirilmiş Yağmur-Fener Atmosfer Sahnesi ✅ TAMAMLANDI
- **Durum:** Tamamlandı (`src/frontend/components/HeroGate.tsx`, `src/frontend/components/HeroAmbientCanvas.tsx`, `tests/test_visual_overhaul_sprint2_vis012.py`). `HeroGate.tsx` dikey ritmi sıkılaştırılarak `1440×900` masaüstünde `scrollHeight = 900 px` (önceki `947 px`'ten taşmasız tek ekrana) ve `1366×768` dizüstünde Efe Banner risk onayı + `KAHVEHANEYE GİR` butonu + güven şeridi dahil tüm kritik öğeler tek ekrana (`bottom ≤ 768 px`) sığdırıldı; `390×844` mobilde `overflowX = false` korundu. `HeroAmbientCanvas.tsx` içine mevcut `useCanvasLifecycle.startLoop` altyapısı üzerinden (yeni `rAF` veya manuel `IO` olmadan, `low` kalite kademesinde çizim atlayarak) yumuşak kenarlı üst fener ışık konisi ve seçili karaktere (`selo`, `mehmet`, `nuri`, `kemal`, `sevil`, `tefeci`) göre `400ms` yumuşak RGB ışık sıcaklığı geçişi eklendi; `HeroGate.tsx` içinde senkronize `duration-[400ms]` ortam ışık katmanı ile eşlendi. Mevcut AVIF/WebP `<picture>`, Efe Banner zorunlu onay kilidi ve `420ms` kapı dalışı korundu. Ana giriş paketi `index-*.js` **`72.00 kB`** bütçesi altında kaldı.

---

### BÖLÜM C — Global Motion Dili, Ses-Görsel Senkron & Etkileşim Katmanı (`P1`–`P2`)

#### `TODO-VIS-013` — Yönlü Mekânsal Oda Geçişleri, View Transitions Progressive Enhancement & Oda-Özel `TerminalSkeleton` ✅ TAMAMLANDI
- **Durum:** Tamamlandı (`utils/roomTransition.ts`, `components/RoomTransitionStage.tsx`, `components/TerminalSkeleton.tsx`, `components/BottomNav.tsx`, `index.css`, `App.tsx`, `tests/test_visual_overhaul_sprint2_vis013.py`). `ROOM_ORDER` indeks farkına bağlı yönlü oda geçişleri (`1 → 2` sağdan `+24px → 0`, `4 → 2` soldan `-24px → 0`, `210ms`), oda aksan renginde üst ışık süpürmesi (`ROOM_THEMES[next].accentHex`), destekleyen tarayıcılarda `document.startViewTransition` progressive enhancement (geçiş sonunda `viewTransitionName` otomatik temizlenir), desteklemeyen tarayıcılarda yönlü Framer Motion `AnimatePresence custom={direction}` yedeği, `prefers-reduced-motion: reduce` altında anlık geçiş + sabit shimmer, `BottomNav` yön senkronu & yaylı rozet vurgusu ve 5 odaya özel `CLS = 0` `.tao-shimmer` (`@layer components`) `TerminalSkeleton` varyantları (`market`/`traders`/`fitil`/`debts`/`replay` + `generic`) uygulandı; `index-*.js` gzip `70.72 kB` (`≤ 72 kB gz` bütçesi içinde), `0` `animate-pulse`, `0` `Math.random(`, `0` yeni npm bağımlılığı.
- **Öncelik:** `P1`
- **İlgili oda:** Global / Navigasyon & Yükleme
- **Mevcut durum:** `App.tsx:1732` 5 oda arasında hep aynı düz `opacity: 0, y: 8` geçişini kullanıyor; `TerminalSkeleton.tsx` (30 satır) her oda için aynı genel spinner + 2 gri çubuğu gösteriyor.
- **Tespit edilen eksiklik:** Odalar arasında mekânsal süreklilik (sağa/sola koridor geçişi hissi) yok; lazy yükleme anında marka kimliği bozuluyor.
- **Hedef:** Odalar arası geçişi bir yeraltı mekânının odaları arasında gezinme hissine kavuşturmak ve her odanın gerçek iskelet yapısını yansıtan yükleme ekranları sunmak.
- **Tasarım yaklaşımı:**
  1. **Yönlü Mekânsal Geçiş:** `ROOM_ORDER` indeks farkına (`nextIdx > prevIdx ? +1 : -1`) göre hafif yatay kayma (`x: ±24px`, `duration: 210ms`) + üst kenarda `ROOM_THEMES[next].accentHex` ince ışık süpürmesi; `document.startViewTransition` destekli tarayıcılarda (Chrome/Safari 18+/Firefox 144+) progressive enhancement olarak yerel geçiş sarmalayıcısı (reduced-motion'da anlık kesme).
  2. **5-Odalı `TerminalSkeleton`:** `variant="market" | "traders" | "fitil" | "debts" | "replay"` prop'u ile her odanın gerçek geometrisini (mum grafiği + yan radar / 2.5D oval masa / fitil barı / kasa kartları / VHS monitör) oda aksan rengiyle yansıtan `CLS = 0` iskeletler (`animate-pulse` YASAK — yalnızca temiz CSS shimmer taraması, `reduced-motion`'da sabit).
- **Animasyonlar:** Yönlü `AnimatePresence custom={direction}`, shimmer süpürmesi (`transform: translateX` GPU, `prefers-reduced-motion`'da kapalı).
- **Teknik yaklaşım:** `App.tsx` yön state'i (`prevTabRef`) + `TerminalSkeleton.tsx` genişletmesi + `index.css` `.tao-shimmer` keyframe'i.
- **Bağımlılıklar:** `TODO-VIS-001`.
- **Performans etkisi:** İhmal edilebilir (`CLS = 0`).
- **Kabul kriterleri:** `1 → 2` geçişi sağdan, `4 → 2` geçişi soldan akar; `TerminalSkeleton` 5 oda varyantının hepsini destekler; kod tabanında `0` `animate-pulse` kuralı korunur.
- **Test yöntemi:** Playwright 5-oda ileri/geri geçiş + `reduced-motion` + `pytest` `animate-pulse` yasağı kontrolü.

---

#### `TODO-VIS-014` — Framer Motion Tasarım Sistemi Yayılımı (`8/50 → 28+` Bileşen) & 3-Kademeli Dokunsal Oyun Buton Dili ✅ TAMAMLANDI
- **Durum:** Tamamlandı (`utils/motion.ts`, `index.css`, `AnimatedNumber.tsx`, `KpiBar.tsx`, `TerminalHeader.tsx`, `NotificationFeed.tsx`, `WantedLedgerCards.tsx`, `WeeklyLeagueBoard.tsx`, `KahvehaneSocialDeck.tsx`, `TraderDossierSheet.tsx`, `PatronCareerPanel.tsx`, `PlayerSeatDesk.tsx`, `TraderRoster.tsx`, `DebtLedger.tsx`, `MahalleKupasi.tsx`, `LiquidationShow.tsx`, `LivePnL.tsx`, `tests/test_visual_overhaul_sprint2_vis014.py`). `utils/motion.ts` içinde GPU-only (`transform`/`opacity`) preset'ler (`cardEnter`, `listItemEnter`, `tactileTap`, `tactileTapSubtle`, `panelReveal`, `edgeFlashAnimation`, `barScaleTransition`, `MAX_STAGGER_ITEMS = 6`) standartlaştırıldı; etkileşim ve canlı veri olaylarına dayalı yayılımla `LazyMotion` `m`/`AnimatePresence` kullanımı `15/53 → 29/53` bileşene çıkarıldı (`0` tam `motion` importu); `KpiBar` 4 ana metriğe `AnimatedNumber` + yalnızca gerçek değer değişiminde tetiklenen 320ms semantik üst kenar parlaması eklendi; `index.css` `@layer components` içinde 3 kademeli dokunsal oyun buton dili (`.tao-btn-primary`, `.tao-btn-danger`, `.tao-btn-ghost` — hover ışık süpürmesi ve `prefers-reduced-motion: reduce` devre dışı kurallarıyla) 51 canlı etkileşim düğmesine yayıldı; `index-*.js` gzip `71.82 kB` (`≤ 72 kB gz`), `0` yeni npm bağımlılığı.
- **Öncelik:** `P1`
- **İlgili oda:** Global / Tüm Kartlar, KPI, Bildirimler & Butonlar
- **Mevcut durum:** `framer-motion` yalnızca `8/50` bileşende kullanılıyor; `KpiBar`, `NotificationFeed`, `WantedLedgerCards`, `WeeklyLeagueBoard`, `KahvehaneSocialDeck`, `TraderDossierSheet` ve `PatronCareerPanel` tamamen statik DOM geçişli; buton stilleri dosyalar arasında dağınık.
- **Tespit edilen eksiklik:** Uygulamanın bazı kısımları canlı oyun hissi verirken büyük bölümü statik web panelleri gibi donuk duruyor.
- **Hedef:** Mevcut `utils/motion.ts` preset'lerini ve `LazyMotion` (`m`) altyapısını 28+ temel bileşene yayarak tüm uygulamada tutarlı, yüksek kaliteli (S-Tier GPU) bir oyun dokunma/hareket dili kurmak.
- **Tasarım yaklaşımı:**
  1. **`KpiBar` Canlı Sayaçlar:** Tüm 4 ana metrik `AnimatedNumber` ile akar; değer arttığında/düştüğünde 300ms ince üst kenar parlaması.
  2. **`NotificationFeed`, `WantedLedgerCards`, `WeeklyLeagueBoard`, `KahvehaneSocialDeck`:** Yeni olay/mesaj/kart girişinde hafif yaylı `m.div` girişi (maksimum 6 elemanlı kısa stagger, kaydırmayı kilitlemez).
  3. **3-Kademeli Oyun Buton Sınıfları (`index.css`):** `.tao-btn-primary` (pirinç/kehribar metalik bevel + hover ışık süpürmesi + `active:scale-[0.97]`), `.tao-btn-danger` (kızıl mühür vurgulu), `.tao-btn-ghost` (koyu cam terminal).
- **Animasyonlar:** Yalnızca S-Tier GPU özellikleri (`transform`, `opacity`); `MotionConfig reducedMotion="user"` tam uyumu.
- **Teknik yaklaşım:** `src/frontend/utils/motion.ts` preset'lerini (`cardEnter`, `listItemEnter`, `tactileTap`) standartlaştır; hedeflenen 20 bileşene `m` importu (`LazyMotion` `domAnimation` uyumlu — tam `motion` importu YASAK!) uygula.
- **Bağımlılıklar:** Yok.
- **Performans etkisi:** `0 kB` ek kütüphane (`framer-motion` zaten `vendor-motion` chunk'ında).
- **Kabul kriterleri:** En az 25 bileşen `m` primitiflerini kullanır; 0 tam `motion` importu (`LazyMotion` disiplini korunur); `INP ≤ 150ms`.
- **Test yöntemi:** Statik `framer-motion` import tarayıcısı + Playwright tıklama tepkiselliği & `reduced-motion` testi.

---

#### `TODO-VIS-015` — 5-Odalı Adaptif Prosedürel Ortam Sesi (`ambientAudio.ts` v2), Otomatik `-8dB` Konuşma Ducking & Diegetik Foley ✅ TAMAMLANDI
- **Durum:** Tamamlandı (`src/frontend/utils/ambientAudio.ts`, `src/frontend/utils/sfx.ts`, `src/frontend/App.tsx`, `src/frontend/components/FitilAvi.tsx`, `src/frontend/components/CandleReplay.tsx`, `src/frontend/components/AudioVisualSettingsSheet.tsx`, `scripts/check_bundle_budget.mjs`, `.github/workflows/ruthless-deploy.yml`, `tests/test_visual_overhaul_sprint2_vis015.py`). 5 oda için (`ODA 01` Sunucu & Veri, `ODA 02` İstanbul Yağmuru & Çay/Tavla, `ODA 03` Arena Gerilim Nabzı & 10sn Kıvılcım, `ODA 04` Ahşap Kasa & Duvar Saati, `ODA 05` Analog Teyp & Projektör) ayrı akustik profiller ve `setTargetAtTime` (`tau = 0.20s`, `600ms`) ile çıtırtısız çift-osilatörlü geçiş kuruldu; `voiceBus.subscribe` üzerinden konuşma anında ayrı `duckGain` düğümü `180ms` içinde `%40`'a (`-8dB`) iner, konuşma bitince `450ms` içinde geri yükselir (kullanıcı ses kaydırıcısından izole); `document.hidden` durumunda `AudioContext.suspend()` ve zamanlayıcı duraklatması uygulanır; varsayılan `OFF` tercihi, deterministik `mulberry32` PRNG ve `0` harici ses dosyası/`0` yeni npm bağımlılığı korundu. `ambientAudio.ts` ana giriş paketinden dinamik `import()` ile ayrı lazy chunk'a ayrıldı (`ambientAudio-*.js` `4.41 kB` gz, `index-*.js` **`71.73 kB` gz ≤ `72.00 kB` bütçe**) ve `scripts/check_bundle_budget.mjs` CI kapısına bağlandı. `sfx.ts` içindeki mevcut `playWaxSealStamp` (VIS-010) korunarak `playRoomTransition`, `playFuseSizzle` ve `playTapeClick` prosedürel foley fonksiyonları eklendi ve ilgili odalara bağlandı. Stüdyo çekmecesine aktif oda profili, `-8dB DUCKING` durumu ve canlı 5-bar akustik seviye göstergesi (`AnalyserNode` + deterministik yedek) eklendi.
- **Öncelik:** `P1`
- **İlgili oda:** Global / Tüm Odalar & Ses Sistemi
- **Mevcut durum:** `src/frontend/utils/ambientAudio.ts` 5 odanın tamamında tek sabit yağmur+110Hz uğultu döngüsü çalmaktadır; `voiceBus` bir AI karakteri konuşturduğunda ortam sesi kısılmıyor (ducking yok); oda geçişi, balmumu mühür, kaset tuşu ve fitil cızırtısı için özel prosedürel foley sesleri yok.
- **Tespit edilen eksiklik:** Kullanıcı odalar arasında geçtiğinde işitsel atmosfer hiç değişmiyor; konuşma anında ses netliği (mix ayrımı) düşebiliyor.
- **Hedef:** Sıfır MP3 indirmesiyle (100% Web Audio API sentezi) her odaya özgün bir akustik dünya kazandırmak ve AI sesler başladığında sinematik `-8dB` otomatik ducking sağlamak.
- **Tasarım yaklaşımı:** 5 Oda Akustik Profili (600ms çapraz geçişli):
  - **ODA 01 (Piyasa):** Düşük kontrollü sunucu uğultusu + çok hafif uzaktan veri tıkırtısı.
  - **ODA 02 (Kahvehane):** İstanbul gece yağmuru + sıcak alt uğultu + seyrek ince belli çay bardağı şıngırtısı + hafif tavla zarı tıkırtısı.
  - **ODA 03 (Fitil):** Düşük arena gerilim bas nabzı + aktif 10sn turda kıvılcım cızırtısı.
  - **ODA 04 (Senet):** Derin ahşap/kasa yankısı + dakik mekanik duvar saati tıkırtısı.
  - **ODA 05 (Tekrar):** Çok yumuşak analog teyp hışırtısı + projektör alt tonu.
  - **Otomatik Ducking:** `voiceBus.subscribe` `speaking === true` yayınladığında ortam gain'i `180ms` içinde `%40`'a (`-8dB`) iner; konuşma bitince `450ms` içinde geri yükselir.
- **Animasyonlar:** Stüdyo (`AudioVisualSettingsSheet`) içinde aktif oda ses profili adı ve canlı 5-bar mini akustik seviye göstergesi.
- **Teknik yaklaşım:** `ambientAudio.ts` içine `setRoom(room: NavTab)` + `voiceBus` ducking aboneliği (mevcut deterministik `mulberry32` PRNG korunur, sıfır `Math.random(`); `sfx.ts` içine `playRoomTransition`, `playWaxSealStamp`, `playFuseSizzle`, `playTapeClick` ekle; varsayılan başlangıç kapalı (`OFF`) kullanıcı tercihi korunur.
- **Bağımlılıklar:** Yok.
- **Performans etkisi:** `0 KB` ağ trafiği, `< %1` CPU; `document.hidden` olduğunda `AudioContext.suspend()` ile sıfır pil tüketimi.
- **Kabul kriterleri:** 5 oda değişiminde akustik filtre/katman farkı pürüzsüz (çıtırtısız `setTargetAtTime`) geçiş yapar; `voiceBus` aktifken gain hedefi düşer; `document.hidden`'da ses durur; `0` `Math.random(`.
- **Test yöntemi:** `ambientAudio` profil & ducking birim testi + Playwright Stüdyo ses açma/oda değişimi doğrulaması.

---

#### `TODO-VIS-016` — Birleşik `GameTooltip`, `ConfirmDialog` & `SceneStateCard` (Boş/Hata/Çevrimdışı) Sistemi
- **Öncelik:** `P2`
- **İlgili oda:** Global / Sistem Durumları & Erişilebilirlik
- **Durum:** ✅ **TAMAMLANDI** (`src/frontend/components/GameTooltip.tsx`, `src/frontend/components/ConfirmDialog.tsx`, `src/frontend/components/SceneStateCard.tsx`, `tests/test_visual_overhaul_sprint3_vis016.py`)
- **Uygulanan Sistem:**
  1. **`GameTooltip.tsx` (+ dokunmatik `GameTooltipInfo`):** Koyu cam + ince pirinç/oda-rengi kenarlık, `createPortal(..., document.body)` + viewport kenar sınırlandırması (`overflow-hidden` kartlarda sıfır kırpılma), `150ms` hover açılış gecikmesi, anında klavye `focus` açılışı, `Escape` / scroll kapatma, `120ms` GPU opacity+scale (`0.96 → 1`) animasyonu, `role="tooltip"` + `aria-describedby`. 11 bileşende 31 çağrı noktasına (`TerminalHeader`, `TraderRoster`, `ActiveSpeakerHud`, `CandleReplay`, `LiquidationShow`, `LiveCandlestickBoard`, `PlayerSeatDesk`, `LivePnL`, `LiveQuotesTicker`, `WantedLedgerCards`, `App`) bağlandı.
  2. **`ConfirmDialog.tsx`:** Mevcut `BottomSheet` tabanlı (`role="dialog"`, `aria-modal="true"`), tematik uyarı rozeti (`danger` / `amber` / `cyan`), güvenli başlangıç odağı (`Vazgeç` butonu) ve 3 katmanlı oyun butonlarıyla 3 geri alınamaz/yüksek etkili akışa bağlandı: 6. Koltuk (`PlayerSeatDesk`) bakiye sıfırlama, `MahalleKupasi` kupadan ayrılma ve `CandleReplay` açık simülasyon pozisyonu sıfırlama.
  3. **`SceneStateCard.tsx`:** `empty` (`/ui/empty-tea-glass.webp`), `offline` (`/ui/offline-lantern.webp`), `error` (`/ui/error-fuse.webp`) ve `loading` varyantları, `200ms` fade-in girişi, `compact` modu, opsiyonel aksiyon butonu ve `<LazyMotion>` dışında konumlanan `TerminalErrorBoundary` için `animated={false}` düz DOM yedeği. 7 bileşende (`TerminalErrorBoundary`, `ChartPrimitives`, `LivePnL`, `WantedLedgerCards`, `DebtLedger`, `MarketLiquidationMap`, `MahalleKupasi`) birleştirildi.
- **Performans & Bundle Etkisi:** `NotificationFeed` ve `LiveQuotesTicker` bileşenlerinin lazy-split'e taşınmasıyla birlikte ana bundle `69.78 kB → 69.50 kB gz` (**`-275 B`** net kazanç, `72.00 kB` bütçesi içinde); `ConfirmDialog` ayrı `1.02 kB gz` lazy chunk'ta; yeni npm paketi `0`.
- **Doğrulama:** `TAO_REQUIRE_RUNTIME_TESTS=1 pytest -v` (`129/129`, `0` skip — `test_visual_overhaul_sprint3_vis016.py` gerçek Chromium'da klavye odak `role="tooltip"` + `aria-describedby` + `Escape`, `150ms` hover gecikmesi, mobil `390×844` `GameTooltipInfo`, `PlayerSeatDesk` `ConfirmDialog` iptal/onay durum doğrulaması ve 4 `SceneStateCard` görselinin `naturalWidth > 0` yüklenmesini doğrular) + `npm run build` + `node scripts/check_bundle_budget.mjs` + `node scripts/visual_audit_smoke.mjs --out-dir qa-artifacts` (**PASS**).
- **Ayrı Erişilebilirlik Takip Notu (Faz 3'ü bloklamaz):** `BottomSheet.tsx` içine klavye `Tab` odak tuzağı (focus-trap) ve kapanışta tetikleyici elemana odak geri yükleme (focus restoration) iyileştirmesi ayrı küçük bir a11y takip görevi olarak kayıt altına alındı.

---

#### `TODO-VIS-017` — `TraderDossierSheet` "Canlı İstihbarat Dosyası" & `PlayerSeatDesk` 6. Koltuk Kamera Köprüsü
- **Öncelik:** `P2`
- **İlgili oda:** Global Dossier & ODA 02
- **Durum:** ✅ **TAMAMLANDI** (`src/frontend/utils/traderDnaMetrics.ts`, `src/frontend/components/TraderDossierSheet.tsx`, `src/frontend/components/IsometricKahvehaneCanvas.tsx`, `src/frontend/components/PlayerSeatDesk.tsx`, `src/frontend/App.tsx`, `tests/test_visual_overhaul_sprint3_vis017.py`)
- **Uygulanan Sistem:**
  1. **%100 Gerçek Veri Tabanlı Karakter DNA Ölçeği (`traderDnaMetrics.ts` + `TraderDossierSheet.tsx`):** Sabit/uydurma skor tablosu kullanmadan doğrudan canlı `TraderRow`, `PositionRow[]`, `DebtRow[]` ve `openPnl` alanlarından deterministik hesaplanan 3 görsel ölçek (**Risk İştahı**, **Disiplin**, **Tilt Direnci**), GPU-only `scaleX` `320ms` (`TAO_EASE_OUT`) dolum animasyonu, canlı kanıt alt satırı ve `<GameTooltipInfo>` formül açıklamaları.
  2. **Etkileşimli 5-İfade & AI Replik Galerisi + Ses Dalgası Parıltısı (`TraderDossierSheet.tsx`):** 128px portre altında 5 gerçek WebP ifade seçicisi (`Normal`, `Kârda`, `Korku`, `Tilt`, `Likide`); tıklanınca 128px portre anında ilgili ifadeye döner, `previewCharacterVoice` ile o ifadeye karşılık gelen gerçek Türkçe AI stüdyo klibi (`intro` / `big_profit` / `fear` / `debt_pressure` / `liquidation`) çalınır, ilgili gerçek replik metni yansıtılır ve `Canlıya Dön` ile anlık duruma dönülür. `voiceBus.subscribeAmplitude` üzerinden React re-render'sız doğrudan DOM ref güncellemesiyle konuşma anında dosya çerçevesinde ince altın ses dalgası parıltısı ve 5-bar mini ekolayzır çalışır.
  3. **6. Koltuk → Mevcut 2.5D Kamera & Altın Hoş Geldin Halkası Köprüsü (`IsometricKahvehaneCanvas.tsx` + `PlayerSeatDesk.tsx` + `App.tsx`):** İkinci bir kamera motoru veya ikinci bir `rAF` döngüsü açmadan doğrudan tek `useCanvasLifecycle` / `cameraRef` / `cinematicDirector.subscribeCues` hattı `"player"` hedefi (`geom.playerX/w`, `geom.playerY/h`, `1800ms`, `1.20x` zoom) ile genişletildi. `Masaya Otur ($1,000)` veya oturuluyken `Masada Gör` tıklandığında sahne görünümde değilse yumuşakça kadraja kaydırılır, tavan pirinç feneri 6. Koltuğa döner, dairesel genişleyen altın karşılama halkası + `HOŞ GELDİN` rozeti + `gold_spark` kıvılcımı oynar ve `1.8sn` sonunda genel kadraja döner (`prefers-reduced-motion: reduce` altında zoom `1.00` sabitlenir ve statik altın halka gösterilir).
- **Performans & Bundle Etkisi:** `TraderDossierSheet`, `PlayerSeatDesk` ve `IsometricKahvehaneCanvas` zaten lazy-split olduğundan ana giriş paketi **`69.72 kB` gz (`69,716 B` / `72,000 B` max, baseline'a göre `-60 B`)**, Hero ilk JS `236.74 kB gz`, yeni npm paketi `0`.
- **Doğrulama:** `TAO_REQUIRE_RUNTIME_TESTS=1 pytest -v` (**`132/132` PASSED**, `0` skip — `test_visual_overhaul_sprint3_vis017.py` gerçek Node DNA matematik testi + gerçek Chromium E2E Dossier DNA/5-ifade/ses-parıltısı + 6. Koltuk 1.8sn kamera odak/serbest bırakma + `reduced-motion` zoom kilidini doğrular) + `npm run build` + `node scripts/check_bundle_budget.mjs` + `node scripts/visual_audit_smoke.mjs --out-dir qa-artifacts` (**PASS**) + canlı Chromium ekran görüntüsü incelemesi.

---

### BÖLÜM D — Oda Derinleştirme, Grafik Motoru & QA Koruması (`P2`–`P3`)

#### `TODO-VIS-018` — `KahvehaneSocialDeck` Masa Üstü Düello Yansıması & `YeraltiKahvehaneMap` Canlı Bölge Köprüsü ✅ TAMAMLANDI
- **Öncelik:** `P2`
- **İlgili oda:** ODA 02 — Yeraltı Kahvehanesi
- **Mevcut durum:** `KahvehaneSocialDeck` içinde canlı `Senet Düellosu` açıldığında bu düello 2.5D Kahvehane masasında görsel olarak yansımıyor; `YeraltiKahvehaneMap`'in 4 bölge kartı (`masanin-ortasi`, `kasa-onu`, `pencere-kenari`, `cay-ocagi`) canlı yoğunluk parlaması ve masa kamerasına doğrudan köprü sunmuyor.
- **Tespit edilen eksiklik:** Sosyal düello ve bölge haritası 2.5D ana sahneden kopuk iki ayrı kutu gibi duruyor.
- **Hedef:** Aktif Senet Düellosunu doğrudan 2.5D masanın üstünde görselleştirmek ve bölge haritasını masanın etkileşimli navigatörüne çevirmek.
- **Tasarım yaklaşımı:** Aktif bir düello varken `IsometricKahvehaneCanvas` üst-merkezinde iki tarafın sembol/yön/kalan süre bilgisini gösteren kompakt parlak "MASA DÜELLOSU" kemeri çizilir; `YeraltiKahvehaneMap` kartlarında o bölgedeki aktif pozisyon/olay sayısına göre sıcak kenar ışığı yanar ve tıklanınca masada ilgili karaktere yumuşak kaydırma + kamera odağı tetiklenir.
- **Animasyonlar:** Bölge seçiminde `cinematicDirector` focus cue + düello geri sayımında son 10 saniye altın nabız.
- **Teknik yaklaşım:** `IsometricKahvehaneCanvas.tsx` opsiyonel `activeDuel` prop'u; `YeraltiKahvehaneMap.tsx` tıklama odak köprüsü; sıfır sahte veri.
- **Bağımlılıklar:** `TODO-VIS-004`, `TODO-VIS-014`.
- **Performans etkisi:** Çok düşük.
- **Kabul kriterleri:** Aktif düello yoksa masa temiz kalır; aktif düello varsa gerçek süre/sembol masada görünür; bölge tıklaması doğru koltuğa odaklar.
- **Test yöntemi:** Playwright ODA 02 bölge tıklama ve düello görsel doğrulama.
- **Durum:** ✅ **TAMAMLANDI** (`src/frontend/utils/senetDuelBridge.ts`, `src/frontend/utils/kahvehaneZonePulse.ts`, `src/frontend/components/IsometricKahvehaneCanvas.tsx`, `src/frontend/components/YeraltiKahvehaneMap.tsx`, `src/frontend/components/KahvehaneSocialDeck.tsx`, `src/frontend/App.tsx`, `tests/test_visual_overhaul_sprint3_vis018.py`)
- **Uygulanan Sistem:**
  1. **Gerçek Aktif Senet Düellosu → 2.5D Masa Üstü "MASA DÜELLOSU" Kemeri (`senetDuelBridge.ts` + `IsometricKahvehaneCanvas.tsx`):** Mevcut TEK Supabase Realtime `senet_duels` aboneliği (`KahvehaneSocialDeck` içindeki `subscribeSenetDuels`) yeniden kullanılarak, yalnızca `status === "ACTIVE"` ve `ends_at` değeri henüz geçmemiş **tek** düello (en yakın biten kazanır) saf/deterministik `selectActiveStageDuel` + `buildDuelStageBanner` ile masaya aktarılır. Canvas üst-merkezinde kompakt pirinç kenarlı kemer gerçek `symbol`, `stake_pts`, iki taraf `nickname`/`LONG-SHORT` yönü, canlı `entry_price` farkı (`+1.000%`) ve `ends_at` farkından türetilen gerçek geri sayımı gösterir. Düello yoksa, `OPEN`/`SETTLED`/`CANCELLED` ise veya süre dolduysa **hiçbir şey çizilmez** (masa tamamen temiz).
  2. **Son 10 Saniye Altın Nabız (banner + masa kenarı):** `DUEL_GOLDEN_PULSE_WINDOW_SEC = 10` altında banner altın kenar parıltısıyla nabız atar (giriş animasyonundan ayrı iç katman; opacity yanıp sönmez), canvas içinde tabla kenarına altın mühür halkası + gerçek geri sayımdan türeyen ilerleme yayı (`progress01`) eklenir ve drawer'a `SON 10 SANİYE · MASA NABZI` etiketi düşer. `prefers-reduced-motion: reduce` altında nabız atmadan statik altın halde kalır.
  3. **Bölge Haritası → 2.5D Kamera Navigatörü (`kahvehaneZonePulse.ts` + `YeraltiKahvehaneMap.tsx`):** 4 bölge kartı (`kaldirac_masasi`, `tefeci_masasi`, `likidasyon_cukuru`, `cay_ocagi`) gerçek açık pozisyon / vadesi geçen borç / son 120sn likidasyon / net açık PNL / maksimum kaldıraç telemetrisinden hesaplanan `intensity01` ile sıcak kenar ışığı (`inset` + dış `box-shadow`) ve yoğunluk çubuğu kazanır. Bölge başlığı tıklanınca `pickZoneFocusTarget` deterministik olarak en hareketli sakini seçer, mevcut `cinematicDirector` `focus_seat` cue'su ile 2.5D kamera o karakterin koltuğuna odaklanır ve sahne kadraja kaydırılır. Boş bölge butonu `disabled`'dır — **sahte odak üretilmez**.
  4. **Tek Kamera/Veri Hattı Disiplini (`KahvehaneSocialDeck.tsx` + `App.tsx`):** Yeni kanal, yeni `rAF` döngüsü veya ikinci kamera motoru yok. `KahvehaneSocialDeck` yalnızca `onActiveDuelChange` ile düelloyu `App`'e taşır (deck kapanınca `null` ile masa temizlenir), `App` tek `scrollKahvehaneStageIntoView` köprüsünü hem bölge haritasına hem sosyal desteye verir, aktif düello satırına `Masada İzle` aksiyonu eklenir.
- **Performans & Bundle Etkisi:** Ana giriş paketi **`69.79 kB` gz (`69,787 B` / `72,000 B` max)**, `IsometricKahvehaneCanvas` `16.50 kB` gz, `KahvehaneSocialDeck` `6.50 kB` gz, `YeraltiKahvehaneMap` `4.95 kB` gz lazy chunk'larında; yeni npm paketi `0`, canvas içinde ikinci render döngüsü `0`, düello yokken ek DOM `0`.
- **QA Kapısı Kararlılık Notu:** İlk CI koşusunda (`97706c9`) kodla ilgisi olmayan iki ölçüm flake'i görüldü (`desktop/market` HUD örtüşmesi `12496px^2` ve SwiftShader runner'ın o an 22/35.6 FPS'e düşmesi; aynı commit'in yeniden denemesinde `52–60 FPS` ile **success**). `scripts/visual_audit_runner.py` içine **eşik değişikliği olmadan** yalnızca ölçüm kararlılığı eklendi: HUD/header dikdörtgenleri ölçüm öncesi ardışık karelerde sabitlenene kadar beklenir (`LAYOUT_SETTLE_JS`) ve yazılım render'ında (SwiftShader) 45 FPS altındaki ilk medyan bir kez yeniden örneklenir (`_measure_fps`, atılan değer `resampledFrom` olarak rapora yazılır). `docs/qa/visual_baseline.json` bütçeleri **değiştirilmedi**.
- **Doğrulama:** `TAO_REQUIRE_RUNTIME_TESTS=1 pytest -v` (**`135/135` PASSED**, `0` skip — `test_visual_overhaul_sprint3_vis018.py` gerçek Node deterministik seçim/geri sayım/bölge yoğunluğu matematiği + gerçek Chromium E2E temiz masa/düello kemeri/altın nabız/temizlenme/bölge→koltuk kamera köprüsü ve `reduced-motion` kontrolünü doğrular) + `npm run build` + `node scripts/check_bundle_budget.mjs` + `node scripts/visual_audit_smoke.mjs --out-dir qa-artifacts` (**PASS**) + canlı Chromium ekran görüntüsü incelemesi (`qa-artifacts/vis018_clean_table_no_duel.png`, `vis018_duel_banner_final_desktop.png`, `vis018_duel_banner_live_desktop.png`, `vis018_duel_banner_final_mobile.png`, `vis018_zone_cards_desktop.png`, `vis018_zone_cards_mobile.png`, `vis018_zone_focus_camera.png`).

---

#### `TODO-VIS-019` — `DebtNetworkGraph` Canlı Bileşik Faiz Akışı & `PatronCareerPanel` Rütbe Terfi Sinematiği ✅ TAMAMLANDI
- **Öncelik:** `P2`
- **İlgili oda:** ODA 04 — Tefeci Masası & Senet Kasası
- **Mevcut durum:** `DebtNetworkGraph` borç bağlantılarını statik çizgilerle gösteriyor; `PatronCareerPanel`'de rütbe atlandığında (Çırak → Kahveci → Tefeci → Kasa Reisi) özel bir görsel terfi kutlaması yok ve `MÜHÜRLÜ PNG KARNE` düğmesi indirmeden önce kart önizlemesi sunmuyor.
- **Tespit edilen eksiklik:** İlerleme ve borç akışı durağan görünüyor; patron kariyeri oyuncuya "level-up" hazzı vermiyor.
- **Hedef:** Borç ağında faizin Tefeci kasasına akışını görselleştirmek ve patron rütbe terfilerini prestijli bir oyun anına çevirmek.
- **Tasarım yaklaşımı:**
  1. `DebtNetworkGraph` SVG kenarlarında gecikmiş borçlardan Tefeci merkez düğümüne doğru akan kesikli altın/kızıl bileşik faiz akış çizgileri (`stroke-dashoffset` CSS animasyonu, `reduced-motion`'da sabit) + seçilen düğüm için yan/alt baskı kartı.
  2. `PatronCareerPanel`'de rütbe değiştiğinde `2.6sn`'lik kapatılabilir altın mühürlü **"RÜTBE TERFİ"** rozet darbesi + karne düğmesi yanında mini mühürlü karne önizleme ikonu.
- **Animasyonlar:** GPU-dostu SVG `stroke-dashoffset`, terfi anında `framer-motion` rozet yaylı girişi.
- **Teknik yaklaşım:** `DebtNetworkGraph.tsx`, `PatronCareerPanel.tsx` (`prevRankRef` karşılaştırması, sıfır sahte XP).
- **Bağımlılıklar:** `TODO-VIS-005`, `TODO-VIS-014`.
- **Performans etkisi:** Çok düşük.
- **Kabul kriterleri:** Aktif borçlarda faiz akışı doğru yönde görünür; `reduced-motion`'da akış durur; rütbe terfi ekranı mobilde taşmaz ve kapanabilir.
- **Test yöntemi:** Playwright ODA 04 Çekmece 2 & 3 testi + `reduced-motion` kontrolü.

- **Durum:** ✅ **TAMAMLANDI** (`src/frontend/utils/debtInterestFlow.ts`, `src/frontend/components/DebtNetworkGraph.tsx`, `src/frontend/components/PatronCareerPanel.tsx`, `tests/test_visual_overhaul_sprint3_vis019.py`)
- **Uygulanan Sistem:**
  1. **Gerçek Faiz Motorundan Türeyen Akış (`debtInterestFlow.ts` + `DebtNetworkGraph.tsx`):** Yeni bir faiz hattı **kurulmadı**; her düğüm için mevcut `computeDebtEndurance` (`src/frontend/utils/debtEndurance.ts`, `src/backend/tur2_engine.py`'nin birebir aynası) gerçek `DebtEnduranceSnapshot` üretir ve yeni `computeDebtInterestFlow` **yalnızca sunum** dönüşümü yapar (`burnRatePerMin`, `pressurePct`, `isOverdue` → `dashDurationSec`, `intensity01`, `dashPattern`, renk, tier). Akış süresi sabit kodlanmadı: eski hardcoded `1.6s`/`2.8s` parçacık süreleri kaldırıldı, süre `2.4 / (0.55 + burnPctPerMin/3 + pressurePct/90 + gecikme 1.15)` formülüyle gerçek burn rate'ten türetilip `0.45–2.40sn` aralığına sıkıştırılıyor; gecikmiş borç kızıl `#ef4444`, yüksek baskı turuncu, normal amber kesikli çizgiyle Tefeci merkezine (`cx=360, cy=165`) akar.
  2. **GPU-Dostu SVG `stroke-dashoffset` + `prefers-reduced-motion` Kilidi:** Kesikli kenar `<animate attributeName="stroke-dashoffset">` ile desen periyodunun iki katı kadar kaydırılıyor (yalnızca SMIL, ek `rAF` döngüsü `0`), ek koşan altın parçacık aynı gerçek süreyle senkron. `prefers-reduced-motion: reduce` altında `<animate>` ve parçacık **hiç render edilmez** — akış statik kesikli geometriye düşer (`data-flow-reduced-motion="true"`, doğrulandı: `animates=0`, `dash="9 6"`).
  3. **Seçili Düğüm Baskı Kartı (`debt-pressure-card`):** Komut şeridinin altında gerçek `Burn / dk`, `Kalan borç`, `Gecikme`/`Vadeye kalan` (`formatDurationCompact`), `Akış hızı (sn)`, `getEnduranceBadgeStyle` ile gerçek dayanıklılık rozeti (`KRİTİK GECİKME` vb.) ve baskı ölçeri gösterilir; senetsiz düğümde dürüst boş durum basılır (**sahte faiz yok**). Değerler 5 saniyelik canlı saatle (`hasOpenDebt` varken) tazelenir; açık senet yokken interval hiç kurulmaz.
  4. **`PatronCareerPanel` Rütbe Terfi Ritüeli + Karne Önizlemesi:** `prevRankIdRef` ile yalnızca **gerçek rütbe kimliği değiştiğinde** (`resolvePatronRank(career.xp)` eşik aşımı) 2.6sn'lik (`PATRON_PROMOTION_BADGE_MS = 2600`), elle kapatılabilir, altın balmumu mühürlü **"RÜTBE TERFİ"** rozeti yaylı (`stiffness 300 / damping 24`) girişle iner; eski rütbe adı `PATRON_RANKS`'ten okunur, ilerleme çubuğu geri sayar, süre bitince otomatik kalkar. Rozet sağ-alt köşeye `transformOrigin: bottom right` ile sabitlendiği için yay taşması ekran dışına taşmaz ve indir/önizleme butonlarını örtmez. `MÜHÜRLÜ PNG KARNE` yanına eklenen `Önizleme` düğmesi, indirilen PNG ile **birebir aynı gerçek** prop'ları (nickname, rütbe, XP, kasa, fitil, 6. koltuk, BTC) mühürlü mini kartta gösterir.
- **Performans & Bundle Etkisi:** Ana giriş paketi **`69.79 kB` gz (`69,788 B` / `72,000 B` max, baseline'a göre `+12 B`)**; `DebtNetworkGraph` `5.03 kB` gz ve `PatronCareerPanel` `3.39 kB` gz zaten lazy-split chunk'larda kaldığı için ana paket şişmedi. Yeni npm paketi `0`, yeni `rAF` döngüsü `0`, açık senet yokken interval `0`, ek Canvas `0`.
- **Bakım Düzeltmeleri (reviewer notları, aynı sprintte kapatıldı):** (a) `DebtNetworkGraph` artık `interest_rate` / `compounding_period_s` null-eksik geldiğinde **varsayılan oran uydurmuyor** (`rateUsable` kapısı): akış gizlenir, baskı kartı "Faiz parametreleri eksik: akış ve baskı UYDURULMAZ" dürüst durumunu basar (`data-rate-usable="false"`); (b) terfi rozeti yalnızca rütbe **yükseldiğinde** iner (`nextIndex <= previousIndex` koruması) — gerçek rütbe düşüşünde "RÜTBE TERFİ" asla tetiklenmez. İkisi de gerçek Chromium testiyle kanıtlandı.
- **QA Kapısı Ölçüm Notu (reviewer düzeltmesi):** Önceki `_measure_fps` yazılım render'ında ikinci ölçüm daha yüksekse onu seçiyordu; bu **istatistiksel olarak iyimserdi**. `scripts/visual_audit_runner.py` artık iki geçişin örneklerini **havuzlayıp medyanını** alıyor (`aggregation: "median-of-pooled-samples"`, her iki geçişin medyanı raporda `firstPassMedian` / `secondPassMedian` olarak duruyor) — eşikler ve `docs/qa/visual_baseline.json` yine **değiştirilmedi**.
- **Doğrulama:** `TAO_REQUIRE_RUNTIME_TESTS=1 pytest -v` (**`138/138` PASSED**, `0` skip — `test_visual_overhaul_sprint3_vis019.py` gerçek Node deterministik faiz testi (motor burn rate'i birebir; `%8 → %16` faizde akış hızlanır, gecikmiş borç en hızlı, borçsuz düğümde `idle/0`) + gerçek Chromium E2E (gerçek Tailwind CSS ile: `debt-flow-edge-selo` `tier=overdue`/`$38.40/dk`/`dash 9 6`, düşük faizli senet daha yavaş, senetsiz düğümde animasyon `0`, baskı kartı gerçek değerleri, senetsiz düğümde dürüst boş durum, ilk açılışta rozet **yok**, gerçek terfi `cirak → kasa_sorumlusu`, 1.2sn'de hâlâ görünür + otomatik kalkış, elle kapatma, önizleme gerçek değerleri, `reduced-motion`'da `animates=0`, mobil `390×844`'te yatay taşma `0` ve rozetin karne butonlarını örtmemesi) + `npm run build` + `node scripts/check_bundle_budget.mjs` + `node scripts/visual_audit_smoke.mjs --out-dir qa-artifacts` (**PASS**, ODA 04 masaüstü yükseklik `1890px ≤ 2600px`) + canlı Chromium ekran görüntüsü incelemesi (`qa-artifacts/vis019_interest_flow_desktop.png`, `vis019_pressure_card_overdue.png`, `vis019_pressure_card_clean.png`, `vis019_promotion_badge_desktop.png`, `vis019_karne_preview_desktop.png`, `vis019_promotion_mobile.png`, `vis019_reduced_motion_static_flow.png`).

---

#### `TODO-VIS-020` — `OrderbookDepthVisualizer` & `LiquidationRadarVisualizer` "Neon Savaş Odası" Telemetri Katmanı ✅ TAMAMLANDI
- **Öncelik:** `P2`
- **İlgili oda:** ODA 01 — Yeraltı Borsa Masası
- **Mevcut durum:** İki Canvas görselleştirici gerçek Binance `depth20` ve `!forceOrder@arr` verilerini sağlam çiziyor, ancak sahte duvar (spoofing) kırılımında anlık görsel tarama, likidasyon kümesi vuruşunda dairesel sonar dalgası ve mobil dokunmatik fiyat inceleme (touch-scrub) ipucu bulunmuyor.
- **Tespit edilen eksiklik:** Yüksek kaliteli gerçek piyasa olayları Canvas üzerinde dramatik görsel geri bildirim üretmiyor.
- **Hedef:** Emir defteri ve likidasyon radarını dokunmaya ve gerçek piyasa şoklarına tepki veren canlı bir "yeraltı savaş odası sonarı"na dönüştürmek.
- **Tasarım yaklaşımı:** `OrderbookDepthVisualizer`'da duvar dengesizliği `|OBI| >= 0.65` eşiğini geçtiğinde baskın tarafta 600ms neon enerji süpürmesi; `LiquidationRadarVisualizer`'da yeni `$50K+` gerçek likidasyon düştüğünde vuruş noktasından yayılan 800ms dairesel sonar dalgası; mobilde parmak sürüklemeyle fiyat/derinlik etiketi okuma.
- **Animasyonlar:** Mevcut `useCanvasLifecycle` tek döngüsü içinde sıfır ekstra DOM/timer ile çizilir (`low` modda kapalı).
- **Teknik yaklaşım:** `OrderbookDepthVisualizer.tsx` ve `LiquidationRadarVisualizer.tsx` Canvas çizim genişletmesi.
- **Bağımlılıklar:** `TODO-VIS-006`, `TODO-VIS-022`.
- **Performans etkisi:** İhmal edilebilir (mevcut Canvas döngüsü içinde `≤ 0.4ms`).
- **Kabul kriterleri:** `useCanvasLifecycle` off-screen pause ve DPR tavanı bozulmaz; mobilde touch-scrub yatay sayfa kaydırmasını bozmaz (`overflowX = false`).
- **Test yöntemi:** Playwright ODA 01 Canvas render & mobil dokunma testi + FPS ölçümü.

- **Durum:** ✅ **TAMAMLANDI** (`src/frontend/utils/battleRoomTelemetry.ts`, `src/frontend/utils/wallLifecycle.ts`, `src/frontend/components/OrderbookDepthVisualizer.tsx`, `src/frontend/components/LiquidationRadarVisualizer.tsx`, `tests/test_visual_overhaul_sprint3_vis020.py`)
- **Uygulanan Sistem:**
  1. **Saf Efekt Karar Katmanı (`battleRoomTelemetry.ts`):** Yeni WS/REST/polling hattı **yok**; yalnızca "gerçek veri hangi anda görsel efekt hak ediyor" kararı. `detectObiSweepCrossing` süpürmeyi **sadece** |OBI| ≥ `0.65` eşiği YENİ aşıldığında üretir (ilk karede asla, baskın tarafta kalmaya devam ederken tekrar etmez, `balanced → taraf` ve `bid ↔ ask` geçişleri geçerli), `selectFreshSonarPunches` sonar dalgasını **sadece** `timestampMs > watermark` + `≥ $50K` + `≤ 5 sn` tazelik koşulunda üretir ve **ilk gözlemde watermark kurup hiç vuruş üretmez** — geçmiş likidasyonlar asla yeniden oynatılmaz. `Math.random()` / sabit süre / `Math.pow` sıfır.
  2. **`OrderbookDepthVisualizer` Neon OBI Süpürmesi:** Gerçek `binanceStreamHub.subscribeDepth` (`depth20@500ms`) karesinden hesaplanan OBI eşiği geçince baskın tarafta `600 ms` neon enerji bandı + öncü kenar, **aynı** `useCanvasLifecycle` döngüsünde çizilir (ek `rAF`/`setInterval` yok). Süpürme süresi dolunca efekt ve telemetri temizlenir (`data-obi-sweep="none"`); `prefers-reduced-motion` veya `quality === "low"` altında animasyon yerine **statik neon kenar** (`data-obi-sweep-mode="static"`).
  3. **Touch-Scrub Fiyat/Derinlik İncelemesi:** Canvas üzerinde parmak/fare sürüklemesi, **aynı gerçek kümülatif derinlik noktalarından** fiyat + kademe miktarı + kümülatif derinlik okur (kesikli çapraz + altın etiket balonu, `data-scrub-price` / `data-scrub-cum` / `data-scrub-side`). `touch-action: pan-y` sayesinde dikey sayfa kaydırması korunur; doküman yatay taşma üretmez (`overflowX = false`, mobil 390×844'te doğrulandı). Yeni veri hattı yok.
  4. **`LiquidationRadarVisualizer` Dairesel Sonar Dalgası:** Gerçek `!forceOrder@arr` olayından türeyen vuruş noktasından yayılan `800 ms` çift halkalı sonar dalgası; dalga gücü gerçek `notionalUsdt` büyüklüğünden (`sonarIntensity01`, 50K → 0.45, 1M+ → 1) gelir, aynı anda en fazla 3 dalga, süre bitince kaybolur. `prefers-reduced-motion` altında animasyonsuz sabit nişan halkası (`data-sonar-mode="static"`). Radar başlığına canlı "SONAR: yalnızca YENİ ≥ $50K gerçek likidasyon" göstergesi eklendi.
- **Bakım Düzeltmeleri (reviewer bulguları — `ad0dd18` sonrası aynı sprintte kapatıldı):**
  1. **Sembol değişiminde OBI kontaminasyonu:** `prevObiRef` artık `{ symbol, obi }` taşır; `symbol` değişim `useEffect`'i `prevObiRef`/`sweepRef`'i sıfırlar, `wallTrackerRef`'i `emptyWallTracker()` ile yeniler ve canvas'taki `data-obi-sweep*` alanlarını temizler. Yeni sembolün ilk karesi **referans karesidir** — `BTCUSDT +0.80 → ETHUSDT −0.70` geçişinde sahte `ask` süpürmesi üretilmez (gerçek Chromium testiyle kanıtlandı), aynı sembol içinde `dengeli → baskın` geçişi tespiti çalışmaya devam eder.
  2. **Sahte `SPOOF` etiketi:** Karar, `prev.maxBidQty` ↔ `maxBid.qty` karşılaştırmasından **fiyat seviyesi yaşam döngüsüne** taşındı (yeni saf modül `src/frontend/utils/wallLifecycle.ts`: `advanceWallTracker`, `emptyWallTracker`, `isSpoofEvent`, `wallWasConsumed`; `WALL_SHARE_MIN_PCT=22`, `WALL_GROWTH_RATIO=0.45`, `WALL_PULL_RATIO=0.35`, `WALL_SPOOF_MAX_LIFETIME_MS=12_000`, `WALL_MIN_FRAMES_FOR_SPOOF=2`). En büyük emir başka seviyeye kaydığında **hiçbir `ÇEKİLDİ`/`SPOOF` olayı üretilmez**; `ÇEKİLDİ / SPOOF` yalnızca (a) **aynı** fiyat seviyesi geçerliyken miktar zirvenin `%35`'inin altına çöktüğünde, (b) duvar en az `2` karede görüldüğünde, (c) payı `≥ %22` olduğunda ve (d) ömrü `≤ 12 sn` olduğunda basılır. Seviye **tamamen** kaybolduğunda "geri çekildi" ile "gerçekleşti/tükendi" ayırt edilemediği için yalnızca `ÇEKİLDİ` (`evidence="consumed" | "insufficient"`) yazılır. `spoofSide`/`spoofIndex`/`maxBidQty`/`maxAskQty` tamamen kaldırıldı; vurgulama tam fiyat eşleşmesiyle (`sameLevelPrice`, `1e-9` bağıl tolerans) yapılır ve uyarı `SPOOF_ALERT_TTL_MS = 15_000` ile kendiliğinden söner.
  3. **Gelecek zaman damgalı sonar:** `selectFreshSonarPunches` artık `timestampMs > nowMs` olan olayı **reddeder** ve watermark'ı da geleceğe taşımaz (bozuk bir gelecek damga tüm sonar hattını susturamaz). Eski test `Date.now() + 100` uydurarak hatayı yeşil bırakıyordu; testler **gerçek zaman sıralamasıyla** yeniden yazıldı (geçmiş ⇒ yeni vuruş, gelecek ⇒ red + sonraki gerçek likidasyon hâlâ vurur).
- **Performans & Bundle Etkisi:** Ana giriş paketi **`69.82 kB` gz (`69,815 B` / `72,000 B` max)**; `OrderbookDepthVisualizer` `6.50 kB` gz ve `LiquidationRadarVisualizer` `3.54 kB` gz mevcut lazy chunk'larında kaldı (ana paket `+0 B`). Yeni npm paketi `0`, yeni `rAF` döngüsü `0`, yeni `setInterval` `0`, yeni WS aboneliği `0`, yeni veri hattı `0`; `wallLifecycle.ts` tamamen saf (içinde `Date.now(` / `Math.random(` yok — statik test bunu zorlar).`
- **Doğrulama:** `TAO_REQUIRE_RUNTIME_TESTS=1 pytest -v` (**`142/142` PASSED**, `0` skip — `test_visual_overhaul_sprint3_vis020.py` dört test: (i) statik sözleşmeler, (ii) Node deterministik sonar matematiği (geçmiş/gelecek zaman sıralaması dahil), (iii) Node deterministik **duvar yaşam döngüsü** testi (yer değiştiren en büyük emir ⇒ spoof yok; aynı seviyede çökme ⇒ kanıtlı `ÇEKİLDİ / SPOOF`; seviye tamamen kayboldu ⇒ yalnızca `ÇEKİLDİ`; tek karelik duvar ve `>12 sn` duvar ⇒ spoof değil; aynı seviyede büyüme ⇒ `BÜYÜDÜ`; `1e-9` toleransı ⇒ yeni duvar sanılmıyor), (iv) gerçek Chromium E2E). Yeni E2E adımları: sembol değişiminde sahte süpürme yok + aynı sembolde geçiş çalışıyor; `3000` seviyesinde duvar oluşumu ⇒ `OLUŞTU`, en büyük emir `2997`'ye kayınca spoof **yok**, aynı seviyede `600 → 40` çöküşte `data-wall-event="ÇEKİLDİ / SPOOF"` + `evidence="pull"`, seviye tamamen kaybolunca `data-wall-event="ÇEKİLDİ"` + `evidence="consumed"`. E2E ayrıca (bileşenin **gerçek** `subscribeDepth` aboneliğine gerçek şekilli `depth20` kareleri iter (ağ trafiği yok, `WebSocket` no-op) ve şunları kanıtlar: açılışta 30 sn önceki `$200K` olay **sonar üretmez**; `$20K` yeni olay dalga üretmez; yeni `$120K` olay `sonarPunchCount=1` / `sonarMode=sweep`; `800 ms` sonra tekrar `0`; OBI dengeli→`+0.72` geçişinde `obiSweep="bid"` / `intensity=0.200` / `600 ms`, süpürme bittikten sonra baskın tarafta kalmak **tekrar tetiklemez**, dengeli→ask geçişi `"ask"` üretir; sürükleme gerçek fiyat/kümülatif derinlik okur (`touch-action: pan-y`), bırakınca `scrubActive=false`; `reduced-motion` altında hem süpürme hem sonar `mode="static"`; mobil `390×844`'te `overflowX=false`) + `npm run build` + `node scripts/check_bundle_budget.mjs` + `node scripts/visual_audit_smoke.mjs --out-dir qa-artifacts` (**PASS**, ODA 01 mobil grafik %100 görünür, ODA 04 `1890px ≤ 2600px`) + canlı Chromium ekran görüntüsü incelemesi (`qa-artifacts/vis020_neon_obi_sweep.png`, `vis020_touch_scrub_readout.png`, `vis020_sonar_wave.png`, `vis020_war_room_desktop.png`, `vis020_war_room_mobile.png`).

---

#### `TODO-VIS-021` — `LiquidationShow` Canlı Borsa Nabız Şeridi & `MahalleKupasi` Sıralama Değişim Hareketi ⏸️ BEKLEMEDE (öncelik: kimlik sistemi)

> **Durum notu (27 Kasım 2026):** Ürün önceliği değişti — kullanıcı ilerlemesinin gerçek hesaba
> bağlanması (`AUTH-001`…) bu maddeden önce ele alınıyor. Ayrıntı ve sıradaki adımlar:
> [`docs/AUTH_TODO.md`](./AUTH_TODO.md). `AUTH-001` (Supabase Auth + Google OAuth + e-posta Magic
> Link, misafir girişi korunarak) **tamamlandı**; `VIS-021` bu hattın ardından yeniden ele alınacak.
- **Öncelik:** `P2`
- **İlgili oda:** ODA 03 — Fitil Arenası & Mahalle Kupası
- **Mevcut durum:** Canlı `d_oda03_fitil_mid.png` ekran görüntüsünde `LiquidationShow` gerçek `$10K+` olay gelene kadar tek satır sönük `bekleniyor...` metni gösteriyor; `MahalleKupasi` liderlik satırlarında sıra değişiminde `layout` hareketi yok.
- **Tespit edilen eksiklik:** Gerçek piyasa sakinken ODA 03'ün alt bölümü "bozuk veya boş" hissi veriyor; kupa rekabeti statik liste gibi görünüyor.
- **Hedef:** `LiquidationShow`'u sakinken bile canlı bağlantı nabzı ve son taranan sembol telemetrisi gösteren aktif bir tarayıcıya çevirmek; kupa sıralamasını canlı geçişli hale getirmek.
- **Tasarım yaklaşımı:** `LiquidationShow`'da olay yokken gerçek WebSocket dinleme durumunu (`!forceOrder@arr CANLI · Dinlenen Semboller: BTC/ETH/SOL` + oturum taranan akış sayacı — sıfır sahte likidasyon!) gösteren ince neon osiloskop şeridi; olay düştüğünde `$10K / $100K / $1M+` kademeli darbe kartı; `MahalleKupasi` liderlik satırlarında Framer Motion `layout="position"` kayması ve #1 sıraya geçende 1.2sn altın taç parıltısı.
- **Animasyonlar:** `AnimatePresence` + `layout="position"`, ham `rAF` temizliği (`useCanvasLifecycle` uyumu).
- **Teknik yaklaşım:** `LiquidationShow.tsx` ve `MahalleKupasi.tsx` güncellemeleri.
- **Bağımlılıklar:** `TODO-VIS-007`, `TODO-VIS-022`.
- **Performans etkisi:** Pozitif (`LiquidationShow`'daki korumasız ham `rAF` kaldırılır).
- **Kabul kriterleri:** Sıfır sahte likidasyon; gerçek `!forceOrder@arr` kademe rozetleri eksiksiz; `pytest tests/test_tur2_rules.py` geçer.
- **Test yöntemi:** `pytest` + Playwright ODA 03 görsel doğrulaması.

---

#### `TODO-VIS-022` — Tam `useCanvasLifecycle` & `rAF` Standardizasyonu + Responsive AVIF/WebP `<picture>` Optimizasyonu ✅ TAMAMLANDI
- **Durum:** Tamamlandı (`src/frontend/utils/useCanvasLifecycle.ts`, `src/frontend/components/HeroAmbientCanvas.tsx`, `src/frontend/components/AtmosphereBackdrop.tsx`, `src/frontend/components/FitilFuseCanvas.tsx`, `src/frontend/components/IsometricKahvehaneCanvas.tsx`, `src/frontend/components/LiquidationRadarVisualizer.tsx`, `src/frontend/components/OrderbookDepthVisualizer.tsx`, `src/frontend/components/AnimatedNumber.tsx`, `src/frontend/components/AudioVisualSettingsSheet.tsx`, `src/frontend/components/LiquidationShow.tsx`, `src/frontend/components/LivePnL.tsx`, `src/frontend/utils/voiceOrchestrator.ts`, `src/frontend/components/HeroGate.tsx`, `src/frontend/components/CandleReplay.tsx`, `src/frontend/components/LoanModal.tsx`, `public/scenes/*.avif`, `tests/test_visual_overhaul_sprint2_vis022.py`). `useCanvasLifecycle` içine olay-güdümlü `startLoop` (`IntersectionObserver` + `visibilitychange` anlık `cancelAnimationFrame` ve geri dönüşte temiz devam) eklendi; tüm 6 Canvas bileşenindeki (`HeroAmbientCanvas`, `AtmosphereBackdrop`, `FitilFuseCanvas`, `IsometricKahvehaneCanvas`, `LiquidationRadarVisualizer`, `OrderbookDepthVisualizer`) ham `requestAnimationFrame` döngüleri tamamen `useCanvasLifecycle.startLoop`'a devredildi (`0` manuel `IntersectionObserver`, `0` ham Canvas `rAF`). Kalan tüm `rAF` noktaları (`AnimatedNumber`, `AudioVisualSettingsSheet` FPS + 5-bar, `LiquidationShow`, `LivePnL` basılı tutma iptali, `voiceOrchestrator` dudak senkronu) `document.hidden` + `visibilitychange` + `cancelAnimationFrame` korumasıyla donatıldı (Chromium doğrulamasında `document.hidden === true` iken `0` aktif `rAF` çağrısı). En büyük 3 sahne görseli (`replay-archive-bg`, `senet-desk-texture`, `hero-kahvehane-bg`) için masaüstü ve mobil toplam 6 AVIF varyantı üretildi (`SSIM ≥ 0.963`, masaüstü `-%48.0` / `-176.2 KiB`, toplam 6 dosya `-%45.0` / `-225.4 KiB`) ve `HeroGate`, `AtmosphereBackdrop`, `CandleReplay` ve `LoanModal` içinde WebP yedekli `<picture>` olarak bağlandı. `DarkPatternAlerts` ve `WhaleCinematicBanner` lazy-split ile ana giriş paketi `index-*.js` **`69.94 kB` gz ≤ `72.00 kB`** bütçesi altına çekildi.

---

#### `TODO-VIS-023` — `AudioVisualSettingsSheet` (Stüdyo) Kalite Kademesi Matrisi & Canlı Görsel Efekt Önizleyici
- **Öncelik:** `P3`
- **İlgili oda:** Global / Stüdyo & Erişilebilirlik Ayarları
- **Mevcut durum:** `AudioVisualSettingsSheet.tsx` `high / balanced / low` kalite düğmelerini ve canlı FPS ölçerini sunuyor, ancak her kademenin gerçekte hangi görsel katmanları (DPR, hedef FPS, parçacık bütçesi, oda atmosfer shader'ı, 2.5D kamera zoom) etkilediği kullanıcıya şeffaf gösterilmiyor.
- **Tespit edilen eksiklik:** Düşük performanslı mobil kullanıcılar veya yüksek güçlü masaüstü oyuncuları kalite modları arasındaki farkı görsel olarak hissedip anlık test edemiyor.
- **Hedef:** Stüdyoyu AAA oyunlardaki gibi net bir "Grafik, Ses & Erişilebilirlik Kontrol Merkezi"ne dönüştürmek.
- **Tasarım yaklaşımı:** Seçili `QualityTier` altında 4 kompakt teknik etiket (`DPR Tavanı`, `Hedef FPS`, `Parçacık Bütçesi`, `Oda Shader/Parallax`), `prefers-reduced-motion` aktifse otomatik bilgilendirme rozeti, aktif oda ses profili göstergesi (`ODA 0X Akustik`) ve tek tık **"Sinematik Darbe Önizle"** test düğmesi (`cinematicDirector` test cue'su).
- **Animasyonlar:** Kademe değişiminde `layoutId` seçili çerçeve kayması.
- **Teknik yaklaşım:** `AudioVisualSettingsSheet.tsx` güncellemesi (`cinematicDirector` ve `ambientAudio` mevcut getter'larından doğrudan beslenir).
- **Bağımlılıklar:** `TODO-VIS-003`, `TODO-VIS-015`.
- **Performans etkisi:** İhmal edilebilir (Stüdyo `React.lazy` ile yalnızca açıldığında yüklenir).
- **Kabul kriterleri:** 3 kalite kademesi gerçek değerlerini doğru gösterir; `Sinematik Darbe Önizle` butonu `low`/`reduced-motion`'da ekran sarsıntısı üretmez; mobilde `overflowX = false`.
- **Test yöntemi:** Playwright Stüdyo açılış + kalite geçişi + `reduced-motion` doğrulaması.

---

#### `TODO-VIS-024` — Otomatik Görsel Kalite, Sıfır-Çakışma, Scroll-Bütçesi & FPS Regresyon Test Süiti — ✅ **TAMAMLANDI**
- **Öncelik:** `P1`
- **İlgili oda:** Global / QA & Sürekli Doğrulama
- **Durum:** ✅ **TAMAMLANDI** (`docs/qa/visual_baseline.json`, `tests/test_visual_overhaul_qa.py`, `scripts/visual_audit_runner.py`, `scripts/visual_audit_smoke.mjs`, `.github/workflows/ruthless-deploy.yml`)
- **Kurulan QA Kapısı:**
  - **Statik QA (`tests/test_visual_overhaul_qa.py`):** Yorum satırları temizlenmiş AST/kaynak taramasıyla `public/` içindeki 123 dosyanın tamamında sıfır kullanılmayan dosya ve sıfır kırık referans, sıfır yürütülebilir `Math.random(`, sıfır yeni `animate-pulse`, sıfır tam `motion` importu (`LazyMotion + domMax`), `App.tsx` `>= 29` `React.lazy` bölünmesi, 6 canvas bileşeninde `useCanvasLifecycle.startLoop`, görünürlük korumalı `rAF` ve kilitli npm bağımlılıkları denetlenir.
  - **Playwright Canlı/Preview Görsel & Performans Kapısı (`scripts/visual_audit_smoke.mjs` + `scripts/visual_audit_runner.py`):** Gerçek `dist/` build'i `vite preview` üzerinde ayağa kaldırır; `scripts/check_bundle_budget.mjs` (`69.78 kB / 72.00 kB gz`), HeroGate ilk JS transferi (`779.18 kB` ham / `236.75 kB` gz, 5 chunk, `vendor-charts` sızıntısı 0), 5 oda × Desktop (`1440×900`) + Mobil Emülasyon (`390×844`, fiziksel cihaz yerine Chromium mobil emülasyon) + `prefers-reduced-motion: reduce`, konsol/sayfa hatası (`0`), kırık `<img>` (`0`), yatay taşma (`0`), gerçek bounding-box görünürlük & örtüşme denetimi, oda geçiş gecikmeleri (cold/warm ms) ve sabit `600ms warmup / 3×1000ms median` FPS taramasını çalıştırır; `docs/qa/visual_baseline.json` ile kıyaslayıp `qa_report.json`, `qa_baseline_diff.json` ve 14 ekran görüntüsünü CI artifact olarak saklar.
  - **CI Blokajı (`.github/workflows/ruthless-deploy.yml`):** `quant-verify-and-build` içinde `TAO_REQUIRE_RUNTIME_TESTS=1` ile çalışır; Playwright/Chromium eksikse veya herhangi bir kapı başarısız olursa sessizce atlamadan kırılır ve `deploy-render-vercel` işini engeller.
  - **Kayıtlı Mevcut Baseline Bulguları (üretim kodu değiştirilmeden tavanla kilitlendi):** (1) `src/frontend/utils/debtEndurance.ts:109` içinde eski sürümlerden kalan 1 adet `animate-pulse` (`target: 0`, yeni ekleme yasak); (2) Mobil `390×844` ODA 01'de ses aktifken `ActiveSpeakerHud` (`bottom-[72px]`) mum grafiği alt kenarına 2px dokunuyor (`528 px²` genişletilmiş / `164 px²` küçültülmüş; sessizken, Desktop 5/5'te ve Mobil ODA 02–05'te `0 px²`; `target: 0`).
  - **Üretim Bundle Etkisi:** **`0 B`** (`index-DekoqNZs.js` `69.78 kB gz`, yeni npm paketi `0`).
  - **2 Aralık 2026 — Mobil ODA 05 HUD rezervi (yeni bulgu + düzeltme):** Sayfa sonuna kaydırıldığında (`390×844`) replay odasının son kartı `bottom=748px`'de bitiyor, konuşan `ActiveSpeakerHud` (`bottom-[72px]`, `722..772px`) kartın alt `26px`'ini örtüyordu → **`9.333 px²`** gerçek içerik örtüşmesi (kapının ölçtüğü `speakerHudOverlapPx2` bunu görmüyordu çünkü ölçüm anında tefeci selamlaması bitmiş oluyor ve HUD DOM'da yok). Kök `pb-24` payı yalnız alt nav'ı (`63px`) hesaplıyordu. Düzeltme: `RoomReplay` sonuna mobil-only `aria-hidden` rezerv (`h-[88px] sm:hidden`, `data-testid="replay-hud-reserve"`); son kart artık `640px`'de bitiyor, HUD bandına **`0 px²`** temas. Test: `tests/test_vis024_hud_reserve.py` (3). Kapı: **PASS** (`58.86 kB / 72.00 kB` gz, mobil replay `60.9` FPS, warm `1.071,5 ms`). Not: eski kayıtlarda geçen "replay 244 px²" ölçümü güncel `main`'de üremiyor — ölçülen gerçek değer yukarıdaki `9.333 px²`.

- **Test yöntemi:** `npm run build` + `node scripts/check_bundle_budget.mjs` + `TAO_REQUIRE_RUNTIME_TESTS=1 pytest -v` (`127/127`, `0` skip) + `node scripts/visual_audit_smoke.mjs --out-dir qa-artifacts` + GitHub Actions CI.

---

## 9.1 Sprint 1 Tamamlama & Ölçülmüş Kapı Kanıtları (`TODO-VIS-001` → `002` → `006` → `005` → `003`)

Her görev sıkı sıralı olarak uygulanmış; `npm run build`, `pytest`, Playwright (`1440×900` + `390×844` × 5 oda) telemetrisi ve ekran görüntüsü doğrulamasından geçmeden sonraki göreve geçilmemiştir.

| Sıra | TODO ID | Durum | Öncesi (`d85b861` Baseline) | Sonrası (`Sprint 1` Doğrulandı) | Delta / Kanıt |
| --- | --- | --- | --- | --- | --- |
| 1 | `TODO-VIS-001` | ✅ **DONE** | Ana `index` `441.22 kB` (`126.46 kB gz`); HeroGate ilk JS `1,150.4 kB` (`vendor-charts` dahil); mobil felt `82.5 KB` | Ana `index` **`215.65 kB` (`66.61 kB gz`)**; HeroGate ilk JS **`750.4 kB`** (sıfır `vendor-charts`); mobil felt **`25.2 KB` (`200`)** | **`-47.3%` gz ana chunk**, **`-400.0 kB (-34.8%)` ilk yükleme JS**, `0` kullanılmayan `public/` dosyası, 29 `React.lazy` chunk + dinamik `fireConfetti` |
| 2 | `TODO-VIS-002` | ✅ **DONE** | Desktop `headerH 123px`, ODA 01 HUD örtüşmesi `30,779 px²`; Mobil `headerH 178px`, ODA 02 HUD örtüşmesi `26,299 px²` | Desktop `headerH` **`60px`** (`-51%`), ODA 01/02 örtüşmesi **`0 px²`**; Mobil `headerH` **`86px`** (`-52%`), ODA 02 `mainCanvasTop 465 → 311px`, örtüşme **`0 px²`** | Desktop tek satır header (`Stüdyo` kırpılmasız), `ActiveSpeakerHud` sağ-alt + açılır/küçültülür pill, girişte `window.scrollTo(0, 0)` |
| 3 | `TODO-VIS-006` | ✅ **DONE** | ODA 01 `dup1mCount: 2`; Desktop `scrollH 4,402px`; Mobil `mainCanvasTop 891px` (`0%` görünür), `scrollH 9,478px` | ODA 01 `dup1mCount` **`1`**; Desktop `scrollH` **`1,801px` (`-59.1%`)**; Mobil `mainCanvasTop` **`456px` (`100%` görünür, `0 px²` örtüşme)**, `scrollH` **`3,725px` (`-60.7%`)** | Tek komuta çubuğu (`hideExternalSelector`), sağ rayda sekmeli Likidasyon/Sim Duvarları + 3 sekmeli modüler Piyasa Deck'i (`Emir Akışı / Pozisyonlar / Radar`) |
| 4 | `TODO-VIS-005` | ✅ **DONE** | ODA 04 Desktop `scrollH 9,976px`, Mobil `scrollH 8,043px`; `DebtLedger` 120+ satır sayfasız ve avatarsız | ODA 04 Desktop `scrollH` **`1,761px` (`-82.3%`)** (Çekmece 3 121 kayıtla `2,481px`), Mobil `scrollH` **`3,685px` (`-54.2%`)**; tüm 3 çekmece `390px`'de tek satırda görünür | 3-Çekmeceli Kasa (`Arananlar / Kariyer / Defter`) + Kızıl Kasa KPI şeridi + 20 satır sayfalı & portreli `DebtLedger` |
| 5 | `TODO-VIS-003` | ✅ **DONE** | `AtmosphereBackdrop` efektif görünürlük ~%6–7; ODA 01/03/04/05 sıfır ortam ışık/parçacık katmanı | Kalibre edilmiş 5-oda perdeleri + `RoomAmbientCanvas` (`useCanvasLifecycle`, 24 FPS, 1x DPR, `0` `Math.random(`) | Desktop'ta `1` sabit ambient canvas, mobilde (`<768px`) `0`, `prefers-reduced-motion: reduce` altında **`0`**, `low` kalitede **`0`**; balina paniği reaktif |

---

## 10. Teknik Bağımlılık Grafiği & Tahmini Uygulama Fazları

```text
[Faz 1 — Temel Mimari & Ekran Alanı Kurtarma (P0)]
  TODO-VIS-001 (Lazy Split & Mobil Asset) ──┬──► TODO-VIS-004 (2.5D Kahvehane İç Mekân) ──► TODO-VIS-017, 018
                                            ├──► TODO-VIS-005 (ODA 04 3-Çekmeceli Kasa) ──► TODO-VIS-019
                                            └──► TODO-VIS-013 (Mekânsal Geçiş & Skeleton)
  TODO-VIS-002 (Mobil HUD & Çakışmasız Ses) ──┬──► TODO-VIS-006 (ODA 01 Komuta Masası) ──► TODO-VIS-008, 020
                                              └──► TODO-VIS-007 (ODA 03 Arena & Kıvılcım) ──► TODO-VIS-021
  TODO-VIS-003 (Oda Atmosferi & GLSL/2D)   ──┬──► TODO-VIS-011 (ODA 05 Replay & VHS)
                                             └──► TODO-VIS-023 (Stüdyo Kalite Matrisi)

[Faz 2 — Oda Derinliği, Motion & Ses Senkronu (P1)]
  TODO-VIS-008, 009, 010, 011, 012, 014, 015 ──► TODO-VIS-024 (Otomatik Görsel QA Kapısı)

[Faz 3 — Sosyal Köprüler, Telemetri & Medya Optimizasyonu (P2–P3)]
  TODO-VIS-016, 017, 018, 019, 020, 021, 022, 023 ──► Final Production Visual Sign-Off
```

### Önerilen 4 Sprintlik Uygulama Sırası

| Sprint | Kapsanan TODO'lar | Ana Teslimat & Beklenen Görsel Sıçrama |
| --- | --- | --- |
| **Sprint 1 — Temel Alan, Hız & Çakışmasızlık (`P0`)** | `TODO-VIS-001`, `002`, `003`, `005`, `006` | Ana JS chunk `126 → ≤70 kB gz`; mobil `457px` üst yığın `≤136px`; `ActiveSpeakerHud` sıfır örtme; ODA 04 `9,926 → ≤2,200px`; ODA 01 tek kontrol barı; 5 odada canlı atmosfer derinliği. |
| **Sprint 2 — Amiral Gemisi Sahne & Ritüeller (`P0–P1`)** | `TODO-VIS-004`, `007`, `010`, `012` | 2.5D Kahvehane gerçek iç mekân + çarpışmasız etiketler; ODA 03 Fitil Arenası ilk ekranda + kıvılcım Canvas'ı; `LoanModal` 420ms balmumu mühür damgası; `HeroGate` `1440×900` tam ekran uyumu. |
| **Sprint 3 — Motion Dili, Replay & 5-Oda Ses (`P1`)** | `TODO-VIS-008`, `009`, `011`, `013`, `014`, `015`, `024` | `LivePnL` mekanik Kill-Switch; adaptif yarış pisti + temiz radar; `CandleReplay` suç-panosu kartı + tam genişlik; yönlü oda geçişleri; 28+ bileşende Framer Motion; 5-odalı `ambientAudio` + `-8dB` ducking; otomatik QA kapısı. |
| **Sprint 4 — Sosyal Köprü, Medya AVIF & Cilalama (`P2–P3`)** | `TODO-VIS-016`, `017`, `018`, `019`, `020`, `021`, `022`, `023` | `GameTooltip`/`ConfirmDialog`/`SceneStateCard`; Dossier DNA + 6. Koltuk kamera köprüsü; masa üstü düello; borç faiz akışı; neon radar sonarı; AVIF `<picture>` & tam `rAF` standardizasyonu; Stüdyo kalite matrisi. |

### 10.2 Sprint 2 Görev Telemetrisi (`TODO-VIS-004`)

| Metrik | Önce (`b89bc9f`) | Sonra (`TODO-VIS-004`) | Durum |
| --- | --- | --- | --- |
| Masaüstü (`1440×900`) Çakışan Metin Etiketi | `2+` (`$0.3K`, kenar taşmaları) | **`0`** (`11/11` görünür kapsül) | PASS |
| Mobil (`390×844`) Çakışan Metin Etiketi | `6` (kasa, çipler, risk etiketleri üst üste) | **`0`** (`6/6` görünür, `x: 6..358` tam sınır içi) | PASS |
| AABB Birim Testi (`334px` → `1390px`, 6 senaryo) | Yok | **`0` çakışma, `0` taşma** (`tests/test_visual_overhaul_sprint2_vis004.py`) | PASS |
| 5 Koltuk Fiziksel Eşyalar & Arka Duvar | Yok (boş ızgara + kopuk daireler) | Offscreen lambri duvar, 2 yağmurlu İstanbul penceresi, canlı `BTC/ETH/SOL` Döviz Panosu, hacimsel pirinç fener, 5 ceviz koltuk, 5 ince belli çay+buhar, merkez kasa+defter | PASS |
| Zoom Altında Tıklama Hit-Test (Tefeci + Selo + Mehmet) | `3/3` | **`3/3`** (`Desktop`, `Mobile`, `reduced-motion`) | PASS |
| Mobil FPS (`390×844`) / Konsol & Sayfa Hatası | `58 FPS` / `0` | **`41–59 FPS`** (`≥ 28 FPS`) / **`0`** | PASS |
| `pytest -q` / `npm run build` (`index` gz) | `81 passed` / `66.60 kB gz` | **`84 passed`** / **`66.62 kB gz`** (`0` yeni npm bağımlılığı) | PASS |

### 10.3 Sprint 2 Görev Telemetrisi (`TODO-VIS-007`)

| Metrik | Önce (`1996def`) | Sonra (`TODO-VIS-007`) | Durum |
| --- | --- | --- | --- |
| Masaüstü (`1440×900`) `YUKARI / AŞAĞI` Buton Konumu | `top: 949px`, `bottom: 1005px` (ekran dışı) | **`top: 682px`, `bottom: 738px`** (`162px` fold üstü pay!) | PASS |
| Mobil (`390×844`) `YUKARI / AŞAĞI` Buton Konumu | `top: 2490px`, `bottom: 2546px` (ekran dışı; `darkPatternDesk` balina itmesi + açık Kupa formu) | **`top: 640px`, `bottom: 690px`** (`BottomNav` üstü, scroll'suz tam görünür!) | PASS |
| ODA 03 Sayfa Yüksekliği (`1440×900` / `390×844`) | `1,670px` / `3,442px` | **`1,406px`** / **`1,531px`** (`-%55.5` mobil küçülme) | PASS |
| Canlı Kıvılcımlı Fitil Canvas (`FitilFuseCanvas.tsx`) | Yok (`0` Canvas) | **Var** (`1326×70` masaüstü, `316×58` mobil; `useCanvasLifecycle` + `AmbientParticlePool` + gerçek `bookTicker` enerji dalgası + son 3 sn kritik aşırı ısınma + 250ms kilitleme ışığı) | PASS |
| `Tutarlılık Skor Panosu` Portreleri | `0/6` (yalnızca metin) | **`6/6` yüklü avatar** (`5` canlı duygu `CharacterAvatar` + oyuncu `6. KOLTUK` portresi, `0` kırık görsel) | PASS |
| `MahalleKupasi` Kompakt Şerit & `?cup=TEST7X` Akışı | Daima açık tam form (`~410px`) | Varsayılan kompakt tek satır altın şerit / çekmece; **`?cup=TEST7X` otomatik `"Kodla Katıl"` açık + kod ön-dolu (`inviteFlowPass: true`)** | PASS |
| `prefers-reduced-motion: reduce` / Mobil FPS | Above-fold: `false` / `60 FPS` | Above-fold: **`true`**, statik yüksek-kontrast fitil / **`61 FPS`** (`0` yatay taşma, `0` konsol/sayfa hatası) | PASS |
| `pytest -q` / `npm run build` (`index` gz) | `84 passed` / `66.62 kB gz` | **`90 passed`** (`test_tur1_rules.py`, `test_tur2_rules.py`, `test_visual_overhaul_sprint2_vis007.py` %100) / **`66.63 kB gz`** (`0` yeni npm bağımlılığı) | PASS |

---

## 11. Değişmez Repo Kuralları & Regresyon Koruma Kalkanı

Bu TODO listesindeki her görev uygulanırken aşağıdaki repo değişmezleri **kesin kırmızı çizgidir**:
1. **Sıfır Sahte / Mock Veri:** Hiçbir oda, lig, likidasyon akışı veya grafikte sahte bot satırı, sahte likidasyon veya sahte fiyat üretilmez.
2. **Sıfır Çalıştırılabilir `Math.random(`:** Tüm parçacık, kıvılcım, yağmur ve ses gürültüsü sentezleri deterministik PRNG (`mulberry32` / `AmbientParticlePool`) ile çalışır.
3. **Sıfır `animate-pulse`:** Tüm görsel vurgular olay-tetikli `framer-motion` veya tek seferlik/kontrollü GPU geçişleriyle yapılır.
4. **React Hook Disiplini (`App.tsx`):** `<HeroGate` erken dönüşünden sonra hiçbir React hook'u tanımlanmaz (React Error #310 koruması).
5. **Ücretsiz Türkçe AI Ses Kuralı:** Ücretli TTS API anahtarı zorunluluğu eklenmez; `tefeci-tts` v2 + statik MP3 + Web Audio prosedürel foley mimarisi korunur.
6. **Türkçe Arayüz & Sıfır Hata:** Tüm yeni kopyalar doğal İstanbul sokak/finans Türkçesiyle yazılır; üretimde `0` konsol hatası, `0` sayfa hatası, `0` mobil yatay taşma (`overflowX`) ve `100%` pytest geçişi zorunludur.
