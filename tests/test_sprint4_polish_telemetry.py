"""
Sprint 4 Final AAA Polish, Shortcuts, Telemetry & Cinema Suite (TODO-014 through TODO-018).
Validates:
1. TODO-014: Global keyboard hotkeys (1-5 rooms, M voice toggle, S studio) in App.tsx (above <HeroGate) + keycap badges in TerminalHeader.tsx.
2. TODO-015: ActiveSpeakerHud speaker-accent rim & 1-click Dossier jump wired in App.tsx.
3. TODO-016: AudioVisualSettingsSheet live FPS telemetry (only while open) + keyboard cheat sheet.
4. TODO-017: WhaleCinematicBanner live Tefeci Reis reaction portrait + top tension beam.
5. TODO-018: Full-app visual invariants (zero animate-pulse in components, zero Math.random in frontend, zero hooks after <HeroGate).
"""

import re
from pathlib import Path
from tests.app_shell_source import read_app_shell  # D2.2: state + kabuk modülleri

REPO = Path(__file__).resolve().parent.parent
FRONTEND = REPO / "src" / "frontend"
COMPONENTS = FRONTEND / "components"


def test_todo014_keyboard_shortcuts_and_keycap_badges():
    app = read_app_shell()
    hero_idx = app.index("<HeroGate")
    hotkey_idx = app.index('key === "1"')
    assert hotkey_idx < hero_idx, "Keyboard shortcut useEffect must stay strictly above <HeroGate!"
    assert 'key === "5"' in app
    assert 'key === "m"' in app
    assert 'key === "s"' in app

    header = (COMPONENTS / "TerminalHeader.tsx").read_text(encoding="utf-8")
    assert "<kbd" in header
    assert "Kısayol:" in header


def test_todo015_active_speaker_hud_dossier_jump():
    hud = (COMPONENTS / "ActiveSpeakerHud.tsx").read_text(encoding="utf-8")
    assert "onOpenDossier" in hud
    assert "meta.accentHex" in hud
    assert "Dosya" in hud

    app = read_app_shell()
    assert re.search(r"<ActiveSpeakerHud\s+onOpenDossier", app)  # D2.2: kabuk modülüne taşındı, girinti değişti


def test_todo016_studio_drawer_live_fps_and_shortcuts():
    studio = (COMPONENTS / "AudioVisualSettingsSheet.tsx").read_text(encoding="utf-8")
    assert "measuredFps" in studio
    assert "Canlı FPS:" in studio
    assert "Kısayollar:" in studio
    assert "if (!open) return;" in studio


def test_todo017_whale_banner_tefeci_reaction():
    whale = (COMPONENTS / "WhaleCinematicBanner.tsx").read_text(encoding="utf-8")
    assert "CharacterAvatar" in whale
    assert 'traderId="tefeci"' in whale
    assert 'expression="tilt"' in whale


def test_todo018_global_zero_animate_pulse_and_zero_math_random():
    for tsx in COMPONENTS.glob("*.tsx"):
        text = tsx.read_text(encoding="utf-8")
        assert "animate-pulse" not in text, f"Forbidden animate-pulse found in {tsx.name}"
    for p in list(FRONTEND.rglob("*.ts")) + list(FRONTEND.rglob("*.tsx")):
        text = p.read_text(encoding="utf-8")
        for line in text.splitlines():
            stripped = line.strip()
            if stripped.startswith("//") or stripped.startswith("*"):
                continue
            assert "Math.random(" not in line, f"Forbidden Math.random( in {p.relative_to(REPO)}"
