"""Sprint 1 Visual Experience Overhaul regression guards (TODO-VIS-001, 002, 006, 005, 003)."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / "src" / "frontend"
COMPONENTS = FRONTEND / "components"
UTILS = FRONTEND / "utils"


def test_vis001_bundle_split_lazy_confetti_and_mobile_felt():
    app_src = (FRONTEND / "App.tsx").read_text(encoding="utf-8")
    social_src = (COMPONENTS / "KahvehaneSocialDeck.tsx").read_text(encoding="utf-8")
    iso_src = (COMPONENTS / "IsometricKahvehaneCanvas.tsx").read_text(encoding="utf-8")
    confetti_util = (UTILS / "confetti.ts").read_text(encoding="utf-8")

    # Eager canvas-confetti import must not remain in App.tsx or KahvehaneSocialDeck.tsx
    assert 'from "canvas-confetti"' not in app_src
    assert 'from "canvas-confetti"' not in social_src
    assert 'import("canvas-confetti")' in confetti_util
    assert "fireConfetti" in app_src and "fireConfetti" in social_src

    # Key heavy panels & modals must remain React.lazy split
    for comp in [
        "LiveCandlestickBoard",
        "IsometricKahvehaneCanvas",
        "CandleReplay",
        "KahvehaneSocialDeck",
        "FitilAvi",
        "AudioVisualSettingsSheet",
        "TraderDossierSheet",
        "LoanModal",
        "DebtLedger",
    ]:
        assert f"const {comp} = React.lazy(" in app_src, f"{comp} must stay React.lazy split"

    # Mobile felt asset must be wired & exist in public/scenes/
    assert "/scenes/kahvehane-table-felt-mobile.webp" in iso_src
    assert (ROOT / "public" / "scenes" / "kahvehane-table-felt-mobile.webp").is_file()


def test_vis002_compact_hud_and_non_occluding_speaker_pill():
    hud_src = (COMPONENTS / "ActiveSpeakerHud.tsx").read_text(encoding="utf-8")
    header_src = (COMPONENTS / "TerminalHeader.tsx").read_text(encoding="utf-8")
    app_src = (FRONTEND / "App.tsx").read_text(encoding="utf-8")

    # ActiveSpeakerHud docked bottom-right on desktop with minimize/expand controls
    assert "lg:right-5" in hud_src
    assert "minimized" in hud_src and "expanded" in hud_src
    assert "aria-expanded" in hud_src
    # TerminalHeader stays single-row on desktop (lg:flex-nowrap)
    assert "lg:flex-nowrap" in header_src
    # Entering terminal resets scroll to top so mobile lands cleanly above the fold
    assert "window.scrollTo({ top: 0" in app_src


def test_vis006_oda01_single_toolbar_and_modular_3tab_deck():
    app_src = (FRONTEND / "App.tsx").read_text(encoding="utf-8")
    chart_src = (COMPONENTS / "LiveCandlestickBoard.tsx").read_text(encoding="utf-8")

    assert "hideExternalSelector" in chart_src
    assert "hideExternalSelector" in app_src
    assert "marketSubTab" in app_src
    assert "liqPanelTab" in app_src
    assert 'aria-label="Piyasa alt panelleri"' in app_src


def test_vis005_oda04_three_drawer_vault_and_paginated_portrait_ledger():
    app_src = (FRONTEND / "App.tsx").read_text(encoding="utf-8")
    ledger_src = (COMPONENTS / "DebtLedger.tsx").read_text(encoding="utf-8")

    assert "vaultDrawer" in app_src
    assert 'aria-label="Tefeci kasası çekmeceleri"' in app_src
    assert "const PAGE_SIZE = 20;" in ledger_src
    assert "getTraderAvatarSrc" in ledger_src
    assert "Sonraki" in ledger_src and "Önceki" in ledger_src


def test_vis003_room_atmosphere_calibration_and_guarded_ambient_canvas():
    bg_src = (COMPONENTS / "AtmosphereBackdrop.tsx").read_text(encoding="utf-8")

    assert "useCanvasLifecycle" in bg_src
    assert "RoomAmbientCanvas" in bg_src
    assert "prefers-reduced-motion: reduce" in bg_src
    assert "(min-width: 768px)" in bg_src
    assert 'quality !== "low"' in bg_src
    assert "Math.random(" not in bg_src
