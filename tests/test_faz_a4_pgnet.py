"""FAZ A4.1 — pg_net anlık komut tetiği sözleşmesi.

Belgedeki (`docs/review/TEFECI_TODO_YENI_ISLER.md`, A4.1) üç uyarısı doğrudan
test edilir, çünkü üçü de canlıda sessiz/yıkıcı hata üretir:

1. `WHEN (new.processed = false)` yoksa motorun kendi olayları (COMPOUND,
   REPAY_DEBT, CLOSE_POSITION…) tetiği yeniden çağırır → sonsuz döngü.
2. `jsonb_build_list()` diye bir fonksiyon YOK; yazılırsa migration patlar.
3. Anahtar migration'a gömülmemeli → Supabase Vault.

Ek olarak: kapsam yalnız **5 çekirdek komut**tur. C2 komutları (RESTRUCTURE,
FORGIVE…) edge function'da `PYTHON_ONLY_COMMANDS` ile atlanıyor; onları da
tetiklemek boşa HTTP olur (ve edge'i meşgul eder).
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
MIGRATIONS = REPO / "supabase" / "migrations"
SCHEMA = REPO / "supabase" / "schema.sql"
DISPATCH = MIGRATIONS / "20261203096000_tefeci_dispatch.sql"

CORE_COMMANDS = (
    "DOUBLE_INTEREST",
    "SEND_ENFORCER",
    "COLLECT_DEBT",
    "ISSUE_DEBT",
    "FORCE_CLOSE",
)
PYTHON_ONLY = (
    "RESTRUCTURE",
    "SEIZE_COLLATERAL",
    "RESELL_DEBT",
    "FORGIVE",
    "COACH_LIMIT",
    "AUDIT_STRATEGY",
)
WORKER_EVENT_TYPES = (
    "COMPOUND",
    "REPAY_DEBT",
    "CLOSE_POSITION",
    "OPEN_POSITION",
    "STRATEGY_ADAPTATION",
)


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def _sql_only(text: str) -> str:
    """Yorumları ayıkla: açıklama metni kural assert'lerini yanıltmasın."""
    return "\n".join(line.split("--")[0] for line in text.splitlines())


def _flat(text: str) -> str:
    return re.sub(r"\s+", " ", _sql_only(text)).lower()


def test_dispatch_migration_exists():
    assert DISPATCH.exists(), "A4.1 tetik migration'ı yok"


def test_pg_net_extension_and_trigger_shape():
    flat = _flat(_read(DISPATCH))
    assert "create extension if not exists pg_net" in flat
    assert "create or replace function public.dispatch_tefeci_command()" in flat
    assert "returns trigger" in flat
    assert "security definer" in flat
    assert "set search_path" in flat
    assert "after insert on public.events" in flat
    assert "for each row" in flat
    assert "execute function public.dispatch_tefeci_command()" in flat


def test_trigger_only_fires_for_unprocessed_core_commands():
    """Sonsuz döngü koruması: yalnız processed=false + 5 çekirdek komut."""
    flat = _flat(_read(DISPATCH))
    when = flat.split(" when (", 1)[1].split(" execute function", 1)[0]
    assert "new.processed = false" in when, "worker olayları tetiği yeniden çağırmamalı"
    for command in CORE_COMMANDS:
        assert f"'{command.lower()}'" in when, f"komut tetikte yok: {command}"
    for system_type in WORKER_EVENT_TYPES:
        assert system_type.lower() not in when, f"motor olayı tetiklememeli: {system_type}"
    for py_command in PYTHON_ONLY:
        assert py_command.lower() not in when, f"edge'in atladığı komut tetiklenmemeli: {py_command}"


def test_headers_use_jsonb_build_object_only():
    # Yorumlar ayıklanır: uyarı metni fonksiyon adını anıyor.
    src = _sql_only(_read(DISPATCH))
    assert "jsonb_build_object" in src
    assert "jsonb_build_list" not in src, "böyle bir fonksiyon yok — migration patlar"


def test_secrets_come_from_vault_not_from_source():
    src = _read(DISPATCH)
    assert "vault.decrypted_secrets" in src
    for name in ("tefeci_edge_url", "tefeci_edge_anon_key"):
        assert name in src, f"Vault sırrı beklenir: {name}"
    # Kaynağa gömülü sır yok
    assert "eyJ" not in src, "JWT migration'a gömülmemeli"
    assert "supabase.co/functions" not in src, "edge URL migration'a gömülmemeli"


def test_missing_secret_skips_dispatch_without_error():
    flat = _flat(_read(DISPATCH))
    assert "if edge_url is null or edge_key is null" in flat
    assert "return new" in flat, "sır yoksa olay akışı bozulmamalı"
    assert "raise warning" in flat, "sessiz atlama yerine uyarı"


def test_trigger_creation_is_idempotent():
    flat = _flat(_read(DISPATCH))
    assert "drop trigger if exists tefeci_dispatch_command_on_insert" in flat
    assert "create trigger tefeci_dispatch_command_on_insert" in flat


def test_schema_sql_mirrors_dispatch_trigger():
    flat = _flat(_read(SCHEMA))
    assert "public.dispatch_tefeci_command" in flat
    assert "tefeci_dispatch_command_on_insert" in flat


def test_edge_function_still_accepts_command_mode():
    """Tetik `mode=command` gönderiyor; edge bu modu tanımalı (tick atmasın)."""
    edge = _read(REPO / "supabase" / "functions" / "tefeci-worker" / "index.ts")
    assert '"command"' in edge
    assert 'mode === "command"' in edge


# --- Çift tetik koruması (canlı bulgu) --------------------------------------
# Canlıda `public.events` üzerinde ikinci bir eski tetik bulundu:
#   trg_dispatch_tefeci_command  WHEN (new.processed = false)   ← tüm tipler
# A4.1 tetiğiyle aynı fonksiyonu çağırdığı için tek INSERT **iki** HTTP
# isteği üretiyordu (net._http_response'da 8 ms arayla 2 satır). Ayrıca
# kapsamı dar olmadığı için belgedeki "sonsuz döngü" riskini taşıyordu.
# Repo'da hiçbir migration onu yaratmıyor → elle kalmış artık; temizlenmeli.

DEDUPE = MIGRATIONS / "20261203097000_tefeci_dispatch_dedupe.sql"
LEGACY = "trg_dispatch_tefeci_command"


def test_legacy_duplicate_trigger_is_not_created_by_any_migration():
    """Eski tetik repoda tanımlı olmalı ki migration'lar onu geri getirmesin."""
    for path in MIGRATIONS.glob("*.sql"):
        if path == DEDUPE:
            continue
        assert f"create trigger {LEGACY}" not in _flat(_read(path)), (
            f"{path.name} eski çift tetiği yeniden yaratıyor"
        )


def test_dedupe_migration_drops_legacy_trigger_idempotently():
    assert DEDUPE.exists(), "çift tetiği düşüren migration eksik"
    flat = _flat(_read(DEDUPE))
    assert f"drop trigger if exists {LEGACY} on public.events" in flat


def test_schema_sql_drops_legacy_trigger():
    flat = _flat(_read(SCHEMA))
    assert f"drop trigger if exists {LEGACY} on public.events" in flat
