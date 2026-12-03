> **Tek canlı TODO (3 Aralık 2026).** Faz 0'ın uygulanan kısmı `docs/DURUM.md` §2'de kanıtlı;
> kalan maddeler aşağıda. "KARAR GEREKTİRİR" işaretli maddeler `docs/KARARLAR.md`
> B-4…B-9 onayı olmadan uygulanmaz (AGENTS.md kural 5).

# TEFECİ — BÜYÜK TODO PROMPT'U (kopyala-yapıştır)

> Bu dosya `TAO_INCELEME_RAPORU.md` bulgularına (F1–F10, E1–E19) dayanır.
> Hedef kitle: `ahmetbysoy/tao` üzerinde çalışacak bir yapay zekâ kodlama ajanı.
> Aşağıdaki "PROMPT" bölümünün tamamını ajana ver.

---

## 📋 PROMPT

Sen `ahmetbysoy/tao` (TEFECİ) reposunda çalışan kıdemli bir Python/TypeScript mühendisisin. Önce `AGENTS.md`, `docs/DURUM.md`, `docs/OPERASYON.md`, `docs/KARARLAR.md` dosyalarını oku. Bu prompt onların **üstüne** bir iş listesidir, onları geçersiz kılmaz.

### 0. Oyunun amacı (değişmez)

Oyuncu **tefecidir**. 5 algoritmik trader borç alır. Trader'lar **doğru analiz ve doğru kararlarla para kazanıp borcu ödemelidir**; stratejilerini sürekli yeniden kurgulayıp **kendi kendine adapte olmalıdır**. Oyuncunun görevi kimin gerçekten kazandığını, kimin sadece kazanıyormuş gibi göründüğünü **kanıtla** ayırmak, borcu doğru fiyatlayıp tahsil etmektir.

Başarı = trader'ın kazancı **ölçülebilir ve fee sonrası** pozitif olabilmesi, borcun ödenebilir olması, adaptasyonun **kanıtla** (gölge doğrulamayla) devreye girmesi.

### 1. Doğrulanmış başlangıç gerçekleri (tekrar keşfetme, ama bir şey değişmişse güncelle)

Etiketler: 🟢 ölçüldü · 🔵 koddan · 📄 doküman.

1. 🟢 `src/backend/feed.py:32` `wss://fstream.binance.com/stream` (eski rota) kullanıyor. Binance bu rotayı 2026-04-23'te kapattı. Rotasız bağlantı yalnızca `/public` verisi alıyor (`bookTicker`, `depth`). Ölçüm (BTCUSDT, 8 sn): eski rota `bookTicker 3246, depth 21, aggTrade 0, markPrice 0`; `/market/stream` rotası `aggTrade 447, markPrice@1s 8`.
2. 🔵 `health.py` yalnızca "son mesaj yaşı" izliyor; tek tek stream'lerin ölmesi görünmüyor.
3. 🔵 Seed borçlar (`worker.py:141-146`): Selo 1200$ %12/90sn, Mehmet 1000$ %10/120sn, Kemal 1500$ %8/150sn, Nuri 1000$ %7/180sn, Sevil 2000$ %6/240sn. Trader bakiyesi 1000$. Selo 15× tavana 35,8 dk'da çıkar. `ISSUE_DEBT` faizi 0,02–0,50 / **120 sn** (minimum bile saatte 1,81×). `NEGOTIATE_LOAN` vadeyi gün, faizi 120 sn dönemle uyguluyor (zaman ölçeği uyumsuz).
4. 🔵 Başabaş isabet (fee 0,08 % gidiş-dönüş, slippage hariç): Selo %68,6 (SL 0,4 / TP 0,3), Kemal %48,6, Nuri %42,5. Sevil TP = SMA (σ küçükse fee'yi karşılamaz). Mehmet için F4.
5. 📄 `DURUM.md` (n=47): TP 26× +0,01R, SL 13× −0,98R, ZAMAN_STOPU 8× −0,62R ⇒ ≈ −0,37R/işlem.
6. 🟢 Mehmet LONG: `stop = liq.avg×1,001`, giriş = bounce'un ilk tick'i. Bounce < %0,10 ise stop girişin **üstünde**, pozisyon anında kapanır (repo sınıfını çağırarak doğrulandı).
7. 🟢 `_price_window = deque(maxlen=120)` `bookTicker` tick'leriyle doluyor. 120 tick = **0,04–0,10 sn**. "ATR" = tick başına mutlak değişim (BTC 0,017$ vs 1 sn örnekli 10,17$). TREND rejimi fiilen erişilemez. B-1 (TP=2,2×ATR) bu ATR'yle TP'yi %0,0001 yapar. Kemal'in 30 tick'lik "MA" filtresi etkisiz.
8. 🔵 `calibration.py` yalnızca `margin_scale`, `max_lev`, `sl_tightness` çarpıyor. Eşikleri, TP/SL'yi, yönü değiştirmiyor. `TradeRecord.regime` kullanılmıyor. Borç baskısı > 60 ⇒ marj ×1,25, kaldıraç ×1,5 (test ile kilitli: `test_debt_pressure_above_60_turns_trader_aggressive`).
9. 🔵 `credit.py` notu **isabet oranına** göre veriyor; beklenti/PF/R/drawdown/örneklem güveni yok. `COLLECTION_RATES` sabit tablo.
10. 🔵 `_handle_liquidation` aktif tüm borçları `patladı` yapıyor; sonrası için iflas/kurtarma akışı yok.
11. 🔵 Selo/Kemal/Sevil yalnızca LONG, Nuri yalnızca SHORT. Nuri koşul sürdükçe her `markPrice` olayında sinyal üretir. `RISK_COOLDOWN` spam'i K-06 ile semptom düzeyinde susturuldu.
12. 🔵 `AUDIT_STRATEGY` trader metriklerini değil tefecinin ROE'sini yazıyor.
13. 🟢 Backtest/walk-forward/monte-carlo kodu yok.
14. 🔵 Frontend 43 bin satır; backend 6,7 bin; testlerin 12,6 bin satırı görsel.

### 2. Çalışma kuralları (zorunlu)

1. **Ölç → düzelt → tekrar ölç.** Her faz sonunda ölçüm komutunu ve çıktısını yaz. Kanıtsız "düzeldi" deme.
2. **Uydurma yok.** Bilmediğin şeyi "doğrulanmadı" diye işaretle. Canlı veriye erişemiyorsan SQL'i çalıştırılabilir halde ver, sonuç uydurma.
3. **Test-first** (AGENTS.md). Önce kırmızı test, sonra kod. Mevcut test silinmez; sözleşme değiştiyse **gerekçesiyle** güncellenir.
4. **Determinizm.** Yürütülebilir kodda `Math.random`/rastgelelik yasak. Gerekirse `random.Random(seed)` ve enjekte saat (`now_ms`).
5. **Onay kuralı.** AGENTS.md: oyun dengesini değiştiren iş onay ister. §6'daki "KARAR GEREKTİRİR" işaretli maddeleri **uygulama**, bir `docs/KARARLAR.md` önerisi (K-xx) ve seçenekler tablosu yaz, dur.
6. **Kapılar her commit'te:** `pytest -q` · `npx tsc --noEmit` · `npm run build` · `node scripts/check_bundle_budget.mjs`.
7. **Doküman işin parçası:** `python scripts/durum_guncelle.py --set testler="…" --set commit=…`; yeni karar `docs/KARARLAR.md`; yeni dosya `docs/README.md` kataloğu.
8. **Conventional commit**, Türkçe, gövdede "neden + ölçüm".
9. **Yeni görsel/ses/sosyal özellik ekleme.** Dondurulan liste §7'de.
10. **Küçük PR'lar.** Faz içinde her görev ayrı commit. Bir görev bitmeden diğerine geçme.

### 3. Faz sırası (bağımlılık)

`Faz 0 → 1 → 2` zorunlu sıra. Sonra 3 → 4 → 5. Faz 6 ve 7 paralel yürüyebilir.

---

## FAZ 0 — Teşhis ve acil düzeltmeler (P0)

### T0.1 — Per-stream veri sağlığı
- **Dosyalar:** `src/backend/health.py`, `src/backend/feed.py`, `tests/test_ilh_08_feed_health.py` (+ yeni test).
- **Yap:** `FeedHealthTracker`'a **stream tipi başına** `last_msg_ms` ve sayaç ekle (`bookTicker, aggTrade, markPrice, forceOrder, depth`). Beklenen aralıklar: `bookTicker/depth/aggTrade` < 8 sn, `markPrice` < 5 sn. `forceOrder` seyrek olduğu için **sessizlik hatası sayma**, ama sayacı raporla.
- `FeedHealth.as_dict()` stream başına yaş + sayaç versin. `/health` endpoint'i ve Supabase `traders`/health satırına yansısın.
- `allows_trading()` **trader'ın bağımlı olduğu stream** sağlıklı değilse o trader'ın sinyalini reddetsin (ör. Selo → `aggTrade`, Nuri → `markPrice`).
- **Kabul:** (a) test: yalnız `bookTicker` akıyorsa `aggTrade` stale döner ve Selo reddedilir; (b) log'da `[FEED-GUARD] stream=aggTrade stale` görünür.

### T0.2 — WebSocket rotalarını yeni Binance yapısına taşı
- **Dosya:** `src/backend/feed.py`.
- **Yap:** İki bağlantı kur: `wss://fstream.binance.com/public/stream?streams=...` (`bookTicker`, `depth20@100ms`) ve `wss://fstream.binance.com/market/stream?streams=...` (`aggTrade`, `markPrice@1s`, `forceOrder`). Tek `MarketEvent` kuyruğuna birleştir. Her biri bağımsız yeniden bağlansın (backoff + jitter, 24 saat sınırı, ping/pong). URL'ler env ile override edilebilsin (`BINANCE_FSTREAM_PUBLIC/MARKET`).
- **Resmi doküman:** https://developers.binance.com/docs/derivatives/usds-margined-futures/websocket-market-streams/Important-WebSocket-Change-Notice. Kodlamadan önce `forceOrder` ve `depth20@100ms`'in hangi rotada olduğunu **kendin ölçerek** doğrula (sonucu `docs/OPERASYON.md`'ye yaz).
- **Kabul:** `scripts/feed_probe.py` (yeni) 10 sn çalışır ve **stream başına mesaj sayısını** basar; 5 stream'in hepsi > 0 (forceOrder hariç, sadece raporla). Test: `build_stream_urls()` iki URL döndürür, hiçbir URL rotasız `/stream` değildir.

### T0.3 — Sinyal sayımı / canlı teşhis betiği
- **Dosya:** `scripts/diag_signal_census.py` (yeni) + `docs/OPERASYON.md` §7.
- **Yap:** Supabase'e `SUPABASE_URL/KEY` ile bağlanıp raporun Ek-A SQL'lerini çalıştıran, çıktıyı Markdown tablo basan betik. Anahtar yoksa SQL'i yazdırıp çıksın (uydurma veri yok).
- **Kabul:** Betik çalışır ve trader başına son 24 saat açılan işlem sayısı, `LIQUIDATION` olay sayısı, kapanış nedenine göre ortalama R, Mehmet `hold_ms` histogramı çıkar. Sonucu `docs/DURUM.md` "Son doğrulamalar" tablosuna ekle.

### T0.4 — Mehmet stop hatası
- **Dosya:** `src/backend/traders/mehmet.py`, yeni `tests/test_trader_signals_valid.py`.
- **Yap:** Sinyal üretirken **geçerlilik kuralı**: LONG için `stop < entry_tahmini`, SHORT için `stop > entry_tahmini`; ve minimum risk mesafesi (örn. `max(stop_mesafesi, 3×spread, %0,15)`). Bounce yetersizse **sinyal üretme** (veya stop'u girişin altına/üstüne doğru kur).
- **Genel kural (tüm trader'lar için):** `TradeSignal` doğrulayıcı ekle. Geçersiz stop/TP (yanlış taraf, sıfır mesafe) `execute_order`'da reddedilsin ve loglansın (`SIGNAL_INVALID`).
- **Kabul:** parametrik test: 5 trader × LONG/SHORT × rastgele-olmayan fiyat ızgarası; hiçbir sinyalde stop yanlış tarafta değil. Rapordaki 5 senaryo (+%0,03 … +%0,30 bounce) testte yer alır.

### T0.5 — Zaman tabanlı pencere ve gerçek ATR
- **Dosyalar:** yeni `src/backend/bars.py`; `worker.py` (`_track_regime`, `_manage_position`), `exit_ladder.py`, `regime.py`, `traders/kemal.py`.
- **Yap:**
  - `BarAggregator`: `bookTicker` mid'inden **1 sn ve 1 dk** OHLC barları (enjekte saat, deterministik). `deque(maxlen=120)` tick penceresini **kaldır**.
  - ATR = 1 dk barların True Range ortalaması (14 bar). Bar yoksa `0` döner ve `exit_ladder` "ATR yok → hold" der (uydurma yok).
  - Rejim: 60 sn / 5 dk barlardan realized vol + net hareket; eşikler barlara göre **yeniden kalibre** edilmeli ve gerekçesi `KARARLAR.md`'ye yazılmalı. `TREND` erişilebilir olduğunu kanıtlayan test ekle.
  - Kemal'in `_mid_history` (30 tick) yerine 1 sn barlardan 30 sn'lik MA.
- **Kabul:** (a) 25 sn canlı örnekte `atr_1m > 0` ve BTC için tick-ATR'den ≥ 100× büyük; (b) sentetik düşen/artan seri `TREND`, yüksek vol `STORM`, yatay `RANGE` döndürür (3 test); (c) `take_profit_from_atr` hâlâ **bağlanmamış** (B-1 karar bekliyor).

### T0.6 — Faz 0 çıkış ölçümü
- `scripts/feed_probe.py` + `scripts/diag_signal_census.py` çıktısını `docs/DURUM.md`'ye yaz. 24 saat sonra tekrar: 5 trader'ın hepsinde işlem var mı? Likidasyon olayı oluşuyor mu?

---

## FAZ 1 — Çözülebilir ekonomi (P0)

> Bu fazdaki sayısal değişiklikler **oyun dengesini** etkiler. §6 karar tablosundaki D-1, D-2 onaylanmadan "KARAR GEREKTİRİR" adımları uygulanmaz. Saf hesap modülleri ve testler onaysız yazılabilir.

### T1.1 — Faiz birimi birliği
- **Dosyalar:** `ledger.py`, `worker.py` (`INITIAL_DEBT_PROFILES`, `ISSUE_DEBT`, `NEGOTIATE_LOAN`), `negotiation.py`, `credit.py` (`price_offer`), TS edge worker paritesi, UI `LoanModal`.
- **Yap:** Tek tanım: **saatlik efektif faiz** (`rate_per_hour`) + oyun saati ölçeği (`GAME_HOURS_PER_REAL_MINUTE`, varsayılan 1). Dönem sabiti (`120 sn`) kaldır; bileşikleme dönemi türetilmiş. `term_days` ↔ saniye tutarsızlığı bitsin. Eski satırlar için **migration/uyumluluk** katmanı yaz.
- **Kabul:** test: aynı borç `rate_per_hour` ile `60 sn` ve `3600 sn` adımlarda **aynı** saatlik büyümeyi verir; pazarlık metnindeki "%X" ile motorun uyguladığı oran birebir aynı.

### T1.2 — DSCR ve "gereken getiri" modülü (saf)
- **Dosya:** `src/backend/solvency.py` (yeni), `tests/test_solvency.py`.
- **Yap:**
  - `required_return_per_hour(debt, equity)` = faiz akışı / özkaynak.
  - `service_coverage(measured_net_return_per_hour, interest_per_hour)` = DSCR.
  - `risk_of_ruin_estimate(expectancy_r, stdev_r, risk_per_trade, trades_per_hour)` (basit, deterministik, formülünü docstring'e yaz).
  - Ölçülmüş beklenti yoksa (n < eşik) `confidence="low"` döner, uydurma sayı üretmez.
- **Kabul:** testler: seed borçlarla Selo için `required_return_per_hour` ≈ rapordaki 5,76 (576 %); yeni kalibre borçlarda pozitif beklentili sentetik trader için DSCR ≥ 1.

### T1.3 — Borç koşullarını yeniden kalibre et — KARAR GEREKTİRİR (D-1)
- **Yap:** Seed ve `ISSUE_DEBT` koşullarını, "pozitif beklentili trader (ölçülmüş) ödeyebilir; negatif beklentili ödeyemez" değişmezini sağlayacak aralığa çek. Önerilen yöntem: `rate_per_hour ≤ α × ölçülmüş_net_getiri_per_hour`, `α` kredi notuna göre 0,3–0,6. **Sayıları sen uydurma**; Faz 2 backtest'i bitince ölçülmüş beklentiden türet. O zamana kadar sadece mekanizmayı ve zorluk ayarını (`DIFFICULTY`) yaz.
- **Kabul:** `tests/test_economy_invariants.py` (Monte Carlo, **sabit seed**): (a) pozitif edge'li sentetik trader %X oranında borcunu öder, (b) negatif edge'li trader %Y oranında temerrüde düşer. X/Y `KARARLAR.md`'de onaylı hedeftir.

### T1.4 — İflas / kurtarma / yeniden yapılandırma — KARAR GEREKTİRİR (D-2)
- **Yap:** Likidasyon borcu otomatik `patladı` yapmasın. Kuralı seçeneklerle öner: (A) kalan özkaynak − borç < 0 ise kısmi temerrüt; (B) yeniden yapılandırma teklifi; (C) trader "kurtarma modu" (düşük kaldıraç, borçsuz yeni başlangıç + itibar kaybı). Seçenekleri ve etkilerini `KARARLAR.md` önerisine yaz, onay sonrası uygula.
- **Kabul:** `bal < 50` ile kilitlenmiş trader'ın oyundan düşmesi yerine tanımlı bir sonraki durumu var (test).

### T1.5 — Faz 1 çıkış ölçümü
- Borç tablosunu yeniden üret: her trader için saatlik büyüme, tavana ulaşma süresi, gereken getiri. Raporun F2 tablosuyla yan yana `DURUM.md`'ye koy.

---

## FAZ 2 — Ölçüm altyapısı (backtest)

### T2.1 — Canlı akış kaydedici
- **Dosya:** `src/backend/recorder.py` (yeni).
- **Yap:** `MarketEvent` akışını (tüm stream'ler) zaman damgalı, sıkıştırılmış (jsonl.zst veya parquet) dosyalara parça parça yaz. **Yazma hedefi GitHub Actions artifact'i olmasın** (§5.1 uyum riski); S3/R2/Supabase Storage gibi harici depo, env ile. Disk dolmasın: döngüsel saklama, boyut limiti.
- **Kabul:** 5 dk kayıt → dosya okunur, mesaj sayısı canlı sayaçla ±%1; bozuk satır testi.

### T2.2 — Deterministik replay motoru
- **Dosya:** `src/backend/replay_engine.py` (yeni). **Not:** mevcut `replay.py` oyuncu oyununa ait, karıştırma.
- **Yap:** Kayıtlı akışı sanal saatle `TefeciWorker`'ın **aynı** `_on_market_event`/`execute_order`/`_close_position` yolundan geçir (DB yerine bellek içi `SupabaseSync` taklidi). Sabit seed → aynı PnL.
- **Kabul:** aynı kayıtla iki koşu **bit-bit aynı** işlem listesi; saat enjeksiyonu testi.

### T2.3 — Geçmiş veri içe aktarma (opsiyonel, doğrula)
- Binance halka açık arşiv (`data.binance.vision`) vb. kaynaklarda hangi veri tiplerinin (kline, aggTrade, bookTicker, liquidation) mevcut olduğunu **önce kontrol et**, bulduklarını `docs/OPERASYON.md`'ye yaz, bulamadıklarını "yok" diye işaretle. Mikroyapı verisi yoksa yalnız kayıtlı canlı akışla çalış.

### T2.4 — Strateji metrikleri
- **Dosya:** `src/backend/strategy_report.py` (yeni).
- **Yap:** (trader × sembol × yön × rejim × sinyal-puanı kovası) için: n, isabet, beklenti (USD ve R), profit factor, Sharpe, max DD, ort. MFE/MAE, ort. tutma süresi, **fee payı**, **breakeven isabet**. Güven aralığı (bootstrap, sabit seed).
- **Kabul:** sentetik veride bilinen beklentiyi geri verir (test); n < eşik ise `confidence=low`.

### T2.5 — Walk-forward + maliyet senaryoları
- Veriyi zaman sıralı pencerelere böl (eğit/test), taker-only / maker-karışık / slippage ×2 senaryoları. Çıktı: `reports/strategy_YYYYMMDD.md`.

### T2.6 — CI strateji kapısı
- `pytest` içine "strateji regresyon" testi: kayıtlı küçük referans akışında her trader'ın **fee sonrası** beklentisi eşiğin altına düşerse CI kırmızı olsun. (Eşik `KARARLAR.md`'de.) Kapı, **gerçek veriyle** doğrulanana kadar `xfail(strict=False)` + raporlama modunda başlasın.

### T2.7 — Faz 2 çıkış ölçümü
- İlk gerçek strateji raporunu üret (5 trader, mevcut kurallar). **Bu rapor Faz 3 ve 1.3'ün girdisidir.** Raporun §4 F3 iddiasını (başabaş isabet, ≈ −0,37R) kendi verinle doğrula veya çürüt; sonucu açıkça yaz.

---

## FAZ 3 — Strateji düzeltmeleri

> Her değişiklikten önce ve sonra T2.4 raporu karşılaştırılır. "Düzeldi" iddiası rapor farkıyla gelir.

### T3.1 — Maliyet-bilinçli giriş kapısı
- **Dosya:** `src/backend/entry_gate.py` (yeni), `worker.execute_order`.
- **Yap:** Sinyalin brüt TP mesafesi `≥ k × (round_trip_fee + beklenen slippage + yarı spread)` değilse **işlem açma** (`k` varsayılan 2, ayarlanabilir). Reddedileni olay olarak **throttle'lı** logla.
- **Kabul:** test: Selo'nun mevcut 0,3 % TP'si (fee 0,08 %) kapıdan geçer/geçmez durumu net; Sevil'in küçük TP'si reddedilir.

### T3.2 — TP/SL yeniden tasarımı
- Sabit yüzdeler yerine ATR (T0.5) tabanlı ve **net R:R ≥ eşik** (fee sonrası). Başabaş isabeti her trader için ≤ %55 olacak şekilde parametre aralığı belirle. **KARAR GEREKTİRİR (denge):** önerilen aralıkları tabloyla sun.

### T3.3 — Yön simetrisi
- Selo (satış patlaması → SHORT), Kemal (ask duvarı → SHORT), Sevil (üst band + RSI > 70 → SHORT). Her biri için ayrı test ve T2.4 raporunda yön kırılımı.

### T3.4 — Sinyal throttle (kaynakta)
- Nuri koşul sürerken saniyede sinyal üretmesin: koşul **kenarında** (false→true) ve `min_resignal_ms` ile sinyal. Kemal depth olayında aynı. `RISK_COOLDOWN` olay hızı ≈ 0 olmalı (T0.3 betiğiyle ölç).

### T3.5 — Nuri'nin gerçek fonlama mantığı
- Seçenek A: yalnız fonlama yönünde pozisyon ve **fonlama tahsilatı** hesaba katılan tutma süresi + kaldıraç sınırı. Seçenek B: ismi/arketipi davranışa uydur (ör. "Fonlama Sıkışması Avcısı"). Karar gerekir; önce T2.4 ile mevcut Nuri'nin beklentisini ölç.

### T3.6 — `confidence` veto'sunun kapıya dönüşmesi (B-3)
- Veriyle karar ver: veto'lu ve veto'suz işlemlerin beklentisini T2.4 ile karşılaştır. Fark anlamlıysa kapı, değilse kaldır. **KARAR GEREKTİRİR.**

---

## FAZ 4 — Gerçek adaptasyon

### T4.1 — Bağlam bazlı istatistik (L2)
- **Dosya:** `src/backend/traders/context_stats.py` (yeni).
- **Yap:** Bağlam anahtarı = (sembol, yön, rejim, sinyal-puanı kovası). Her bağlam için çevrimiçi n, ort. R, varyans. **Bayesyen küçültme** (önsel = trader geneli, güç `n0` ayarlı) ile küçük örneklemde aşırı tepki verme. Deterministik, saf, `to_dict/from_dict` ile kalıcı.
- **Kabul:** testler: n=3 ile uç değerlerde karar değişmez; n büyüdükçe gerçek ortalamaya yaklaşır.

### T4.2 — Seçicilik (işlem alma/almama)
- `BaseTrader.should_trade(context)`: bağlam beklentisinin alt güven sınırı `≤ −marj` ise **alma**. Keşif için sınırlı oran (deterministik tohumlu) hâlâ dene ki öğrenme durmasın.
- **Kabul:** sentetik ortamda kötü bağlamdan kaçınan trader, aynı ortamda `calibration.py`-yalnız trader'dan daha yüksek net PnL (T2.2 replay ile, sabit seed).

### T4.3 — Parametre arama + challenger/champion (L3)
- **Yap:** Her trader için **sınırlı** parametre uzayı (ör. Kemal `obi_threshold ∈ [0.65,0.85]`, Selo `streak_count`, TP/SL ATR çarpanları). Thompson/UCB bandit. Yeni aday **gölge modda** (gerçek emir yok, sanal fill) N işlem boyunca ölçülür; champion'ı güven aralığıyla geçmeden **devreye girmez**. Her devreye alma ve geri alma Adaptasyon Günlüğü'ne **önce/sonra metrikle** yazılır.
- **Kabul:** (a) kötü aday asla devreye girmez (test), (b) iyi aday N işlem sonra girer, (c) devreye girdikten sonra performans düşerse otomatik geri alma (test), (d) tüm kararlar deterministik (sabit seed).

### T4.4 — Borç-bilinçli planlayıcı (L4)
- **Dosya:** `src/backend/traders/debt_planner.py` (yeni); `worker._auto_repay` ve `calibration.py` entegrasyonu.
- **Yap:** Girdi: DSCR (T1.2), ölçülmüş beklenti, drawdown, vade. Karar: `continue | deleverage | pause | request_restructure | partial_repay`. Trader **kendi** karar verir (`RESTRUCTURE` teklifi tefeciye bildirim olarak gelir).
- **"Baskı → agresifleşme"** kuralını `calibration.py` varsayılanından **çıkar**; yalnızca `desperation` özelliği olan karakterlerde (varsayılan Selo, Mehmet — **KARAR GEREKTİRİR D-3**) ve **risk-of-ruin tavanıyla** (T1.2) çalışsın. Mevcut test `test_debt_pressure_above_60_turns_trader_aggressive` bilinçli olarak yeniden yazılacak; gerekçeyi `KARARLAR.md`'ye ekle.
- **Kabul:** negatif beklentili + yüksek baskılı trader'da kaldıraç **artmaz** (test); `desperation` karakteri artırır ama tavanı geçmez (test).

### T4.5 — `risk_memory` ile `calibration` birleştirme
- İki ayrı kaldıraç çarpanı tek `RiskGovernor` altında toplansın (çift fren ve çelişki yok). Birim testlerle mevcut davranış korunarak refactor.

### T4.6 — Adaptasyon Günlüğü v2 (UI + olay)
- Olay payload'ına `before/after` parametre, bağlam istatistiği, gölge sonucu, karar nedeni. `AdaptationLog.tsx` bunu gösterir. **Yeni görsel süs yok**, tablo/liste yeterli.

---

## FAZ 5 — Tefeci derinliği

### T5.1 — Kredi notu v2
- `credit.py`: notu **beklenti (R), PF, max DD, rejim uyumu, örneklem güveni** ile ver; isabet oranı yalnız yardımcı. "Tahsilat beklentisi" sabit tablo yerine **gerçekleşen tahsilat** ve kalibre PD/LGD'den türesin. Selo tipi (yüksek isabet, negatif beklenti) test senaryosu: **iyi not alamaz**.
- **Kabul:** `tests/test_credit_v2.py`: %60 isabet + negatif beklenti ⇒ not ≥ BB (kötü); %45 isabet + pozitif PF ⇒ not ≤ BBB (iyi).

### T5.2 — Beklenen-kayıp fiyatlaması + kovenant
- Faiz = PD × LGD + fonlama maliyeti + marj. Kovenantlar: `max_leverage`, `max_drawdown_trigger`, margin call → otomatik yeniden yapılandırma teklifi. `COACH_LIMIT` bunun ilk adımı; genişlet.

### T5.3 — Gerçek `AUDIT_STRATEGY`
- Komut (maliyetli) trader'ın T2.4 raporunu döndürsün: PF, R dağılımı, MFE/MAE, rejim kırılımı, örneklem güveni. Ücretsiz özet yok; bilgi bedelli. UI'da tek tablo.

### T5.4 — Portföy panosu
- Maruziyet (trader/sembol/yön), konsantrasyon, NPL oranı, beklenen vs gerçekleşen kayıp, vintage. Mevcut `DebtLedger`/`TraderIntelligenceDashboard` içine sade bölüm, yeni sayfa/animasyon yok.

### T5.5 — Makro şoklar
- Balina likidasyonu yalnızca "faiz %50" değil; **korelasyon artışı / kaldıraç sınırı / marj gereksinimi** gibi ölçülebilir etkiler. Denge etkisi → **KARAR GEREKTİRİR.**

### T5.6 — Skor
- Oyuncu skoru: risk-ayarlı ROE (tahsilat − temerrüt kaybı) / maruziyet. Deterministik.

---

## FAZ 6 — Sadeleştirme (paralel)

> Silme değil **dondurma** + ölü kod temizliği. Her adımdan sonra kapılar yeşil kalmalı.

### T6.1 — Dondurma listesi (§7) için `docs/KARARLAR.md` kaydı + feature flag (`VITE_FREEZE_*`) ile gizle; bundle bütçesine etkisini ölç.
### T6.2 — `docs/qa/dead_code_report.json`'u yeniden üret; 162 kullanılmayan export'tan **güvenle silinebilenleri** sil (her silme için referans araması).
### T6.3 — Görsel testlerin (12,6 bin satır) **çekirdek korumayan** kısmını birleştir/küçült. Çekirdek test sayısı azalmasın. Hedef rakamı sen belirleme; önce hangi testin neyi koruduğunu tablo yap.
### T6.4 — `docs/` yığınını `docs/archive/`'a taşı (K-10 kuralıyla: `> ARŞİV` damgası); tek canlı TODO bu dosya olsun.
### T6.5 — TS `tefeci-worker` yedeğini sadeleştir veya kaldır (K-01 "tek yazıcı"). Parite testini önce çıkar, **sonra** sil (D1.0 dersi).
### T6.6 — `render.yaml` + CI Render adımı sil (B-2).

---

## FAZ 7 — Operasyon (paralel)

### T7.1 — Motoru GitHub Actions'tan taşı — KARAR GEREKTİRİR (D-4)
- Neden: GitHub'ın Actions şartları (*Terms for Additional Products and Features → Actions*) GitHub-hosted runner'ı yazılım projesinin üretim/test/dağıtım/yayın dışı işleri ve sunucu benzeri kullanım için yasaklıyor; ayrıca ABD IP'leri Binance'te kısıtlı olabilir. Seçenekler (Binance'e erişebilen bölgede küçük VM/container) maliyet/risk tablosuyla sun, onay sonrası `Dockerfile` + dağıtım betiği yaz. `engine_lease` mantığını koru.

### T7.2 — `/tmp/gitcred` token'ını döndür/iptal et (kullanıcı eylemi). Repo ve CI loglarında token izi tara; bulduğunu **raporla**, sessizce silme.
### T7.3 — Lisans ekle (kullanıcıya sor). 
### T7.4 — Alarm: per-stream stale, motor kilidi kaybı, işlem sayısı sıfır (24 sa), olay hızı anomalisi.
### T7.5 — `docs/OPERASYON.md` runbook güncellemesi (yeni rotalar, kayıt, replay komutları).

---

## 6. Karar tablosu (kullanıcı onayı gerekir)

| # | Karar | Seçenekler | Öneri |
|---|---|---|---|
| D-1 | Zaman modeli ve faiz birimi | gerçek zaman / hızlandırılmış oyun saati | `rate_per_hour` + ayrı oyun saati |
| D-2 | Likidasyon → borç | otomatik bust / kısmi temerrüt + yeniden yapılandırma | ikincisi |
| D-3 | Baskı → agresifleşme | varsayılan / karakter özelliği | karakter özelliği + risk-of-ruin tavanı |
| D-4 | Motor barındırma | Actions / harici VM | harici VM |
| D-5 | Veri kaynağı | Binance / +OKX yedek | Binance birincil, kaynak etiketi UI'da |
| D-6 | B-1 TP=2,2×ATR | şimdi / ATR düzelince | ATR düzelince |
| D-7 | B-3 veto → kapı | şimdi / veriyle | veriyle (T3.6) |
| D-8 | Dondurma listesi | §7 | §7 |

## 7. Dondurulacaklar (yeni iş açma; silme değil)

`IsometricKahvehaneCanvas`, `kahvehaneRoomRenderer`, `YeraltiKahvehaneMap`, `CandleReplay` (backtest görüntüleyici olarak sonra yeniden amaçlanabilir), **Fitil Avı** (`FitilAvi`, `scoring.py`, `FitilFuseCanvas`), Mahalle Kupası + Haftalık Lig, `KahvehaneSocialDeck`, `PatronCareerPanel` + günlük görevler, ses katmanı (`voiceOrchestrator`, `ambientAudio`, `sfx`, `tts*`, edge `tefeci-tts`), `AudioVisualSettingsSheet`, görsel/sprint/wave test ailesi (yeni test ekleme).

## 8. Teslim formatı (her faz sonunda)

1. Değişen dosyalar + commit listesi.
2. **Önce/sonra ölçüm** (komut + çıktı). Ölçemediğin şeyi "ölçülmedi" yaz.
3. `pytest -q`, `npx tsc --noEmit`, `npm run build`, bundle bütçesi çıktıları.
4. `docs/DURUM.md` güncellemesi (makine bloğu dahil).
5. Karar bekleyen maddeler: seçenek tablosu + önerin + riskler.
6. Açık riskler ve **bilmediklerin**.

## 9. Yapmayacakların

- Ölçmeden "adaptasyon çalışıyor" deme.
- Testleri yeşile çevirmek için bayat-veri kapısını gevşetme (DURUM.md Tuzaklar).
- Negatif beklentili stratejiyi "daha çok kaldıraçla" kurtarmaya çalışma.
- Rastgele tohumsuz Monte Carlo yazma.
- Yeni görsel/ses/sosyal özellik ekleme (Faz 6'ya kadar).
- Onay gerektiren denge kararlarını sessizce uygulama.
- Rapordaki bir sayıyı kendi ölçümünle doğrulamadan ilerleme; çelişki bulursan **çelişkiyi raporla**.

---

## 🧭 Kısa başlangıç komutu (ajana ilk mesaj)

> "TAO_TODO_PROMPT.md'yi baştan sona oku. Faz 0'dan başla. Önce T0.1 ve T0.2'yi yap, `scripts/feed_probe.py` ile stream başına mesaj sayısını ölç ve sonucu raporla. Sonra T0.4 ve T0.5. Faz 0 bitmeden Faz 1'e geçme. Onay gerektiren maddelerde dur ve karar tablosu çıkar."
