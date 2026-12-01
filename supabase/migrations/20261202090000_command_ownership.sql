-- A2 — Komut sahipliği (S1: Supabase anonim oturum)
--
-- Amaç: oyuncu komutları (DOUBLE_INTEREST, SEND_ENFORCER, COLLECT_DEBT, ISSUE_DEBT,
-- FORCE_CLOSE) artık kimliksiz atılamaz. Her komut, gönderenin `auth.uid()`'i ile
-- eşleşen bir `events.user_id` taşımak zorunda. Misafir oyuncu da `signInAnonymously()`
-- ile GERÇEK bir uid alır (anonim oturum), böylece misafir akışı bozulmaz.
--
-- Korunumlar (raporun K1–K4 maddeleri):
--   K1  Eski `user_id is null` satırları okunabilir kalır → select politikası açık kalır.
--   K2  Sistem olaylarını worker SERVICE_ROLE anahtarıyla yazar; service-role RLS'i
--       bypass eder. Yine de açık bir policy bırakılır (kendini belgeleyen güvence).
--   K3  Anonim oturum başarısız olursa oyun kilitlenmez → istemci tarafı yerel kuyruk
--       (`commandIdentity.ts`); bu dosya yalnız DB sözleşmesini tanımlar.
--   K4  Anonim kullanıcı birikimi AUTH-005'in konusu (is_anonymous + 30 gün temizliği).

-- 1) Sahiplik kolonu --------------------------------------------------------
alter table public.events
  add column if not exists user_id uuid references auth.users(id) on delete set null;

create index if not exists events_user_id_idx on public.events (user_id);

-- 2) K1 — okuma geniş kalır (eski null satırlar dahil) ----------------------
drop policy if exists public_read_events on public.events;
create policy public_read_events on public.events
  for select to anon, authenticated using (true);

-- 3) Kimliksiz insert yolu kapanır -----------------------------------------
drop policy if exists public_insert_commands on public.events;

drop policy if exists authenticated_insert_commands on public.events;
create policy authenticated_insert_commands on public.events
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and type in (
      'DOUBLE_INTEREST',
      'SEND_ENFORCER',
      'COLLECT_DEBT',
      'ISSUE_DEBT',
      'FORCE_CLOSE'
    )
  );

-- 4) K2 — sistem olayları (service_role) -----------------------------------
drop policy if exists system_events_insert on public.events;
create policy system_events_insert on public.events
  for insert to service_role with check (true);
