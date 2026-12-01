-- AUTH-002 / 1 — kullanıcı profili (takma ad + avatar) ve otomatik hesap oluşturma
--
-- Canlı projeye `create_migration` ile `auth002_profiles` adıyla uygulandı.
-- Bu dosya, aynı değişikliğin sürümlenmiş ve yeniden üretilebilir hâlidir.
-- Ortak simülasyon tabloları (traders/debts/positions/events/equity_snapshots) DEĞİŞMEZ.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null,
  avatar_url text,
  provider text not null default 'email',
  locale text not null default 'tr',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_nickname_length check (char_length(btrim(nickname)) between 2 and 20),
  constraint profiles_nickname_no_control check (nickname !~ '[[:cntrl:]]'),
  constraint profiles_avatar_https check (avatar_url is null or avatar_url ~ '^https://')
);

comment on table public.profiles is
  'AUTH-002: her auth.users satiri icin tek oyun profili (takma ad, avatar). Ortak simulasyon tablolari degismez.';

alter table public.profiles enable row level security;

drop policy if exists profiles_public_read on public.profiles;
create policy profiles_public_read on public.profiles
  for select to anon, authenticated using (true);

drop policy if exists profiles_self_insert on public.profiles;
create policy profiles_self_insert on public.profiles
  for insert to authenticated with check (auth.uid() = id);

drop policy if exists profiles_self_update on public.profiles;
create policy profiles_self_update on public.profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- Not: tablo düzeyi GRANT'lar bilinçli olarak VERİLMEZ. Sütun yetkileri
-- 20261201210000_auth002_profiles_column_grants.sql içinde tanımlanır
-- (RLS satırı sınırlar, sütunu sınırlamaz).

create or replace function public.touch_profiles_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at before update on public.profiles
  for each row execute function public.touch_profiles_updated_at();

-- Kayıt anında profil üretimi: Google adı → e-posta yerel kısmı → 'oyuncu'.
-- Anonim (misafir) Supabase oturumları PROFİL ÜRETMEZ.
create or replace function public.handle_new_profile() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  base text;
  avatar text;
begin
  if coalesce(new.is_anonymous, false) then
    return new;
  end if;
  base := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'user_name'), ''),
    nullif(btrim(split_part(coalesce(new.email, ''), '@', 1)), ''),
    'oyuncu'
  );
  base := btrim(regexp_replace(base, '\s+', ' ', 'g'));
  base := btrim(left(base, 20));
  if char_length(base) < 2 then
    base := btrim(left(base || ' oyuncu', 20));
  end if;
  avatar := new.raw_user_meta_data ->> 'avatar_url';
  if avatar is null or avatar !~ '^https://' then
    avatar := null;
  end if;
  insert into public.profiles (id, nickname, avatar_url, provider)
  values (new.id, base, avatar, coalesce(new.raw_app_meta_data ->> 'provider', 'email'))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_profile();
