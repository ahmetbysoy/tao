-- FAZ C1.1 — Tefeci sermayesi + itibar defteri.
--
-- Neden ayrı tablo?
--   Oyuncunun (tefecinin) ekonomik kimliği profil tablosuna karışmasın: sermaye,
--   itibar ve kümülatif muhasebe alanları oyun döngüsünün kendi sözleşmesi.
--
-- Sahiplik modeli:
--   * `user_id` dolu  → o oyuncunun şahsi defteri (RLS: yalnız sahibi görür/yazar)
--   * `user_id` NULL  → "Tefeci Reis" ev defteri (motorun service-role erişimi)
--   Anon rolüne HİÇBİR politika verilmez → A2'deki "anon komut 403" garantisi korunur.

create table if not exists public.tefeci_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  capital double precision not null default 10000,
  reputation double precision not null default 50,
  total_lent double precision not null default 0,
  total_collected double precision not null default 0,
  default_loss double precision not null default 0,
  updated_at timestamptz not null default now()
);

-- Bir kullanıcının tek defteri olur (NULL = ev defteri, birden fazla olabilir).
create unique index if not exists tefeci_ledger_user_uidx
  on public.tefeci_ledger (user_id)
  where user_id is not null;

alter table public.tefeci_ledger enable row level security;

drop policy if exists tefeci_ledger_select_own on public.tefeci_ledger;
create policy tefeci_ledger_select_own
  on public.tefeci_ledger
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists tefeci_ledger_insert_own on public.tefeci_ledger;
create policy tefeci_ledger_insert_own
  on public.tefeci_ledger
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists tefeci_ledger_update_own on public.tefeci_ledger;
create policy tefeci_ledger_update_own
  on public.tefeci_ledger
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- updated_at otomatik
create or replace function public.touch_tefeci_ledger()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists tefeci_ledger_touch on public.tefeci_ledger;
create trigger tefeci_ledger_touch
  before update on public.tefeci_ledger
  for each row execute function public.touch_tefeci_ledger();
