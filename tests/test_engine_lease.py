"""D1 — Motor kilidi (engine lease) sözleşmesi.

Ücretsiz 7/24 motor kararının güvenlik ağı: Python motoru GitHub Actions'ta
dilim dilim çalışırken Supabase edge function oyun mantığını çalıştırmamalı.
Bu dosya üç katmanı da bekler:

  1. migration — tablo, RLS, politika yokluğu, atomik claim/release fonksiyonları,
  2. Python — kilit almadan motoru başlatmama, yenileme, kapanışta bırakma,
  3. edge (TS) — tick'ten ÖNCE kilit kapısı + /health'in gerçek motoru söylemesi,
  4. workflow — 6 saat sınırının altında dilim + zincirleme + kilit ön kontrolü.
"""

import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "supabase" / "migrations" / "20261202120000_engine_lease.sql"
SCHEMA = ROOT / "supabase" / "schema.sql"
LEDGER = ROOT / "src" / "backend" / "ledger.py"
WORKER = ROOT / "src" / "backend" / "worker.py"
EDGE = ROOT / "supabase" / "functions" / "tefeci-worker" / "index.ts"
ENGINE_WF = ROOT / ".github" / "workflows" / "engine.yml"


def _read(path: pathlib.Path) -> str:
    return path.read_text(encoding="utf-8")


def _sql_code(sql: str) -> str:
    return "\n".join(line.split("--")[0] for line in sql.splitlines())


# ------------------------------------------------------------------ 1) migration


def test_migration_creates_single_row_lease_table():
    sql = _sql_code(_read(MIGRATION)).lower()
    assert "create table if not exists public.engine_lease" in sql
    assert "check (id = 1)" in sql, "kilit tek satır olmalı"
    for column in ("owner", "acquired_at", "renewed_at", "expires_at"):
        assert column in sql, f"engine_lease.{column} eksik"


def test_migration_locks_table_down_for_clients():
    sql = _sql_code(_read(MIGRATION)).lower()
    assert "alter table public.engine_lease enable row level security" in sql
    # Hiç politika yok → anon/authenticated erişemez; yalnız service_role (bypass).
    assert "create policy" not in sql
    assert "revoke all on public.engine_lease from anon, authenticated" in sql


def test_migration_claim_is_atomic_and_expires():
    sql = _sql_code(_read(MIGRATION)).lower()
    assert "create or replace function public.claim_engine_lease" in sql
    assert "on conflict (id) do update" in sql
    # Devralma koşulu: ya benim, ya süresi dolmuş.
    assert "where l.owner = excluded.owner or l.expires_at < now()" in sql
    assert "make_interval(secs => p_ttl_s)" in sql
    assert "revoke all on function public.claim_engine_lease" in sql


def test_migration_release_only_by_owner():
    sql = _sql_code(_read(MIGRATION)).lower()
    assert "create or replace function public.release_engine_lease" in sql
    assert "where id = 1 and owner = p_owner" in sql


# --------------------------------------------------------------------- 2) Python


def test_ledger_exposes_lease_rpc_calls():
    src = _read(LEDGER)
    assert "async def claim_engine_lease" in src
    assert "async def release_engine_lease" in src
    assert '"claim_engine_lease"' in src
    assert '"release_engine_lease"' in src
    # İstemci yoksa (yerel) kilit anlamsız → True; canlıda DB karar verir.
    assert "if self._client is None:\n            return True" in src


def test_worker_claims_lease_before_starting_engine():
    src = _read(WORKER)
    assert 'os.getenv("TAO_ENGINE_OWNER"' in src
    run_at = src.index("async def run(self, max_runtime_s")
    claim_at = src.index("claim_engine_lease", run_at)
    bootstrap_at = src.index("await self._bootstrap_state()", run_at)
    assert claim_at < bootstrap_at, "kilit, durum kurulumundan ÖNCE alınmalı"
    # Kilit alınamazsa motor yazmadan dönmeli.
    assert "Motor kilidi başkasında" in src


def test_worker_renews_lease_and_stops_when_lost():
    src = _read(WORKER)
    assert "async def _engine_lease_loop" in src
    loop_at = src.index("async def _engine_lease_loop")
    loop_body = src[loop_at : loop_at + 1200]
    assert "await asyncio.sleep(15)" in loop_body, "TTL 45 sn, yenileme 15 sn"
    assert "self._stop_event.set()" in loop_body, "kilit kaybedilirse motor durmalı"


def test_worker_releases_lease_on_shutdown():
    src = _read(WORKER)
    finally_at = src.index("            await self._checkpoint_state()")
    tail = src[finally_at : finally_at + 500]
    assert "release_engine_lease" in tail


# -------------------------------------------------------------------- 3) edge TS


def test_edge_reads_lease_before_running_game_logic():
    src = _read(EDGE)
    assert "async function readEngineLease" in src
    assert "pythonEngineLive" in src
    gate_at = src.index("if (pythonEngineLive) {")
    tick_at = src.index("await runAutonomousTick(db, tickers)")
    commands_at = src.index("await processPendingCommands(db, tickers)")
    assert gate_at < tick_at, "kilit kapısı tick'ten önce olmalı"
    assert gate_at < commands_at, "kilit kapısı komut işlemeden önce olmalı"


def test_edge_health_reports_real_engine():
    src = _read(EDGE)
    assert 'engine: pythonEngineLive ? "python-ci" : "tefeci-cloud-worker"' in src
    assert "delegated_to_python" in src


def test_edge_gate_is_fail_open_without_table():
    src = _read(EDGE)
    # Tablo yoksa eski davranış korunur (oyun durmaz).
    helper_at = src.index("async function readEngineLease")
    helper = src[helper_at : helper_at + 900]
    assert "return null" in helper
    assert "catch" in helper


# ---------------------------------------------------------------- 4) workflow


def test_engine_workflow_fits_the_six_hour_cap():
    wf = _read(ENGINE_WF)
    timeout = int(re.search(r"timeout-minutes:\s*(\d+)", wf).group(1))
    assert timeout <= 360, "GitHub-hosted job 6 saatte kesiliyor"
    default_minutes = int(re.search(r'default:\s*"(\d+)"', wf).group(1))
    assert default_minutes * 60 < timeout * 60, "dilim, job sınırından kısa olmalı"
    assert "TAO_ENGINE_OWNER: python-ci" in wf


def test_engine_workflow_chains_and_has_watchdog():
    wf = _read(ENGINE_WF)
    assert "engine.yml/dispatches" in wf, "dilim kendini yeniden başlatmalı"
    assert "actions: write" in wf, "dispatch için izin gerekli"
    assert "schedule:" in wf and "cron:" in wf, "watchdog cron şart"
    assert "concurrency:" in wf, "iki dilim aynı anda koşmasın"


def test_engine_workflow_skips_when_lease_is_live():
    wf = _read(ENGINE_WF)
    assert "engine_lease?select=owner,expires_at" in wf
    assert "skip={str(live).lower()}" in wf
    assert "steps.lease.outputs.skip != 'true'" in wf
