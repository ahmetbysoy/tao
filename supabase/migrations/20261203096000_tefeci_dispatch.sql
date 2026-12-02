-- FAZ A4.1 — komutlar için ANLIK tetik (pg_net AFTER INSERT dispatch).
--
-- Neden var? Şu an komutlar iki yoldan işleniyor:
--   * Python motoru (7/24, GitHub Actions dilimi) — kendi 10 sn döngüsü,
--   * edge function — pg_cron `tefeci-cloud-worker-15s` her 15 sn'de bir çağırıyor
--     (motor lease'i Python'daysa oyun mantığını atlar, komutları da Python işler).
-- Yani oyuncu komutu en kötü ~15 sn bekliyor. Bu tetik, insert anında edge'e
-- `mode=command` isteği atarak beklemeyi sıfıra indirir.
--
-- ÜÇ TUZAK (belgede de yazılı, hepsi testli):
--   1. `WHEN (new.processed = false)` ZORUNLU. Motorun kendi olayları
--      (COMPOUND, REPAY_DEBT, CLOSE_POSITION…) processed=true gelir; koşul
--      olmadan tetik kendini çağırır → sonsuz döngü.
--   2. Headers için `jsonb_build_object` kullanılır. `jsonb_build_list()` diye
--      bir fonksiyon YOK; yazılırsa migration patlar.
--   3. URL ve anahtar koda GÖMÜLMEZ → Supabase Vault
--      (`tefeci_edge_url`, `tefeci_edge_anon_key`).
--
-- Kapsam bilinçli olarak 5 ÇEKİRDEK komut: C2 komutları (RESTRUCTURE, FORGIVE…)
-- edge function'da `PYTHON_ONLY_COMMANDS` ile atlanıyor; onları tetiklemek boşa
-- HTTP olurdu. Python motoru onları zaten kendi döngüsünde alıyor.

create extension if not exists pg_net;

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
    -- Sır yoksa komut yine de kaydedilir; cron/Python yolu devralır. Oyun durmaz.
    raise warning 'dispatch_tefeci_command: Vault sirlari eksik (tefeci_edge_url / tefeci_edge_anon_key) — anlik tetik atlandi';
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
    body := jsonb_build_object(
      'mode', 'command',
      'event_id', new.id,
      'type', new.type
    ),
    timeout_milliseconds := 5000
  );

  return new;
end;
$$;

-- İdempotent: migration iki kez uygulanırsa çift tetik oluşmaz.
drop trigger if exists tefeci_dispatch_command_on_insert on public.events;
create trigger tefeci_dispatch_command_on_insert
  after insert on public.events
  for each row
  when (
    new.processed = false
    and new.type in (
      'DOUBLE_INTEREST',
      'SEND_ENFORCER',
      'COLLECT_DEBT',
      'ISSUE_DEBT',
      'FORCE_CLOSE'
    )
  )
  execute function public.dispatch_tefeci_command();

revoke all on function public.dispatch_tefeci_command() from public, anon, authenticated;

comment on function public.dispatch_tefeci_command() is
  'A4.1: cekirdek komut insert edildiginde edge function''i aninda tetikler (mode=command). Vault sirlari yoksa sessizce atlar.';
