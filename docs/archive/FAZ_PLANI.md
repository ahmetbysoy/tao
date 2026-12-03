> ARŞİV — 3 Aralık 2026 · Faz A–D sıralaması tamamlandı; kalan işler `docs/DURUM.md` §3 ve `docs/review/TEFECI_TODO_YENI_ISLER.md`.
> Bağlayıcı değildir; güncel bilgi için `docs/DURUM.md` ve `docs/OPERASYON.md`.

# TEFECİ — Faz planı: doğrulama, çakışmalar, sıra

> Kaynak: kullanıcı tarafından verilen "BÜYÜK UYGULAMA TODO PROMPT'U" (Faz A–D).
> Bu dosya, o belgedeki **her iddiayı repoda doğrulayıp** mevcut kurallarımızla çakışmalarını
> kayda geçirir. Belgedeki sıra körü körüne uygulanmaz.

## 1. İddia doğrulaması (repodan okundu)

| # | Belgedeki iddia | Verdict | Kanıt |
|---|---|---|---|
| 1 | `_close_position()` kârı bakiyeye yazıyor, borca dokunmuyor | **DOĞRU** | `src/backend/worker.py` eski `_close_position` gövdesi (yalnız `balances`/`realized_pnl`/sayaçlar) |
| 2 | `compute_debt_endurance()` var ama worker import etmiyor | **DOĞRU** | `src/backend/tur2_engine.py:39`; `worker.py` importlarında yoktu |
| 3 | `events` tablosunda `user_id` yok, RLS anon insert'e 7+ komut tipi açık | **DOĞRU** | `supabase/schema.sql:60-68` (kolonlar), `:102+` (policy) |
| 4 | İki worker aynı tablolara yazıyor | **DOĞRU** | `src/backend/worker.py` (948 satır) + `supabase/functions/tefeci-worker/index.ts` (1.292 satır) |
| 5 | `TRIGGER_TEST_TRADE` / `SIMULATE_WHALE` gereksiz ve sahte veri | **DOĞRU** | `worker.py:617`, `worker.py:668`, `schema.sql:111-112`, TS worker'da da var |
| 6 | `App.tsx` 3.074 satır | **DOĞRU** | `wc -l` = 3074 |
| 7 | pg_cron/pg_net kurulumu şemada yok | **DOĞRU** | `supabase/schema.sql` içinde `pg_cron` geçmiyor |
| 8 | Belgedeki `pg_net` örneği `jsonb_build_list(...)` kullanıyor | **YANLIŞ** | Postgres'te böyle bir fonksiyon yok; `jsonb_build_object` / `jsonb_build_array` kullanılmalı. A4 aynen yazılırsa migration **patlar** |
| 9 | README Mehmet=50x ↔ edge function 25 (drift) | **DOĞRULANMADI (bu turda)** | D1'e başlamadan önce ölçülmeli; iki dosya birlikte okunacak |

## 2. Mevcut kurallarımızla çakışmalar (bunlar kabul edilmeden uygulanmaz)

### 2.1 A2 misafir modunu kırar — **engelleyici**
Misafir oyuncu (oturum yok) bugün `pushCommand()` ile `events`'e **anon** insert atıyor:
`src/frontend/utils/supabase.ts:221`, çağrımlar `App.tsx` (COLLECT_DEBT, DOUBLE_INTEREST,
SEND_ENFORCER, ISSUE_DEBT, FORCE_CLOSE, TRIGGER_TEST_TRADE).

`insert to authenticated` yapılırsa **misafir hiçbir tefeci komutu veremez** — yani oyunun
"tefeci" yarısı misafir için tamamen kapanır. Bu, "misafir yolu yaşamalı" kuralımızla çelişir.
Üç seçenek var, kararı kullanıcı verecek (aşağıda §4).

### 2.2 A3 mevcut testleri kırıyor — **yeniden kablolama gerekir**
`TRIGGER_TEST_TRADE` yalnız bir komut değil, aynı zamanda **test aracı**:
`tests/test_faz2.py` (VWAP açılış/kapanış doğrulaması), `tests/test_tur1_rules.py`,
`tests/test_faz3_whale.py` (SIMULATE_WHALE'in reddedildiğini doğruluyor). Tipi silmek bu
testleri kırar → "çalışan testi sessizce silme" kuralı gereği önce testler yeniden yazılmalı.

### 2.3 Belge D3: "docs/ sil" — **kabul edilmiyor**
`docs/AUTH_TODO.md`, `docs/AUTH_003_DATA_MODEL.md`, `docs/VISUAL_EXPERIENCE_OVERHAUL_TODO.md`
bağımsız inceleme izinin parçası. Silinirse AUTH-001/002 kabul gerekçeleri kaybolur. Repo
boyutu hedefi başka yollarla (medya, test birleştirme) tutturulmalı.

### 2.4 A4 URL/anahtar gömme
`cron.schedule` içine `https://<PROJECT>.supabase.co` + anon key gömülür. Anon key zaten
herkese açık, sorun değil; ama **proje URL'i migration'a sabitlenir**. Öneri: `current_setting`
veya migration yorumunda "PROJECT_REF'inizi yazın" + `vault` alternatifi.

## 3. Bu turda yapılan: A1 — RepaymentPipeline ✅

Dosyalar:

- `src/backend/repayment.py` (yeni, saf): `choose_repayment(owed, pressure_pct, balance,
  mode_hint)`, `compute_repayment_amount(net_pnl, share, owed, available_balance)`,
  `MODE_SHARE = {aggressive: 0.80, balanced: 0.40, survival: 0.10}`,
  `PRESSURE_FORCE_AGGRESSIVE = 60`, `MIN_REPAYMENT = 0.01`.
- `src/backend/worker.py`:
  - `from src.backend.repayment import ...` + `from src.backend.tur2_engine import compute_debt_endurance`
    (B5'in "ölçülüyor ama kullanılmıyor" sorununun ilk yarısı böylece kapandı),
  - `_close_position()` sonunda `await self._auto_repay(trader_id, net_pnl)`,
  - `_auto_repay()`: baskı → mod → tutar → `DebtLedger.repay`, `REPAY_DEBT` olayı,
    borç kapanınca `DEBT_SETTLED` olayı. Bakiye eksiye düşmez, zararda ödeme yok.

`tests/test_repayment.py` (12 test): mod oranları sabit; borç yoksa ödeme 0; baskı > 60 iken
mod agresife **zorlanır**; baskı = 60 iken zorlanmaz; bilinmeyen ipucu dengeliye düşer; tutar
kâr/borç/bakiye üçlüsüyle kırpılır; 10 kârlı işlemde 80$ borç gerçekten kapanır ve status
`ödendi` olur; zararda ödeme yok; borcu olmayan trader'a dokunulmaz; `_close_position`
üzerinden kâr borca yansır; bakiye negatife düşmez.

**Mutasyon kanıtı:** (1) `_auto_repay` çağrısı kaldırılınca "Kâr borca yansımadı" testi,
(2) baskı zorlaması kaldırılınca mod testi, (3) bakiye sınırı kaldırılınca iki test kırmızıya
düştü.

**Sonuç:** `pytest -q` → **164 passed** (152 → 164, regresyon yok), `tsc` temiz, bundle değişmedi.

## 3b. Bu turda yapılan: A3 — sahte komutların kaldırılması ✅

Kaldırılanlar (kod + şema + edge function + arayüz):

| Yer | Değişiklik |
|---|---|
| `src/backend/worker.py` | `TRIGGER_TEST_TRADE` ve `SIMULATE_WHALE` dalları silindi; yerine `else:` → "bilinmeyen komut reddedildi" logu. Docstring ve import listesi temizlendi. |
| `supabase/functions/tefeci-worker/index.ts` | `TRIGGER_TEST_TRADE` bloğu silindi, bilinmeyen tip uyarısı eklendi. |
| `supabase/schema.sql` | `public_insert_commands` policy'sinde yalnız 5 gerçek komut kaldı. |
| `src/frontend/utils/supabase.ts` | `CommandType` birleşiminden çıkarıldı. |
| `App.tsx` + `TerminalHeader` + `LivePnL` + `TraderRoster` + `TraderDossierSheet` | "Kışkırt" butonları, `onTriggerPulse` / `onTriggerTradeFor` propları ve `triggerBusy` state'i kaldırıldı. Çalışmayan bir butonu bırakmak dürüst olmazdı. |
| `NotificationFeed.tsx` | Akış filtresinden çıkarıldı. |

**Testler yeniden kablolandı (silinmedi):**

- `tests/test_faz2.py`: pozisyon artık `TradeSignal` + `worker.execute_order()` ile açılıyor
  (aynı gerçek VWAP yolu); `pos.leverage == 37` (korku modu yarılaması) iddiası korundu.
- `tests/test_tur1_rules.py`: `test_orderbook_side_is_deterministic_without_explicit_side`
  oldu — OBI yön kararı doğrudan ölçülüyor, pozisyon aynı sinyalle açılıyor.
- `tests/test_faz3_whale.py`: `test_unknown_command_type_rejected_in_prod` oldu.

**Yeni bekçi testi** `tests/test_a3_fake_commands_removed.py` (6 test):
kaldırılan tipler `src/`, `supabase/` içinde **hiç** geçmiyor; policy ve `CommandType`
tam olarak 5 gerçek komutu içeriyor; kaldırılmış tip gönderilince pozisyon açılmıyor, faiz
değişmiyor, bakiye sabit; `COLLECT_DEBT` regresyonu çalışıyor.

**Mutasyon:** handler geri eklendiğinde, policy'ye tip geri konduğunda ve `COLLECT_DEBT`
bozulduğunda ilgili testler kırmızıya düştü.

**Sonuç:** `170 passed`, ana paket **70,542 B** (A3 öncesi 70,928 B — butonlar kalkınca
386 B düştü), Visual QA gate **PASS** (Hero `900/900`, ilk yük `247.88 kB`).

## 4. Karar bekleyen tek engelleyici soru

Misafir komutları (A2) için üç yol:

| Seçenek | Ne olur | Riski |
|---|---|---|
| **S1 — Supabase anonim oturum** | Misafire gerçek `auth.uid()` verilir (`is_anonymous = true`), `events.user_id` dolar, policy `auth.uid() = user_id` olur. Profil trigger'ı anonim kullanıcıyı zaten atlıyor (AUTH-002). | Cihaz başına anon kullanıcı birikir; AUTH-005'te temizlik gerekir. |
| **S2 — Anon insert daraltılmış kalsın** | Anon yalnız izinli komut tipleriyle insert atar; `user_id` misafirde `null` kalır (kimliksiz emir), ama kota/rate-limit eklenir. | "Herkes çapa atabilir" sorunu tam kapanmaz. |
| **S3 — Misafir komut veremez** | Panel misafirde salt-okunur olur. | Misafir oyunu yarısız kalır; kullanıcı deneyimi ciddi düşer. |

**KARAR: S1 (2026-12-01).** Misafir akışı bozulmaz, `events.user_id` gerçekten dolar, RLS `authenticated`
satırına geçebilir ve "anonim emir" diye bir şey kalmaz. Maliyeti: `authSession`'ın misafir
için `signInAnonymously()` çağırması (yalnız bir kez, cihazda saklanır) ve AUTH-005'te
anonim hesapların süpürülmesi.

## 5. Önerilen sıra (güncellenmiş)

| Sıra | İş | Durum |
|---|---|---|
| 1 | **A1** RepaymentPipeline | ✅ bu turda |
| 2 | **A2** komut sahipliği | 🟢 karar: **S1 (Supabase anonim oturum)** — uygulama sırada |
| 3 | **B5** borç baskısını stratejiye bağla | ✅ bu turda (`_refresh_trader_pressure` + `pressure_pct` → kalibrasyon) |
| 4 | **A3** gereksiz komutlar + test yeniden kablolama | ✅ bu turda |
| 5 | **B1–B3** StrategyState + kalibrasyon | ✅ bu turda (`traders/perf.py`, `traders/calibration.py`, `BaseTrader`) |
| 6 | **B4** rejim algılama | ✅ bu turda (`regime.py` + `worker._track_regime`) |
| 7 | **D1** worker tekilleştirme (önce parity testi) | sırada |
| 8 | **B6** Adaptasyon Günlüğü | 🟡 veri+olay+bildirim merkezi hazır; dossier paneli D1 sonrası (paket bütçesi) |
| 9 | **C1–C2** tefeci ekonomisi | sırada |
| 10 | **A4** pg_cron/pg_net (düzeltilmiş SQL ile) | sırada |
| 11 | **D2–D5** temizlik (D3'ün "docs sil" maddesi hariç) | sırada |

## 7. Yüklenen zip inceleme paketi

Kullanıcının yüklediği `tao-github-repository-review.md` dosyası aslında bir **zip**ti;
içinden `reports/TEFECI_Derinlemesine_Analiz.md` (495 satır) ve `reports/TEFECI_TODO_PROMPT.md`
(481 satır) çıktı. Raporun iddiaları tek tek kodla doğrulandı (9 iddia: 7 doğru, 1 kısmen,
1 zaten kapanmış), uygulanabilir olanlar Faz B olarak hayata geçirildi.
Ayrıntı: [`docs/review_paketi_faz_b.md`](review_paketi_faz_b.md).

**Faz B sonucu:** `181 passed`, ana paket **70,556 B** / 72,000 B, Visual QA gate **PASS**
(Hero 900/900, ilk yük 248,1 kB).

## 8. Drive paketi (2. zip) — A2, D1 ve canlı kanıt

Drive `tao/tao-github-repo.zip` (raporların 663/646 satırlık **güncel** sürümü) okundu.
Getirdiği üç yeni madde kabul edildi:

1. **A1 ve Faz B yalnız Python'da** → canlı worker TS. Kanıt: `events` tablosunda
   `REPAY_DEBT` / `STRATEGY_ADAPTATION` / `COMPOUND` satırı **yok**; `CLOSE_POSITION`
   2026-12-01 22:37'de yazılmış. Yani D1 artık temizlik değil, **ön koşul**.
2. **A2 = S1 + K1–K4.** Kod ve migration yazıldı; canlıya uygulanmadı çünkü
   `POST /auth/v1/signup` → `422 anonymous_provider_disabled`. Dashboard'da anonim
   giriş açılana kadar sıkılaştırma misafir komutlarını kırardı.
3. **`_auto_repay` özkaynak hatası** düzeltildi (`_trader_equity`: serbest + kilitli
   marj + unrealized); ödeme tavanı serbest bakiyede kaldı.

Ayrıntı ve kanıtlar: [`docs/A2_KOMUT_SAHIPLIGI.md`](A2_KOMUT_SAHIPLIGI.md).

**Durum:** 194 passed, 1 skipped; ana paket 70,963 B / 72,000 B.
Sıradaki iş raporun yeni sırasına göre: **A2 canlıya alma (anonim giriş açıldıktan
sonra)** → **D1-parity → D1 → A1-TS** → A4/A5 → C1-C2 → D2 → B6.

## 9. D1 — tek worker kararı ve ilk adımlar (drive paketi #3)

Drive `tao/tao-github-repo2.zip` (TODO 646 → 736 satır) D1'i somutlaştırdı; karar kabul:
**Python tek motor, TS yalnız `/candles`+`/tts` proxy ve `/health` yönlendirmesi.**

Bu turda:
- **D1.4b** `MAX_COMPOUND_MULTIPLIER = 15` Python'a taşındı (TS davranışı korunur).
- **D1.1** `tests/test_worker_parity.py` (8 test) — kaldıraç kayması yalnız Mehmet'te
  değil: **nuri 25↔15, sevil 8↔10** de sapıyor (yeni bulgu, tabloya işlendi).
- **D1.2** `RENDER_WORKER_URL` geçiş anahtarı eklendi: ayarlıysa `/health` Render'a
  proxy, diğer istekler `503` → `runAutonomousTick` hiç çalışmaz (çift faiz imkânsız).
  Mantık **henüz silinmedi**: Python Render'da ayakta değilken silmek oyunu durdurur.

Sıra (raporun düzeltilmiş hali): parity ✅ → geçiş anahtarı ✅ → **Render'ı aç (sen)**
→ `RENDER_WORKER_URL` secret (sen) → canlı kanıt (ben: COMPOUND + REPAY_DEBT) →
TS mantığını fiziksel sil.

Ayrıntı: [`docs/D1_TEK_WORKER.md`](D1_TEK_WORKER.md). **202 passed, 1 skipped.**
