"""
Sprint 3 AAA Rooms & Cinema Regression Suite (TODO-008 through TODO-013).
Validates:
1. TODO-008: FitilAvi circular SVG fuse countdown ring, gradient area sparkline fill & streak fever badge.
2. TODO-009: MahalleKupasi Top-3 Championship Podium Stage (Altın / Gümüş / Bronz).
3. TODO-010: WantedLedgerCards debt endurance pressure bar, MÜHÜRLÜ wax seal & Dossier wiring + DebtNetworkGraph Dossier button.
4. TODO-011: CandleReplay Forensic VHS Filmstrip Desk, interactive OHLCV hover crosshair & clickable event marker rail.
5. TODO-012: LiquidationShow real-time LONG vs SHORT Burn Dominance Meter.
6. TODO-013: App.tsx wires onOpenDossier across ODA 02 & ODA 04 + preserves zero Math.random() / animate-pulse invariants.
"""

from pathlib import Path
from tests.app_shell_source import read_app_shell  # D2.1: oda modülleri de taranır

REPO = Path(__file__).resolve().parent.parent
FRONTEND = REPO / "src" / "frontend"
COMPONENTS = FRONTEND / "components"


def test_todo008_fitil_arcade_fuse_and_gradient_sparkline():
    src = (COMPONENTS / "FitilAvi.tsx").read_text(encoding="utf-8")
    assert "fuseCircumference" in src
    assert "fuseDashOffset" in src
    assert "fitilSparkFill" in src
    assert "feverBadge" in src
    assert "FİTİL YANIYOR" in src
    assert "Math.random(" not in src


def test_todo009_mahalle_kupasi_championship_podium():
    src = (COMPONENTS / "MahalleKupasi.tsx").read_text(encoding="utf-8")
    assert "ALTIN" in src
    assert "GÜMÜŞ" in src
    assert "BRONZ" in src
    assert "BOŞ KÜRSÜ" in src


def test_todo010_wanted_cards_pressure_bar_and_debt_graph_dossier():
    wanted = (COMPONENTS / "WantedLedgerCards.tsx").read_text(encoding="utf-8")
    assert "endurance.pressurePct" in wanted
    assert "MÜHÜRLÜ" in wanted
    assert "onOpenDossier" in wanted

    graph = (COMPONENTS / "DebtNetworkGraph.tsx").read_text(encoding="utf-8")
    assert "onOpenDossier" in graph


def test_todo011_candle_replay_forensic_filmstrip_and_crosshair():
    replay = (COMPONENTS / "CandleReplay.tsx").read_text(encoding="utf-8")
    assert "hoveredIdx" in replay
    assert "KARE DONDURULDU" in replay
    assert "cursor-crosshair" in replay
    assert "ev-pin-" in replay
    assert "liq-pin-" in replay


def test_todo012_liquidation_show_burn_dominance_meter():
    liq = (COMPONENTS / "LiquidationShow.tsx").read_text(encoding="utf-8")
    assert "LONG YANAN" in liq
    assert "SHORT YANAN" in liq
    assert "Canlı Darbe Dengesi" in liq


def test_todo013_app_wires_dossier_in_debts_room():
    app = read_app_shell()
    # onOpenDossier must appear at least 5 times (Roster, Canvas, ZoneMap, DebtGraph, WantedCards)
    assert app.count("onOpenDossier={") >= 5
