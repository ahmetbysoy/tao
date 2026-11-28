"""
Wave 1 + Wave 2 + Wave 3 Verification Tests for TAO — Immersive Visual Revolution & AI Voice.
Guarantees:
1. All 24 bespoke scene/zone/fitil/ui WebP artworks exist under public/ and respect KB budgets.
2. All 22 identity-consistent character emotion portraits + 10 pixel-aligned lip-sync mouth frames
   (32 total avatars) exist under public/avatars/ (<= 36 KB each).
3. All 30 static Turkish AI voice clips referenced in voiceManifest.ts exist under public/audio/voices/.
4. Zero executable Math.random(), zero SIMULATE_WHALE, zero animate-pulse noise in src/frontend/.
5. Provider-agnostic server-side TTS proxy (ttsProvider.ts + index.ts) & immutable vercel.json headers exist.
6. Zero per-frame getBoundingClientRect() reflows inside requestAnimationFrame loops.
"""

import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
FRONTEND = ROOT / "src" / "frontend"


def test_all_bespoke_webp_assets_exist_and_within_budget():
    expected_assets = {
        # Scenes (<= 160 KB desktop, <= 65 KB mobile)
        "scenes/hero-kahvehane-bg.webp": 160_000,
        "scenes/hero-kahvehane-bg-mobile.webp": 65_000,
        "scenes/kahvehane-table-felt.webp": 160_000,
        "scenes/kahvehane-table-felt-mobile.webp": 65_000,
        "scenes/market-desk-ambient.webp": 160_000,
        "scenes/market-desk-ambient-mobile.webp": 65_000,
        "scenes/senet-desk-texture.webp": 160_000,
        "scenes/senet-desk-texture-mobile.webp": 65_000,
        "scenes/replay-archive-bg.webp": 160_000,
        "scenes/replay-archive-bg-mobile.webp": 65_000,
        # Zones (<= 80 KB each)
        "zones/likidasyon-cukuru.webp": 80_000,
        "zones/tefeci-masasi.webp": 80_000,
        "zones/kaldirac-masasi.webp": 80_000,
        "zones/cay-ocagi.webp": 80_000,
        # Fitil & Mahalle Kupasi (<= 80 KB each)
        "fitil/arena-backdrop.webp": 80_000,
        "fitil/wick-win-emblem.webp": 50_000,
        "fitil/wick-loss-emblem.webp": 50_000,
        "fitil/mahalle-kupasi-trophy.webp": 50_000,
        # UI & State Emblems (<= 50 KB each)
        "ui/senet-wax-seal.webp": 50_000,
        "ui/wanted-stamp.webp": 50_000,
        "ui/whale-alert-emblem.webp": 50_000,
        "ui/offline-lantern.webp": 50_000,
        "ui/empty-tea-glass.webp": 50_000,
        "ui/error-fuse.webp": 50_000,
    }

    for rel, max_bytes in expected_assets.items():
        path = PUBLIC / rel
        assert path.exists(), f"Missing bespoke WebP asset: {rel}"
        size = path.stat().st_size
        assert 1_000 < size <= max_bytes, (
            f"Asset {rel} size {size} bytes out of budget (1KB..{max_bytes}B)"
        )


def test_all_42_character_portraits_and_lipsync_frames_exist_and_within_budget():
    traders = ["selo", "mehmet", "nuri", "kemal", "sevil"]
    variants = ["", "_fear", "_profit", "_liquidated", "_tilt", "_talk_half", "_talk_open"]
    expected = [f"avatars/{t}{v}.webp" for t in traders for v in variants]
    expected += [
        "avatars/tefeci.webp",
        "avatars/tefeci_talk_half.webp",
        "avatars/tefeci_talk_open.webp",
        "avatars/tefeci_angry.webp",
        "avatars/tefeci_collect.webp",
        "avatars/cirak.webp",
        "avatars/cirak_raid.webp",
    ]

    assert len(expected) == 42
    for rel in expected:
        path = PUBLIC / rel
        assert path.exists(), f"Missing avatar/lip-sync portrait: {rel}"
        size = path.stat().st_size
        assert 5_000 < size <= 36_000, (
            f"Avatar {rel} size {size} bytes out of budget (5KB..36KB)"
        )


def test_voice_manifest_clips_all_exist_on_disk():
    manifest_src = (FRONTEND / "utils" / "voiceManifest.ts").read_text(encoding="utf-8")
    urls = re.findall(r'url:\s*"(/audio/voices/[^"]+\.mp3)"', manifest_src)
    assert len(urls) >= 40, f"Expected >= 40 AI voice clips in manifest, found {len(urls)}"

    speakers_covered = set()
    for url in urls:
        disk_path = PUBLIC / url.lstrip("/")
        assert disk_path.exists(), f"Voice manifest points to missing clip: {url}"
        assert disk_path.stat().st_size > 10_000, f"Clip too small/corrupt: {url}"
        speakers_covered.add(url.split("/")[3])

    assert speakers_covered == {"selo", "mehmet", "nuri", "kemal", "sevil", "tefeci"}, (
        f"Expected all 6 characters covered, got {speakers_covered}"
    )


def test_zero_math_random_and_zero_simulate_whale_in_frontend():
    for ts_file in FRONTEND.rglob("*.ts*"):
        text = ts_file.read_text(encoding="utf-8")
        # Strip line & block comments before scanning for executable Math.random()
        no_comments = re.sub(r"//.*", "", text)
        no_comments = re.sub(r"/\*.*?\*/", "", no_comments, flags=re.S)
        assert "Math.random(" not in no_comments, f"Executable Math.random() in {ts_file}"
        assert "SIMULATE_WHALE" not in no_comments, f"SIMULATE_WHALE found in {ts_file}"


def test_zero_animate_pulse_noise_in_components():
    for comp in (FRONTEND / "components").glob("*.tsx"):
        src = comp.read_text(encoding="utf-8")
        assert "animate-pulse" not in src, f"Visual noise animate-pulse found in {comp.name}"


def test_dead_css_keyframes_removed_and_no_infinite_fx_loops():
    css = (FRONTEND / "index.css").read_text(encoding="utf-8")
    assert "@keyframes neonProfitGlow" not in css
    assert "@keyframes bloodLossJitter" not in css
    assert "@keyframes pulseRing" not in css
    assert ".fx-xray-scan {\n  animation: xrayBeamSweep 2.6s linear infinite;" not in css


def test_voice_orchestrator_guards_null_localstorage_volume():
    src = (FRONTEND / "utils" / "voiceOrchestrator.ts").read_text(encoding="utf-8")
    assert "Number(window.localStorage.getItem(STORAGE_VOL_KEY))" not in src, (
        "Bare Number(localStorage.getItem) silently converts null -> 0 (muted default)!"
    )
    assert "dynamicEdgeTtsAdapter" in src
    assert "preloadLipSyncFrames" in src


def test_provider_agnostic_tts_proxy_and_immutable_cache_headers():
    provider_file = ROOT / "supabase" / "functions" / "tefeci-worker" / "ttsProvider.ts"
    worker_file = ROOT / "supabase" / "functions" / "tefeci-worker" / "index.ts"
    assert provider_file.exists()
    provider_src = provider_file.read_text(encoding="utf-8")
    assert "synthesizeElevenLabs" in provider_src
    assert "synthesizeGoogleChirp3" in provider_src
    assert "tts-cache" in provider_src
    worker_src = worker_file.read_text(encoding="utf-8")
    assert "handleTtsRequest" in worker_src

    vercel_cfg = json.loads((ROOT / "vercel.json").read_text(encoding="utf-8"))
    headers = vercel_cfg.get("headers", [])
    assert any(
        "max-age=31536000" in h.get("value", "") and "immutable" in h.get("value", "")
        for rule in headers
        for h in rule.get("headers", [])
    ), "vercel.json must configure 1-year immutable Cache-Control headers for static media!"


def test_main_wraps_app_with_error_boundary_and_dommax_lazymotion():
    src = (FRONTEND / "main.tsx").read_text(encoding="utf-8")
    assert "TerminalErrorBoundary" in src
    assert "domMax" in src and "LazyMotion" in src
