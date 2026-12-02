"""FAZ C1-C2 — Tefeci ekonomisi (sermaye + itibar + maliyetli komutlar).

Kabul (TEFECI_TODO_YENI_ISLER.md → FAZ C1-C2):
  * komut maliyeti düşülüyor (SEND_ENFORCER -250, FORCE_CLOSE rep -3, ...),
  * sermaye negatif olamaz, itibar 0-100 aralığına kilitli,
  * RESTRUCTURE faizi düşürür + teminat alır,
  * FORGIVE borcu siler (default_loss'a yazar), itibar +15,
  * ROE = kâr / sermaye,
  * `tefeci_ledger` tablosu yalnız sahibine açık (anon yok → A2 403 korunur).

Test-önce: bu dosya `tefeci_economy.py` yazılmadan önce kırmızıydı.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

from src.backend.tefeci_economy import (
    COST_RULES,
    DEFAULT_CAPITAL,
    DEFAULT_REPUTATION,
    TefeciState,
    apply_command,
    clamp_reputation,
    compute_roe,
    restructure_terms,
)

REPO = Path(__file__).resolve().parent.parent
MIGRATIONS = REPO / "supabase" / "migrations"
BACKEND = REPO / "src" / "backend"


def _state(**kw) -> TefeciState:
    base = dict(
        capital=DEFAULT_CAPITAL,
        reputation=DEFAULT_REPUTATION,
        total_lent=0.0,
        total_collected=0.0,
        default_loss=0.0,
    )
    base.update(kw)
    return TefeciState(**base)


def test_cost_rules_match_spec():
    assert DEFAULT_CAPITAL == 10_000.0
    assert DEFAULT_REPUTATION == 50.0
    assert COST_RULES["SEND_ENFORCER"].capital_delta == -250.0
    assert COST_RULES["DOUBLE_INTEREST"].reputation_delta == -5.0
    assert COST_RULES["COLLECT_DEBT"].reputation_delta == 2.0
    assert COST_RULES["FORCE_CLOSE"].reputation_delta == -3.0
    assert COST_RULES["FORGIVE"].reputation_delta == 15.0
    assert COST_RULES["DOUBLE_INTEREST"].requires_overdue is True


def test_double_interest_only_when_overdue():
    state = _state()
    blocked = apply_command(state, "DOUBLE_INTEREST", overdue=False)
    assert blocked.ok is False, "vade aşımı yokken faiz katlanmamalı"
    assert blocked.state.reputation == state.reputation

    allowed = apply_command(state, "DOUBLE_INTEREST", overdue=True)
    assert allowed.ok is True
    assert allowed.state.reputation == 45.0


def test_send_enforcer_cost_and_insufficient_capital():
    rich = apply_command(_state(), "SEND_ENFORCER")
    assert rich.ok is True
    assert rich.state.capital == 9_750.0

    poor = apply_command(_state(capital=100.0), "SEND_ENFORCER")
    assert poor.ok is False, "sermaye yetmiyorsa komut reddedilmeli"
    assert poor.state.capital == 100.0, "reddedilen komut sermayeyi değiştirmemeli"
    assert "sermaye" in poor.error.lower()


def test_collect_debt_adds_capital_and_reputation():
    result = apply_command(_state(), "COLLECT_DEBT", amount=500.0)
    assert result.ok is True
    assert result.state.capital == 10_500.0
    assert result.state.total_collected == 500.0
    assert result.state.reputation == 52.0


def test_issue_debt_cannot_exceed_capital():
    too_much = apply_command(_state(), "ISSUE_DEBT", amount=20_000.0)
    assert too_much.ok is False
    assert too_much.state.capital == 10_000.0

    ok = apply_command(_state(), "ISSUE_DEBT", amount=1_000.0)
    assert ok.ok is True
    assert ok.state.capital == 9_000.0
    assert ok.state.total_lent == 1_000.0


def test_capital_never_negative_and_reputation_clamped():
    state = _state(capital=300.0)
    first = apply_command(state, "SEND_ENFORCER")
    second = apply_command(first.state, "SEND_ENFORCER")
    third = apply_command(second.state, "SEND_ENFORCER")
    assert first.state.capital == 50.0
    assert second.ok is False and second.state.capital == 50.0
    assert third.state.capital >= 0.0

    assert clamp_reputation(-20) == 0.0
    assert clamp_reputation(140) == 100.0
    low = apply_command(_state(reputation=2.0), "FORCE_CLOSE")
    assert low.state.reputation == 0.0, "itibar 0'ın altına düşmemeli"
    high = apply_command(_state(reputation=95.0), "FORGIVE")
    assert high.state.reputation == 100.0, "itibar 100'ün üstüne çıkmamalı"


def test_restructure_terms_lowers_rate_and_takes_collateral():
    terms = restructure_terms(principal=2_000.0, interest_rate=0.20, duration_s=600, trader_balance=5_000.0)
    assert terms.interest_rate == pytest.approx(0.12), "faiz ×0.6"
    assert terms.duration_s == 900, "vade ×1.5"
    assert terms.collateral == pytest.approx(200.0), "anaparanın %10'u teminat"

    poor_trader = restructure_terms(principal=2_000.0, interest_rate=0.20, duration_s=600, trader_balance=50.0)
    assert poor_trader.collateral == pytest.approx(50.0), "teminat trader bakiyesini aşamaz"

    applied = apply_command(_state(), "RESTRUCTURE", amount=200.0)
    assert applied.state.capital == 10_200.0, "teminat tefecinin sermayesine geçer"


def test_forgive_clears_debt_into_default_loss():
    forgiven = apply_command(_state(), "FORGIVE", amount=1_500.0, overdue=True)
    assert forgiven.ok is True
    assert forgiven.state.default_loss == 1_500.0
    assert forgiven.state.reputation == 65.0
    assert forgiven.state.capital == 10_000.0


def test_roe_is_profit_over_capital():
    assert compute_roe(500.0, 10_000.0) == pytest.approx(0.05)
    assert compute_roe(-250.0, 10_000.0) == pytest.approx(-0.025)
    assert compute_roe(100.0, 0.0) == 0.0, "sermaye 0 iken sıfıra bölme olmamalı"


def test_migration_creates_tefeci_ledger_with_self_only_rls():
    """Kişisel defter RLS'i: yalnız sahibi. (Ev satırının okuma istisnası ayrı dosyada.)"""
    ledger_sql = MIGRATIONS / "20261203090000_tefeci_ledger.sql"
    assert ledger_sql.exists(), "tefeci_ledger migration dosyası yok"
    flat = re.sub(r"\s+", " ", ledger_sql.read_text(encoding="utf-8")).lower()

    assert "create table if not exists public.tefeci_ledger" in flat
    for column in ("capital", "reputation", "total_lent", "total_collected", "default_loss"):
        assert column in flat, f"kolon eksik: {column}"
    assert "enable row level security" in flat
    assert "auth.uid() = user_id" in flat, "yalnız sahibine açık politika şart"
    assert "to anon" not in flat and "for anon" not in flat, "anon politikası olmamalı"


def test_worker_wires_economy_and_new_commands():
    src = (BACKEND / "worker.py").read_text(encoding="utf-8")
    assert "tefeci_economy" in src, "worker ekonomi modülünü kullanmalı"
    for command in (
        "RESTRUCTURE",
        "SEIZE_COLLATERAL",
        "RESELL_DEBT",
        "FORGIVE",
        "COACH_LIMIT",
        "AUDIT_STRATEGY",
    ):
        assert f'"{command}"' in src, f"yeni komut worker'da ele alınmalı: {command}"
    assert "apply_command" in src, "komut maliyetleri tek kaynaktan (apply_command) uygulanmalı"


# --- C2.1: yeni komutların uçtan uca sözleşmesi --------------------------------

C2_COMMANDS = (
    "RESTRUCTURE",
    "SEIZE_COLLATERAL",
    "RESELL_DEBT",
    "FORGIVE",
    "COACH_LIMIT",
    "AUDIT_STRATEGY",
)


def test_policy_allows_c2_commands_for_authenticated_only():
    migration = MIGRATIONS / "20261203091000_tefeci_commands.sql"
    assert migration.exists(), "C2.1 komut politikası migration'ı yok"
    sql = migration.read_text(encoding="utf-8")
    flat = re.sub(r"\s+", " ", sql).lower()
    for command in C2_COMMANDS:
        assert f"'{command.lower()}'" in flat, f"politika komutu tanımıyor: {command}"
    assert "to authenticated" in flat
    assert "to anon" not in flat and "for anon" not in flat, "anon komut atamamalı (A2)"


def test_client_command_type_matches_policy():
    src = (REPO / "src" / "frontend" / "utils" / "supabase.ts").read_text(encoding="utf-8")
    union = src.split("export type CommandType", 1)[1].split(";", 1)[0]
    for command in C2_COMMANDS:
        assert f'"{command}"' in union, f"CommandType eksik: {command}"


def test_house_ledger_is_readable_but_not_writable_by_player():
    sql = (MIGRATIONS / "20261203090000_tefeci_ledger.sql").read_text(encoding="utf-8")
    cmds = (MIGRATIONS / "20261203091000_tefeci_commands.sql").read_text(encoding="utf-8")
    flat = re.sub(r"\s+", " ", sql).lower()
    flat_cmds = re.sub(r"\s+", " ", cmds).lower()
    # Ev defteri satırı oyunculara açık (panel sermaye/itibar gösterir)...
    assert "tefeci_ledger_select_house" in flat_cmds
    assert "using (user_id is null)" in flat_cmds
    # ...ama yazma politikaları yalnız sahibine: ev satırı oyuncuya kapalı.
    update_policies = [seg for seg in flat.split(";") if "for update" in seg]
    assert update_policies, "update politikası bulunmalı"
    for seg in update_policies:
        assert "auth.uid() = user_id" in seg, "yazma yolu sahiplik şartına bağlı olmalı"


def test_coach_limit_ceiling_expires_after_three_trades():
    from src.backend.traders.mehmet import FitilciMehmet

    trader = FitilciMehmet()
    trader.params["max_lev"] = 50.0
    ceiling = trader.apply_lev_ceiling(pct_of_max=0.8, trades=3)
    assert ceiling == pytest.approx(40.0)

    assert trader.adjust_leverage(60) == 40, "ilk işlem tavana çekilmeli"
    assert trader.adjust_leverage(60) == 40
    assert trader.adjust_leverage(60) == 40
    assert trader.adjust_leverage(60) == 60, "3 işlem sonra tavan kalkmalı"
    assert trader.lev_ceiling == 0.0


def test_resell_discount_and_status_semantics():
    """RESELL_DEBT borçluyu değiştirmez, alacağı iskontoyla kapatır (C2.1)."""
    from src.backend import worker

    assert 0 < worker.RESELL_DISCOUNT < 1
    src = (BACKEND / "worker.py").read_text(encoding="utf-8")
    resell_block = src.split('elif ev_type == "RESELL_DEBT":', 1)[1].split('elif ev_type == "FORGIVE"', 1)[0]
    assert "self.ledger.resell(debt.debt_id)" in resell_block
    assert "new_trader_id" not in resell_block, "borçlu değişmemeli"
    ledger_src = (BACKEND / "ledger.py").read_text(encoding="utf-8")
    assert '"devredildi"' in ledger_src


def test_edge_function_leaves_c2_commands_to_python_worker():
    """C2 komutları edge tarafında 'işlendi' işaretlenirse sessizce yutulur (A3)."""
    edge = (REPO / "supabase" / "functions" / "tefeci-worker" / "index.ts").read_text(
        encoding="utf-8"
    )
    marker = "PYTHON_ONLY_COMMANDS"
    assert marker in edge
    block = edge.split(marker, 1)[1].split("]);", 1)[0]
    for command in C2_COMMANDS:
        assert f'"{command}"' in block, f"edge {command} için beklemede bırakmalı"
    # claim'den ÖNCE atlanmalı
    claim = edge.index("for (const cmd of pending) {")
    skip = edge.index(f"{marker}.has(String(cmd.type", claim)
    claim_line = edge.index("processed: true", claim)
    assert skip < claim_line, "--processed=true işaretlemesinden önce atlanmalı"


def test_house_ledger_row_is_read_only_for_guests():
    """C1.1: ev defteri (user_id IS NULL) misafire SALT OKUNUR; yazma yolu yok."""
    path = MIGRATIONS / "20261203092000_tefeci_ledger_house_read_anon.sql"
    assert path.exists(), "ev defteri okuma migration'ı yok"
    flat = re.sub(r"\s+", " ", path.read_text(encoding="utf-8")).lower()
    assert "tefeci_ledger_select_house" in flat
    assert "to anon, authenticated" in flat
    assert "using (user_id is null)" in flat
    for forbidden in ("for insert", "for update", "for delete", "for all"):
        assert forbidden not in flat, f"ev satırı için yazma politikası olmamalı: {forbidden}"
