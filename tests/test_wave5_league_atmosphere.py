"""Wave 5A & 5B Regression Guard Suite:
- Wave 5A: Multiplayer Weekly Mahalle League (`weeklyLeague.ts`, `WeeklyLeagueBoard.tsx`)
  mounted inside ODA 04 Senetler, Supabase Realtime table `weekly_league_entries`,
  deterministic daily Tefeci Contracts, zero mock rows, zero executable Math.random().
- Wave 5B: Procedural Rainy Istanbul & Tea-Glass Kahvehane Ambient Soundscape (`ambientAudio.ts`),
  Studio mixer controls in `AudioVisualSettingsSheet.tsx`, auto-resume in `App.tsx`,
  and 2.5D Canvas Golden Brass Coin / Çırak Raid FX in `IsometricKahvehaneCanvas.tsx`.
"""

import re
from pathlib import Path
from tests.app_shell_source import read_app_shell  # D2.1: oda modülleri de taranır

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "src" / "frontend"


def _strip_comments(src: str) -> str:
    src = re.sub(r"/\*.*?\*/", "", src, flags=re.S)
    src = re.sub(r"//.*", "", src)
    return src


def test_wave5a_weekly_league_module_and_board():
    util = (FRONTEND / "utils" / "weeklyLeague.ts").read_text(encoding="utf-8")
    board = (FRONTEND / "components" / "WeeklyLeagueBoard.tsx").read_text(encoding="utf-8")
    app = read_app_shell()

    # Supabase real table & Realtime channel
    assert '"weekly_league_entries"' in util
    assert "getIsoWeekKey" in util
    assert "selectDailyContracts" in util
    assert "evaluateDailyContracts" in util
    assert "computeWeeklyLeagueScore" in util
    assert "syncMyWeeklyLeagueEntry" in util
    assert "subscribeWeeklyLeague" in util
    assert "Math.random(" not in _strip_comments(util)
    assert "Math.random(" not in _strip_comments(board)

    # Board UI invariants
    assert "Haftalık Mahalle Ligi" in board
    assert "Günlük Tefeci Kontratları" in board
    assert "Skorumu Lige Yaz" in board
    assert "animate-pulse" not in board

    # Mounted in App.tsx and zero hooks after HeroGate early return
    assert "<WeeklyLeagueBoard" in app
    hero_idx = app.index("<HeroGate")
    after_hero = app[hero_idx:]
    for hook in ("useState(", "useEffect(", "useMemo(", "useCallback(", "useRef("):
        assert hook not in after_hero, f"Hook {hook} leaked after <HeroGate!"


def test_wave5b_ambient_soundscape_and_studio_mixer():
    amb = (FRONTEND / "utils" / "ambientAudio.ts").read_text(encoding="utf-8")
    studio = (FRONTEND / "components" / "AudioVisualSettingsSheet.tsx").read_text(encoding="utf-8")
    app = read_app_shell()

    # Deterministic Web Audio PRNG — zero executable Math.random(), zero external audio URLs
    assert "mulberry32" in amb
    assert "Math.random(" not in _strip_comments(amb)
    assert "tao_ambient_audio_on_v1" in amb
    assert "tao_ambient_audio_vol_v1" in amb
    assert "storedVol !== null" in amb
    assert "triggerTeaGlassClink" in amb
    assert "resumeIfEnabled" in amb

    # Studio sheet mixer UI
    assert "Kahvehane &amp; Yağmur Ambiyansı" in studio
    assert "ambientAudio.setEnabled" in studio
    assert "ambientAudio.setVolume" in studio
    assert "animate-pulse" not in studio

    # App.tsx entry auto-resume
    assert "ambientAudio.resumeIfEnabled()" in app


def test_wave5b_canvas_gold_coins_and_cirak_raid_fx():
    canvas = (FRONTEND / "components" / "IsometricKahvehaneCanvas.tsx").read_text(encoding="utf-8")

    # 8 spinning golden brass chips + vault cash burst ring + crimson shadow trail
    assert "8 Spinning Golden Brass Chips" in canvas
    assert "ctx.ellipse(ox, oy, spinW, 6.8" in canvas
    assert "+$ KASA" in canvas
    assert "Çırak Raid" in canvas
    assert "Math.random(" not in _strip_comments(canvas)
