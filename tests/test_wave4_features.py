from tests.app_shell_source import read_app_shell  # D2.1: oda modülleri de taranır
"""Wave 4A/4B/4C & Tier-1 TTS Probe Regression Suite (zero external deps for CI)."""
import json
import struct
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
PUBLIC = REPO / "public"
FRONTEND = REPO / "src" / "frontend"


def _png_size(path: Path) -> tuple[int, int]:
    data = path.read_bytes()
    assert data[:8] == b"\x89PNG\r\n\x1a\n", f"Not a valid PNG: {path}"
    w, h = struct.unpack(">II", data[16:24])
    return w, h


def _jpeg_size(path: Path) -> tuple[int, int]:
    data = path.read_bytes()
    assert data[:2] == b"\xff\xd8", f"Not a valid JPEG: {path}"
    i = 2
    while i < len(data) - 9:
        if data[i] != 0xFF:
            i += 1
            continue
        marker = data[i + 1]
        if marker in (0xC0, 0xC1, 0xC2):
            h, w = struct.unpack(">HH", data[i + 5 : i + 9])
            return w, h
        if marker in (0xD8, 0xD9, 0x01) or (0xD0 <= marker <= 0xD7):
            i += 2
        else:
            seg_len = struct.unpack(">H", data[i + 2 : i + 4])[0]
            i += 2 + seg_len
    raise AssertionError(f"Could not parse JPEG SOF dimensions: {path}")


def test_zero_direct_browser_okx_cors_calls():
    """All browser OKX REST calls must route through tefeci-market-proxy to avoid CORS console errors."""
    offenders = []
    for path in FRONTEND.rglob("*.ts*"):
        text = path.read_text(encoding="utf-8")
        if "www.okx.com/api/v5" in text:
            offenders.append(str(path.relative_to(REPO)))
    assert offenders == [], f"Direct browser OKX calls found: {offenders}"
    assert (FRONTEND / "utils" / "marketProxy.ts").exists()


def test_supabase_edge_functions_tracked_in_git():
    """Both tefeci-market-proxy and tefeci-tts must be tracked under supabase/functions/."""
    proxy_src = (REPO / "supabase" / "functions" / "tefeci-market-proxy" / "index.ts").read_text(encoding="utf-8")
    tts_src = (REPO / "supabase" / "functions" / "tefeci-tts" / "index.ts").read_text(encoding="utf-8")
    for kind in ("oi_live", "oi_hist", "funding_hist", "candles", "health"):
        assert kind in proxy_src
    assert "Access-Control-Allow-Origin" in proxy_src
    assert "tts-cache" in tts_src
    assert "google_chirp3" in tts_src


def test_pwa_icons_manifest_and_og_card_valid():
    """PWA icons, manifest.webmanifest, index.html meta tags, and 1200x630 OG card must exist and validate."""
    for name in ("favicon.png", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "og-share.jpg"):
        p = PUBLIC / name
        assert p.exists(), f"Missing {p}"
        assert p.stat().st_size > 1000

    assert _jpeg_size(PUBLIC / "og-share.jpg") == (1200, 630)
    assert _png_size(PUBLIC / "icon-512.png") == (512, 512)
    assert _png_size(PUBLIC / "icon-192.png") == (192, 192)

    manifest = json.loads((PUBLIC / "manifest.webmanifest").read_text(encoding="utf-8"))
    assert manifest["display"] == "standalone"
    assert len(manifest["icons"]) >= 2

    html = (REPO / "index.html").read_text(encoding="utf-8")
    for tag in ("og:image", "og-share.jpg", "twitter:card", "manifest.webmanifest", "apple-touch-icon.png"):
        assert tag in html, f"Missing {tag} in index.html"


def test_wave4b_patron_career_and_wax_sealed_karne_wired():
    """PatronCareer (5 ranks, 6 daily missions, PNG exporter) must be wired in App & FitilAvi."""
    career_ts = (FRONTEND / "utils" / "patronCareer.ts").read_text(encoding="utf-8")
    for rank in ("Çırak", "Kahveci", "Kasa Sorumlusu", "Mahalle Ağası", "İstanbul Baronu"):
        assert rank in career_ts
    assert "exportPatronReportCardPng" in career_ts
    assert "/ui/senet-wax-seal.webp" in career_ts

    panel_tsx = (FRONTEND / "components" / "PatronCareerPanel.tsx").read_text(encoding="utf-8")
    assert "Mühürlü PNG Karne" in panel_tsx

    app_tsx = read_app_shell()
    assert "<PatronCareerPanel" in app_tsx
    assert 'recordPatronAction("collect_debt"' in app_tsx
    assert 'recordPatronAction("issue_senet"' in app_tsx
    assert 'recordPatronAction("send_enforcer"' in app_tsx
    assert 'recordPatronAction("force_close"' in app_tsx

    fitil_tsx = (FRONTEND / "components" / "FitilAvi.tsx").read_text(encoding="utf-8")
    assert 'recordPatronAction("fitil_win"' in fitil_tsx


def test_wave4c_sixth_seat_and_realtime_presence_wired():
    """Live 6th Seat isolated trading engine + Supabase Realtime Presence room must be integrated."""
    seat_ts = (FRONTEND / "utils" / "playerSeat.ts").read_text(encoding="utf-8")
    for fn in ("calcIsolatedLiquidationPrice", "computePlayerPositionPnl", "checkPlayerLiquidations", "openPlayerPosition", "closePlayerPosition"):
        assert fn in seat_ts

    room_ts = (FRONTEND / "utils" / "kahvehanePresence.ts").read_text(encoding="utf-8")
    assert "kahvehane-room-v1" in room_ts
    assert "presence" in room_ts
    assert "broadcast" in room_ts

    desk_tsx = (FRONTEND / "components" / "PlayerSeatDesk.tsx").read_text(encoding="utf-8")
    assert "6. Koltuk — Masaya Sen de Otur" in desk_tsx

    canvas_tsx = (FRONTEND / "components" / "IsometricKahvehaneCanvas.tsx").read_text(encoding="utf-8")
    assert "Masa İzliyor" in canvas_tsx
    assert "ROOM_REACTIONS" in canvas_tsx
    assert 'fillText("SEN"' in canvas_tsx

    app_tsx = read_app_shell()
    assert "<PlayerSeatDesk" in app_tsx
    assert "connectKahvehaneRoom" in app_tsx


def test_tier1_tts_live_probe_in_voice_studio():
    """AudioVisualSettingsSheet must probe live tefeci-tts endpoint for Tier-1 provider readiness."""
    sheet = (FRONTEND / "components" / "AudioVisualSettingsSheet.tsx").read_text(encoding="utf-8")
    assert "/functions/v1/tefeci-tts" in sheet
    assert "Google Chirp 3" in sheet
    assert "ElevenLabs" in sheet
