-- T-ILH-06 — Sınırlı pazarlık akışı: yeni olay tipleri.
--
-- Oyuncu `NEGOTIATE_LOAN` komutuyla teklif verir; motor karşı teklifi
-- (`LOAN_COUNTER_OFFER`) ya da anlaşmayı (`LOAN_AGREED`) olay olarak yazar.
-- Üçü de PYTHON'a aittir: edge function bunları talep etmez
-- (`PYTHON_ONLY_COMMANDS`), böylece komut sessizce yutulmaz (A3 kuralı).
--
-- A2 sözleşmesi korunur: anon rolüne insert yolu YOK; komut yalnız
-- `authenticated` + `user_id = auth.uid()` ile atılabilir. Bu migration sadece
-- izin verilen tip listesini genişletir, tablo/kolon değiştirmez.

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
      'AUDIT_STRATEGY',
      -- T-ILH-06: pazarlık girişi (python-only komut).
      -- Çıktı olayları (LOAN_COUNTER_OFFER / LOAN_AGREED) oyuncu tarafından
      -- ATILMAZ; motor service-role ile yazar, bu yüzden insert listesine girmez.
      'NEGOTIATE_LOAN'
    )
  );
