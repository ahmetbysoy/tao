> ARŞİV — 3 Aralık 2026 · Proje geçişi tamamlandı. Güncel ref: `vetyuatoejllvzycaqfj` → `docs/OPERASYON.md` §3.
> Bağlayıcı değildir; güncel bilgi için `docs/DURUM.md` ve `docs/OPERASYON.md`.

# Supabase proje geçişi — `tefeci` (eski → yeni)

**Tarih:** 2 Aralık 2026 · **Karar:** temiz başlangıç (oyun verisi taşınmadı)

| | Eski | Yeni |
|---|---|---|
| Ref | `fahpgqokdojjxxotfgig` | **`vetyuatoejllvzycaqfj`** |
| Org | `mehetgege3` (GitHub kimliği flag'li → panele girilemiyordu) | `ahmetbysoy's Org` (`lwklijflqlkldcsmwplq`) |
| Bölge | eu-central-1 | eu-central-1 |
| Plan | — | Free |
| Veri | 6 borç / 245 pozisyon / 250 olay (arşiv) | **0 — worker kendisi kurar** |

## Neden geçtik

Eski Supabase hesabının bağlı olduğu GitHub kimliði flag'liydi; panele girilemiyordu.
Bu yüzden anonim giriş açılamıyor, `RENDER_WORKER_URL` eklenemiyor ve A2 migration'ı
uygulanamıyordu (422 `anonymous_provider_disabled`). Yeni hesapta bu duvar yok.

## Ne yapıldı (kanıtlı)

| Adım | Sonuç |
|---|---|
| Proje oluşturma | `vetyuatoejllvzycaqfj`, `ACTIVE_HEALTHY` |
| Şema | 13 tablo, 24 politika, 60 kısıt, 23 indeks, 3 fonksiyon, 3 tetikleyici, 11 realtime tablosu, **RLS'siz tablo 0** |
| AUTH-002 | `profiles` tablosunda anon/authenticated için tablo düzeyi yetki **yok**, yalnız sütun grant'leri (`id, nickname, avatar_url` + `update(nickname, avatar_url)`) |
| Extension'lar | `pg_cron`, `pg_net`, `pgcrypto`, `uuid-ossp` |
| `pg_cron` | `tefeci-cloud-worker-15s` (15 sn) → `tefeci-worker` |
| Storage | `tts-cache` (public) |
| Auth | site URL + redirect listesi + JWT 3600 sn + **anonim giriş AÇIK** |
| Anonim giriş kanıtı | `POST /auth/v1/signup {}` → **200**, `is_anonymous: true`, access token verildi |
| Edge functions | 3'ü de `ACTIVE`, `verify_jwt=false` — worker tick **200** (`feed_source: okx_swap`), market-proxy `kind=health` **200**, tts health **200** |
| Seed | Python worker bir kez çalıştırıldı: **5 trader** (selo/mehmet/nuri/kemal/sevil), **5 senet** (`initial_principal` 1000–2000), 3 açık pozisyon |
| Vercel | `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` güncellendi; canlı bundle'da yeni ref var, **eski ref 0** |
| CI secret'ları | `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, `SUPABASE_URL`, `SUPABASE_KEY`, `VITE_SUPABASE_*` → hepsi yeni proje |
| Canlı doğrulama | 393×852 mobil emülasyonda **konsol hatası 0, sayfa hatası 0**, 5 trader + BTC fiyatı görünür |

## Mimari not: fonksiyon deploy hattı

Supabase edge runtime **uzaktan import kabul etmiyor** (denendi: `cdn.jsdelivr.net` ve
`raw.githubusercontent.com` → `BOOT_ERROR`, HTTP 503). Yani gövde deploy anında gerçekten
yüklenmeli. 46 KB'lik `tefeci-worker` kodunu elle kopyalamak motor kodunda sessiz bozulma
riski taşıdığı için kalıcı çözüm kuruldu:

- `supabase/config.toml` → 3 fonksiyon için `verify_jwt = false`
- `.github/workflows/deploy-functions.yml` → `supabase/functions/**` değişince repodan
  birebir deploy + 3 smoke test (worker tick, market-proxy health, tts health)
- Secret'lar: `SUPABASE_ACCESS_TOKEN` (`sbp_…`), `SUPABASE_PROJECT_REF`

İlk deneme `--yes` eksikliğinden düştü (CI terminali yok, CLI onay istiyor); eklendi,
sonraki koşu **success**.

## Şu an motor kim?

**TS edge worker** (D1 köprüsü): `pg_cron` 15 sn'de bir `tefeci-worker`'ı çağırıyor.
Python worker yalnızca **tohumlama için bir kez** çalıştırıldı ve kapatıldı — aynı anda
iki motor **çalışmadı** (D1 kuralı: çift bileşik faiz + prune yarışı olmasın).

D1 cutover sırası hatırlatması: Render (Python) ayağa kalk → `/api/state` 200 →
`RENDER_WORKER_URL` secret → edge `/health` proxy → TS mantığını fiziksel sil →
`pg_cron` işini kaldır. **TS worker durdurulmadan Python başlatılmaz.**

## Kalan işler

1. **A2 migration** (`20261202090000_command_ownership.sql`) — artık uygulanabilir
   (anonim giriş açık). Uygulanmadan önce misafir oynayışının bozulmadığı doğrulanmalı.
2. **Render + D1** — senin Render hesabında servis açılması gerekiyor (`docs/SENIN_ADIMLARIN.md`).
3. Eski proje silinmedi; bir süre kapalı dursun (geri dönüş gerekirse şema yedeği:
   `/home/user/backups/supabase_tefeci_20261127/`).
