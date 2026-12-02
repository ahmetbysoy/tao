# TEFECİ (github.com/ahmetbysoy/tao)
## Derinlemesine Ürün + Mimari Analiz ve Geliştirme Yön Raporu

> **Metodoloji:** Bu rapor repo okunarak yazılmıştır. İddiaların tamamı GitHub REST API,
> ham kaynak dosyalar (`src/backend/worker.py`, `ledger.py`, `traders/*.py`, `tur2_engine.py`,
> `feed.py`, `exchange_sim.py`, `supabase/schema.sql`, `readme.md`, `package.json`,
> `render.yaml`, `requirements.txt`) ve canlı site üzerindeki ölçüm sonuçlarına dayanır.
> Tahmin kullanılan her yerde ölçümler birlikte verilmiştir. *1 Aralık 2026 itibarıyla.*

---

## ⚠️ GÜNCELLEME — Faz A Denetimi (2ec0a3c)

> Bu bölüm, Faz A uygulaması sonrası `ahmetbysoy/tao@2ec0a3c` üzerinde yapılan
> bağımsız denetim sonucudur. **Ana bulgunun sonucunu değiştiriyor.**

### Doğrulananlar ✅

| İddia | Sonuç |
|---|---|
| `src/backend/repayment.py` var | ✅ HTTP 200 — saf fonksiyonlar, `MODE_SHARE` 0.80/0.40/0.10, `PRESSURE_FORCE_AGGRESSIVE = 60`, `MIN_REPAYMENT = 0.01` |
| A3 üç yerde de uygulanmış | ✅ `worker.py`, `tefeci-worker/index.ts`, `schema.sql` — üçünde de `TRIGGER_TEST_TRADE`/`SIMULATE_WHALE` **0 eşleşme** |
| Bilinmeyen komut sessizce yutulmuyor | ✅ `worker.py:720-721` → `logger.warning("Bilinmeyen komut tipi reddedildi")` |
| "Ölçülüyor ama kullanılmıyor" yarısı kapandı | ✅ `worker.py:34` → `from src.backend.tur2_engine import compute_debt_endurance`, `_auto_repay` içinde gerçekten çağrılıyor |
| Profil trigger'ı anonim kullanıcıyı atlıyor (S1 gerekçesi) | ✅ `handle_new_profile()` → `if coalesce(new.is_anonymous, false) then return new; end if;` |
| A3 yalnız Python'a uygulanmadı | ✅ `2ec0a3c` dosya listesinde `supabase/functions/tefeci-worker/index.ts` **var** |
| `FAZ_PLANI.md` 9 iddiayı doğrulamış | ✅ Dosya 136 satır; `jsonb_build_list` hatam #8 olarak kayıtlı |

### ❌ Yeni bulgu: A1 yalnız Python'da — canlı döngü hâlâ açık

`A1` commit'i (`239140ce6e`) yalnızca **4 dosya** değiştirdi:

```
added  docs/FAZ_PLANI.md
added  src/backend/repayment.py
modifi src/backend/worker.py
added  tests/test_repayment.py
```

**`supabase/functions/tefeci-worker/index.ts` değiştirilmedi.** `2ec0a3c`
anındaki o dosyada ölçüm:

| Arama | Eşleşme |
|---|---:|
| `repayment` / `choose_repayment` / `compute_repayment` | **0** |
| `REPAY_DEBT` | **0** |
| `DEBT_SETTLED` | **0** |
| `compute_debt_endurance` / `pressure_pct` | **0** |

TS worker'ın pozisyon kapatma yolu hâlâ eski: satır 438-490 → `realized_pnl`
güncellenir, `CLOSE_POSITION` olayı yazılır, **borca dokunulmaz.**

### Ve frontend TS worker'a bağlı

`src/frontend/utils/supabase.ts`:

```
:123  `${supabaseUrl}/functions/v1/tefeci-worker/health`
:135  `${supabaseUrl}/functions/v1/tefeci-worker/candles`
```

Yani arayüzün health göstergesi ve mum proxy'si **Supabase Edge Function**'ı
gösteriyor. `render.yaml`'daki Python worker'ın `/health`'i yalnız
`supabaseUrl` yokken (yerel geliştirme) fallback.

**Sonuç — iki senaryodan biri geçerli, ikisi de sorunlu:**

| Senaryo | Sonuç |
|---|---|
| **Yalnız TS çalışıyor** | A1'in üretimde **hiçbir etkisi yok.** "Çekirdek döngü kapandı" yalnız Python testlerinde doğru. |
| **İki worker da çalışıyor** | Python borç ödüyor, TS ödemiyor → **tutarsız devlet**, iki yazıcı. |

Ayrıca `render.yaml` deploy hook'unun boş olduğu notu, Python worker'ın
muhtemelen eski bir image ile (ya da hiç) çalıştığını düşündürüyor.

**Bu, D1'in "sıra 7" olamayacağını gösteriyor.** D1 bir temizlik değil,
**A1'in gerçekten yaşadığı ön koşulu.** Yeni sıra: D1-parity → D1 → A1-TS → A2.

### Faz B Denetimi — `de48bd4` + `7ee1a94` ✅ …ama yine yalnız Python

**Doğrulanan iyi iş:**

| Kontrol | Sonuç |
|---|---|
| `traders/perf.py`, `traders/calibration.py`, `regime.py` eklendi | ✅ 93 / 100 / 70 satır |
| `regime.py` gerçek veriden mi? | ✅ `_track_regime` → `BookTicker` mid + `ForceOrder` zaman damgaları; eşikler sabit, rastgelelik yok, veri azsa `RANGE` (nötr) |
| `execute_order` adapte riski **gerçekten** uyguluyor mu? | ✅ `worker.py:332` `trader.effective_margin_fraction(...)`, `:336` `trader.capped_leverage(...)`, `:359` `trader.entry_stop_loss(...)` |
| B5 geri besleme kapandı mı | ✅ `_refresh_trader_pressure` (`:496`) + `_recalibrate_trader` (`:504`) → `STRATEGY_ADAPTATION` (`:522`) |
| Rejim beslemesi | ✅ `_track_regime` (`:274`) → `detect_regime(closes, forceorders)` (`:302`), 5 sn'de bir, en şiddetli rejim kazanır |
| `NotificationFeed` rozeti | ✅ `Brain` ikonu → "ADAPTASYON" (menekşe), `TRADES` filtresine eklendi |
| Test | ✅ `tests/` 40 → 41 dosya (`test_faz_b_adaptation.py`, 284 satır) |

### ❌ Ama Faz B de TS worker'a gitmedi

`supabase/functions/tefeci-worker/index.ts` boyutu **üç commit'te de 44.566 B** —
`2ec0a3c`, `de48bd4`, `7ee1a94` aynı. `de48bd4` anındaki içerik taraması:

| Arama | Eşleşme |
|---|---:|
| `PerfMetrics` / `TradeRecord` | **0** |
| `PARAM_BOUNDS` / `calibration` / `recalibrat` | **0** |
| `regime` / `STORM` | **0** |
| `STRATEGY_ADAPTATION` | **0** |
| `pressure_pct` / `_refresh_trader` | **0** |
| `win_rate` / `expectancy` / `sharpe` | **0** |

Faz B commit'lerinin dosya listesi: `src/backend/*`, `docs/*`, `tests/*` ve
`NotificationFeed.tsx` (yalnız rozet). **Edge function'a dokunulmamış.**

**Biriken tablo:**

| Değişiklik | Python | TS Edge |
|---|:---:|:---:|
| A1 RepaymentPipeline | ✅ | ❌ |
| A3 sahte komut kaldırma | ✅ | ✅ |
| Faz B adaptasyon + rejim + B5 | ✅ | ❌ |

3 değişikliğin 2'si tek taraflı. Silme yayıldı, özellik yayılmadı.

### ⚠️ "Canlı kanıt" iddiası zayıf

> *"Canlıda `NotificationFeed-ZPehmHVX.js` içinde `ADAPTASYON` /
> `STRATEGY_ADAPTATION` mevcut."*

Bu yalnızca **UI'ın o rozeti görebileceğini** kanıtlar, **backend'in olayı
ürettiğini değil.** Rozet, string bundle'da olduğu için her koşulda görünür —
hiçbir `STRATEGY_ADAPTATION` satırı olmasa bile.

**Gerçek kanıt (sorgu):**

```sql
select type, count(*), max(created_at)
from public.events
where type = 'STRATEGY_ADAPTATION'
group by type;
```

- **0 satır** → adaptasyon Python'da çalışıyor ama canlı worker onu çalıştırmıyor
  (TS worker baskın) → Faz B de üretimde etkisiz.
- **≥1 satır** → Python worker canlıda → o zaman A1 de canlıda, ama TS ile
  **çift yazma** var → D1 daha acil.

Bu tek sorgu, "hangi worker yaşıyor" sorusunu da yanıtlar.

### 📐 Drift 1 parametre değil — 4 parametre

| Parametre | readme + `mehmet.py` | `tefeci-worker` (TS) |
|---|---|---|
| Kaldıraç | **50x** (`base_leverage = 50`) | **25** (`baseLeverage: 25`) |
| Marj oranı | `margin_fraction = 0.25` | `marginFraction: 0.22` |
| Stop loss | `liq × 1.001` | `slPct: 0.0055` |
| Take profit | `mid × 1.008` | `tpPct: 0.011` |

Yani iki worker **farklı bir strateji** uyguluyor, yalnız farklı kaldıraçla değil.
Ayrıca TS'teki `TRADER_PROFILES` sabit statik tablo — adaptasyon port edilse bile
TS tarafında kalıcı bir kalibrasyon katmanı yok.

### 🔧 `_auto_repay` için bir incelik

`worker._auto_repay` içinde `compute_debt_endurance(..., trader_equity=balance)`
çağrılıyor. `balance` yalnız **serbest bakiye**; trader'ın diğer sembollerde
açık pozisyonları varsa (`execute_order` sembol başına 1 pozisyon veriyor,
 trader başına değil → BTC/ETH/SOL üçü birden açık olabilir) kilitli marj
`balance`'a dahil değil.

Bu, `debt_to_equity` oranını **sistemli olarak şişirir** → `ratio_score` yüksek
→ `pressure_pct` 60'ı sık sık geçer → **agresif mod gereğinden sık zorlanır.**

**Öneri:** iki kavramı ayır —
- **Baskı hesabı için** gerçek özkaynak: `balance + diğer açık pozisyonların
  isolated_margin + unrealized` (`_compute_equity_metrics` ile aynı tanım)
- **Ödeme tavanı için** serbest bakiye (`available_balance=balance`) — doğru olan bu,
  kilitli marjla borç ödenemez

Yani `compute_repayment_amount`'taki `available_balance=balance` **doğru**,
`compute_debt_endurance`'taki `trader_equity=balance` **düzeltmeli.**

---

## 0. Yönetici Özeti

**Kullanıcının tanımladığı hedef:** *Trader'lar aldıkları borcu ödeyebilmek için doğru
analizler ve doğru kararlar almalı; kendi stratejilerini her zaman yeniden kurgulayıp
otomatik adapte olabilmeli.*

**Bu hedef mevcut kod tabanında GERÇEKLEŞEMEZ.** Bunun üç somut, kanıtlı nedeni var:

1. **Borç ödeme döngüsü sistemik olarak kopuk.** Trader'ın açtığı pozisyon kâra geçince
   para `balances[trader_id]` hesabına yazılıyor (`worker.py:340-352`) ve **borca hiçbir
   şekilde dokunulmuyor.** Borcu azaltan tek yol, oyuncunun arayüzden `COLLECT_DEBT`
   butonuna basması (`worker.py:561-580`). Yani trader'ın "borcu ödeyebilmesi" için
   **hiçbir teşviki, mekanizması veya zorunluluğu yok.** Borç sadece bileşik faizle
   büyüyor (`_oi_and_ledger_loop`, her 10 sn'de bir `tick_compounding`).

2. **Adaptasyon diye bir şey yok.** `BaseTrader.__init__` içinde sadece iki durum alanı
   var: `fear_trades_remaining` ve `mood`. Tüm strateji parametreleri constructor'da
   sabitlenmiş sabitler (`min_trade_usdt=10_000`, `obi_threshold=0.75`,
   `funding_threshold=0.0001`, `window=20`, `rsi_period=14`…). SL/TP yüzdeleri sabit
   (`0.996/1.003`, `1.008`, `0.994`…). `margin_fraction` sabit (`0.35/0.25/0.20/0.15`).
   Geçmiş performans gelecekteki parametreleri **hiç etkilemiyor.** Tek "uyum"
   mekanizması, çırak gönderildiğinde 3 işlem boyunca kaldıraçın yarıya inmesi.

3. **Ölçülen borç metrikleri iş mantığını hiç etkilemiyor.** `tur2_engine.py` içindeki
   `compute_debt_endurance()` fonksiyonu `burn_rate_per_min`, `debt_to_equity_ratio`,
   `pressure_pct` ve `badge` hesaplıyor — ama `worker.py` bu modülü **hiç import etmiyor**
   (`grep -n "tur2|debt_endurance|pressure_pct" worker.py` → **eşleşme yok**). Yani
   proje borç stresini ölçüyor, gösteriyor, ama trader'ın davranışına **geri
   beslemiyor.**

**Kısacası:** Oyun şu an "tefeci" simülasyonu değil, "tefecinin butonuna basınca ceza
uyguladığı, trader'ların rastgele ama gerçek piyasa verisiyle işlem açtığı bir vitrin."
İyi haber: altındaki piyasa altyapısı, likidasyon matematiği ve test/CI disiplini bu
döngüyü kurmaya fazlasıyla yeterli.

---

## 1. Amaç Analizi: Hedef Sistem Buna İzin Veriyor mu?

### 1.1 Mevcut para akışı (koddan)

```
execute_order (worker.py:261)
  margin = round(bal * signal.margin_fraction, 2)   ← sabit kesir, bakiyeye orantılı
  notional = margin * leverage
  bal -= margin

_close_position (worker.py:340)
  net_pnl = pos.close(exit_price)
  returned = max(0, isolated_margin + net_pnl)
  balances[trader_id] += returned          ← kâr buraya gidiyor
  realized_pnl[trader_id] += net_pnl
  # >>> BORCA DOKUNULUYOR MU? HAYIR <<<

_handle_liquidation (worker.py:392)
  loss = -(isolated_margin + entry_fee)
  realized_pnl += loss
  seized_liquidation_spoils += margin * 0.25   ← tefeci %25'i "yutuyor"
  for debt in debts: if trader matches → mark_busted(debt)   ← borç "patlıyor"

COLLECT_DEBT (worker.py:561)
  collect_amt = min(amount, bal, owed)
  balances[trader_id] -= collect_amt
  ledger.repay(debt_id, collect_amt)        ← TEK GERİ ÖDEME YOLU (manuel)
```

**Kritik sonuç:** Trader kâr ettiğinde borç azalmıyor. Trader likide olduğunda borç
`patladı` oluyor ama **kalan borç silinmiyor**, sadece durumu değişiyor. Yani oyuncu
için tek gerçek "kazanç" yolu, zaten elindeki parayı manuel toplamak — bu da
**stratejiyle ilgisi olmayan bir tıklama.**

### 1.2 Borç büyüme eğrisi (ölçüm)

`INITIAL_DEBT_PROFILES` (`worker.py:96-102`):

| Trader | Ana para | Faiz/oran | Bileşik periyot | Süre |
|---|---|---|---|---|
| selo | 1.200 | %12 | 90 sn | 210 sn |
| mehmet | 1.000 | %10 | 120 sn | 330 sn |
| kemal | 1.500 | %08 | 150 sn | 540 sn |
| nuri | 1.000 | %07 | 180 sn | 780 sn |
| sevil | 2.000 | %06 | 240 sn | 1.140 sn |

`DebtRecord.compound_if_due` (`ledger.py`): her periyotta `principal *= (1 + rate)`;
vade aşıldığında `status = gecikti` ve oran `penalty_multiplier = 1.5` ile çarpılıyor.

**Selo için:** 1.200 → 210 sn içinde 2 bileşikleme → `1200 × 1.12² = 1.505,28`.
Vade aşıldıktan sonra her 90 sn'de `×1.18`. Yani borç **üstüne basıldıkça katlanıyor,
ödendikçe azalıyor** — mekanik doğru tasarlanmış. Sorun mekanikte değil, **borcun
karşı tarafında:** trader'ın borcu kapatmaya dair hiçbir davranışı yok.

### 1.3 Adaptasyon: mevcut durum (kod kanıtı)

```python
# src/backend/traders/__init__.py — STRATEJİNİN TAMAMI
class BaseTrader:
    def __init__(self) -> None:
        self.fear_trades_remaining: int = 0
        self.mood: str = "focused"   # focused | greedy | panicked | busted

    def trigger_fear(self, trades: int = 3) -> None: ...
    def adjust_leverage(self, desired_leverage: int) -> int:
        if self.fear_trades_remaining > 0:
            self.fear_trades_remaining -= 1
            return max(2, desired_leverage // 2)   # ← tek "adaptasyon" bu
        return desired_leverage
```

Beş trader'ın da strateji sınıfı **tek bir `on_event` metodu** ve **tek bir koşul**
üzerine kurulu:

| Trader | Tetikleyici | Sabit parametreler |
|---|---|---|
| Selo | 1 sn içinde 5× ≥10.000$ market buy | `min_trade_usdt=10_000`, `streak=5`, `margin=0.35`, SL `×0.996`, TP `×1.003` |
| Mehmet | ≥50.000$ forceOrder + 1.5 sn içinde dönüş | `min_liq=50_000`, `margin=0.25`, SL `×1.001`, TP `×1.008` |
| Nuri | funding > %0,01 **ve** OI düşüyor | `threshold=0.0001`, `margin=0.20`, SL `×1.006`, TP `×0.990` |
| Kemal | OBI ≥ 0,75 ve fiyat MA'ya yakın | `obi_threshold=0.75`, `spoof=200ms`, `margin=0.20`, SL `×0.994`, TP `×1.008` |
| Sevil | BB alt bandı + RSI < 30 | `window=20`, `rsi=14`, `margin=0.15`, SL `×0.992`, TP `sma` |

**Olmayanlar:** piyasa rejimi algılama, volatilite hedefli boyutlandırma, drawdown
kontrolü, strateji seçimi/değişimi, geçmiş performans hafızası, korelasyon kontrolü,
günlük zarar limiti, parametre kalibrasyonu, öğrenme.

`win_counts` / `loss_counts` tutuluyor (`worker.py:137-141`) ama sadece `mood`
değiştirmek için kullanılıyor: 2 kazanç üst üste → `greedy`, bakiye < 300 → `panicked`,
likidasyon sonrası bakiye < 100 → `busted`. **Mood sadece UI/etiket; işlem kararına
hiç girmiyor.**

### 1.4 Ölçüm var, geri besleme yok (en çarpıcı bulgu)

`tur2_engine.compute_debt_endurance()` şunları hesaplıyor:

```python
burn_rate_per_min = owed * (interest_rate / period_minutes)
debt_to_equity     = owed / trader_equity
pressure_pct       = min(100, ratio_score + overdue_score + enforcer_score)
badge              = "BORÇSUZ" | "YENİ BORÇLU" | "TERLEYEN" | "DEMİR SİNİR" | "EFSANE DAYANIKLI" | "VADE AŞIMI" | "KRİTİK GECİKME"
```

Bu metrikler `DebtEndurancePanel` ve `debtEndurance.ts` ile **gösteriliyor**.
Ama `worker.py`'nin import listesinde `tur2_engine` **yok** ve grep ile de eşleşme yok.

> **Yani proje, "trader ne kadar baskı altında" sorusunun cevabını biliyor,
> ama bu cevabı hiçbir kararda kullanmıyor.**

---

## 2. En Kritik Eksikler

### P0 — Oyunun varoluş nedeni

| # | Eksik | Kanıt | Etkisi |
|---|---|---|---|
| **P0-1** | **Kâr → borç geri ödeme köprüsü yok** | `_close_position` borca dokunmuyor; tek yol manuel `COLLECT_DEBT` | Ana döngü kopuk. Trader'ın "borcu ödeyebilmesi" fiziksel olarak imkânsız. |
| **P0-2** | **Trader'ın strateji yeniden kurgulama/uyarlama mekanizması yok** | `BaseTrader`'da 2 alan; tüm parametreler constructor sabiti | Hedeflenen "auto adaptasyon" hiç yok. |
| **P0-3** | **Borç stresi → risk iştahı bağlantısı yok** | `compute_debt_endurance` sadece UI'da; worker import etmiyor | Borcun trader davranışına etkisi sıfır. |
| **P0-4** | **Oyuncu komutları anonim ve global** | `public_insert_commands ... to anon`; `events` tablosunda `user_id` **yok** | Herkes çapa atabilir. Oyuncu kimliği komutlara bağlı değil → çok oyunculu/kişisel skor imkânsız. |
| **P0-5** | **İki paralel worker, tek veritabanı** | Render Docker Python (`worker.py` 42,5 kB) + Supabase Edge TS (`tefeci-worker` 46,1 kB), ikisi de aynı tablolara yazıyor | Çift yazma, yarış durumu, hangisinin canlı olduğu repodan anlaşılamıyor. |
| **P0-6** | **pg_cron/pg_net kurulumu reprodüksiyon edilemiyor** | Edge function docstring'i "pg_cron every 15s" diyor; `schema.sql` ve migration'larda `cron.schedule` / `net.http_post` **yok**; README'de de yok | Yeni kurulumda worker çalışmaz. |

### P1 — Oyun derinliği

| # | Eksik | Açıklama |
|---|---|---|
| **P1-1** | **Piyasa rejimi algılama** | Realized vol (ATR), trend gücü (slope/ADX), funding/OI rejimi → `TREND / RANGE / STORM`. Trader'lar rejime bağımsız çalışıyor; gerçek trader'ın birinci özelliği bu. |
| **P1-2** | **Volatilite hedefli pozisyon boyutu** | Şu an `margin = bal × sabit kesir`. Volatilite 3× artınca aynı boyutla giriyor → anlamsız risk. `notional` vol'a bölünmeli. |
| **P1-3** | **Drawdown / günlük zarar limiti** | Likidasyon eşiği dışında koruma yok. `bal < 50` ise işlem açmıyor ama büyük kayıptan sonra agresifleşmiyor. |
| **P1-4** | **Pozisyon korelasyon kontrolü** | BTC/ETH/SOL üçü de aynı anda LONG açabiliyor. Tek risk aslında üç pozisyon. |
| **P1-5** | **Strateji havuzu / rejime göre seçim** | Her trader'a 2-3 alternatif strateji verilip rejimle seçtirilmeli. Şu an her karakterin **tek** stratejisi var. |
| **P1-6** | **Görünür öğrenme geçmişi** | `positions.reason_entry` var ama "geçen 20 işlemde neyi değiştirdim, neden" geçmişi yok. Adaptasyon görünmez olursa oyuncu fark etmez. |
| **P1-7** | **Tefeci tarafında gerçek karar seti** | Şu an 7 komut var, çoğu cezalandırıcı ve anlamsız (bkz. §3). Oyuncunun stratejik derinliği yok. |
| **P1-8** | **Borç yapılandırma / yeniden taksitlendirme** | Gerçek tefecilikte asıl araç bu. Şu an sadece "faizi katla" var. |
| **P1-9** | **Teminat / ipotek mantığı** | Trader'ın sermayesinden borç karşılığı kesinti yok. `seized_liquidation_spoils` sadece likidasyonda %25. |
| **P1-10** | **Tefecinin kendi ekonomisi** | `tefeci_profit` hesaplanıyor (`worker.py:744`) ama tefecinin sermaye maliyeti, zarar yazması, iflas riski yok. Oyuncu yenilince bir şey kaybetmiyor. |

### P2 — Kalite & sürdürülebilirlik

| # | Eksik | Ölçüm |
|---|---|---|
| **P2-1** | `App.tsx` monoliti | 3.074 satır / 121,0 kB tek dosya |
| **P2-2** | LICENSE yok | `LICENSE` → HTTP 404 |
| **P2-3** | İş mantığı iki dilde kopyalanmış | `worker.py` 42,5 kB + `tefeci-worker/index.ts` 46,1 kB = 88,6 kB çift kod. Somut drift kanıtı: README Mehmet'i **50x**, edge function `mehmet baseLeverage: 25` |
| **P2-4** | Test / iş mantığı oranı | `tests/` **644,7 kB / 38 dosya** vs `src/backend/` **134,0 kB** → **4,8×** |
| **P2-5** | TODO çöplüğü | `docs/` **252,9 kB / 5 dosya** (tek dosya 138 kB) |
| **P2-6** | İsim tutarsızlığı | repo `tao` · açıklama `Tao game` · package `tefeci-frontend` · başlık `TEFECİ` |
| **P2-7** | Ölü kod çok az (olumlu) | 108 frontend dosyasından yalnızca **1'i** erişilemez: `kahvehaneZonePulse.ts` (3.833 B) |

---

## 3. Gereksiz / Aşırı Özellikler (ölçülmüş)

### 3.1 Repo kesiti

| Kategori | Boyut | Dosya | Pay |
|---|---:|---:|---:|
| Medya (`public/`) | **4.952,7 kB** | 123 | **%64** |
| Kod (`src/` + `supabase/`) | 1.747,4 kB | 136 | %22,5 |
| Test (`tests/`) | 644,7 kB | 38 | %8,3 |
| Doküman (`docs/`) | 252,9 kB | 5 | %3,3 |
| QA tooling (`scripts/`) | 53,7 kB | 5 | %0,7 |
| Yapılandırma | 12,1 kB | 7 | %0,2 |
| **Toplam** | **7.757,0 kB** | **321** | |

### 3.2 Çekirdek döngü vs kenar özellik

| | Boyut | Dosya | Pay |
|---|---:|---:|---:|
| Çekirdek (iş mantığı + borç + piyasa UI) | **716,4 kB** | 62 | **%9,2** |
| Kenar (sahne, ses, mini oyun, ilerleme, medya) | **7.040,6 kB** | 259 | **%90,8** |

> **Repo'nun %91'i oyunun ana döngüsüyle ilgili değil.**

### 3.3 Kenar özellik kırılımı

| Özellik | Boyut | Dosya | Değerlendirme |
|---|---:|---:|---|
| **Ses / TTS (mp3 dahil)** | **2.287,5 kB** | 50 | En büyük kalem. Kodu 116,4 kB / 11 dosya — makul. Ama **40 mp3 = 2.181,2 kB (%28 repo)**. Git LFS yok. |
| **Kahvehane sahnesi & sosyal** | 504,4 kB | 14 | Estetik kimlik — tamamen çıkma. Ama **74 kB'lık `IsometricKahvehaneCanvas.tsx`** + 6 ayrı kahvehane util dosyası (`kahvehaneRoomRenderer` 22,7 kB, `kahvehaneLabelLayout` 12,4 kB, `kahvehaneSocial` 9,8 kB…) tek modülde toplanmalı. |
| **İlerleme / lig / kariyer** | 430,9 kB | 14 | `weeklyLeague`, `mahalleKupasi`, `patronCareer`, `playerSeat`, `senetDuelBridge` — çekirdek döngüyle **doğrudan ilgisi yok.** En az 2'si çıkarılmalı. |
| **Mum replay / kanıt** | 406,5 kB | 9 | Eğitim/kanıt değeri var (gerçek veri tekrarı). Ama **81,095 B `CandleReplay.tsx`** ikinci en büyük dosya — bölünmeli. |
| **Fitil Avı mini oyunu** | 180,1 kB | 7 | **10 saniyelik UP/DOWN tahmin oyunu**: 1000 puan, streak çarpanı (1.0×→2.0×), tilt guard, soğuma süresi (`scoring.py`). Bu bir **kumar/iddia mini oyunu** ve ana fantasy (tefeci borcu) ile **ilgisiz.** Çıkarılmalı ya da borca bağlanmalı. |
| **Auth & profil** | 163,8 kB | 15 | Gerekli. Ama `test_auth_001.py` **47.078 B** + `test_auth_002.py` **33.229 B** = 80 kB tek başına. |
| **Ayar sayfaları** | 46,3 kB | 2 | `AudioVisualSettingsSheet.tsx` **39.993 B** — tek bir ayar sheet'i 40 kB. Aşırı. |
| **Doküman (`docs/`)** | 252,9 kB | 5 | Sprint TODO'ları. Repo dışında tutulmalı. |
| **QA tooling** | 53,7 kB | 5 | `visual_audit_runner.py` 25,3 kB + `visual_audit_smoke.mjs` 21,2 kB. Kapsamlı ama tek kişilik projede ağırlık. |

### 3.4 "Gereksiz" derken: kod ölü değil, özellik fazla

Ölçüm sonucu **dürüst not:** 108 frontend dosyasının yalnızca **1 tanesi**
erişilemez durumda (`kahvehaneZonePulse.ts`, 3.833 B). Yani kod tabanı şişkin ama
**ölü kod neredeyse yok** — bu iyi bir işaret. Sorun kodun ölü olması değil,
**her özelliğin gerçekten kullanılıyor olması**: her biri bir yere bağlı, dolayısıyla
hiçbiri sessizce atılamıyor. Bu, şişkinliğin en pahalı türü.

---

## 4. Mevcut Komut Seti Değerlendirmesi (oyuncu aksiyonları)

`schema.sql` → `public_insert_commands` izin listesi:

| Komut | Değerlendirme | Karar |
|---|---|---|
| `ISSUE_DEBT` | Çekirdek — borç verme | **TUT** |
| `COLLECT_DEBT` | Çekirdek — tahsilat | **TUT** (ama otomatik ödemeyle tamamla) |
| `DOUBLE_INTEREST` | Cezalandırıcı. Trader'ı `panicked` yapıyor ama **stratejisini değiştirmiyor.** Sonuç: aynı davranışı sürdürüyor, sadece etiketi değişiyor. | **YENİDEN TASARLA** → yalnızca vade aşımında, ve karşılığında yapılandırma seçeneği sun |
| `SEND_ENFORCER` | 3 işlem kaldıraç yarıya iniyor. İronik: **riski azaltıyor**, yani tefeci cezalandırırken trader'ı koruyor. | **YENİDEN TASARLA** → tehdit trader'ı strateji değiştirmeye zorlamalı |
| `FORCE_CLOSE` | Pozisyonu kapatıyor — tefecinin piyasaya müdahale etmesi temel olarak anlamsız | **KALDIR** veya "teminata el koyma"ya dönüştür |
| `TRIGGER_TEST_TRADE` | `worker.py:617` — rastgele LONG/SHORT açıyor, SL/TP `0.996/1.005`. **Neden var olduğu anlaşılamıyor.** | **KALDIR** |
| `SIMULATE_WHALE` | `worker.py:668` — sahte likidasyon olayı üretiyor. Repo'nun "sıfır sahte veri" ilkesine aykırı. | **KALDIR** veya gerçek veriden tetiklenen bir "balina radarı" yap |

**Eklenecekler:** `RESTRUCTURE` (yapılandırma: vade uzat + faiz düşür + teminat iste),
`SEIZE_COLLATERAL` (sermayeden kes), `RESELL_DEBT` (borcu devret), `FORGIVE` (affet —
tefeci itibar kaybeder), `COACH_LIMIT` (maks kaldıraç/gün limiti kısıtı),
`AUDIT_STRATEGY` (trader'ın stratejisini görmesi/rapor alması).

---

## 5. Önerilen Yön: "TEFECİ" Neyye Evrilmeli?

### 5.1 Temel tasarım tezi

> **Tefecinin amacı trader'ı borca batırmak, trader'ın amacı ödemektir.
> Oyun bu iki niyetin çatışmasıdır — şu an bu çatışma yok,
> çünkü trader'ın niyeti yok.**

Mevcut sistemde tefeci "düğmeye basar", trader "ceza yer". İkisi de birbirini
**etkilemiyor.** İstenen oyun bunun tersidir: **kararlar birbirini geri beslemeli.**

### 5.2 Önerilen temel döngü (Core Loop)

```
┌─────────────────────────────────────────────────────────────────┐
│ 1. SÖZLEŞME   Tefeci, trader'a borç verir:                     │
│                ana para, faiz, vade, teminat, yaptırımlar       │
│                                                                 │
│ 2. ANALİZ     Trader, gerçek Binance verisinde                 │
│                PİYASA REJİMİ algılar (TREND/RANGE/STORM)        │
│                                                                 │
│ 3. KARAR      Rejime uygun strateji + vol-hedefli boyut seçer  │
│                                                                 │
│ 4. BASKI      Borç stresi (pressure_pct) risk iştahını         │
│                kaydırır → borcu kapatmak için agresifleşir      │
│                                                                 │
│ 5. SONUÇ      Kâr → borç otomatik azalır / zarar → borç büyür   │
│                                                                 │
│ 6. ADAPTASYON Periyodik değerlendirme: win-rate, sharpe,        │
│                max-DD → parametreler yeniden kalibre edilir     │
│                (borç varken agresif, borç yokken muhafazakâr)   │
│                                                                 │
│ 7. TEFCERİ    Tefeci karar verir: faiz katla · yapılandır ·     │
│                teminata el koy · affet · devret · kısıtla       │
│                                                                 │
│ → 1'e dön                                                                     │
└─────────────────────────────────────────────────────────────────┘
```

### 5.3 P1 — Borç ↔ kâr köprüsü (`RepaymentPipeline`)

İki tasarım seçeneği, ikisi de koddan uygulanabilir:

**Seçenek A — Otomatik (basit):** `_close_position` içinde
```python
auto_share = min(net_pnl * 0.50, debt.current_owed())   # kârın %50'si borca
if auto_share > 0:
    balances[tid] -= auto_share
    await self.ledger.repay(debt.de_id, auto_share)
```
**Seçenek B — Trader kararı (önerilen, daha oyun):** Trader kapatırken
`RepaymentIntent` üretir: `aggressive` (%80 borç), `balanced` (%40),
`survival` (%10). Bu niyet **borç stresine** göre belirlenir
(`pressure_pct > 60` → agresif). Böylece borç gerçekten bir **karar değişkeni** olur.

**Kabul kriteri:** Trader 10 işlem boyunca kârlı giderse borcu gerçekten kapanmalı;
borç kapanmadan `ödendi` durumuna geçmemeli.

### 5.4 P0 — Adaptasyon motoru (`StrategyEvolver`)

Mevcut `BaseTrader` yerine:

```python
@dataclass
class StrategyState:
    params: dict[str, float]        # obi_threshold, rsi_period, sl_mult, tp_mult, margin_fraction, max_lev
    regime_affinity: dict[str, float]   # TREND/RANGE/STORM uyumu
    metrics: PerfMetrics            # win_rate, expectancy, sharpe, max_dd, n
    updated_ms: int

class AdaptiveTrader(BaseTrader):
    def evaluate(self, now_ms) -> None:      # her N işlem veya 5 dk'da bir
        m = compute_metrics(self.trade_history)
        if m.n >= MIN_SAMPLES:
            self.params = calibrate(self.params, m, regime=self.regime)
    def on_event(self, event) -> TradeSignal | None:
        ...  # parametreleri StrategyState'ten okur, sabitten değil
```

**Kalibrasyon mekanizması (deterministik, rastgele değil):**
- Basit **parametre arama** (grid / koordinat inişi) — repo zaten "zero randomness"
  ilkesini savunuyor, buna sadık kalınmalı.
- **Rejim koşullu seçim:** her trader'ın 3 strateji varyantı olsun; rejim
  algılayıcı en yüksek beklenen değeri (son N işlemlik) seçsin.
- **Borç baskısı çarpanı:** `pressure_pct` yüksekse `margin_fraction` ve
  `max_lev` yukarı, `sl_mult` daralır (daha sık stop). Bu **borç tuzak dinamiğini**
  yaratır: borcu olan trader kontrolsüz agresifleşir ve patlar — tefecinin işine gelir.

**Görünürlük zorunlu:** `TraderDossierSheet` içinde "Adaptasyon Günlüğü":
```
14:32  Rijim: STORM  →  Sevil: rsi_period 14 → 9, sl_mult 0.992 → 0.988
       Neden: son 12 işlemde win-rate %25 → %58, max-DD %18 → %7
       Borç baskısı: 71/100 (agresif moda geçildi)
```

### 5.5 P1 — Piyasa rejimi algılama (`MarketRegime`)

Mevcut veri yeterli: `feed.py` zaten `markPrice@1s`, `depth20@100ms`, `aggTrade`,
`forceOrder` ve OI veriyor.

| Rejim | Ölçüt | Trader davranışı |
|---|---|---|
| `TREND` | Realized vol < eşik **ve** fiyat slope > 0 | Momentum stratejisi aktif, TP geniş |
| `RANGE` | ATR bandı sıkışık, OBI ortada | Mean-reversion (Sevil) baskın, TP dar |
| `STORM` | Realized vol > eşik **veya** forceOrder yoğunluğu > eşik | Boyut küçülür, kaldıraç düşer, yalnızca fitil avı (Mehmet) aktif |

`quant_analytics.py` (10,4 kB) ve `quantAnalytics.ts` (21,2 kB) zaten var —
**yeniden yazmadan** rejim tahminini bunlara eklemek en düşük maliyetli yol.

### 5.6 P0 — Tefeci tarafında gerçek strateji

Tefecinin de **kendi hedefi** olmalı (bu, `tefeci_profit` metriğinin ötesine geçer):

- **Hedef:** Trader'ı vade içinde ödemeye zorlamak (kısa vadeli kâr) **veya**
  batırmak (teminata el koyup uzun vadeli kâr). İkisi çelişir → oyuncu seçim yapar.
- **Bütçe:** Tefecinin sermayesi olsun. Çırak göndermek, affetmek, yapılandırmak
  **maliyetli** olsun. Şu an hiçbir karar tefeciye pahalıya mal olmuyor → sonsuz spam.
- **İtibar:** Affetmek → yeni borç verilebilirlik artar, katlamak → trader kaçar.
- `patronCareer.ts` (13,7 kB) ve `weeklyLeague.ts` (8,0 kB) **zaten bu role uygun** —
  yeniden yazmak yerine tefeci ekonomisine bağlanmalı (bkz. §6).

### 5.7 P0 — Kimlik & çok oyunculu

`events` tablosuna `user_id uuid references auth.users(id)` eklenmeli ve
`public_insert_commands` policy'si `with check (auth.uid() = user_id)` olmalı.
`profiles` tablosu ve Google OAuth + magic link **zaten kurulu** (`auth001`/`auth002`
commit'leri) — altyapı hazır, sadece komutlara bağlanmamış.

---

## 6. Ne Silinmeli / Ne Birleştirilmeli

### Silinecek (çekirdek döngüye katkısı yok)

| Öğe | Kazanç | Gerekçe |
|---|---|---|
| `TRIGGER_TEST_TRADE`, `SIMULATE_WHALE` komutları | - | Rastgele pozisyon / sahte olay. "Sıfır sahte veri" ilkesine aykırı. |
| `Fitil Avı` mini oyunu (7 dosya, 180,1 kB) | -180,1 kB | 10 sn'lik UP/DOWN bahis oyunu. Tefeci fantasy'siyle ilgisiz. *Alternatif:* "teminat kumarı" olarak borca bağla. |
| `docs/` TODO'ları (5 dosya) | -252,9 kB | Issue'lara / ayrı docs-repo'ya taşı. |
| `weeklyLeague` **veya** `mahalleKupasi` (ikisinden biri) | ~-100 kB | İkisi de sosyal ilerleme; aynı işi yapıyor. |
| `senetDuelBridge` + `senet` sahnesi | ~-140 kB | Ayrı bir düello modu; ana döngüyle ilişkisiz. |
| `AudioVisualSettingsSheet.tsx` (40 kB) | -30 kB | Basitleştir — 40 kB tek sheet aşırı. |
| 40 mp3'ün bir kısmı | ~-1.000 kB | 5 karakter × 8 replik yeterli. LFS'e taşı. |

### Birleştirilecek

| Dağınık yapı | Birleşik yapı |
|---|---|
| `worker.py` (42,5 kB) **+** `tefeci-worker/index.ts` (46,1 kB) | **Tek** iş mantığı. Ya Python worker tek olsun (Edge sadece tetikleyici kalsın), ya da şema/parametreler tek bir JSON'dan üretilsin. README↔kod kaldıraç tutmazlığının kökü bu. |
| 6 kahvehane util dosyası (52 kB) | `kahvehane/` modülü |
| 11 ses dosyası (116,4 kB) | `audio/` servisi |
| `App.tsx` (3.074 satır / 121 kB) | Oda/sekreterlik katmanı + her oda kendi dosyası |
| `quant_analytics.py` (10,4) **+** `quantAnalytics.ts` (21,2) | Tek metrik kaynağı (backend üretsin, frontend okusun) |
| 5 trader strateji dosyası + `StrategyState` | `strategies/` paketi: `base.py`, `adaptive.py`, `regime.py` |

---

## 7. Yol Haritası

### Faz A — Çekirdek Döngüyü Çalıştır (en yüksek etki, düşük risk)
1. `_close_position` → `RepaymentPipeline` (Seçenek B: trader kararı)
2. Borç kapandığında `ödendi` + trader rahatlama olayı
3. `events.user_id` + RLS kısıtı (anon komut kaldır)
4. `TRIGGER_TEST_TRADE` / `SIMULATE_WHALE` sil
5. pg_cron/pg_net kurulumunu `schema.sql`'e ekle (reprodüksiyon)

**Kabul kriteri:** 10 işlem sonrası borç gerçekten azalıyor; anonim komut
artık insert edilemiyor; `pytest` yeşil.

### Faz B — Adaptasyon
1. `StrategyState` + `PerfMetrics` (tüm trader'lar için ortak)
2. `evaluate()` döngüsü (N işlem / 5 dk)
3. `MarketRegime` algılayıcı (`quant_analytics` üzerine)
4. Borç baskısı → risk iştahı çarpanı
5. `TraderDossierSheet`'e Adaptasyon Günlüğü

**Kabul kriteri:** Aynı trader iki farklı rejimde **farklı** parametrelerle işlem
açıyor; günlükte değişiklikler görünüyor; testlerle sabit.

### Faz C — Tefeci Ekonomisi
1. Tefeci sermayesi + maliyetli komutlar
2. Yeni komutlar: `RESTRUCTURE`, `SEIZE_COLLATERAL`, `RESELL_DEBT`, `FORGIVE`,
   `COACH_LIMIT`, `AUDIT_STRATEGY`
3. İtibar sistemi (`patronCareer`'ı buna bağla)
4. Gerçek oyuncu kimliği + kişisel skor tablosu

### Faz D — Temizlik
1. `App.tsx` bölünmesi
2. İki worker'ın tekilleştirilmesi (drift'i bitir)
3. `docs/` taşıma, LICENSE ekle, medya için LFS
4. `Fitil Avı` kararı: çıkar veya borca bağla
5. Test boyutlarını düşür (4,8× → hedef ≤2×)

---

## 8. Takip Edilecek Metrikler

| Metrik | Neden | Mevcut durum |
|---|---|---|
| `borç geri ödeme oranı` (otomatik + manuel / toplam borç) | Ana döngünün çalıştığının kanıtı | **Yok** |
| `trader adaptasyon sıklığı` (parametre değişimi / saat) | Adaptasyonun çalıştığının kanıtı | **Yok** |
| `rejim doğruluğu` (tahmin vs sonraki N bar davranışı) | Rejim algılamanın değeri | **Yok** |
| `borç stresi → sonraki işlem beklenen değeri` | Borcun gerçekten karar değiştirdiğinin kanıtı | Ölçülüyor ama **kullanılmıyor** |
| `max drawdown / trader` | Risk yönetimi | Yok |
| `tefeci sermaye getirisi` | Oyuncu tarafının anlamı | `tefeci_profit` var, ama sermayeye oranlı değil |
| `repo'da çifte iş mantığı boyutu` | Mimari sağlığın göstergesi | 88,6 kB (hedef: 0) |

---

## 9. Sonuç

Proje **yanlış yerde derinleşmiş.** Piyasa altyapısı, likidasyon matematiği, RLS,
CI ve test disiplini bir üst düzey mühendislik işi — bunlar kolay kazanılmıyor.
Ama oyunun kalbi olan **"borç → motivasyon → adaptasyon → sonuç"** döngüsü
**hiç kurulmamış.** Onun yerine kahvehane sahnesi, 40 mp3, lig tablosu, düello
modu ve 10 saniyelik bahis mini oyunu inşa edilmiş.

**Önerilen strateji:** Yeni özellik eklemeden önce §7 Faz A'yı bitirin. Faz A
tamamlandığında oyun gerçekten "tefeci" olur — çünkü trader ilk kez **borcu
ödemek için** karar vermek zorunda kalır. Sonra Faz B ile bu kararlar
**kendiliğinden uyum sağlamaya** başlar. §6'daki silme/birleştirme işleri
paralel yürüyebilir ve repo boyutunu ~%35 azaltır.

---

*Bu rapor `reports/TEFECI_TODO_PROMPT.md` dosyasındaki uygulama prompt'u ile
birlikte kullanılacak şekilde hazırlanmıştır.*
