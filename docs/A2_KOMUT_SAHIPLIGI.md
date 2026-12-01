# A2 — Komut Sahipliği (S1: Supabase anonim oturum)

Drive'daki `tao/tao-github-repo.zip` (663 + 646 satırlık güncel rapor) okundu, iddialar
koda ve **canlı veritabanına** karşı doğrulandı. Bu belge A2'nin durumunu ve bu turda
yapılanları kaydeder.

## 1. Karar: S1 + 4 koruma (K1–K4)

Misafir oyuncu `signInAnonymously()` ile **gerçek** bir `auth.uid()` alır; komutlar
`events.user_id = auth.uid()` koşulunu sağlamak zorundadır. `handle_new_profile()`
anonim kullanıcıyı atladığı için (`is_anonymous` kontrolü, AUTH-002) profil oluşmaz.

| Koruma | Ne | Nerede |
|---|---|---|
| **K1** | Eski `user_id is null` satırlar okunmaya devam eder | `public_read_events … using (true)` |
| **K2** | Sistem olayları service-role ile yazılır, RLS sıkılaşmasından etkilenmez | `tefeci-worker/index.ts` → `SUPABASE_SERVICE_ROLE_KEY` (doğrulandı) + `system_events_insert` policy |
| **K3** | Anonim oturum kurulamazsa oyun kilitlenmez | `commandIdentity.ts` yerel kuyruk + `flushQueuedCommands` |
| **K4** | Anonim kullanıcı birikimi | AUTH-005 (30 gün kuralı) — bu turda kapsam dışı |

## 2. Bu turda yazılan kod (canlıya UYGULANMADI — gerekçe §3)

- `supabase/migrations/20261202090000_command_ownership.sql` — `events.user_id` +
  FK (`on delete set null`), `public_insert_commands` kaldırıldı, yerine
  `authenticated_insert_commands` (`user_id = auth.uid()` + tam 5 komut),
  `system_events_insert` (service_role), okuma politikası açık (K1).
- `supabase/schema.sql` — aynı sözleşme (kurulumun doğruluk kaynağı).
- `src/frontend/utils/commandIdentity.ts` — `ensureCommandIdentity()` (oturum →
  yoksa anonim oturum → yoksa `null`), K3 kuyruğu (`queueCommand`,
  `flushQueuedCommands`, `localStorage`), hiçbir yol throw etmez.
- `src/frontend/utils/supabase.ts` — `pushCommand()` artık `user_id` gönderiyor;
  kimlik/insert hatasında komut kuyruğa giriyor, sessizce kaybolmuyor.
- `tests/test_command_ownership.py` — 10 geçen + 1 koşullu test (canlı RLS kanıtı).

## 2b. Geçiş penceresi (misafir komutu kırılmaz)

Frontend, politikadan **önce** yayınlandığı için `pushCommand` iki yollu:
1. kimlik varsa (`oturum` veya `signInAnonymously`) → `user_id` ile insert,
2. kimlik yoksa → **eski yol** (user_id'siz) denenir; hata olursa komut kuyruğa girer.

A2 politikası canlıya alındığında 2. yol RLS ile kapanır ve misafir, anonim oturum
sayesinde 1. yola geçer. Bu sıra, "misafir oyunu asla kırılmaz" kuralının karşılığıdır.
Anonim giriş açılana kadar 2. yol açık kalır — bu yüzden toggle **ivedi**.

## 3. 🚫 Canlıya uygulamayı engelleyen kanıt

Anonim giriş **kapalı**. Canlı REST kanıtı (anon key ile):

```
POST /auth/v1/signup {}            → 422 {"error_code":"anonymous_provider_disabled",
                                          "msg":"Anonymous sign-ins are disabled"}
```

Frontend'e göre `auth.types` alanı da bunu doğruluyor:
`external_anonymous_users_enabled: false`.

Bugün anon key ile komut insert'i **hâlâ serbest** (migration uygulanmadığı için):

```
POST /rest/v1/events  {"type":"COLLECT_DEBT", …}   → 201  (id=897)
```

> Kanıt satırı (897) hemen silindi; canlı veri kirletilmedi.

**Sıralama nedeniyle risk:** politikayı şimdi sıkarsam, misafir anonim oturum
kuramadığı için **hiç komut gönderemez** (K3 kuyruğa alır ama asla gönderemez).
Bu yüzden migration, Dashboard'da *Authentication → Providers → Anonymous sign-ins*
açıldıktan **sonra** uygulanmalıdır. Test `TAO_EXPECT_A2_APPLIED=1` verilene kadar
canlı RLS kanıtını "skip" olarak işaretler — sahte yeşil yok.

## 4. Canlı veritabanı: hangi worker yaşıyor?

`select type, count(*), max(created_at) from public.events group by type` sonucu
(2026-12-01 anı):

| type | n | son görülme |
|---|---:|---|
| CLOSE_POSITION | 125 | 2026-12-01 22:37 |
| OPEN_POSITION | 119 | 2026-12-01 22:37 |
| SYSTEM | 3 | 2026-11-29 21:54 |
| COLLECT_DEBT | 3 | 2026-11-29 21:54 |

**Yok:** `REPAY_DEBT`, `DEBT_SETTLED`, `COMPOUND`, `LIQUIDATION`, `STRATEGY_ADAPTATION`.

Sonuç: canlı yazan worker **Supabase Edge (TS)**. Yani **A1 ve Faz B üretimde etkisiz** —
raporun tahmini doğrulandı. Bu, D1'i "temizlik" olmaktan çıkarıp A1/Faz B'nin gerçekten
yaşaması için **ön koşul** yapıyor (raporun yeni sırası kabul edildi).

Ayrıca `STRATEGY_ADAPTATION` satırının **olmaması**, önceki turda "canlıda adaptasyon
var" derken yalnızca UI rozetini kanıtladığımızı gösteriyor — rozet bundle'da durur,
olay üretilmediği sürece hiçbir şey göstermez. Bu düzeltme buraya kaydedildi.

## 5. Faz A denetiminin `_auto_repay` bulgusu — düzeltildi

Rapor: baskı `trader_equity=balance` ile ölçülüyordu; açık pozisyonların kilitli marjı
bakiyede görünmediği için `debt_to_equity` **sistemli olarak şişiyor**, agresif mod
gereğinden sık tetikleniyordu.

- `worker._trader_equity(trader_id)` eklendi: serbest bakiye + kilitli marj + unrealized.
- `_auto_repay` ve `_debt_pressure_for` artık onu kullanıyor.
- **Ödeme tavanı** serbest bakiyede kaldı (kilitli marjla borç ödenemez).
- `tests/test_debt_pressure_equity.py` (3 test): kilitli marj özkaynakta görünür,
  baskı gerçek özkaynakla ≤ serbest bakiyeyle, ödeme tavanı hâlâ serbest bakiye.

## 6. Drift: 1 değil 4 parametre (doğrulandı)

| Parametre | Python (`traders/mehmet.py`) | TS (`tefeci-worker`) |
|---|---|---|
| Kaldıraç | `base_leverage = 50` | `baseLeverage: 25` |
| Marj oranı | `margin_fraction = 0.25` | `marginFraction: 0.22` |
| Stop | `liq × 1.001` | `slPct: 0.0055` |
| Take profit | `mid × 1.008` | `tpPct: 0.011` |

İki worker farklı **strateji** uyguluyor; D1 (tekilleştirme) yalnız kod temizliği değil,
davranış tutarlılığı sorunu.

## 7. Test durumu

- `tests/test_command_ownership.py`: 10 passed, 1 skipped (canlı RLS kanıtı).
- `tests/test_debt_pressure_equity.py`: 3 passed.
- Yeniden yazılan iki bekçi (gerekçeli):
  - `test_a3_fake_commands_removed.py` → politika adı `authenticated_insert_commands`
    oldu; sözleşme (tam 5 komut + anon insert kapalı) korundu.
  - `test_auth_002.py` → "hiçbir sim tablosu `user_id` taşımaz" maddesi A2 kararıyla
    güncellendi: `events.user_id` tek istisna, `auth.users`'a bağlı, `profiles`'a değil.
