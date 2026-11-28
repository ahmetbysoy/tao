# TAO — IMMERSIVE VISUAL REVOLUTION & AI VOICE
## Kapsamlı Görsel Dönüşüm, Animasyon Motoru ve Yapay Zekâ Seslendirme TODO Planı

**Repository:** `https://github.com/ahmetbysoy/tao`  
**Denetlenen Branch / Commit:** `main` (`9fef64b`, 2026-11-28)  
**Hedef:** Mevcut kurumsal Quant Trading Terminal ve 2.5D Kahvehane altyapısını **sıfırdan yeniden yazmadan**, AAA oyun atmosferi + yaşayan yapay zekâ karakterleri + doğal Türkçe AI seslendirme + tutarlı özel görsel evren seviyesine taşımak.  
**Asset & Ses Üretim Prensibi (Kullanıcı Direktifi):** Tüm karakter görselleri, duygu varyasyonları, mekân/sahne illüstrasyonları, UI rozet/ekran sanatları ve temel AI seslendirme bankaları harici stok kullanılmadan **doğrudan ajan tarafından her detay için ayrı tasarlanıp üretilecek** ve tutarlı karakter kimliğiyle projeye entegre edilecektir.

> ### ✅ UYGULAMA DURUMU (Wave 1 + Wave 2 Tamamlandı — 2026-11-28)
> - **Bespoke Görsel Evren (46 WebP):** 10 sahne arka planı (desktop + mobile `public/scenes/`), 4 bölge dioramas (`public/zones/`), 4 Fitil/Kupa sanatı (`public/fitil/`), 6 UI/durum rozeti (`public/ui/`), **22 kimlik-tutarlı karakter portresi** (`public/avatars/`: 5 trader × `idle`/`fear`/`profit`/`liquidated` + `tefeci` + `cirak`).
> - **Doğal Türkçe AI Seslendirme (20 Studio MP3 + 3-Katmanlı Motor):** 6 kullanıcı seçimi Türkçe AI ses (`voice-00`..`voice-05`) ile 20 özel MP3 klip (`public/audio/voices/`), Web Audio `AnalyserNode` gerçek zamanlı RMS dudak/dalga senkronizasyonu (`voiceBus.ts`, `voiceOrchestrator.ts`, `ActiveSpeakerHud.tsx`, `AudioVisualSettingsSheet.tsx`).
> - **Motion, Atmosfer & Performans:** `framer-motion` (`LazyMotion` + `MotionConfig` + `vendor-motion` ayrı chunk), `AtmosphereBackdrop.tsx`, `HeroAmbientCanvas.tsx`, `WhaleCinematicBanner.tsx`, `AnimatedNumber.tsx`, `CharacterAvatar.tsx`, `TerminalErrorBoundary.tsx`, sıfır-GC deterministik `AmbientParticlePool` (`particlePool.ts`), `React.lazy` ikincil sekmeler ve 39/39 pytest güvencesi.

---

## 1. MEVCUT MİMARİ VE GERÇEK KOD DENETİMİ

> **Durum Etiketleri:** `TAMAM` (çalışıyor ve yeterli) · `GELİŞTİRİLMELİ` (mevcut fakat görsel kalite/kapsam yetersiz) · `EKSİK` (henüz uygulanmamış) · `DOĞRULANMALI` (kodda mevcut ancak gerçek cihaz/API çıktısı kesinleştirilmemiş).

### 1.1 Teknoloji Yığını ve Bağımlılıklar (`package.json`, `vite.config.ts`)
- **Mevcut Bağımlılıklar:** `react@^18.3.1`, `react-dom@^18.3.1`, `@supabase/supabase-js@^2.46.1`, `lightweight-charts@^5.3.0`, `lucide-react@^1.82.0`, `canvas-confetti@^1.9.3`, `tailwindcss@^4.3.5`, `vite@^5.4.21`.
- **Bundle Yapısı (`vite.config.ts`):** `manualChunks` ile 5 temiz parça (`vendor-icons`, `vendor-react`, `vendor-charts`, `vendor-supabase`, ana `index` chunk ~358 kB / 100.6 kB gz).
- **Eksik Animasyon / Medya Kütüphanesi:** Projede henüz `framer-motion`, `gsap`, `three`, `@react-three/fiber`, `lottie-web` veya `@rive-app/react-canvas` bulunmuyor; tüm hareketler saf CSS keyframes (`src/frontend/index.css`) ve tek bir HTML5 Canvas (`IsometricKahvehaneCanvas.tsx`) ile yürütülüyor.
- **Backend / Edge Altyapısı:**
  - `supabase/functions/tefeci-worker/index.ts` (v7 `ACTIVE`, `eu-central-1`): `/health`, `/candles`, canlı Binance/OKX fonlama ve trader motoru. **TTS proxy veya ses önbellek endpoint'i henüz `EKSİK`.**
  - `src/backend/`: Deterministik Python motorları (`feed.py`, `worker.py`, `scoring.py`, `tur2_engine.py`, `replay.py`, `tur4_street.py`, `quant_analytics.py`) ve `tests/` altında **35/35 geçen pytest paketi** (`TAMAM` — davranışına dokunulmayacak).

### 1.2 Ekran, Bileşen ve Görsel Envanter Denetimi

| Alan / Bileşen | Dosya Referansı | Durum | Gerçek Kod Tespiti |
| --- | --- | --- | --- |
| **Giriş Ekranı** | `src/frontend/components/HeroGate.tsx` | `GELİŞTİRİLMELİ` | Canlı Binance fiyat hapı, 5 adet 28×28 avatar çipi, zorunlu Efe Banner onay kutusu (`L134–169`) ve kırmızı giriş butonu var. Ancak tam ekran kahvehane sahnesi, derinlik/parallax, karakter tanıtım akışı, ses önizlemesi ve kapı açılış geçişi yok. |
| **Ana Piyasa Grafiği** | `src/frontend/components/LiveCandlestickBoard.tsx` | `TAMAM` (efekt katmanı `GELİŞTİRİLMELİ`) | `lightweight-charts` v5 üzerinde mum, hacim, `VWAP`, `EMA20`, `BB20`, `+140 Mum` sayfalama, OHLCV HUD, `FUND` markerları, açık pozisyon çizgileri ve `!forceOrder@arr` işaretlemesi çalışıyor. Ancak `L855` hardcoded `/avatars/${p.traderId}.webp` kullanıyor (Fear avatarı yansıtmıyor) ve balina/likidasyon olayları için grafik üstü sinematik şok dalgası / görsel hikâye katmanı yok. |
| **Likidasyon Haritaları** | `MarketLiquidationMap.tsx`, `LiquidationHeatmap.tsx`, `LiquidationRadarVisualizer.tsx`, `LiquidationShow.tsx` | `TAMAM` / `GELİŞTİRİLMELİ` | Gerçek piyasa (`!forceOrder@arr`) vs simülasyon ayrımı, 8 dilimli zaman evrimi ve radar HUD çalışıyor. `LiquidationHeatmap.tsx:96` fear avatarı kullanmıyor; `LiquidationRadarVisualizer.tsx:199` sabit `mehmet.webp` gösteriyor; `$1M+` balina anında sinematik sahne katmanı zayıf (yalnızca kırmızı flash + banner). |
| **Emir Defteri & Funding/OI** | `OrderbookDepthVisualizer.tsx`, `FundingOIMatrix.tsx` | `TAMAM` | Birleşik `binanceStreamHub.ts` tek WS, 2D/3D depth, OBI sparkline, duvar/spoofing kronolojisi, Fiyat/OI korelasyon & ayrışma grafiği ve crosshair senkronizasyonu çalışıyor. Yeniden yazılmayacak; yalnızca görsel dil/mikro geçişler hizalanacak. |
| **2.5D Kahvehane Sahnesi** | `src/frontend/components/IsometricKahvehaneCanvas.tsx` | `GELİŞTİRİLMELİ` | `ResizeObserver` + `IntersectionObserver` + `document.hidden` + 30fps optimizasyonu (`L145–190`), 5 koltuk, Çırak sprite'ı, kasa nakit küreleri ve kaldıraç ısı haritası çalışıyor. Ancak zemin/masa tamamen düz Canvas elips ve ızgara çizgilerinden oluşuyor; gerçek mekan sanatı, ışık/duman/çay buharı parçacıkları, karakter idle/ağız/duygu animasyonları ve olaya kamera odaklanması yok. |
| **Mekân Haritası (HTML)** | `src/frontend/components/YeraltiKahvehaneMap.tsx` | `GELİŞTİRİLMELİ` | `traders` sekmesinde 4 düz CSS degrade kutusu (`likidasyon_cukuru`, `tefeci_masasi`, `kaldirac_masasi`, `cay_ocagi`) olarak duruyor; hiçbir bölge illüstrasyonu veya görsel atmosferi yok, `IsometricKahvehaneCanvas` ile görsel bütünlük kurmuyor. |
| **Trader Kartları & Analitik** | `TraderRoster.tsx`, `TraderIntelligenceDashboard.tsx`, `TraderRacetrackGauge.tsx`, `TraderRadarChart.tsx` | `GELİŞTİRİLMELİ` | Zengin quant metrikleri, karar matrisi, filtre hapları, swipe-to-collect ve korku şeritleri mevcut. Ancak `TraderRadarChart.tsx:227` fear avatarı göstermiyor; `TraderIntelligenceDashboard` düz monospace kart ızgarası görünümünde (sıralama madalyası, karakter durum portresi ve görsel hikâye hiyerarşisi zayıf). |
| **Fitil Avı & Mahalle Kupası** | `FitilAvi.tsx`, `MahalleKupasi.tsx` | `GELİŞTİRİLMELİ` | Gerçek 10sn Binance turu, soğuma koruması ve Supabase Realtime kupa tablosu sağlam çalışıyor. Ancak **sıfır özel görsel/avatar** içeriyor; tamamen metin/sayı kutusu ve düz `YUKARI/AŞAĞI` butonları. Canlı fitil/mum mikro-grafiği, kazanma/kaybetme sonuç sahnesi, kupa amblemi ve Mehmet/Selo görsel tepkisi yok. |
| **Senet, Borç Ağı & Wanted** | `DebtNetworkGraph.tsx`, `EconomicSimulationSuite.tsx`, `WantedLedgerCards.tsx`, `DebtEndurancePanel.tsx`, `DebtLedger.tsx`, `DarkPatternAlerts.tsx` | `GELİŞTİRİLMELİ` | `DebtNetworkGraph` dinamik kalınlık + `<animateMotion>` darbeleri + sermaye/borç barı içeriyor (`L323` fear avatarı kullanmıyor). `WantedLedgerCards` poster teması iyi başlangıç ama özel eskitme/damga/arka plan sanatı yok. `DebtEndurancePanel` ve `DebtLedger` düz metin tabloları; animasyonlu faiz sayacı ve tahsilat sahne geri bildirimi yok. |
| **Tekrar / Replay** | `src/frontend/components/CandleReplay.tsx` | `GELİŞTİRİLMELİ` | Gerçek Binance/OKX mumları, `96×15m` tam gün (24s) yeniden oluşturma, senkron olay/işlem/likidasyon noktaları, OI/Funding ve Forensics kartı çalışıyor. Ancak sinematik zaman çizelgesi HUD'u, oynatma anında likidasyon patlama görseli ve ilgili trader'ın canlı duygu tepki paneli yok. |
| **Navigasyon, Header & Modaller** | `TerminalHeader.tsx`, `BottomNav.tsx`, `BottomSheet.tsx`, `LoanModal.tsx`, `NotificationFeed.tsx`, `LiveQuotesTicker.tsx`, `SimulationDisclaimerBanner.tsx` | `GELİŞTİRİLMELİ` | `BottomNav.tsx` sıradan 5'li Lucide bar (`L71, L79` hâlâ `animate-pulse` barındırıyor). `LoanModal.tsx:55` stilize edilmemiş yerel HTML `<select>` kullanıyor, senet görseli/mühür hissi yok. `TerminalHeader` tek satırda çok sıkışık toggle butonları barındırıyor; ses/ayarlar/karakter ses önizleme çekmecesi yok. |
| **Sayfa Geçişleri & Global Atmosfer** | `src/frontend/App.tsx` (`1930` satır) | `EKSİK` | 5 sekme (`market`, `traders`, `fitil`, `debts`, `replay`) arası geçişler sert unmount/mount ile anında zıplıyor. Sekmeye özgü atmosfer/arka plan katmanı ve canlı piyasa volatilitesine tepki veren ortam ışığı yok. |
| **Hata / Boş / Yükleme Ekranları** | `ChartPrimitives.tsx`, `App.tsx`, `CandleReplay.tsx`, `WantedLedgerCards.tsx` | `GELİŞTİRİLMELİ` | `ChartStatePanel` yalnızca dashed kutu + küçük Lucide ikonu gösteriyor. Uygulama geneli markalı yükleme sahnesi, bağlantı kopukluğu görseli ve ErrorBoundary kurtarma ekranı `EKSİK`. |
| **Public Görsel Asset'ler** | `public/avatars/` (12 dosya, 316 KB) | `GELİŞTİRİLMELİ` | Yalnızca 256×256 WebP normal (7) + fear (5) portreler mevcut. **Mekân illüstrasyonları, arka planlar, kâr/zafer/likidasyon/konuşma duygu portreleri, Fitil/Senet/Replay sanatları ve sprite sheet'ler tamamen `EKSİK`.** |
| **TTS & Ses Sistemi** | `src/frontend/utils/tts.ts`, `streetDialogue.ts`, `sfx.ts` | `EKSİK` (AI Ses) / `TAMAM` (SFX) | `sfx.ts` (Web Audio procedural SFX) sağlam çalışıyor. `tts.ts` yalnızca tarayıcı `SpeechSynthesisUtterance` kullanıyor (detaylı sorun analizi Bölüm 4'te). |

### 1.3 Mevcut CSS Animasyon Kullanım Denetimi (`src/frontend/index.css`)
Kod taraması sonucunda `src/frontend/index.css` içindeki **19 animasyon/efekt sınıfının tamamının** aktif referanslı olduğu doğrulandı, ancak önemli mimari sorunlar tespit edildi:

| Sınıf | Kullanım Sayısı & Dosya | Denetim Notu |
| --- | --- | --- |
| `pnl-profit`, `pnl-loss` | 1× (`LivePnL.tsx`) | `pnl-loss` 0.38s sürekli titreme yapıyor (okunabilirliği düşürüyor → veri değişim anlık vurgusuna indirilmeli). |
| `liq-flash`, `whale-flash`, `liq-micro-shake` | 1–2× (`App.tsx`, `TraderRoster.tsx`) | Olay bazlı, doğru kullanım (`TAMAM`). |
| `fx-gold-shockwave`, `fx-crimson-overdrive`, `fx-slot-flash`, `fx-cyber-glitch`, `cyber-glitch-overlay` | 1–2× (`App.tsx`, `DebtNetworkGraph.tsx`) | Tek seferlik (`1` iterasyon) aksiyon efektleri (`TAMAM`, merkezi `FxDirector` içine taşınmalı). |
| `fx-xray-scan`, `fx-bollinger-aura`, `fx-rocket-flame` | 1× (`TraderRoster.tsx`) | Sonsuz döngülü (`infinite`) sürekli parlama/tarama — birden fazla kartta aynı anda çalıştığında görsel gürültü ve GPU maliyeti üretiyor (`GELİŞTİRİLMELİ`). |
| `whale-panic-btn`, `pulse-ring`, `crt-scanlines-overlay` | 1× (`DarkPatternAlerts.tsx`, `TerminalHeader.tsx`, `App.tsx`) | `pulse-ring` header logosunda sürekli dönüyor; `crt-scanlines-overlay` tam ekran sabit `mix-blend-mode: overlay` katmanı (düşük donanımda composite maliyeti — `DOĞRULANMALI`). |
| `hazard-tape-banner` | 4× (`WantedLedgerCards`, `IsometricKahvehaneCanvas`, `TraderRoster`) | Statik bant, tema ile çok uyumlu (`TAMAM`). |
| `sheet-slide-up` | 1× (`BottomSheet.tsx`) | Giriş animasyonu var fakat çıkış (unmount) animasyonu yok (`GELİŞTİRİLMELİ`). |

---

## 2. GÖRSEL BULUNMAYAN ALANLAR VE BÖLÜM BAZLI BOŞLUK ANALİZİ

1. **Giriş Ekranı (`HeroGate.tsx`):** İki adet bulanık CSS dairesi dışında mekân görseli yok. Kullanıcı bir oyun dünyasına adım attığını değil, bir form ekranı gördüğünü hissediyor.
2. **Fitil Avı & Mahalle Kupası (`FitilAvi.tsx`, `MahalleKupasi.tsx`):** Uygulamadaki **en çıplak görsel kimliğe sahip sekme**. Tek bir karakter portresi, fitil/iğne illüstrasyonu, kupa görseli veya kazan/kaybet sahnesi yok.
3. **Senet Kesme Modalı (`LoanModal.tsx`) & BottomSheet (`BottomSheet.tsx`):** Yerel `<select>` ile borçlu seçiliyor; Tefeci'nin masası, damgalı senet dokusu, borçlu karakter portresi ve mühür vurma animasyonu yok.
4. **Mekân Haritası (`YeraltiKahvehaneMap.tsx`):** 4 stratejik bölge (`Likidasyon Çukuru`, `Tefeci Masası`, `Kaldıraç Masası`, `Çay Ocağı`) yalnızca düz renkli kutular; her bölgenin kendine özgü özel illüstrasyonu olmalı.
5. **Canlı Söz Bandı (`LiveQuotesTicker.tsx`) & Bildirim Akışı (`NotificationFeed.tsx`):** Konuşan karakterin portresi, konuşma dalgası veya duygu ikonu olmadan yalnızca satır metni akıyor.
6. **Mobil Alt Navigasyon (`BottomNav.tsx`):** Standart 5 ikon; aktif sekme kimliği, canlı göstergeli oyun HUD dokusu ve yumuşak geçiş göstergesi eksik.
7. **Yükleme / Boş / Bağlantı Kopuk / Hata Durumları:** Uygulama genelinde React `ErrorBoundary` kurtarma ekranı ve özel illüstrasyonlu empty/offline durumları yok.
8. **Fear Avatar Tutarsızlığı (5 bileşen):** `DebtNetworkGraph.tsx:323`, `HeroGate.tsx:122`, `LiquidationHeatmap.tsx:96`, `TraderRadarChart.tsx:227` ve `LiveCandlestickBoard.tsx:855` hâlâ `getTraderAvatarSrc()` yerine sabit `/avatars/${id}.webp` çağırıyor.
9. **Ses Ayarları & Karakter Ses Önizleme Paneli:** Tamamen `EKSİK`. Kullanıcı karakterlerin seslerini tek tek dinleyemiyor, ses seviyesini (SFX / AI Ses / Ortam) ayrı kontrol edemiyor veya konuşmayı tek tıkla durduramıyor.

---

## 3. HAREKETLİ GÖRSELLER VE ANİMASYON MOTORU DEĞERLENDİRMESİ

Ağır 3D motorları her bileşene yığmak yerine **katmanlı ve merkezi bir animasyon mimarisi** seçilmelidir:

| Teknoloji | TAO İçin Uygun Kullanım Alanı | Bundle / Performans Maliyeti | Öneri |
| --- | --- | --- | --- |
| **Framer Motion (`motion/react`)** | Sekme geçişleri (`AnimatePresence`), modal/BottomSheet giriş-çıkış, `BottomNav` yaylı `layoutId` göstergesi, Fitil zafer/yenilgi kartları, sıralama yeniden dizilimi, sayısal sayaç geçişleri. | ~32–42 kB gz (tree-shake + `LazyMotion` ile ~16 kB gz); GPU `transform`/`opacity`, düşük CPU. | **EVET — Ana UI & Sahne Geçiş Motoru** (`LazyMotion` + `domAnimation` + `MotionConfig reducedMotion="user"`). |
| **HTML5 Canvas 2D (Mevcut + Geliştirilmiş)** | `IsometricKahvehaneCanvas` (katmanlı ortam sanatı, ışık konileri, çay buharı/duman/kıvılcım parçacıkları, karakter idle + ağız senkronu + kamera pan/zoom), `HeroGate` atmosferik parçacık/parallax katmanı, `OrderbookDepthVisualizer`. | **0 kB ek bağımlılık**; tek `requestAnimationFrame` havuzu, `ResizeObserver` + `IntersectionObserver` + 30fps tavan ile mobil dostu. | **EVET — Ana Oyun Sahnesi & Parçacık Motoru.** |
| **SVG + SMIL / CSS Transform** | `DebtNetworkGraph` borç akış darbeleri, `FitilAvi` canlı 10sn fitil sparkline, `AudioWaveformVisualizer` ses dalgası, `TraderRadarChart`, `LiveEquityChart`. | **0 kB ek bağımlılık**; retina keskinlik, düşük bellek. | **EVET — Veri Odaklı Vektör Animasyonları.** |
| **Sprite Sheet / Çoklu Kare WebP (Canvas/CSS)** | Karakter konuşma ağız hareketleri (3–4 viseme/ağız karesi: kapalı, yarı açık, açık, vurgulu), idle nefes/göz kırpma, tahsilat mühür vurma, likidasyon duman patlaması. | ~40–90 kB/karakter WebP; sıfır JS motor bağımlılığı, 60fps sıfır jank. | **EVET — Yaşayan Karakter & Efekt Katmanı (Ajan üretimi).** |
| **GSAP** | Yalnızca çok karmaşık çoklu-timeline sinematik sekanslar gerekirse. | ~24–30 kB gz; React declarative state ile çift yönetim maliyeti + ticari eklenti lisansı. | **HAYIR (Gereksiz)** — Framer Motion + Canvas timeline tüm TAO ihtiyaçlarını fazlasıyla karşılıyor. |
| **Three.js / React Three Fiber / WebGL** | Gerçek 3D serbest kamera sahnesi gerektiğinde. | **~160–240 kB gz** + yüksek mobil GPU/pil tüketimi + iOS Safari WebGL context kaybı riski (`lightweight-charts` + 2D Canvas zaten aktif). | **HAYIR (Mevcut aşamada reddedildi)** — Katmanlı 2.5D illüstrasyon + parallax + Canvas ışık/parçacık sistemi %80 daha hafif maliyetle daha tutarlı sanat kalitesi sunar. |
| **Lottie / Rive** | Vektör/state-machine karakter rigleri (Rive) veya After Effects mikro-animasyonları (Lottie). | Lottie ~55 kB gz; Rive WASM ~120 kB+ gz ve harici `.riv` editör pipeline'ı gerektirir. | **ERTELENDİ (P3/Opsiyonel)** — Harici `.riv` dosyası üretimi yerine WebP sprite sheet + Canvas + Web Audio analyser lip-sync çok daha hızlı, esnek ve hafif. |

**Merkezi Animasyon Mimarisi (`src/frontend/utils/cinematicDirector.ts`):**
- Tek bir merkezi olay/sahne bus'ı (`CinematicEvent`: `whale_hit`, `liquidation`, `big_profit`, `debt_collect`, `enforcer_dispatch`, `tab_change`, `speech_start`, `speech_end`).
- Cihaz kalite kademesi (`QualityTier`: `"high"` | `"balanced"` | `"low"` — `hardwareConcurrency`, `deviceMemory`, `prefers-reduced-motion` ve düşük FPS algılamasına göre otomatik düşürme).
- Dekoratif sürekli `infinite` neon animasyonlar yasak; tüm hareketler ya bir veri olayına ya da kullanıcı etkileşimine bağlı.

---

## 4. YAPAY ZEKÂ SESLENDİRME SİSTEMİ (TTS) REVİZYONU

### 4.1 Mevcut `src/frontend/utils/tts.ts` Sorun Analizi
1. **Yapay Sistem Sesi Kalitesi:** `src/frontend/utils/tts.ts:116–127` yalnızca tarayıcının `SpeechSynthesisUtterance` API'sini kullanıyor. Ses kalitesi işletim sistemine bağlı (Linux/bazı Android cihazlarda Türkçe ses hiç yok; macOS/Windows'ta çoğu zaman tek bir kadın veya tek bir robotik erkek ses çıkıyor).
2. **Sahte Karakter Ayrımı:** `VOICE_PROFILES` (`L22–29`) yalnızca `pitch` (`0.72–1.24`) ve `rate` (`0.85–1.16`) oynatarak 5 erkek karakteri ayırmaya çalışıyor; bu yöntem doğal vurgu yerine tiz/kalın bozulma üretiyor.
3. **Kuyruk & Öncelik Yok (`L126`):** `window.speechSynthesis.cancel()` her yeni olayda mevcut konuşmayı anında kesiyor. Kritik bir `$1M+` Balina veya Likidasyon anonsu, 1 saniye sonra gelen küçük bir fiyat alıntısı tarafından kesilebiliyor.
4. **Durum & Ses Dalgası Yayını Yok:** `speakAs()` ne zaman başladığını, bittiğini, hangi karakterin konuştuğunu veya anlık ses genliğini (RMS amplitude) dışarı yayınlamıyor — bu yüzden hiçbir UI bileşeni ağız senkronizasyonu veya ses dalgası çizemiyor.
5. **Önbellek & Spam Koruması Yetersiz:** Yalnızca son konuşulan **tek** metin için 25sn engel var (`L106–109`); `App.tsx:614–645` yoğun Realtime olaylarında arka arkaya 4–5 konuşma tetikleyip ses karmaşası oluşturabiliyor. `App.tsx:1136, 1168, 1196` aynı statik cümleyi 3 yerde tekrar ediyor.
6. **Kullanıcı Kontrolü Yok:** Yalnızca aç/kapa butonu var; "Konuşmayı Durdur", karakter ses önizleme, SFX/Ses ayrı mikseri ve sağlayıcı seçimi yok.

### 4.2 2026 Gerçek API Dokümantasyonuna Dayalı TTS Sağlayıcı Karşılaştırması

> Aşağıdaki veriler Kasım 2026 itibarıyla resmi sağlayıcı dokümantasyonlarından doğrulanmıştır (`developers.openai.com`, `docs.cloud.google.com`, `learn.microsoft.com`, `elevenlabs.io` ve açık kaynak lisans kayıtları).

| Sağlayıcı / Model | Türkçe Ses Kalitesi & Doğallık | Duygu & Ton Kontrolü | Erkek / Kadın & Özel Ses | Streaming & Gecikme | Doğrulanmış 2026 Fiyatlandırma | Ticari Lisans & Kritik Riskler |
| --- | --- | --- | --- | --- | --- | --- |
| **ElevenLabs**<br>`eleven_flash_v2_5`<br>`eleven_multilingual_v2`<br>`eleven_v3` | Çok yüksek doğal Türkçe akıcılık (32 dil Flash v2.5, 29 dil v2, 70+ dil v3). *(`tr` sokak jargonu canlı dinleme ile `DOĞRULANMALI`)* | Çok yüksek (`v3` duygu etiketleri, `stability`/`similarity`/`style` parametreleri). | Geniş çok dilli erkek/kadın kütüphanesi + **Instant Voice Cloning (IVC)** & **Professional Voice Cloning (PVC)**. | HTTP/WS streaming; `Flash v2.5` ~75–100 ms model gecikmesi; 40K krk/istek. | `Flash v2.5`: **$0.04 / 1K krk ($40 / 1M krk)**.<br>`Multilingual v2` & `v3`: **$0.08 / 1K krk ($80 / 1M krk)**.<br>Planlar: Free `$0` (10K v3 / 20K Flash), Starter `$6/ay` (75K/150K), Creator `$22/ay` (275K/550K). | **Free plan ticari KULLANILAMAZ** (atıf zorunlu, API kütüphane sesleri kapalı). Ticari kullanım **Starter ($6/ay)** ile başlar. |
| **Google Cloud TTS**<br>`Chirp 3: HD`<br>`Neural2` / `WaveNet` | Yüksek doğallık; resmi dokümanda **`tr-TR` için 30 ayrı yerel Chirp 3 HD sesi** (örn. Erkek: `Fenrir`, `Charon`, `Enceladus`, `Alnilam`, `Iapetus`; Kadın: `Aoede`, `Kore`, `Despina`). *(`DOĞRULANMALI` canlı dinleme)* | İyi (doğal nefes/tonlama; hız, duraklama ve özel telaffuz kontrolü). | **30 hazır `tr-TR` erkek/kadın ses** (6 karakterin tamamına benzersiz ses!) + `Instant Custom Voice` (`$60/1M krk`). | Streaming (`OGG_OPUS`, `PCM`) + Batch (`MP3`, `OGG_OPUS`). | **`Chirp 3: HD`: İlk 1M krk/ay ÜCRETSİZ**, sonra **$30 / 1M krk**.<br>`Neural2`: İlk 1M ücretsiz, sonra `$16 / 1M`.<br>`WaveNet/Standard`: İlk 4M ücretsiz, sonra `$4 / 1M`. | Google Cloud ticari kullanım tam destekli; boşluk ve noktalama karakterleri de sayılır. Maliyet/kalite dengesinde çok güçlü. |
| **OpenAI TTS**<br>`gpt-4o-mini-tts`<br>`tts-1` / `tts-1-hd`<br>`gpt-realtime-2.1-mini` | Yüksek doğallık (13 ses: `ash`, `ballad`, `coral`, `sage`, `verse`, `marin`, `cedar` vb.). *(`tr` aksan tutarlılığı `DOĞRULANMALI`)* | `gpt-4o-mini-tts` doğal dil `instructions` ile güçlü ton/duygu/fısıltı yönlendirmesi sunar. | 13 yerleşik çok dilli erkek/kadın ses; özel ses klonlama genel API'de yok. | Streaming destekli (~500 ms TTFA `tts-1`). | `tts-1`: `$15 / 1M krk`; `tts-1-hd`: `$30 / 1M krk`; `gpt-4o-mini-tts`: `$0.60/1M` giriş token + `$12/1M` ses çıkış token (~`$0.015/dk`). Ücretsiz katman yok. | **KRİTİK RİSK (Resmi OpenAI Deprecation):** `tts-1`, `tts-1-hd` ve `gpt-4o-mini-tts` **6 Ocak 2027'de kapatılıyor!** Yeni entegrasyonlar `/v1/audio/speech` değil, **Realtime API (`gpt-realtime-2.1-mini`)** gerektiriyor. |
| **Azure AI Speech**<br>`tr-TR-EmelNeural`<br>`tr-TR-AhmetNeural` | Temiz ve net Türkçe telaffuz fakat dramatik oyunculuk sınırlı. | **KRİTİK EKSİK:** Resmi `tr-TR` seslerinde `Style/Roles` sütunu **boş** ve `Voice conversion ❌`. | **`tr-TR` için yalnızca 1 Kadın (`EmelNeural`) + 1 Erkek (`AhmetNeural`)** standart ses! 5 erkek karaktere benzersiz ses veremez (Custom Neural Voice ~`$2,900/ay` hosting gerektirir). | Streaming destekli (<300 ms). | Free (`F0`): **500K krk/ay kalıcı ücretsiz** (1 eşzamanlı).<br>Standard Neural (`S1`): `$15–$16 / 1M krk`. | Ticari kullanım destekli, ancak `tr-TR` ses çeşitliliği 6 karakterli TAO kadrosu için yetersiz. |
| **Açık Kaynak (TR)**<br>`Piper (tr_TR)`<br>`Chatterbox-Multi`<br>`XTTS-v2`<br>`Fish Audio S2` | `XTTS-v2` çok doğal; `Piper` mekanik ama temiz (TurkASR QC hata %6.3); `Chatterbox` TR QC hata %19.4 (`DOĞRULANMALI`). | `Chatterbox` emotion exaggeration destekli; `Piper` sabit ton. | `Chatterbox` / `XTTS-v2` zero-shot klonlama destekli; `Piper` tek konuşmacılı modeller (`dfki`, `fahrettin`). | `Piper` CPU'da çok hızlı; `Chatterbox` GPU/ONNX gerektirir. | Kendi sunucu maliyeti (CPU ~$10/ay Piper; GPU ~$150+/ay Chatterbox). | **`XTTS-v2` (CPML 1.0.0) TİCARİ KULLANIMA KAPALI!** `Fish S2` ücretli ticari lisans gerektirir. Yalnızca **`Chatterbox` (MIT)** ticari güvenli (TR kalite doğrulaması şart). |

### 4.3 Önerilen Yeni 3-Katmanlı Sağlayıcı-Bağımsız TTS Mimarisi

Kullanıcının hem **tek sağlayıcıya bağımlı olmama** hem de **tüm seslerin ajan tarafından üretilip kullanılması** direktifini birleştiren hibrit mimari:

1. **Katman 0 — Ajan Tarafından Üretilen Statik AI Ses Bankası (`public/audio/voices/{karakter}/{olay_kodu}.mp3`) — `$0` Çalışma Maliyeti, `<40ms` Gecikme:**
   - `streetDialogue.ts` içindeki 53 sokak repliği + HeroGate açılış monoloğu + karakter tanıtım/tebrik/tahsilat imza cümleleri **önceden 6 benzersiz AI sesiyle üretilip** statik CDN dosyası (`.mp3` / `.opus`, 64–96 kbps mono) olarak paketlenir.
   - Bu, oyun içi konuşmaların **~%85'ini sıfır API gecikmesi ve sıfır token maliyetiyle** karşılar; ayrıca her ses dosyası Web Audio `AnalyserNode` üzerinden geçirilerek **gerçek zamanlı genlik (RMS) tabanlı ağız senkronizasyonu (lip-sync) ve ses dalgası** üretir!
2. **Katman 1 — Sağlayıcı-Bağımsız Dinamik AI TTS Adapter (`TtsProviderAdapter` + Supabase Storage SHA-256 Cache):**
   - Canlı fiyat/miktar içeren dinamik cümleler (örn. `"$2.4M BTC balinası patladı!"`) için `supabase/functions/tefeci-worker` üzerine `/tts` proxy + SHA-256 içerik hash önbelleği (`supabase.storage` bucket `tts-cache`, aynı metin asla 2 kez sentezlenmez).
   - **A/B Ses Deneme Fazı (FAZ D):** ElevenLabs (`eleven_flash_v2_5` / `v3`) vs Google Cloud `Chirp 3: HD` (`tr-TR` 30 ses + 1M ücretsiz) vs OpenAI (`gpt-realtime-2.1-mini` / mevcut `gpt-4o-mini-tts` yalnızca kıyaslama için — 6 Ocak 2027 kapanışı not düşülerek) gerçek Türkçe TAO replikleriyle test edilip ana dinamik sağlayıcı tek config anahtarıyla (`TTS_PRIMARY_PROVIDER`) seçilir.
3. **Katman 2 — Çevrimdışı Yedek (`WebSpeechFallbackAdapter`):**
   - Yalnızca statik ses dosyası ve dinamik API/cache erişilemez olduğunda devreye giren sessiz güvenlik ağı.

### 4.4 Karakter Ses Kimlikleri ve Başlangıç Eşleştirme Matrisi

| Karakter | Kişilik & Ses Profili | Hedef Duygu Modları | ElevenLabs Aday Profili | Google Chirp 3 HD (`tr-TR`) Adayı | OpenAI (`gpt-realtime-2.1-mini` / ref) |
| --- | --- | --- | --- | --- | --- |
| **Selo Roket** | Enerjik, hızlı, heyecanlı, dürtüsel erkek | Coşkulu, Tilt/Öfkeli, Panik | Genç dinamik erkek (yüksek tempo, düşük stability) | `tr-TR-Chirp3-HD-Puck` / `Fenrir` (`DOĞRULANMALI`) | `verse` / `ash` (hızlı tempo) |
| **Fitilci Mehmet** | Keskin, dikkatli, agresif, sokak zekâsı yüksek erkek | Tetikte, Alaycı Zafer, Sert | Keskin orta-kalın erkek | `tr-TR-Chirp3-HD-Alnilam` (`DOĞRULANMALI`) | `ash` (keskin vurgu) |
| **Fonlama Nuri** | Sakin, hesapçı, analitik, soğuk kanlı erkek | Analitik, Uyarıcı, Kuru Mizah | Net, dengeli orta ton erkek | `tr-TR-Chirp3-HD-Iapetus` (`DOĞRULANMALI`) | `sage` / `cedar` |
| **Tahta Kemal** | Derin, otoriter, ağır, tecrübeli erkek | Ağırbaşlı, Sert Tehdit, Sabırlı | Derin bariton/bas erkek | `tr-TR-Chirp3-HD-Charon` (`DOĞRULANMALI`) | `onyx` / `cedar` |
| **Madam Sevil** | Kendinden emin, soğukkanlı, zarif ama keskin kadın | Sakin Hakimiyet, Buz Gibi İkaz, Korku | Olgun, net, kontrollü kadın | `tr-TR-Chirp3-HD-Kore` / `Aoede` (`DOĞRULANMALI`) | `coral` / `marin` |
| **Tefeci Reis** | Derin, güçlü, tehditkâr, mahalle patronu erkek | Otoriter, Tahsilat Keyfi, Balina Alarmı | Kalın, ağır, tok patron sesi | `tr-TR-Chirp3-HD-Enceladus` (`DOĞRULANMALI`) | `onyx` (ağır otoriter) |

---

## 5. GÖRSEL ASSET VE KARAKTER ÜRETİM SİSTEMİ (HER DETAY İÇİN ÖZEL TASARIM)

Tüm görseller **tek bir tutarlı sanat yönetmenliği stili** ile (*"Istanbul Neo-Noir Underground Kahvehane × Kurumsal Quant Terminal: sıcak kehribar çay ocağı ışığı, yağmurlu İstanbul cam yansımaları, koyu grafit/obsidyen zemin, keskin zümrüt/kızıl/amber veri ışıkları"*) doğrudan ajan tarafından üretilecektir.

### 5.1 Karakter Kimliği Tutarlılık Kuralı
- Mevcut `public/avatars/{selo,mehmet,nuri,kemal,sevil,tefeci,cirak}.webp` portreleri **referans kimlik (`images: [...]`)** olarak kullanılarak üretilen her yeni duygu/konuşma karesinde aynı yüz hattı, saç, aksesuar ve kıyafet korunacaktır.

### 5.2 Detaylı Özel Asset Envanteri ve Teknik Bütçe

| Kategori | Üretilecek Özel Assetler | Format & Çözünürlük | Hedef Boyut | Yükleme & Cache Stratejisi |
| --- | --- | --- | --- | --- |
| **1. Karakter Duygu Setleri (6 karakter × 4 yeni ifade)** | Her karakter için: `*_profit.webp` (zafer/gülümseme), `*_tilt.webp` (öfke/kriz), `*_liquidated.webp` (şok/duman), `*_talk.webp` (konuşma ağzı açık — normal + talk geçişli 2-4 kare lip-sync!). Toplam **24 yeni portre** (`cirak` & `tefeci` tahsilat/öfke dahil). | WebP (q82), `256×256` (mobilde `128×128` CSS scale) | ≤ 28 KB / dosya (~650 KB toplam) | Aktif sekmedeki portreler `preload`, diğerleri `loading="lazy"`; `Cache-Control: public, max-age=31536000, immutable`. |
| **2. Sinematik Mekân & Sahne Arka Planları** | `scenes/hero-kahvehane-bg.webp` (tam ekran yağmurlu İstanbul yeraltı kahvehanesi + döviz panosu), `scenes/kahvehane-table-felt.webp` (2.5D izometrik oyma ahşap & yeşil çuha masa + çevre ışık), `scenes/market-desk-ambient.webp`, `scenes/senet-desk-texture.webp` (eskitilmiş senet/mühür masası), `scenes/replay-archive-bg.webp`. | WebP (q80), `1600×900` (desktop) + `800×450` (mobil `srcSet`) | ≤ 140 KB (desktop), ≤ 55 KB (mobil) | Hero BG `fetchpriority="high"`, sekme sahneleri sekme açılışında lazy-load + CSS fallback gradient. |
| **3. Kahvehane 4 Bölge İllüstrasyonları (`YeraltiKahvehaneMap`)** | `zones/likidasyon-cukuru.webp`, `zones/tefeci-masasi.webp`, `zones/kaldirac-masasi.webp`, `zones/cay-ocagi.webp`. | WebP, `640×360` | ≤ 45 KB / bölge | `loading="lazy"`, kart arka planında düşük opaklık + okunabilirlik perdesi. |
| **4. Fitil Avı & Mahalle Kupası Özel Görselleri** | `fitil/arena-backdrop.webp`, `fitil/wick-win-emblem.webp`, `fitil/wick-loss-emblem.webp`, `fitil/mahalle-kupasi-trophy.webp`, `fitil/candle-flame-badge.webp`. | WebP, `512×512` / `800×400` | ≤ 45 KB / dosya | Fitil sekmesi açıldığında preload. |
| **5. Senet, Wanted & Durum İllüstrasyonları** | `ui/senet-wax-seal.webp` (kırmızı mühür), `ui/wanted-stamp.webp`, `ui/whale-alert-emblem.webp`, `ui/offline-lantern.webp` (bağlantı kopuk durumu), `ui/empty-tea-glass.webp` (boş veri durumu), `ui/error-fuse.webp` (hata kurtarma). | WebP (şeffaf/koyu arka plan), `384×384` | ≤ 30 KB / dosya | `loading="lazy"`, ilk boyama bütçesine sıfır etki. |
| **6. AI Ses Bankası (6 Karakter)** | `public/audio/voices/{selo,mehmet,nuri,kemal,sevil,tefeci}/*.mp3` — tüm `STREET_BANKS` replikleri + HeroGate karşılama + karakter tanıtım önizleme klipleri (~65–80 kısa 2–4sn klip). | MP3 64 kbps mono (veya OGG/Opus + MP3 fallback) | ~20–32 KB / klip (~1.8–2.2 MB toplam, **talep anında lazy fetch**) | Yalnızca `enter_neighborhood` girişte preload; diğer klipler ilk oynatıldığında fetch + tarayıcı `Cache API` + in-memory `AudioBuffer` önbelleği. |

---

## 6. MOBİL VE PERFORMANS BÜTÇESİ

| Metrik | Hedef Bütçe | Uygulama Kuralı |
| --- | --- | --- |
| **İlk Yükleme JS (Gzip)** | ≤ 280 kB toplam (mevcut ~274 kB gz + `LazyMotion` ~16 kB gz; sayfa bileşenleri `React.lazy` ile bölünerek başlangıç yükü ≤ 210 kB gz'ye düşürülecek) | `CandleReplay`, `FitilAvi`, `MahalleKupasi`, `EconomicSimulationSuite`, `TraderIntelligenceDashboard` sekme bazlı `React.lazy` + `Suspense`. |
| **Canvas FPS & DPR** | Desktop 30–60 fps (DPR ≤ 2), Mobil 30 fps (DPR ≤ 1.5), Düşük Donanım / `prefers-reduced-motion` 10 fps / statik | `IntersectionObserver` + `document.hidden` ile görünmeyen Canvas sıfır kare çizer (`IsometricKahvehaneCanvas` kalıbı tüm Canvas'lara yayılacak). |
| **Bellek & Ses Sızıntısı** | `AudioBuffer` LRU önbelleği max **30 klip** (~15 MB decode RAM tavanı); `Image` nesneleri tek paylaşımlı cache | Bileşen unmount olduğunda tüm `requestAnimationFrame`, `AudioBufferSourceNode`, timer ve WS aboneliği temizlenir. |
| **Mobil Ses Politikası** | iOS Safari / Chrome Android `AudioContext` + `<audio>` kilidi tek kullanıcı dokunuşunda (`HeroGate` "KAHVEHANEYE GİR" butonu) açılır | Kilit açılamazsa sessiz metin altyazı + ses dalgası çubuğu bozulmadan çalışır; hiçbir zaman uncaught promise fırlatılmaz. |
| **Düşük Donanım Modu** | Kullanıcı toggle'ı + otomatik algılama (`navigator.hardwareConcurrency <= 4` veya `prefers-reduced-motion`) | Parçacık sayısını %75 azaltır, `backdrop-blur` ve `crt-scanlines-overlay` katmanlarını kapatır, statik yüksek kaliteli görsellere geçer. |

---

## 7. FAZ BAZLI KAPSAMLI TODO PLANI (FAZ A — FAZ H)

---

### FAZ A — Global Visual Identity (Global Tasarım Sistemi, Giriş & Ortak Altyapı)

- [ ] **A1 — Merkezi Sinematik Olay & Atmosfer Yöneticisi (`CinematicDirector` & `AtmosphereLayer`)**
  - **Mevcut durum:** `App.tsx` içinde `whalePanicActive`, `crtOn`, `liqFlash`, `cyberGlitch` birbirinden kopuk yerel state'lerle yönetiliyor; 5 sekmenin arka planı aynı statik `body` ızgarası (`src/frontend/index.css:10–21`).
  - **Tespit edilen eksiklik:** Sekmeye özgü görsel kimlik (Piyasa/Trader/Fitil/Senet/Tekrar) ve canlı piyasa volatilitesine tepki veren derinlikli katmanlı atmosfer yok.
  - **İstenen sonuç:** Her sekmede kendine özgü yumuşak ortam ışığı/derinlik katmanı, gerçek piyasa olaylarına (balina, likidasyon, kâr serisi) kontrollü tepki veren ve düşük donanımda otomatik sadeleşen tek bir atmosfer altyapısı.
  - **Önerilen görsel/teknik çözüm:** `CinematicDirector` pub-sub event bus + `QualityTier` yöneticisi + `AtmosphereBackdrop` bileşeni (sekme bazlı düşük opaklıklı özel arka plan + hafif hareketli ortam ışık katmanı, sürekli neon yanıp sönme yok).
  - **İlgili mevcut dosyalar:** `src/frontend/App.tsx`, `src/frontend/index.css`, `src/frontend/utils/motion.ts`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: `src/frontend/utils/cinematicDirector.ts`, `src/frontend/components/AtmosphereBackdrop.tsx`; Güncelle: `src/frontend/App.tsx`, `src/frontend/index.css`.
  - **Bağımlılıklar:** `F1` (mekân arka plan görselleri).
  - **Performans etkisi:** Düşük — tek GPU-composited sabit katman, `low` modda statik renk/görsel.
  - **Kabul kriterleri:** 5 sekmenin her birinde farklı ve okunabilirliği bozmayan atmosfer kimliği görünür; `prefers-reduced-motion` aktifken tüm ortam hareketleri durur; gerçek veri kartlarının kontrast oranı ≥ 4.5:1 korunur.
  - **Test yöntemi:** Sekmeler arası geçiş görsel kontrolü + `prefers-reduced-motion: reduce` emülasyonu + `tsc` & build doğrulaması.
  - **Öncelik:** `P0`

- [ ] **A2 — Sinematik `HeroGate` Yeraltı Kahvehanesi Giriş Sahnesi**
  - **Mevcut durum:** `src/frontend/components/HeroGate.tsx` iki CSS bulanık daire, 5 adet 28×28 avatar çipi, zorunlu Efe Banner onay kartı (`L134–169`) ve kırmızı giriş butonu içeriyor.
  - **Tespit edilen eksiklik:** Tam ekran kahvehane sahnesi, derinlik/parallax, karakterlerin canlı tanıtım vitrini, girişte ses önizleme ve kapı açılış geçiş animasyonu yok.
  - **İstenen sonuç:** Kullanıcıyı daha ilk saniyede yaşayan bir yeraltı kahvehanesi & döviz bürosu dünyasına sokan sinematik açılış; zorunlu Efe Banner risk onayını koruyarak yüksek etkili giriş deneyimi.
  - **Önerilen görsel/teknik çözüm:** Mevcut `HeroGate.tsx` korunup katmanlı yapıya yükseltilir: (1) Özel üretilen `hero-kahvehane-bg.webp` + fare/jiroskop hafif parallax, (2) Canvas ortam toz/yağmur/sıcak lamba ışığı parçacıkları, (3) Tıklanabilir 5 karakter tanıtım vitrini (seçilen karakterin büyük portresi + kısa AI ses önizlemesi), (4) Onay kutusu işaretlenince mühürlü/enerjik kapı açılış geçişi (`AnimatePresence`) + Tefeci Reis'in AI sesli karşılaması.
  - **İlgili mevcut dosyalar:** `src/frontend/components/HeroGate.tsx`, `src/frontend/App.tsx:800–825`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `src/frontend/components/HeroGate.tsx`, `src/frontend/App.tsx`; Oluştur: `src/frontend/components/HeroAmbientCanvas.tsx`.
  - **Bağımlılıklar:** `F1` (`hero-kahvehane-bg.webp`), `D2` (AI ses motoru).
  - **Performans etkisi:** Düşük-Orta — giriş sonrası `HeroAmbientCanvas` tamamen unmount edilir, ana terminale sıfır kalıcı yük bırakır.
  - **Kabul kriterleri:** Efe Banner zorunlu onay kilidi çalışmaya devam eder; canlı BTC/ETH/SOL fiyatları sahne döviz panosuna entegre görünür; giriş butonu mobilde 360px genişlikte kırılmadan çalışır; `LCP ≤ 2.5s`.
  - **Test yöntemi:** Masaüstü + mobil görünüm kontrolü, onay kutusu kilidi testi, ses kilidi açılış testi.
  - **Öncelik:** `P0`

- [ ] **A3 — Global Sayfa Geçişleri, Premium `BottomNav` & `TerminalHeader` Ses/Kalite Kontrol Merkezi**
  - **Mevcut durum:** `App.tsx` sekmeleri animasyonsuz değiştiriyor; `BottomNav.tsx` sıradan 5'li Lucide çubuk (`L71, L79` sürekli `animate-pulse`); `TerminalHeader.tsx` 7+ küçük butonu üst üste sıkıştırıyor ve ses/kalite ayarları çekmecesi yok.
  - **Tespit edilen eksiklik:** Sekme geçişlerinde akıcılık yok, mobil navigasyon oyun HUD kalitesinden uzak, kullanıcı ses mikserini / görsel kalite modunu / karakter seslerini yönetemiyor.
  - **İlgili mevcut dosyalar:** `src/frontend/components/BottomNav.tsx`, `src/frontend/components/TerminalHeader.tsx`, `src/frontend/components/BottomSheet.tsx`, `src/frontend/App.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `BottomNav.tsx`, `TerminalHeader.tsx`, `BottomSheet.tsx`, `App.tsx`; Oluştur: `src/frontend/components/AudioVisualSettingsSheet.tsx`.
  - **İstenen sonuç:** Framer Motion `LazyMotion` ile yumuşak 180ms sekme geçişleri, `layoutId` aktif göstergeli oyun-HUD mobil alt bar (`animate-pulse` temizlenmiş), sadeleştirilmiş `TerminalHeader` ve tek tıkla açılan **Ses, Karakter Sesi Önizleme & Grafik Kalite Ayarları** çekmecesi.
  - **Önerilen görsel/teknik çözüm:** `framer-motion` (`LazyMotion` + `domAnimation`) entegrasyonu; `BottomSheet` çıkış animasyonu (`AnimatePresence`); header'daki ikincil toggle'ların düzenli ayarlar çekmecesine taşınması.
  - **Bağımlılıklar:** `D2` (ses motoru ayarları), `A1` (`QualityTier`).
  - **Performans etkisi:** Düşük (~16 kB gz `LazyMotion`).
  - **Kabul kriterleri:** 5 sekme arası geçişte layout kayması (`CLS = 0`) yok; `BottomNav`'da gereksiz sürekli `animate-pulse` yok; ses/SFX/kalite tercihleri `localStorage`'a kaydedilir.
  - **Test yöntemi:** Tüm 5 sekme geçiş testi + mobil 390px dokunma hedefi (≥48px) doğrulaması + `tsc` & build.
  - **Öncelik:** `P0`

- [ ] **A4 — Fear Avatar Tutarlılığı & Markalı Boş / Yükleme / Bağlantı Kopuk / Hata Kurtarma Ekranları**
  - **Mevcut durum:** 5 bileşen (`DebtNetworkGraph.tsx:323`, `HeroGate.tsx:122`, `LiquidationHeatmap.tsx:96`, `TraderRadarChart.tsx:227`, `LiveCandlestickBoard.tsx:855`) hardcoded normal avatar kullanıyor; `ChartStatePanel` yalnızca dashed kutu; React `ErrorBoundary` yok.
  - **Tespit edilen eksiklik:** Korku/panik/kâr modundaki karakterler uygulama genelinde tutarlı görünmüyor; boş/offline/hata durumları görsel kimlikten yoksun.
  - **İstenen sonuç:** Tek merkezi `getTraderVisualPortrait(traderId, visualState)` yardımcısı ile tüm bileşenlerde senkron duygu portresi + özel illüstrasyonlu `Loading`, `Empty`, `Offline` ve `ErrorBoundary` bileşenleri.
  - **Önerilen görsel/teknik çözüm:** `avatars.ts` dosyasını 6 duygu durumunu (`idle`, `fear`, `profit`, `tilt`, `liquidated`, `talking`) destekleyecek şekilde genişlet; 5 hardcoded bileşeni buraya bağla; `ChartPrimitives.tsx` içine özel illüstrasyon desteği ve `TerminalErrorBoundary.tsx` ekle.
  - **İlgili mevcut dosyalar:** `src/frontend/utils/avatars.ts`, `src/frontend/components/ChartPrimitives.tsx`, `DebtNetworkGraph.tsx`, `LiquidationHeatmap.tsx`, `TraderRadarChart.tsx`, `LiveCandlestickBoard.tsx`, `src/frontend/main.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `avatars.ts`, `ChartPrimitives.tsx`, ilgili 5 bileşen, `main.tsx`; Oluştur: `src/frontend/components/TerminalErrorBoundary.tsx`.
  - **Bağımlılıklar:** `F2` (duygu portreleri), `F5` (durum illüstrasyonları).
  - **Performans etkisi:** İhmal edilebilir.
  - **Kabul kriterleri:** Uygulamada hardcoded `/avatars/` yolu kalmaz (yardımcı dışında); Çırak gönderildiğinde tüm grafik/kart/grafik rozetleri anında fear/panik portresine döner; hata simülasyonunda `TerminalErrorBoundary` temiz kurtarma sunar.
  - **Test yöntemi:** `grep -rn "/avatars/" src/frontend/components/` denetimi + birim test + manuel fear tetikleme kontrolü.
  - **Öncelik:** `P1`

---

### FAZ B — Scene & Page Transformation (Bölüm Bazlı Görsel Dönüşüm)

- [ ] **B1 — Piyasa (Market) Sekmesi: Sinematik Olay Hikâyesi, Balina Sahnesi & Veri Bağlantı Vurguları**
  - **Mevcut durum:** `LiveCandlestickBoard`, `MarketLiquidationMap`, `OrderbookDepthVisualizer`, `FundingOIMatrix` ve `LiquidationRadarVisualizer` quant olarak çok güçlü ancak büyük piyasa olayları (balina patlaması `$1M+`, büyük duvar kırılımı, likidasyon zinciri) yalnızca küçük banner ve düz kırmızı flash üretiyor.
  - **Tespit edilen eksiklik:** Gerçek piyasa verisi ile dekorasyonu karıştırmadan kritik piyasa anlarını görsel hikâyeye dönüştüren kurumsal oyun HUD katmanı yok.
  - **İstenen sonuç:** Mevcut `lightweight-charts` ve quant grafikleri korunarak: (1) `$1M+` gerçek balina likidasyonunda özel `whale-alert-emblem.webp` ile 3sn'lik sinematik HUD banner & radar şok halkası, (2) Grafikte seçilen olay/likidasyon kümesinden ilgili yan panele net görsel vurgu halkası, (3) `LivePnL.tsx`'teki sürekli titreyen `pnl-loss` yerine yalnızca PnL yön değiştirdiğinde parlayan veri-tetikli geçiş.
  - **Önerilen görsel/teknik çözüm:** `WhaleCinematicBanner.tsx` (gerçek `forceOrder` verisi + sembol/tutar/fiyat) + `LivePnL.tsx` & `LiquidationRadarVisualizer.tsx` görsel parlatma (gerçek veri sayılarını asla örtmeden).
  - **İlgili mevcut dosyalar:** `src/frontend/App.tsx`, `src/frontend/components/LivePnL.tsx`, `src/frontend/components/LiquidationRadarVisualizer.tsx`, `src/frontend/components/LiveCandlestickBoard.tsx`, `src/frontend/index.css`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: `src/frontend/components/WhaleCinematicBanner.tsx`; Güncelle: `App.tsx`, `LivePnL.tsx`, `LiquidationRadarVisualizer.tsx`, `index.css`.
  - **Bağımlılıklar:** `A1`, `F5` (`whale-alert-emblem.webp`).
  - **Performans etkisi:** Düşük — yalnızca gerçek olay geldiğinde kısa süreli animasyon çalışır.
  - **Kabul kriterleri:** Gerçek piyasa verisi ve simülasyon verisi rozetleri bozulmaz; sürekli `pnl-loss` titremesi kaldırılır; balina olayında banner mobilde ekranı kilitlemez ve 4sn sonra otomatik çekilir.
  - **Test yöntemi:** `tsc`, build, mevcut `test_faz3_whale.py` & `test_visual_intelligence.py` 35/35 geçiş + canlı smoke testi.
  - **Öncelik:** `P1`

- [ ] **B2 — Trader Dünyası: 2.5D Kahvehane Sahnesi Derinleştirme + Bölge Sanatı + Zenginleştirilmiş Analitik Hiyerarşisi**
  - **Mevcut durum:** `IsometricKahvehaneCanvas.tsx` düz geometrik elips/ızgara çiziyor; `YeraltiKahvehaneMap.tsx` 4 boş HTML kutusu; `TraderIntelligenceDashboard.tsx` düz monospace kart ızgarası; `TraderRoster.tsx`'te 3 adet sonsuz döngülü parlama (`fx-xray-scan`, `fx-bollinger-aura`, `fx-rocket-flame`).
  - **Tespit edilen eksiklik:** Kahvehane gerçek bir oyun mekânı gibi hissettirmiyor; `YeraltiKahvehaneMap` ile 2.5D sahne görsel olarak kopuk; analitik liderlik tablosunda görsel hiyerarşi ve karakter kimliği zayıf.
  - **İstenen sonuç:** (1) `IsometricKahvehaneCanvas`'ın zemin ve masa katmanının özel üretilmiş `kahvehane-table-felt.webp` + dinamik sıcak lamba ışığı + çay buharı/duman parçacıkları + olaya kamera odaklanma (zoom/pan) ile gerçek oyun ortamına yükseltilmesi, (2) `YeraltiKahvehaneMap` 4 bölgesinin özel bölge illüstrasyonlarıyla (`zones/*.webp`) zenginleştirilmesi, (3) `TraderIntelligenceDashboard` üstüne görsel podyum/sıralama kartları (1./2./3. madalya + canlı duygu portresi), (4) `TraderRoster`'daki sonsuz parlama sınıflarının yalnızca aktif açık pozisyon/olay değişimine bağlanması.
  - **Önerilen görsel/teknik çözüm:** Mevcut `IsometricKahvehaneCanvas.tsx` korunarak arka plan doku çizimi (`ctx.drawImage`), hafif parçacık havuzu (max 24 parçacık, düşük modda 0) ve kamera lerp hedefi (`targetZoom`, `targetFocusSeat`) eklenir; `YeraltiKahvehaneMap` ve `TraderIntelligenceDashboard` üst katmanları görsel olarak yenilenir.
  - **İlgili mevcut dosyalar:** `src/frontend/components/IsometricKahvehaneCanvas.tsx`, `src/frontend/components/YeraltiKahvehaneMap.tsx`, `src/frontend/components/TraderIntelligenceDashboard.tsx`, `src/frontend/components/TraderRoster.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: bu 4 bileşen (yeniden yazmadan evrimsel geliştirme).
  - **Bağımlılıklar:** `F1` (`kahvehane-table-felt.webp`), `F3` (`zones/*.webp`), `C1` (karakter animasyonları).
  - **Performans etkisi:** Orta — Canvas 30fps tavanı, `IntersectionObserver` + `document.hidden` duraklatma ve max 24 parçacık ile mobil 30fps korunur.
  - **Kabul kriterleri:** Mevcut tıklama, Çırak koşusu, tahsilat para küreleri ve risk ısı haritası eksiksiz çalışır; 4 bölgede özel görseller kırılmadan yüklenir; mobil FPS ≥ 28.
  - **Test yöntemi:** Masaüstü/mobil sahne etkileşim testi, `tsc` & build, mevcut backend/frontend testleri.
  - **Öncelik:** `P0`

- [ ] **B3 — Fitil Avı & Mahalle Kupası: Oyunlaştırılmış Aksiyon Arenası ve Sonuç Sahneleri**
  - **Mevcut durum:** `FitilAvi.tsx` ve `MahalleKupasi.tsx` tamamen metin/buton kartlarından oluşuyor; hiç görsel, mikro-grafik veya karakter tepkisi yok.
  - **Tespit edilen eksiklik:** Rekabet ve gerilim atmosferi görsel olarak yansıtılmıyor; tur kazanıldığında/kaybedildiğinde heyecan verici bir sonuç sahnesi ve karakter tepkisi yok.
  - **İstenen sonuç:** (1) Özel `arena-backdrop.webp` arka planlı canlı 10sn fiyat fitil sparkline + giriş fiyatı eşik çizgisi + son 3 saniye kalp atışı gerilim çubuğu, (2) Tur bitiminde 2.5sn'lik animasyonlu Zafer/Yenilgi sonuç sahnesi (`wick-win-emblem.webp` / `wick-loss-emblem.webp` + Fitilci Mehmet zafer portresi veya Selo Roket kayıp tepkisi + AI ses senkronu), (3) `MahalleKupasi` başlığında özel `mahalle-kupasi-trophy.webp` kupa amblemi ve liderlik podyumu vurgusu.
  - **Önerilen görsel/teknik çözüm:** `FitilAvi.tsx` içinde gerçek `ticks` geçmişini tutan 25 noktalı canlı SVG Fitil Sparkline + `FitilResultOverlay` bileşeni (tüm mevcut gerçek veri / kopukluk / soğuma kurallarına dokunmadan).
  - **İlgili mevcut dosyalar:** `src/frontend/components/FitilAvi.tsx`, `src/frontend/components/MahalleKupasi.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `FitilAvi.tsx`, `MahalleKupasi.tsx`; Oluştur: `src/frontend/components/FitilResultOverlay.tsx`.
  - **Bağımlılıklar:** `F4` (Fitil/Kupa görselleri), `F2` (duygu portreleri), `D2` (AI ses).
  - **Performans etkisi:** Düşük — saf SVG sparkline + Framer Motion sonuç kartı.
  - **Kabul kriterleri:** Mevcut `test_tur1_rules.py` ve `test_tur2_rules.py` kuralları %100 korunur; kopuk bağlantı/eski fiyat kilidi çalışır; her 10sn turda canlı fiyat çizgisi akar ve sonuç sahnesi net görünür.
  - **Test yöntemi:** Canlı 10sn tur oynama testi + soğuma testi + `pytest tests/test_tur1_rules.py tests/test_tur2_rules.py`.
  - **Öncelik:** `P1`

- [ ] **B4 — Senet Bölümü: Canlı Sayaçlar, Fiziksel Senet Kesme Modalı & Tahsilat Sahnesi**
  - **Mevcut durum:** `DebtNetworkGraph.tsx`, `EconomicSimulationSuite.tsx`, `WantedLedgerCards.tsx`, `DebtEndurancePanel.tsx`, `LoanModal.tsx` ve `DebtLedger.tsx` fonksiyonel ama `LoanModal` düz `<select>` formundan ibaret; `DebtEndurancePanel` düz metin; tahsilat/faiz artışı anında tatmin edici görsel mühür/sayaç tepkisi yok.
  - **Tespit edilen eksiklik:** Borç baskısı ve tahsilat atmosferi yeterince hissedilmiyor.
  - **İstenen sonuç:** (1) `LoanModal.tsx`'in görsel borçlu portre seçicisi + eskitilmiş dijital senet önizlemesi + `"SENEDİ İMZALAT"` tıklandığında kırmızı balmumu mühür (`senet-wax-seal.webp`) basma animasyonu ile yenilenmesi, (2) `DebtEndurancePanel.tsx` & `WantedLedgerCards.tsx` içinde animasyonlu bileşik faiz/borç dijital sayaç (`AnimatedNumber`) ve vade baskısına göre renk/portre geçişi, (3) `DebtNetworkGraph.tsx` içine seçili borçlu için duygu portreli ekonomik baskı kartı ve tahsilat anında kasaya altın akışı vurgusu.
  - **Önerilen görsel/teknik çözüm:** `AnimatedNumber.tsx` (tabular-nums yumuşak sayısal geçiş) + `LoanModal.tsx` görsel yenileme + `DebtNetworkGraph.tsx` & `WantedLedgerCards.tsx` mühür/doku katmanı.
  - **İlgili mevcut dosyalar:** `LoanModal.tsx`, `DebtEndurancePanel.tsx`, `WantedLedgerCards.tsx`, `DebtNetworkGraph.tsx`, `DebtLedger.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: `src/frontend/components/AnimatedNumber.tsx`; Güncelle: `LoanModal.tsx`, `DebtEndurancePanel.tsx`, `WantedLedgerCards.tsx`, `DebtNetworkGraph.tsx`.
  - **Bağımlılıklar:** `F5` (`senet-wax-seal.webp`, `wanted-stamp.webp`), `F1` (`senet-desk-texture.webp`).
  - **Performans etkisi:** Düşük.
  - **Kabul kriterleri:** Mevcut tüm borç/faiz/çırak/tahsilat komutları Supabase kuyruğuna eksiksiz düşer; `LoanModal` mobilde BottomSheet içinde kaydırmasız/temiz kullanılır.
  - **Test yöntemi:** `LoanModal` üzerinden gerçek komut gönderim kontrolü + `pytest tests/test_faz1.py tests/test_faz2.py`.
  - **Öncelik:** `P1`

- [ ] **B5 — Tekrar / Replay Bölümü: Sinematik Forensics HUD & Olay Anı Karakter Tepkileri**
  - **Mevcut durum:** `CandleReplay.tsx` 24 saatlik tam gün oluşturma, senkron olay/işlem/likidasyon noktaları, OI/Funding ve `-5/+5` Forensics kartını çalıştırıyor ancak görsel olarak ham bir SVG oynatıcı.
  - **Tespit edilen eksiklik:** Oynatma sırasında likidasyon veya büyük işlem anına gelindiğinde görsel darbe/vurgusu ve etkilenen karakterin canlı tepki portresi/sözü görünmüyor.
  - **İstenen sonuç:** Özel arşiv/forensics atmosferi (`replay-archive-bg.webp`), zaman çizelgesi üzerinde görsel olay önizleme etiketleri, imleç bir trader işlemine veya likidasyon anına geldiğinde yan kartta ilgili trader'ın duygu portresi + işlem hikayesi + opsiyonel sesli anlatımı ve likidasyon anında kontrollü kırmızı şok halkası.
  - **Önerilen görsel/teknik çözüm:** `CandleReplay.tsx` içine `ReplayCharacterReactionCard` yan/alt modülü + SVG üzerinde aktif olay halkası animasyonu eklenir (mevcut `evaluateReplayCandle` motoru değişmez).
  - **İlgili mevcut dosyalar:** `src/frontend/components/CandleReplay.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `src/frontend/components/CandleReplay.tsx`.
  - **Bağımlılıklar:** `F1` (`replay-archive-bg.webp`), `F2` (duygu portreleri).
  - **Performans etkisi:** Düşük.
  - **Kabul kriterleri:** 1x/2x/4x/8x hız kontrolü, `< Olay`/`Olay >` atlama, 24s gün oluşturma ve sanal pozisyon simülatörü eksiksiz çalışmaya devam eder; olay anında doğru trader portresi & özeti görünür.
  - **Test yöntemi:** Replay oynatma & olay atlama kontrolü + `pytest tests/test_tur3_replay.py`.
  - **Öncelik:** `P2`

---

### FAZ C — Living Characters (Yaşayan Karakterler, Duygular ve Lip-Sync)

- [ ] **C1 — Karakter Durum Makinesi & Çoklu Duygu Portre Sistemi (`idle` / `profit` / `fear` / `tilt` / `liquidated` / `talking`)**
  - **Mevcut durum:** `avatars.ts` yalnızca 2 durum biliyor (`normal` ve `fear`). Kârda zafer, tilt/öfke, likidasyon şoku veya konuşma hali görsel olarak ayırt edilemiyor.
  - **Tespit edilen eksiklik:** Karakterler finansal olaylara zengin yüz ifadeleriyle tepki veremiyor.
  - **İstenen sonuç:** Canlı PnL, mood, fear sayacı, son likidasyon ve aktif konuşma durumundan deterministik olarak 6 görsel durumu hesaplayan `resolveTraderExpression()` motoru ve bütün ekranlarda anında yansıyan portre geçişleri.
  - **Önerilen görsel/teknik çözüm:** `avatars.ts` içine deterministik öncelik sırası (`talking` > `liquidated` > `fear` > `tilt` > `profit` > `idle`) + `CharacterAvatar.tsx` yeniden kullanılabilir bileşeni (yumuşak crossfade + duygu çerçevesi + opsiyonel konuşma göstergesi).
  - **İlgili mevcut dosyalar:** `src/frontend/utils/avatars.ts`, `TraderRoster.tsx`, `IsometricKahvehaneCanvas.tsx`, `WantedLedgerCards.tsx`, `LiveQuotesTicker.tsx`, `NotificationFeed.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: `src/frontend/components/CharacterAvatar.tsx`; Güncelle: `src/frontend/utils/avatars.ts` ve portre gösteren bileşenler.
  - **Bağımlılıklar:** `F2` (24 yeni duygu/konuşma portresi).
  - **Performans etkisi:** Düşük — 256×256 WebP önbellekli görseller.
  - **Kabul kriterleri:** Kâr/zarar/tilt/korku/likidasyon durumlarında ilgili karakterin yüz ifadesi otomatik değişir; görsel yüklenemezse normal portreye sorunsuz düşer (`onError` fallback).
  - **Test yöntemi:** `resolveTraderExpression` için birim test + canlı state geçiş kontrolü.
  - **Öncelik:** `P0`

- [ ] **C2 — Gerçek Zamanlı Ses-Ağız Senkronizasyonu (Lip-Sync) & Konuşan Karakter Sahne Vurgusu**
  - **Mevcut durum:** Konuşma başladığında ekranda hiçbir karakterin ağzı hareket etmiyor, ses dalgası çıkmıyor ve kimin konuştuğu görsel olarak vurgulanmıyor (yalnızca `IsometricKahvehaneCanvas` tıklamada alt kutu açıyor).
  - **Tespit edilen eksiklik:** Kullanıcının özellikle vurguladığı **doğal ağız senkronizasyonu** ve konuşan karakterin canlı vurgusu tamamen `EKSİK`.
  - **İstenen sonuç:** Bir karakter konuştuğunda: (1) Web Audio `AnalyserNode` (AI ses dosyaları için) veya kelime-sınır tahmini (`onboundary` yedek) üzerinden anlık ses genliği (`0..1`) üretilir, (2) `CharacterAvatar` ve `IsometricKahvehaneCanvas` üzerinde kapalı/yarı-açık/açık ağız karesi + canlı mini ses dalgası çubukları gerçek zamanlı senkronize edilir, (3) Ekran köşesinde tıklanabilir/susturulabilir **Canlı Konuşan Karakter HUD'u** (`ActiveSpeakerHud`) belirir.
  - **Önerilen görsel/teknik çözüm:** `voiceBus.ts` (aktif konuşmacı, metin, duygu, `amplitude` `0..1` akışı) + `ActiveSpeakerHud.tsx` (portre, lip-sync katmanı, canlı 7-çubuklu ses dalgası, tek tıkla "Sustur / Atla" butonu) + `IsometricKahvehaneCanvas` içinde konuşan koltuğa spot ışığı & konuşma balonu.
  - **İlgili mevcut dosyalar:** `src/frontend/utils/tts.ts`, `src/frontend/components/IsometricKahvehaneCanvas.tsx`, `src/frontend/components/LiveQuotesTicker.tsx`, `src/frontend/App.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: `src/frontend/utils/voiceBus.ts`, `src/frontend/components/ActiveSpeakerHud.tsx`; Güncelle: `CharacterAvatar.tsx`, `IsometricKahvehaneCanvas.tsx`, `App.tsx`.
  - **Bağımlılıklar:** `D2` (Web Audio tabanlı yeni ses motoru), `C1`, `F2` (`*_talk.webp` kareleri).
  - **Performans etkisi:** Düşük — `AnalyserNode` FFT size 128 yalnızca ses oynarken okunur, sessizken 0 CPU.
  - **Kabul kriterleri:** Ses genliği arttığında ağız karesi ve ses dalgası anlık tepki verir; ses bittiğinde 150ms içinde ağzı kapanır; "Sustur" tıklandığında hem ses hem animasyon anında durur.
  - **Test yöntemi:** Her 6 karakter için ses testi + `prefers-reduced-motion` altında sadeleştirilmiş dalga kontrolü.
  - **Öncelik:** `P0`

- [ ] **C3 — Kahvehane İçi Canlı Karakter Idle Davranışları & Karakterler Arası Etkileşimler**
  - **Mevcut durum:** `IsometricKahvehaneCanvas.tsx` portreleri koltuklarda sabit daireler olarak çiziyor; yalnızca Çırak yürüyüşü ve tahsilat para küreleri hareketli.
  - **Tespit edilen eksiklik:** Idle nefes alma, kâr/zarar tepkisi (masaya yumruk / koltuktan zıplama / baş sallama), likidasyon anında duman/sandalye sarsıntısı ve karakterler arası görsel etkileşim (örn. Selo likide olunca Madam Sevil'in soğukkanlı yorum balonu veya Tefeci'nin bakış hattı) yok.
  - **İstenen sonuç:** Kahvehane sahnesindeki 5 karakterin ve Tefeci Reis'in canlı piyasa verisine göre organik hareketler, tepki baloncukları ve etkileşim çizgileri sergilemesi.
  - **Önerilen görsel/teknik çözüm:** `IsometricKahvehaneCanvas.tsx` koltuk nesnelerine hafif faz-kaymalı idle nefes (`scaleY` ±2% + hafif dikey bob), olay tetikli reaksiyon animasyonu (0.8s zıplama / sarsıntı / duman halkası) ve iki koltuk arası kısa etkileşim yayı eklenir.
  - **İlgili mevcut dosyalar:** `src/frontend/components/IsometricKahvehaneCanvas.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `src/frontend/components/IsometricKahvehaneCanvas.tsx`.
  - **Bağımlılıklar:** `B2`, `C1`, `C2`.
  - **Performans etkisi:** Düşük — mevcut tek Canvas `render()` döngüsü içinde hesaplanır, ekstra DOM düğümü oluşturmaz.
  - **Kabul kriterleri:** Hiçbir olay yokken bile karakterler hafif nefes/yaşam belirtisi gösterir; likidasyon/büyük kâr anında yalnızca ilgili karakter belirgin reaksiyon verir; düşük donanım modunda idle hareketi durdurulur.
  - **Test yöntemi:** Canlı sahne gözlemi + Chrome DevTools Performance CPU/FPS kaydı (`DOĞRULANMALI` canlı cihazda).
  - **Öncelik:** `P1`

---

### FAZ D — AI Voice Revolution (Yapay Zekâ Seslendirme Sistemi)

- [ ] **D1 — 6 Karakter Türkçe AI Ses Seçimi, Karşılaştırma & Ajan Tarafından Statik Ses Bankası Üretimi**
  - **Mevcut durum:** `src/frontend/utils/streetDialogue.ts` 53 kaliteli Türkçe sokak repliği içeriyor ancak bunların hiçbiri gerçek AI ses dosyası olarak üretilmemiş; tümü tarayıcı `SpeechSynthesis` ile okunuyor.
  - **Tespit edilen eksiklik:** Doğal, karakterine özgü, duygulu Türkçe AI seslendirme yok; ElevenLabs / Google Chirp 3 HD / OpenAI gerçek Türkçe karakter kıyaslaması yapılmamış.
  - **İstenen sonuç:** 6 karakter (Selo, Mehmet, Nuri, Kemal, Sevil, Tefeci) için birbirinden kesinlikle ayırt edilen, doğal Türkçe konuşan AI ses kimliklerinin belirlenmesi ve tüm `STREET_BANKS` + açılış/tanıtım repliklerinin statik AI ses bankası (`public/audio/voices/`) + manifest (`voiceManifest.json`) olarak üretilmesi.
  - **Önerilen görsel/teknik çözüm:** (1) Ajanın yerleşik ses üretim araçları (`add_voice` ile 6 benzersiz `tr` sesi audition + `generate_speech` ile replik seti üretimi, MP3 64kbps mono sıkıştırma) ile sıfır çalışma maliyetli Katman 0 AI ses bankasını oluştur, (2) Paralel olarak ElevenLabs (`eleven_flash_v2_5`/`v3`) ve Google Cloud `Chirp 3: HD` (`tr-TR`) üzerinde aynı 6 replikle A/B dinleme raporu hazırla (OpenAI `gpt-4o-mini-tts` 6 Ocak 2027 kapanış riski nedeniyle dinamik ana sağlayıcı olarak seçilmez).
  - **İlgili mevcut dosyalar:** `src/frontend/utils/streetDialogue.ts`, `src/frontend/utils/tts.ts`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: `public/audio/voices/{selo,mehmet,nuri,kemal,sevil,tefeci}/*.mp3`, `src/frontend/utils/voiceManifest.ts`.
  - **Bağımlılıklar:** Kullanıcı ses seçimi onayı (`add_voice` audition).
  - **Performans etkisi:** Çok olumlu — talep anında (lazy) yüklenen ~25 KB MP3 dosyaları; ilk sayfa yüküne **0 KB** ekler.
  - **Kabul kriterleri:** 6 karakterin her biri farklı gerçek AI sesine sahip; tüm 8 `StreetEventKind` bankası + HeroGate açılışı AI sesle çalar; tek bir dosya 45 KB'ı geçmez.
  - **Test yöntemi:** Her karakterden en az 2 olay repliği dinleme testi + manifest bütünlük doğrulama scripti.
  - **Öncelik:** `P0`

- [ ] **D2 — Sağlayıcı-Bağımsız `VoiceOrchestrator`, Öncelikli Kuyruk & Web Audio Oynatma Motoru**
  - **Mevcut durum:** `src/frontend/utils/tts.ts` doğrudan `window.speechSynthesis.cancel()` / `speak()` çağırıyor; kuyruk, öncelik, spam kısıtlama, önbellek ve yaşam döngüsü olayı yok.
  - **Tespit edilen eksiklik:** Dinamik/statik AI ses oynatma, sağlayıcı değiştirilebilirliği, öncelikli kesme politikası ve lip-sync genlik yayını yok.
  - **İstenen sonuç:** `TtsProviderAdapter` arayüzü etrafında çalışan merkezi `VoiceOrchestrator`:
    - **Adaptör Zinciri:** `StaticBankAdapter` (Katman 0) → `DynamicEdgeTtsAdapter` (Katman 1, SHA-256 cache'li) → `WebSpeechFallbackAdapter` (Katman 2, yalnızca çevrimdışı/hata yedeği).
    - **Öncelik Seviyeleri:** `P0_CRITICAL` (Balina `$1M+`, Likidasyon — mevcut düşük öncelikli konuşmayı yumuşak fade-out ile keser) > `P1_ACTION` (Kullanıcı komutu: Çırak, Tahsilat, Fitil sonucu) > `P2_AMBIENT` (Periyodik piyasa/momentum sözü — mevcut konuşmayı asla kesmez, kuyruk doluysa düşer).
    - **Anti-Spam & Cooldown:** Global min 4sn bekleme (`P0` hariç), aynı olay türü için 15sn, aynı metin için 60sn tekrar engeli.
    - **Web Audio Pipeline:** `AudioContext` + `GainNode` (ayrı AI ses düzeyi) + `AnalyserNode` (lip-sync RMS genlik yayını) + tek tıkla `stopCurrent()` / `clearQueue()`.
  - **Önerilen görsel/teknik çözüm:** Mevcut `speakAs` ve `speakStreetEvent` dış API imzaları geriye dönük uyumlu tutulup iç motor `VoiceOrchestrator` üzerine geçirilir (`App.tsx` ve diğer 5 bileşende kırılma sıfır olur).
  - **İlgili mevcut dosyalar:** `src/frontend/utils/tts.ts`, `src/frontend/utils/sfx.ts`, `src/frontend/App.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: `src/frontend/utils/voiceOrchestrator.ts`, `src/frontend/utils/ttsAdapters.ts`; Güncelle: `src/frontend/utils/tts.ts`, `src/frontend/App.tsx` (tekrarlanan 3 Çırak cümlesi + olay öncelik etiketleri).
  - **Bağımlılıklar:** `D1`, `C2` (`voiceBus.ts`).
  - **Performans etkisi:** Düşük — `AudioBuffer` LRU max 30 klip, kullanılmayan buffer'lar serbest bırakılır.
  - **Kabul kriterleri:** Balina olayı piyasa fısıltısını yumuşak keser; piyasa fısıltısı balina anonsunu kesemez; çevrimdışı simülasyonda Web Speech fallback hatasız devreye girer; iOS/Android ses kilidi ilk dokunuşta açılır.
  - **Test yöntemi:** Kuyruk/öncelik/cooldown deterministik birim testleri + manuel ses kesme & offline fallback testi.
  - **Öncelik:** `P0`

- [ ] **D3 — Dinamik Metinler İçin Backend TTS Proxy & SHA-256 Önbellek Katmanı (`tefeci-worker/tts`)**
  - **Mevcut durum:** `supabase/functions/tefeci-worker/index.ts` yalnızca `/health`, `/candles` ve simülasyon tick'i sunuyor; dinamik AI TTS proxy yok (API anahtarları asla frontend'e konulamaz).
  - **Tespit edilen eksiklik:** Canlı fiyat/tutar içeren dinamik cümleler için güvenli sunucu-taraflı TTS sentezi ve kalıcı önbellekleme yok.
  - **İstenen sonuç:** `POST /tts` (`{ speaker, text, emotion }`) endpoint'i: metin+karakter+duygu SHA-256 hash'i ile önce Supabase Storage `tts-cache` kovasına bakar; varsa doğrudan önbellekli ses URL'sini döner (`0` API çağrısı), yoksa konfigüre edilmiş sağlayıcıyı (`elevenlabs` veya `google_chirp3`) çağırıp kovaya kaydeder. Günlük karakter bütçe koruması (rate limit + cap) içerir.
  - **Önerilen görsel/teknik çözüm:** `tefeci-worker` içine modüler sağlayıcı adapter fonksiyonları + Supabase Storage cache + günlük harcama/karakter tavanı koruyucusu (API anahtarı yalnızca Supabase Edge Secret olarak, kullanıcı sağladığında etkinleşir; secret yoksa otomatik Katman 0/2'ye düşer).
  - **İlgili mevcut dosyalar:** `supabase/functions/tefeci-worker/index.ts`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `supabase/functions/tefeci-worker/index.ts`; Oluştur: `supabase/functions/tefeci-worker/ttsProvider.ts`.
  - **Bağımlılıklar:** `D2`, kullanıcının seçeceği dinamik sağlayıcı API anahtarı (opsiyonel — anahtarsız Katman 0 statik AI ses bankası tam çalışır).
  - **Performans etkisi:** Önbellek hit'inde `<120ms`; miss'te streaming/ilk byte `<500ms`.
  - **Kabul kriterleri:** Aynı dinamik metin ikinci kez istendiğinde harici TTS API'ye 0 istek gider; secret tanımlı değilse 503 yerine temiz fallback sinyali döner; API anahtarı hiçbir zaman client bundle'a sızmaz.
  - **Test yöntemi:** Cache hit/miss & rate-limit testi + secret sızıntı taraması.
  - **Öncelik:** `P1`

- [ ] **D4 — Karakter Ses Önizleme & Karşılaştırma Paneli (`VoiceStudioDrawer`)**
  - **Mevcut durum:** Kullanıcı karakter seslerini dinleyip karşılaştıramıyor; ses/SFX ayrı seviye ayarı yok.
  - **Tespit edilen eksiklik:** Seslendirme deneyiminin keşfedilebilirliği ve kullanıcı kontrolü eksik.
  - **İstenen sonuç:** `AudioVisualSettingsSheet` içinde 6 karakterin portresi, kişilik etiketi, canlı duygu seçicisi (`Kâr` / `Likidasyon` / `Baskı`), "Dinle" önizleme butonu, canlı ses dalgası ve ayrı **AI Ses / SFX / Otomatik Anons Yoğunluğu** (Sadece Kritik · Dengeli · Tam Sohbet) kontrolleri.
  - **Önerilen görsel/teknik çözüm:** `AudioVisualSettingsSheet.tsx` içinde `VoiceStudioSection` sekmesi — doğrudan `VoiceOrchestrator` ve `voiceBus` ile senkronize.
  - **İlgili mevcut dosyalar:** `src/frontend/components/TerminalHeader.tsx`, `src/frontend/components/BottomSheet.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: `src/frontend/components/VoiceStudioSection.tsx`; Güncelle: `AudioVisualSettingsSheet.tsx`.
  - **Bağımlılıklar:** `D1`, `D2`, `C2`, `A3`.
  - **Performans etkisi:** İhmal edilebilir (yalnızca çekmece açıldığında render edilir).
  - **Kabul kriterleri:** 6 karakterin her biri tek tıkla dinlenebilir; "Sadece Kritik" seçildiğinde yalnızca Balina/Likidasyon/Kullanıcı komutu seslendirilir; mobilde tam erişilebilir.
  - **Test yöntemi:** Manuel 6-karakter ses önizleme + ses yoğunluk filtresi kontrolü.
  - **Öncelik:** `P1`

---

### FAZ E — Cinematic Animations (Gelişmiş Sahne, Kamera, Parçacık & Olay Animasyonları)

- [ ] **E1 — Paylaşımlı Parçacık & Işık Motoru (`AmbientParticleEngine`)**
  - **Mevcut durum:** Yalnızca `canvas-confetti` tek seferlik patlama için kullanılıyor; kahvehane dumanı/çay buharı, sıcak lamba ışık konisi, tahsilat altın kıvılcımları ve balina şok dalgası parçacık sistemi yok.
  - **Tespit edilen eksiklik:** Sahne derinliği ve canlı ortam hissi eksik.
  - **İstenen sonuç:** Sıfır GC baskılı (object-pool tabanlı) hafif 2D parçacık motoru; `HeroGate` yağmur/toz ışığı ve `IsometricKahvehaneCanvas` çay buharı + likidasyon kıvılcımı + tahsilat altın tozu efektlerini tek motorla yönetir.
  - **Önerilen görsel/teknik çözüm:** `src/frontend/utils/particlePool.ts` (önceden ayrılmış sabit dizi, `QualityTier`'a göre 0 / 16 / 40 parçacık tavanı).
  - **İlgili mevcut dosyalar:** `src/frontend/components/IsometricKahvehaneCanvas.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: `src/frontend/utils/particlePool.ts`; Güncelle: `IsometricKahvehaneCanvas.tsx`, `HeroAmbientCanvas.tsx`.
  - **Bağımlılıklar:** `A1`, `B2`.
  - **Performans etkisi:** Çok düşük — sabit dizi allocation, `low` modda tamamen kapalı.
  - **Kabul kriterleri:** 5 dakikalık kesintisiz çalışmada bellek artışı yok (heap sabit); `prefers-reduced-motion` altında 0 parçacık çizilir.
  - **Test yöntemi:** Chrome DevTools Memory snapshot & FPS ölçümü (`DOĞRULANMALI`).
  - **Öncelik:** `P2`

- [ ] **E2 — Olay Bazlı Kamera Odaklanması & Sinematik Olay Yönetmeni (`CameraRig` on 2.5D Canvas)**
  - **Mevcut durum:** `IsometricKahvehaneCanvas` her zaman sabit tek bir kadrajda duruyor; bir trader likide olduğunda veya Çırak kapısına dayandığında kamera tepki vermiyor.
  - **Tespit edilen eksiklik:** Olay anlarında sinematik odak ve dramatik yönlendirme eksik.
  - **İstenen sonuç:** Çırak baskını, büyük tahsilat veya likidasyon anında Canvas kamerasının 1.12x–1.18x yumuşak ease-out ile ilgili koltuğa kayması (1.8sn odaklanıp ardından yumuşakça genel masa kadrajına dönmesi) + kullanıcının tek tıkla herhangi bir karaktere odaklanabilmesi.
  - **Önerilen görsel/teknik çözüm:** `IsometricKahvehaneCanvas` içine lerp tabanlı `cameraState = { x, y, zoom, targetX, targetY, targetZoom }` dönüşümü (`ctx.translate` + `ctx.scale`); `prefers-reduced-motion` modunda anında devre dışı.
  - **İlgili mevcut dosyalar:** `src/frontend/components/IsometricKahvehaneCanvas.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `IsometricKahvehaneCanvas.tsx`.
  - **Bağımlılıklar:** `B2`, `C3`, `A1`.
  - **Performans etkisi:** İhmal edilebilir (yalnızca 1 adet 2D matris dönüşümü).
  - **Kabul kriterleri:** Tıklama koordinat hesabı (`handleCanvasClick`) aktif kamera zoom/pan matrisinin tersiyle doğru eşleşir; kamera asla sahne sınırları dışına taşmaz.
  - **Test yöntemi:** Zoom sırasında koltuk tıklama isabet testi + reduced-motion testi.
  - **Öncelik:** `P2`

- [ ] **E3 — Ses-Görsel Mikro Etkileşim Senkronizasyonu (Grafik & UI Tepkileri)**
  - **Mevcut durum:** `sfx.ts` (nakit sesi, siren, çırak kapı vurma, tıklama) ile UI/Canvas animasyonları ayrı ayrı manuel çağrılıyor; bazı yerlerde ses çalıyor ama görsel karşılığı yok (veya tersi).
  - **Tespit edilen eksiklik:** Bütünleşik görsel-işitsel geri bildirim koreografisi yok.
  - **İstenen sonuç:** `CinematicDirector.emit("debt_collect", { traderId, amount })` gibi tek bir çağrının hem SFX + AI sesi + Canvas nakit akışı + sayaç parlaması + hafif haptic titreşimi milisaniye uyumlu tetiklemesi.
  - **Önerilen görsel/teknik çözüm:** `App.tsx` içindeki dağınık `playCashRegister` + `triggerVisualFx` + `speakAs` + `hapticMedium` bloklarını `CinematicDirector` olay profillerinde birleştir.
  - **İlgili mevcut dosyalar:** `src/frontend/App.tsx`, `src/frontend/utils/sfx.ts`, `src/frontend/utils/haptics.ts`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `src/frontend/utils/cinematicDirector.ts`, `src/frontend/App.tsx`.
  - **Bağımlılıklar:** `A1`, `D2`, `B4`.
  - **Performans etkisi:** Pozitif — `App.tsx` karmaşıklığını ve mükerrer state güncellemelerini azaltır.
  - **Kabul kriterleri:** 6 ana aksiyonda (Tahsilat, Çırak, Faiz Katla, Balina, Likidasyon, Fitil Zaferi) görsel + ses + haptic tek kaynaklı ve senkron çalışır.
  - **Test yöntemi:** Her 6 aksiyonun uçtan uca tetikleme kontrolü.
  - **Öncelik:** `P2`

---

### FAZ F — Asset Production (Ajan Tarafından Özel Görsel & Ses Varlık Üretimi)

- [ ] **F1 — Özel Mekân & Sekme Sahne İllüstrasyonları Üretimi (5 Sahne × Desktop/Mobil WebP)**
  - **Mevcut durum:** `public/` altında yalnızca `avatars/` klasörü var; sıfır mekân/arka plan görseli mevcut.
  - **Tespit edilen eksiklik:** Giriş ekranı, 2.5D kahvehane masası, senet masası ve replay arşivi için özel sanat eseri yok.
  - **İstenen sonuç:** TAO'nun İstanbul Yeraltı Kahvehanesi & Quant Terminal sanat yönetmenliğiyle birebir uyumlu 5 özgün sahne görseli (`hero-kahvehane-bg`, `kahvehane-table-felt`, `market-desk-ambient`, `senet-desk-texture`, `replay-archive-bg`) — her biri desktop + mobil optimize WebP.
  - **Önerilen görsel/teknik çözüm:** `generate_image` ile tek tutarlı stil kılavuzunda üretim + Python PIL ile `1600×900` (desktop) & `800×450` (mobil) WebP optimizasyonu.
  - **İlgili mevcut dosyalar:** `public/` dizini.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: `public/scenes/*.webp`.
  - **Bağımlılıklar:** Yok (ilk üretim adımı).
  - **Performans etkisi:** Kontrollü — her dosya ≤ 140 KB (mobil ≤ 55 KB), lazy loading.
  - **Kabul kriterleri:** Tüm sahnelerde aynı renk sıcaklığı ve sanat dili tutarlı; Vercel prod'da tamamı HTTP 200; metin okunabilirliğini bozacak yüksek kontrast karmaşası yok.
  - **Test yöntemi:** Görsel inceleme (`read_file`) + dosya boyutu bütçe kontrolü + HTTP 200 smoke testi.
  - **Öncelik:** `P0`

- [ ] **F2 — Karakter Duygu & Konuşma (Lip-Sync) Portre Seti Üretimi (24+ Yeni WebP)**
  - **Mevcut durum:** `public/avatars/` altında 12 dosya var (7 normal + 5 fear).
  - **Tespit edilen eksiklik:** `profit`, `tilt`, `liquidated` ve konuşma ağzı açık (`talk`) kareleri yok; Tefeci Reis'in öfke/tahsilat ve Çırak'ın baskın varyasyonu yok.
  - **İstenen sonuç:** Mevcut portreler referans (`images: [...]`) alınarak her karakterin kimliği %100 korunmuş 24+ yeni duygu/konuşma WebP karesi (`256×256`, ≤ 28 KB).
  - **Önerilen görsel/teknik çözüm:** `generate_image` image-to-image referans modu ile karakter yüz tutarlılığını koruyarak üretim + PIL ile `256×256` WebP dönüştürme.
  - **İlgili mevcut dosyalar:** `public/avatars/*.webp`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: `public/avatars/{selo,mehmet,nuri,kemal,sevil,tefeci}_{profit,tilt,liquidated,talk}.webp`.
  - **Bağımlılıklar:** Yok.
  - **Performans etkisi:** Düşük (~650 KB toplam, yalnızca aktif kullanılanlar tarayıcıya iner).
  - **Kabul kriterleri:** Her karakterin tüm duygu karelerinde aynı yüz/kıyafet/renk kimliği korunur; normal↔talk geçişinde yüz kayması (jitter) olmaz.
  - **Test yöntemi:** Yan yana görsel inceleme (`read_file`) + boyut & HTTP 200 kontrolü.
  - **Öncelik:** `P0`

- [ ] **F3 — Kahvehane 4 Bölge Özel İllüstrasyonu (`public/zones/*.webp`)**
  - **Mevcut durum:** `YeraltiKahvehaneMap.tsx` yalnızca CSS degrade kutuları gösteriyor.
  - **Tespit edilen eksiklik:** 4 mekân bölgesinin görsel kimliği yok.
  - **İstenen sonuç:** `likidasyon-cukuru.webp`, `tefeci-masasi.webp`, `kaldirac-masasi.webp` ve `cay-ocagi.webp` (her biri `640×360`, ≤ 45 KB WebP).
  - **Önerilen görsel/teknik çözüm:** `generate_image` ile aynı kahvehane evreninden 4 ayrı perspektif oda/köşe sahnesi + WebP optimizasyonu.
  - **İlgili mevcut dosyalar:** `src/frontend/components/YeraltiKahvehaneMap.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: `public/zones/*.webp`.
  - **Bağımlılıklar:** `F1` stil uyumu.
  - **Performans etkisi:** Çok düşük (~160 KB toplam, `traders` sekmesinde lazy-load).
  - **Kabul kriterleri:** 4 bölge kartı üstündeki metinler rahat okunur; görseller mobilde kırpılmadan oturur.
  - **Test yöntemi:** Görsel inceleme + boyut/HTTP 200 kontrolü.
  - **Öncelik:** `P1`

- [ ] **F4 — Fitil Avı & Mahalle Kupası Özel Görsel Paketi (`public/fitil/*.webp`)**
  - **Mevcut durum:** `FitilAvi.tsx` ve `MahalleKupasi.tsx` sıfır görsel içeriyor.
  - **Tespit edilen eksiklik:** Aksiyon arenası, kupa ödülü ve zafer/yenilgi sahneleri için özel sanat eseri yok.
  - **İstenen sonuç:** `arena-backdrop.webp`, `wick-win-emblem.webp`, `wick-loss-emblem.webp`, `mahalle-kupasi-trophy.webp` (her biri ≤ 45 KB WebP).
  - **Önerilen görsel/teknik çözüm:** `generate_image` + PIL WebP optimizasyonu.
  - **İlgili mevcut dosyalar:** `FitilAvi.tsx`, `MahalleKupasi.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: `public/fitil/*.webp`.
  - **Bağımlılıklar:** `F1` stil uyumu.
  - **Performans etkisi:** Çok düşük (yalnızca `fitil` sekmesinde yüklenir).
  - **Kabul kriterleri:** Kupa amblemi ve sonuç rozetleri karanlık arka planla temiz kaynaşır; her dosya ≤ 45 KB.
  - **Test yöntemi:** Görsel inceleme + boyut kontrolü.
  - **Öncelik:** `P1`

- [ ] **F5 — Senet, Balina, Mühür & Boş/Kopuk/Hata UI İllüstrasyon Paketi (`public/ui/*.webp`)**
  - **Mevcut durum:** Tüm uyarı, boş, kopuk ve hata durumları yalnızca Lucide ikonlarıyla gösteriliyor.
  - **Tespit edilen eksiklik:** Marka kimliğine sahip özel UI amblem ve durum görselleri yok.
  - **İstenen sonuç:** `senet-wax-seal.webp`, `wanted-stamp.webp`, `whale-alert-emblem.webp`, `offline-lantern.webp`, `empty-tea-glass.webp`, `error-fuse.webp` (6 adet `384×384` WebP, her biri ≤ 30 KB).
  - **Önerilen görsel/teknik çözüm:** `generate_image` + PIL WebP sıkıştırma.
  - **İlgili mevcut dosyalar:** `ChartPrimitives.tsx`, `LoanModal.tsx`, `WantedLedgerCards.tsx`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: `public/ui/*.webp`.
  - **Bağımlılıklar:** Yok.
  - **Performans etkisi:** İhmal edilebilir (lazy-loaded).
  - **Kabul kriterleri:** 6 özel UI görseli karanlık arayüzde temiz kenarlı görünür ve boyut bütçesini aşmaz.
  - **Test yöntemi:** Görsel inceleme + boyut & HTTP 200 kontrolü.
  - **Öncelik:** `P1`

---

### FAZ G — Mobile & Performance (Mobil Optimizasyon, Kod Bölme & Kaynak Yönetimi)

- [ ] **G1 — Sekme Bazlı `React.lazy` Kod Bölme & `App.tsx` Modülerleştirme**
  - **Mevcut durum:** `src/frontend/App.tsx` **1.930 satır** ve 5 sekmedeki bütün bileşenleri (`CandleReplay`, `FitilAvi`, `MahalleKupasi`, `EconomicSimulationSuite`, `TraderIntelligenceDashboard`) ilk açılışta eager import ediyor (`index` chunk ~358 kB / 100.6 kB gz).
  - **Tespit edilen eksiklik:** İlk açılışta kullanılmayan sekmelerin kodu da parse edilip indiriliyor; yeni animasyon ve ses özellikleri eklendikçe başlangıç yükü büyür.
  - **İstenen sonuç:** `traders`, `fitil`, `debts`, `replay` sekmelerinin ve ayarlar çekmecesinin `React.lazy` + markalı `Suspense` fallback ile bölünmesi; başlangıç `index` chunk'ının ≤ 70 kB gz altına inmesi.
  - **Önerilen görsel/teknik çözüm:** Sekme panellerini `src/frontend/views/{MarketView,TradersView,FitilView,DebtsView,ReplayView}.tsx` altında toplayıp `React.lazy` ile yükle (hiçbir iş mantığı veya Supabase akışı değişmez).
  - **İlgili mevcut dosyalar:** `src/frontend/App.tsx`, `vite.config.ts`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Oluştur: `src/frontend/views/*.tsx`; Güncelle: `src/frontend/App.tsx`.
  - **Bağımlılıklar:** `A3`, `A4`.
  - **Performans etkisi:** Çok yüksek pozitif — mobil TTI (Time to Interactive) belirgin biçimde kısalır.
  - **Kabul kriterleri:** `npm run build` 0 uyarı verir; ana `index` chunk gzip boyutu mevcut 100.6 kB'den ≤ 70 kB'ye düşer; tüm 5 sekme sorunsuz açılır.
  - **Test yöntemi:** `npm run build` chunk boyut raporu + 5 sekme geçiş smoke testi.
  - **Öncelik:** `P1`

- [ ] **G2 — Mobil DPR, Düşük Donanım Modu, Arka Plan Duraklatma & Bellek/Ses Kilit Denetimi**
  - **Mevcut durum:** `IsometricKahvehaneCanvas` visibility/hidden/30fps korumasına sahip, ancak yeni eklenecek `HeroAmbientCanvas`, `ActiveSpeakerHud`, `AudioBuffer` önbelleği ve `crt-scanlines-overlay` için merkezi donanım/pil bütçesi ve iOS/Android ses kilit testi yok.
  - **Tespit edilen eksiklik:** Düşük donanımlı telefonlarda GPU aşırı yükü ve uzun oturumlarda ses buffer birikimi riski.
  - **İstenen sonuç:** Merkezi `QualityTier` (`high`/`balanced`/`low`) algılaması, mobilde Canvas DPR ≤ 1.5 tavanı, `document.hidden` olduğunda tüm Canvas + ses kuyruğu duraklatma, `AudioBuffer` LRU 30 klip tavanı ve iOS Safari/Chrome Android tek dokunuşta ses kilidi açma doğrulaması.
  - **Önerilen görsel/teknik çözüm:** `cinematicDirector.ts` içine otomatik FPS izleyici (10 saniye boyunca ortalama <20fps ölçerse kullanıcıya sessizce `balanced` → `low` kademesine inme) + `voiceOrchestrator.ts` LRU bellek temizleyici.
  - **İlgili mevcut dosyalar:** `IsometricKahvehaneCanvas.tsx`, `src/frontend/utils/motion.ts`, `src/frontend/index.css`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: `cinematicDirector.ts`, `voiceOrchestrator.ts`, `IsometricKahvehaneCanvas.tsx`, `HeroAmbientCanvas.tsx`.
  - **Bağımlılıklar:** `A1`, `D2`, `E1`.
  - **Performans etkisi:** Yüksek pozitif — mobil ısınma ve pil tüketimini kontrol altına alır.
  - **Kabul kriterleri:** Sekme arka plana alınınca CPU kullanımı sıfıra yakın; `low` modda tüm parçacık/blur/CRT efektleri kapalı; 100 ardışık ses oynatmada LRU cache boyutu ≤ 30 klip.
  - **Test yöntemi:** LRU cache birim testi + gerçek mobil cihaz/tarayıcı doğrulaması (`DOĞRULANMALI`).
  - **Öncelik:** `P1`

---

### FAZ H — Final Polish (Bütün Ekranların Son Görsel Kalite Kontrolü & Canlı Doğrulama)

- [ ] **H1 — Uçtan Uca Görsel Tutarlılık, Okunabilirlik, Neon/Gürültü Temizliği & Regresyon Denetimi**
  - **Mevcut durum:** Önceki fazlarda kısmi neon temizliği yapıldı ancak `BottomNav.tsx:71,79`, `TraderRoster.tsx:47` (`animate-pulse`), `TraderRoster.tsx` sonsuz `fx-*` sınıfları ve `LiveQuotesTicker.tsx:66` hâlâ sürekli yanıp sönen sınıflar barındırıyor.
  - **Tespit edilen eksiklik:** Tüm ekranları tek standartta (Bölüm 9'daki 10 kalite kriteri) doğrulayan son görsel denetim ve regresyon geçişi gerekiyor.
  - **İstenen sonuç:** 5 sekme + HeroGate + tüm modallerin masaüstü (`1440px`), tablet (`768px`) ve mobil (`390px`) kırılımlarında kusursuz görünmesi; 0 kırık görsel/ses; 0 gereksiz sürekli animasyon; tüm veri doğruluğu ve simülasyon testlerinin eksiksiz geçmesi.
  - **Önerilen görsel/teknik çözüm:** Kalan tüm dekoratif `animate-pulse` / sonsuz `fx-*` sınıflarının veri-tetikli hale getirilmesi, tüm yeni asset/ses dosyalarının HTTP 200 smoke scriptine eklenmesi, `npx tsc --noEmit` + `npm run build` + `pytest -v` + sıfır `Math.random()` / `SIMULATE_WHALE` denetimi.
  - **İlgili mevcut dosyalar:** Tüm `src/frontend/components/*.tsx`, `tests/*.py`, `scripts/pipeline_smoke_test.py`.
  - **Değişmesi veya oluşturulması gereken dosyalar:** Güncelle: kalan küçük stil temizlikleri + `scripts/pipeline_smoke_test.py` (yeni `/scenes`, `/avatars`, `/zones`, `/fitil`, `/ui`, `/audio/voices` kontrolleri).
  - **Bağımlılıklar:** FAZ A–G'nin tamamlanması.
  - **Performans etkisi:** Pozitif.
  - **Kabul kriterleri:** Bölüm 9'daki 10/10 kalite standardı sağlanır; `tsc` 0 hata, Vite build 0 uyarı, tüm `pytest` testleri (`≥35/35`) yeşil, tüm prod görsel/ses URL'leri HTTP 200.
  - **Test yöntemi:** Otomatik build + pytest + prod HTTP 200 smoke scripti + masaüstü/mobil canlı tarayıcı denetimi (`DOĞRULANMALI`).
  - **Öncelik:** `P0`

---

## 8. HENÜZ DOĞRULANAMAYAN KONULAR (`DOĞRULANMALI`)

Gerçek donanım, canlı dinleme veya harici tarayıcı ortamı gerektirdiği için bu aşamada kesinleştirilemeyen ve uygulama/test sırasında mutlaka doğrulanması gereken başlıklar:

1. **Gerçek Türkçe Ses Kalitesi & Sokak Jargonu Telaffuzu (`DOĞRULANMALI`):** ElevenLabs (`eleven_flash_v2_5` / `v3`), Google Cloud `Chirp 3: HD` (`tr-TR-Chirp3-HD-*`), OpenAI `gpt-realtime-2.1-mini` ve açık kaynak `Chatterbox Multilingual` modellerinin *"fitil avı, tefeci, likide, fonlama, kaldıraç, reis"* gibi Türkçe sokak/finans terimlerindeki vurgu ve doğallığı canlı ses çıktıları dinlenerek kesinleştirilmelidir.
2. **Gerçek Mobil Cihaz FPS & Safari Ses Politikası (`DOĞRULANMALI`):** Bu çalışma ortamında Playwright/Chromium ve fiziksel iOS/Android cihaz bulunmadığından; (a) iOS Safari'de Web Audio `AnalyserNode` + `AudioContext` kilidinin tek dokunuşta açılması, (b) orta/alt segment telefonda `IsometricKahvehaneCanvas` + `crt-scanlines-overlay` + `lightweight-charts` eşzamanlı FPS/ısınma ölçümü canlı cihazda test edilmelidir.
3. **Kullanıcının Dinamik TTS Sağlayıcı Tercihi ve API Bütçesi (`DOĞRULANMALI`):** Katman 0 (ajanın üreteceği statik AI ses bankası) sıfır API anahtarı ve sıfır çalışma maliyetiyle hemen çalışır; ancak canlı fiyat/tutar içeren dinamik cümleler (Katman 1 / `D3`) için ElevenLabs Starter (`$6/ay`) mı yoksa Google Cloud `Chirp 3: HD` (`1M krk/ay ücretsiz`) mı tercih edileceği ve Supabase Edge Secret sağlanıp sağlanmayacağı kullanıcı onayıyla netleşecektir.
4. **Görsel Tarayıcı Screenshot & Layout Regresyonu (`DOĞRULANMALI`):** 390px mobil ve 1440px masaüstü ekranlarda yeni sahne illüstrasyonlarının metin okunabilirliği ve z-index katmanlaşması gerçek tarayıcıda görsel olarak teyit edilmelidir.
