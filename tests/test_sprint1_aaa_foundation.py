"""
Sprint 1 AAA Visual Experience Regression Suite (TODO-003, TODO-001, TODO-002).
Validates:
1. TODO-003: All 4 Canvas components use unified useCanvasLifecycle + FPS watchdog,
   and .hazard-tape-banner text is protected inside high-contrast .hazard-tape-capsule.
2. TODO-001: All 5 rooms (market, traders, fitil, debts, replay) have distinct CSS tokens,
   architectural surface textures, room themes, balanced AtmosphereBackdrop veils,
   RoomHeaderBanner, and room-coded TerminalHeader + BottomNav.
3. TODO-002: Tab 1 (market) eliminates all duplicated secondary room modules,
   keeps <= 2 custom canvases mounted, and routes Kahvehane/Debt/Fitil rooms cleanly.
"""

from pathlib import Path
import re
from tests.app_shell_source import read_app_shell  # D2.1: oda modülleri de taranır

REPO = Path(__file__).resolve().parent.parent
FRONTEND = REPO / "src" / "frontend"
COMPONENTS = FRONTEND / "components"


def test_todo003_all_four_canvases_use_unified_lifecycle_hook():
    canvas_components = [
        "HeroAmbientCanvas.tsx",
        "IsometricKahvehaneCanvas.tsx",
        "OrderbookDepthVisualizer.tsx",
        "LiquidationRadarVisualizer.tsx",
    ]
    for name in canvas_components:
        src = (COMPONENTS / name).read_text(encoding="utf-8")
        assert "useCanvasLifecycle" in src, f"{name} must wire shared useCanvasLifecycle"
        assert "lifecycle.isPaused()" in src, f"{name} must pause via lifecycle.isPaused()"
        assert "lifecycle.reportFrame(" in src, f"{name} must feed shared FPS watchdog"
        assert "lifecycle.syncBackingStore(" in src, f"{name} must sync DPR via lifecycle"

    hook_src = (FRONTEND / "utils" / "useCanvasLifecycle.ts").read_text(encoding="utf-8")
    assert "IntersectionObserver" in hook_src
    assert "ResizeObserver" in hook_src
    assert "visibilitychange" in hook_src
    assert "cinematicDirector.reportObservedFps" in hook_src


def test_todo003_hazard_tape_banner_uses_high_contrast_capsule():
    css = (FRONTEND / "index.css").read_text(encoding="utf-8")
    assert ".hazard-tape-capsule" in css

    iso_src = (COMPONENTS / "IsometricKahvehaneCanvas.tsx").read_text(encoding="utf-8")
    assert "hazard-tape-capsule" in iso_src
    # Ensure bare unreadable black text directly on hazard-tape-banner is gone
    assert 'hazard-tape-banner flex items-center justify-center gap-2 px-3 py-1.5 text-center font-mono text-[11px] font-black tracking-wider text-black' not in iso_src

    wanted_src = (COMPONENTS / "WantedLedgerCards.tsx").read_text(encoding="utf-8")
    assert "hazard-tape-capsule" in wanted_src


def test_todo001_five_room_visual_identity_system_wired():
    rooms = ["market", "traders", "fitil", "debts", "replay"]

    css = (FRONTEND / "index.css").read_text(encoding="utf-8")
    for room in rooms:
        assert f'[data-room="{room}"]' in css, f"Missing CSS room token for {room}"
        assert f".tao-room-texture-{room}" in css, f"Missing architectural texture for {room}"

    themes_src = (FRONTEND / "utils" / "roomThemes.ts").read_text(encoding="utf-8")
    for room in rooms:
        assert f'id: "{room}"' in themes_src

    backdrop_src = (COMPONENTS / "AtmosphereBackdrop.tsx").read_text(encoding="utf-8")
    for room in rooms:
        assert f"tao-room-texture-{room}" in backdrop_src

    header_src = (COMPONENTS / "TerminalHeader.tsx").read_text(encoding="utf-8")
    assert "ROOM_THEMES" in header_src and "ROOM_ORDER" in header_src

    nav_src = (COMPONENTS / "BottomNav.tsx").read_text(encoding="utf-8")
    assert "ROOM_THEMES" in nav_src

    banner_src = (COMPONENTS / "RoomHeaderBanner.tsx").read_text(encoding="utf-8")
    assert "ROOM_THEMES" in banner_src

    app_src = read_app_shell()
    assert "data-room={activeTab}" in app_src
    assert "<RoomHeaderBanner" in app_src


def test_todo002_market_tab_deduplicated_and_canvas_budget_capped():
    app_src = read_app_shell()

    # Extract only the Tab 1 (activeTab === "market") JSX block
    m = re.search(
        r'activeTab === "market" && \((.*?)\n\s*\)\}\s*\n\s*\{/\* TAB 2:',
        app_src,
        flags=re.S,
    )
    assert m, "Could not locate Tab 1 (market) JSX block in App.tsx"
    market_jsx = m.group(1)
    # D2.1: ODA 01'in görsel gövdesi `rooms/RoomPiyasa.tsx`'e taşındı. Kanvas bütçesi
    # ve "tekrar panel yok" kuralları kaybolmasın diye oda modülü de aynı metne eklenir.
    market_jsx += (FRONTEND / "rooms" / "RoomPiyasa.tsx").read_text(encoding="utf-8")

    # None of the 8 duplicated secondary modules should appear in Tab 1 anymore
    forbidden_in_market = [
        "<IsometricKahvehaneCanvas",
        "<PlayerSeatDesk",
        "<PatronCareerPanel",
        "<TraderIntelligenceDashboard",
        "<TraderRacetrackGauge",
        "<YeraltiKahvehaneMap",
        "<EconomicSimulationSuite",
        "<LiveQuotesTicker",
        "<DebtEndurancePanel",
        "{debtNetworkGraphSection}",
        "{wantedLedgerSection}",
    ]
    for token in forbidden_in_market:
        assert token not in market_jsx, f"Duplicated panel {token} must not be rendered inside Tab 1 (market)"

    # Tab 1 keeps its 2 core market canvases
    assert "<OrderbookDepthVisualizer" in market_jsx
    assert "<LiquidationRadarVisualizer" in market_jsx

    # IsometricKahvehaneCanvas must be mounted exactly once across the entire App (inside Tab 2 traders)
    assert app_src.count("<IsometricKahvehaneCanvas") == 1
    assert app_src.count("<PlayerSeatDesk") == 1
    assert app_src.count("<PatronCareerPanel") == 1
    assert app_src.count("<YeraltiKahvehaneMap") == 1
    assert app_src.count("<TraderIntelligenceDashboard") == 1


def test_app_zero_react_hooks_after_hero_early_return():
    """Guard against React Error #310 (hooks rendered conditionally after `if (!entered)` early return)."""
    app_src = read_app_shell()
    idx = app_src.index("<HeroGate")
    after_early_return = app_src[idx:]
    hook_hits = re.findall(r"\buse(?:State|Effect|Memo|Callback|Ref)\s*\(", after_early_return)
    assert hook_hits == [], f"React hooks found after `<HeroGate` early return: {hook_hits}"

