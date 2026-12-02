"""FAZ C3 — tefeci ligi / kariyer basamakları sözleşmesi.

C3.1 `profiles + tefeci_ledger → kişisel sıralama`
C3.2 `weeklyLeague.ts ZATEN VAR → tefeci sermaye getirisine (ROE) göre sırala`
C3.3 `patronCareer.ts ZATEN VAR → tefeci kariyer basamaklarına bağla`

Repo deseni: ağ gerektirmeyen kaynak-izi + saf fonksiyon testleri. Lig tablosu
SQL'de, puanlama istemcide yaşıyor; bu testler üç katmanın (migration, schema.sql,
TS) aynı sözleşmeyi taşıdığını doğrular. Canlı RLS kanıtı ayrı adımda (supabase
connector) yapılır.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

from src.backend.tefeci_economy import compute_roe

REPO = Path(__file__).resolve().parents[1]
MIGRATIONS = REPO / "supabase" / "migrations"
SCHEMA = REPO / "supabase" / "schema.sql"
WEEKLY_TS = REPO / "src" / "frontend" / "utils" / "weeklyLeague.ts"
CAREER_TS = REPO / "src" / "frontend" / "utils" / "patronCareer.ts"
LEAGUE_TS = REPO / "src" / "frontend" / "utils" / "tefeciLeague.ts"
MASASI_TSX = REPO / "src" / "frontend" / "components" / "TefeciMasasi.tsx"


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def _flat(sql: str) -> str:
    return re.sub(r"\s+", " ", sql).lower()


# ----------------------------------------------------------------- C3.1 tablo


def test_migration_adds_tefeci_metrics_to_league_entries():
    path = MIGRATIONS / "20261203093000_tefeci_league.sql"
    assert path.exists(), "C3.1 lig migration'ı yok"
    flat = _flat(_read(path))
    assert "alter table public.weekly_league_entries" in flat
    for column in ("tefeci_roe", "tefeci_capital"):
        assert f"add column if not exists {column}" in flat, f"kolon eksik: {column}"
    # Eski istemciler kırılmasın: varsayılan 0 + NOT NULL.
    assert "double precision not null default 0" in flat


def test_tefeci_league_view_is_minimal_and_read_only():
    """Sıralama görünümü yalnız oyun metriklerini açar; yazma yolu yoktur."""
    path = MIGRATIONS / "20261203093000_tefeci_league.sql"
    flat = _flat(_read(path))
    assert "create or replace view public.tefeci_league" in flat
    # Kişisel defterlerin RLS'i görünümde de korunacaksa oyuncu başkalarını göremez;
    # bu yüzden definer görünüm + yalnız güvenli kolonlar.
    assert "security_invoker = off" in flat, "definer görünüm olmalı (aksi halde herkes yalnız kendini görür)"
    assert "grant select on public.tefeci_league to anon, authenticated" in flat
    # Görünümde açılan kolonlar
    for column in ("nickname", "capital", "reputation", "roe"):
        assert column in flat, f"görünüm kolonu eksik: {column}"
    # Asgari yüzey: joker kolon yok, açık liste var. (ROE ifadesi girdi olarak
    # default_loss okur; kural bunun ÇIKTI olarak açılmamasıdır.)
    assert "select *" not in flat, "joker select olmamalı"
    view_body = flat.split("create or replace view public.tefeci_league", 1)[1].split(
        "grant select", 1
    )[0]
    assert " as roe" in view_body
    # Yazma yolu yok
    for verb in ("insert", "update", "delete"):
        assert f"grant {verb}" not in flat, f"görünüm salt okunur olmalı: {verb}"


def test_schema_sql_mirrors_league_view():
    flat = _flat(_read(SCHEMA))
    assert "create or replace view public.tefeci_league" in flat
    assert "tefeci_roe" in flat and "tefeci_capital" in flat


def test_league_roe_formula_matches_backend():
    """ROE tek sözleşme: (tahsilat − silinen zarar) / sermaye. TS ve Python aynı."""
    sql = _flat(_read(MIGRATIONS / "20261203093000_tefeci_league.sql"))
    assert "total_collected - default_loss" in sql
    assert "capital > 0" in sql, "sermaye 0 iken sıfıra bölme olmamalı"
    assert compute_roe(500.0, 10_000.0) == pytest.approx(0.05)


# ------------------------------------------------------------- C3.2 puanlama


def test_weekly_score_weighs_tefeci_roe():
    src = _read(WEEKLY_TS)
    body = src.split("export function computeWeeklyLeagueScore", 1)[1].split("\nexport", 1)[0]
    assert "tefeciRoe" in body, "skor ROE'yi hesaba katmalı"
    assert "TEFECI_ROE_WEIGHT" in src, "ağırlık tek sabitte yaşamalı"
    assert "Math.min(TEFECI_ROE_CAP" in body or "TEFECI_ROE_CAP" in src, "ROE üstten sınırlanmalı"
    # Negatif ROE skoru cezalandırır ama toplam negatife düşmez.
    assert "Math.max(0," in body.split("tefeciRoe", 1)[1] or "clamp" in body
    assert "return Math.min(1_000_000" in body


def test_league_sync_writes_tefeci_metrics():
    src = _read(WEEKLY_TS)
    payload = src.split("const payload: WeeklyLeagueRow", 1)[1].split("};", 1)[0]
    assert "tefeci_roe:" in payload
    assert "tefeci_capital:" in payload
    assert "tefeciRoe" in src.split("export async function syncMyWeeklyLeagueEntry", 1)[1][:900]


# ----------------------------------------------------------- C3.3 kariyer


def test_career_stages_exist_and_are_monotonic():
    src = _read(CAREER_TS)
    assert "TEFECI_STAGES" in src
    stages = src.split("TEFECI_STAGES", 1)[1].split("];", 1)[0]
    capitals = [float(m) for m in re.findall(r"minCapital:\s*([0-9_]+)", stages)]
    assert len(capitals) >= 5, f"en az 5 basamak beklenir, bulunan: {capitals}"
    assert capitals == sorted(capitals), "basamak eşikleri artan olmalı"
    assert capitals[0] == 0, "ilk basamak 0 sermayeden başlamalı"


def test_career_stage_requires_reputation_floor():
    src = _read(CAREER_TS)
    assert "resolveTefeciStage" in src
    # İmza bloğu `}` ile bittiği için pencerenin tamamı alınır.
    block = src.split("export function resolveTefeciStage", 1)[1][:1600]
    assert "minReputation" in block, "itibar tabanı uygulanmalı"
    assert "reputation" in block


def test_career_stage_helper_is_pure_and_total():
    """Saf fonksiyon: her (sermaye, itibar) girdisinde bir basamak döner."""
    src = _read(CAREER_TS)
    # İmza bloğu `}` ile bittiği için pencerenin tamamı alınır.
    block = src.split("export function resolveTefeciStage", 1)[1][:1600]
    assert "Math.max" in block or "for (" in block
    assert "stages[0]" in block or "TEFECI_STAGES[0]" in block, "taban basamak garanti edilmeli"


# --------------------------------------------------------------- C3.1 UI


def test_tefeci_masasi_shows_league_table():
    assert LEAGUE_TS.exists(), "istemci lig okuma katmanı yok"
    league = _read(LEAGUE_TS)
    assert "tefeci_league" in league
    assert "fetchTefeciLeague" in league

    ui = _read(MASASI_TSX)
    assert "MAHALLE SIRALAMASI" in ui.upper(), "panelde sıralama bölümü görünmeli"
    assert "fetchTefeciLeague" in ui


# --------------------------------------- C3.1 oyuncu bazlı defter (worker)


class _FakeLedgerSync:
    """Ağsız SupabaseSync: defter satırlarını user_id anahtarıyla bellekte tutar."""

    def __init__(self) -> None:
        self.rows: dict[str | None, dict] = {}
        self.loaded: list[str | None] = []

    async def load_tefeci_ledger(self, user_id=None):
        self.loaded.append(user_id)
        return self.rows.get(user_id)

    async def save_tefeci_ledger(self, fields, user_id=None):
        self.rows[user_id] = dict(fields)

    async def insert_event(self, *args, **kwargs):
        return 1


@pytest.mark.asyncio
async def test_economy_is_booked_per_player_ledger():
    """C3.1: her oyuncunun sermayesi kendi defterinde; ev defteri karışmaz."""
    from src.backend.worker import TefeciWorker

    worker = TefeciWorker(symbols=("btcusdt",))
    sync = _FakeLedgerSync()
    worker.ledger.sync = sync

    assert await worker._charge("SEND_ENFORCER", trader_id="selo", user_id="u1") is True
    assert await worker._charge("SEND_ENFORCER", trader_id="selo", user_id="u2") is True

    assert sync.rows["u1"]["capital"] == pytest.approx(9_750.0)
    assert sync.rows["u2"]["capital"] == pytest.approx(9_750.0), "defterler birbirine karışmamalı"
    assert None not in sync.rows, "kişisel komut ev defterini yazmamalı"

    # Aynı oyuncunun ikinci komutu önceki bakiyeden düşer.
    assert await worker._charge("SEND_ENFORCER", trader_id="selo", user_id="u1") is True
    assert sync.rows["u1"]["capital"] == pytest.approx(9_500.0)
    assert sync.rows["u2"]["capital"] == pytest.approx(9_750.0)

    # Misafir (user_id yok) hâlâ ev defterine yazar.
    assert await worker._charge("SEND_ENFORCER", trader_id="selo") is True
    assert sync.rows[None]["capital"] == pytest.approx(9_750.0)


@pytest.mark.asyncio
async def test_rejected_command_does_not_touch_player_ledger():
    from src.backend.worker import TefeciWorker

    worker = TefeciWorker(symbols=("btcusdt",))
    sync = _FakeLedgerSync()
    sync.rows["u1"] = {"capital": 100.0, "reputation": 90.0}
    worker.ledger.sync = sync

    ok = await worker._charge("SEND_ENFORCER", trader_id="selo", user_id="u1")
    assert ok is False
    assert sync.rows["u1"]["capital"] == pytest.approx(100.0), "reddedilen komut deftere yazmamalı"
    assert "u1" not in [k for k in sync.rows if sync.rows[k] is None]


def test_process_command_reads_event_owner_for_economy():
    src = _read(REPO / "src" / "backend" / "worker.py")
    block = src.split("async def _process_command", 1)[1][:900]
    assert 'cmd.get("user_id")' in block, "komut sahibi olaydan okunmalı"
    assert "user_id=user_id" in src, "_charge çağrıları sahibi geçirmeli"


def test_league_nickname_has_stable_guest_fallback():
    """Misafir oyuncuların profili yok; sıralama okunaksız olmamalı."""
    path = MIGRATIONS / "20261203094000_tefeci_league_nicknames.sql"
    assert path.exists(), "takma ad yedeği migration'ı yok"
    flat = _flat(_read(path))
    assert "create or replace view public.tefeci_league" in flat
    assert "nullif(btrim(p.nickname), '')" in flat
    assert "'misafir '" in flat, "misafir yedeği olmalı"
    assert "substr(l.user_id::text" in flat
    # Yine salt okunur
    assert "grant select on public.tefeci_league to anon, authenticated" in flat
    assert "revoke all on public.tefeci_league from public" in flat


def test_personal_ledger_upsert_has_plain_unique_index():
    """CANLI HATA (12:16): `on_conflict=user_id` 42P10 verdi.

    Kısmi (WHERE user_id IS NOT NULL) unique index PostgREST'in ON CONFLICT
    çıkarımına uymuyor → motor kişisel defteri sessizce yazamıyordu. Çözüm:
    tam (kısmi olmayan) unique index; ev satırları NULL olduğu için çakışmaz.
    """
    path = MIGRATIONS / "20261203095000_tefeci_ledger_unique_user.sql"
    assert path.exists(), "unique index düzeltme migration'ı yok"
    # Yorumlar ayıklanır: açıklama metni kuralı yanlışlıkla düşürmemeli.
    sql = "\n".join(line.split("--")[0] for line in _read(path).splitlines())
    flat = _flat(sql)
    assert "drop index if exists public.tefeci_ledger_user_uidx" in flat
    assert "create unique index if not exists tefeci_ledger_user_uidx" in flat
    # Kısmi index tekrar gelmemeli
    assert "where user_id is not null" not in flat
