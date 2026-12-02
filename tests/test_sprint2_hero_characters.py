"""
Sprint 2 AAA Visual Experience Regression Suite (TODO-004, TODO-005, TODO-006, TODO-007).
Validates:
1. TODO-004: HeroGate 3-plane parallax + selected character lip-sync spotlight + 420ms door-dive + deterministic rain.
2. TODO-005: YeraltiKahvehaneMap <-> IsometricKahvehaneCanvas focus_seat camera bridge + layoutId zone migration + market-reactive lantern lighting.
3. TODO-006: 4 bespoke 6th Seat player WebP portraits (<= 36 KB) wired across PlayerSeatDesk, 2.5D Canvas medallion & PNG Karne.
4. TODO-007: Interactive TraderDossierSheet (128px lip-sync portrait, AI voice preview, strategy DNA, 1-click Patron levers) wired in App, Roster, Canvas & Zone Map.
"""

from pathlib import Path
from tests.app_shell_source import read_app_shell  # D2.2: state + kabuk modülleri

REPO = Path(__file__).resolve().parent.parent
PUBLIC = REPO / "public"
FRONTEND = REPO / "src" / "frontend"
COMPONENTS = FRONTEND / "components"


def test_todo006_four_player_portraits_exist_within_budget_and_wired():
    avatars = ["player_baron", "player_sniper", "player_kabadayi", "player_kahin"]
    for name in avatars:
        p = PUBLIC / "avatars" / f"{name}.webp"
        assert p.exists(), f"Missing 6th Seat player portrait: {p}"
        size = p.stat().st_size
        assert 5_000 < size <= 36_000, f"Player portrait {name}.webp out of budget: {size} bytes"
        # RIFF .... WEBP header check
        head = p.read_bytes()[:12]
        assert head[:4] == b"RIFF" and head[8:12] == b"WEBP", f"Not valid WebP: {name}"

    seat_ts = (FRONTEND / "utils" / "playerSeat.ts").read_text(encoding="utf-8")
    assert "PLAYER_AVATAR_OPTIONS" in seat_ts
    assert "getPlayerAvatarSrc" in seat_ts
    for name in avatars:
        assert name in seat_ts

    desk_tsx = (COMPONENTS / "PlayerSeatDesk.tsx").read_text(encoding="utf-8")
    assert "6. Koltuk Portreni Seç" in desk_tsx
    assert "onChangeAvatar" in desk_tsx

    iso_tsx = (COMPONENTS / "IsometricKahvehaneCanvas.tsx").read_text(encoding="utf-8")
    for name in avatars:
        assert f'"{name}"' in iso_tsx
    assert "livePlayer.avatarId" in iso_tsx

    career_ts = (FRONTEND / "utils" / "patronCareer.ts").read_text(encoding="utf-8")
    assert "input.avatarSrc" in career_ts


def test_todo004_herogate_three_plane_parallax_spotlight_and_door_dive():
    hero_tsx = (COMPONENTS / "HeroGate.tsx").read_text(encoding="utf-8")
    assert "featuredTrader" in hero_tsx
    assert "LIP-SYNC CANLI" in hero_tsx
    assert "420" in hero_tsx
    assert "parallax.x * 0.65" in hero_tsx
    assert "parallax.x * 1.05" in hero_tsx
    assert "parallax.x * 1.35" in hero_tsx

    ambient_tsx = (COMPONENTS / "HeroAmbientCanvas.tsx").read_text(encoding="utf-8")
    assert "RAIN_STREAKS" in ambient_tsx
    assert "Math.random(" not in ambient_tsx


def test_todo005_unified_kahvehane_camera_bridge_and_zone_migration():
    map_tsx = (COMPONENTS / "YeraltiKahvehaneMap.tsx").read_text(encoding="utf-8")
    assert 'kind: "focus_seat"' in map_tsx
    assert "layoutId={`zone-trader-${trader.id}`}" in map_tsx
    assert "cinematicDirector.emit" in map_tsx

    iso_tsx = (COMPONENTS / "IsometricKahvehaneCanvas.tsx").read_text(encoding="utf-8")
    assert 'cue.kind === "focus_seat"' in iso_tsx
    assert "focusSeatId" in iso_tsx
    assert "netRoomPnl" in iso_tsx


def test_todo007_interactive_trader_dossier_sheet_wired():
    dossier_tsx = (COMPONENTS / "TraderDossierSheet.tsx").read_text(encoding="utf-8")
    assert "sm:h-32 sm:w-32" in dossier_tsx
    assert "previewCharacterVoice" in dossier_tsx
    assert "TRADER_DNA" in dossier_tsx
    assert "İnsan Kusuru" in dossier_tsx
    assert "onOpenLoanFor" in dossier_tsx
    assert "onCollectFromTrader" in dossier_tsx

    app_tsx = read_app_shell()
    assert "<TraderDossierSheet" in app_tsx
    assert "dossierTraderId" in app_tsx

    for comp in ("TraderRoster.tsx", "IsometricKahvehaneCanvas.tsx", "YeraltiKahvehaneMap.tsx"):
        src = (COMPONENTS / comp).read_text(encoding="utf-8")
        assert "onOpenDossier" in src, f"{comp} must wire onOpenDossier"
