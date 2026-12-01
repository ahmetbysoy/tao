# AUTH-003 — Yerel oyuncu verisinin hesaba taşınması: HEDEF VERİ MODELİ

> Durum: **ONAYLANDI (2026-12-01).** Veri modeli kilitlendi; dört açık karar da öneri yönünde
> verildi. Uygulama bu dosyaya göre yapılacak. Kod henüz yazılmadı.

## 1. Neden ayrı bir model gerekiyor

Bugün 6. koltuk verisi cihazda tek anahtarda duruyor (`tao_player_seat_v1`):

```ts
interface PlayerSeatState {
  seated: boolean;
  nickname: string;
  avatarId: PlayerAvatarId;
  balance: number;        // USDT, kurgusal
  realizedPnl: number;
  wins: number;
  losses: number;
  liquidations: number;
  positions: PlayerSeatPosition[];   // symbol, side, leverage, marginUsdt,
                                     // entryPrice, liquidationPrice, openedAtMs
}
```

Bu **kişisel oyun durumu**dır. `traders` / `positions` / `debts` / `events` / `equity_snapshots`
ise **ortak dünya verisi**dir (5 AI tüccarın simülasyonu, herkese açık okunur, her istemcinin
gördüğü aynı gerçek). İkisi aynı tabloya yazılamaz: aksi hâlde bir kullanıcının bakiyesi ortak
piyasa görüntüsünü değiştirir ve "herkes aynı dünyayı görüyor" garantisi bozulur.

**Değişmez kural (AUTH-003'ün kabul şartı):** hiçbir AUTH-003 sorgusu ortak simülasyon
tablolarına `insert`/`update`/`delete` yapmaz. Test bunu ayrıca bekçiler.

## 2. Önerilen şema (2 tablo + 1 RPC)

### 2.1 `public.player_accounts` — kullanıcı başına tek satır

```sql
create table public.player_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  balance double precision not null default 1000 check (balance >= 0),
  realized_pnl double precision not null default 0,
  wins integer not null default 0 check (wins >= 0),
  losses integer not null default 0 check (losses >= 0),
  liquidations integer not null default 0 check (liquidations >= 0),
  seat_avatar text not null default 'player_baron'
    check (seat_avatar in ('player_baron','player_sniper','player_kabadayi','player_kahin')),
  -- göç (migration) muhasebesi
  migrated_at timestamptz,
  migrated_from text,            -- 'device' | null
  migration_revision integer not null default 0,
  -- ileride AUTH-004 için iyimser kilitleme
  revision integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
```

- **PK = `user_id`** ⇒ bir kullanıcının tek "cüzdanı" var; çoklu satır mümkün değil.
- Takma ad burada **tutulmaz**: tek kaynak `profiles.nickname` (AUTH-002). İki yerde isim
  tutmak, birinin bayatlaması demektir.

### 2.2 `public.player_positions` — açık pozisyonlar

```sql
create table public.player_positions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.player_accounts (user_id) on delete cascade,
  client_position_id text not null,   -- cihazdaki pos.id (idempotency anahtarı)
  symbol text not null check (symbol in ('BTCUSDT','ETHUSDT','SOLUSDT')),
  side text not null check (side in ('LONG','SHORT')),
  leverage integer not null check (leverage between 1 and 125),
  margin_usdt double precision not null check (margin_usdt > 0),
  entry_price double precision not null check (entry_price > 0),
  liquidation_price double precision not null check (liquidation_price > 0),
  opened_at_ms bigint not null check (opened_at_ms > 0),
  created_at timestamptz not null default now(),
  unique (user_id, client_position_id)
);
```

`unique (user_id, client_position_id)` ⇒ aynı cihaz pozisyonu iki kez taşınamaz.

### 2.3 RPC: `public.migrate_local_seat(payload jsonb)` — sunucu tarafı, idempotent

Tek giriş noktası. `SECURITY DEFINER`, `search_path` sabit, `auth.uid()` zorunlu.

```
davranış:
  1. uid := auth.uid();  uid null ise  → {status: 'unauthenticated'}
  2. payload doğrula (şema + aralıklar) → hatalıysa {status: 'invalid', reason: ...}
  3. uid için player_accounts satırı FOR UPDATE ile kilitle
       - yoksa oluştur (balance = 1000 başlangıç)
  4. migration_revision = 0 ve migrated_at is null mu?
       - HAYIR → {status: 'already_migrated', balance: <mevcut>}     ← ikinci taşıma YOK
  5. tek transaction içinde: bakiye/PnL/sayımlar payload'dan yazılır,
     pozisyonlar (user_id, client_position_id) ile upsert edilir,
     migrated_at = now(), migrated_from = 'device', migration_revision = 1
  6. {status: 'migrated', balance, positions: n}
```

Idempotency **sunucuda**: `migrated_at is not null` ise ikinci çağrı veriyi değiştirmez, mevcut
durumu döndürür. İstemcideki `migrated: true` yalnızca "kullanıcıya tekrar sorma" bayrağıdır,
gerçeğin kaynağı değildir. Aynı payload iki kez gelse bile sonuç aynı: `already_migrated`.

### 2.4 RLS

| Tablo | Select | Insert/Update/Delete |
|---|---|---|
| `player_accounts` | yalnız `auth.uid() = user_id` | **yalnız RPC** (istemciye `insert`/`update` yetkisi verilmez) |
| `player_positions` | yalnız `auth.uid() = user_id` | **yalnız RPC** |

Sütun yetkileri AUTH-002'deki dersle aynı mantıkta: `grant select (…)` ile açıkça sayılır,
tablo düzeyi `grant select` **verilmez**.

## 3. Akış (kullanıcı ne görür)

1. Misafir oynar → veri `tao_player_seat_v1` içinde kalır (bugünkü davranış, hiçbir şey bozulmaz).
2. Giriş yapar → kart/panel tek seferlik teklif gösterir:

   > **Bu cihazda bir koltuk var** — ₺1.000 bakiye, 2 açık pozisyon.
   > [Hesabıma taşı] [Bu cihazda kalsın]

3. "Taşı" → `migrate_local_seat(payload)` → `migrated` ⇒ yerel kayda `migrated: true` damgası,
   kart bundan sonra buluttaki bakiyeyi gösterir.
4. "Kalsın" → hiçbir şey yazılmaz; teklif bir daha **aynı cihaz için** çıkmaz (`dismissed` damgası).
5. Zaten taşınmışsa RPC `already_migrated` döner ve arayüz "bu hesap zaten taşınmış" der —
   sessizce üzerine yazmaz.
6. **E-posta eşleşmesiyle otomatik birleştirme yok**; kullanıcı onayı olmadan tek bayt taşınmaz.

## 4. Kararlar — ONAYLANDI (2026-12-01)

| # | Soru | Karar |
|---|---|---|
| K1 | Hesapta veri varken yeni cihazdan taşıma | **Hesap kazanır.** Cihaz verisi taşınmaz; RPC `already_has_progress` döner, arayüz "bu hesapta ilerleme zaten var, bu cihazdaki veri taşınmadı" der. Sessizce ezme yok. |
| K2 | Taşıma sonrası cihaz kaydı | **Silinmez**, `migrated: true` + `migratedToUserId` damgalanır (geri izleme/kanıt). |
| K3 | Aynı hesap, ikinci cihaz | **Reddedilir** (`already_migrated`); o cihazın verisi **yerelde kalır** ve misafir gibi kullanılmaya devam eder. Veri kaybı yok, çift kazanç yok. |
| K4 | Bakiye tipi | **`double precision`** (mevcut istemci matematiğiyle birebir). |
| K5 | AUTH-004 tabloları | **Aynı tablolar** (`player_accounts` + `player_positions`). AUTH-004 yalnız yazma yolu ve cihazlar arası senkron ekler; ayrı `player_progress` tablosu **yok**. |

Bu kararların testlere yansıması:

- K1 → `already_has_progress` senaryosu: cihaz payload'ı gönderilir, hesap satırı **değişmez**
  (bakiye/pozisyon/checksum aynı), dönen durum `already_has_progress`.
- K3 → aynı payload ikinci kez: `already_migrated`; iki farklı payload: ikincisi
  `already_migrated`, veri ezilmez; cihazdaki yerel kayıt **okunabilir kalır**.
- K2 → `migrated: true` damgası yazılır ama `localStorage` kaydı silinmez.
- K5 → şemada `player_progress` adlı tablo **yok**; test bunu bekçiler.

## 5. Kabul kriterleri (AUTH-003 için yazılacak testler)

1. RPC onaysız çağrı başarısız (`unauthenticated`), hiçbir satır yazılmaz.
2. İlk çağrı: bakiye/PnL/sayımlar/pozisyonlar birebir taşınır; `migrated_at` dolu.
3. **Aynı payload iki kez** → ikinci çağrı `already_migrated`, satırlar değişmez (idempotent).
4. Farklı payload ikinci kez → yine `already_migrated`, veri **ezilmez**.
5. Geçersiz payload (negatif bakiye, bilinmeyen sembol, leverage 0) → `invalid`, satır yok.
6. Başka kullanıcının `player_accounts`/`player_positions` satırı okunamaz (RLS).
7. Ortak simülasyon tablolarında **tek satır bile değişmez** (önce/sonra sayım + checksum).
8. Kullanıcı "kalsın" derse: hiçbir RPC çağrısı olmaz, teklif aynı cihazda tekrar çıkmaz.
9. Misafir akışı: giriş yapılmadan hiçbir şey değişmez, oyun bugünkü gibi çalışır.

## 6. Kapsam dışı (bilinçli)

- Cihazlar arası canlı senkron → **AUTH-004**.
- Mahalle Kupası `client_id`'nin hesaba bağlanması → AUTH-005.
- Hesap silme / veri ihracı → AUTH-005.
- Ortak tabloların kullanıcıya bağlanması → **hiçbir aşamada**.
