-- FAZ C2.1 — yeni ekonomik komutların olay politikası + ev defteri okuma izni.
--
-- A2 sözleşmesi korunur: anon rolüne HİÇBİR insert politikası verilmez, komut
-- yalnız `authenticated` + `user_id = auth.uid()` ile atılabilir. Burada sadece
-- izin verilen komut tipi listesi genişler.
--
-- C1.1 panel erişimi: oyuncular ev defterini (user_id IS NULL) SALT OKUR.
-- Yazma yolu yok (insert/update politikaları `auth.uid() = user_id` istiyor),
-- yani itibar/sermaye oyuncu tarafından manipüle edilemez.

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
      'FORCE_CLOSE',
      'RESTRUCTURE',
      'SEIZE_COLLATERAL',
      'RESELL_DEBT',
      'FORGIVE',
      'COACH_LIMIT',
      'AUDIT_STRATEGY'
    )
  );

drop policy if exists tefeci_ledger_select_house on public.tefeci_ledger;
create policy tefeci_ledger_select_house
  on public.tefeci_ledger
  for select
  to authenticated
  using (user_id is null);
