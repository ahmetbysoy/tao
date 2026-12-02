-- FAZ A4.1 rötuşu — eski çift tetiği kaldır.
--
-- Canlıda (2026-12-02) `public.events` üzerinde A4.1 dışında elle kalmış bir
-- tetik bulundu:
--
--   trg_dispatch_tefeci_command  AFTER INSERT ... WHEN (new.processed = false)
--
-- Aynı `dispatch_tefeci_command()` fonksiyonunu çağırdığı için tek bir INSERT
-- **iki** edge çağrısı üretiyordu (net._http_response'da 8 ms arayla iki satır)
-- ve kapsamı 5 çekirdek komutla sınırlı olmadığından belgedeki sonsuz döngü
-- riskini taşıyordu. Hiçbir migration onu yaratmıyor (repoda iz yok), yani
-- yalnızca canlı ortamda kalmış bir artık.
--
-- A4.1 tetiği (tefeci_dispatch_command_on_insert) tek yetkili tetiktir.

drop trigger if exists trg_dispatch_tefeci_command on public.events;
