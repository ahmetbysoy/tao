-- FAZ C1.1 — ev defteri (tefeci_ledger, user_id IS NULL) misafire de OKUNUR olmalı.
--
-- Neden?
--   Panel (Tefeci Masası) sermaye/itibar/ROE'yi göstermek için ev satırını okur.
--   Misafir oyuncu ilk komuttan önce `anon` rolündedir; `authenticated` politikası
--   ona satır göstermez ve panel "—" çizer (canlı doğrulamada görüldü: 200 []).
--
-- Güvenlik:
--   * Yalnız SELECT. Ev satırı için anon/authenticated INSERT/UPDATE politikası YOK;
--     yazma service_role ile (motor) yapılır, oyuncu sermaye/itibarı değiştiremez.
--   * Kişisel defterler (user_id = auth.uid()) hâlâ yalnız sahibine açık.
--   * A2 kuralı etkilenmez: komut insert'i hâlâ yalnız `authenticated` + user_id = auth.uid().

drop policy if exists tefeci_ledger_select_house on public.tefeci_ledger;
create policy tefeci_ledger_select_house
  on public.tefeci_ledger
  for select
  to anon, authenticated
  using (user_id is null);
