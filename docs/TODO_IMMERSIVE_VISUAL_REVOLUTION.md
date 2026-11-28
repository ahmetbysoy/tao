# TAO — IMMERSIVE VISUAL REVOLUTION & AI VOICE
## Kapsamlı Görsel Dönüşüm, Animasyon Motoru ve Yapay Zekâ Seslendirme TODO Analizi (V2 — Derin Kod Denetimi)

**Repository:** `https://github.com/ahmetbysoy/tao`  
**Denetlenen Branch / Commit:** `main` (`5f76a04`, 2026-11-28)  
**Denetim Kapsamı:** 66 frontend TypeScript/React dosyası (`src/frontend/`), `src/frontend/index.css`, `public/` (46 WebP + 20 MP3), `supabase/functions/tefeci-worker/`, `src/backend/`, `tests/` (41 pytest), `package.json`, `vite.config.ts`, `vercel.json` ve canlı Playwright E2E ekran görüntüleri.  
**Çalışma Sınırı:** Bu belge salt **inceleme ve planlama** çıktısıdır; uygulama kodu değiştirilmemiş, yeni paket kurulmamış, mevcut çalışan özellikler yeniden yazılacak işler arasına eklenmemiştir.

---

## 1. ANA VİZYON VE TASARIM DENGESİ

TAO'nun hedef kimliği üç sütunun dengeli birleşimidir:

1. **AAA Oyun Atmosferi:** Yağmurlu İstanbul yeraltı kahvehanesi & döviz bürosu atmosferi; yaşayan ışık, derinlik, tepkisel sahne geçişleri ve her bölümde ayırt edilebilir mekân dili.
2. **Kurumsal Quant Trading Terminali:** Gerçek Binance/OKX piyasa verisi ile simülasyon verisinin görsel olarak keskin ayrımı; yüksek okunabilirlik, sıfır sahte veri, sıfır dikkat dağıtan gürültü.
3. **Yaşayan Yapay Zekâ Karakterleri:** Yalnızca statik avatar kartları değil; yüz ifadesi, gerçek ağız senkronizasyonu (lip-sync), doğal Türkçe AI ses kimliği ve birbirleriyle etkileşen karakterler.

> **Altın Kural:** Her görsel ve animasyon ya **gerçek bir piyasa/simülasyon olayına** ya da **kullanıcı etkileşimine** bağlı olmalıdır. Sürekli yanıp sönen dekoratif neonlar ve amaçsız döngüsel animasyonlar yasaktır.

---

## 2. MEVCUT PROJE DERİN DENETİMİ (COMMIT `5f76a04`)

> **Durum Etiketleri:**
> - `TAMAM`: Kodda mevcut, canlıda çalışıyor ve kalite/kapsam yeterli (yeniden TODO olarak açılmaz).
> - `GELİŞTİRİLMELİ`: Altyapı/bileşen mevcut ancak AAA oyun atmosferi, gerçek AI ses kapsama alanı veya mobil performans standardı açısından eksik/yarım.
> - `EKSİK`: Henüz hiç uygulanmamış.
> - `DOĞRULANMALI`: Kodda/dokümanda mevcut ancak gerçek cihazda, gerçek kulakla dinlemede veya canlı yük altında doğrulanması gerekiyor.

### 2.1 Mimari, Paketler ve Dağıtım Envanteri

| Katman | Dosya Referansı | Durum | Gerçek Kod Tespiti |
| --- | --- | --- | --- |
| **Frontend Bağımlılıkları** | `package.json` | `TAMAM` | `react@^18.3.1`, `framer-motion@^14.14.0`, `lightweight-charts@^5.3.0`, `@supabase/supabase-js@^2.46.1`, `lucide-react@^1.82.0`, `canvas-confetti@^1.9.3`, `tailwindcss@^4.3.5`, `vite@^5.4.21`. |
| **Bundle & Kod Bölme** | `vite.config.ts`, `src/frontend/App.tsx:45–62` | `GELİŞTİRİLMELİ` | `manualChunks` (`vendor-react`, `vendor-charts`, `vendor-supabase`, `vendor-icons`, `vendor-motion`) ve 5 bileşende `React.lazy` (`MahalleKupasi`, `FitilAvi`, `CandleReplay`, `EconomicSimulationSuite`, `TraderRadarChart`) çalışıyor. Ancak `App.tsx` **2.050 satır** ve `TraderIntelligenceDashboard` (750L), `IsometricKahvehaneCanvas` (923L), `OrderbookDepthVisualizer` (615L), `FundingOIMatrix` (662L), `DebtNetworkGraph` (424L) ve `AudioVisualSettingsSheet` (344L) hâlâ ana `index` paketinde (`335.64 kB` / `97.54 kB gz`) eager yükleniyor. |
| **CDN Cache Politikası** | `vercel.json` | `EKSİK` | `vercel.json` yalnızca SPA rewrite (`/(.*) -> /index.html`) içeriyor; `public/{avatars,scenes,zones,fitil,ui,audio}` için `Cache-Control: public, max-age=31536000, immutable` başlıkları tanımlı değil. |
| **Root Hata & Motion Koruma** | `src/frontend/main.tsx:1–19`, `TerminalErrorBoundary.tsx` | `TAMAM` | `<TerminalErrorBoundary>`, `<LazyMotion features={domMax}>` ve `<MotionConfig reducedMotion="user">` kökte kurulu; `5f76a04` ile React #310 boş ekran hatası tamamen giderildi ve canlı Playwright ile doğrulandı. |
| **Backend & Supabase Edge** | `supabase/functions/tefeci-worker/index.ts`, `src/backend/` | `TAMAM` (Quant/Sim) / `EKSİK` (TTS Proxy) | `tefeci-worker` v7 `ACTIVE` (`eu-central-1`), yalnızca `/health` ve `/candles` route'larına sahip. **Dinamik TTS proxy (`/tts`) ve Supabase Storage ses önbelleği henüz `EKSİK`.** Python deterministik motoru ve 41/41 `pytest` paketi sağlam (`TAMAM`). |
| **Statik Medya Varlıkları** | `public/{avatars,scenes,zones,fitil,ui,audio}` | `GELİŞTİRİLMELİ` | **46 WebP** (`22` avatar, `10` desktop/mobil sahne, `4` bölge, `4` fitil/kupa, `6` UI amblem) + **20 MP3** canlı CDN'de 66/66 HTTP `200`. Ancak: (1) `tefeci` ve `cirak` için yalnızca **1'er statik portre** var (duygu varyasyonu yok), (2) Hiçbir karakter için gerçek ağız-açık lip-sync kareleri (`*_talk_half.webp`, `*_talk_open.webp`) veya `*_tilt.webp` yok, (3) 75+ replikli `streetDialogue.ts` karşısında yalnızca 20 statik MP3 mevcut. |

### 2.2 Sayfa ve Bileşen Bazlı Detaylı Denetim Tablosu

| Bölüm / Bileşen | Dosya & Satır Referansı | Durum | Gerçek Tespit (Mevcut + Eksik) |
| --- | --- | --- | --- |
| **Giriş Ekranı (`HeroGate`)** | `HeroGate.tsx` (306L), `HeroAmbientCanvas.tsx` (64L) | `GELİŞTİRİLMELİ` | `hero-kahvehane-bg.webp` (+ mobil varyant), toz/buhar parçacıkları, canlı BTC/ETH/SOL fiyat bandı, 6 karakterin tıklanabilir AI ses önizleme kartları ve zorunlu Efe Banner onay kilidi çalışıyor (`TAMAM`). **Eksik:** Çok katmanlı fare/jiroskop parallax derinliği (ön/orta/arka plan ayrımı), seçili karakterin büyük sinematik sahne vurgusu, `KAHVEHANEYE GİR` tıklandığında kapı/kamera dalış (dive-in) sahne geçişi ve `HeroAmbientCanvas`'ta `getClampedDpr()` kullanımı. |
| **Ana Piyasa Grafiği** | `LiveCandlestickBoard.tsx` (934L) | `TAMAM` / `GELİŞTİRİLMELİ` | `lightweight-charts` v5, VWAP/EMA20/BB20, `+140 Mum`, OHLCV HUD, `!forceOrder@arr` ve simülasyon pozisyon çizgileri sağlam (`TAMAM`). **Eksik:** Pozisyon etiketleri `CharacterAvatar` kullanmıyor (korku/kâr/likidasyon yüz ifadesi yansımıyor); canlı mum üstünde büyük likidasyon/balina anında odaklayıcı görsel şok halkası yok. |
| **Emir Defteri, Funding/OI & Likidasyon Haritaları** | `OrderbookDepthVisualizer.tsx` (615L), `LiquidationRadarVisualizer.tsx` (313L), `FundingOIMatrix.tsx` (662L), `MarketLiquidationMap.tsx` (491L), `LiquidationHeatmap.tsx` (159L), `WhaleCinematicBanner.tsx` (65L) | `TAMAM` (Veri) / `GELİŞTİRİLMELİ` (Performans & Hikâye) | Gerçek veri vs simülasyon ayrımı, 2D/3D emir defteri, OBI, OI/Fiyat ayrışması ve `WhaleCinematicBanner` çalışıyor. **Kritik Performans Açığı:** `OrderbookDepthVisualizer.tsx` ve `LiquidationRadarVisualizer.tsx` ham `window.devicePixelRatio` kullanıyor, `IntersectionObserver` koruması **yok** (ekran dışındayken bile `rAF` döngüsü çalışmaya devam ediyor) ve `QualityTier` ayarını dikkate almıyor! |
| **2.5D Yaşayan Kahvehane Sahnesi** | `IsometricKahvehaneCanvas.tsx` (923L) | `GELİŞTİRİLMELİ` | Özel yeşil çuha masa (`kahvehane-table-felt.webp`), `IntersectionObserver` + `document.hidden` koruması, `AmbientParticlePool`, Çırak koşusu, tahsilat para küreleri, risk ısı haritası ve `voiceBus` ses halkası çalışıyor. **Kritik Eksikler:** (1) `L168` `img.src = /avatars/${key}.webp` yalnızca temel portreyi yüklüyor — koltuktaki karakterler korku/kâr/likidasyon/konuşma yüz ifadelerine **geçmiyor**, (2) Olay bazlı **kamera pan/zoom odağı** yok (sabit kadraj), (3) Piyasa volatilitesine/likidasyona tepki veren dinamik oda ışığı/lamba titreşimi yok, (4) Karakterler arası görsel etkileşim (bakış hattı, karşı tepki balonu, masaya vurma/sarsıntı) yok, (5) `getClampedDpr()` kullanılmıyor. |
| **Mekân Haritası (`YeraltiKahvehaneMap`)** | `YeraltiKahvehaneMap.tsx` (471L) | `GELİŞTİRİLMELİ` | 4 bölge özel WebP dioraması (`/zones/*.webp`) ve `CharacterAvatar` eklendi. **Eksik:** `IsometricKahvehaneCanvas` ile iki ayrı kopuk panel gibi duruyor; bölgeye tıklayınca 2.5D masada ilgili noktaya kamera odaklanması veya canlı olay akışının bölge kartını aydınlatması yok. |
| **Trader Analitik & Kartları** | `TraderIntelligenceDashboard.tsx` (750L), `TraderRoster.tsx` (476L), `TraderRacetrackGauge.tsx` (232L), `TraderRadarChart.tsx` (259L) | `GELİŞTİRİLMELİ` | Quant metrikleri, Drawdown/PF, karar matrisi, filtreler ve `CharacterAvatar` çalışıyor. **Eksikler:** (1) `TraderIntelligenceDashboard` üstünde görsel podyum/düello hiyerarşisi ve `AnimatedNumber` geçişi yok; Risk & İşlem sekmeleri hâlâ yoğun düz tablo/SVG ağırlıklı, (2) `TraderRoster.tsx` içinde 3 adet sonsuz döngülü CSS efekti (`fx-xray-scan`, `fx-bollinger-aura`, `fx-rocket-flame`) birden fazla kartta eşzamanlı görsel gürültü ve GPU maliyeti üretiyor. |
| **Fitil Avı & Mahalle Kupası** | `FitilAvi.tsx` (717L), `MahalleKupasi.tsx` (540L) | `GELİŞTİRİLMELİ` | `/fitil/arena-backdrop.webp`, kazan/kaybet amblemleri, kupa görseli ve canlı SVG sparkline mevcut. **Eksikler:** İki bileşende de **sıfır `CharacterAvatar`** var! Tur sırasında Fitilci Mehmet / Selo Roket canlı köşe tepkisi göstermiyor; tur sonunda tam odaklanan sinematik `FitilResultOverlay` zafer/yenilgi sahnesi yok; `MahalleKupasi` lider değişiminde podyum animasyonu yok. |
| **Senet, Borç Ağı & Wanted** | `DebtNetworkGraph.tsx` (424L), `DebtEndurancePanel.tsx` (248L), `WantedLedgerCards.tsx` (254L), `LoanModal.tsx` (213L), `DebtLedger.tsx` (278L), `EconomicSimulationSuite.tsx` (568L) | `GELİŞTİRİLMELİ` | `LoanModal` (avatar seçici + balmumu mühür), `WantedLedgerCards` (`AnimatedNumber` + korku modu), `DebtEndurancePanel` (`AnimatedNumber`) ve `DebtNetworkGraph` çalışıyor. **Eksikler:** `LoanModal` "MÜHÜRLE & İMZALAT" anında gerçek mühür damgalama + kağıt/mürekkep sahne geri bildirimi yok; `DebtLedger` (278L) hâlâ görsel kimliği zayıf düz tablo; `DebtNetworkGraph` üstünde tahsilat/faiz baskısı anında seçili borçlu için canlı baskı hikâye kartı yok. |
| **Tekrar / Replay** | `CandleReplay.tsx` (1093L) | `GELİŞTİRİLMELİ` | 24s tam gün yeniden oluşturma, Binance/OKX gerçek mumları, OI/Funding, Forensics kartı, `/scenes/replay-archive-bg.webp` ve `CharacterAvatar` mevcut. **Eksikler:** Oynatma imleci bir likidasyon veya büyük işlem mumuna geldiğinde SVG üzerinde şok halkası/patlama işareti yok; olay anında otomatik açılan sinematik `ReplayCharacterReactionCard` (duygu portresi + işlem hikâyesi + isteğe bağlı AI ses anlatımı) ve `AnimatedNumber` canlı PnL sayacı yok. |
| **Canlı Sözler & Bildirimler** | `LiveQuotesTicker.tsx` (181L), `NotificationFeed.tsx` (168L), `DarkPatternAlerts.tsx` (218L) | `GELİŞTİRİLMELİ` | **En belirgin görsel boşluklardan biri:** `LiveQuotesTicker.tsx` ve `NotificationFeed.tsx` hâlâ **sıfır `CharacterAvatar`**, **sıfır `framer-motion`** kullanıyor ve ikisinde de sürekli `animate-pulse` bulunuyor. Konuşan karakterin portresi/ifadesi ve ses dalgası göstergesi görünmüyor. |
| **Navigasyon, Header & Modaller** | `TerminalHeader.tsx` (316L), `BottomNav.tsx` (99L), `BottomSheet.tsx` (104L), `AudioVisualSettingsSheet.tsx` (344L) | `GELİŞTİRİLMELİ` | `BottomNav` yaylı `layoutId` göstergesi ve `AudioVisualSettingsSheet` (6 ses önizleme + ses düzeyi + kalite kademesi) çalışıyor. **Eksikler:** `BottomNav` işlevsel ama görsel olarak standart 5'li koyu bar (aktif sekmenin tema rengine bürünen HUD ışık çizgisi, sekme olayında mikro bildirim vurgu animasyonu ve ince dokulu oyun barı kimliği zayıf); `AudioVisualSettingsSheet` içinde duygu seçerek ses karşılaştırma (`Kâr` / `Likidasyon` / `Baskı`) ve aktif TTS sağlayıcı/önbellek durumu göstergesi yok. |
| **Boş / Hata / Yükleme Durumları** | `ChartPrimitives.tsx` (127L), `TerminalErrorBoundary.tsx` (59L), `App.tsx` | `TAMAM` / `GELİŞTİRİLMELİ` | `empty-tea-glass.webp`, `offline-lantern.webp` ve `error-fuse.webp` bağlı (`TAMAM`). `App.tsx` içindeki `LazyPanelFallback` ise hâlâ sadece dönen spinner + düz metin — markalı iskelet (skeleton) yükleme düzeni `EKSİK`. |

### 2.3 `src/frontend/index.css` Mevcut Animasyon Kullanım Denetimi (18 `@keyframes`)

Kod taraması sonucunda `src/frontend/index.css` içindeki 18 `@keyframes` ve 9 efekt sınıfının gerçek durumu:

- **Aktif ve Olay-Bazlı (Korunacak — `TAMAM`):** `liq-flash` (`App.tsx`, `TraderRoster.tsx`), `whale-flash` (`App.tsx`), `liq-micro-shake` (`App.tsx`), `fx-cyber-glitch` / `cyber-glitch-overlay` (`App.tsx`), `fx-slot-flash` (`App.tsx`), `trader-liq-flash` (`TraderRoster.tsx`), `sheetSlideUp` (`BottomSheet.tsx`).
- **Ölü / Kullanılmayan Kod (Temizlenmeli — `GELİŞTİRİLMELİ`):**
  - `@keyframes bloodLossJitter` (`0` referans)
  - `@keyframes neonProfitGlow` (`0` referans)
  - `@keyframes pulseRing` & `.pulse-ring` (`0` TSX referansı)
- **Görsel Gürültü / Sürekli Döngü Riski (`GELİŞTİRİLMELİ`):**
  - `TraderRoster.tsx` içindeki sonsuz döngülü `fx-xray-scan`, `fx-bollinger-aura`, `fx-rocket-flame` (birden fazla kartta eşzamanlı çalıştığında GPU yükü ve dikkat dağınıklığı üretir).
  - `LiveQuotesTicker.tsx` ve `NotificationFeed.tsx` içindeki `animate-pulse` sınıfları.
  - `crt-scanlines-overlay` tam ekran sabit `mix-blend-mode: overlay` katmanı (düşük donanımlı mobilde composite maliyeti gerçek cihazda `DOĞRULANMALI`).

---

## 3. HAREKETLİ GÖRSELLER VE ANİMASYON MOTORU KARŞILAŞTIRMASI

Tek bir ağır motoru tüm arayüze dayatmak yerine, her katman için performans/kalite dengesi en yüksek teknoloji kombinasyonu seçilmelidir:

| Teknoloji | TAO İçin Uygun Kullanım Alanı | Bundle / Performans Maliyeti | Karar |
| --- | --- | --- | --- |
| **HTML5 Canvas 2D** | `IsometricKahvehaneCanvas` (yaşayan kahvehane, dinamik ışık/gölge, kamera pan/zoom, parçacık havuzu), `HeroAmbientCanvas` (parallax parçacıklar), `OrderbookDepthVisualizer`, `LiquidationRadarVisualizer`. | **0 kB ek bağımlılık**; tek `rAF` + `getClampedDpr()` + `IntersectionObserver` + `document.hidden` ile mobil 30fps dostu. | **EVET — Ana Oyun Sahnesi & Parçacık Motoru** (mevcut Canvas'lara kamera rig + IO/DPR koruması eklenecek). |
| **Framer Motion (`framer-motion` — kurulu)** | Sekme geçişleri (`AnimatePresence`), modal/BottomSheet giriş-çıkış, `BottomNav` yaylı `layoutId` HUD, `FitilResultOverlay`, `WhaleCinematicBanner`, sıralama/podyum geçişleri. | Kurulu (`vendor-motion`: `159.5 kB` / `54.4 kB gz`, `LazyMotion + domMax` + `MotionConfig reducedMotion="user"`). | **EVET — Ana UI & Sahne Geçiş Motoru.** |
| **SVG Animasyonları** | `DebtNetworkGraph` borç darbeleri, `FitilAvi` canlı 10sn fitil grafiği, `CandleReplay` olay şok halkası, ses dalgası çubukları, `LiveEquityChart`, `TraderRadarChart`. | **0 kB ek bağımlılık**; yüksek DPI keskinlik, düşük bellek. | **EVET — Veri Odaklı Vektör Hareketleri.** |
| **Sprite Sheet / Çoklu Kare WebP (Lip-Sync & Efekt)** | Karakter konuşma ağız kareleri (`closed` / `half` / `open` — 3 karelik WebP sprite strip veya ayrı kare), göz kırpma/idle, kırmızı mühür damgalama, likidasyon duman halkası. | ~35–65 kB/karakter WebP; sıfır JS motor yükü, 60fps sıfır frame drop. | **EVET — Gerçek Ağız Senkronizasyonu & Karakter Hareketleri.** |
| **Rive (`@rive-app/react-canvas`)** | State-machine tabanlı vektör karakter rigleri (ileri aşama 2.5D portre animasyonu). | ~120 kB+ WASM runtime + harici `.riv` tasarım aracı/pipeline gereksinimi. | **OPSİYONEL / P3 (Şimdilik Ertelendi)** — Sprite-tabanlı lip-sync + Canvas/Framer Motion çok daha hızlı, esnek ve hafif. |
| **Lottie (`lottie-web`)** | After Effects kaynaklı küçük ikon/rozet animasyonları (mühür, kupa parıltısı). | ~55 kB gz runtime + JSON vektör parse maliyeti. | **HAYIR** — Framer Motion + WebP/SVG aynı işi sıfır ek runtime ile yapıyor. |
| **GSAP** | Çok uzun çoklu-timeline sinematik sekanslar. | ~24–30 kB gz + React state ile çift animasyon yönetim karmaşası. | **HAYIR** — Mevcut `framer-motion` + Canvas lerp timeline tüm TAO sahnelerini karşılıyor. |
| **Three.js / React Three Fiber / WebGL** | Tam 3D serbest kamera oyun sahnesi. | **~160–240 kB gz** + yüksek mobil pil/GPU tüketimi + iOS Safari WebGL context kaybı riski (`lightweight-charts` + 2D Canvas zaten yoğun). | **HAYIR (Reddedildi)** — Katmanlı 2.5D sanat + parallax + dinamik 2D ışıklandırma %80 daha hafif maliyetle daha tutarlı sanat kalitesi sunar. |

**Merkezi Koreografi Motoru (`src/frontend/utils/cinematicDirector.ts`):**
Mevcut `cinematicDirector.ts` (107L) yalnızca kalite kademesi ve DPR yardımcısı içeriyor; gerçek merkezi olay/sahne bus'ı (`emitCinematicEvent`) ve otomatik FPS düşürme bekçisi (`fpsWatchdog`) eklenerek `App.tsx`'teki dağınık `sfx` + `triggerFx` + `speakAs` + `haptics` çağrıları tek orkestrasyona bağlanmalıdır.

---

## 4. YAPAY ZEKÂ SESLENDİRME SİSTEMİ (TTS) REVİZYONU

### 4.1 Mevcut Ses Sisteminin Gerçek Durumu ve Sorunları (`5f76a04` Denetimi)

Wave 1 + Wave 2 sonrasında sistem eski saf `SpeechSynthesisUtterance` halinden ileri taşındı (**20 statik Türkçe AI MP3 + `voiceOrchestrator.ts` + `voiceBus.ts` + `ActiveSpeakerHud.tsx` + `AudioVisualSettingsSheet.tsx`**), ancak **5 kritik yapısal sorun** hâlâ devam etmektedir:

1. **Kapsama Boşluğu (20 Klip vs 75+ Diyalog Satırı):** `voiceManifest.ts` yalnızca **20 statik MP3** içeriyor (`selo: 4`, `tefeci: 4`, `mehmet/nuri/kemal/sevil: 3'er`). `streetDialogue.ts` içindeki **75+ replik** (`fear`, `debt_pressure`, `market_spike`, `funding_flip`, `tilt`, `wick_catch` vb.) ve canlı fiyat/tutar barındıran dinamik cümleler statik bankada karşılık bulamadığında **`voiceOrchestrator.ts` hâlâ tarayıcı `SpeechSynthesisUtterance` (robotik sistem sesi) yedeğine düşüyor!**
2. **Dinamik Sunucu-Taraflı TTS Proxy & Önbellek Yok (`Tier 1 EKSİK`):** `supabase/functions/tefeci-worker/index.ts` yalnızca `/health` ve `/candles` sunuyor. Canlı olaylar (örn. *"BTC $59.280'e fitil attı, $2.4M balina patladı, Selo 75x likide oldu!"*) için sağlayıcı-bağımsız `/tts` proxy'si ve SHA-256 içerik hash önbelleği (`supabase.storage` `tts-cache`) henüz yok.
3. **Gerçek Dudak/Viseme Senkronizasyonu Yok:** `CharacterAvatar.tsx:41–50` yalnızca `AnalyserNode` RMS genliği ile portreyi %4.5 büyütüp (`scale`) altta 3 sarı çubuk oynatıyor; gerçek ağız karesi geçişi (`closed`/`half`/`open`) veya zaman-damgalı viseme/harf hizalaması (`ElevenLabs /with-timestamps` veya `Azure Viseme ID`) yok.
4. **Tek Sağlayıcıya Kilitlenmeme & A/B Dinleme Raporu Eksik:** ElevenLabs, Google Cloud `Chirp 3: HD` ve OpenAI sesleri gerçek Türkçe TAO karakter diyaloglarıyla yan yana karşılaştırılıp maliyet/kalite kararına bağlanmadı.
5. **Ses Stüdyosu Sınırlı:** `AudioVisualSettingsSheet.tsx` her karakter için yalnızca tek `intro` klibini çalıyor; farklı duyguları (`Kâr`, `Likidasyon`, `Korku`, `Tahsilat`) kıyaslama ve aktif TTS katmanını (`Statik AI` / `Dinamik AI` / `Tarayıcı Yedek`) görme imkânı yok.

### 4.2 2026 Resmi Dokümantasyona Dayalı TTS Sağlayıcı Karşılaştırması

> Aşağıdaki fiyat, model, dil ve lisans verileri Kasım 2026 itibarıyla resmi sağlayıcı dokümantasyonlarından doğrulanmıştır; varsayım/uydurma yoktur.

| Sağlayıcı / Model | Türkçe Ses Kalitesi & Doğallık | Duygu & Ton Kontrolü | Erkek / Kadın & Özel Karakter Sesi | Streaming, Gecikme & Lip-Sync Verisi | Doğrulanmış 2026 Fiyatlandırma | Ticari Lisans & Kritik Riskler |
| --- | --- | --- | --- | --- | --- | --- |
| **ElevenLabs**<br>`eleven_flash_v2_5` / `v4 Turbo`<br>`eleven_multilingual_v2` / `v3` / `v4` | Çok yüksek doğal Türkçe akıcılık ve oyunculuk *(sokak jargonu telaffuzu canlı dinleme ile `DOĞRULANMALI`)*. | En güçlü seviye (`stability`, `similarity`, `style`, v3 duygu yönlendirmesi). | Binlerce çok dilli erkek/kadın ses + **Instant Voice Cloning (IVC)** + **Professional Voice Cloning (PVC)**. | HTTP/SSE streaming (`Flash v2.5` ~75–300 ms); **`/with-timestamps` & `streamWithTimestamps`** ile karakter-bazlı zaman damgası (lip-sync için ideal!). | `Flash/Turbo`: **$0.04–$0.05 / 1K krk** (`$40–$50/1M`).<br>`Multilingual v2/v3/v4`: **$0.08–$0.10 / 1K krk** (`$80–$100/1M`).<br>Planlar: Free `$0` (10K krk), Starter `$6/ay` (30K–60K), Creator `$22/ay` (121K–220K), Pro `$99/ay`. | **Free planda TİCARİ LİSANS YOK** (atıf zorunlu). Ticari kullanım **Starter (`$6/ay`)** ile başlar. Eşzamanlı istek sınırı plana göre artar (Free: 2 → Business: 25). |
| **Google Cloud TTS**<br>`Chirp 3: HD`<br>`Neural2` / `WaveNet` | Yüksek doğallık; `Chirp 3: HD` 30 ses stilini 53 yerel dilde sunuyor *(tüm 30 sesin `tr-TR` yerel kalitesi canlı dinleme ile `DOĞRULANMALI`)*. | İyi (doğal nefes ve tonlama, `0.25x–2x` hız, Gemini-TTS prompt kontrolü). | Çoklu erkek/kadın hazır sesler (`Charon`, `Puck`, `Aoede`, `Kore` vb.) + `Instant Custom Voice` (`$60/1M`, izin listeli). | Çift yönlü `StreamingSynthesize` (`OGG_OPUS`, `PCM`) + batch (`MP3`); `eu` bölgesi GA (Frankfurt/Avrupa yakın). | **`Chirp 3: HD`: İlk 1M krk/ay ÜCRETSİZ**, sonrası **$30 / 1M krk**.<br>`Neural2`: İlk 1M ücretsiz, sonra `$16/1M`.<br>`WaveNet`: İlk 4M ücretsiz, sonra `$4/1M`. | Tam ticari kullanım; en cömert kalıcı aylık ücretsiz kota (yüksek önbellek ile TAO'nun dinamik trafiğinin tamamı ücretsiz katmanda kalabilir). |
| **OpenAI TTS**<br>`gpt-4o-mini-tts`<br>`tts-1` / `tts-1-hd`<br>*(→ `gpt-realtime-2.1-mini`)* | İyi doğallık (13 ses: `ash`, `coral`, `sage`, `verse`, `cedar` vb.); ancak yerleşik sesler İngilizce ağırlıklı optimize *(TR aksan `DOĞRULANMALI`)*. | `gpt-4o-mini-tts` `instructions` parametresiyle güçlü duygu/ton kontrolü sunar. | 13 sabit ses; özel ses klonlama genel API'de yok. | Chunked streaming (~500 ms TTFA `tts-1`); dahili viseme/harf zaman damgası yok. | `tts-1`: `$15 / 1M krk`; `tts-1-hd`: `$30 / 1M krk`; `gpt-4o-mini-tts`: `$0.60/1M` giriş + `$12/1M` ses çıkış token (~`$0.015/dk`, canlı ölçümlerde değişken). Ücretsiz katman yok. | **KRİTİK RİSK (Resmi Kapanış Takvimi):** OpenAI, `tts-1`, `tts-1-hd` ve `gpt-4o-mini-tts` modellerini **6 Ocak 2027'de `/v1/audio/speech` üzerinden kapatıyor!** Yerine gelen `gpt-realtime-2.1-mini` WebRTC/WebSocket Realtime oturumu gerektiriyor. **Ana uzun vadeli sağlayıcı olarak önerilmez** (yalnızca A/B kıyaslama ve isteğe bağlı Realtime adapter). |
| **Azure AI Speech**<br>`tr-TR-AhmetNeural`<br>`tr-TR-EmelNeural` | Net ve anlaşılır telaffuz, fakat dramatik oyunculuk/sokak tonu sınırlı. | Standard `tr-TR` seslerde çoklu stil sınırlı; Neural HD otomatik duygu algılar fakat SSML `<prosody>` düşer. | `tr-TR` yerel hazır ses sayısı dar (Custom Neural Voice ~`$52/sa` eğitim + ~`$2,909/ay` endpoint barındırma gerektirir). | Streaming (`<300 ms`); **resmi `tr-TR` için yerel `Viseme ID` olayı destekleniyor!** | Free (`F0`): **500K krk/ay kalıcı ücretsiz** (1 eşzamanlı).<br>Neural (`S1`): **`$15–$16 / 1M krk`**.<br>Neural HD: `$22 / 1M krk`. | Ticari kullanım destekli; `tr-TR` karakter çeşitliliği 5 erkek + 1 kadın TAO kadrosu için hazır seslerde yetersiz. |
| **Açık Kaynak (TR)**<br>`Chatterbox-Multi` (MIT)<br>`Piper tr_TR` (GPL-3.0)<br>`XTTS-v2` (CPML)<br>`Fish S2 Pro` | `XTTS-v2` çok doğal (TurkASR QC hata `%7.5`); `Piper` mekanik ama temiz (`%6.3`); `Chatterbox` TR'de daha tutarsız (`%19.4`, `DOĞRULANMALI`). | `Chatterbox` ifade abartma kontrolü; `Piper` sabit ton. | `Chatterbox` / `XTTS-v2` zero-shot klonlama; `Piper` tek konuşmacılı. | `Piper` CPU'da çok hızlı; `Chatterbox` / `XTTS-v2` GPU gerektirir. | Kendi barındırma (CPU ~$10/ay Piper; GPU ~$150+/ay). | **`XTTS-v2` (CPML) ve `Fish Audio S2` TİCARİ KULLANIMA KAPALI!** `Chatterbox` MIT lisanslı (ticari serbest, filigranlı, Ağustos 2026 itibarıyla bakımdan çekildi); `Piper` motoru GPL-3.0 (ses başına ayrı lisans kontrolü şart). |

### 4.3 Hedef 3-Katmanlı Sağlayıcı-Bağımsız TTS Mimarisi

```text
[Olay: Balina / Likidasyon / Tahsilat / Fitil / Diyalog]
                         │
                         ▼
       VoiceOrchestrator (Öncelik: P0 > P1 > P2)
       ├── Anti-Spam / Cooldown / Verbosity Filtresi
       ├── LRU AudioBuffer Cache (max 30 klip)
       └── TtsProviderAdapter Zinciri:
            ├── [Katman 0] StaticBankAdapter (public/audio/voices/*.mp3 — $0, <40ms)
            ├── [Katman 1] DynamicEdgeTtsAdapter (POST /tefeci-worker/tts)
            │     ├── SHA-256(speaker + emotion + normalizedText) → Supabase Storage `tts-cache`
            │     ├── Cache HIT → İmzasız/CDN Audio + Opsiyonel Alignment JSON ($0 API)
            │     └── Cache MISS → ProviderRouter (ENV: TTS_PRIMARY_PROVIDER)
            │           ├── ElevenLabsAdapter (`eleven_flash_v2_5` + `/with-timestamps`)
            │           ├── GoogleChirp3Adapter (`tr-TR-Chirp3-HD-*`, 1M/ay ücretsiz)
            │           └── OpenAIRealtimeAdapter (opsiyonel A/B / 2027 uyumlu)
            └── [Katman 2] WebSpeechFallbackAdapter (yalnızca çevrimdışı / bütçe aşımı)
                         │
                         ▼
       Web Audio Pipeline (AudioContext → GainNode → AnalyserNode)
                         │
                         ▼
       voiceBus (speaker, text, emotion, amplitude 0..1, visemeState: closed|half|open)
            ├── ActiveSpeakerHud (altyazı + 7-çubuk dalga + Sustur)
            ├── CharacterAvatar (gerçek ağız karesi geçişi + ifade çerçevesi)
            └── IsometricKahvehaneCanvas (koltuk spot ışığı + konuşma balonu + kamera odağı)
```

---

## 5. GÖRSEL BULUNMAYAN / ZAYIF ALANLAR ÖZETİ (`5f76a04` SONRASI)

1. **Konuşma Anı Gerçek Ağız Hareketi (Lip-Sync):** Karakterler konuşurken ağız açılıp kapanmıyor (`*_talk_half.webp` / `*_talk_open.webp` yok; sadece portre hafifçe büyüyüp kenar ışığı yanıyor).
2. **`IsometricKahvehaneCanvas.tsx:168` Duygu Kopukluğu:** 2.5D masadaki karakterler yalnızca temel portreyi çiziyor; `_fear`, `_profit`, `_liquidated` portreleri masaya yansımıyor ve olay anında kamera odaklanması yok.
3. **`LiveQuotesTicker.tsx` & `NotificationFeed.tsx`:** Hiç karakter portresi ve ses dalgası yok; düz metin + `animate-pulse` olarak akıyor.
4. **`FitilAvi.tsx` & `MahalleKupasi.tsx` Karakter Eksikliği:** Fitilci Mehmet ve Selo Roket'in canlı köşe tepkisi ve tam ekran sinematik zafer/yenilgi sonuç katmanı (`FitilResultOverlay`) yok.
5. **`tefeci` ve `cirak` Tek Portre Sınırı:** 5 trader'ın 4'er duygu portresi varken Tefeci Reis (patron) ve Çırak yalnızca 1'er statik portreye sahip.
6. **`HeroGate.tsx` Parallax & Sahne Girişi:** Tek düz arka plan resmi yerine ön/orta/arka katman parallax derinliği ve kapı açılışı/kamera dalışı geçişi yok.
7. **`CandleReplay.tsx` Olay Anı Sinematiği:** Likidasyon mumuna gelindiğinde grafik üstü şok halkası ve otomatik karakter tepki paneli yok.
8. **`OrderbookDepthVisualizer` & `LiquidationRadarVisualizer` Mobil Koruması:** Ekran dışındayken duraklatma (`IntersectionObserver`) ve `getClampedDpr()` / `QualityTier` bağlantısı yok.
9. **`vercel.json` CDN Cache & `App.tsx` Eager Bundle:** 66 medya dosyası `immutable` önbellekleme başlığı olmadan servis ediliyor; ana JS chunk hâlâ `97.54 kB gz`.

---

## 6. MOBİL VE PERFORMANS BÜTÇESİ

| Metrik | Mevcut Durum (`5f76a04`) | Hedef Bütçe | Uygulama Kuralı |
| --- | --- | --- | --- |
| **Ana `index` JS Chunk (Gzip)** | `97.54 kB gz` (`335.64 kB` raw) | **≤ 68 kB gz** | `TraderIntelligenceDashboard`, `DebtNetworkGraph`, `AudioVisualSettingsSheet`, `IsometricKahvehaneCanvas` ve sekme görünümleri `React.lazy` ile ayrılacak. |
| **Canvas DPR & Offscreen Pause** | 2/4 Canvas `IO` korumalı, 0/4 `getClampedDpr` | **4/4 Canvas `IO` + `document.hidden` + `getClampedDpr` (mobil ≤ 1.5, desktop ≤ 2)** | Görünmeyen her Canvas 0 fps; arka plan sekmesinde tüm `rAF` ve ses kuyruğu durur. |
| **Dinamik FPS Koruması** | Yalnızca başlangıç çekirdek sayısı tahmini | **Otomatik FPS bekçisi** | 10sn boyunca ortalama `<22 fps` ölçülürse `high → balanced → low` otomatik düşüş. |
| **Medya & Ses Bellek Tavanı** | 46 WebP (`1.41 MB`), 20 MP3 (`1.13 MB`) | **≤ 2.2 MB toplam WebP (lazy), ≤ 3.5 MB toplam statik MP3 (talep anında), `AudioBuffer` LRU ≤ 30 klip** | `vercel.json` üzerinde 1 yıllık `immutable` CDN cache; yalnızca aktif sekme görselleri indirilir. |
| **Erişilebilirlik & Ses Politikası** | `MotionConfig reducedMotion="user"` kurulu | **%100 `reduced-motion` + tek dokunuş mobil ses kilidi** | `reduced-motion` altında kamera zoom/parallax/parçacık kapalı; iOS Safari kilidi `KAHVEHANEYE GİR` tıklamasında açılır, açılamazsa altyazı + sessiz dalga bozulmaz. |

---

## 7. FAZ BAZLI KAPSAMLI TODO PLANI (FAZ A — FAZ H)

> **Not:** Aşağıdaki görevler **yalnızca `5f76a04` sonrasında gerçekten eksik veya geliştirilmesi gereken** işleri kapsar. Tamamlanmış Wave 1/Wave 2/Quant çekirdek özellikleri tekrar listelenmemiştir.

---

### FAZ A — Global Visual Identity (Global Tasarım Sistemi, Giriş & Ortak Altyapı)

- [ ] **A1 — `HeroGate` Çok Katmanlı Parallax Derinliği ve Sinematik Kapı Dalış (Dive-In) Geçişi**
  - **Mevcut durum:** `HeroGate.tsx` (306L) tek bir statik arka plan (`hero-kahvehane-bg.webp`), `HeroAmbientCanvas` parçacıkları, 6 ses önizleme kartı ve Efe Banner risk onayını içeriyor (`GELİŞTİRİLMELİ`).
  - **Tespit edilen eksiklik:** Fare/jiroskop hareketine tepki veren çok katmanlı derinlik (ön masa / orta sahne / arka yağmurlu İstanbul camı), seçilen karakter için büyük canlı vitrin spotlight'ı ve `KAHVEHANEYE GİR` tıklandığında sahne içine dalan sinematik geçiş yok.
  - **İstenen sonuç:** Kullanıcı giriş ekranında fareyi hareket ettirdiğinde (veya mobilde cihazı hafif eğdiğinde) 2.5D derinlik hissi alır; bir karaktere tıkladığında büyük portresi + AI sesi + kişilik etiketi sahnede öne çıkar; girişe bastığında 450ms'lik yumuşak kamera zoom-in + kararma geçişiyle terminale girer.
  - **Önerilen görsel/teknik çözüm:** `HeroGate.tsx` içine 3 katmanlı GPU `translate3d` parallax (sadece `quality !== "low"` ve `!reducedMotion`), seçili karakter spotlight kartı ve `onEnter` öncesi 420ms `framer-motion` ölçek/opaklık kapı geçişi ekle; zorunlu Efe Banner onay kilidine dokunma.
  - **İlgili mevcut dosyalar:** `src/frontend/components/HeroGate.tsx`, `src/frontend/components/HeroAmbientCanvas.tsx`, `src/frontend/App.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `HeroGate.tsx`, `HeroAmbientCanvas.tsx`, `App.tsx`.
  - **Bağımlılıklar:** `F1` (parallax ön/orta katman görseli opsiyonel — mevcut sahne + lamba ışık katmanıyla aşamalı başlayabilir).
  - **Performans etkisi:** Düşük — yalnızca `transform: translate3d` GPU kompozisyonu; giriş sonrası `HeroGate` tamamen unmount edilir.
  - **Kabul kriterleri:** Efe Banner onayı olmadan giriş yapılamaz; 390px mobilde taşma (`overflowX = false`) olmaz; `prefers-reduced-motion` aktifken parallax ve zoom-in devre dışı kalır; `LCP ≤ 2.5s`.
  - **Test yöntemi:** Desktop (1440×900) ve Mobile (390×844) Playwright E2E + reduced-motion emülasyonu.
  - **Öncelik:** `P1`

- [ ] **A2 — `BottomNav` Oyun HUD Yükseltmesi, `LazyPanelFallback` İskelet Ekranı ve CSS Ölü Kod Temizliği**
  - **Mevcut durum:** `BottomNav.tsx` (99L) yaylı `layoutId` hapına sahip ancak sade koyu şerit görünümünde; `App.tsx` içindeki `LazyPanelFallback` düz spinner + metin; `index.css` içinde 3 ölü `@keyframes` (`bloodLossJitter`, `neonProfitGlow`, `pulseRing`) ve 1 kullanılmayan `.pulse-ring` sınıfı var (`GELİŞTİRİLMELİ`).
  - **Tespit edilen eksiklik:** Mobil alt navigasyon her sekmenin görsel kimliğini (Piyasa/Trader/Fitil/Senet/Tekrar renk ışığı) yeterince yansıtmıyor; lazy sekme yüklenirken markalı iskelet düzeni yok; CSS dosyasında ölü animasyon tanımları birikmiş.
  - **İstenen sonuç:** Sekmeye özgü vurgu rengiyle ışıldayan ince üst HUD barlı premium mobil `BottomNav`, `ChartPrimitives` ile uyumlu markalı `TerminalSkeleton` yükleme bileşeni ve sıfır ölü CSS kuralı.
  - **Önerilen görsel/teknik çözüm:** `BottomNav.tsx` içine sekme-bazlı vurgu hattı ve olay rozeti mikro-zıplaması (`spring`), `App.tsx` için `TerminalSkeleton` bileşeni, `index.css` içinden 0 referanslı 3 keyframe + `.pulse-ring` temizliği.
  - **İlgili mevcut dosyalar:** `src/frontend/components/BottomNav.tsx`, `src/frontend/App.tsx`, `src/frontend/index.css`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `BottomNav.tsx`, `App.tsx`, `index.css`; Oluştur: `src/frontend/components/TerminalSkeleton.tsx`.
  - **Bağımlılıklar:** Yok.
  - **Performans etkisi:** Pozitif — CSS boyutu küçülür, `CLS = 0` korunur.
  - **Kabul kriterleri:** 5 mobil sekme dokunma hedefi ≥ 48×48px; `index.css`'te 0 referanslı `@keyframes` kalmaz; lazy sekme geçişinde layout sıçraması olmaz.
  - **Test yöntemi:** CSS ölü referans tarama scripti + 390px Playwright mobil sekme testi.
  - **Öncelik:** `P1`

- [ ] **A3 — Canlı Söz Bandı (`LiveQuotesTicker`) ve Bildirim Akışı (`NotificationFeed`) Karakter & Ses Görselleştirmesi**
  - **Mevcut durum:** `LiveQuotesTicker.tsx` (181L) ve `NotificationFeed.tsx` (168L) hâlâ sıfır `CharacterAvatar`, sıfır `framer-motion` kullanıyor ve ikisinde de sürekli `animate-pulse` bulunuyor (`GELİŞTİRİLMELİ`).
  - **Tespit edilen eksiklik:** Platformdaki en görünür canlı hikâye akışları düz metin satırları gibi duruyor; hangi karakterin hangi ruh haliyle konuştuğu veya bildirimin hangi trader'a ait olduğu bakışta anlaşılmıyor.
  - **İstenen sonuç:** Her canlı sözde ve trader bildiriminde ilgili karakterin `CharacterAvatar` duygu portresi, aktif konuşma anında mini ses dalgası, tıklayınca o satırı AI sesle tekrar dinleme butonu ve `animate-pulse` yerine yalnızca yeni olay geldiğinde yumuşak `framer-motion` giriş geçişi.
  - **Önerilen görsel/teknik çözüm:** `LiveQuotesTicker.tsx` ve `NotificationFeed.tsx` içine `CharacterAvatar` (`sizeClass="h-8 w-8"`) + `AnimatePresence` giriş geçişi + `animate-pulse` temizliği.
  - **İlgili mevcut dosyalar:** `src/frontend/components/LiveQuotesTicker.tsx`, `src/frontend/components/NotificationFeed.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `LiveQuotesTicker.tsx`, `NotificationFeed.tsx`.
  - **Bağımlılıklar:** `C1` (karakter ifade tutarlılığı).
  - **Performans etkisi:** İhmal edilebilir — mevcut önbellekli `256×256` WebP portreler yeniden kullanılır.
  - **Kabul kriterleri:** İki bileşende 0 `animate-pulse` kalır; her trader alıntısında doğru duygu portresi görünür; tıklanan alıntı ses kuyruğuna düşer.
  - **Test yöntemi:** Playwright DOM + görsel kontrol (`0` kırık görsel, `0` taşma).
  - **Öncelik:** `P1`

---

### FAZ B — Scene & Page Transformation (Bölüm Bazlı Görsel Dönüşüm)

- [ ] **B1 — Piyasa (`Market`) Sekmesi: Grafik Pozisyon Portreleri & Canlı Olay Şok Vurguları**
  - **Mevcut durum:** `LiveCandlestickBoard.tsx` (934L), `MarketLiquidationMap.tsx`, `OrderbookDepthVisualizer.tsx` ve `FundingOIMatrix.tsx` quant verisi olarak sağlam (`TAMAM`), ancak `LiveCandlestickBoard` üstündeki SIM pozisyon hapları `CharacterAvatar` kullanmıyor ve balina/likidasyon anında grafik-yan panel arası görsel bağlantı vurgusu zayıf (`GELİŞTİRİLMELİ`).
  - **Tespit edilen eksiklik:** Grafikteki simülasyon pozisyonları trader'ın canlı duygu durumunu (`fear`/`profit`/`liquidated`) yansıtmıyor; büyük likidasyon kümesine tıklandığında odaklanan mum üzerinde görsel hikâye halkası çıkmıyor.
  - **İstenen sonuç:** Gerçek piyasa verisi ile simülasyon verisi arasındaki görsel ayrım %100 korunarak: (1) `LiveCandlestickBoard` pozisyon rozetlerine `CharacterAvatar` entegrasyonu, (2) Likidasyon kümesine veya ekonomik olaya tıklandığında grafik odak anında 1.5sn'lik sade amber/kızıl vurgu ışığı, (3) `LiquidationHeatmap.tsx` & `MarketLiquidationMap.tsx` arasında görsel tutarlılık hizalaması.
  - **Önerilen görsel/teknik çözüm:** `LiveCandlestickBoard.tsx` pozisyon rozetlerini `CharacterAvatar`'a bağla; `focusTimestampSec` değiştiğinde grafik üstünde tek seferlik CSS/Framer odak şeridi göster (mevcut `lightweight-charts` serilerine dokunmadan).
  - **İlgili mevcut dosyalar:** `src/frontend/components/LiveCandlestickBoard.tsx`, `src/frontend/components/MarketLiquidationMap.tsx`, `src/frontend/components/LiquidationHeatmap.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `LiveCandlestickBoard.tsx`, `MarketLiquidationMap.tsx`.
  - **Bağımlılıklar:** `C1`.
  - **Performans etkisi:** İhmal edilebilir — yalnızca olay/tıklama anında 1.5sn GPU opacity animasyonu.
  - **Kabul kriterleri:** `GERÇEK PİYASA` ve `SİMÜLASYON` rozetleri net ayrı kalır; pozisyon rozetleri fear/profit/liquidated ifadelerini anlık gösterir; `test_visual_intelligence.py` %100 geçer.
  - **Test yöntemi:** `pytest tests/test_visual_intelligence.py` + Playwright Piyasa sekmesi küme tıklama testi.
  - **Öncelik:** `P1`

- [ ] **B2 — 2.5D Kahvehane Sahnesi: Piyasa-Tepkili Oda Işıklandırması & Bölge Haritası Etkileşim Köprüsü**
  - **Mevcut durum:** `IsometricKahvehaneCanvas.tsx` (923L) yeşil çuha masa + sabit lamba ışığı çiziyor; `YeraltiKahvehaneMap.tsx` (471L) ayrı bir sekmede 4 statik bölge kartı olarak duruyor (`GELİŞTİRİLMELİ`).
  - **Tespit edilen eksiklik:** Kahvehane ortamının ışığı, duman yoğunluğu ve sıcaklığı gerçek piyasa volatilitesi/likidasyon dalgasıyla değişmiyor; masa ile 4 bölge haritası arasında görsel veya etkileşimli bağ yok.
  - **İstenen sonuç:** Kahvehane tek başına yaşayan bir oyun mekânı hissi verir: (1) Yüksek 30dk volatilitede sıcak lamba ışığı hafif titreşir ve çay buharı/duman yoğunluğu artar; gerçek `$1M+` balina veya likidasyonda masada 2.5sn kızıl acil ortam ışığı yayılır, (2) `YeraltiKahvehaneMap` kartlarında o bölgede aktif bulunan trader sayısı ve son olay parlaması canlı görünür; bölgeye tıklayınca ilgili trader'ın detayı veya masadaki konumu odaklanır.
  - **Önerilen görsel/teknik çözüm:** `IsometricKahvehaneCanvas.tsx` içine `marketRegime` (`calm` | `volatile` | `liquidation_alert` | `profit_boom`) prop'u ve 2D radial gradient ortam ışık katmanı ekle; `YeraltiKahvehaneMap.tsx` kartlarına canlı olay parıltısı ve odak geri çağırımı bağla.
  - **İlgili mevcut dosyalar:** `src/frontend/components/IsometricKahvehaneCanvas.tsx`, `src/frontend/components/YeraltiKahvehaneMap.tsx`, `src/frontend/App.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `IsometricKahvehaneCanvas.tsx`, `YeraltiKahvehaneMap.tsx`, `App.tsx`.
  - **Bağımlılıklar:** `C2`, `E2`.
  - **Performans etkisi:** Düşük — tek Canvas içinde 1 ek radial gradient (`low` kalite modunda sabit).
  - **Kabul kriterleri:** Mevcut tıklama, Çırak koşusu ve ısı haritası bozulmaz; volatilite/likidasyon durumlarında oda ışığı veri okunabilirliğini bozmadan tepki verir; mobil ≥ 28fps.
  - **Test yöntemi:** Canlı Playwright masaüstü/mobil sahne kontrolü + düşük güç modu doğrulaması.
  - **Öncelik:** `P0`

- [ ] **B3 — `TraderIntelligenceDashboard` & `TraderRoster`: Görsel Podyum Hiyerarşisi ve Sonsuz Neon Temizliği**
  - **Mevcut durum:** `TraderIntelligenceDashboard.tsx` (750L) güçlü quant analitiği sunuyor ancak görsel hiyerarşisi düz kart/tablo ağırlıklı; `TraderRoster.tsx` (476L) içinde `fx-xray-scan`, `fx-bollinger-aura` ve `fx-rocket-flame` sonsuz döngülü çalışıyor (`GELİŞTİRİLMELİ`).
  - **Tespit edilen eksiklik:** 1./2./3. sıradaki trader'lar ile son sıradaki batık trader arasındaki dramatik rekabet görsel hiyerarşiye yeterince yansımıyor; `TraderRoster`'daki 3 sonsuz animasyon dikkat dağıtıyor ve GPU tüketiyor.
  - **İstenen sonuç:** (1) `TraderIntelligenceDashboard` üstünde 1./2./3. Mahalle Podyumu (altın/gümüş/bronz vurgu + büyük `CharacterAvatar` + `AnimatedNumber` net değer/PF sayacı + strateji özeti), (2) `TraderRoster`'daki sonsuz `fx-*` sınıflarının yalnızca pozisyon açılışı/PnL yön değişiminde 1.2sn tetiklenen veri-odaklı vurguya dönüştürülmesi ve canlı bakiyelerde `AnimatedNumber` kullanımı.
  - **Önerilen görsel/teknik çözüm:** `TraderIntelligenceDashboard.tsx` üstüne kompakt `LeaderboardPodium` bileşeni ekle; `TraderRoster.tsx` sonsuz sınıflarını tek seferlik `transition` / olay-tetikli sınıflara çevir.
  - **İlgili mevcut dosyalar:** `src/frontend/components/TraderIntelligenceDashboard.tsx`, `src/frontend/components/TraderRoster.tsx`, `src/frontend/index.css`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `TraderIntelligenceDashboard.tsx`, `TraderRoster.tsx`, `index.css`.
  - **Bağımlılıklar:** `C1`.
  - **Performans etkisi:** Pozitif — sürekli çalışan 3+ GPU katman animasyonu kaldırılır.
  - **Kabul kriterleri:** Tüm mevcut filtreler, Drawdown/PF/Karar Matrisi verileri eksiksiz korunur; `TraderRoster`'da sürekli sonsuz parlama kalmaz; 390px mobilde podyum kırılmadan dizilir.
  - **Test yöntemi:** `tsc`, build + Playwright Masaüstü & Mobil Traderlar sekmesi görsel kontrolü.
  - **Öncelik:** `P1`

- [ ] **B4 — Fitil Avı & Mahalle Kupası: Canlı Karakter Tepkileri & Sinematik Zafer/Yenilgi Sonuç Sahnesi**
  - **Mevcut durum:** `FitilAvi.tsx` (717L) ve `MahalleKupasi.tsx` (540L) arena arka planı, sparkline ve kupa görseline sahip ancak **sıfır `CharacterAvatar`** içeriyor ve tur sonu dramatik sonuç katmanı yok (`GELİŞTİRİLMELİ`).
  - **Tespit edilen eksiklik:** 10 saniyelik gerilim anında Fitilci Mehmet veya Selo Roket'in canlı yüz ifadesi/yorum tepkisi yok; kazanma/kaybetme sonucu sıradan küçük bir kutu içinde geçip gidiyor.
  - **İstenen sonuç:** (1) Aktif turda Fitilci Mehmet'in köşe `CharacterAvatar` canlı gerilim/zafer/yenilgi tepkisi, (2) Tur bitiminde 2.5sn'lik kapatılabilir `FitilResultOverlay` (kazanınca `wick-win-emblem.webp` + `mehmet_profit.webp` + seri rozeti + AI ses; kaybedince `wick-loss-emblem.webp` + `selo_liquidated.webp` + AI ses), (3) `MahalleKupasi` #1 lider satırında `mahalle-kupasi-trophy.webp` + yumuşak sıralama animasyonu (`layout`).
  - **Önerilen görsel/teknik çözüm:** `FitilResultOverlay.tsx` bileşeni (`AnimatePresence`) oluştur; `FitilAvi.tsx` ve `MahalleKupasi.tsx` içine mevcut gerçek veri / kopukluk / soğuma kurallarını bozmadan bağla.
  - **İlgili mevcut dosyalar:** `src/frontend/components/FitilAvi.tsx`, `src/frontend/components/MahalleKupasi.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: `src/frontend/components/FitilResultOverlay.tsx`; Güncelle: `FitilAvi.tsx`, `MahalleKupasi.tsx`.
  - **Bağımlılıklar:** `C1`, `D1`.
  - **Performans etkisi:** Düşük — yalnızca tur bitiminde 2.5sn render edilir.
  - **Kabul kriterleri:** `test_tur1_rules.py` ve `test_tur2_rules.py` kuralları %100 korunur; kopuk bağlantı/bayat fiyat iptali bozulmaz; sonuç katmanı mobilde ekranı kilitlemez.
  - **Test yöntemi:** `pytest tests/test_tur1_rules.py tests/test_tur2_rules.py` + Playwright Fitil sekmesi testi.
  - **Öncelik:** `P1`

- [ ] **B5 — Senet Bölümü: Canlı Mühür Damgalama Sahnesi, `DebtLedger` Görsel Yenilemesi & Borç Ağı Baskı Kartı**
  - **Mevcut durum:** `LoanModal.tsx` (213L), `WantedLedgerCards.tsx` (254L), `DebtEndurancePanel.tsx` (248L) ve `DebtNetworkGraph.tsx` (424L) güncellendi ancak `LoanModal` onayında mühür basma sahne animasyonu yok ve `DebtLedger.tsx` (278L) hâlâ görsel kimliği zayıf düz tablo (`GELİŞTİRİLMELİ`).
  - **Tespit edilen eksiklik:** Senet imzalatma ve tahsilat anlarının taktiksel/dramatik tatmini eksik; `DebtLedger` satırlarında borçlu portresi ve vade baskısı görsel dili yok.
  - **İstenen sonuç:** (1) `LoanModal` "MÜHÜRLE & İMZALAT" tıklandığında `senet-wax-seal.webp` 350ms damga darbesi + ses/titreşim + yumuşak kapanış, (2) `DebtLedger.tsx` satırlarında `CharacterAvatar`, vade baskı çubuğu ve `AnimatedNumber` kalan borç tutarı, (3) `DebtNetworkGraph.tsx` üzerinde seçili borçlu düğümü için canlı ekonomik baskı + faiz yakım hızı mini kartı.
  - **Önerilen görsel/teknik çözüm:** `LoanModal.tsx` içine `stamping` mikro-durumu (`framer-motion` scale `2.2 → 1.0` + rotation), `DebtLedger.tsx` içine `CharacterAvatar` & `AnimatedNumber`, `DebtNetworkGraph.tsx` yan/alt baskı kartı.
  - **İlgili mevcut dosyalar:** `LoanModal.tsx`, `DebtLedger.tsx`, `DebtNetworkGraph.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `LoanModal.tsx`, `DebtLedger.tsx`, `DebtNetworkGraph.tsx`.
  - **Bağımlılıklar:** `C1`, `E3`.
  - **Performans etkisi:** Düşük.
  - **Kabul kriterleri:** Tüm Supabase borç/tahsilat/çırak komutları eksiksiz çalışır; `pytest tests/test_faz1.py tests/test_faz2.py` geçer; mobilde tablo yatay taşma yapmaz.
  - **Test yöntemi:** `pytest` + Playwright Senetler sekmesi & LoanModal E2E testi.
  - **Öncelik:** `P2`

- [ ] **B6 — Tekrar (`CandleReplay`): Sinematik Likidasyon Darbe Halkası & Olay Anı Karakter Tepki Paneli**
  - **Mevcut durum:** `CandleReplay.tsx` (1093L) gerçek 24s mum oynatma, OI/Funding, Forensics kartı, `replay-archive-bg.webp` ve `CharacterAvatar` barındırıyor (`GELİŞTİRİLMELİ`).
  - **Tespit edilen eksiklik:** Oynatma imleci geçmiş bir likidasyondan veya kritik işlem mumundan geçerken grafikte sinematik görsel darbe oluşmuyor; etkilenen karakterin canlı duygu portresi + kısa hikâye/sesli tepkisi senkron gösterilmiyor.
  - **İstenen sonuç:** Oynatma sırasında likidasyon/giriş/çıkış noktasına gelindiğinde: (1) SVG üzerinde 600ms genişleyen şok halkası, (2) `ReplayCharacterReactionCard` içinde ilgili trader'ın duygu portresi (`profit`/`liquidated`/`fear`), işlem sonucu (`AnimatedNumber`) ve opsiyonel AI ses yorumu, (3) Zaman çizelgesi üzerinde görsel olay işaretçileri.
  - **Önerilen görsel/teknik çözüm:** `CandleReplay.tsx` içine `ReplayCharacterReactionCard` alt bileşeni + aktif olay SVG `<circle>` darbe animasyonu (mevcut `evaluateReplayCandle` hesaplamasına dokunmadan).
  - **İlgili mevcut dosyalar:** `src/frontend/components/CandleReplay.tsx`, `src/frontend/utils/candleReplay.ts`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `CandleReplay.tsx`.
  - **Bağımlılıklar:** `C1`, `D1`.
  - **Performans etkisi:** Düşük.
  - **Kabul kriterleri:** `1x/2x/4x/8x`, `< Olay` / `Olay >`, 24s gün oluşturma ve sanal pozisyon testi bozulmaz; `test_tur3_replay.py` %100 geçer.
  - **Test yöntemi:** `pytest tests/test_tur3_replay.py` + Playwright Tekrar sekmesi oynatma testi.
  - **Öncelik:** `P2`

---

### FAZ C — Living Characters (Yaşayan Karakterler, Gerçek Lip-Sync ve Etkileşim)

- [ ] **C1 — `IsometricKahvehaneCanvas` Duygu Portresi Senkronu + Tefeci/Çırak Duygu Varyasyonları**
  - **Mevcut durum:** `IsometricKahvehaneCanvas.tsx:168` hâlâ `img.src = /avatars/${key}.webp` ile yalnızca temel yüz ifadesini yüklüyor; `public/avatars/` içinde 5 trader'ın 4'er ifadesi varken `tefeci.webp` ve `cirak.webp` tek statik portreye sahip (`GELİŞTİRİLMELİ`).
  - **Tespit edilen eksiklik:** 2.5D Kahvehane masasında likide olan, korkuya giren veya büyük kâr yazan trader'lar yüz ifadesini değiştirmiyor; Tefeci Reis balina/tahsilat anında hep aynı yüzle duruyor.
  - **İstenen sonuç:** 2.5D masadaki tüm 5 trader + Tefeci Reis + Çırak'ın canlı duygu durumuna (`idle`/`fear`/`profit`/`liquidated`/`tilt`/`angry`) göre Canvas üzerinde anında portre değiştirmesi ve `avatars.ts` tek kaynağı üzerinden yönetilmesi.
  - **Önerilen görsel/teknik çözüm:** `IsometricKahvehaneCanvas.tsx` içindeki görsel önbelleğini `avatars.ts` (`getTraderAvatarSrc`) tabanlı çok-ifadeli haritaya (`avatarCache[traderId][expression]`) yükselt; `tefeci` ve `cirak` yeni duygu portrelerini `avatars.ts` içine bağla.
  - **İlgili mevcut dosyalar:** `src/frontend/components/IsometricKahvehaneCanvas.tsx`, `src/frontend/utils/avatars.ts`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `IsometricKahvehaneCanvas.tsx`, `avatars.ts`.
  - **Bağımlılıklar:** `F2` (Tefeci, Çırak ve `*_tilt.webp` portreleri).
  - **Performans etkisi:** Düşük — `256×256` WebP önbellekli görseller, eksik ifade anında temel portreye düşer.
  - **Kabul kriterleri:** Uygulamada `avatars.ts` dışında hardcoded `/avatars/` yolu kalmaz (`CharacterAvatar` onError fallback hariç); fear/profit/liquidated anında 2.5D masadaki yüz anında değişir.
  - **Test yöntemi:** `grep -rn "/avatars/" src/frontend/` denetimi + Playwright 2.5D masa testi.
  - **Öncelik:** `P0`

- [ ] **C2 — Gerçek Ağız Hareketli Lip-Sync Motoru (3-Kare Viseme/Ağız Geçişi + Zaman-Damgası Desteği)**
  - **Mevcut durum:** `CharacterAvatar.tsx:41–50` konuşma sırasında yalnızca portreyi `scale(1..1.045)` büyütüp altta 3 sarı çubuk gösteriyor; gerçek ağız karesi geçişi yok (`GELİŞTİRİLMELİ`).
  - **Tespit edilen eksiklik:** Kullanıcının özellikle vurguladığı **gerçekçi ağız senkronizasyonu (lip-sync)** şu an görsel olarak yalnızca ses çubuğu/halkası düzeyinde.
  - **İstenen sonuç:** Bir karakter konuştuğunda: (1) Web Audio `AnalyserNode` konuşma frekans bandı (300Hz–3400Hz insan sesi formant enerjisi) veya ElevenLabs `/with-timestamps` / Azure Viseme zaman damgaları `voiceBus` üzerinden 3 keskin ağız karesine (`closed` < 0.08, `half` 0.08–0.32, `open` > 0.32, 65ms debounce + doğal kapanma) dönüştürülür, (2) `CharacterAvatar`, `ActiveSpeakerHud` ve `IsometricKahvehaneCanvas` aynı karakterin `*_talk_half.webp` / `*_talk_open.webp` yüz karelerini milisaniye gecikmesiz geçişle çizer!
  - **Önerilen görsel/teknik çözüm:** `voiceBus.ts` içine `mouthState: "closed" | "half" | "open"` yayını ekle; `voiceOrchestrator.ts` `AnalyserNode` frekans kutularından 300–3400Hz konuşma bandı ağırlıklı enerji + opsiyonel alignment timestamp okuyucu ekle; `CharacterAvatar.tsx` ve `IsometricKahvehaneCanvas.tsx` konuşma anında 3 kareyi sıfır titremeyle (`preload` + aynı yüz hizalaması) değiştir.
  - **İlgili mevcut dosyalar:** `src/frontend/utils/voiceBus.ts`, `src/frontend/utils/voiceOrchestrator.ts`, `src/frontend/components/CharacterAvatar.tsx`, `src/frontend/components/ActiveSpeakerHud.tsx`, `src/frontend/components/IsometricKahvehaneCanvas.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: bu 5 dosya.
  - **Bağımlılıklar:** `F2` (6 karakter için yüz-hizalı `*_talk_half.webp` & `*_talk_open.webp` kareleri).
  - **Performans etkisi:** Düşük — sessizken 0 CPU; konuşma anında önceden decode edilmiş `HTMLImageElement` değişimi (~0.1ms).
  - **Kabul kriterleri:** Konuşma boyunca ağız kareleri ses ritmiyle doğal açılıp kapanır; sessizlikte 120ms içinde tam kapanır; kare geçişinde yüz pozisyonu kaymaz (`0px` jitter); `reduced-motion` modunda statik konuşma rozeti + dalga görünür.
  - **Test yöntemi:** 6 karakter ses önizlemesinde kare geçiş gözlemi + `voiceBus` ağız eşik birim testi.
  - **Öncelik:** `P0`

- [ ] **C3 — Karakterler Arası Kahvehane Etkileşimleri & Olay Reaksiyon Animasyonları**
  - **Mevcut durum:** `IsometricKahvehaneCanvas.tsx` koltuklarda yalnızca hafif dikey nefes (`Math.sin`) ve tahsilat para küreleri çiziyor (`GELİŞTİRİLMELİ`).
  - **Tespit edilen eksiklik:** Likidasyon anında sandalye sarsıntısı + duman halkası, büyük kârda sevinç sıçraması ve bir karakterin olayına başka bir karakterin görsel tepki vermesi (örn. Selo patlayınca Madam Sevil'in soğukkanlı yorum balonu veya Tefeci'nin kırmızı hedef çizgisi) yok.
  - **İstenen sonuç:** 2.5D kahvehane masası yaşayan sosyal bir ortama dönüşür: likidasyonda hedef koltuk 700ms sarsılıp duman çıkarır, kârda 500ms altın parıltı/zıplama yapar ve 1 komşu karakter 3sn'lik kısa tepki balonuyla olaya karşılık verir.
  - **Önerilen görsel/teknik çözüm:** `IsometricKahvehaneCanvas.tsx` içine `SeatReactionState` (`shake` | `celebrate` | `glance` | `banterBubble`) ve deterministik komşu tepki haritası (`streetDialogue.ts` veri tabanlı, `Math.random()` yok).
  - **İlgili mevcut dosyalar:** `src/frontend/components/IsometricKahvehaneCanvas.tsx`, `src/frontend/utils/streetDialogue.ts`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `IsometricKahvehaneCanvas.tsx`.
  - **Bağımlılıklar:** `C1`, `B2`.
  - **Performans etkisi:** Çok düşük — mevcut tek Canvas döngüsü içinde hesaplanır, ekstra DOM düğümü yok.
  - **Kabul kriterleri:** `Math.random()` kullanılmaz; düşük güç modunda sarsıntı/reaksiyon kapalıdır; konuşma balonları asla masa sınırından veya diğer portrelerden taşmaz.
  - **Test yöntemi:** Deterministik tepki birim testi + Playwright Canvas görsel kontrolü.
  - **Öncelik:** `P2`

---

### FAZ D — AI Voice Revolution (Sağlayıcı-Bağımsız Dinamik TTS & Tam Ses Kapsamı)

- [ ] **D1 — Sağlayıcı A/B Türkçe Karakter Ses Karşılaştırması & Seçim Raporu (ElevenLabs vs Google Chirp 3 HD vs OpenAI)**
  - **Mevcut durum:** Şu anki 20 statik MP3 üretim aracıyla oluşturuldu; ancak canlı dinamik cümleler için ElevenLabs, Google Cloud `Chirp 3: HD` ve OpenAI (2027 kapanış notuyla) gerçek Türkçe TAO replikleriyle karşılaştırılıp ana dinamik sağlayıcı seçilmedi (`EKSİK`).
  - **Tespit edilen eksiklik:** Kullanıcının talep ettiği *"önce ElevenLabs ve diğer adayları gerçek Türkçe karakter diyaloglarıyla karşılaştırıp kalite/maliyet dengesine göre ana sağlayıcıyı seçme"* adımı henüz tamamlanmadı.
  - **İstenen sonuç:** 6 karakter × 2 örnek replik (12 cümle: sokak jargonu, rakam/fiyat, kızgınlık, soğukkanlılık) üzerinde ElevenLabs (`eleven_flash_v2_5` / `v3`) ve Google Cloud `Chirp 3: HD` (`tr-TR`) ses profillerinin canlı dinleme testi, gecikme/maliyet ölçümü ve kesin ses ID eşleştirme tablosu.
  - **Önerilen görsel/teknik çözüm:** Tekrarlanabilir kıyaslama scripti + kullanıcı dinleme değerlendirme tablosu (`docs/VOICE_PROVIDER_BENCHMARK.md`); OpenAI `tts-1`/`gpt-4o-mini-tts` 6 Ocak 2027 kapanışı nedeniyle ana aday değil, referans notu olarak raporlanır.
  - **İlgili mevcut dosyalar:** `src/frontend/utils/voiceManifest.ts`, `src/frontend/utils/streetDialogue.ts`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: `docs/VOICE_PROVIDER_BENCHMARK.md`.
  - **Bağımlılıklar:** Kullanıcının ilgili sağlayıcı deneme erişimi / ses dinleme onayı (`DOĞRULANMALI`).
  - **Performans etkisi:** Yok (araştırma/seçim görevi).
  - **Kabul kriterleri:** Her 6 karakter için 1incil + 1 yedek sağlayıcı ses ID'si, ölçülen TTFA gecikmesi (ms), 100K karakter aylık maliyet hesabı ve Türkçe sokak jargonu telaffuz puanı belgelenir.
  - **Test yöntemi:** Gerçek ses dosyaları üzerinden canlı dinleme onayı.
  - **Öncelik:** `P0`

- [ ] **D2 — Sağlayıcı-Bağımsız Sunucu TTS Proxy & SHA-256 Önbellek (`supabase/functions/tefeci-worker/tts`)**
  - **Mevcut durum:** `supabase/functions/tefeci-worker/index.ts` yalnızca `/health` ve `/candles` route'larına sahip; `voiceOrchestrator.ts` içinde dinamik TTS çağrısı (`Tier 1`) henüz uygulanmamış, eksik replikler tarayıcı `SpeechSynthesis`'e düşüyor (`EKSİK`).
  - **Tespit edilen eksiklik:** Canlı fiyat/tutar barındıran olaylar (`"$2.1M BTC balinası!"`, `"Selo $12.400 senet imzaladı!"`) gerçek AI sesle sentezlenemiyor ve önbelleklenemiyor.
  - **İstenen sonuç:** `POST /tefeci-worker/tts` (`{ speaker, text, emotion, wantTimestamps }`) uç noktası:
    1. Sağlayıcı-bağımsız `TtsProviderAdapter` arayüzü (`ElevenLabsAdapter`, `GoogleChirp3Adapter`, opsiyonel `AzureSpeechAdapter`) — `TTS_PRIMARY_PROVIDER` env değişkeni ile kod değiştirmeden sağlayıcı geçişi.
    2. `SHA-256(provider + voiceId + emotion + normalizedText)` anahtarı ile önce Supabase Storage `tts-cache` kovasına bakar; **aynı metin asla 2 kez sentezlenmez (`0` API maliyeti)**.
    3. Günlük karakter bütçe koruması (`TTS_DAILY_CHAR_CAP`), IP/oturum hız limiti ve API anahtarı yoksa temiz `{ fallback: "static_or_browser" }` yanıtı (istemciye asla API anahtarı sızmaz).
  - **Önerilen görsel/teknik çözüm:** `supabase/functions/tefeci-worker/ttsProvider.ts` (adapter arayüzü + 2 sağlayıcı + SHA-256 cache + günlük kota sayacı) ve frontend `src/frontend/utils/ttsAdapters.ts` entegrasyonu (`voiceOrchestrator.ts` Katman 1 bağlantısı).
  - **İlgili mevcut dosyalar:** `supabase/functions/tefeci-worker/index.ts`, `src/frontend/utils/voiceOrchestrator.ts`, `src/frontend/utils/tts.ts`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: `supabase/functions/tefeci-worker/ttsProvider.ts`, `src/frontend/utils/ttsAdapters.ts`; Güncelle: `supabase/functions/tefeci-worker/index.ts`, `src/frontend/utils/voiceOrchestrator.ts`.
  - **Bağımlılıklar:** `D1`, Supabase Storage `tts-cache` bucket + kullanıcı tarafından eklenecek Edge Secret (`ELEVENLABS_API_KEY` veya `GOOGLE_TTS_API_KEY`).
  - **Performans etkisi:** Cache HIT `<120ms`, MISS `<450ms` (streaming); istemci JS paketine `<2 kB` ekler.
  - **Kabul kriterleri:** Aynı metin ikinci çağrıda harici API'ye `0` istek gönderir; günlük bütçe aşımında sistem sessizce Katman 0/2'ye düşer; secret client bundle'da 0 kez geçer.
  - **Test yöntemi:** Cache HIT/MISS + rate-limit + fallback birim testleri ve canlı Edge Function smoke testi.
  - **Öncelik:** `P0`

- [ ] **D3 — Statik AI Ses Bankası Kapsam Genişletme (20 → 48+ Klip) & `VoiceStudio` Duygu Karşılaştırma Paneli**
  - **Mevcut durum:** `public/audio/voices/` 20 MP3 içeriyor; 4 karakterde (`mehmet`, `nuri`, `kemal`, `sevil`) `fear`, `debt_pressure`, `market_spike` ve `funding_flip` klipleri yok; `AudioVisualSettingsSheet.tsx` yalnızca tek intro sesini çalıyor (`GELİŞTİRİLMELİ`).
  - **Tespit edilen eksiklik:** Statik banka çoğu olay türünde eksik kaldığı için tarayıcı TTS'ine gereksiz düşüş oluyor; kullanıcı karakterlerin farklı duygu tonlarını stüdyoda karşılaştıramıyor.
  - **İstenen sonuç:** Tüm 6 karakter için temel olay türlerini (`intro`, `big_profit`, `liquidation`, `fear`, `debt_pressure`, `market_spike`, `wick_catch`, `whale_alert`) kapsayan **48+ statik AI MP3** (tarayıcı TTS'ine düşüş oranı `<%5`), + `AudioVisualSettingsSheet` içinde karakter başına duygu seçici (`Normal` / `Kâr` / `Likidasyon` / `Baskı`) ve aktif ses motoru katman göstergesi (`Statik AI` / `Canlı AI` / `Yedek`).
  - **Önerilen görsel/teknik çözüm:** Mevcut 6 seçili ses kimliği (`voice-00`..`voice-05`) ile eksik olay kliplerini üretip 64kbps mono MP3 olarak paketle; `voiceManifest.ts` ve `AudioVisualSettingsSheet.tsx` güncelle.
  - **İlgili mevcut dosyalar:** `src/frontend/utils/voiceManifest.ts`, `src/frontend/components/AudioVisualSettingsSheet.tsx`, `public/audio/voices/`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: 28+ yeni MP3 (`public/audio/voices/**/*.mp3`); Güncelle: `voiceManifest.ts`, `AudioVisualSettingsSheet.tsx`, `tests/test_immersive_wave1.py`.
  - **Bağımlılıklar:** Yok (mevcut 6 ses kimliği hazır).
  - **Performans etkisi:** İlk sayfa yüküne **0 KB** (talep anında lazy fetch + LRU 30 klip RAM tavanı).
  - **Kabul kriterleri:** 6 karakter × tüm ana olay türleri gerçek AI sesle çalar; her MP3 ≤ 45 KB; `AudioVisualSettingsSheet` içinden her karakterin 3+ duygusu dinlenip karşılaştırılabilir.
  - **Test yöntemi:** `pytest tests/test_immersive_wave1.py` + tüm MP3'ler için CDN HTTP 200 kontrolü + Playwright Stüdyo testi.
  - **Öncelik:** `P1`

---

### FAZ E — Cinematic Animations (Gelişmiş Sahne, Kamera & Merkezi Koreografi)

- [ ] **E1 — 2.5D Kahvehane Dinamik Kamera Rig'i (Olay Bazlı Pan/Zoom Odağı)**
  - **Mevcut durum:** `IsometricKahvehaneCanvas.tsx` (923L) her zaman sabit genel kadrajda duruyor; likidasyon, Çırak baskını veya konuşma anında kamera odaklanmıyor (`EKSİK`).
  - **Tespit edilen eksiklik:** Önemli olaylarda sinematik odaklanma ve dramatik yönlendirme eksik.
  - **İstenen sonuç:** Çırak baskını, likidasyon, büyük tahsilat veya tıklanan karakter anında Canvas kamerası yumuşak lerp ile `1.14x–1.20x` ilgili koltuğa kayar (1.8sn odaklanıp yumuşakça genel masa kadrajına döner); tıklama koordinatları aktif kamera matrisinin tersiyle %100 isabetli çalışır.
  - **Önerilen görsel/teknik çözüm:** `IsometricKahvehaneCanvas.tsx` içine `cameraRef = { x, y, zoom, targetX, targetY, targetZoom, holdUntil }` + dünya↔ekran ters koordinat dönüşümü (`screenToWorld`); `quality === "low"` veya `prefers-reduced-motion` altında otomatik devre dışı.
  - **İlgili mevcut dosyalar:** `src/frontend/components/IsometricKahvehaneCanvas.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `IsometricKahvehaneCanvas.tsx`.
  - **Bağımlılıklar:** `B2`, `C1`.
  - **Performans etkisi:** İhmal edilebilir (kare başına 1 adet 2D `ctx.translate`/`ctx.scale`).
  - **Kabul kriterleri:** Zoom sırasında koltuğa tıklama doğru trader'ı açar; kamera masa sınırları dışına asla taşmaz; `reduced-motion` altında `zoom === 1` sabit kalır.
  - **Test yöntemi:** Ters matris koordinat birim testi + Playwright Canvas odak/tıklama testi.
  - **Öncelik:** `P2`

- [ ] **E2 — Merkezi `CinematicDirector` Olay Bus'ı & Ses-Görsel-Titreşim Koreografisi**
  - **Mevcut durum:** `cinematicDirector.ts` (107L) yalnızca kalite kademesi ve DPR yardımcısı sunuyor; `App.tsx` (2050L) içinde `playCashRegister`, `triggerVisualFx`, `speakAs` ve `hapticMedium` çağrıları onlarca farklı handler'a dağınık durumda (`GELİŞTİRİLMELİ`).
  - **Tespit edilen eksiklik:** Tek bir finansal olayın tüm görsel (ekran/Canvas/kamera), işitsel (SFX + AI ses) ve dokunsal (haptic) tepkilerini milisaniye uyumlu yöneten merkezi olay yönetmeni yok.
  - **İstenen sonuç:** `cinematicDirector.emit({ type: "liquidation" | "whale_hit" | "debt_collect" | "enforcer_dispatch" | "big_profit" | "fitil_win", traderId, symbol, usdValue })` tek çağrısıyla tüm aboneler (Canvas kamera, parçacık patlaması, SFX, AI ses önceliği, haptic) eşzamanlı ve çakışmasız çalışır.
  - **Önerilen görsel/teknik çözüm:** `cinematicDirector.ts` içine tipli pub-sub event bus + olay soğuma koruyucusu ekle; `App.tsx` içindeki 6 ana aksiyon bloğunu bu yönetmene geçir.
  - **İlgili mevcut dosyalar:** `src/frontend/utils/cinematicDirector.ts`, `src/frontend/App.tsx`, `src/frontend/utils/sfx.ts`, `src/frontend/utils/haptics.ts`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `cinematicDirector.ts`, `App.tsx`, `IsometricKahvehaneCanvas.tsx`.
  - **Bağımlılıklar:** `A2`, `D2`.
  - **Performans etkisi:** Pozitif — `App.tsx`'te mükerrer state tetiklemeleri ve render sayısı azalır.
  - **Kabul kriterleri:** 6 ana olayda görsel+SFX+AI ses+haptic tek kaynaktan çakışmasız tetiklenir; aynı 500ms penceresinde iki çakışan ekran sarsıntısı üst üste binmez.
  - **Test yöntemi:** `cinematicDirector` birim testi + `tsc` & Playwright E2E.
  - **Öncelik:** `P1`

---

### FAZ F — Asset Production (Eksik Görsel & Lip-Sync Varlık Üretimi)

- [ ] **F1 — `HeroGate` Çok Katmanlı Parallax Ön/Orta Sahne Katmanları**
  - **Mevcut durum:** `public/scenes/hero-kahvehane-bg.webp` (+ mobil) tek düzleştirilmiş arka plan görseli (`GELİŞTİRİLMELİ`).
  - **Tespit edilen eksiklik:** Gerçek 2.5D derinlik parallax'ı için arka plan camından ayrılmış şeffaf/kenar-yumuşatmalı ön plan unsurları (sıcak kehribar çay bardağı / tavla masası kenarı / sarkan lamba silueti) yok.
  - **İstenen sonuç:** Mevcut `hero-kahvehane-bg.webp` sanat diliyle %100 tutarlı 2 hafif WebP ön/orta derinlik katmanı (`hero-fg-lantern.webp`, `hero-mid-smoke-glow.webp`; her biri ≤ 45 KB, alfa destekli WebP).
  - **Önerilen görsel/teknik çözüm:** Mevcut `hero-kahvehane-bg.webp` referans alınarak tutarlı renk sıcaklığında üretim + WebP alfa sıkıştırma.
  - **İlgili mevcut dosyalar:** `public/scenes/hero-kahvehane-bg.webp`, `src/frontend/components/HeroGate.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: `public/scenes/hero-fg-lantern.webp`, `public/scenes/hero-mid-smoke-glow.webp`.
  - **Bağımlılıklar:** Yok.
  - **Performans etkisi:** Çok düşük (≤ 90 KB toplam; giriş sonrası unmount edilir).
  - **Kabul kriterleri:** Metin/onay kutusu okunabilirliğini bozmaz; mobilde gizlenir veya sadeleşir; HTTP 200.
  - **Test yöntemi:** Görsel inceleme + boyut bütçesi kontrolü.
  - **Öncelik:** `P2`

- [ ] **F2 — Gerçek Lip-Sync Ağız Kareleri (`*_talk_half`, `*_talk_open`) + Eksik Karakter İfadeleri (`*_tilt`, `tefeci_*`, `cirak_*`)**
  - **Mevcut durum:** `public/avatars/` 22 WebP içeriyor (5 trader × `base`/`fear`/`profit`/`liquidated` + `tefeci.webp` + `cirak.webp`) (`GELİŞTİRİLMELİ`).
  - **Tespit edilen eksiklik:** (1) 6 konuşan karakterin hiçbirinde yüz-hizalı ağız-yarı-açık / ağız-açık kareleri yok, (2) 5 trader için `*_tilt.webp` (öfkeli intikam modu) yok, (3) `tefeci` (`angry`, `collect`) ve `cirak` (`raid`) için duygu varyasyonları yok.
  - **İstenen sonuç:** Mevcut portreler birebir referans (`images: [...]`) alınarak aynı kadraj, göz konumu ve ışıkla üretilmiş **20 yeni kimlik-tutarlı `256×256` WebP** (her biri ≤ 28 KB):
    - 6 karakter × 2 konuşma karesi (`*_talk_half.webp`, `*_talk_open.webp` = 12 dosya)
    - 5 trader × `*_tilt.webp` (= 5 dosya)
    - `tefeci_angry.webp`, `tefeci_collect.webp`, `cirak_raid.webp` (= 3 dosya)
  - **Önerilen görsel/teknik çözüm:** Mevcut `public/avatars/{id}.webp` dosyasını img2img referansı vererek yalnızca ağız/ifade değişimiyle üretim + PIL ile piksel hizalama doğrulaması (yüz/göz kayması ≤ 2px) ve `256×256` WebP q82 dönüşümü.
  - **İlgili mevcut dosyalar:** `public/avatars/*.webp`, `src/frontend/utils/avatars.ts`, `tests/test_immersive_wave1.py`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: 20 yeni WebP (`public/avatars/`); Güncelle: `avatars.ts`, `tests/test_immersive_wave1.py`.
  - **Bağımlılıklar:** Yok.
  - **Performans etkisi:** Düşük (~500 KB toplam disk; tarayıcı yalnızca konuşan/aktif karakter karelerini lazy indirir).
  - **Kabul kriterleri:** Normal ↔ Talk geçişinde yüz/baş zıplaması olmaz; tüm 42 avatar Pillow doğrulamasından ve CDN HTTP 200'den geçer; her dosya ≤ 35 KB.
  - **Test yöntemi:** Yan yana görsel inceleme + piksel merkez hizalama kontrolü + `pytest tests/test_immersive_wave1.py`.
  - **Öncelik:** `P0`

---

### FAZ G — Mobile & Performance (Mobil Optimizasyon, Kod Bölme & Kaynak Yönetimi)

- [ ] **G1 — Tüm 4 Canvas Bileşeninde Uniform `IntersectionObserver`, `getClampedDpr()` ve `QualityTier` Koruması + Otomatik FPS Bekçisi**
  - **Mevcut durum:** Kod denetiminde **kritik tutarsızlık** bulundu: `OrderbookDepthVisualizer.tsx` (615L) ve `LiquidationRadarVisualizer.tsx` (313L) ham `window.devicePixelRatio` kullanıyor, `IntersectionObserver` korumasına **sahip değil** (ekran dışındayken sürekli çiziyor) ve `QualityTier`'ı yoksayıyor; `HeroAmbientCanvas.tsx` ve `IsometricKahvehaneCanvas.tsx` ise `getClampedDpr()` kullanmıyor (`EKSİK` / `GELİŞTİRİLMELİ`).
  - **Tespit edilen eksiklik:** Piyasa sekmesinde aşağı kaydırıldığında üstteki 2 Canvas hâlâ GPU/CPU tüketmeye devam ediyor; 3x DPR'lı mobil cihazlarda gereksiz 9× piksel çizimi yapılıyor; canlı FPS düşüşünü algılayıp kaliteyi otomatik indiren bekçi yok.
  - **İstenen sonuç:** Tüm 4 Canvas bileşeni paylaşımlı `useCanvasLifecycle()` hook'u üzerinden (1) `getClampedDpr()` (mobil ≤ 1.5, desktop ≤ 2), (2) `IntersectionObserver` (görünmüyorken 0fps), (3) `document.hidden` (sekme arka planda 0fps), (4) `QualityTier` FPS tavanı (60/30/15fps) ile yönetilir; `cinematicDirector.ts` 10sn `<22fps` ölçerse kademeyi otomatik 1 derece düşürür.
  - **Önerilen görsel/teknik çözüm:** `src/frontend/utils/useCanvasLifecycle.ts` ortak hook'unu yaz ve 4 Canvas bileşenine uygula; `cinematicDirector.ts` içine hafif FPS bekçisi ekle.
  - **İlgili mevcut dosyalar:** `OrderbookDepthVisualizer.tsx`, `LiquidationRadarVisualizer.tsx`, `IsometricKahvehaneCanvas.tsx`, `HeroAmbientCanvas.tsx`, `src/frontend/utils/cinematicDirector.ts`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: `src/frontend/utils/useCanvasLifecycle.ts`; Güncelle: 4 Canvas bileşeni + `cinematicDirector.ts`.
  - **Bağımlılıklar:** `E2`.
  - **Performans etkisi:** Çok yüksek pozitif — mobil GPU/pil tüketimini ve ısınmayı belirgin biçimde düşürür.
  - **Kabul kriterleri:** Ekran dışına kaydırılan hiçbir Canvas `rAF` çalıştırmaz; 3x DPR mobilde canvas buffer boyutu `1.5x` tavanını aşmaz; sekme arka plandayken CPU kullanımı durur.
  - **Test yöntemi:** `useCanvasLifecycle` birim testi + mobil 3x DPR Playwright & Chrome Performance ölçümü (`DOĞRULANMALI` gerçek cihazda).
  - **Öncelik:** `P0`

- [ ] **G2 — `App.tsx` Sekme Modülerleştirme (`React.lazy` Genişletme) & `vercel.json` Immutable CDN Cache Politikası**
  - **Mevcut durum:** `App.tsx` **2.050 satır**; `TraderIntelligenceDashboard`, `IsometricKahvehaneCanvas`, `DebtNetworkGraph` ve `AudioVisualSettingsSheet` ana chunk'a eager giriyor (`index-DuJAOtYR.js`: `97.54 kB gz`); `vercel.json` içinde medya dosyaları için `Cache-Control` başlığı yok (`GELİŞTİRİLMELİ` / `EKSİK`).
  - **Tespit edilen eksiklik:** İlk açılışta (HeroGate'deyken bile) ikincil sekmelerin ağır görselleştirme kodu indiriliyor; statik 46 WebP ve 20 MP3 için uzun süreli immutable tarayıcı önbelleği tanımlı değil.
  - **İstenen sonuç:** Ana `index` chunk boyutunun `97.54 kB gz` → **`≤ 68 kB gz`** seviyesine indirilmesi; `vercel.json` üzerinde `/avatars/*`, `/scenes/*`, `/zones/*`, `/fitil/*`, `/ui/*`, `/audio/*` için `Cache-Control: public, max-age=31536000, immutable` başlıklarının tanımlanması.
  - **Önerilen görsel/teknik çözüm:** `TraderIntelligenceDashboard`, `YeraltiKahvehaneMap`, `DebtNetworkGraph`, `WantedLedgerCards`, `AudioVisualSettingsSheet` ve `LoanModal` bileşenlerini `React.lazy` + `TerminalSkeleton` ile böl; `vercel.json` içine `headers` dizisi ekle.
  - **İlgili mevcut dosyalar:** `src/frontend/App.tsx`, `vite.config.ts`, `vercel.json`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `App.tsx`, `vercel.json`.
  - **Bağımlılıklar:** `A2` (`TerminalSkeleton`).
  - **Performans etkisi:** Yüksek pozitif — ilk yükleme hızı ve tekrar ziyaret sıfır-ağ medya yükü.
  - **Kabul kriterleri:** `npm run build` sonrası ana `index-*.js` ≤ `68 kB gz`; canlı Vercel'de `curl -I /avatars/selo.webp` yanıtında `cache-control: public, max-age=31536000, immutable` görünür; 0 kırılan sekme/modal.
  - **Test yöntemi:** `npm run build` bundle raporu + canlı `curl -I` başlık kontrolü + tam Playwright E2E.
  - **Öncelik:** `P1`

---

### FAZ H — Final Polish (Son Görsel Kalite Kontrolü & Canlı Doğrulama)

- [ ] **H1 — 10-Kriterlik Görsel Kalite Denetimi, Gerçek Cihaz Ses/FPS Testi & Otomatik Playwright Regresyon Kapısı**
  - **Mevcut durum:** `5f76a04` üzerinde masaüstü/mobil headless Chromium Playwright testi başarıyla geçti ve 41/41 `pytest` yeşil; ancak (1) Playwright E2E scripti repo içinde CI'ya bağlı kalıcı bir test dosyası değil, (2) gerçek fiziksel iOS Safari / Android Chrome ses kilidi & FPS ölçümü henüz yapılmadı (`DOĞRULANMALI`).
  - **Tespit edilen eksiklik:** Her yeni görsel/ses geliştirmesinde boş ekran, kırık görsel, yatay taşma, %0 ses veya ölü animasyon regresyonunu otomatik engelleyen kalıcı E2E kapısı yok.
  - **İstenen sonuç:** `scripts/e2e_visual_audit.py` kalıcı Playwright E2E betiği (HeroGate + 5 sekme + Stüdyo + Senet Modalı + Lip-Sync + Desktop 1440px & Mobile 390px + 0 pageerror + 0 kırık medya + 0 yatay taşma + 10 kalite kriteri kontrol listesi) ve gerçek cihaz doğrulama raporu.
  - **Önerilen görsel/teknik çözüm:** Kalıcı Playwright görsel/fonksiyonel denetim betiğini `scripts/` altına ekle; tüm 66+ medya ve 48+ ses dosyasının HTTP 200 ve `Cache-Control` denetimini otomasyona bağla.
  - **İlgili mevcut dosyalar:** `tests/test_immersive_wave1.py`, `scripts/pipeline_smoke_test.py`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: `scripts/e2e_visual_audit.py`; Güncelle: `tests/test_immersive_wave1.py`.
  - **Bağımlılıklar:** FAZ A–G'nin tamamlanması.
  - **Performans etkisi:** Yok (test altyapısı).
  - **Kabul kriterleri:** 10/10 tasarım kalite standardı doğrulanır; `npx tsc --noEmit --noUnusedLocals --noUnusedParameters` 0 hata, `npm run build` temiz, `pytest` %100 yeşil, canlı Playwright Desktop+Mobile %100 yeşil.
  - **Test yöntemi:** Otomatik CI/Playwright koşumu + fiziksel iOS/Android tarayıcı doğrulaması.
  - **Öncelik:** `P0`

---

## 8. ÖNCELİKLİ İLK 10 GELİŞTİRME SIRASI

| Sıra | Görev | Öncelik | Neden İlk 10'da? |
|---:|---|---|---|
| **1** | **F2** — Gerçek Lip-Sync Ağız Kareleri (`*_talk_half`/`_open`) + `*_tilt` + `tefeci`/`cirak` İfadeleri | `P0` | Gerçek ağız senkronizasyonu ve Tefeci/Çırak kişiliği için zorunlu görsel temel. |
| **2** | **C2** — Gerçek Ağız Hareketli Lip-Sync Motoru (`voiceBus` formant/alignment → 3 kare) | `P0` | Kullanıcının özellikle vurguladığı doğal konuşma ağız senkronunu hayata geçirir. |
| **3** | **C1** — `IsometricKahvehaneCanvas` Duygu Portresi Senkronu (`L168` fix) | `P0` | 2.5D masadaki karakterlerin korku/kâr/likidasyon/konuşma ifadelerini anında yansıtır. |
| **4** | **D1** — ElevenLabs vs Google Chirp 3 HD Türkçe Karakter Ses A/B Kıyaslaması | `P0` | Tek sağlayıcıya kilitlenmeden gerçek Türkçe telaffuz ve maliyet kararını netleştirir. |
| **5** | **D2** — Sağlayıcı-Bağımsız Sunucu TTS Proxy (`/tts`) & Supabase SHA-256 Önbellek | `P0` | Canlı fiyat/balina cümlelerinde tarayıcı TTS'ine düşüşü bitirir, maliyeti cache ile korur. |
| **6** | **B2** — 2.5D Kahvehane Piyasa-Tepkili Oda Işığı & Bölge Haritası Köprüsü | `P0` | Kahvehaneyi statik masadan yaşayan, piyasa gerilimine tepki veren oyun mekânına taşır. |
| **7** | **G1** — Tüm 4 Canvas'ta `IntersectionObserver` + `getClampedDpr()` + FPS Bekçisi | `P0` | Mobil ısınma ve görünmeyen Canvas GPU sızıntısını (2 Canvas'ta hâlâ açık!) tamamen kapatır. |
| **8** | **D3** — Statik AI Ses Bankası Genişletme (20 → 48+ Klip) & Duygu Karşılaştırma Stüdyosu | `P1` | `$0` gecikmesiz AI ses kapsamını ~%95'e çıkarır, karakter keşfini güçlendirir. |
| **9** | **G2** — `App.tsx` `React.lazy` Genişletme (`≤ 68 kB gz`) & `vercel.json` Immutable CDN Cache | `P1` | Mobil açılış hızını belirgin artırır, 66+ medya dosyasını sıfır tekrar indirmeyle önbellekler. |
| **10** | **A1 / B4** — `HeroGate` Parallax + Kapı Geçişi & `FitilAvi` Karakter Tepkili Sonuç Sahnesi | `P1` | İlk izlenimi AAA seviyesine taşır ve en zayıf karakter etkileşimli sekmeyi (Fitil) canlandırır. |

---

## 9. HENÜZ DOĞRULANAMAYAN KONULAR (`DOĞRULANMALI`)

1. **Canlı Dinleme — Türkçe Sokak Jargonu Telaffuzu (`DOĞRULANMALI`):** ElevenLabs (`eleven_flash_v2_5` / `v3`), Google Cloud `Chirp 3: HD` (`tr-TR-Chirp3-HD-*`) ve `Chatterbox Multilingual` modellerinin *"fitil avı, likide, fonlama, tefeci, kaldıraç, reis"* gibi Türkçe sokak/finans jargonundaki doğallığı ve vurgu tutarlılığı gerçek ses çıktıları yan yana dinlenerek doğrulanmalıdır (`D1`).
2. **Fiziksel iOS Safari & Orta Segment Android Performans/Ses Testi (`DOĞRULANMALI`):** Headless Chromium Playwright testleri 0 hata ile geçse de; (a) iOS Safari'de `AudioContext` + `AnalyserNode` + `<audio>` kilidinin tek dokunuşla açılıp arka plandan dönüşte (`visibilitychange`) takılmadan devam etmesi, (b) gerçek orta segment telefonda `IsometricKahvehaneCanvas` + `lightweight-charts` + `crt-scanlines-overlay` eşzamanlı 30fps ve batarya/ısınma davranışı fiziksel cihazda ölçülmelidir.
3. **Dinamik TTS Sağlayıcı Bütçesi ve Supabase Edge Secret Kararı (`DOĞRULANMALI`):** `D2` (canlı dinamik `/tts` proxy) için kullanıcı tarafından **Google Cloud `Chirp 3: HD` (1M krk/ay ücretsiz)** mı yoksa **ElevenLabs Starter (`$6/ay`)** (veya ikili primary+fallback) mi tercih edileceği ve API anahtarının Supabase Edge Secret olarak eklenip eklenmeyeceği kullanıcı kararıyla kesinleşecektir.
4. **OpenAI Realtime API (`gpt-realtime-2.1-mini`) 2027 Geçiş Maliyeti (`DOĞRULANMALI`):** OpenAI'nin `tts-1` / `tts-1-hd` / `gpt-4o-mini-tts` modellerini **6 Ocak 2027'de** kapatması nedeniyle, OpenAI opsiyonel yedek olarak tutulacaksa WebSocket Realtime oturum maliyetinin kısa 3 saniyelik anonslar için verimliliği canlı testle doğrulanmalıdır.
5. **Üçüncü Parti OKX CORS Davranışı (`DOĞRULANMALI`):** Canlı Chromium konsolunda `okx.com/api/v5/rubik/stat/contracts/open-interest-volume` çağrısı tarayıcı CORS engeli veriyor (`FundingOIMatrix.tsx:170`, `CandleReplay.tsx:167` sessizce fallback yapıyor); bu verinin tamamen `tefeci-worker` proxy'sine taşınması ayrıca değerlendirilmelidir.
