# TAO — Gerçek Kullanıcı & Kimlik Sistemi (`AUTH-001` … `AUTH-005`)

> Supabase Auth üzerine kurulu gerçek hesap sistemi. Yeni kimlik sağlayıcısı, ayrı backend veya
> yeni veri hattı **yok**: mevcut `@supabase/supabase-js` istemcisi ve mevcut Frankfurt projesi
> (`vetyuatoejllvzycaqfj`, `eu-central-1`) kullanılır.
> **Not (3 Ara 2026):** metinde geçen `fahpgqokdojjxxotfgig` eski projedir (kapandı);
> tarihsel kayıt olarak duruyor. Güncel ref: `docs/OPERASYON.md` §3.
>
> Not: `TODO-VIS-021` (LiquidationShow nabız şeridi + MahalleKupası sıralama hareketi) bu iş
> bitene kadar **beklemede**.

---

## Durum tablosu (AUTH-002 sonrası)

| Alan | Önce | Şimdi |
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
| Kullanıcı profili | Yok | **Var**: `public.profiles` (takma ad + avatar), kayıt anında trigger ile otomatik oluşur, kart üzerinden düzenlenebilir |
| Profil güvenliği | — | RLS açık: herkes okur (yalnız id/takma ad/avatar), **yalnız sahibi yazar**, anon yazamaz |
| Yerel oyuncu verisi göçü | — | Hâlâ yok — **AUTH-003** konusu |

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

---

## `AUTH-002` — Kullanıcı profili ve hesap oluşturma ✅ TAMAMLANDI

**Canlı veritabanı:** `create_migration` ile `auth002_profiles` migration'ı projeye **uygulandı**
(o günkü `fahpgqokdojjxxotfgig`, bugün `vetyuatoejllvzycaqfj`). `supabase/schema.sql` aynı içerikle güncellendi, yani depo ile canlı
şema aynı.

**Şema (canlıda doğrulandı):**

```sql
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null, avatar_url text, provider text not null default 'email',
  locale text not null default 'tr', created_at/updated_at timestamptz,
  check (char_length(btrim(nickname)) between 2 and 20),   -- 3 check kısıtı
  check (nickname !~ '[[:cntrl:]]'),
  check (avatar_url is null or avatar_url ~ '^https://')
);
```

- **RLS açık**, 3 politika: `profiles_public_read` (SELECT, anon+authenticated),
  `profiles_self_insert` / `profiles_self_update` (`auth.uid() = id`). **DELETE politikası yok**
  (hesap silme AUTH-005).
- `handle_new_profile()` — `SECURITY DEFINER`, `search_path` sabit; `auth.users` INSERT'ünde
  profil açar: `full_name` → `name` → `user_name` → e-posta yerel kısmı → `'oyuncu'`, boşluklar
  sadeleştirilir, 20 karaktere kırpılır, `https://` olmayan avatar atılır, `on conflict do nothing`.
- **Anonim (misafir) Supabase oturumları profil üretmez** (`is_anonymous` kontrolü).
- `profiles_touch_updated_at` — UPDATE'te `updated_at` tazelenir.
- `profiles` **e-posta tutmaz**: PII `auth.users`'ta kalır; profil yalnız takma ad + avatar taşır.

**İstemci katmanı (hepsi tembel chunk'ta):**

- `utils/profileLogic.ts` — saf: `normalizeProfileNickname` (boşluk sadeleştirme, **kod noktası**
  bazında 20 kırpma, kontrol karakteri reddi, min 2), `parseProfileRow`, `describeProfileFailure`.
- `utils/profileClient.ts` — `getProfile` / `saveNickname`; hiçbir çağrı throw etmez, yazma
  yalnız `.eq("id", userId)`.
- `utils/usePlayerProfile.ts` — istemciyi `import("./profileClient")` ile **tembel** yükler,
  kimlik değişince okur (polling yok), profil yoksa yerel takma ada düşer ve bunu **söyler**.
- `HeroAccountStrip` — kart artık profilden gelen takma adı gösterir (`profile-nickname`),
  `profile-edit-btn` ile satır içi düzenleyici açılır (`profile-editor`, `profile-nickname-input`,
  `profile-save-btn`, `profile-cancel-btn`, `profile-error`); profil yoksa `profile-fallback-chip`
  ("Yerel ad") ve `data-profile-source="local"`.

**Kararlar (itiraz edilebilir):**

1. **Takma ad global olarak benzersiz değil.** Üç "Selo" olabilir; kimlik `auth.users.id`.
   Benzersizlik istenirse ayrı iş (case-insensitive unique index + müsaitlik kontrolü).
2. `profiles` **herkese açık okunur**. Yalnız id + takma ad + avatar; e-posta yok. Mahalle Kupası
   sıralaması ve masa isimleri için gerekli. Gerekirse AUTH-005'te `select` politikası
   daraltılabilir.
3. Kayıt **trigger ile** yapılır, istemci "profil oluştur" çağrısı yapmaz: OAuth dönüşünde ağ
   kopması olsa bile profil kaydı garanti.

**Canlı doğrulama (gerçek proje, gerçek REST):**

| Deney | Sonuç |
|---|---|
| Şema kontrolü (SQL) | 7 sütun, `rls_acik = true`, 3 politika (`SELECT/INSERT/UPDATE`), `on_auth_user_created` + `profiles_touch_updated_at` tetikleyicileri, `security_definer = true`, 3 check, 0 satır |
| Trigger testi #1 | `full_name = "   Selo    Roket   "` → profil `nickname = "Selo Roket"`, `provider = "google"` |
| Trigger testi #2 | 38 karakterlik ad → `"Abdülkadir Çok Uzun"` (19 kod noktası; DB ve istemci aynı sonucu veriyor) |
| Kısıt testi | 1 karaktere UPDATE denemesi → `ERROR 23514` (DB reddetti) |
| Cascade | Test kullanıcıları silindi → `profiles` 0 satır; **`traders` 5 satır, dokunulmadı** |
| Anon SELECT (`/rest/v1/profiles`) | `HTTP 200`, `[]` |
| Anon INSERT | `HTTP 401`, `code 42501` "new row violates row-level security policy" |
| Anon PATCH | `HTTP 200` **boş gövde** — yazma yok |

**Bu deney gerçek bir hata yakaladı:** politikası olmayan UPDATE PostgREST'te `200 + []` döner,
yani **hata yok ama yazma da yok**. İstemci ilk sürümde bunu başarı sayıyordu. Artık dönen satır
doğrulanıyor; satır gelmezse dürüst hata gösteriliyor:
`"Profil kaydedilmedi — bu oturum için yazma izni yok…"`.

**Testler (toplam 152, 0 skip):** `tests/test_auth_002.py` 4 test — statik sözleşmeler
(tablo/RLS/trigger/kapsam bekçisi: `traders`… tablolarına `user_id` eklenmedi, `localStorage`
göçü yok), deterministik Node (normalizasyon matrisi, satır ayrıştırma, hata metinleri),
istemci davranışı (sessiz engellenen yazma = başarı değil, geçersiz ad ağa gitmez, okuma
fırlatmaz), gerçek Chromium (profil takma adının yerel adı ezmesi, geçersiz → API'ye gitmez,
geçerli → **tam bir** yazma + kart güncellemesi, sunucu reddi → editör açık kalır ve sahte başarı
yok, profil yok → yerel ada düşer + çip, mobil 390×844 yatay taşma yok).

**Mutasyon kanıtı (4 kırma, hepsi kırmızıya düştü):** sessiz engellenen yazmayı başarı sayma;
takma adı doğrulamadan gönderme; kartı yerel addan besleme; şemadaki 20 karakter kısıtını silme.

**Ölçümler:** ana paket `70,928 B / 72,000 B` gzip (profil kodu ana pakette değil);
Hero ilk yük `248.34 kB` gzip / 8 chunk (AUTH-002 öncesi `245.38 kB` / 7 chunk — **+2.96 kB**
lazy şerit içinde, gerçek maliyet); Visual QA gate **PASS** (Hero masaüstü `900/900`,
ODA 01 mobil grafik `%100`).

**Ekran görüntüleri:** `qa-artifacts/auth002_profile_card.png`, `auth002_profile_editor_error.png`,
`auth002_profile_fallback.png`, `auth002_profile_mobile.png`.

### İnceleme düzeltmeleri (2. tur)

**Bulgu 1 — sütun yetkileri.** Tablo düzeyi `grant select … to anon, authenticated` verilmişti;
RLS satırı sınırlar, **sütunu sınırlamaz**, yani `provider`, `locale`, `created_at`, `updated_at`
de anonim okunabiliyordu. "Yalnız id/takma ad/avatar herkese açık" iddiası SQL ile uyuşmuyordu.

- Yeni migration `auth002_profiles_column_grants`: `revoke all` + sütun düzeyi grant'lar
  (`select (id, nickname, avatar_url)` herkese; `insert (id, nickname, avatar_url)` ve
  `update (nickname, avatar_url)` yalnız authenticated).
- İstemci buna hizalandı: `PROFILE_SELECT_COLUMNS = "id, nickname, avatar_url"`;
  `PlayerProfile` artık `provider`/`updatedAt` **taşımıyor** (sağlayıcı bilgisi zaten oturumdan
  geliyor). Bu sütunlar sunucuda kalır, istemciye kapalıdır.
- **Canlı doğrulama (anon anahtarıyla gerçek REST):** `select=id,nickname,avatar_url` → `200 []`;
  `select=provider`, `select=updated_at`, `select=locale`, `select=*` → hepsi
  `401 / 42501 permission denied`. Yani iddia artık ölçülebilir biçimde doğru.

**Bulgu 2 — migration izlenebilirliği.** Değişiklik yalnız canlıya uygulanmış ve `schema.sql`'e
yazılmıştı; `supabase/migrations/` altında sürümlenmiş dosya yoktu. Eklendi:

- `supabase/migrations/20261201190000_auth002_profiles.sql` (tablo, RLS, politikalar, trigger'lar)
- `supabase/migrations/20261201210000_auth002_profiles_column_grants.sql` (sütun yetkileri)
- Yeni test `test_auth002_migrations_are_versioned_and_match_schema`: dosyalar var mı, adları
  zaman damgalı mı, kritik DDL/grant satırları migration **ve** `schema.sql` içinde aynı mı,
  tekrar çalıştırılabilir mi (`if not exists` / `create or replace` / `drop policy if exists`).
- Mutasyon: tablo düzeyi grant geri geldiğinde, istemci fazla sütun istediğinde ve migration
  dosyası silindiğinde ilgili testler kırmızıya düştü.

**AUTH-001 kapsam bekçisi yeniden yazıldı:** eskiden "`profiles` hiç geçmesin" diyordu; artık
"auth katmanı (`authSession`/`authClient`/`AuthGate`/`useAuthSession`) profil tablosunu bilmez,
profil yalnız kendi katmanında yaşar" diyor. AUTH-003/004 tabloları için bekçi korundu.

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

### `AUTH-002` — Kullanıcı profili ve hesap oluşturma ✅ TAMAMLANDI
Uygulanan hâli yukarıdaki AUTH-002 bölümünde. Planlanandan iki sapma:
- Plan `select/update` yalnız `auth.uid() = id` diyordu; **SELECT herkese açık** yapıldı
  (yalnız id/takma ad/avatar) çünkü Mahalle Kupası sıralaması takma adları listeleyecek.
- `avatar_id` yerine `avatar_url` + `provider` + `locale` kullanıldı (Google avatarı URL olarak
  geliyor, ayrı storage bucket bu adımın kapsamı değil).
- `PlayerSeatDesk` bağlantısı AUTH-003'te yapılır: şu an takma ad profilde, masa verisi hâlâ
  yerelde.

### `AUTH-003` — Yerel oyuncu verisinin hesaba taşınması ⏳ VERİ MODELİ ONAYI BEKLİYOR
Hedef şema, RPC sözleşmesi, idempotency kuralı ve açık kararlar:
**[`docs/AUTH_003_DATA_MODEL.md`](./AUTH_003_DATA_MODEL.md)**. Kod yazılmadan önce onay gerekiyor.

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
