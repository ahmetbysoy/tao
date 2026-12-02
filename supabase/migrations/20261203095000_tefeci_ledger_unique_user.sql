-- FAZ C3.1 — kişisel defter upsert'ünü mümkün kılan unique index.
--
-- CANLI HATA (2 Aralık 2026, 12:16): motor kişisel defteri yazarken
--   POST /rest/v1/tefeci_ledger?on_conflict=user_id
--   → 42P10 "there is no unique or exclusion constraint matching the ON CONFLICT specification"
-- Çünkü ilk migration'daki index KISMİydi (WHERE user_id IS NOT NULL) ve
-- PostgreSQL/PostgREST ON CONFLICT çıkarımı kısmi index'leri kabul etmiyor.
-- Sonuç: COACH_LIMIT işlendi ama oyuncunun defteri hiç oluşmadı (sessiz veri kaybı).
--
-- Çözüm: kısmi olmayan unique index. Ev defteri satırları (user_id IS NULL)
-- birbiriyle çakışmaz (NULL'lar distinct sayılır) ve ev satırı zaten sabit id taşır.

drop index if exists public.tefeci_ledger_user_uidx;

create unique index if not exists tefeci_ledger_user_uidx
  on public.tefeci_ledger (user_id);
