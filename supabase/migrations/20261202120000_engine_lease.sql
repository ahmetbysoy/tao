-- D1 — Motor kilidi (engine lease)
--
-- Amaç: Python motoru GitHub Actions'ta 7/24 çalışırken Supabase edge function'ın
-- oyun mantığını (bileşik faiz, pozisyon açma/kapama, equity snapshot) ÇALIŞTIRMAMASI.
-- İki motor aynı borçları birlikte bileşik faize sokarsa borç ~2× hızla büyür ve
-- equity_snapshots prune'ları birbirinin verisini siler.
--
-- Neden "lease" (kiralama) ve neden süreli:
--   • Edge function 15 saniyede bir çağrılıyor; her çağrıda kilidi sorar.
--   • Python motoru 15 saniyede bir yeniler (TTL 45 sn).
--   • Python ölürse kilit 45 saniye içinde kendiliğinden düşer → edge function
--     oyunu devralır. Yani kesme anahtarı "elle kapatma" değil, **kendini iyileştiren**
--     bir devir. Tek yönlü bir switch (RENDER_WORKER_URL) ölürse oyun tamamen dururdu.
--
-- RLS: tabloda HİÇ politika yok → anon/authenticated erişemez; yalnız service_role
-- (RLS bypass) okuyup yazabilir. Yazma yolu tek fonksiyondan geçer: atomik.

create table if not exists public.engine_lease (
  id smallint primary key default 1 check (id = 1),
  owner text not null,
  acquired_at timestamptz not null default now(),
  renewed_at timestamptz not null default now(),
  expires_at timestamptz not null
);

alter table public.engine_lease enable row level security;

revoke all on public.engine_lease from anon, authenticated;

comment on table public.engine_lease is
  'D1: canlı oyun motoru kilidi. Tek satır. Süresi dolan kilit devralınabilir.';

-- Atomik devralma: kilit boşsa ya da süresi dolmuşsa sahibi ol; değilse null dön.
create or replace function public.claim_engine_lease(p_owner text, p_ttl_s integer default 45)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner text;
begin
  if p_owner is null or length(trim(p_owner)) = 0 then
    raise exception 'claim_engine_lease: p_owner boş olamaz';
  end if;

  insert into public.engine_lease as l (id, owner, acquired_at, renewed_at, expires_at)
  values (1, p_owner, now(), now(), now() + make_interval(secs => p_ttl_s))
  on conflict (id) do update
     set owner       = excluded.owner,
         acquired_at = case when l.owner = excluded.owner then l.acquired_at else now() end,
         renewed_at  = now(),
         expires_at  = excluded.expires_at
   where l.owner = excluded.owner or l.expires_at < now()
  returning l.owner into v_owner;

  return v_owner;  -- null → kilit başkasında ve hâlâ canlı
end;
$$;

revoke all on function public.claim_engine_lease(text, integer) from public, anon, authenticated;

-- Kapanışta kilidi bırak (bir sonraki run hemen devralabilsin).
create or replace function public.release_engine_lease(p_owner text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  delete from public.engine_lease where id = 1 and owner = p_owner;
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$$;

revoke all on function public.release_engine_lease(text) from public, anon, authenticated;
