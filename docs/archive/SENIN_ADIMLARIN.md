> ARŞİV — 3 Aralık 2026 · Render/anonim giriş dönemine ait elle adımlar; hepsi tamamlandı → `docs/OPERASYON.md`.
> Bağlayıcı değildir; güncel bilgi için `docs/DURUM.md` ve `docs/OPERASYON.md`.

# Sende kalan adımlar — nereden alınır, ne yapıştırılır

Üç iş var. Sırası önemli: **1 → 2 → 3**. Toplam ~15 dakika + Render deploy süresi.
Hiçbir anahtarı sohbete yapıştırma; hepsi kendi panellerinde kalıyor.

---

## 1) Supabase: anonim girişi aç (A2'nin kilidi) — 2 dk

1. https://supabase.com/dashboard/project/fahpgqokdojjxxotfgig
2. Sol menü: **Authentication** → **Sign In / Providers** (bazı hesaplarda "Sign In / Up")
3. Listede **Anonymous sign-ins** satırını bul → **aç** → **Save**
4. Bana "açtım" yaz.

**Ben ne yapacağım:** `POST /auth/v1/signup` ile doğrularım (şu an
`422 anonymous_provider_disabled` dönüyor), `20261202090000_command_ownership.sql`
migration'ını uygularım, anon insert'in artık `401/403` aldığını canlı kanıt olarak
`docs/A2_KOMUT_SAHIPLIGI.md`'ye yazarım.

> Neden önce bu: oyunun canlı güvenlik açığı şu an açık (anon key ile komut insert'i
> `201` dönüyor). 2 dakikalık toggle ile kapanıyor.

---

## 2) Render: Python worker'ı ayağa kaldır — ~10 dk

**Servis nereden alınır:** https://dashboard.render.com → GitHub ile giriş → **New +**

### Yol A (önerilen, repoda `render.yaml` var)
1. **New +** → **Blueprint**
2. Repo: `ahmetbysoy/tao` (branch `main`) → **Connect**
3. Render `render.yaml`'ı okur, `tefeci-worker` servisini gösterir → **Apply**
4. `SUPABASE_URL` ve `SUPABASE_KEY` için değer sorar (aşağıdaki tabloya bak)

### Yol B (Blueprint görünmezse)
1. **New +** → **Web Service** → repo `ahmetbysoy/tao`
2. **Runtime:** Docker · **Region:** Frankfurt · **Plan:** Starter
   *(Free plan 15 dk hareketsizlikte uyur — 7/24 worker için uygun değil. Starter ~$7/ay.)*
3. **Health Check Path:** `/api/state` *(repoda da böyle ayarlı; `/health` mesaj hacmine bağlı)*
4. Env vars:

| Key | Value nereden |
|---|---|
| `SUPABASE_URL` | `https://fahpgqokdojjxxotfgig.supabase.co` |
| `SUPABASE_KEY` | **service_role** anahtarı → aşağıdaki 2 satır |
| `PORT` | `8080` (render.yaml zaten veriyor) |

**service_role anahtarı nerede:** Supabase Dashboard → **Project Settings** → **API Keys**
→ `service_role` / secret satırı → **Reveal / Copy**.
*(Aynı değer repodaki `.env` dosyasında `SUPABASE_KEY=` satırında da duruyor; oradan da
kopyalayabilirsin — ama sohbete yapıştırma.)*
**Uyarı:** `anon` anahtarını koyarsan worker yazamaz (`supabase_connected: false` görürsün).

### Deploy bittikten sonra
- Sayfanın üstündeki URL'i kopyala: `https://tefeci-worker-xxxx.onrender.com`
- Kontrol (sen de yapabilirsin):
  ```bash
  curl -s https://tefeci-worker-xxxx.onrender.com/health
  ```
  `{"status":"ok","messages_last_60s":..,"supabase_connected":true,...}`
  **İlk 60 saniyede `503 {"status":"degraded"}` normaldir** (feed ısınıyor, `/health`
  son 60 sn'de ≥10 mesaj ister). 1-2 dakika sonra tekrar dene; hâlâ 503 ise Logs'a bak.
- Logs'ta görmen gerekenler:
  `TEFECİ Faz 2 Motoru aktif! Binance Futures ...` ve
  `[HEALTH] /health endpoint listening on 0.0.0.0:8080`

---

## 3) Supabase: kesme anahtarını koy (D1 cutover) — 1 dk

1. https://supabase.com/dashboard/project/fahpgqokdojjxxotfgig/settings/functions
   *(Edge Functions → Secrets sekmesi de aynı yer)*
2. **Add new secret**
   - **Name:** `RENDER_WORKER_URL`
   - **Value:** `https://tefeci-worker-xxxx.onrender.com` (2. adımdaki URL, sonda `/` yok)
3. **Save** → bana "koydum" yaz.

Bu tek satır **kesme anahtarı**:
- `/health` artık Render'ın sağlığını yansıtır,
- `/candles` ve `/tts` çalışmaya devam eder,
- TS worker'ın oyun mantığı **hiç çalışmaz** (`503 disabled`) → çift bileşik faiz imkânsız.
- Geri almak istersen: bu secret'ı sil, TS motoru geri gelir.

---

## Ben ne zaman ne yapacağım

| Sen | Ben |
|---|---|
| "anonim giriş açıldı" | signup doğrula → migration uygula → canlı RLS kanıtı (anon insert 401/403) → doküman |
| "Render URL: ..." | `curl /health` + `/api/state` doğrula, DB'de `COMPOUND` satırı var mı bak |
| "secret koydum" | edge `/health` proxy'si Render'ı yansıtıyor mu → `COMPOUND` dakikada ~6 mı (çift yazma yok) → ilk `REPAY_DEBT` satırı (A1 canlı) → TS mantığını fiziksel sil |

## Takılırsan
- **Render "unhealthy"**: health check path `/api/state` olmalı (repoda güncellendi).
- **`supabase_connected: false`**: `SUPABASE_KEY` anon değil **service_role** olacak.
- **Render'a para vermek istemiyorum**: D1'i yapmayız; o zaman A1 + Faz B'yi TS'e port
  etmek gerekir (aynı motoru testsiz ikinci dilde yazmak — önermiyorum).
- **Telefonda simsiyah ekran** (yalnız gri daire, hiç yazı yok): 27 Kasım'da
  `index.html` içine **boot guardası** eklendi — ana JS parçası yüklenmezse artık
  siyah ekran değil, "Gerekli bir dosya yüklenemedi. Bağlantını kontrol edip yenile."
  + **Yenile** düğmesi çıkar (canlıda doğrulandı, `prod_boot_guard.png`).
  Yine siyah ekran görürsen sırayla:
  1. **Yenile**'ye bas; olmazsa sekmeyi kapat-aç (uygulama gibi kuruluysa: görev
     yöneticisinden **zorla durdur** — Android'de aşağı çekip kapat, sonra aç).
  2. Chrome → adres çubuğundaki kilit/ayarlar → **Site ayarları → Verileri temizle**
     (PWA kuruluysa kaldır, sonra "Ana ekrana ekle" ile yeniden kur).
  3. Uçak modu / VPN / DNS değişikliği açıksa kapat (ilk açılış CDN'den JS çeker).
  4. Hâlâ olursa bana **hangi adres** olduğunu yaz (oyun mu, Supabase paneli mi) +
     mümkünse ekran görüntüsü. Oyunun kendisi 27 Kasım'da 393×852 mobil emülasyonda
     hatasız açıldı (konsol/sayfa hatası 0), yani o ekran büyük olasılıkla başka bir
     uygulama/panel ya da o an indirilemeyen JS.

---

## GÜNCEL DURUM (2 Aralık 2026) — Supabase geçişi TAMAM

- Yeni proje: **`vetyuatoejllvzycaqfj`** (`https://vetyuatoejllvzycaqfj.supabase.co`), eu-central-1.
- Anonim giriş **açıldı** (API'den) — kanıt: `POST /auth/v1/signup {}` → 200, `is_anonymous: true`.
- 3 edge function repodan deploy edildi; `tefeci-worker` tick 200 veriyor.
- `pg_cron` 15 sn'lik iş **açık** → oyun şu an TS worker ile dönüyor (D1 köprüsü).
- Vercel + GitHub CI secret'ları yeni projeye çevrildi; canlı site yeni DB'yi okuyor.
- ~~Render'da Python worker'ı açmak~~ → **GEREKMİYOR.** D1 ücretsiz çözüldü: Python motoru
  GitHub Actions'ta 7/24 çalışıyor (`engine.yml`), edge function kilit nedeniyle oyun
  mantığını çalıştırmıyor. Kart/ödeme yok. Kanıt: `docs/D1_TEK_WORKER.md` §0b.
- A2 (`command_ownership`) migration'ı **uygulandı** (canlı RLS kanıtı: `docs/A2_KOMUT_SAHIPLIGI.md` §3).
- D1 **tamam**: motor GitHub Actions'ta, maliyet 0 $.
