> **⚠️ DÜZELTME (3 Aralık 2026) — bu belgedeki Render adımları ATIL yoldur.**
> FAZ D1.1/D1.2'deki "Render'da Python worker ayağa kaldır / `RENDER_WORKER_URL`"
> talimatları **uygulanmadı ve uygulanmayacak**. 7/24 motor `.github/workflows/engine.yml`
> dilimleriyle çalışıyor (kilit: `engine_lease`, sahip `python-ci`). Kanıt ve gerekçe:
> `docs/KARARLAR.md` K-02 + K-07, `docs/OPERASYON.md` §2 ve §6.
> Aşağıdaki metin tarihsel kayıt olarak korunmuştur; Render için ajan/insan eylemi aranmaz.

# TEFECİ — YENİ İŞLER TODO PROMPT'U
### Yalnızca yapılmayanlar · 2 Aralık 2026 · `main` = `5ab44cdc5f` · CI 140 = success

> **Kullanım:** Bu belgeyi olduğu gibi bir kod ajanına ver. Aşağıda **biten iş yok**,
> yalnızca sıradakiler var. Her görevin kabul kriteri ve canlı kanıtı vardır.
> Faz sırası değiştirilemez — her adımın bir önceki adıma bağı yazılı.

---

## 📋 PROMPT

```
Sen senior full-stack + quant mühendisisin. github.com/ahmetbysoy/tao (TEFECİ)
üzerinde çalışacaksın. Önceki fazlar TAMAMLANDI; senin işin aşağıdaki kalanları
uygulamak. Mevcut durumu kör varsayma — her adımdan önce canlı doğrula.

================================================================
0. DURUM ANLIK GÖRÜNTÜSÜ (2026-12-02, doğrulanmış)
================================================================

BİTEN (tekrar yazma, dokunma):
  ✅ A1 RepaymentPipeline — src/backend/repayment.py + worker._auto_repay
  ✅ A3 sahte komutlar kaldırıldı (TRIGGER_TEST_TRADE, SIMULATE_WHALE)
  ✅ Faz B adaptasyon — traders/perf.py, traders/calibration.py, regime.py,
     _track_regime, _refresh_trader_pressure, _recalibrate_trader,
     STRATEGY_ADAPTATION olayı, execute_order adapte marj/kaldıraç/stop
  ✅ A2 KODU — events.user_id, authenticated_insert_commands
     (user_id = auth.uid() + 5 komut), system_events_insert (service_role),
     signInAnonymously + K3 kuyruk, geçiş penceresi (7a34dbe)
  ✅ _trader_equity — baskı serbest bakiye değil gerçek özkaynakla ölçülüyor
  ✅ D1 PARÇALARI — ledger.MAX_COMPOUND_MULTIPLIER = 15.0 (Python'a taşındı),
     tests/test_worker_parity.py (8 test), RENDER_WORKER_URL geri alınabilir kapısı
  ✅ Supabase proje geçişi — fahpgqokdojjxxotfgig → vetyuatoejllvzycaqfj
     (anonim giriş AÇIK, 13 tablo, 24 politika, RLS'siz tablo 0)
  ✅ Boot guard (siyah ekran → görünür hata + Yenile)
  ✅ Edge function deploy CI (.github/workflows/deploy-functions.yml)
  ✅ docs/ silinmedi — A2_KOMUT_SAHIPLIGI, D1_TEK_WORKER, SUPABASE_GECIS,
     SENIN_ADIMLARIN, AUTH_003 vb. duruyor (karar: yalnız taşınır, silinmez)

ÖLÇÜMLER:
  test: 213 passed · 45 test dosyası
  paket: 70.971 B / 72.000 B → 1.029 B (%1,4) boşluk
  canlı yazan motor: Supabase Edge (TS) — pg_cron 15 sn'lik iş → tefeci-worker
  canlı events: CLOSE_POSITION 125, OPEN_POSITION 119
  canlı OLMAYAN: COMPOUND, REPAY_DEBT, DEBT_SETTLED, STRATEGY_ADAPTATION
  → A1 ve Faz B ÜRETİMDE ETKİSİZ. D1 bunların yaşama ön koşulu.

İLKELER (değişmez):
  - SIFIR SAHTE VERİ. Fiyat/olay/sayı uydurma. random / Math.random YOK.
  - Deterministik: aynı girdi → aynı çıktı. Network'süz test.
  - Türkçe metin, Türkçe commit.
  - Bundle ana paket ≤ 72.000 B gzip. AŞARSAN BÖL — bütçeyi yükseltme.
  - İki motor ASLA aynı anda çalışmasın (çift bileşik faiz + prune yarışı).
  - LICENSE ekleme — sahibinin kararı.
  - docs/ SİLME — AUTH kabul izleri orada. Yalnız taşı.

ÇALIŞMA KURALLARI:
  - pytest yeşil kalsın. Kırılan testi gerekçeli güncelle, sessizce silme.
  - Yeni özellik için ÖNCE test, SONRA implemente.
  - App.tsx'e yeni kod ekleme; yeni dosya aç.
  - Anahtarı/token'ı hiçbir yere gömme, sohbete yapıştırma.

================================================================
FAZ 0 — CANLI DURUM DOĞRULAMASI (önce bunu yap, 10 dk)
================================================================

Yukarıdaki "durum" 2026-12-02 anına ait. Uygulamadan ÖNCE canlı doğrula:

0.1  A2 politikası yeni projede canlı mı?
     POST /rest/v1/events  (anon key, {"type":"COLLECT_DEBT", ...})
       → 403/42501  ⇒ A2 UYGULANMIŞ, 4. adımı atla
       → 201         ⇒ A2 HENÜZ YOK, 4. adımı UYGULA

0.2  pg_cron gerçekte ne sıklıkla çalışıyor?
       select jobname, schedule from cron.job;
     ⚠️ DÜZELTME: pg_cron konusundaki önceki iddiam YANLIŞTI.
     Klasik 5 alanlı cron syntax'ında taban 1 dakikadır — ama pg_cron 1.5+
     aralık biçimli schedule destekler ('15 seconds', '30 seconds').
     Bu projede iş gerçekten 15 sn'de bir çalışıyor (doğrulandı).
     Yani "pg_cron 15 sn yapamaz" deme — YANLIŞ OLUR.
     Yine de Adına ALANMA: gerçek schedule'u cron.job'dan oku:
       select jobname, schedule from cron.job;
     Ölç: select date_trunc('minute',created_at), count(*) from public.events
          where type='CLOSE_POSITION' group by 1 order by 1 desc limit 5;
     Dakikada ~1 → 60 sn tick. Dakikada ~6 → 10 sn tick.
     BU ÖLÇÜMÜ KAYDET: D1'den sonra Python 10 sn döngüye geçince hız
     artacak, oyuncu fark edecek. Farkı önceden bilmek gerek.

0.3  Hangi motor yazıyor?
       select type, count(*), max(created_at) from public.events
       group by type order by max(created_at) desc;
     COMPOUND/STRATEGY_ADAPTATION yoksa hâlâ TS yazıyor (beklenen).

0.4  Sonuçları docs/D1_TEK_WORKER.md'ye "Faz 0 ölçümü" bölümü olarak ekle.

KABUL: 0.1-0.3 canlı cevaplandı, docs'a yazıldı.

================================================================
FAZ A2 — KOMUT SAHİPLİĞİNİ CANLIYA AL + KANIT
================================================================

Bağımlılık: 0.1 sonucu "A2 YOK" ise. (Anonim giriş zaten AÇIK — yeni projede
doğrulandı: POST /auth/v1/signup {} → 200, is_anonymous: true.)

A2.1  Migration'ı uygula:
        supabase/migrations/20261202090000_command_ownership.sql
      (şemada zaten varsa idempotent olduğu için güvenli; yine de 0.1 ile çakışma)

A2.2  Canlı RLS kanıtı — testi skip'ten çıkar:
        TAO_EXPECT_A2_APPLIED=1 pytest tests/test_command_ownership.py -v
      Beklenen:
        - anon (oturumsuz) insert        → 403 + 42501
        - anonim oturumlu insert + kendi user_id'si → 201
        - authenticated + başkasının user_id'si → 403
        - authenticated + user_id=null   → 403 (atanma ihlali)
        - eski user_id=null satırları OKUNABİLİYOR (select policy geniş)

A2.3  Sistem olayları hâlâ yazılıyor mu (K2):
        service_role ile COMPOUND/REPAY_DEBT insert'i → 201
        (şemada "system_events_insert" policy'si var — doğrula)

A2.4  Misafir kuyruğu:
      - Kuyruk uzunluğunu log'a yaz (localStorage'daki kuyruk satır sayısı)
      - Anonim oturum kurulduktan sonraki ilk komutta flushQueuedCommands
        çalışıyor mu? Kuyrukta kalan var mı?
      - Kuyrukta bekleyen komut varsa ve kimlik kurulamadıysa NEDEN'ini bul.

A2.5  K4 — anon kullanıcı birikimi (Free plan):
      - is_anonymous = true VE last_sign_in_at < now() - 30 gün olan
        auth.users satırlarını temizleyen periyodik iş kur
      - profiles ON DELETE CASCADE zaten hazır
      - Rate limit: anonim sign-in'e kotaya bak (ücretsiz plan kotası)

A2.6  Kanıtı docs/A2_KOMUT_SAHIPLIGI.md'ye yaz:
      "§3 Engelleyen kanıt" bölümünü GÜNCELLE (artık 422 değil, 401/403).
      Eski "anon insert → 201 (id=897)" satırını "kapandı" olarak işaretle.

A2.7  Eski Supabase projesini (fahpgqokdojjxxotfgig) kapat/temizle:
      - Eski anon key hâlâ geçerli ve eski projede RLS geniş → güvenlik artığı
      - Anahtarları iptal et, projeyi pause et

KABUL: 0 skip (TAO_EXPECT_A2_APPLIED=1 ile), anon insert 403 canlı kanıtlı,
docs güncellendi, eski proje kapalı.

================================================================
FAZ D1 — CUTOVER: PYTHON TEK MOTOR (kritik sıra — DEĞİŞTİRİLEMEZ)
================================================================

SIRA NEDEN ÖNEMLİ: Python ve TS aynı borçları birlikte bileşik faize sokuyor.
  Python: _oi_and_ledger_loop, 10 sn, tavan 15× (bitti)
  TS:     her çağrıda, Math.max(30,period_s), tavan 15×
  ikisi de equity_snapshots yazıyor + prune(180) → YARIŞ
Çift çalışma → borç ~2× hızlı büyür + prune birbirinin verisini siler.

D1.1  Render'da Python worker'ı ayağa kaldır (dış eylem, ~10 dk):
      - New + → Blueprint → ahmetbysoy/tao (main) → Apply
        (ya da New + → Web Service: Docker, Frankfurt, Starter)
      - SUPABASE_URL = https://vetyuatoejllvzycaqfj.supabase.co
      - SUPABASE_KEY = SERVICE ROLE (anon yazamaz → supabase_connected: false)
      - PORT = 8080, healthCheckPath = /api/state (render.yaml zaten böyle)
      - NOT: Starter plan şart — Free 15 dk'da uyur, 7/24 worker için olmaz
      - Kontrol:
          curl https://<servis>.onrender.com/api/state  → 200
          curl https://<servis>.onrender.com/health     → 200
          İlk 60 sn'de /health → 503 degraded NORMAL (feed ısınıyor)
      - Logs'ta: "TEFECİ Faz 2 Motoru aktif! Binance Futures ..."

D1.2  KESME ANAHTARINI AÇ:
      Supabase → Project Settings → Secrets →
        Name:  RENDER_WORKER_URL
        Value: https://<servis>.onrender.com   (sonda / yok)
      Etkisi (repoda hazır): edge /health → Render'a proxy,
      /candles + /tts yerinde kalır, diğer TÜM istekler
      503 {"status":"disabled","engine":"python-worker"},
      runAutonomousTick hiç çağrılmaz → çift faiz imkânsız.

D1.3  KESME SONRASI DOĞRULAMA (canlı kanıt — hepsi şart):
      a) edge /health artık Render'ı yansıtıyor mu?
         curl .../functions/v1/tefeci-worker/health
         → engine alanı python-worker / messages_last_60s dolu olmalı
      b) Çift yazma YOK:
         select date_trunc('minute',created_at) m, count(*)
         from public.events where type='COMPOUND' group by 1 having count(*) > 12;
         → 0 satır (10 sn'de bir → dakikada ~6)
      c) A1 CANLI: ilk REPAY_DEBT satırı
         select * from public.events where type='REPAY_DEBT' order by id desc limit 1;
         select * from public.events where type='DEBT_SETTLED' order by id desc limit 1;
      d) Faz B CANLI: ilk STRATEGY_ADAPTATION satırı
         select * from public.events where type='STRATEGY_ADAPTATION'
         order by id desc limit 1;
         payload'ta regime, debt_pressure, before/after params görünmeli
      e) 0.2'de ölçtığün tick hızını D1 SONRASI ile karşılaştır, farkı kaydet.

D1.4  Doğrulama yeşilse TS mantığını FİZİKSEL SİL:
      - supabase/functions/tefeci-worker/index.ts → yalnız
        /health (Render proxy) + /candles + /tts kalsın
      - TRADER_PROFILES, runAutonomousTick, borç bileşik faizi,
        pozisyon iş mantığı, equity_snapshots yazımı → sil
      - Not: mantık D1.2 ile zaten kapalı; silmek kalıcı temizlik.
        Silmeden ÖNCE D1.3 a-e yeşil olmalı.

D1.5  pg_cron işini kaldır:
        select cron.unschedule('tefeci-cloud-worker-15s');
      (artık tick'i Python kendi 10 sn döngüsüyle atıyor)
      ⚠️ 0.2'de gerçek cron expression'unu not ettiysen burada teyit et.

D1.6  Parity testin ASİMETRİ bekçisi bilinçli olarak kırılacak:
      tests/test_worker_parity.py içinde "REPAY_DEBT, choose_repayment,
      STRATEGY_ADAPTATION, PerfMetrics TS'te YOK — D1 tamamlanınca bu test
      kırılacak (bilinçli)" maddesi → artık TS'te olmaması BEKLENEN.
      Testi D1 SONRASI duruma göre güncelle: "TS yalnız proxy, motor Python'da".

D1.7  README'yi Python'a hizala (drift tablosu):
        trader   readme/Python   TS (siliniyor)
        mehmet   50              25
        nuri     25              15
        sevil    8               10
        (selo 75↔75, kemal 20↔20 aynı)
      Python CANONIC → readme 50/25/8'e sabitlensin.
      Edge function'daki TRADER_PROFILES silineceği için drift kalıcı olarak biter.

D1.8  Eski Supabase'den gelen bayat veri kontrolü:
      - Yeni proje temiz başlattı (0 borç / 0 pozisyon), Python tohumladı.
      - Açık pozisyonların leverage'ı TS'in 25/15/10'uyla mı açıldı,
        Python'un 50/25/8'iyle mi? Varsa uyuşan pozisyonları listele ve
        karar ver: kapat (ZORLA KAPAT) veya Python'a bırak.

KABUL: D1.3 a-e hepsi canlı kanıtlı → D1.4 silindi → D1.5 pg_cron yok →
D1.6 test yeşil → D1.7 readme tutarlı → 213+ test yeşil → CI success.

================================================================
FAZ A4/A5 — ZAMANLAYICI (D1'den SONRA)
================================================================

A4: pg_cron/pg_net kurulumunu şemaya ekle (yeni projede pg_cron/pg_net
    kurulu ama job yalnız edge function'ı çağırıyor; Python'a gerek yok).

    ⚠️ ÖNCE 0.2 SONUÇ: pg_cron 1 dakikadan hızlı olamaz. "15 sn" iddiasını
    ya düzelt ya da 15 sn'yi pg_cron dışında kur (anlık tetik).

    A4.1  Komutlar için anlık tetik (15 sn'yi karşılayan asıl mekanizma):
          AFTER INSERT ON public.events
          FOR EACH ROW
          WHEN (new.processed = false AND new.type IN (5 komut))
          → net.http_post(...)
          ⚠️ `when (new.processed = false)` ZORUNLU — worker'ın kendi
          olayları (COMPOUND, REPAY_DEBT, CLOSE_POSITION) processed=true
          gelir; koşul yoksa tetik kendini çağırır → SONSUZ DÖNGÜ.
          ⚠️ headers için jsonb_build_object KULLAN.
             jsonb_build_list() DİYE BİR FONKSİYON YOK — migration patlar.
          ⚠️ Anahtarı migration'a gömme → Supabase Vault:
             vault.create_secret(...) / vault.decrypted_secrets

    A4.2  Periyodik tick (1 dk, cron sınırı):
          cron.unschedule('tefeci-cloud-worker-15s') zaten D1.5'te yapıldı.
          Python kendi döngüsünü çalıştırıyor → YENİ CRON GEREKMİYOR.
          A4.2'yi atla; yalnız anlık tetik (A4.1) kur.

    A4.3  Docstring düzeltmesi:
          "Runs autonomously via pg_cron (every 15s)"
          → "Runs autonomously via pg_net AFTER INSERT dispatch (instant);
             periodic tick is owned by the Python worker (10s loop)"

    A5: tests/test_faz_a_core_loop.py + test_command_ownership.py ile
        tetik entegrasyonu: insert → edge çağrıldı mı (log/smoke).

KABUL: migration patlamadan uygulanıyor; insert → instant dispatch;
       worker'ın processed=true olayları tetiklemiyor (log'da yineleme yok);
       iki kez migration → çift job oluşmuyor.

### A4.1 / A4.3 / A5 — UYGULAMA DURUMU (2 Aralık 2026) ✅

| Dosya | Ne |
|---|---|
| `supabase/migrations/20261203096000_tefeci_dispatch.sql` | `dispatch_tefeci_command()` + `tefeci_dispatch_command_on_insert` |
| `supabase/migrations/20261203097000_tefeci_dispatch_dedupe.sql` | eski artık tetiği düşürür (aşağıdaki bulgu) |
| `supabase/schema.sql` | ikisinin aynası |
| `tests/test_faz_a4_pgnet.py` | **12 test** (tetik şekli, WHEN = 5 komut, python-only tipler yok, Vault, idempotans, çift tetik koruması) |

Kapsam **yalnız 5 çekirdek komut**: `DOUBLE_INTEREST`, `SEND_ENFORCER`,
`COLLECT_DEBT`, `ISSUE_DEBT`, `FORCE_CLOSE`. Edge'de `PYTHON_ONLY_COMMANDS`
olan RESTRUCTURE / SEIZE_COLLATERAL / RESELL_DEBT / FORGIVE / COACH_LIMIT /
AUDIT_STRATEGY tetiklenmez (boşa HTTP olur).

**Canlı bulgu — çift dispatch.** Canlıda `public.events` üzerinde repoda izi
olmayan ikinci bir tetik vardı:

```
trg_dispatch_tefeci_command  AFTER INSERT ... WHEN (new.processed = false)  -- TÜM tipler
```

Aynı fonksiyonu çağırdığı için tek INSERT **iki** edge çağrısı üretiyordu
(`net._http_response` id 1693 + 1694, aynı ms). Kapsamı dar olmadığı için
belgedeki sonsuz döngü riskini de taşıyordu → `20261203097000` ile düşürüldü.

**Canlı kanıt (A5 smoke).**

| Ölçüm | Değer |
|---|---|
| INSERT (`COLLECT_DEBT`, processed=false) | 12:21:48.4989 |
| `net._http_response` | 12:21:48.5102 → **11 ms** |
| HTTP durumu | **200**, `mode:"command"`, `delegated_to_python:true` |
| Tetik sayısı (insert başına) | **1** (dedupe öncesi 2) |
| Fonksiyon gövdesi | Vault kullanıyor; `eyJ` / `https://` literal **yok** |
| `processed=true` olaylar | tetik çalışmıyor (cron tick ile karışmıyor) |

A4.2 atlandı (Python kendi tick'ini çalıştırıyor). A4.3 docstring düzeltildi:
`supabase/functions/tefeci-worker/index.ts` artık cron tick (`{mode:"tick"}`) ile
pg_net komut tetiğini (`{mode:"command"}`) ayrı ayrı adlandırıyor.

================================================================
FAZ C1-C2 — TEFCERİ EKONOMİSİ (D1'den SONRA — worker mantığı)
================================================================

ÖN KOŞUL: D1 tamam. Yoksa bu iş iki dilde yazılır → 3. drift.

C1.1  Tefeci sermayesi + itibar tablosu:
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
      + RLS: self select/insert/update (auth.uid() = user_id), anon yok.

C1.2  Komutlara MALİYET ver (cezasız spam bitsin):
      DOUBLE_INTEREST → reputation -5 (sadece vade aşımında izinli)
      SEND_ENFORCER   → capital -250
      COLLECT_DEBT    → capital +tahsil edilen, reputation +2
      ISSUE_DEBT      → capital -verilen
      FORCE_CLOSE     → reputation -3
      + yeni komutlar (C2.2)

C1.3  Tefecinin kendi hedefi: kısa vadeli kâr (hemen tahsil) vs uzun vadeli
      kâr (teminata el koy). İkisi çelişir → oyuncu seçim yapar.
      tefeci_profit metriğini (worker._compute_equity_metrics) sermayeye
      oranla ölç: ROE = profit / capital.

C2.1  Yeni komutlar (worker._process_command + policy + CommandType):
      RESTRUCTURE      vade ×1.5, faiz ×0.6, ama trader bakiyesinden %10 teminat
      SEIZE_COLLATERAL trader bakiyesinden borç kadar kes, borcu bire indir
      RESELL_DEBT      borcu başka trader'a devret (borçlu değişmez)
      FORGIVE          borcu sil, trader'ı rahatlat, reputation +15
      COACH_LIMIT      max_lev üst sınırı uygula (3 işlem)
      AUDIT_STRATEGY   StrategyState.params'ını oku → UI raporu
                       (oyuncunun stratejiyi görmesi — analiz oyununun parçası)

C2.2  İlginç olan RESTRUCTURE: tefeciyi borçlu tutar ama trader'ı kurtarır.
      Oyuncu "uzun vadede daha çok kazan" mı "hemen al" mı diye seçmek zorunda.

C3.1  profiles + tefeci_ledger → kişisel sıralama
C3.2  weeklyLeague.ts ZATEN VAR → tefeci sermaye getirisine (ROE) göre sırala
C3.3  patronCareer.ts ZATEN VAR → tefeci kariyer basamaklarına bağla

KABUL: tests/test_faz_c_tefeci.py — komut maliyeti düşülüyor, sermaye
negatif olamaz, RESTRUCTURE faizi düşürür/teminat alır, FORGIVE siler,
reputation 0-100 clamp, anon komut hâlâ 403 (A2 regresyonu).

================================================================
FAZ D2 — BÜTÇE AÇILIMI (B6 ve C1-C2 ARAYÜZÜNÜN ÖN KOŞULU)
================================================================

ÖLÇÜM: paket 70.971 / 72.000 → 1.029 B (%1,4) boşluk.
Yeni panel BUNDAN ÖNCE GİRMEZ. Bu yüzden D2 bir "temizlik" değil,
B6/C1-C2 panelinin ENGELLEYİCİSİ.

D2.1  App.tsx'i böl (3.074 satır → modüller):
      src/frontend/rooms/RoomKahvehane.tsx
      src/frontend/rooms/RoomPiyasa.tsx
      src/frontend/rooms/RoomBorcDefteri.tsx
      src/frontend/rooms/RoomReplay.tsx
      src/frontend/rooms/RoomAyarlar.tsx
      src/frontend/state/useGameState.ts
      src/frontend/state/useRoomRouter.ts
      Kural: App.tsx yeni kod İÇERMEZ, yalnız router + layout.
      Hedef: App.tsx ≤ 400 satır.

D2.2  Ağır bileşenleri lazy yap (React.lazy + Suspense):
      CandleReplay (81 KB), IsometricKahvehaneCanvas (74 KB),
      FitilAvi (40 KB), AudioVisualSettingsSheet (40 KB),
      DebtNetworkGraph (28 KB), OrderbookDepthVisualizer (34 KB)
      Amaç: ana parçayı küçült, bütçe aç.

D2.3  node scripts/check_bundle_budget.mjs → PASS (≤72.000 B)
      Yeni boşluk hedefi: ≥ 8.000 B (B6 paneli + C1-C2 panelleri için).

KABUL: npm run build yeşil, bütçe PASS, Visual QA gate PASS,
       App.tsx ≤ 400 satır, boşluk ≥ 8.000 B.

================================================================
FAZ B6 — ADAPTASYON GÜNLÜĞÜ PANELİ (D2'den SONRA)
================================================================

Veri HAZIR: STRATEGY_ADAPTATION olayı payload'unda regime, debt_pressure,
before/after params, reason var. Panel yok.

B6.1  src/frontend/components/AdaptationLog.tsx (yeni)
      Görsel:
        14:32  REJİM: STORM → Sevil: rsi_period 14→9, sl_mult 0.992→0.988
               Neden: son 12 işlemde win-rate %25→%58, max-DD %18→%7
               Borç baskısı: 71/100 (agresif moda geçildi)
B6.2  TraderDossierSheet içine sekme olarak ekle (prop zinciri)
B6.3  NotificationFeed'deki "ADAPTASYON" rozeti bu panele bağlansın
B6.4  Veri kaynağı: events tablosundan STRATEGY_ADAPTATION (realtime abone)

KABUL: en az bir kalibrasyon olayı DB'de var → panelde görünüyor;
       filtre/rejim bazlı sıralama çalışıyor; bütçe aşılmıyor.

================================================================
FAZ D4/D5 — TEMİZLİK (paralel, düşük öncelik)
================================================================

D4.1  Test boyutunu düşür: tests/ 45 dosya, backend'in ~4,8 katı.
      - Paylaşılan fixture'ları tests/conftest.py'ye taşı
      - Tekrar eden senaryoları parametrize et
      - Görsel overhaul testlerini tests/visual/ altına ayır
      Hedef: tests/ ≤ 2 × src/backend/ (134 kB → ≤ 268 kB)

D4.2  docs/ taşınır, SİLİNMEZ:
      - AUTH_001/002/003 kabul izleri kalır
      - TODO_IMMERSIVE_VISUAL_REVOLUTION.md (79 kB) ve
        VISUAL_EXPERIENCE_OVERHAUL_TODO.md (138 kB) → issue'lara taşı
        (bu ikisi karar izi değil, sprint scratch'i)

D5.1  Ölü kod taraması — ⚠️ ÖNCEKİ TALİMAT GERİ ÇEKİLDİ:
      `kahvehaneZonePulse.ts` (3.833 B) SİLİNMEZ.
      Şu an `src/frontend/components/YeraltiKahvehaneMap.tsx` içinde 5 kez
      referans veriliyor → erişilebilir. Önceki rapordaki "erişilemez" bulgusu
      artık geçersiz; silmek build'i kırardı.
      D5.2'deki erişilebilirlik analizini YENİDEN çalıştır ve sonucu raporla;
      bu kez "sil" demeden ÖNCE sonucu bana göster.
D5.2  Erişilebilirlik analizini tekrar çalıştır, listeyi raporla.

================================================================
FAZ D3-REVİZE — MEDYA (asıl kaldıraç; docs DEĞİL)
================================================================

ÖLÇÜM: repo 7.757,0 kB / 321 dosya. Hedef ≤ 5.700 kB.
docs/ yalnız 252,9 kB = gereksinimin %9'u → kaldıraç DEĞİL.
ASIL: public/ = 4.952,7 kB (123 dosya, %64).

D3.1  public/audio/voices (40 mp3, 2.181,2 kB) → ≥%30 kırp
D3.2  public/scenes, public/avatars, public/zones → AVIF sıkıştır,
      mobil varyantları tek dosyada birleştir
D3.3  icon-512.png (280.809 B) + og-share.jpg (171.797 B) → yeniden encode
D3.4  Kalan medya için Git LFS
      Hedef: public/ 4.952,7 → ≤ 2.900 kB

KABUL: repo ≤ 5.700 kB / ≤ 260 dosya, medya payı %64 → ≤ %45.

================================================================
AÇIK KARARLAR (uygulanmadan önce SAHİBİNDEN onay)
================================================================

Q1  LICENSE — hangi lisans? (MIT mi, Apache-2.0 mi, yok mu?)
    Şu an LICENSE yok → "tüm hakları saklıdır". Karar sahibinin.
    Onay gelmeden EKLEME.

Q2  "Engine rewrite yasağı" kalktı mı? D1 tamamlanınca şu işler açılır:
    - Pozisyon korelasyon kontrolü (BTC/ETH/SOL aynı yöne açılıyor mu)
    - Strateji havuzu (her trader'a 2-3 varyant, rejimle seçim)
    Bunlar motor değişikliği → D1 ÖNCESİ yasak, D1 SONRASI serbest.
    Onay gelmeden başlama.

Q3  ×15 borç tavanı Python'a TAŞINDI (bitti). Kaldırılacak mı?
    Şu an korunuyor (oyuncu beklentisi). Değişiklik bilinçli karar ister.

Q4  Render Starter (~$7/ay) ödemeye değer mi?
    Ödenmezse: D1 yapılmaz → A1 + Faz B'nin TS'e port edilmesi gerekir
    (aynı motoru testsiz ikinci dilde yazmak) — ÖNERİLMEZ.

================================================================
GENEL KABUL KRİTERLERİ (tümü bittiğinde)
================================================================

1.  pytest -v → tümü yeşil, yeni test ≥ 30, skip = 0 (A2 kanıtı dahil)
2.  npm run build → yeşil, ana paket ≤ 72.000 B, boşluk ≥ 8.000 B
3.  node scripts/check_bundle_budget.mjs → PASS
4.  node scripts/visual_audit_smoke.mjs → PASS
5.  python -m scripts.pipeline_smoke_test → canlı WSS doğrulaması PASS
6.  Anon insert canlıda 403 + 42501
7.  events'te REPAY_DEBT ≥ 1 ve STRATEGY_ADAPTATION ≥ 1 satır var
8.  COMPOUND dakikada ≤ 12 (çift yazma yok)
9.  tefeci-worker edge function'da TRADER_PROFILES / runAutonomousTick YOK
10. pg_cron 'tefeci-cloud-worker-15s' işi YOK
11. readme kaldıraçları Python ile aynı (50/25/8)
12. Repo ≤ 5.700 kB, test oranı ≤ 2×, docs/ silinmemiş
13. LICENSE: karar bekliyor (Q1) — eklenmediyse gerekçesi yazılı

YAPMAYACAKLARIN
  ❌ Fiyat/olay/sayı UYDURMA (sıfır sahte veri)
  ❌ random / Math.random / rastgele tohum
  ❌ Bundle bütçe sınırını YÜKSELTME (bölerek sığdır)
  ❌ LICENSE ekleme (Q1 onayı olmadan)
  ❌ docs/ SİLME (AUTH izleri)
  ❌ İki motoru EŞZAMANLI çalıştır (çift faiz + prune yarışı)
  ❌ App.tsx'e YENİ kod ekleme
  ❌ D1'i atlayıp C1-C2 veya A4 başlama
  ❌ D2'yi atlayıp B6/C1-C2 paneli ekleme (bütçe)
  ❌ pg_cron'u 1 dakika ile SINIRLI say (1.5+ aralık biçiminde 15 sn mümkün)
  ❌ kahvehaneZonePulse.ts'i SİL (YeraltiKahvehaneMap.tsx kullanıyor)
  ❌ jsonb_build_list() KULLANMA (fonksiyon yok, migration patlar)

COMMIT STİLİ — Conventional commits, Türkçe:
  feat(d1): Render cutover — kesme anahtarı ve canlı doğrulama
  feat(a2): komut sahipliği canlıya alındı, anon insert 403 kanıtı
  feat(core): pg_net anlık komut tetikliği (processed=false koruması ile)
  feat(tefeci): tefeci sermayesi, itibar ve maliyetli komutlar
  refactor(rooms): App.tsx'i odaya böl, ağır bileşenleri lazy yap
  feat(adapt): Adaptasyon Günlüğü paneli
  chore(clean): medya sıkıştırma ve LFS, repo boyutunu %27 düşür

Her commit'te: ne değişti, neden, hangi test doğruluyor, canlı kanıt ne.
```

---

## ⏱ ÖZET SIRA

| # | İş | Engel |
|---|---|---|
| 0 | Canlı durum doğrulaması (A2 politikası, cron sıklığı, hangi motor) | — |
| 1 | **A2 canlıya + kanıt** | 0.1 |
| 2 | **D1 cutover** (Render → secret → doğrula → TS sil → pg_cron kaldır) | 0 |
| 3 | **A4.1** anlık tetik (düzeltilmiş SQL) | D1 |
| 4 | **C1-C2** tefeci ekonomisi | D1 |
| 5 | **D2** App böl + lazy (bütçe aç) | — |
| 6 | **B6** Adaptasyon Günlüğü paneli | D2 |
| 7 | **D4/D5 + D3** temizlik + medya | paralel |
| — | Q1 LICENSE · Q2 engine yasağı · Q4 Render maliyeti | **onay** |

**Kritik üçlü:** `0 → A2 → D1`. Bu üçü tamamlanmadan A4, C1-C2 veya B6'ya
başlanmaz. D1 tamamlandığı an A1 ve Faz B **üretimde yaşamaya başlar** —
bugüne kadarki tüm adaptasyon çalışması ancak o an görünür olur.

### D2.1 — UYGULAMA DURUMU (2 Aralık 2026)

Odalar App.tsx'ten çıkarıldı, davranış değişmedi (yalnız JSX taşındı; state ve
handler'lar App'te kalıyor, odaya prop olarak geçiyor — oda App'i import etmiyor):

| Dosya | Satır | Ne |
|---|---|---|
| `src/frontend/state/lazyPanels.tsx` | 152 | 35 `React.lazy` kaydı + `LazyPanelFallback` (App'ten taşındı) |
| `src/frontend/state/types.ts` | 33 | `LiqStats`, `ToastItem`, `LiveEquityPoint`, `PlayerSeatTotals` |
| `src/frontend/rooms/RoomPiyasa.tsx` | 697 | ODA 01 (50 prop) |
| `src/frontend/rooms/RoomBorcDefteri.tsx` | 278 | ODA 04 (27 prop) |
| `src/frontend/rooms/RoomKahvehane.tsx` | 223 | ODA 02 (37 prop) |
| `src/frontend/rooms/RoomFitil.tsx` | 95 | ODA 03 (13 prop) |
| `src/frontend/rooms/RoomReplay.tsx` | 59 | ODA 05 (6 prop) |

Ölçüm: App.tsx **3.053 → 2.210 satır**; paket gzip **71.029 → 65.411 B**
(boşluk **971 B → 6.589 B**). Oda chunk'ları: `RoomPiyasa`, `RoomBorcDefteri`,
`RoomKahvehane`, `RoomFitil`, `RoomReplay`.

Testler: 14 dosyadaki yapısal iddialar silinmedi — `tests/app_shell_source.py`
(App.tsx + lazy kayıt defteri + `rooms/*.tsx` birleşimi) üzerinden okunacak şekilde
genişletildi, iki iddia taşınan yola göre güncellendi (yorumla işaretli).
Sonuç: **227 passed, 2 skipped**; `tsc` temiz; a11y taraması 14/14 taramada
yalnız `color-contrast` veriyor (onay bekliyor).

KALAN D2 İŞİ (kabul: App.tsx ≤ 400 satır, boşluk ≥ 8.000 B):
1. `state/useGameState.ts` + `state/useRoomRouter.ts` — ~1.600 satırlık state/effect
   katmanını App'ten çıkar (asıl kazanç: App ≤ 400 satır).
2. Şerit/overlay JSX'i (`toasts`, `vault`/`settings`/`dossier`/`loan` sheets) ayrı
   modüle al — boşluğu ~8.000 B'ye taşır.
3. `activeSymbol`/`activeTab` gibi odalara özgü state'i odalara indir.

### D2.2 — STATE + KABUK AYRIMI (2 Aralık 2026)

D2.1'in devamı: App.tsx artık yalnızca "hangi ekran" sorusunu yanıtlıyor.

| Dosya | Satır | Ne |
|---|---|---|
| `src/frontend/App.tsx` | **27** | `useGameState()` + `<HeroScreen>` / `<GameShell>` seçimi |
| `src/frontend/state/useGameState.tsx` | 1.852 | tüm state/effect/handler + türetilmiş JSX + `GameState` tipi (132 alan) |
| `src/frontend/components/GameShell.tsx` | 640 | oyun içi kabuk — `React.lazy` → ayrı chunk (giriş yükünü şişirmez) |
| `src/frontend/components/HeroScreen.tsx` | 102 | `!entered` giriş ekranı (index chunk, ilk boyama) |

**Kabul kriterleri (D2):**

| Kriter | Hedef | Sonuç |
|---|---|---|
| `App.tsx` satır | ≤ 400 | ✅ **27** |
| Bütçe boşluğu | ≥ 8.000 B | ✅ **14.206 B** (65.411 → **57.794 B** gzip) |
| Ağır bileşenler lazy | evet | ✅ 35 panel + 5 oda + `GameShell` ayrı chunk |
| `npm run build` + bütçe | PASS | ✅ |
| Visual QA / a11y kapısı | PASS | ✅ 14 taramada yalnız `color-contrast` (onay bekliyor) |
| pytest | yeşil | ✅ 227 passed, 2 skipped |

Testler silinmedi: D2.1'de eklenen `tests/app_shell_source.py` bu turda
`state/useGameState.tsx` + `components/GameShell.tsx` + `components/HeroScreen.tsx`
ile genişletildi; 6 dosyada okuma `read_app_shell()`'e çevrildi, 3 iddia taşınan
yola/girintiye göre güncellendi (hepsi yorumla işaretli).

**B6 ve C1-C2 artık bütçe engeli olmadan başlayabilir.**

### B6 — ADAPTASYON GÜNLÜĞÜ (2 Aralık 2026 · BİTTİ)

| Parça | Dosya | Ne |
|---|---|---|
| B6.1 panel | `src/frontend/components/AdaptationLog.tsx` | `React.lazy` chunk; rejim filtresi (TÜMÜ/YATAY/FIRTINA…), en yeni önce, saat tr-TR, params çipleri, baskı/win-rate/max-DD/beklenti |
| B6.2 dossier | `components/TraderDossierSheet.tsx` | "Adaptasyon Geçmişi" bölümü — o trader'ın son 3 kalibrasyonu + "Tüm günlük" köprüsü |
| B6.3 rozet | `components/NotificationFeed.tsx` | ADAPTASYON rozeti + başlıkta "Adaptasyon Günlüğü" butonu → panel |
| B6.4 veri | `state/useGameState.tsx` | mevcut `events` aboneliği; **yeni WS/REST yok**, `adaptationLogOpen` + `adaptationFocusTraderId` |

Doğrulama (gerçek veri, canlı DB `vetyuatoejllvzycaqfj`):
```
select type, count(*) from events where type='STRATEGY_ADAPTATION'  -> 20 satır (son: 09:18 UTC)
örnek payload: regime=RANGE, pressure_pct=85, reason="kötü performans (n=54, beklenti=-0.91) …",
               params={max_lev, margin_scale, sl_tightness}, trades=54, win_rate=0, max_drawdown_pct=4.9
```
Panelde görünen: `REJİM: YATAY`, `Borç baskısı: 85/100 (agresif mod)`, `max_lev 74.9871 → 75`, params çipleri.

Kabul: **DB'de kalibrasyon var → panelde görünüyor ✅**, rejim filtresi ✅, bütçe ✅
(gzip **57.876 B**, boşluk 14.124 B; `AdaptationLog` ayrı chunk), pytest **234 passed / 2 skipped**.

a11y: tarama 14 → **16** (panel mobil + masaüstü). Yeni tarama iki bulgu çıkardı:
  * `scrollable-region-focusable` (4) — panel + bildirim listesi: **düzeltildi** (tabIndex + grup etiketi).
  * `label-content-name-mismatch` (16-17) — **LivePnL "ZORLA KAPAT" kill-switch** butonu;
    önceden beri vardı, yalnız o alt sekme taranmadığı için görünmüyordu. **Karar bekliyor.**
