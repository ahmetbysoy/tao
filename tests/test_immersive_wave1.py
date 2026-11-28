"""
Wave 1 Verification Tests for TAO — Immersive Visual Revolution & AI Voice.
Guarantees:
1. All 24 bespoke WebP artworks exist under public/ and respect KB budgets.
2. All static Turkish AI voice clips referenced in voiceManifest.ts exist under public/audio/voices/.
3. Zero executable Math.random() calls in src/frontend/utils/particlePool.ts or src/frontend/.
4. Zero SIMULATE_WHALE references in frontend components/utils.
"""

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


def test_voice_manifest_clips_all_exist_on_disk():
    manifest_src = (FRONTEND / "utils" / "voiceManifest.ts").read_text(encoding="utf-8")
    urls = re.findall(r'url:\s*"(/audio/voices/[^"]+\.mp3)"', manifest_src)
    assert len(urls) >= 10, f"Expected >= 10 AI voice clips in manifest, found {len(urls)}"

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
