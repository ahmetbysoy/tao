-- AUTH-002 / 2 — profil sütun yetkileri (inceleme düzeltmesi)
--
-- Neden: RLS politikası SATIR erişimini sınırlar, SÜTUN erişimini sınırlamaz. Tablo düzeyinde
-- `grant select on public.profiles to anon, authenticated` verilirse `provider`, `locale`,
-- `created_at`, `updated_at` de anonim okunabilir hâle gelir. "Yalnız id, takma ad, avatar
-- herkese açık" iddiası ancak SÜTUN düzeyinde GRANT ile doğru olur.
--
-- Kural:
--   * anon + authenticated  → select (id, nickname, avatar_url)
--   * authenticated         → insert (id, nickname, avatar_url)   [kendi satırı, RLS]
--   * authenticated         → update (nickname, avatar_url)       [kendi satırı, RLS]
--   * provider/locale/created_at/updated_at istemciye KAPALI; updated_at'i trigger yönetir.

revoke all on public.profiles from anon, authenticated;

grant select (id, nickname, avatar_url) on public.profiles to anon, authenticated;
grant insert (id, nickname, avatar_url) on public.profiles to authenticated;
grant update (nickname, avatar_url) on public.profiles to authenticated;
