# TAO — Gerçek Kullanıcı & Kimlik Sistemi (`AUTH-001` … `AUTH-005`)

> Supabase Auth üzerine kurulu gerçek hesap sistemi. Yeni kimlik sağlayıcısı, ayrı backend veya
> yeni veri hattı **yok**: mevcut `@supabase/supabase-js` istemcisi ve mevcut Frankfurt projesi
> (`fahpgqokdojjxxotfgig`, `eu-central-1`) kullanılır.
>
> Not: `TODO-VIS-021` (LiquidationShow nabız şeridi + MahalleKupası sıralama hareketi) bu iş
> bitene kadar **beklemede**.

---

## Durum tablosu (AUTH-001 sonrası)

| Alan | Önce | AUTH-001 sonrası |
|---|---|---|
| Supabase bağlantısı | Mevcut | Mevcut (aynı proje) |
| Supabase Auth | Entegre değil | **Oturum katmanı bağlı** (`getSession` + tek `onAuthStateChange`) |
| Giriş ekranı | Yok | **Var**: Google (birincil) + e-posta Magic Link (alternatif) |
| Google sağlayıcısı | Kapalı (`external_google_enabled: false`) | Kod hazır; **client id/secret sizin Dashboard girişinizi bekliyor** |
| E-posta sağlayıcısı | Açık, magic link açık | **Çalışır durumda** (ek ayar gerekmiyor) |
| Yönlendirme adresleri | `site_url = localhost:3000`, `allow_list` **boş** | **Production + preview + localhost** olarak yapılandırıldı |
| Oyuna giriş | `HeroGate` yerel `entered` state | Aynı yol + hesap şeridi; **misafir girişi korunuyor** |
| Oyuncu bakiyesi/pozisyonları | `localStorage` | Değişmedi — **AUTH-004** konusu |
| Mahalle Kupası kimliği | Rastgele `client_id` | Değişmedi — AUTH-003/005 sonrası hesaba bağlanacak |
| Kullanıcı profili | Yok | Yok — **AUTH-002** konusu (`profiles` tablosu bilinçli olarak yok) |

---

## `AUTH-001` — Supabase Auth, Google OAuth ve e-posta alternatif girişi ✅ TAMAMLANDI

**Uygulanan dosyalar**

- `src/frontend/utils/authTypes.ts` — ana pakette kalan sözleşme: `AuthIdentity`, `AuthSettings`,
  `identityInitials`, `authProviderLabel`.
- `src/frontend/utils/authSession.ts` — **saf/deterministik** eşleme: `resolveAuthIdentity`,
  `sanitizeAuthRedirect`, `isValidEmail`, `detectAuthCallback`, `parseAuthSettings`.
- `src/frontend/utils/authMessages.ts` — Türkçe hata/başarı metinleri (yalnız tembel chunk'ta).
- `src/frontend/utils/authClient.ts` — Supabase Auth sarmalayıcısı: `getSession`, `observe`,
  `signInWithGoogle`, `sendMagicLink`, `signOut`, `getSettings({ force })`. Hiçbir çağrı throw
  etmez; her yol `AuthResult` döner. Sağlayıcı ayarı 5 dk önbelleklenir, `force: true` önbelleği
  atlar.
- `src/frontend/utils/useAuthSession.ts` — oturum hook'u; istemciyi **tembel** yükler
  (`import("./authClient")`), tek abonelik kurar, unmount'ta bırakır. Polling/interval yok.
  `refreshSettings()` sağlayıcı durumunu `getSettings({ force: true })` ile tazeler; aynı anda
  açılan paneller tek isteği paylaşır.
- `src/frontend/components/AuthGate.tsx` — giriş paneli (Google + magic link + misafir devam).
- `src/frontend/components/HeroAccountStrip.tsx` — HeroGate hesap şeridi (lazy chunk),
  oturum açıksa kimlik + `ÇIKIŞ`, değilse giriş butonları.
- `src/frontend/components/HeroGate.tsx` — hesap şeridini `React.lazy` ile bağlar; **misafir
  girişini kaldırmaz**.
- `src/frontend/components/TerminalHeader.tsx` — sağ üstte `MİSAFİR` / kullanıcı adı göstergesi
  (`data-account-state="guest" | "signed-in"`), tıklayınca giriş ekranına döner ya da çıkış yapar.
- `src/frontend/App.tsx` — `useAuthSession()` entegrasyonu, `handleSignOutAccount`,
  HeroGate/TerminalHeader'a oturum propları.
- `src/frontend/utils/supabase.ts` — `getSupabaseConfig()` (auth ayar probu için URL/anon key).
- `tests/test_auth_001.py` — statik sözleşmeler + deterministik Node testleri + gerçek Chromium E2E.

**Davranış sözleşmeleri (testlerle zorlanıyor)**

1. **Kimlik yalnız gerçek oturumdan türetilir.** `resolveAuthIdentity` Supabase `User` nesnesini
   eşler; oturum yoksa `null`. Anonim (`is_anonymous: true`) kullanıcı **hesap sayılmaz**.
2. **Güvenli yönlendirme.** `emailRedirectTo`/`redirectTo` daima
   `sanitizeAuthRedirect("/", location.origin)` ile üretilir: aynı origin + path korunur,
   `#hash` / `?query` atılır; `javascript:`, `data:`, `//evil.com` ve yabancı origin kök yola düşer.
3. **Sahte başarı yok.** Magic link bildirimi yalnız `result.ok === true` olduğunda gösterilir.
   Mutasyon testiyle doğrulandı: hata yolunda başarı metni basıldığında Chromium testi **kırmızıya
   düşüyor**.
4. **Kapalı sağlayıcı dürüstçe kapalı.** `/auth/v1/settings` probu `external.google = false`
   dönerse Google butonu `disabled` + `data-provider-state="disabled"` olur ve panel
   "Google sağlayıcısı henüz etkin değil" notunu basar. Ayar **bilinmiyorsa** (`null`) buton
   açık kalır — "bilinmiyor" asla "kapalı" sayılmaz.
5. **Misafir yolu bozulmaz.** Giriş ekranı kapatılabilir (`data-testid="auth-close"`), misafir
   devam butonu her durumda erişilebilir; `App` hâlâ `entered` (risk onayı) ile kapıyı tutar.
   Herkese açık piyasa verileri ve mevcut RLS politikaları **değiştirilmedi**.
6. **Bütçe disiplini.** Ağır kimlik kodu ana pakette değil: `HeroAccountStrip` + `AuthGate` ayrı
   chunk. Ana giriş paketi **`70.81 kB` gz (`70,813 B` / `72,000 B`)**.
7. **Kapsam bekçisi.** `profiles` tablosu, RLS sahiplik politikaları ve `localStorage` göçü bu
   commit'te **yok** (AUTH-002/003) — test bunu açıkça kontrol ediyor.

**Doğrulama (yerel):** `npx tsc --noEmit` temiz; `TAO_REQUIRE_RUNTIME_TESTS=1 pytest -q` →
**147 passed, 0 skip** (5 AUTH-001 testi: statik sözleşmeler + 2 deterministik Node +
2 gerçek Chromium E2E); `npm run build` + `node scripts/check_bundle_budget.mjs` → **PASS**
(`70,928 B` / `72,000 B`); `node scripts/visual_audit_smoke.mjs` → **PASS** (Hero masaüstü
`900px ≤ 900px`, ODA 01 mobil grafik `%100`, ODA 04 `1890px ≤ 2600px`, oda geçişleri ≤ 1740 ms).

**Kanıt testi (mutasyon):** `AuthGate` içinde API hatasına rağmen başarı bildirimi basacak şekilde
kasten bozulduğunda Chromium E2E **kırmızıya düştü** (`auth-error` beklenirken timeout); düzeltme
geri alındı. Yani test "hatayı gizleyen" kodu yeşil bırakmıyor.

**Canlı durum (`ff859e9`):** `main` = `arena/9e19e3a2-tao` = `ff859e9`; GitHub Actions
`46690463628` (main) ve `46690466727` (arena) → **success** (17 adım + deploy job, ilk denemede).
Vercel `dpl_21BUtZh9JDcbwwX5FmxDiEisPV9P` → `READY` / `readySubstate: PROMOTED`,
`https://tao-mocha-eight.vercel.app` → HTTP 200. Üretim paketleri:
`HeroAccountStrip-jWX_PCCK.js` (giriş ekranı metinleri) ve `authClient-BaoBTGuv.js`
(`signInWithOAuth` + `provider:"google"`, `emailRedirectTo`, `shouldCreateUser`, tek
`onAuthStateChange`, `is_anonymous` kontrolü, `auth/v1/settings` probu) doğrulandı.

**Canlı sağlayıcı durumu (bugün):** `/auth/v1/settings` → `external.email = true`,
`external.google = false`. Yani şu anda üretimde **Google butonu dürüstçe devre dışı**,
e-posta Magic Link çalışıyor. Aşağıdaki 3 adım tamamlanınca Google butonu kendiliğinden açılır
(kod değişikliği gerekmez): durum uygulama açılışında **ve giriş panelinin her açılışında**
`getSettings({ force: true })` ile sunucudan yeniden okunur (5 dk'lık önbellek atlanır).

### İnceleme düzeltmeleri (2. tur) — bağımsız kod incelemesi bulguları

**Bulgu 1 — "bilinmiyor ⇒ açık" hatası.** `HeroAccountStrip` içinde Google butonu
`settings?.googleEnabled !== false` ile açılıyordu; sağlayıcı probu başarısız olup `null`
döndüğünde buton **açık** kalıyordu. Artık kural tek yönlü:

```ts
// şerit
const googleReady = configured && settings?.googleEnabled === true;
// panel
const googleReady = isConfigured && googleEnabled === true;
```

`false` ya da `null` ⇒ buton kapalı, `data-provider-state` sırasıyla `disabled` / `unknown` ve
açıklama metni ayrı: "Google sağlayıcı durumu doğrulanamadı — buton kapalı tutuldu" /
"Google sağlayıcısı henüz etkin değil". **E-posta yolu bilinçli olarak açık kalır**: Magic Link
sunucuda varsayılan açıktır; kapalıysa API gerçek hatayı döndürür ve panel onu gösterir. Yani
probu düşen bir kullanıcı **çalışan bir giriş yolunu kaybetmez**, ama çalışmayan bir butonla da
karşılaşmaz.

**Bulgu 2 — durum her açılışta tazelenmiyordu.** Hook ayarı yalnız oturum yüklenirken bir kez
okuyordu ve `authClient` 5 dk önbellekliyordu; "her açılışta yeniden okunur" ifadesi kodla
uyuşmuyordu. Artık `HeroAccountStrip.openPanel()` → `onRefreshSettings()` →
`useAuthSession().refreshSettings()` → `getSettings({ force: true })`. Panelde bekleyen Google
butonu, durum tazelenir gelmez kendiliğinden açılır.

**Regresyon testleri (toplam 5 AUTH-001 testi):**

| Test | Ne kanıtlıyor |
|---|---|
| `test_auth001_unknown_provider_is_closed_and_panel_refreshes_settings` | `null` ⇒ şerit ve panelde Google kapalı (`unknown`), e-posta açık, panel açılmıyor; panel açılışı **tam bir** `{ force: true }` isteği yapıyor; sunucu `true` deyince buton açılıyor; `false` deyince mesaj "etkin değil" oluyor |
| `test_auth001_settings_cache_force_bypass` | TTL içinde ağa gidilmiyor, `force` önbelleği atlıyor, force sonucu önbelleğe yazılıyor, ağ hatasında `null` ve force ile toparlanma |

**Mutasyon kanıtı (üç ayrı kırma denemesi, hepsi kırmızıya düştü):** (1) `=== true` → `!== false`
geri alındığında Chromium testi `is_disabled()` adımında düştü; (2) `onRefreshSettings?.()`
çağrısı silindiğinde `refresh_calls() == [{"kind":"open"}]` düştü; (3) `authClient` içinde
`!options?.force` kaldırıldığında Node testi `forced.googleEnabled is True` adımında düştü.

**Visual QA gate notu:** İlk koşu ekran görüntüsü betiğiyle **paralel** çalıştığı için
`FPS/desktop/market` medyanı `19.6 < 20` (SwiftShader, 2 çekirdek) ile kırmızıya düştü. Eşik
değiştirilmedi; gate tek başına yeniden koşturuldu → **PASS** (`market=24.5`, `traders=35.5`,
`fitil=59.3`, `debts=58.5`, `replay=60.1`; Hero masaüstü `900/900`, ODA 01 mobil grafik `%100`).
Sandbox'ta paralel iş yükü FPS kapısını yanıltıyor — QA gate tek başına koşturulmalı.

**Ekran görüntüleri (gerçek Chromium, `qa-artifacts/`):** `auth001_entry_strip.png`,
`auth001_panel_email.png`, `auth001_panel_sent.png`, `auth001_provider_off.png`,
`auth001_panel_provider_note.png`, `auth001_provider_unknown.png`, `auth001_panel_unknown.png`,
`auth001_signed_in.png`, `auth001_panel_mobile.png`
(mobil `390×844`: `scrollWidth = clientWidth = 390`, yatay taşma yok).

---

## Sizin yapmanız gereken: Google OAuth istemcisi (kod dışı, tek seferlik)

Supabase connector'ı Google alanlarını yazamıyor (`external_google_client_id/secret`); ayrıca
istemci sırrı sizin Google Cloud Console'ınızdan gelmeli. Sırasıyla:

1. **Google Cloud Console → APIs & Services → OAuth consent screen**
   - User type: **External**, yayın durumu: Testing (kendi hesabınızla test için yeterli).
   - App name: `TAO — Yeraltı Kahvehanesi`, destek e-postası: kendi adresiniz.
   - Scopes: `.../auth/userinfo.email`, `.../auth/userinfo.profile`, `openid`.
   - Test users: giriş yapacak Google hesaplarını ekleyin (Testing modunda zorunlu).
2. **Credentials → Create credentials → OAuth client ID → Web application**
   - **Authorized JavaScript origins:**
     - `https://tao-mocha-eight.vercel.app`
     - `http://localhost:5173`
   - **Authorized redirect URIs (TEK satır, Supabase callback):**
     - `https://fahpgqokdojjxxotfgig.supabase.co/auth/v1/callback`
   - Aldığınız **Client ID** ve **Client Secret**'ı kopyalayın.
3. **Supabase Dashboard → Authentication → Sign In / Providers → Google**
   - Enable: **açık**, Client ID + Client Secret: yapıştırın, **Save**.
4. Doğrulama: `https://tao-mocha-eight.vercel.app` → giriş ekranında Google butonu artık etkin
   olmalı; ilk girişten sonra `auth.users` tablosunda satır oluşur.

> URL Configuration tarafı **hazır**: `site_url = https://tao-mocha-eight.vercel.app`,
> `uri_allow_list = https://tao-mocha-eight.vercel.app, /…/**, https://tao-*-ahmetbysoy1s-projects.vercel.app/**,
> http://localhost:5173/**, http://localhost:4173/**, http://127.0.0.1:5173/**`.

**Bilinen sınır (AUTH-005'te ele alınacak):** Supabase'in varsayılan e-posta gönderimi saatte
**2** istek (`rate_limit_email_sent = 2`). Gerçek trafik için custom SMTP (Resend/Postmark)
bağlanmalı; aksi halde magic link "birkaç dakika sonra tekrar dene" mesajıyla sınırlanır.

---

## Sıradaki adımlar

### `AUTH-002` — Kullanıcı profili ve hesap oluşturma
- `public.profiles` tablosu: `id uuid primary key references auth.users(id) on delete cascade`,
  `nickname`, `avatar_id`, `created_at`, `updated_at`.
- `handle_new_user()` trigger'ı ile ilk girişte otomatik satır (Google adı → nickname).
- RLS: `select/update` yalnız `auth.uid() = id`; başka kullanıcı profili okunamaz.
- `PlayerSeatDesk`'teki takma ad/avatar alanları profile bağlanır.

### `AUTH-003` — Yerel oyuncu verisinin hesaba taşınması
- İlk girişte `localStorage`'daki `tao_player_seat_v1` **tek seferlik** öneri olarak gösterilir:
  "Bu cihazda $1.000 bakiye ve 2 açık pozisyon var — hesabına taşınsın mı?"
- **E-posta eşleşmesiyle otomatik birleştirme YOK**; kullanıcı onayı olmadan hiçbir veri taşınmaz.
- Taşıma sonrası yerel kayıt `migrated: true` damgası alır (tekrar taşınmaz).

### `AUTH-004` — Bulutta ilerleme + cihazlar arası senkron
- `player_progress` / `player_positions` tabloları (RLS sahibe kilitli), yazma yolu tek
  RPC/`upsert` üzerinden; mevcut `pushCommand` olay hattına dokunulmaz.
- Çakışma kuralı: sunucu `updated_at` kazanır, istemci yerel kuyruğu bir kez gönderir.

### `AUTH-005` — RLS sahiplik kuralları, oturum yenileme, çıkış
- Mevcut "anonim okuma" politikaları korunur (piyasa verisi herkese açık kalır).
- Kullanıcıya özel tablolarda `auth.uid()` sahiplik testleri (`pytest` + gerçek API çağrısı).
- Refresh token rotasyonu + `oturum süresi` politikası, çıkışta istemci durumunun sıfırlanması.
- Custom SMTP (e-posta limiti) ve "tek oturum" politikası kararı.
