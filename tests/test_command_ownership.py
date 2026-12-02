"""A2 — Komut sahipliği (S1: Supabase anonim oturum) sözleşmesi.

Ağ gerektirmeyen testler repodaki üç katmanı birlikte doğrular:
  1. migration (uygulanacak SQL),
  2. `schema.sql` (kurulumun doğruluk kaynağı),
  3. istemci (`pushCommand` + `commandIdentity`).
Ayrıca K2 güvencesi: sistem olaylarını yazan worker service-role anahtarı kullanır.

Canlı RLS kanıtı `TAO_EXPECT_A2_APPLIED=1` verilirse çalışır (migration uygulandıktan
sonra). O zamana kadar test "atlanır" — sahte yeşil üretmez.
"""

import os
import pathlib
import re

import pytest

ROOT = pathlib.Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "supabase" / "migrations" / "20261202090000_command_ownership.sql"
SCHEMA = ROOT / "supabase" / "schema.sql"
SUPABASE_TS = ROOT / "src" / "frontend" / "utils" / "supabase.ts"
IDENTITY_TS = ROOT / "src" / "frontend" / "utils" / "commandIdentity.ts"
EDGE_TS = ROOT / "supabase" / "functions" / "tefeci-worker" / "index.ts"

#: A2 çekirdek komutları — tarihsel migration (20261202090000) bu beşliyi taşır.
CORE_COMMAND_TYPES = (
    "DOUBLE_INTEREST",
    "SEND_ENFORCER",
    "COLLECT_DEBT",
    "ISSUE_DEBT",
    "FORCE_CLOSE",
)

#: FAZ C2.1 — maliyetli ekonomik kararlar (migration 20261203091000).
C2_COMMAND_TYPES = (
    "RESTRUCTURE",
    "SEIZE_COLLATERAL",
    "RESELL_DEBT",
    "FORGIVE",
    "COACH_LIMIT",
    "AUDIT_STRATEGY",
)

#: T-ILH-06 — pazarlık girişi (migration 20261204090000).
ILH06_COMMAND_TYPES = ("NEGOTIATE_LOAN",)

COMMAND_TYPES = CORE_COMMAND_TYPES + C2_COMMAND_TYPES + ILH06_COMMAND_TYPES


def _read(path: pathlib.Path) -> str:
    return path.read_text(encoding="utf-8")


def _sql_without_comments(sql: str) -> str:
    return "\n".join(line.split("--")[0] for line in sql.splitlines())


@pytest.fixture(scope="module")
def migration_sql() -> str:
    assert MIGRATION.exists(), "A2 migration dosyası yok"
    return _sql_without_comments(_read(MIGRATION))


@pytest.fixture(scope="module")
def schema_sql() -> str:
    return _sql_without_comments(_read(SCHEMA))


# --------------------------------------------------------------- 1) migration


def test_migration_adds_user_id_with_auth_fk(migration_sql):
    flat = " ".join(migration_sql.split()).lower()
    assert "alter table public.events" in flat
    assert "add column if not exists user_id uuid" in flat
    assert "references auth.users(id)" in flat
    assert "on delete set null" in flat  # hesap silinirse olay kalır, sahibi boşalır


def test_migration_replaces_anon_insert_policy(migration_sql):
    flat = " ".join(migration_sql.split())
    assert "drop policy if exists public_insert_commands" in flat
    # Kimliksiz insert'i kapatan yeni politika:
    assert "create policy authenticated_insert_commands" in flat
    assert "to authenticated" in flat
    assert "user_id = auth.uid()" in flat
    # eski `to anon, authenticated` insert yolu tekrar açılmamalı
    assert not re.search(r"for insert to anon", flat)


def test_migration_keeps_read_path_open_for_legacy_rows(migration_sql):
    """K1: eski `user_id is null` satırlar okunmaya devam eder."""
    flat = " ".join(migration_sql.split())
    assert "create policy public_read_events on public.events" in flat
    assert "for select to anon, authenticated using (true)" in flat


def test_migration_allows_only_the_five_real_commands(migration_sql):
    """A2 migration'ı tarihsel kayıttır: yalnız çekirdek beşliyi taşır."""
    for cmd in CORE_COMMAND_TYPES:
        assert f"'{cmd}'" in migration_sql
    assert "TRIGGER_TEST_TRADE" not in migration_sql
    assert "SIMULATE_WHALE" not in migration_sql


def test_c2_migration_adds_the_economic_commands():
    """FAZ C2.1: yeni komutlar ayrı migration'da, yine yalnız `authenticated`."""
    sql = (ROOT / "supabase" / "migrations" / "20261203091000_tefeci_commands.sql").read_text(
        encoding="utf-8"
    )
    for cmd in C2_COMMAND_TYPES:
        assert f"'{cmd}'" in sql
    assert "to authenticated" in sql
    assert not re.search(r"to anon", sql)


def test_migration_keeps_system_events_writable(migration_sql):
    """K2: service-role yazan sistem olayları için açık güvence."""
    flat = " ".join(migration_sql.split())
    assert "create policy system_events_insert" in flat
    assert "to service_role" in flat


# ------------------------------------------------------------------ 2) schema


def test_schema_sql_matches_the_migration(schema_sql):
    flat = " ".join(schema_sql.split())
    assert "user_id uuid references auth.users(id) on delete set null" in flat
    assert "public_insert_commands" not in flat
    assert "authenticated_insert_commands" in flat
    assert "user_id = auth.uid()" in flat
    assert "for select to anon, authenticated using (true)" in flat  # K1


def test_both_layers_list_the_same_command_types(schema_sql):
    for cmd in COMMAND_TYPES:
        assert f"'{cmd}'" in schema_sql
    # frontend tipi de aynı kümeyi taşımalı
    ts = _read(SUPABASE_TS)
    block = ts[ts.index("export type CommandType") : ts.index(";", ts.index("export type CommandType"))]
    found = set(re.findall(r'"([A-Z_]+)"', block))
    assert found == set(COMMAND_TYPES)


# ---------------------------------------------------------------- 3) istemci


def test_push_command_sends_owner_id():
    ts = _read(SUPABASE_TS)
    start = ts.index("export async function pushCommand")
    body = ts[start : start + 1200]
    assert "ensureCommandIdentity" in body
    assert "user_id: userId" in body
    # kimlik yoksa komut kaybolmaz (K3): geçiş penceresinde eski yol + kuyruk
    assert "queueCommand" in body
    assert body.count(".insert(") == 2, "kimlikli yol + geçiş yolu beklenir"


def test_guest_uses_anonymous_session_with_fallback():
    ts = _read(IDENTITY_TS)
    assert "signInAnonymously" in ts
    # K3: oturum kurulamazsa kuyruk devreye girer, oyun kilitlenmez
    assert "queueCommand" in ts and "flushQueuedCommands" in ts
    assert "catch" in ts  # hiçbir yol throw etmez


def test_edge_worker_writes_with_service_role(schema_is_ignored=None):
    """K2 ön koşulu: RLS sıkılaşınca sistem olayları yazılmaya devam eder."""
    assert "SUPABASE_SERVICE_ROLE_KEY" in _read(EDGE_TS)


# ------------------------------------------------------- 4) canlı RLS kanıtı


def _live_credentials() -> tuple[str, str]:
    """Canlı kanıt için URL + anon anahtarı. Önce ortam değişkeni, sonra .env.

    CI'da .env yok (gitignore) ama GitHub secret'ları ortam değişkeni olarak gelir;
    böylece aynı test hem yerelde hem CI'da çalışır.
    """
    url = os.environ.get("SUPABASE_URL")
    key = os.environ.get("VITE_SUPABASE_ANON_KEY") or os.environ.get("SUPABASE_ANON_KEY")
    if not (url and key):
        env = _read(ROOT / ".env")
        url = url or re.search(r"^SUPABASE_URL=(\S+)$", env, re.M).group(1).strip('"')
        key = key or re.search(r"^VITE_SUPABASE_ANON_KEY=(\S+)$", env, re.M).group(1).strip('"')
    return url.rstrip("/"), key


def _post(url: str, path: str, key: str, body: dict, bearer: str | None = None):
    import json
    import urllib.request

    request = urllib.request.Request(
        f"{url}{path}",
        data=json.dumps(body).encode(),
        method="POST",
        headers={
            "apikey": key,
            "Authorization": f"Bearer {bearer or key}",
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        },
    )
    return urllib.request.urlopen(request, timeout=20)


@pytest.mark.skipif(
    os.environ.get("TAO_EXPECT_A2_APPLIED") != "1",
    reason="canlı RLS kanıtı opt-in (TAO_EXPECT_A2_APPLIED=1)",
)
def test_live_anon_cannot_insert_commands():
    """Kimliksiz (oturumsuz) anon insert RLS ile reddedilir."""
    import urllib.error

    url, key = _live_credentials()
    with pytest.raises(urllib.error.HTTPError) as excinfo:
        _post(
            url,
            "/rest/v1/events",
            key,
            {
                "type": "COLLECT_DEBT",
                "trader_id": "selo",
                "message": "anon RLS kanıtı",
                "payload": {},
                "processed": False,
            },
        )
    assert excinfo.value.code in (401, 403)


@pytest.mark.skipif(
    os.environ.get("TAO_EXPECT_A2_APPLIED") != "1",
    reason="canlı RLS kanıtı opt-in (TAO_EXPECT_A2_APPLIED=1)",
)
def test_live_anonymous_session_can_insert_own_command():
    """Misafir akışı kapanmadı: anonim oturum kendi uid'i ile komut yazabilir.

    `processed: true` ile yazılır → worker bu satırı komut olarak işlemez, oyun
    durumu bozulmaz. Satır service-role anahtarı varsa silinir (RLS bypass).
    """
    import json
    import urllib.error
    import urllib.request

    url, key = _live_credentials()
    session = json.loads(_post(url, "/auth/v1/signup", key, {}).read().decode())
    uid = session["user"]["id"]
    token = session["access_token"]
    assert session["user"].get("is_anonymous") is True

    created = _post(
        url,
        "/rest/v1/events",
        key,
        {
            "type": "COLLECT_DEBT",
            "trader_id": "selo",
            "user_id": uid,
            "message": "anonim oturum A2 kanıtı",
            "payload": {"probe": "a2-ci"},
            "processed": True,
        },
        bearer=token,
    )
    rows = json.loads(created.read().decode())
    assert created.status == 201 and rows[0]["user_id"] == uid

    service_key = os.environ.get("SUPABASE_KEY")
    if service_key:
        delete = urllib.request.Request(
            f"{url}/rest/v1/events?id=eq.{rows[0]['id']}",
            method="DELETE",
            headers={"apikey": service_key, "Authorization": f"Bearer {service_key}"},
        )
        try:
            urllib.request.urlopen(delete, timeout=20).read()
        except urllib.error.HTTPError:  # temizlik best-effort
            pass
