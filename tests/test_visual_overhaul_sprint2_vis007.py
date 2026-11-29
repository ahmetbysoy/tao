"""Sprint 2 · TODO-VIS-007 Regression Tests (Pure-Python, CI-safe).

Covers ODA 03 Fitil Arenası Hierarchy Reform, Live Sparking FitilFuseCanvas,
Compact Collapsible MahalleKupasi Invite/Podium Strip, ?cup=XXXX Invite Priority,
and 6/6 Portrait-Enriched Tutarlılık Skor Panosu.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
FRONTEND = REPO / "src" / "frontend"
COMPONENTS = FRONTEND / "components"
AVATARS_DIR = REPO / "public" / "avatars"


def _strip_js_comments(src: str) -> str:
    src = re.sub(r"/\*[\s\S]*?\*/", "", src)
    src = re.sub(r"//.*", "", src)
    return src


def test_fitil_fuse_canvas_uses_lifecycle_pool_and_real_data():
    path = COMPONENTS / "FitilFuseCanvas.tsx"
    assert path.exists(), "FitilFuseCanvas.tsx must exist for TODO-VIS-007"
    raw = path.read_text(encoding="utf-8")
    code = _strip_js_comments(raw)

    # Mandatory shared canvas lifecycle & deterministic particle pool
    for token in (
        "useCanvasLifecycle",
        "lifecycle.isPaused()",
        "lifecycle.reportFrame(",
        "lifecycle.syncBackingStore(",
        "AmbientParticlePool",
        "prefers-reduced-motion: reduce",
        "sparkPrices",
        "entryPrice",
        "currentPrice",
        "remainingMs <= 3000",
        "lockFlashUntilMs",
        "compactHud",
    ):
        assert token in code, f"FitilFuseCanvas.tsx missing required token: {token}"

    # Strict prohibitions
    assert "Math.random(" not in code, "FitilFuseCanvas.tsx must NOT use Math.random("
    assert "animate-pulse" not in code, "FitilFuseCanvas.tsx must NOT use animate-pulse"


def test_fitil_avi_integrates_canvas_and_six_portrait_leaderboard():
    path = COMPONENTS / "FitilAvi.tsx"
    raw = path.read_text(encoding="utf-8")
    code = _strip_js_comments(raw)

    for token in (
        "<FitilFuseCanvas",
        "playerAvatarId",
        "playerNickname",
        "getPlayerAvatarSrc",
        'data-testid="fitil-consistency-leaderboard"',
        "<CharacterAvatar",
        "lockFlashUntilMs",
        # Preserved invariants
        "fuseCircumference",
        "fuseDashOffset",
        "fitilSparkFill",
        "feverBadge",
        "FİTİL YANIYOR",
        'recordPatronAction("fitil_win"',
    ):
        assert token in code, f"FitilAvi.tsx missing required token: {token}"

    assert "Math.random(" not in code, "FitilAvi.tsx must NOT use Math.random("
    assert "animate-pulse" not in code, "FitilAvi.tsx must NOT use animate-pulse"


def test_mahalle_kupasi_compact_strip_and_invite_auto_expand():
    path = COMPONENTS / "MahalleKupasi.tsx"
    raw = path.read_text(encoding="utf-8")
    code = _strip_js_comments(raw)

    for token in (
        "drawerOpen",
        "Boolean(initialInviteCode)",
        "setDrawerOpen(true)",
        'data-testid="mahalle-kupasi-toggle"',
        'data-testid="mahalle-kupasi-panel"',
        "aria-expanded",
        "Kupa Kur / Katıl",
        "Kürsüyü Aç",
        # Preserved podium invariants
        "ALTIN",
        "GÜMÜŞ",
        "BRONZ",
        "BOŞ KÜRSÜ",
    ):
        assert token in code, f"MahalleKupasi.tsx missing required token: {token}"

    assert "Math.random(" not in code, "MahalleKupasi.tsx must NOT use Math.random("
    assert "animate-pulse" not in code, "MahalleKupasi.tsx must NOT use animate-pulse"


def test_app_wires_player_seat_and_guards_oda03_above_fold():
    raw = (FRONTEND / "App.tsx").read_text(encoding="utf-8")
    code = _strip_js_comments(raw)

    assert "playerAvatarId={playerSeat.avatarId}" in code
    assert "playerNickname={playerSeat.nickname}" in code
    assert 'activeTab !== "debts" && activeTab !== "fitil" && darkPatternDesk' in code
    assert "initialInviteCode={initialInviteCupCode}" in code
    assert 'import("./components/FitilAvi")' in code
    assert 'import("./components/MahalleKupasi")' in code


def test_all_six_leaderboard_avatar_assets_exist_on_disk():
    required_avatars = [
        "selo.webp",
        "mehmet.webp",
        "nuri.webp",
        "kemal.webp",
        "sevil.webp",
        "player_baron.webp",
        "player_sniper.webp",
        "player_kabadayi.webp",
        "player_kahin.webp",
    ]
    for filename in required_avatars:
        f = AVATARS_DIR / filename
        assert f.exists() and f.stat().st_size > 1024, f"Missing or empty avatar asset: {f}"


def test_no_unexpected_npm_dependencies_added():
    pkg = json.loads((REPO / "package.json").read_text(encoding="utf-8"))
    deps = set(pkg.get("dependencies", {}).keys())
    for forbidden in ("three", "pixi.js", "phaser", "matter-js", "tsparticles"):
        assert forbidden not in deps, f"Unexpected heavy dependency added: {forbidden}"
