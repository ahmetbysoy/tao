> ARŞİV — 3 Aralık 2026 · Tek seferlik inceleme paketi doğrulaması; bulgular `docs/review/` altındaki raporlara işlendi.
> Bağlayıcı değildir; güncel bilgi için `docs/DURUM.md` ve `docs/OPERASYON.md`.

## 6. Yüklenen inceleme paketinin (zip) doğrulanması ve uygulanması

Kullanıcı `tao-github-repository-review.md` adlı dosyayı yükledi; dosya aslında **PK zip**.
Açıldığında iki rapor çıktı: `reports/TEFECI_Derinlemesine_Analiz.md` (495 satır) ve
`reports/TEFECI_TODO_PROMPT.md` (481 satır — bu plandaki A→D maddelerinin kaynağı).
Ayrıca raporu gösteren bağımsız bir Vite/React sitesi var (`src/data/review.ts`), oyun
deposuna ait değil.

### 6.1 Rapor iddiaları — kodla karşılaştırma (kabul edilmeden önce doğrulandı)

| # | İddia | Verdict | Kanıt |
|---|---|---|---|
| 1 | Kâr borca dokunmuyor; tek ödeme yolu manuel `COLLECT_DEBT` | **DOĞRU (A1 öncesi)** — artık kapandı | `_close_position` → `_auto_repay` (`repayment.py`), `MODE_SHARE` |
| 2 | `INITIAL_DEBT_PROFILES`: selo 1200/%12/90 sn/210 sn · mehmet 1000/%10/120/330 · kemal 1500/%8/150/540 · nuri 1000/%7/180/780 · sevil 2000/%6/240/1140 | DOĞRU | `worker.py:108-114` birebir |
| 3 | Strateji = tek `on_event` + sabit parametreler; Selo 10k$/5 ardışık/0.35/×0.996/×1.003 | DOĞRU | `traders/selo.py:18-41` |
| 4 | `win_counts`/`loss_counts` yalnız `mood` etiketi için kullanılıyor, karar vermiyor | DOĞRU | `worker.py` mood blokları |
| 5 | `compute_debt_endurance` var ama `worker.py` onu import etmiyor → ölçüm var, geri besleme yok | **DOĞRU (A1 öncesi)** — artık kapandı | `worker.py:34` import; `_auto_repay`, `_debt_pressure_for` |
| 6 | Rejim algılama yok | DOĞRU (B4 öncesi) | `regime.py` eklendi |
| 7 | `quant_analytics.py` 10,4 kB ve `quantAnalytics.ts` 21,2 kB zaten var | DOĞRU | 10.400 B / 21.209 B |
| 8 | `profiles` + Google OAuth + magic link kurulu, sadece komutlara bağlı değil | KISMEN — Google hâlâ **kapalı** (AUTH-002 kurulumu bekliyor), magic link açık | Supabase `get_auth_config` |
| 9 | Trader'ların hiçbirinde `strategy_events`/adaptasyon tablosu yok | DOĞRU | şema taraması |
| 10 | Mehmet kaldıracı README'de **50x**, edge function'da **25** (iki worker arasında drift) | **DOĞRU — doğrulandı** | `readme.md:11` "50x" · `traders/mehmet.py:15 base_leverage = 50` · `tefeci-worker/index.ts` `baseLeverage: 25` |
| 11 | `LICENSE` yok (404) | DOĞRU | depo kökünde lisans dosyası yok — **lisans seçimi kullanıcı kararı**, rastgele eklenmedi |

Rapor "iyileştirme fırsatı" olarak sunduğu üç şeyi biz zaten yapmıştık (A1, A3, A2=S1
kararı); yeni olan **adaptasyon motoru**, **rejim** ve **baskı geri beslemesi** maddeleriydi.

### 6.2 Bu turda uygulanan: Faz B (B1–B5)

| Modül | İçerik |
|---|---|
| `src/backend/traders/perf.py` | `TradeRecord`, `PerfMetrics` (`win_rate`, `expectancy`, `sharpe`, `max_drawdown_pct`, `profit_factor`), `compute_metrics`, `trim_history` (200 işlem) |
| `src/backend/traders/calibration.py` | `PARAM_BOUNDS` (`margin_scale` 0.50–1.50, `max_lev` 2–75, `sl_tightness` 0.60–1.40), `MIN_SAMPLES=20`, `calibrate()` (4 deterministik kural), `clamp_params`, `describe_change` |
| `src/backend/regime.py` | `detect_regime(closes, forceorder_count)` → `TREND`/`RANGE`/`STORM`; eşikler: örnek başına vol > %0,12 veya 6 forceOrder → STORM, pencere hareketi ≥ %0,4 → TREND, yetersiz veri → RANGE |
| `traders/BaseTrader` | `params`, `perf`, `trade_history`, `record_trade`, `effective_margin_fraction`, `capped_leverage`, `entry_stop_loss`, `maybe_recalibrate` (20 işlem **veya** 5 dk) |
| `worker.py` | `_track_regime` (BookTicker/ForceOrder pencereleri, en şiddetli rejim kazanır) · `execute_order` adapte marj/kaldıraç/stop kullanır · `_close_position` ve `_handle_liquidation` işlemi hafızaya yazar · `_debt_pressure_for` + `_refresh_trader_pressure` (B5) · `_recalibrate_trader` değişimde `STRATEGY_ADAPTATION` olayı yayınlar · `_oi_and_ledger_loop` her 10 sn baskıyı tazeler |
| `NotificationFeed.tsx` | `STRATEGY_ADAPTATION` → "ADAPTASYON" rozeti (violet), `TRADES` filtresine dahil |

**Kalibrasyon kuralları (deterministik, rastgelelik yok):**
1. `n ≥ 20` ve beklenti < 0 → `margin_scale ×0.85`, `max_lev ×0.75`.
2. `n ≥ 20` ve beklenti > 0 → `margin_scale ×1.10`.
3. Rejim `STORM` → `sl_tightness ×0.90`, `max_lev ×0.50`.
4. `pressure_pct > 60` → `margin_scale ×1.25`, `max_lev ×1.50`, `sl_tightness ×0.90` (borç tuzağı).
5. `max_drawdown_pct > %15` → `margin_scale ×0.90` (drawdown koruması, rapor P1-3).
6. Her adımda `PARAM_BOUNDS`'a clamp.

STORM kuralı ayrıca `margin_scale ×0.75` uygular: raporun P1-2 "volatilite hedefli
pozisyon boyutu" maddesinin deterministik karşılığı (vol 3× artınca boyut küçülür).

**Testler:** `tests/test_faz_b_adaptation.py` — 11 test: metrik determinizmi, üç rejimin
ayrışması + az veride nötr varsayılan, rejime göre farklı davranış, kötü/iyi performans
kalibrasyonu, baskı > 60 agresifleşme, 200 turda bounds taşmaması, 20 işlemde tetikleme,
`execute_order`'ın adapte marj/kaldıraç sınırını gerçekten uygulaması, `STRATEGY_ADAPTATION`
olayının yalnız değişimde yazılması, baskının gerçek defterden gelmesi, drawdown koruması.

**Sonuç:** `181 passed` (A3 sonrası 170 + 11), ana paket **70,556 B** / 72,000 B gzip.

### 6.3 Bilinçli olarak yapılmayanlar (gerekçeli)

- **B6 Adaptasyon Günlüğü paneli (`TraderDossierSheet`):** veri ve olay artık var
  (`STRATEGY_ADAPTATION` + payload: `regime`, `pressure_pct`, `reason`, `params`,
  `win_rate`, `expectancy`, `max_drawdown_pct`) ve bildirim merkezinde görünüyor.
  Panelin kendisi `App.tsx` içine prop zinciri gerektiriyor; 72,000 B sınırını zorlamamak
  için **D1 (App.tsx bölme) sonrasına** bırakıldı. Sınır yükseltilmedi.
- **Tefeci ekonomisi (C1–C2)** ve **pg_cron (A4)**: sıradaki maddeler, bu turun kapsamı dışı.
- **P1-4 korelasyon kontrolü, P1-5 strateji havuzu:** motor yeniden yazımı gerektiriyor;
  "engine rewrite yok" kuralı ve D1 (tek worker) önceliği nedeniyle ertelendi.
- **P2-2 LICENSE:** gerçekten yok; hangi lisansın verileceği kullanıcı kararı olduğu için
  kendiliğimden eklemedim (MIT/Apache/GPL seçimi telif rejimini değiştirir).
- **Rapor §6 "sil/birleştir" listesi:** D3'ün `docs/` silme maddesi reddedildi (kullanıcı kararı).
  `kahvehaneZonePulse.ts` silme maddesi D5'te duruyor.
