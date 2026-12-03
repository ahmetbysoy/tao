> ARŞİV — 3 Aralık 2026 · Bu görev listesi uygulandı; yerini `docs/review/TAO_TODO_PROMPT.md` aldı.
> Bağlayıcı değildir; güncel bilgi için `docs/DURUM.md` ve `docs/OPERASYON.md`.

# TEFECİ — BÜYÜK UYGULAMA TODO PROMPT'U

> **Kullanım:** Bu belgeyi olduğu gibi bir kod ajanına (Claude Code, Cursor, Copilot
> Workspace vb.) ver. Repo `ahmetbysoy/tao` üzerinde çalışır. Görevler sıralıdır;
> her fazın kendi kabul kriteri ve testi vardır. Faz A tamamlanmadan Faz B'ye geçme.

---

## 📋 PROMPT (kopyala-yapıştır)

```
Sen bir senior full-stack + quant mühendisisin. github.com/ahmetbysoy/tao
(TEFECİ) deposu üzerinde çalışacaksın. Görevin yeni özellik eklemek değil,
oyunun ÇEKİRDEK DÖNGÜSÜNÜ kurmak.

## PROJE HAKKINDA BİLDİKLERİN (doğrulanmış, tekrar doğrulama)

- Hibrit: Python 3.11 asyncio backend (src/backend/) + React 18 / Vite 5 /
  Tailwind v4 frontend (src/frontend/) + Supabase Postgres/Realtime/Edge
- Gerçek Binance USD-M Futures WSS verisi (BTCUSDT, ETHUSDT, SOLUSDT):
  bookTicker, aggTrade, markPrice@1s, forceOrder, depth20@100ms
- 5 sabit-strateji trader: Selo(75x), Mehmet, Nuri, Kemal, Sevil
- Borç defteri: bileşik faiz (ledger.py), vade aşımında penalty_multiplier=1.5
- Komut kuyruğu: Supabase `events` tablosu (processed=false satırları worker okur)
- CI: pytest + Playwright + 72kB gzip bundle bütçe kapısı + görsel QA
- Deploy: Vercel (frontend) + Render Docker (Python worker) + Supabase Edge Function

## MEVCUT DURUM — SORUNLAR (bunları çözeceksin)

1. KAPALI DÖNGÜ: _close_position() kârı balances[]'a yazıyor ama BORCA DOKUNMUYOR.
   Tek geri ödeme yolu oyuncunun COLLECT_DEBT butonu. → Ana döngü kopuk.
2. ADAPTASYON YOK: BaseTrader'da sadece fear_trades_remaining + mood var.
   Tüm strateji parametreleri constructor sabiti. Geçmiş performans geleceğe
   hiç dönmüyor. compute_debt_endurance() hesaplanıyor ama worker.py bunu
   import bile etmiyor (sadece UI'da).
3. ANONİM KOMUT: events tablosunda user_id yok; RLS `to anon` ile 7 komut
   tipine insert izni var. Herkes çapa atabilir.
4. ÇİFT WORKER: worker.py (42.5kB Python) + supabase/functions/tefeci-worker
   (46.1kB TS) aynı tablolara yazıyor. Drift kanıtı: README Mehmet=50x,
   edge function mehmet baseLeverage=25.
5. GEREKSİZ: TRIGGER_TEST_TRADE (rastgele pozisyon), SIMULATE_WHALE (sahte olay).

## PROJENİN İLKELERİ (bunlara SIKI SIKI BAĞLI KAL)

- **SIFIR SAHTE VERİ:** Fiyat, olay veya sonuç UYDURMA. Her sayı gerçek kaynaktan
  veya deterministik hesaptan gelecek. Rastgelelik (random, Math.random) KULLANMA.
  "Zero randomness, zero fake prices" projesin kendi ilkesi.
- **Deterministik testler:** Aynı giriş → aynı çıkış. Testlerde network yok.
- **Türkçe:** Oyun metinleri, commit'ler, log mesajları Türkçe.
- **RLS:** Yeni tablolar için policy yaz, service-role anahtarı frontend'e KOYMA.
- **Bütçe:** Yeni ana entry JS gzip ≤ 72.000 bayt. Aşarsan kod böl (tree-shaking
  veya lazy import) — bütçeyi YÜKSELTME.
- **LICENSE dosyası yok** — ekleme, ayrı bir karar.

## ÇALIŞMA KURALLARI

- Mevcut davranışı KIRMA: `pytest -v` yeşil kalmalı. Kırılan testi gerekçesiyle
  güncelle, sessizce silme.
- Her görev için ÖNCE test yaz, SONRA implemente et.
- `App.tsx` (3.074 satır) dosyasına YENİ kod ekleme; yeni dosya aç.
- İki worker'dan birine dokunacaksan, davranış farkını önce testle göster.

---

# FAZ A — ÇEKİRDEK DÖNGÜ (önce bunu bitir)

## A1. RepaymentPipeline (kâr → borç köprüsü)
Dosya: src/backend/repayment.py (yeni), src/backend/worker.py (değişiklik)

Trader pozisyon kapatırken karar verir; otomatik değil, **onun kararı**:

    class RepaymentIntent(NamedTuple):
        mode: Literal["aggressive", "balanced", "survival"]
        share: float   # kârın borca gidecek oranı

    def choose_repayment(owed, pressure_pct, balance, mode_hint) -> RepaymentIntent:
        # aggressive = 0.80, balanced = 0.40, survival = 0.10
        # pressure_pct > 60 ise ve borç > 0 → agresif mod zorla
        # borç yoksa share = 0
        ...

worker._close_position() içine ekle:

    intent = choose_repayment(...)
    if intent.share > 0 and net_pnl > 0:
        pay = round(min(net_pnl * intent.share, debt.current_owed()), 4)
        if pay > 0:
            self.balances[tid] = round(self.balances[tid] - pay, 4)
            await self.ledger.repay(debt.debt_id, pay)

Ayrıca: `net_pnl < 0` olduğunda borç otomatik BÜYÜMESİN (zaten compound var),
ama `loss` borcun teminatından düşülecek şekilde bir `SEIZE` yolu bırak.

KABUL KRİTERİ:
- test_repayment.py: kârlı 10 işlem sonrası borç gerçekten azalıyor
- test_repayment.py: borç 0'a inince `ödendi` status'ü geçiyor
- test_repayment.py: pressure_pct > 60 ise share agresife zorlanıyor
- Borç yokken pay her zaman 0

## A2. Oyuncu kimliği — anonim komutu kapat
Dosya: supabase/migrations/0001_command_ownership.sql (yeni)

    alter table public.events add column if not exists user_id uuid
      references auth.users(id) on delete set null;

    drop policy if exists public_insert_commands on public.events;
    create policy public_insert_commands on public.events
      for insert to authenticated
      with check (
        auth.uid() = user_id
        and type in ('DOUBLE_INTEREST','SEND_ENFORCER','COLLECT_DEBT',
                     'ISSUE_DEBT','RESTRUCTURE','SEIZE_COLLATERAL',
                     'RESELL_DEBT','FORGIVE','COACH_LIMIT','AUDIT_STRATEGY')
      );

    -- okuma: kullanıcı kendi komutlarını + tüm olayları görebilir (mevcut kalır)
    create policy public_read_own_commands on public.events
      for select to authenticated using (user_id = auth.uid() or user_id is null);

Frontend: her insert'te `user_id` gönder (authSession zaten var, auth001/auth002
commit'lerinde Google OAuth + magic link kurulu).

### A2-karar: S1 (Supabase anonim oturum) — KABUL, 4 koruma ile

S1 doğru karar. Repodan doğrulandı: `handle_new_profile()` içinde
`if coalesce(new.is_anonymous, false) then return new; end if;` → **anonim
kullanıcı profil üretmiyor**, AUTH-002 ile çakışma yok. Ama 4 koruma şart:

**K1 — `user_id is null` satırları okunabilir kalmalı.**
Eski satırların `user_id`'si null. Policy'de yalnız insert'i sıkılaştır; select
politikasını geniş bırak:
    create policy public_read_events on public.events
      for select to anon, authenticated using (true);

**K2 — Sistem olayları RLS'e takılmamalı.**
Worker `REPAY_DEBT`, `DEBT_SETTLED`, `COMPOUND`, `CLOSE_POSITION`,
`LIQUIDATION` olaylarını `user_id=null` ile üretiyor. Service-role RLS'i
**bypass** eder → sorun yok. AMA: edge function'ın hangi anahtarı kullandığını
ÖNCE doğrula. Anon key kullanıyorsa sistem olayları yazamaz hale gelir → bu
A2'yi engelleyici yapar. Gerekirse sistem olayları için ayrı policy:
    create policy system_events_insert on public.events
      for insert to service_role using (true);

**K3 — Anonim oturum başarısızsa oyun çalışmaya devam etmeli.**
`signInAnonymously()` ağ hatası / rate-limit alırsa misafir oyunu KİLİTLENMEMELİ.
Fallback: komutu yerel kuyruğa al + `user_id=null` ile dene (K1 sayesinde okunur),
ya da "çevrimdışı" rozeti göster. Misafir oyunu asla beyaz ekran görmemeli.

**K4 — Anon kullanıcı birikimi.**
Her anon oturum `auth.users`'a satır yazar; ücretsiz planda kullanıcı kotası
var ve temizlik yok. AUTH-005 kapsamında:
- `is_anonymous = true` VE `last_sign_in_at < now() - interval '30 days'`
  olan kullanıcıları periyodik sil (profiles cascade → zaten `on delete cascade`).
- Anonim sign-in için rate limit (Cloudflare / Supabase rate limit) ekle.

KABUL KRİTERİ:
- test_command_ownership.py: anon (oturumsuz) insert → REDDEDİLİR
- test_command_ownership.py: anonim oturumlu (S1) insert + kendi user_id'si → KABUL
- test_command_ownership.py: authed insert + başkasının user_id'si → RED
- test_command_ownership.py: `user_id=null` ile authed insert → RED (atanma ihlali)
- test_command_ownership.py: Eski `user_id=null` satırları OKUNABİLİYOR
- test_command_ownership.py: `signInAnonymously()` başarısız → misafir komutu
  yine de iletilebiliyor (fallback)
- **CANLI KANIT:** REST ile anon key ile `events` insert → `42501` / RLS hatası
  (kendi söylediğin gibi: "canlıda anon insert'in gerçekten reddedildiğini
  REST ile göstereceğim" — bunu kanıt olarak kaydet)

## A3. Gereksiz komutları kaldır
- `TRIGGER_TEST_TRADE` (worker.py:617) — rastgele pozisyon açıyor, anlamı yok
- `SIMULATE_WHALE` (worker.py:668) — sahte olay üretiyor, "sıfır sahte veri"ye aykırı

KABUL KRİTERİ: Bu iki tip için ne worker'da ne policy'de iz kalmamalı;
ilgili testler silinmeli/güncellenmeli, çalışan başka test kırılmamalı.

## A4. pg_cron/pg_net kurulumunu şemaya ekle (reprodüksiyon)

> ⚠️ **BU BÖLÜM DÜZELTİLDİ — önceki sürümde 2 hatam vardı:**
> 1. `jsonb_build_list(...)` — **Postgres'te böyle bir fonksiyon yok.**
>    Doğrusu `jsonb_build_object(...)` (headers bir JSON nesnesi olmalı).
>    Aynen yazılsaydı migration **patlardı**. *(ahmetbysoy/tao `FAZ_PLANI.md` #8
>    tarafından yakalandı.)*
> 2. `pg_cron`'ın **en küçük çözünürlüğü 1 dakikadır.** Yani docstring'deki
>    "pg_cron (every 15s)" **imkânsız.** 15 sn ancak `AFTER INSERT` tetiklemesiyle
>    olur; periyodik tick için cron zorlanmaz, 1 dakikaya çekilir ve docstring
>    düzeltilir.
>
> **Ayrıca A4, D1'den ÖNCE uygulanmamalı** (bkz. sıra değişikliği aşağıda):
> iki worker varken üçüncü bir tetikleyici eklemek çift çalıştırmayı garanti eder.

### A4.1 — Komutlar için anlık tetik (15 sn'yi karşılayan asıl mekanizma)

    -- supabase/migrations/0001_command_dispatch.sql
    create extension if not exists pg_net;

    create or replace function public.dispatch_command()
    returns trigger
    language plpgsql security definer set search_path = public, pg_temp
    as $$
    begin
      -- SADECE processed=false olan satırlar dispatch edilir.
      -- Worker'ın kendi ürettiği sistem olayları (COMPOUND, CLOSE_POSITION,
      -- LIQUIDATION, REPAY_DEBT) processed=true gelir → tetik GEREKSİZ YİNELEME
      -- ve sonsuz döngü ENGELLENİR. Bu `when` koşulu opsiyonel değil, zorunlu.
      perform net.http_post(
        url := 'https://<REF>.supabase.co/functions/v1/tefeci-worker',
        headers := jsonb_build_object(
          'content-type', 'application/json',
          'authorization', 'Bearer ' || current_setting('app.worker_key', true)
        ),
        body := jsonb_build_object('event_id', new.id, 'type', new.type)
      );
      return new;
    end;
    $$;

    drop trigger if exists events_dispatch on public.events;
    create trigger events_dispatch
      after insert on public.events
      for each row when (new.processed = false and new.type in (
        'DOUBLE_INTEREST','SEND_ENFORCER','COLLECT_DEBT',
        'ISSUE_DEBT','FORCE_CLOSE'
      ))
      execute function public.dispatch_command();

**Anahtar:** Supabase Vault'tan oku, migration'a gömme:

    select vault.create_secret('<SERVICE_ROLE_OR_ANON_KEY>', 'worker_key', 'tefeci worker anahtarı');

### A4.2 — Periyodik tick (1 dakika — cron'un sınırı)

    -- supabase/migrations/0002_scheduler.sql
    create extension if not exists pg_cron;

    select cron.unschedule('tefeci-worker-tick');  -- tekrar uygulanabilirlik
    select cron.schedule(
      'tefeci-worker-tick', '* * * * *',
      $$
      select net.http_post(
        url := 'https://<REF>.supabase.co/functions/v1/tefeci-worker',
        headers := jsonb_build_object(
          'content-type', 'application/json',
          'authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'worker_key')
        ),
        body := jsonb_build_object('tick', true)
      );
      $$
    );

**Docstring düzeltmesi:** `tefeci-worker/index.ts` başındaki
"Runs autonomously via pg_cron (every 15s)" →
"Runs autonomously via pg_net `AFTER INSERT` dispatch (instant) + pg_cron tick (1 min)".

KABUL KRİTERİ:
1. Yeni Supabase projesinde migration'lar sırayla uygulanıyor (patlamıyor).
2. `insert into events (type, ...) values ('COLLECT_DEBT', ...)` → saniyeler
   içinde edge function çağrılıyor (anon insert **artık doğrudan çalışmıyor**).
3. Worker'ın kendi `processed=true` olayları tetiklemiyor (log'da yineleme yok).
4. `cron.schedule` iki kez uygulanınca çift job oluşmuyor.
5. README'ye kurulum adımı eklendi.

KISIT: A4 **D1 tamamlanmadan uygulanmaz** — bkz. aşağıdaki sıra değişikliği.

## A5. Faz A test paketi
tests/test_faz_a_core_loop.py içinde en az:
- test_kar_borc_azaliyor
- test_borc_odendi_donusumu
- test_anon_komut_reddi
- test_borc_stresi_repayment_modunu_degistiriyor
- test_borc_yokken_odeme_yok

Çalıştır: `pytest -v tests/test_faz_a_core_loop.py`

---

# FAZ B — ADAPTASYON MOTORU

## B1. StrategyState + PerfMetrics
Dosya: src/backend/traders/state.py (yeni)

    @dataclass
    class PerfMetrics:
        n: int = 0
        wins: int = 0
        losses: int = 0
        net_pnl: float = 0.0
        max_drawdown: float = 0.0
        expectancy: float = 0.0
        sharpe: float = 0.0

        @property
        def win_rate(self) -> float: ...

    @dataclass
    class StrategyState:
        params: dict[str, float]
        metrics: PerfMetrics
        history: list[TradeRecord]      # maxlen=200, fifo
        updated_ms: int = 0

        def record(self, rec: TradeRecord) -> None: ...
        def recalibrate(self, regime: str, pressure_pct: float) -> dict[str, float]: ...

## B2. AdaptiveTrader soyut sınıfı
Dosya: src/backend/traders/adaptive.py (yeni)

    class AdaptiveTrader(BaseTrader):
        """Sabit parametre yerine StrategyState üzerinden karar verir."""

        def __init__(self, initial_params: dict[str, float], ...):
            self.state = StrategyState(params=dict(initial_params), ...)

        def maybe_recalibrate(self, now_ms: int) -> bool:
            # her N=20 işlem VEYA 5 dakikada bir, ama deterministik:
            # zamana ve işlem sayısına göre, rastgelelik yok
            ...

        async def on_event(self, event) -> TradeSignal | None:
            # parametreleri self.state.params'tan oku, class sabitinden değil
            ...

## B3. Kalibrasyon kuralları (deterministik)
Dosya: src/backend/traders/calibration.py (yeni)

    def calibrate(params, metrics, regime, pressure_pct) -> dict[str, float]:
        p = dict(params)
        # 1) Kötü performans → riski geri çek
        if metrics.n >= 20 and metrics.expectancy < 0:
            p["margin_fraction"] = max(0.05, p["margin_fraction"] * 0.85)
            p["max_lev"] = max(2, int(p["max_lev"] * 0.75))
        # 2) İyi performans → kontrollü büyüme (üst sınır parametrelerde)
        elif metrics.n >= 20 and metrics.expectancy > 0:
            p["margin_fraction"] = min(0.50, p["margin_fraction"] * 1.10)
        # 3) Rejim uyumu
        if regime == "STORM":
            p["sl_mult"] = tighter(p["sl_mult"])      # daha dar stop
            p["max_lev"] = max(2, int(p["max_lev"] * 0.5))
        # 4) BORÇ BASKISI — borcu olan trader agresifleşir (oyunun kalbi)
        if pressure_pct > 60:
            p["margin_fraction"] = min(0.50, p["margin_fraction"] * 1.25)
            p["max_lev"] = min(75, int(p["max_lev"] * 1.5))
            p["sl_mult"] = tighter(p["sl_mult"])      # daha sık stop = daha çok hata
        # 5) Üst sınır güvenliği (asla sınırsız büyüme yok)
        return clamp(p, PARAM_BOUNDS)

Not: Bu 4. kural oyunun TEFECİ dinamiğini yaratır — borcu olan trader kontrolsüz
agresifleşir, daha sık stop yer, sermayesi erir. Tefecinin işine gelir.

## B4. Piyasa rejimi algılama
Dosya: src/backend/regime.py (yeni) — mevcut quant_analytics.py'yi YENİDEN KULLAN

    Regime = Literal["TREND", "RANGE", "STORM"]

    def detect_regime(closes, atr, forceorder_count, funding_rate, oi_delta) -> Regime:
        # deterministik eşikler, dosyanın başına yazılacak sabitler
        # STORM: atr > storm_atr_threshold veya forceorder yoğunluğu > eşik
        # TREND: |slope| > trend_slope_threshold ve atr normal
        # RANGE: gerisi

worker._on_market_event içinde 1 dakikalık pencereyle hesapla ve
`self.current_regime` alanına yaz. Her trader'ın `maybe_recalibrate` çağrısına geçir.

KABUL KRİTERİ: tests/test_regime.py — sentetik (ama gerçekçilikten üretilmiş,
uydurulmamış) serilerde TREND/RANGE/STORM doğru ayırt ediliyor; aynı giriş her
zaman aynı rejimi veriyor (deterministik).

## B5. Borç stresini iş mantığına bağla (kritik)
worker._oi_and_ledger_loop içinde, tur2_engine.compute_debt_endurance() SONUÇLARINI
artık KULLAN:

    for debt in updated:
        snap = compute_debt_endurance(...)          # artık import ediliyor
        trader = self.trader_map[debt.trader_id]
        trader.state.debt_pressure_pct = snap.pressure_pct   # YENİ alan
        # panik etmek yerine: agresif mod tetiklenir (B3 kural 4)

worker.py'nin import listesine `from src.backend.tur2_engine import compute_debt_endurance`
EKLENDİĞİNİ doğrula. Bu, "ölçülüyor ama kullanılmıyor" sorununu çözer.

KABUL KRİTERİ: test_debt_pressure_feedback.py — pressure_pct yüksekken açılan
işlemin margin_fraction'ı, düşükken açılanKinden KÜÇÜK DEĞİL, Büyük olmalı
(ve PARAM_BOUNDS içinde kalmalı).

## B6. Adaptasyon Günlüğü (görünürlük)
Dosya: src/frontend/components/AdaptationLog.tsx (yeni)

`positions` veya yeni `strategy_events` tablosuna satır yaz:
    { ts, trader_id, regime, before_params, after_params, reason, debt_pressure }

TraderDossierSheet içine sekme olarak ekle. Metin formatı:
    14:32  REJİM: STORM → Sevil: rsi_period 14→9, sl_mult 0.992→0.988
           Neden: son 12 işlemde win-rate %25→%58, max-DD %18→%7
           Borç baskısı: 71/100 (agresif moda geçildi)

KABUL KRİTERİ: En az bir kalibrasyon olayı DB'ye yazılıyor ve UI'da görünüyor.

## B7. Faz B test paketi
tests/test_faz_b_adaptation.py:
- test_parametreler_sabit_degil (aynı trader 2 farklı rejimde farklı parametre)
- test_kotu_performans_riski_geri_cekuyor
- test_borc_baskisi_agresiflestiriyor
- test_parametreler_sinirda_kaluyor (clamp)
- test_kalibrasyon_deterministik (aynı metrik → aynı sonuç, 100x aynı)
- test_rejim_algılama_deterministik

---

# FAZ C — TEFCERİ EKONOMİSİ

## C1. Tefeci sermayesi ve maliyetli komutlar
Yeni tablo:

    create table public.tefeci_ledger (
      id uuid primary key default gen_random_uuid(),
      user_id uuid references auth.users(id) on delete cascade,
      capital double precision not null default 10000,
      reputation double precision not null default 50,
      total_lent double precision not null default 0,
      total_collected double precision not null default 0,
      default_loss double precision not null default 0,
      updated_at timestamptz not null default now()
    );

Her komutun MALİYETİ olsun (cezasız spam bitsin):
    DOUBLE_INTEREST   → reputation -5, capital +0 (ama sadece vade aşımında izinli)
    SEND_ENFORCER     → capital -250
    RESTRUCTURE       → capital -100, reputation +5
    SEIZE_COLLATERAL  → capital +seized, reputation -8
    FORGIVE           → capital -forgiven, reputation +15
    COACH_LIMIT       → capital -50, reputation +3
    RESELL_DEBT       → capital +discount, reputation -3

KABUL KRİTERİ: test_tefeci_economy.py — komut maliyeti düşülüyor, sermaye
negatife düşemiyor (komut reddedilir), reputation 0-100 arasında clamp.

## C2. Yeni komutlar
worker._process_command'e ekle:

    RESTRUCTURE:   vadeyi uzat (duration_s * 1.5), faizi düşür (rate * 0.6),
                   ama teminat olarak trader bakiyesinden %10 kes
    SEIZE_COLLATERAL: trader bakiyesinden borç kadar kes, borcu bire indir
    RESELL_DEBT:   borcu başka bir trader'a devret (borçlu değişmez, alıcı değişir)
    FORGIVE:       borcu sil, trader'ı rahatlat, ama tefeci reputation kaybeder
    COACH_LIMIT:   trader'a max_lev üst sınırı uygula (3 işlem)
    AUDIT_STRATEGY: trader'ın StrategyState.params'ını oku, UI'a rapor et
                   (oyuncunun stratejiyi görmesi — analiz oyununun parçası)

İlginç olan RESTRUCTURE: tefeciyi borçlu tutar ama trader'ı kurtarır.
Oyuncu "uzun vadede daha çok kazan" mı "hemen al" mı diye seçmek zorunda.

## C3. Oyuncu tarafı: skor ve itibar
- `profiles` + `tefeci_ledger` birleşimiyle kişisel sıralama
- Haftalık lig (`weeklyLeague.ts` ZATEN VAR) → tefeci sermaye getirisine göre sırala
  (mevcut sıralama muhtemelen puan/aktivite; sermaye getirisine çevir)
- `patronCareer.ts` ZATEN VAR → tefeci kariyer basamaklarına bağla

## C4. Faz C test paketi
tests/test_faz_c_tefeci.py:
- test_komut_maliyeti_dusuluyor
- test_sermaye_negatif_olamuyor
- test_restructure_faizi_dusurur_teminat_alir
- test_forgive_borcu_siler_reputation_artar
- test_anon_komut_hala_reddediliyor (A2 regresyonu)

---

# FAZ D — TEMİZLİK (paralel yürüyebilir)

## D1. İki worker'ı tekilleştir — KARAR: Python tek motor, TS yalnız proxy

> **Karar (bu tur):** Python kalsın, `tefeci-worker/index.ts`'ten oyun mantığı
> silinsin, yalnız `candles` + `health` proxy kalsın. Gerekçe: adaptasyon motoru,
> rejim, `RepaymentPipeline` ve test ağı (194 test) Python'da; TS tarafı
> `TRADER_PROFILES` sabit tablolu, testsiz bir monolit. "TS'e port et" = aynı
> motoru test ağı olmayan bir dilde yeniden yazmak. **Doğru karar.**
>
> Frontend uçları doğrulandı: `utils/supabase.ts:123` (`/health`) ve `:136`
> (`/candles`) — ikisi de proxy'de kalınca **URL değişmez, bütçe etkisi 0.** ✓

### ⚠️ D1.0 — SIRA HATASI: parity testi SİLME'den ÖNCE gelmeli

Önerilen adımlar `1. Render'ı ayağa kaldır → 2. TS mantığını sil → 3. parity testi`
şeklindeydi. **3. adım 2. adımdan sonra yapılamaz** — silinen mantığın paritesi
alınmaz. Düzelt:

```
D1.1  parity testi (ÇEVRİMDIŞI, aynı kayıtlı olay dizisi → çıktı karşılaştır)
D1.2  TS'ten oyun mantığını sil + deploy   ← frontend etkilenmez
D1.3  TS'in gerçekten durduğunu DOĞRULA     ← D1.4'ten ÖNCE, şart
D1.4  Render'da Python worker'ı başlat → /health 200
D1.5  canlı kanıt: COMPOUND + ilk REPAY_DEBT satırı
```

### 🔴 D1.3 — Neden iki worker ASLA aynı anda çalışamaz

Her ikisi de **aynı borçları birlikte bileşik faize sokar** ve **aynı tabloya
yazar**:

| | Python (`worker.py`) | TS (`tefeci-worker/index.ts`) |
|---|---|---|
| Bileşik faiz | `_oi_and_ledger_loop` → her 10 sn `tick_compounding()` | satır **844-867** → her çağrıda `principal *= (1+rate)` |
| Üst sınır | **YOK** (`ledger.compound_if_due`) | **VAR** — satır **859**: `maxPrincipal = initial_principal × 15` |
| Periyot min. | yok (`period_s × 1000`) | **30 sn** (`Math.max(30, ...)`) |
| Saat kaynağı | `last_compounded_ms` (bellek; `to_db_row()`'da **yok** → restart'ta sıfırlanır) | `updated_at` (DB) |
| `equity_snapshots` | her 5 sn + `prune(offset 180)` | satır **911** + `prune(offset 180)` |

**Çift çalışma sonucu:** borçlar **~2× hızlı** büyür, `equity_snapshots` iki
kez yazılır ve iki prune aynı `offset=180` üzerinden **yarışır** → veri kaybı.

**Bu yüzden sıra zorunlu:** TS mantığı **önce** kapatılacak ve **durdurulduğu
doğrulanacak**, ancak ondan sonra Python başlatılacak. Tersi veya üst üste
bindirme **canlı borç bozulması** demektir. Pencere (TS kapalı → Python açık)
1-3 dakika; bu sürede oyun yalnız bayat veri gösterir — çift faizden iyidir.

### 🟡 D1.2b — `/health` yalan söylememeli

TS'in `/health`'i (satır **1186+**) DB'den açık pozisyon/borç sayısını okuyup
`{"status":"ok","engine":"tefeci-cloud-worker"}` döndürüyor. Mantık silinince
bu uç **motor çalışmasa bile yeşil** döner → arayüz sağlıklı görünürken hiçbir
şey olmaz.

**Çözüm (URL değişmeden):** TS `/health`'i artık **Render'ın `/health`'ine
server-side proxy** yapsın ve dönen status'ü olduğu gibi geçirsin. Python'ın
`/health`i gerçek: son 60 sn'de ≥10 WSS mesajı yoksa 503.

### 🟡 D1.4b — Borç motoru davranış değişikliği (bilinçli karar gerekir)

TS `initial_principal × 15` tavanı uyguluyor, Python uygulamıyor. Python
canlıya geçince **oyuncuların alıştığı tavan kalkar** → borçlar 15×'i aşıp
büyümeye devam eder. Bu bir balance değişikliğidir, sessizce yapılmamalı.

**Seçenek:** Python'a `compound_if_due` içine `min(principal, initial_principal*15)`
ekle (TS davranışını koru) **veya** tavanı bilinçli kaldır ve `docs/`a yaz.
Varsayılan önerim: **tavanı Python'a taşı** — oyuncu beklentisini korur, parity
için de doğru.

### D1.1 — Parite testi (çevrimdışı)

`BookTicker`/`ForceOrder` dizisi kaydedilir → Python ve TS'e aynı dizinin
beslenir → `TradeSignal` (side, leverage, margin_fraction, sl, tp) karşılaştırılır.
**Beklenen sonuç: UYUŞMAZLIK** (50x↔25, 0.25↔0.22, ×1.001↔0.0055, ×1.008↔0.011,
repayment var/yok, adaptasyon var/yok). Testin amacı "eşitsin" değil,
**neyin ne kadar kaydığını kanıt olarak saklamak** — D1 gerekçesi zaten bu.

### D1.5 — Canlı kanıt (A1'in yaşadığı tek proof)

```sql
-- 1) motor çalışıyor mu (Python, 10 sn'de bir)
select type, count(*), max(created_at) from public.events
where type in ('COMPOUND','REPAY_DEBT','DEBT_SETTLED','STRATEGY_ADAPTATION')
group by type order by max(created_at) desc;

-- 2) çift yazma var mı (D1.3 ihlali)
select date_trunc('minute', created_at) m, count(*)
from public.events where type='COMPOUND' group by 1 having count(*) > 12;
-- 10 sn'de bir → dakikada ~6. 12'yi aşarsa iki motor birden çalışıyor demektir.
```

## D1. Eski başlık — uygulama notları
ÖNCE kanıtla:
    tests/test_worker_parity.py — Python worker ve TS edge function'ın AYNI
    girdi için AYNI çıktıyı ürettiğini doğrula (parametre tablosunu paylaşarak).

Sonra karar ver (birini seç, ikisini de tutma):
  Seçenek 1: Python worker tek kaynak. Edge function sadece pg_net tetikleyicisi
             kalsın (iş mantığı TS'ten SİL).
  Seçenek 2: İş mantığı tek bir `trader_profiles.json`'dan üretilsin; her iki
             dilde de aynı dosyayı okusun. Drift imkânsız hale gelir.

Mevcut drift'i düzelt: README Mehmet=50x ↔ edge function=25.
Gerçek olanı belirle (Python `mehmet.py` → `base_leverage = 50`) ve TS'i ona hizala.

KABUL KRİTERİ: parity testi yeşil; iki yerde aynı sayısal parametre kalmamış.

## D2. App.tsx'i böl (3.074 satır → modüller)
Yeni dizin:
    src/frontend/rooms/RoomKahvehane.tsx
    src/frontend/rooms/RoomPiyasa.tsx
    src/frontend/rooms/RoomBorcDefteri.tsx
    src/frontend/rooms/RoomReplay.tsx
    src/frontend/rooms/RoomAyarlar.tsx
    src/frontend/state/useGameState.ts      # merkezi durum
    src/frontend/state/useRoomRouter.ts

Kural: App.tsx yeni kod İÇERMEZ, sadece router + layout olur. Hedef ≤ 400 satır.

KABUL KRİTERİ: `npm run build` yeşil, gzip bütçesi ≤72.000 bayt korunuyor,
görsel QA kapısı (`scripts/visual_audit_smoke.mjs`) yeşil.

## D3. Ölçülen gereksizleri azalt
- `Fitil Avı` (7 dosya, 180,1 kB): ÇIKAR veya borca bağla.
  Bağlarsan: tahmin oyunu "teminat kumarı" olsun, kaybedilen puan doğrudan
  `tefeci_ledger.capital`'den düşsün. Böylece anlamlı hale gelir.
- `docs/` (252,9 kB): issue'lara taşı, repodan sil.
- `weeklyLeague` vs `mahalleKupasi`: birini sil (ikisi de sosyal ilerleme).
- `senetDuelBridge` + senet sahnesi: ana döngüyle ilişkisiz → çıkar.
- `AudioVisualSettingsSheet.tsx` (39.993 B): 40 kB → hedef ≤ 12 kB'a böl.
- 40 mp3 (2.181,2 kB): en az %30'unu sil + kalan için Git LFS.
- `docs/VISUAL_EXPERIENCE_OVERHAUL_TODO.md` (138 kB) dahil TODO dosyaları → sil.

KABUL KRİTERİ: repo boyutu ölçülecek:
    ÖNCE: 321 dosya / 7.757,0 kB
    HEDEF: ≤ 260 dosya / ≤ 5.000 kB  (medya payı %64 → ≤ %45)

## D4. Test boyutunu düşür (4,8× → ≤2×)
tests/ = 644,7 kB, src/backend/ = 134,0 kB. Görsel overhaul testleri tek
dosyada 46 kB'a çıkıyor.
- Paylaşılan fixture'ları `tests/conftest.py`'ye taşı
- Tekrar eden senaryoları parametrize et
- Görsel testleri `tests/visual/` altına ayır

KABUL KRİTERİ: tests/ ≤ 268 kB (backend'in 2 katı).

## D5. Ölünmeyen kodu temizle
Şu an tespit edilen tek erişilemez dosya: `src/frontend/utils/kahvehaneZonePulse.ts`
(3.833 B). Sil. Sonra erişilebilirlik analizini tekrar çalıştır ve listeyi raporla.

---

# GENEL KABUL KRİTERLERİ (tüm fazlar bittiğinde)

1. `pytest -v` → tümü yeşil, yeni testler en az 30 adet
2. `npm run build` → yeşil, ana entry gzip ≤ 72.000 bayt
3. `node scripts/check_bundle_budget.mjs` → PASS
4. `node scripts/visual_audit_smoke.mjs` → PASS
5. `python -m scripts.pipeline_smoke_test` → canlı WSS doğrulaması PASS
6. Yeni migration'lar temiz Supabase projesinde sırayla uygulanabiliyor
7. Anonim `events` insert'i artık başarısız
8. Bir trader'ın borcu, kârlı işlemlerle gerçekten azalabiliyor
9. Aynı trader iki farklı piyasa rejiminde farklı parametrelerle işlem açıyor
10. Adaptasyon Günlüğü UI'da görünüyor
11. Repo boyutu ve test oranı hedeflerin altında
12. İki worker'da aynı sayısal parametre kalmamış (drift yok)

# YAPMAYACAKLARIN

- ❌ Fiyat, olay veya sonuç UYDURMA ("sıfır sahte veri" ilkesi)
- ❌ random / Math.random / rastgele tohum KULLANMA (deterministik kal)
- ❌ LICENSE ekleme (ayırt edilmiş bir karar)
- ❌ Bundle bütçe sınırını YÜKSELTME (bölerek sığdır)
- ❌ `SUPABASE_KEY` (service-role) frontend'e GÖMME
- ❌ Mevcut RLS policy'lerini GENİŞLETME (daralt, genişletme)
- ❌ test_faz2.py gibi çalışan testleri SİLME (gerekçeli güncelle)
- ❌ App.tsx'e YENİ kod EKLEME
- ❌ Yeni özellik EKLEMEDEN önce Faz A'yı ATLAMA

# COMMIT STİLİ

Conventional commits, Türkçe:
    feat(core): kâr → borç geri ödeme köprüsü (RepaymentPipeline)
    feat(adapt): StrategyState ve deterministik kalibrasyon döngüsü
    fix(auth): anonim komut insert'i kapalı, user_id bağlandı
    refactor(worker): çift worker'ı tekilleştir, kaldırmaç driftini bitir
    chore(clean): Fitil Avı ve docs TODO'larını kaldır, repo boyutunu %35 düşür
    test(core): Faz A çekirdek döngü test paketi

Her commit'te: ne değişti, neden, hangi test doğruluyor.
```

---

## 📌 GÜNCELLENMİŞ SIRA — Faz B sonrası (2. düzeltme)

> **Bu tablo neden tekrar değişti?** Faz B (`de48bd4`, `7ee1a94`) de **yalnız
> Python'a** gitti. `supabase/functions/tefeci-worker/index.ts` üç commit'te de
> **44.566 B** ve Faz B işaretçilerinin 6'sında da **0 eşleşme.**
>
> Biriken tablo:
>
> | Değişiklik | Python | TS Edge |
> |---|:---:|:---:|
> | A1 RepaymentPipeline | ✅ | ❌ |
> | A3 sahte komut kaldırma | ✅ | ✅ |
> | Faz B adaptasyon + rejim + B5 | ✅ | ❌ |
>
> **Artık iki ayrı engelleyici var:**
>
> | Engeli olan iş | Neyi bekliyor | Neden |
> |---|---|---|
> | **Worker mantığı** — A1-TS, A4, A5, C1-C2 | **D1** | İki worker varken her özellik iki kez yazılır → 3., 4. drift |
> | **Arayüz** — B6 paneli, C1-C2 panelleri, yeni rozet | **D2** | Paket **70.556 / 72.000 B** → yalnız **1.444 B (%2)** boşluk |
>
> **A2 engelsizdir:** DB + frontend katmanı, her iki worker'ı da paylaşır,
> sonra yapılması zorlaşmaz.

| Sıra | Görev | Süre | Engeli / neden |
|---|---|---|---|
| 1 | **A2 (S1 + K1-K4)** Komut sahipliği | 1-2 gün | 🟢 **Engelsiz** — karar alındı, uygulanabilir |
| 2 | **D1-parity** Python ↔ TS aynı girdide aynı çıktıyı veriyor mu? | 1 gün | 🆕 A2 ile **paralel** (test, kod değil) — ve şu soruyu yanıtlar: hangi worker yaşıyor? |
| 3 | **D1** Hangi worker canlı? Tekilleştir | 2-3 gün | 🔴 **A1-TS, A4, A5, C1-C2'nin ön koşulu** |
| 4 | **A1-TS** Köprüyü TS worker'a taşı (D1 tek başına yapmıyorsa) | 1 gün | 🔴 Yoksa çekirdek döngü canlıda kapalı |
| 5 | **B1-B3 + B4 + B5** Adaptasyon / rejim / geri besleme | — | ✅ **Faz B'de yapıldı** (`de48bd4`) — yalnız Python |
| 6 | **A4 + A5** pg_net anlık tetik + 1 dk cron (düzeltilmiş SQL) | 1 gün | 🔴 **D1'den sonra** — tetik hangi worker'ı çağıracağını bilmeli |
| 7 | **C1-C2** Tefeci ekonomisi | 3-4 gün | 🔴 **D1'den sonra** — worker mantığı, üçüncü drift riski |
| 8 | **D2** App.tsx böl + lazy room chunks | 2 gün | 🔴 **B6 ve C1-C2 panelinin ön koşulu** (bütçe) |
| 9 | **B6** Adaptasyon Günlüğü paneli | 1-2 gün | 🟡 D2 bütçeyi açtıktan sonra |
| 10 | **D4, D5** Test oranı / ölü kod | 1-2 gün | 🟢 Sürdürülebilirlik |
| — | ~~D3 docs/ sil~~ | — | ❌ **REDDEDİLDİ** — AUTH-001/002 kabul izleri orada |

### Önerilen akış

```
A2 ─┬─ (paralel) D1-parity ─→ D1 ─→ A1-TS ─→ A4/A5 ─→ C1-C2
    │                                                      │
    └──────────────────────────────────────────────────────┤
                                                           ▼
                                    D2 (App böl + lazy) ─→ B6 paneli
```

**Yapılmaması gereken — gerekçesiyle:**

- **A4'ü D1'den önce uygulamak.** Dispatch trigger'ı belirsiz bir adrese bağlanır;
  D1'de worker değişirse A4 çöpe gider, üstelik üçüncü tetikleyici iki yazıcıya
  katılır. (Ayrıca `pg_cron` 1 dk çözünürlüğünde — 15 sn ancak `AFTER INSERT`
  tetiklemesiyle olur, bkz. A4.1/A4.2.)
- **C1-C2'yi D1'den önce uygulamak.** Tefeci sermayesi + yeni komutlar worker
  mantığıdır; iki dilde yazılır → drift tablosuna bir satır daha ekler.
  A1 ve Faz B'nin yaptığının aynısı, üçüncü kez.
- **D1'i sona bırakmak.** Her worker-özellikli commit gecikmeyi büyütür;
  D1 artık temizlik değil, **öngörülebilir hatayı önleyen engel.**

### D3 yeniden kapsamlandı (docs silmek kaldırıldı)

Ölçüm: hedef `≤5.000 kB` için **2.757 kB** gerekiyor. `docs/` toplamı
**252,9 kB** → gereksinimin yalnızca **%9'u**. Yani docs'u silmek hedefe
neredeyse hiç katkı sağlamaz.

**Asıl kaldıraç medya:** `public/` = **4.952,7 kB (%64 repo)**.
Yeni D3 hedefi:
- 40 mp3 (2.181,2 kB) → ≥%30 kırp + kalanı Git LFS
- `public/scenes`, `public/avatars`, `public/zones` → AVIF/WebP sıkıştırma,
  mobil varyantları tek dosyada birleştir
- `icon-512.png` 280.809 B + `og-share.jpg` 171.797 B → yeniden encode
- **Hedef: `public/` 4.952,7 → ≤2.900 kB**, repo toplamı ≤5.700 kB

`docs/` yalnızca **taşınır** (issue'lara veya `docs/decisions/` altına),
**silinmez.**
