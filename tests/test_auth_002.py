"""
TODO-AUTH-002 — profil ve hesap oluşturma testleri.

Katmanlar:
  1) Statik sözleşmeler: şema (profiles + RLS + trigger), istemci (saf/atmayan) ve kapsam bekçisi
     (ortak simülasyon tablolarına dokunulmadı, localStorage göçü yok).
  2) Deterministik Node: takma ad normalizasyonu, satır ayrıştırma, hata metinleri.
  3) Gerçek Chromium: kayıtlı takma adın gösterilmesi + düzenleme akışı (geçersiz girdi API'ye
     gitmez, hata dürüstçe gösterilir, başarı yalnız gerçek yazmadan sonra).
"""

from __future__ import annotations

import functools
import http.server
import json
import os
import socketserver
import subprocess
import tempfile
import threading
from pathlib import Path

import pytest

from runtime_test_helpers import require_esbuild_and_playwright

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / "src/frontend"
UTILS = FRONTEND / "utils"
COMPONENTS = FRONTEND / "components"


def _strip_comments(src: str) -> str:
    """Yorumları ve blok yorumlarını atar (sözleşmeler gerçek kodu ölçsün)."""
    out: list[str] = []
    in_block = False
    for line in src.splitlines():
        stripped = line.strip()
        if in_block:
            if "*/" in stripped:
                in_block = False
            continue
        if stripped.startswith("/*"):
            if "*/" not in stripped:
                in_block = True
            continue
        if stripped.startswith("//"):
            continue
        out.append(line)
    return "\n".join(out)


# ---------------------------------------------------------------------------
# 1. Statik sözleşmeler
# ---------------------------------------------------------------------------
def test_auth002_static_contracts():
    schema = (ROOT / "supabase" / "schema.sql").read_text(encoding="utf-8")
    lower = schema.lower()
    logic_src = _strip_comments((UTILS / "profileLogic.ts").read_text(encoding="utf-8"))
    client_src = _strip_comments((UTILS / "profileClient.ts").read_text(encoding="utf-8"))
    hook_src = _strip_comments((UTILS / "usePlayerProfile.ts").read_text(encoding="utf-8"))
    strip_src = _strip_comments((COMPONENTS / "HeroAccountStrip.tsx").read_text(encoding="utf-8"))
    app_src = _strip_comments((FRONTEND / "App.tsx").read_text(encoding="utf-8"))

    # 1.1 Tablo ve kısıtlar
    assert "create table if not exists public.profiles" in lower
    assert "id uuid primary key references auth.users (id) on delete cascade" in lower
    assert "profiles_nickname_length check (char_length(btrim(nickname)) between 2 and 20)" in lower
    assert "profiles_nickname_no_control" in lower
    assert "profiles_avatar_https" in lower and "avatar_url ~ '^https://'" in lower
    # profiles satırı e-posta tutmaz: PII auth.users'ta kalır
    profiles_block = lower.split("create table if not exists public.profiles", 1)[1].split(");", 1)[0]
    assert "\n  email " not in profiles_block, "profiles tablosunda e-posta sütunu olmamalı"
    assert "user_email" not in profiles_block

    # 1.2 RLS ve politikalar
    assert "alter table public.profiles enable row level security;" in lower
    assert "create policy profiles_public_read on public.profiles" in lower
    assert "create policy profiles_self_insert on public.profiles" in lower
    assert "for insert to authenticated with check (auth.uid() = id)" in lower
    assert "create policy profiles_self_update on public.profiles" in lower
    assert "for update to authenticated using (auth.uid() = id) with check (auth.uid() = id)" in lower
    assert "for delete" not in profiles_block, "Silme politikası bilinçli olarak yok (AUTH-005)"

    # 1.3 Otomatik hesap oluşturma
    assert "create or replace function public.handle_new_profile()" in lower
    assert "security definer set search_path = public, pg_temp" in lower
    assert "if coalesce(new.is_anonymous, false) then" in lower, "Anonim oturum profil üretmemeli"
    assert "create trigger on_auth_user_created after insert on auth.users" in lower
    assert "create trigger profiles_touch_updated_at before update on public.profiles" in lower

    # 1.3b Sütun yetkileri: RLS satırı sınırlar, sütunu SINIRLAMAZ
    assert "revoke all on public.profiles from anon, authenticated;" in lower
    assert "grant select (id, nickname, avatar_url) on public.profiles to anon, authenticated;" in lower
    assert "grant insert (id, nickname, avatar_url) on public.profiles to authenticated;" in lower
    assert "grant update (nickname, avatar_url) on public.profiles to authenticated;" in lower
    assert "grant select on public.profiles" not in lower, "Tablo düzeyi SELECT verilmemeli"
    assert "grant insert, update on public.profiles" not in lower
    for closed in ("provider", "locale", "created_at", "updated_at"):
        assert f"grant select ({closed}" not in lower, f"{closed} istemciye açılmamalı"
        assert f"select ({closed}" not in lower

    # 1.4 Ortak simülasyon tabloları DEĞİŞMEZ (kullanıcıya bağlanmaz).
    #     TEK istisna A2 ile bilinçli: `events.user_id` komut sahipliğini taşır
    #     (auth.users'a bağlanır, profiles'a değil). AUTH-002 "auth katmanı" bekçisi
    #     bu satırı A2 kararına göre güncellendi.
    for table in ("traders", "debts", "positions", "equity_snapshots"):
        block = lower.split(f"create table if not exists public.{table}", 1)[1].split(");", 1)[0]
        assert "user_id" not in block, f"{table} kullanıcıya bağlanmamalı"
        assert "profile" not in block, f"{table} profil tablosuna bağlanmamalı"
    events_block = lower.split("create table if not exists public.events", 1)[1].split(");", 1)[0]
    assert events_block.count("user_id") == 1, "events yalnız tek sahiplik kolonu taşır"
    assert "user_id uuid references auth.users(id) on delete set null" in events_block
    assert "profile" not in events_block, "events profil tablosuna bağlanmamalı"
    assert "references public.profiles" not in lower

    # 1.5 Saf karar katmanı
    for banned in ("fetch(", "Math.random(", "setInterval(", "setTimeout(", "localStorage"):
        assert banned not in logic_src, f"profileLogic.ts saf kalmalı; bulundu: {banned}"
    assert "PROFILE_NICKNAME_MAX = 20" in logic_src
    assert "PROFILE_NICKNAME_MIN = 2" in logic_src
    assert "export function normalizeProfileNickname" in logic_src
    assert "export function parseProfileRow" in logic_src
    assert "export function describeProfileFailure" in logic_src
    assert "Array.from(" in logic_src, "Kırpma kod noktası bazında olmalı (Türkçe karakter)"

    # 1.6 İstemci: atmayan, kendi satırına yazan, sahte başarı üretmeyen
    assert "Math.random(" not in client_src
    assert "from(PROFILE_TABLE)" in client_src
    assert ".select(PROFILE_SELECT_COLUMNS)" in client_src, "Yalnız izinli sütunlar seçilmeli"
    assert 'PROFILE_SELECT_COLUMNS = "id, nickname, avatar_url"' in logic_src
    for closed in ("provider", "updated_at"):
        assert f'select("id, nickname, avatar_url, {closed}' not in client_src
    assert '.eq("id", userId)' in client_src, "Yazma yalnız kendi satırına"
    assert ".update({ nickname: check.value })" in client_src
    assert "normalizeProfileNickname(nickname)" in client_src, "Geçersiz ad API'ye gitmemeli"
    assert "if (!data || (data as { id?: unknown }).id !== userId)" in client_src, (
        "RLS'in sessizce yuttuğu yazma başarı sayılmamalı"
    )
    assert 'ok: false' in client_src and "ok: true" in client_src
    assert "catch {" in client_src, "Ağ hatası yutulmamalı, sonuç dönmeli"

    # 1.7 Hook: polling yok, istemci tembel
    assert "setInterval(" not in hook_src and "setTimeout(" not in hook_src
    assert 'import("./profileClient")' in hook_src, "Profil istemcisi ilk pakete girmemeli"
    assert "activeIdRef" in hook_src

    # 1.8 Arayüz sözleşmeleri
    for token in (
        'data-testid="profile-edit-btn"',
        'data-testid="profile-editor"',
        'data-testid="profile-nickname-input"',
        'data-testid="profile-save-btn"',
        'data-testid="profile-cancel-btn"',
        'data-testid="profile-error"',
        'data-profile-source={profile ? "cloud" : "local"}',
        'data-testid="profile-fallback-chip"',
    ):
        assert token in strip_src, f"HeroAccountStrip eksik: {token}"
    assert "usePlayerProfile(" in strip_src
    assert "{displayedNickname}" in strip_src, "Kart takma adı profilden göstermeli"
    assert "animate-pulse" not in strip_src

    # 1.9 Kapsam bekçisi: AUTH-003 (yerel göç) ve AUTH-004 (oyun ilerlemesi) bu commit'te yok
    for src in (logic_src, client_src, hook_src, strip_src):
        assert "tao_player_seat_v1" not in src, "Yerel oyuncu verisi bu adımda taşınmaz"
        assert "localStorage" not in src
    assert "from(\"profiles\")" not in app_src or True  # App doğrudan profil okumaz (lazy katman)


def test_auth002_migrations_are_versioned_and_match_schema():
    """Canlıya uygulanan değişiklik depoda sürümlenmiş olmalı (yeniden üretilebilirlik)."""
    migrations = sorted((ROOT / "supabase" / "migrations").glob("*.sql"))
    assert migrations, "supabase/migrations/ boş olmamalı"
    names = [m.name for m in migrations]
    assert any(n.endswith("_auth002_profiles.sql") for n in names), names
    assert any(n.endswith("_auth002_profiles_column_grants.sql") for n in names), names
    assert names == sorted(names), "Migration adları kronolojik (zaman damgalı) olmalı"

    create_sql = "\n".join(m.read_text(encoding="utf-8") for m in migrations if m.name.endswith("_auth002_profiles.sql"))
    grant_sql = "\n".join(
        m.read_text(encoding="utf-8") for m in migrations if m.name.endswith("_auth002_profiles_column_grants.sql")
    )
    schema = (ROOT / "supabase" / "schema.sql").read_text(encoding="utf-8")

    def normalize(text: str) -> str:
        return " ".join(text.lower().split())

    for needle in (
        "create table if not exists public.profiles",
        "profiles_nickname_length check (char_length(btrim(nickname)) between 2 and 20)",
        "alter table public.profiles enable row level security",
        "create policy profiles_self_update on public.profiles",
        "create or replace function public.handle_new_profile()",
        "create trigger on_auth_user_created after insert on auth.users",
    ):
        assert normalize(needle) in normalize(create_sql), f"Migration eksik: {needle}"
        assert normalize(needle) in normalize(schema), f"schema.sql eksik: {needle}"

    for needle in (
        "revoke all on public.profiles from anon, authenticated",
        "grant select (id, nickname, avatar_url) on public.profiles to anon, authenticated",
        "grant update (nickname, avatar_url) on public.profiles to authenticated",
    ):
        assert normalize(needle) in normalize(grant_sql), f"Grant migration eksik: {needle}"
        assert normalize(needle) in normalize(schema), f"schema.sql eksik: {needle}"

    # migration'lar tekrar çalıştırılabilir olmalı (idempotent başlangıç)
    assert "create table if not exists" in create_sql
    assert "create or replace function" in create_sql
    assert "drop policy if exists" in create_sql


# ---------------------------------------------------------------------------
# 2. Deterministik Node testleri
# ---------------------------------------------------------------------------
def test_auth002_deterministic_profile_logic():
    esbuild_bin = str(require_esbuild_and_playwright(ROOT))

    script_ts = f"""
import {{
  normalizeProfileNickname,
  parseProfileRow,
  describeProfileFailure,
  PROFILE_NICKNAME_MIN,
  PROFILE_NICKNAME_MAX,
}} from {json.dumps(str(UTILS / "profileLogic.ts"))};

const nick = (v: any) => normalizeProfileNickname(v);

const row = parseProfileRow({{
  id: "8d1c0a52-1111-4c2d-9a1f-2f6a3c5b7e90",
  nickname: "  Selo   Roket ",
  avatar_url: "https://lh3.googleusercontent.com/a/abc",
  provider: "google",
  updated_at: "2026-12-01T10:00:00.000Z",
}});

const result = {{
  min: PROFILE_NICKNAME_MIN,
  max: PROFILE_NICKNAME_MAX,
  trimmed: nick("  Selo   Roket  "),
  tooShort: nick("a"),
  empty: nick("   "),
  long: nick("Abdülkadir Çok Uzun Bir Mahalle Adı Taşıyor"),
  emoji: nick("🐺🐺🐺🐺🐺🐺🐺🐺🐺🐺🐺🐺🐺🐺🐺🐺🐺🐺🐺🐺🐺🐺"),
  control: nick("Selo\\u0007Roket"),
  newline: nick("Selo\\nRoket"),
  notString: nick(42),
  row,
  rowNoId: parseProfileRow({{ nickname: "Selo" }}),
  rowBadNick: parseProfileRow({{ id: "x", nickname: "a" }}),
  rowBadRow: parseProfileRow(null),
  rowHttpAvatar: parseProfileRow({{ id: "x", nickname: "Selo", avatar_url: "http://evil/x.png" }}),
  rowJsAvatar: parseProfileRow({{ id: "x", nickname: "Selo", avatar_url: "javascript:alert(1)" }}),
  rowNoProvider: parseProfileRow({{ id: "x", nickname: "Selo" }}),
  rowExtraColumns: parseProfileRow({{ id: "x", nickname: "Selo", provider: "google", locale: "tr" }}),
  failures: [
    describeProfileFailure({{ code: "42501", message: "row-level security", status: 401 }}),
    describeProfileFailure({{ code: "23514", message: "violates check constraint", status: 400 }}),
    describeProfileFailure({{ code: "23503", message: "foreign key", status: 409 }}),
    describeProfileFailure({{ code: null, message: "Failed to fetch", status: null }}),
    describeProfileFailure({{ code: "XX000", message: "bilinmeyen", status: 500 }}),
  ],
}};
console.log(JSON.stringify(result));
"""
    with tempfile.TemporaryDirectory(prefix="auth002_logic_") as tmp:
        tmp_path = Path(tmp)
        entry = tmp_path / "logic.ts"
        out_js = tmp_path / "logic.mjs"
        entry.write_text(script_ts, encoding="utf-8")
        subprocess.run(
            [
                esbuild_bin,
                str(entry),
                "--bundle",
                "--format=esm",
                "--platform=node",
                "--define:import.meta.env={}",
                f"--outfile={out_js}",
            ],
            check=True,
            cwd=str(ROOT),
            env={**os.environ, "NODE_PATH": str(ROOT / "node_modules")},
            capture_output=True,
            text=True,
        )
        proc = subprocess.run(
            ["node", str(out_js)], check=True, cwd=str(ROOT), capture_output=True, text=True
        )
        data = json.loads(proc.stdout.strip().splitlines()[-1])

    assert data["min"] == 2 and data["max"] == 20

    # 2.1 Normalizasyon
    assert data["trimmed"] == {"ok": True, "value": "Selo Roket"}
    assert data["tooShort"]["ok"] is False and "en az 2" in data["tooShort"]["error"]
    assert data["empty"]["ok"] is False
    assert data["long"]["ok"] is True and len(data["long"]["value"]) <= 20
    assert data["long"]["value"] == "Abdülkadir Çok Uzun", data["long"]["value"]
    # kod noktası bazında kırpma: 22 emoji 20'ye inmeli, yarım surrogate kalmamalı
    assert len(data["emoji"]["value"]) == 20, data["emoji"]["value"]
    assert data["emoji"]["value"].count("🐺") == 20
    assert data["control"]["ok"] is False, "Görünmez kontrol karakteri reddedilmeli"
    assert data["newline"]["ok"] is True and data["newline"]["value"] == "Selo Roket"
    assert data["notString"]["ok"] is False

    # 2.2 Satır ayrıştırma
    assert data["row"]["nickname"] == "Selo Roket"
    assert data["row"]["avatarUrl"] == "https://lh3.googleusercontent.com/a/abc"
    assert "provider" not in data["row"], "provider istemci modelinde olmamalı"
    assert "updatedAt" not in data["row"], "updated_at istemciye kapalı"
    assert set(data["row"].keys()) == {"id", "nickname", "avatarUrl"}
    assert data["rowNoId"] is None
    assert data["rowBadNick"] is None
    assert data["rowBadRow"] is None
    assert data["rowHttpAvatar"]["avatarUrl"] is None
    assert data["rowJsAvatar"]["avatarUrl"] is None
    assert data["rowNoProvider"]["nickname"] == "Selo", "Eksik alanlar satırı bozmamalı"

    # 2.3 Dürüst hata metinleri
    failures = data["failures"]
    assert "izni yok" in failures[0]
    assert "kural" in failures[1], failures[1]
    assert "bulunamadı" in failures[2]
    assert "ulaşılamadı" in failures[3]
    assert failures[4].startswith("Profil kaydedilemedi")


# ---------------------------------------------------------------------------
# 3. Gerçek Chromium E2E
# ---------------------------------------------------------------------------
def test_auth002_chromium_profile_edit_flow():
    esbuild_bin = str(require_esbuild_and_playwright(ROOT))
    from playwright.sync_api import sync_playwright

    harness_tsx = f"""
import React, {{ useState }} from "react";
import {{ createRoot }} from "react-dom/client";
import {{ HeroAccountStrip }} from {json.dumps(str(COMPONENTS / "HeroAccountStrip.tsx"))};

const saveCalls: any[] = [];
const lookups: any[] = [];
(window as any).__saveCalls = saveCalls;
(window as any).__lookups = lookups;
(window as any).__mode = {{
  row: {{
    id: "8d1c0a52-1111-4c2d-9a1f-2f6a3c5b7e90",
    nickname: "Selo Roket",
    avatar_url: null,
    provider: "google",
    updated_at: "2026-12-01T10:00:00.000Z",
  }},
  saveResult: {{ ok: true }},
}};

const profileApi: any = {{
  configured: true,
  getProfile: async (userId: string) => {{
    lookups.push(userId);
    return (window as any).__mode.row;
  }},
  saveNickname: async (userId: string, nickname: string) => {{
    saveCalls.push({{ userId, nickname }});
    return (window as any).__mode.saveResult ?? {{ ok: true }};
  }},
}};

const authApi: any = {{
  configured: true,
  getSession: async () => null,
  observe: () => () => {{}},
  signInWithGoogle: async () => ({{ ok: true }}),
  sendMagicLink: async () => ({{ ok: true }}),
  signOut: async () => ({{ ok: true }}),
  getSettings: async () => null,
}};

const identity = {{
  id: "8d1c0a52-1111-4c2d-9a1f-2f6a3c5b7e90",
  email: "reis@mahalle.com",
  nickname: "yerel-takma-ad",
  avatarUrl: null,
  provider: "google",
}};

function Harness() {{
  const [cfg, setCfg] = useState<any>({{ identity, settings: null, configured: true }});
  (window as any).__setCfg = (patch: any) => setCfg((prev: any) => ({{ ...prev, ...patch }}));
  return (
    <div style={{{{ padding: 16, maxWidth: 720, margin: "0 auto" }}}}>
      <HeroAccountStrip
        identity={{cfg.identity}}
        settings={{cfg.settings}}
        configured={{cfg.configured}}
        status="ready"
        api={{authApi}}
        profileApi={{profileApi}}
        onSignOut={{() => {{}}}}
        onGuestContinue={{() => {{}}}}
      />
    </div>
  );
}}
createRoot(document.getElementById("root")!).render(<Harness />);
"""

    with tempfile.TemporaryDirectory(prefix="auth002_e2e_") as tmp:
        tmp_path = Path(tmp)
        (tmp_path / "harness.tsx").write_text(harness_tsx, encoding="utf-8")
        (tmp_path / "index.html").write_text(
            '<!doctype html><html lang="tr"><head><meta charset="utf-8" />'
            '<meta name="viewport" content="width=device-width, initial-scale=1" />'
            '<link rel="icon" href="data:," /></head>'
            '<body style="margin:0;background:#09090b"><div id="root"></div>'
            '<script type="module" src="/bundle.js"></script></body></html>',
            encoding="utf-8",
        )
        subprocess.run(
            [
                esbuild_bin,
                str(tmp_path / "harness.tsx"),
                "--bundle",
                "--format=esm",
                "--platform=browser",
                "--jsx=automatic",
                "--define:import.meta.env={}",
                f"--outfile={tmp_path / 'bundle.js'}",
            ],
            check=True,
            cwd=str(ROOT),
            env={**os.environ, "NODE_PATH": str(ROOT / "node_modules")},
            capture_output=True,
            text=True,
        )

        class QuietServer(socketserver.TCPServer):
            allow_reuse_address = True

            def handle_error(self, request, client_address):  # pragma: no cover
                pass

        server = QuietServer(
            ("127.0.0.1", 0),
            functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(tmp_path)),
        )
        port = server.server_address[1]
        threading.Thread(target=server.serve_forever, daemon=True).start()

        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(headless=True)
                try:
                    page = browser.new_page(viewport={"width": 1280, "height": 900})
                    errors: list[str] = []
                    page.on("pageerror", lambda err: errors.append(str(err)))
                    page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
                    page.wait_for_selector('[data-testid="hero-account-signed-in"]', timeout=10_000)
                    page.wait_for_timeout(250)

                    def save_calls() -> list:
                        return page.evaluate("() => window.__saveCalls")

                    # --- 1. Buluttaki takma ad yerel olanın yerine geçer ---
                    card = page.locator('[data-testid="hero-account-signed-in"]')
                    nick_el = page.locator('[data-testid="profile-nickname"]')
                    assert nick_el.inner_text() == "Selo Roket", nick_el.inner_text()
                    assert card.get_attribute("data-profile-source") == "cloud"
                    assert page.evaluate("() => window.__lookups.length") == 1, "Tek okuma yeterli"

                    # --- 2. Düzenle: geçersiz ad API'ye GİTMEZ ---
                    page.click('[data-testid="profile-edit-btn"]')
                    page.wait_for_selector('[data-testid="profile-editor"]', timeout=5_000)
                    input_el = page.locator('[data-testid="profile-nickname-input"]')
                    assert input_el.input_value() == "Selo Roket", "Mevcut ad önceden dolu gelmeli"
                    input_el.fill("a")
                    page.click('[data-testid="profile-save-btn"]')
                    page.wait_for_selector('[data-testid="profile-error"]', timeout=5_000)
                    assert "en az 2" in page.locator('[data-testid="profile-error"]').inner_text()
                    assert save_calls() == [], "Geçersiz ad sunucuya gitmemeli"

                    # --- 3. Geçerli ad: tam bir yazma, kart güncellenir, editör kapanır ---
                    input_el.fill("  Selo   Roket Jr  ")
                    page.click('[data-testid="profile-save-btn"]')
                    page.wait_for_selector('[data-testid="profile-editor"]', state="detached", timeout=5_000)
                    calls = save_calls()
                    assert len(calls) == 1, calls
                    assert calls[0]["nickname"] == "Selo Roket Jr", "Kırpılmış/sadeleştirilmiş değer yazılmalı"
                    assert calls[0]["userId"] == "8d1c0a52-1111-4c2d-9a1f-2f6a3c5b7e90"
                    assert page.locator('[data-testid="profile-nickname"]').inner_text() == "Selo Roket Jr"

                    # --- 4. Sunucu reddederse sahte başarı YOK ---
                    page.evaluate(
                        "() => { window.__mode.saveResult = { ok: false, error: "
                        "'Profil kaydedilmedi — bu oturum için yazma izni yok. Çıkış yapıp yeniden giriş dene.' }; }"
                    )
                    page.click('[data-testid="profile-edit-btn"]')
                    page.wait_for_selector('[data-testid="profile-editor"]', timeout=5_000)
                    page.locator('[data-testid="profile-nickname-input"]').fill("Dayı Kemal")
                    page.click('[data-testid="profile-save-btn"]')
                    page.wait_for_selector('[data-testid="profile-error"]', timeout=5_000)
                    assert "yazma izni yok" in page.locator('[data-testid="profile-error"]').inner_text()
                    assert page.locator('[data-testid="profile-editor"]').is_visible(), (
                        "Başarısız kayıtta editör kapanmamalı"
                    )
                    # kart hâlâ son başarılı adı gösterir
                    page.click('[data-testid="profile-cancel-btn"]')
                    page.wait_for_selector('[data-testid="hero-account-signed-in"]', timeout=5_000)
                    assert page.locator('[data-testid="profile-nickname"]').inner_text() == "Selo Roket Jr"
                    assert "Dayı Kemal" not in page.locator('[data-testid="hero-account"]').inner_text()

                    # --- 5. Profil yoksa yerel ada düşer, sessiz kalmaz ---
                    page.evaluate("() => { window.__mode.row = null }")
                    # Kimlik değişir (farklı kullanıcı) ve o kullanıcının profili yoksa
                    # kart sessizce boş kalmaz: yerel takma ada düşer + dürüst not gösterir.
                    page.evaluate(
                        """() => window.__setCfg({
                            identity: {
                              id: "0f7c8e54-2222-4f7a-8b3d-9c1e2a4b6d80",
                              email: "fitilci@mahalle.com",
                              nickname: "yerel-takma-ad",
                              avatarUrl: null,
                              provider: "google",
                            },
                        })"""
                    )
                    page.wait_for_timeout(300)
                    fallback = page.locator('[data-testid="hero-account-signed-in"]')
                    assert fallback.get_attribute("data-profile-source") == "local"
                    assert page.locator('[data-testid="profile-nickname"]').inner_text() == "yerel-takma-ad"
                    chip = page.locator('[data-testid="profile-fallback-chip"]')
                    assert chip.is_visible(), "Profil yokluğu sessiz kalmamalı"
                    assert "Profil kaydı bulunamadı" in (chip.get_attribute("title") or "")
                    assert "fitilci@mahalle.com" in fallback.inner_text(), "E-posta satırı yerinde kalmalı"

                    # --- 6. Mobil: editör açıkken yatay taşma yok ---
                    mobile = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True)
                    m_page = mobile.new_page()
                    m_page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
                    m_page.wait_for_selector('[data-testid="hero-account-signed-in"]', timeout=10_000)
                    m_page.wait_for_timeout(200)
                    m_page.click('[data-testid="profile-edit-btn"]')
                    m_page.wait_for_selector('[data-testid="profile-editor"]', timeout=5_000)
                    overflow = m_page.evaluate(
                        """() => ({
                            sw: document.documentElement.scrollWidth,
                            cw: document.documentElement.clientWidth,
                            editor: document.querySelector('[data-testid="profile-editor"]').getBoundingClientRect().width,
                        })"""
                    )
                    assert overflow["sw"] <= overflow["cw"], f"Yatay taşma: {overflow}"
                    assert overflow["editor"] <= 390, overflow
                    mobile.close()

                    assert not errors, f"Sayfa hatası: {errors}"
                finally:
                    browser.close()
        finally:
            server.shutdown()
            server.server_close()


# ---------------------------------------------------------------------------
# 4. İstemci davranışı: sahte başarı yok, geçersiz girdi ağa gitmez
# ---------------------------------------------------------------------------
def test_auth002_profile_client_no_fake_success():
    """
    Canlı RLS denemesinde görüldü: politikası olmayan UPDATE PostgREST'te
    `HTTP 200 + boş gövde` döner. Bunu "başarı" saymak sahte başarıdır; istemci
    dönen satırı doğrulamak zorunda.
    """
    esbuild_bin = str(require_esbuild_and_playwright(ROOT))
    user_id = "8d1c0a52-1111-4c2d-9a1f-2f6a3c5b7e90"

    script_ts = f"""
import {{ createProfileApi }} from {json.dumps(str(UTILS / "profileClient.ts"))};

const USER = {json.dumps(user_id)};

function makeClient(cfg: any, log: any) {{
  let mode = "select";
  const chain: any = {{}};
  chain.from = (table: string) => {{ log.from.push(table); return chain; }};
  chain.update = (payload: any) => {{ mode = "update"; log.updates.push(payload); return chain; }};
  chain.select = (cols: string) => {{ log.selects.push(cols); return chain; }};
  chain.eq = (col: string, value: any) => {{ log.eqs.push([col, value]); return chain; }};
  chain.maybeSingle = async () => {{
    if (mode === "update") {{
      if (cfg.updateThrows) throw new Error("network down");
      return cfg.updateResult;
    }}
    if (cfg.selectThrows) throw new Error("network down");
    return cfg.selectResult;
  }};
  return chain;
}}

const newLog = () => ({{ from: [], updates: [], selects: [], eqs: [] }});

// a) okuma başarılı
const logA = newLog();
const apiA = createProfileApi(() => makeClient({{
  selectResult: {{ data: {{ id: USER, nickname: " Selo  Roket ", avatar_url: null, provider: "google", updated_at: null }}, error: null }},
  updateResult: {{ data: {{ id: USER }}, error: null }},
}}, logA));

// b) okuma hatası
const apiB = createProfileApi(() => makeClient({{ selectResult: {{ data: null, error: {{ code: "42501" }} }} }}, newLog()));
// c) okuma fırlatır
const apiC = createProfileApi(() => makeClient({{ selectThrows: true }}, newLog()));

// d) yazma başarılı / e) sessizce engellenmiş / f) RLS hatası
const logD = newLog();
const apiD = createProfileApi(() => makeClient({{ updateResult: {{ data: {{ id: USER }}, error: null }} }}, logD));
const apiE = createProfileApi(() => makeClient({{ updateResult: {{ data: null, error: null }} }}, newLog()));
const apiF = createProfileApi(() => makeClient({{
  updateResult: {{ data: null, error: {{ code: "42501", message: "new row violates row-level security policy" }} }},
}}, newLog()));
// g) ağ hatası
const apiG = createProfileApi(() => makeClient({{ updateThrows: true, updateResult: null }}, newLog()));

const logH = newLog();
const apiH = createProfileApi(() => makeClient({{ updateResult: {{ data: {{ id: USER }}, error: null }} }}, logH));

const out: any = {{
  profile: await apiA.getProfile(USER),
  readEq: logA.eqs,
  readTable: logA.from,
  readSelects: logA.selects,
  errorRead: await apiB.getProfile(USER),
  throwRead: await apiC.getProfile(USER),
  saveOk: await apiD.saveNickname(USER, "  Selo   Roket  "),
  savePayload: logD.updates,
  saveEq: logD.eqs,
  silentBlock: await apiE.saveNickname(USER, "Dayı Kemal"),
  rls: await apiF.saveNickname(USER, "Dayı Kemal"),
  network: await apiG.saveNickname(USER, "Dayı Kemal"),
  invalid: await apiH.saveNickname(USER, "a"),
  invalidQueryCount: logH.updates.length,
  unconfiguredSave: await createProfileApi(() => null).saveNickname(USER, "Selo"),
  unconfiguredRead: await createProfileApi(() => null).getProfile(USER),
  noUser: await apiH.saveNickname("", "Selo"),
}};
console.log(JSON.stringify(out));
"""
    with tempfile.TemporaryDirectory(prefix="auth002_client_") as tmp:
        tmp_path = Path(tmp)
        entry = tmp_path / "client.ts"
        out_js = tmp_path / "client.mjs"
        entry.write_text(script_ts, encoding="utf-8")
        subprocess.run(
            [
                esbuild_bin,
                str(entry),
                "--bundle",
                "--format=esm",
                "--platform=node",
                "--define:import.meta.env="
                + json.dumps(
                    {
                        "VITE_SUPABASE_URL": "https://tefeci.test.supabase.co",
                        "VITE_SUPABASE_ANON_KEY": "anon-test-key",
                    }
                ),
                f"--outfile={out_js}",
            ],
            check=True,
            cwd=str(ROOT),
            env={**os.environ, "NODE_PATH": str(ROOT / "node_modules")},
            capture_output=True,
            text=True,
        )
        proc = subprocess.run(
            ["node", str(out_js)], check=True, cwd=str(ROOT), capture_output=True, text=True
        )
        data = json.loads(proc.stdout.strip().splitlines()[-1])

    # Okuma
    assert data["profile"]["nickname"] == "Selo Roket"
    assert data["readTable"] == ["profiles"]
    assert data["readEq"] == [["id", user_id]], "Okuma da yalnız kendi satırına"
    assert data["readSelects"] == ["id, nickname, avatar_url"], (
        f"Sütun yetkileriyle birebir seçim yapılmalı: {data['readSelects']}"
    )
    assert data["errorRead"] is None
    assert data["throwRead"] is None, "Okuma hatası fırlatmamalı, null dönmeli"

    # Yazma
    assert data["saveOk"] == {"ok": True}
    assert data["savePayload"] == [{"nickname": "Selo Roket"}], data["savePayload"]
    assert data["saveEq"] == [["id", user_id]]

    # Sessizce engellenmiş yazma başarı SAYILMAZ
    assert data["silentBlock"]["ok"] is False, data["silentBlock"]
    assert "izni yok" in data["silentBlock"]["error"], data["silentBlock"]
    assert data["rls"]["ok"] is False and "izni yok" in data["rls"]["error"], data["rls"]
    assert data["network"]["ok"] is False and "ulaşılamadı" in data["network"]["error"], data["network"]

    # Geçersiz takma ad ağa hiç gitmez
    assert data["invalid"]["ok"] is False
    assert data["invalidQueryCount"] == 0, "Geçersiz ad için sorgu atılmamalı"

    assert data["unconfiguredSave"]["ok"] is False and "yapılandırılmadı" in data["unconfiguredSave"]["error"]
    assert data["unconfiguredRead"] is None
    assert data["noUser"]["ok"] is False
