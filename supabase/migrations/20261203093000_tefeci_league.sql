-- FAZ C3.1-C3.2 — tefeci sıralaması (sermaye getirisi / ROE bazlı).
--
-- Neden görünüm?
--   `tefeci_ledger` RLS'i "yalnız kendi satırın + ev satırı" diyor. Sıralama için
--   başkalarının SERMAYE GETİRİSİNİ görmek gerekir ama ham defter (total_lent,
--   default_loss, updated_at) açılmamalı. Bu yüzden dar bir definer görünüm:
--     * yalnız nickname, avatar, capital, reputation, roe,
--     * yazma yolu YOK (grant select dışında hiçbir yetki verilmez),
--     * ROE = (total_collected - default_loss) / capital, sermaye 0 ise 0.

alter table public.weekly_league_entries
  add column if not exists tefeci_roe double precision not null default 0,
  add column if not exists tefeci_capital double precision not null default 0;

create or replace view public.tefeci_league
with (security_invoker = off) as
select
  l.user_id,
  coalesce(p.nickname, 'İsimsiz Reis') as nickname,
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

comment on view public.tefeci_league is
  'C3.1: tefeci ligi — ROE bazli siralama icin dar, salt okunur gorunum (ham defter acilmaz).';
