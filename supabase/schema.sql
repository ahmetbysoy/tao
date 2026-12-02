-- TEFECİ Faz 2 PostgreSQL Schema for Supabase (Frankfurt / eu-central-1)

create table if not exists public.traders (
  id text primary key,
  nickname text not null,
  archetype text not null default '',
  balance double precision not null default 1000,
  initial_balance double precision not null default 1000,
  realized_pnl double precision not null default 0,
  mood text not null default 'focused',
  fear_trades_remaining integer not null default 0,
  max_leverage integer not null default 20,
  win_count integer not null default 0,
  loss_count integer not null default 0,
  liquidation_count integer not null default 0,
  last_signal text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.debts (
  id text primary key,
  trader_id text not null,
  principal double precision not null,
  initial_principal double precision not null default 1000,
  interest_rate double precision not null,
  compounding_period_s integer not null default 300,
  due_date_ms bigint not null,
  status text not null default 'aktif',
  total_repaid double precision not null default 0,
  enforcer_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.positions (
  id text primary key,
  trader_id text not null,
  symbol text not null,
  side text not null,
  leverage integer not null,
  entry_price double precision not null,
  exit_price double precision,
  qty double precision not null,
  isolated_margin double precision not null,
  liquidation_price double precision not null,
  stop_loss double precision,
  take_profit double precision,
  entry_fee double precision not null default 0,
  funding_paid double precision not null default 0,
  pnl double precision not null default 0,
  status text not null default 'open',
  reason_entry text not null default '',
  log_reason text not null default '',
  mood text not null default 'focused',
  opened_at_ms bigint not null default 0,
  closed_at_ms bigint,
  created_at timestamptz not null default now()
);

create table if not exists public.events (
  id bigint generated always as identity primary key,
  type text not null,
  trader_id text,
  -- A2: komut sahibi. Eski satırlarda null kalabilir (K1).
  user_id uuid references auth.users(id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  message text not null,
  processed boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists events_user_id_idx on public.events (user_id);

create table if not exists public.equity_snapshots (
  id bigint generated always as identity primary key,
  ts_ms bigint not null,
  tefeci_profit double precision not null default 0,
  total_debt_owed double precision not null default 0,
  total_trader_equity double precision not null default 0,
  total_unrealized_pnl double precision not null default 0,
  btc_price double precision not null default 0,
  eth_price double precision not null default 0,
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_positions_status on public.positions (status);
create index if not exists idx_positions_trader on public.positions (trader_id);
create index if not exists idx_debts_trader on public.debts (trader_id);
create index if not exists idx_events_processed on public.events (processed, id);
create index if not exists idx_equity_snapshots_ts on public.equity_snapshots (ts_ms desc);

-- Row Level Security
alter table public.traders enable row level security;
alter table public.debts enable row level security;
alter table public.positions enable row level security;
alter table public.events enable row level security;
alter table public.equity_snapshots enable row level security;

create policy "public_read_traders" on public.traders for select to anon, authenticated using (true);
create policy "public_read_debts" on public.debts for select to anon, authenticated using (true);
create policy "public_read_positions" on public.positions for select to anon, authenticated using (true);
create policy "public_read_events" on public.events for select to anon, authenticated using (true);
create policy "public_read_equity_snapshots" on public.equity_snapshots for select to anon, authenticated using (true);

-- A2 (S1): kimliksiz komut yok. Misafir de anonim oturumla gerçek uid taşır.
create policy "authenticated_insert_commands" on public.events
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and type in (
      'DOUBLE_INTEREST',
      'SEND_ENFORCER',
      'COLLECT_DEBT',
      'ISSUE_DEBT',
      'FORCE_CLOSE',
      -- FAZ C2.1: maliyetli ekonomik kararlar
      'RESTRUCTURE',
      'SEIZE_COLLATERAL',
      'RESELL_DEBT',
      'FORGIVE',
      'COACH_LIMIT',
      'AUDIT_STRATEGY',
      -- T-ILH-06: pazarlık girişi (python-only komut; çıktı olayları motor yazar)
      'NEGOTIATE_LOAN'
    )
  );

-- FAZ A4.1: anlik komut tetigi (pg_net). Sir'lar Vault'ta: tefeci_edge_url / tefeci_edge_anon_key.
create or replace function public.dispatch_tefeci_command()
returns trigger
language plpgsql
security definer
set search_path = public, net, vault
as $$
declare
  edge_url text;
  edge_key text;
begin
  select decrypted_secret into edge_url
    from vault.decrypted_secrets where name = 'tefeci_edge_url' limit 1;
  select decrypted_secret into edge_key
    from vault.decrypted_secrets where name = 'tefeci_edge_anon_key' limit 1;
  if edge_url is null or edge_key is null then
    raise warning 'dispatch_tefeci_command: Vault sirlari eksik — anlik tetik atlandi';
    return new;
  end if;
  perform net.http_post(
    url := edge_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', edge_key,
      'Authorization', 'Bearer ' || edge_key,
      'x-tao-dispatch', 'command'
    ),
    body := jsonb_build_object('mode', 'command', 'event_id', new.id, 'type', new.type),
    timeout_milliseconds := 5000
  );
  return new;
end;
$$;

drop trigger if exists tefeci_dispatch_command_on_insert on public.events;
create trigger tefeci_dispatch_command_on_insert
  after insert on public.events
  for each row
  when (
    new.processed = false
    and new.type in ('DOUBLE_INTEREST', 'SEND_ENFORCER', 'COLLECT_DEBT', 'ISSUE_DEBT', 'FORCE_CLOSE')
  )
  execute function public.dispatch_tefeci_command();

revoke all on function public.dispatch_tefeci_command() from public, anon, authenticated;

-- Eski/elle kalmış çift tetik artık yaratılmamalı (bkz. 20261203097000).
drop trigger if exists trg_dispatch_tefeci_command on public.events;

-- FAZ C3.1-C3.2: tefeci ligi — ROE bazli dar, salt okunur gorunum.
alter table public.weekly_league_entries
  add column if not exists tefeci_roe double precision not null default 0,
  add column if not exists tefeci_capital double precision not null default 0;

create or replace view public.tefeci_league
with (security_invoker = off) as
select
  l.user_id,
  coalesce(
    nullif(btrim(p.nickname), ''),
    'Misafir ' || upper(substr(l.user_id::text, 1, 4))
  ) as nickname,
  p.avatar_url,
  l.capital,
  l.reputation,
  case
    when l.capital > 0
      then round((((l.total_collected - l.default_loss) / l.capital) * 100)::numeric, 2)
    else 0
  end as roe,
  l.updated_at
from public.tefeci_ledger l
left join public.profiles p on p.id = l.user_id
where l.user_id is not null;

revoke all on public.tefeci_league from public;
grant select on public.tefeci_league to anon, authenticated;

-- FAZ C1.1: tefeci sermayesi + itibar defteri (migration 20261203090000).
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
-- NOT: kısmi index olmamalı — PostgREST `on_conflict=user_id` çıkarımı kısmi
-- index'i kabul etmez (canlı 42P10 hatası, migration 20261203095000).
create unique index if not exists tefeci_ledger_user_uidx
  on public.tefeci_ledger (user_id);

alter table public.tefeci_ledger enable row level security;

create policy "tefeci_ledger_select_own" on public.tefeci_ledger
  for select to authenticated using (auth.uid() = user_id);
create policy "tefeci_ledger_insert_own" on public.tefeci_ledger
  for insert to authenticated with check (auth.uid() = user_id);
create policy "tefeci_ledger_update_own" on public.tefeci_ledger
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
-- Panel: ev defteri salt okunur — misafir (anon) da okuyabilir, yazma yok.
-- (migration 20261203092000; yazma yalnız service_role ile)
create policy "tefeci_ledger_select_house" on public.tefeci_ledger
  for select to anon, authenticated using (user_id is null);

-- K2: sistem olayları service_role ile yazılır (RLS bypass) — açık policy belge amaçlı.
create policy "system_events_insert" on public.events
  for insert to service_role with check (true);

-- Enable Supabase Realtime on all 5 tables
alter table public.traders replica identity full;
alter table public.debts replica identity full;
alter table public.positions replica identity full;
alter table public.events replica identity full;

-- ============================================================================
-- TUR 2: Bülent — Mahalle Kupası (Invite-Code Rooms without User Login)
-- ============================================================================
create table if not exists public.cups (
  code text primary key check (code ~ '^[A-Z0-9]{6,10}$'),
  title text not null check (char_length(trim(title)) between 2 and 48),
  host_name text not null check (char_length(trim(host_name)) between 2 and 24),
  duration_minutes integer not null default 30 check (duration_minutes in (15, 30, 60, 1440)),
  ends_at_ms bigint not null,
  status text not null default 'active' check (status in ('active', 'ended')),
  created_at timestamptz not null default now()
);

create table if not exists public.cup_participants (
  id text primary key,
  cup_code text not null references public.cups(code) on delete cascade,
  client_id text not null check (char_length(client_id) between 6 and 64),
  nickname text not null check (char_length(trim(nickname)) between 2 and 24),
  points double precision not null default 1000 check (points >= 0 and points <= 10000000),
  wins integer not null default 0 check (wins >= 0),
  losses integer not null default 0 check (losses >= 0),
  streak integer not null default 0 check (streak >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  discipline_multiplier double precision not null default 1.0 check (discipline_multiplier >= 0.5 and discipline_multiplier <= 1.4),
  consistency_score integer not null default 0 check (consistency_score >= 0 and consistency_score <= 3000),
  cancelled_rounds integer not null default 0 check (cancelled_rounds >= 0),
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_cup_participants_cup_score
  on public.cup_participants (cup_code, consistency_score desc, updated_at asc);

alter table public.cups enable row level security;
alter table public.cup_participants enable row level security;

create policy "public_read_cups" on public.cups for select to anon, authenticated using (true);
create policy "public_insert_cups" on public.cups for insert to anon, authenticated
  with check (code ~ '^[A-Z0-9]{6,10}$' and status = 'active' and ends_at_ms > 0);
create policy "public_read_cup_participants" on public.cup_participants for select to anon, authenticated using (true);
create policy "public_insert_cup_participants" on public.cup_participants for insert to anon, authenticated
  with check (id = cup_code || '_' || client_id and points >= 0 and consistency_score between 0 and 3000);
create policy "public_update_cup_participants" on public.cup_participants for update to anon, authenticated
  using (true) with check (id = cup_code || '_' || client_id and points >= 0 and consistency_score between 0 and 3000);

alter table public.cups replica identity full;
alter table public.cup_participants replica identity full;
alter table public.equity_snapshots replica identity full;

alter publication supabase_realtime add table public.traders;
alter publication supabase_realtime add table public.debts;
alter publication supabase_realtime add table public.positions;
alter publication supabase_realtime add table public.events;
alter publication supabase_realtime add table public.equity_snapshots;

-- Tur 4 (Kemal TAHTA + Riza RADAR): Real market funding snapshots & OHLCV candle vault
create table if not exists public.market_funding_snapshots (
  symbol text primary key check (symbol in ('BTCUSDT', 'ETHUSDT', 'SOLUSDT')),
  mark_price double precision not null check (mark_price > 0),
  funding_rate double precision not null,
  next_funding_ms bigint not null default 0,
  imbalance double precision not null default 0,
  change_pct_24h double precision not null default 0,
  source text not null check (source in ('binance_futures', 'okx_swap')),
  updated_at timestamptz not null default now()
);

create table if not exists public.market_candles (
  symbol text not null check (symbol in ('BTCUSDT', 'ETHUSDT', 'SOLUSDT')),
  interval text not null check (interval in ('1m', '5m', '15m', '1h')),
  ts bigint not null check (ts > 0),
  open double precision not null check (open > 0),
  high double precision not null check (high > 0),
  low double precision not null check (low > 0),
  close double precision not null check (close > 0),
  volume double precision not null default 0,
  source text not null check (source in ('binance_fapi', 'okx_swap')),
  recorded_at timestamptz not null default now(),
  primary key (symbol, interval, ts)
);

create index if not exists idx_market_candles_lookup
  on public.market_candles (symbol, interval, ts desc);

alter table public.market_funding_snapshots enable row level security;
alter table public.market_candles enable row level security;

create policy "Public read market_funding_snapshots"
  on public.market_funding_snapshots for select using (true);
create policy "Public read market_candles"
  on public.market_candles for select using (true);

alter publication supabase_realtime add table public.market_funding_snapshots;

-- ============================================================================
-- AUTH-002: kullanıcı profili (takma ad + avatar) ve otomatik hesap oluşturma
-- Ortak simülasyon tabloları (traders/debts/positions/events/equity_snapshots)
-- DEĞİŞMEZ: onlar herkese açık piyasa verisidir, kullanıcıya bağlanmaz.
-- ============================================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null,
  avatar_url text,
  provider text not null default 'email',
  locale text not null default 'tr',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_nickname_length check (char_length(btrim(nickname)) between 2 and 20),
  constraint profiles_nickname_no_control check (nickname !~ '[[:cntrl:]]'),
  constraint profiles_avatar_https check (avatar_url is null or avatar_url ~ '^https://')
);

comment on table public.profiles is
  'AUTH-002: her auth.users satiri icin tek oyun profili (takma ad, avatar). Ortak simulasyon tablolari degismez.';

alter table public.profiles enable row level security;

drop policy if exists profiles_public_read on public.profiles;
create policy profiles_public_read on public.profiles
  for select to anon, authenticated using (true);

drop policy if exists profiles_self_insert on public.profiles;
create policy profiles_self_insert on public.profiles
  for insert to authenticated with check (auth.uid() = id);

drop policy if exists profiles_self_update on public.profiles;
create policy profiles_self_update on public.profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- Sütun düzeyi yetkiler: RLS satırı sınırlar, sütunu sınırlamaz. `provider`, `locale`,
-- `created_at`, `updated_at` istemciye KAPALIDIR; `updated_at`'i trigger yönetir.
-- (Sürümlenmiş hâli: supabase/migrations/20261201210000_auth002_profiles_column_grants.sql)
revoke all on public.profiles from anon, authenticated;

grant select (id, nickname, avatar_url) on public.profiles to anon, authenticated;
grant insert (id, nickname, avatar_url) on public.profiles to authenticated;
grant update (nickname, avatar_url) on public.profiles to authenticated;

create or replace function public.touch_profiles_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at before update on public.profiles
  for each row execute function public.touch_profiles_updated_at();

-- Kayıt anında profil üretimi: Google adı → e-posta yerel kısmı → 'oyuncu'.
-- Anonim (misafir) Supabase oturumları PROFİL ÜRETMEZ.
create or replace function public.handle_new_profile() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  base text;
  avatar text;
begin
  if coalesce(new.is_anonymous, false) then
    return new;
  end if;
  base := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'user_name'), ''),
    nullif(btrim(split_part(coalesce(new.email, ''), '@', 1)), ''),
    'oyuncu'
  );
  base := btrim(regexp_replace(base, '\s+', ' ', 'g'));
  base := btrim(left(base, 20));
  if char_length(base) < 2 then
    base := btrim(left(base || ' oyuncu', 20));
  end if;
  avatar := new.raw_user_meta_data ->> 'avatar_url';
  if avatar is null or avatar !~ '^https://' then
    avatar := null;
  end if;
  insert into public.profiles (id, nickname, avatar_url, provider)
  values (new.id, base, avatar, coalesce(new.raw_app_meta_data ->> 'provider', 'email'))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_profile();
