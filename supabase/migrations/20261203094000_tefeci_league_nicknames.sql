-- FAZ C3.1 — lig görünümünde takma ad yedeği.
--
-- Sorun: misafir oyuncuların `profiles` satırı yok (40 anon auth kullanıcısı, 0
-- profil). Görünüm yalnız profile baktığı için sıralamada herkes "İsimsiz Reis"
-- oluyordu → lig okunaksız.
--
-- Çözüm: profil yoksa uid'in ilk 4 karakterinden türetilmiş sabit takma ad.
-- Benzersiz, kişisel veri açmıyor (uid zaten auth tarafından üretilmiş opak id)
-- ve oyuncu kendi satırını tanıyabiliyor (`myUserId` ile vurgulanıyor).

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
