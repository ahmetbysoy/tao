"""Sprint 3 · TODO-VIS-016 Regression Suite (Static + Real Chromium E2E).

Covers:
1. Unified `GameTooltip` (+ touch-friendly `GameTooltipInfo`):
   - Dark-glass + thin brass/room-accent border, portaled to body (never clipped by overflow-hidden)
   - 150ms hover delay, instant keyboard focus, 120ms opacity + scale (0.96 -> 1) GPU motion
   - WAI-ARIA `role="tooltip"` + `aria-describedby` + `Escape` dismiss + mobile tap toggle
   - Wired across >= 10 interactive components replacing native browser `title="..."`
2. Unified `ConfirmDialog`:
   - Built on existing `BottomSheet` (`role="dialog"`, `aria-modal="true"`)
   - Safe Cancel initial focus + dual-button cancel/confirm flow
   - Wired into destructive/high-impact flows (`PlayerSeatDesk` 6th-seat reset, `MahalleKupasi` leave-cup, `CandleReplay` open-position reset)
3. Unified `SceneStateCard`:
   - 3 themed variants (`empty` -> `/ui/empty-tea-glass.webp`, `offline` -> `/ui/offline-lantern.webp`, `error` -> `/ui/error-fuse.webp`) + `loading`
   - `animated={false}` plain-DOM fallback for `TerminalErrorBoundary` (mounted outside `<LazyMotion>`)
   - Real Chromium verification of zero broken images (`naturalWidth > 0`) and action callbacks.
"""

from __future__ import annotations

import functools
import http.server
import json
import os
import re
import socketserver
import subprocess
import tempfile
import threading
from pathlib import Path

from runtime_test_helpers import require_esbuild_and_playwright

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / "src" / "frontend"
COMPONENTS = FRONTEND / "components"
PUBLIC_UI = ROOT / "public" / "ui"


def _strip_comments(src: str) -> str:
    src = re.sub(r"/\*[\s\S]*?\*/", "", src)
    src = re.sub(r"//.*", "", src)
    return src


def test_vis016_static_contracts_and_wiring():
    tooltip_src = _strip_comments((COMPONENTS / "GameTooltip.tsx").read_text(encoding="utf-8"))
    confirm_src = _strip_comments((COMPONENTS / "ConfirmDialog.tsx").read_text(encoding="utf-8"))
    scene_src = _strip_comments((COMPONENTS / "SceneStateCard.tsx").read_text(encoding="utf-8"))

    # 1. Core architecture & motion invariants across all 3 primitives
    for name, code in (
        ("GameTooltip.tsx", tooltip_src),
        ("ConfirmDialog.tsx", confirm_src),
        ("SceneStateCard.tsx", scene_src),
    ):
        assert "animate-pulse" not in code, f"{name} must not use animate-pulse"
        assert "Math.random(" not in code, f"{name} must not call Math.random()"
        assert not re.search(r"import\s*\{[^}]*\bmotion\b[^}]*\}\s*from\s*[\"']framer-motion[\"']", code), (
            f"{name} must import `m` (LazyMotion-compatible), never full `motion`"
        )

    # GameTooltip tokens
    for tok in (
        "createPortal",
        'role="tooltip"',
        "aria-describedby",
        "delayMs = 150",
        "duration: 0.12",
        "scale: 0.96",
        'e.key === "Escape"',
        "export const GameTooltip",
        "export const GameTooltipInfo",
    ):
        assert tok in tooltip_src, f"GameTooltip.tsx missing required token: {tok}"

    # ConfirmDialog tokens
    for tok in (
        'from "./BottomSheet"',
        "<BottomSheet",
        "confirm-dialog",
        "confirm-dialog-cancel",
        "confirm-dialog-confirm",
        "cancelBtnRef.current?.focus",
    ):
        assert tok in confirm_src, f"ConfirmDialog.tsx missing required token: {tok}"

    # SceneStateCard tokens & real artwork assets
    for tok in (
        "/ui/empty-tea-glass.webp",
        "/ui/offline-lantern.webp",
        "/ui/error-fuse.webp",
        "duration: 0.2",
        "animated = true",
        "scene-state-${variant}",
        "scene-state-artwork",
        "scene-state-action",
    ):
        assert tok in scene_src, f"SceneStateCard.tsx missing required token: {tok}"

    for asset in ("empty-tea-glass.webp", "offline-lantern.webp", "error-fuse.webp"):
        asset_path = PUBLIC_UI / asset
        assert asset_path.is_file() and asset_path.stat().st_size > 1000, f"Missing UI artwork: {asset_path}"

    # 2. Verify GameTooltip wired across >= 10 interactive controls & >= 8 components
    tooltip_files = []
    tooltip_uses = 0
    for tsx in FRONTEND.rglob("*.tsx"):
        if tsx.name == "GameTooltip.tsx":
            continue
        txt = _strip_comments(tsx.read_text(encoding="utf-8"))
        count = len(re.findall(r"<GameTooltip(?:Info)?\b", txt))
        if count > 0:
            tooltip_files.append(tsx.name)
            tooltip_uses += count
    assert len(tooltip_files) >= 10, f"Expected GameTooltip wired in >= 10 files, got {len(tooltip_files)}: {tooltip_files}"
    assert tooltip_uses >= 25, f"Expected >= 25 GameTooltip call sites, got {tooltip_uses}"

    # 3. Verify ConfirmDialog wired into irreversible flows
    for target in ("PlayerSeatDesk.tsx", "MahalleKupasi.tsx", "CandleReplay.tsx"):
        txt = _strip_comments((COMPONENTS / target).read_text(encoding="utf-8"))
        assert "<ConfirmDialog" in txt, f"{target} must wire ConfirmDialog for destructive/reset action"

    # 4. Verify SceneStateCard unified across empty/offline/error surfaces
    for target in (
        "TerminalErrorBoundary.tsx",
        "ChartPrimitives.tsx",
        "LivePnL.tsx",
        "WantedLedgerCards.tsx",
        "DebtLedger.tsx",
        "MarketLiquidationMap.tsx",
        "MahalleKupasi.tsx",
    ):
        txt = _strip_comments((COMPONENTS / target).read_text(encoding="utf-8"))
        assert "<SceneStateCard" in txt, f"{target} must use unified SceneStateCard"

    # TerminalErrorBoundary sits outside <LazyMotion>, so it MUST pass animated={false}
    err_src = _strip_comments((COMPONENTS / "TerminalErrorBoundary.tsx").read_text(encoding="utf-8"))
    assert "animated={false}" in err_src, "TerminalErrorBoundary must pass animated={false} to SceneStateCard"


class _QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: object) -> None:  # noqa: A002
        return


def test_vis016_chromium_tooltip_confirm_and_scene_state_cards():
    esbuild_bin = require_esbuild_and_playwright(ROOT)
    from playwright.sync_api import sync_playwright

    with tempfile.TemporaryDirectory(prefix="tao_vis016_") as tmp_str:
        tmp_dir = Path(tmp_str)
        # Copy public/ui assets into tmp_dir/ui so the local HTTP server serves both harness + real webp art
        ui_dst = tmp_dir / "ui"
        ui_dst.mkdir(parents=True, exist_ok=True)
        for asset in ("empty-tea-glass.webp", "offline-lantern.webp", "error-fuse.webp"):
            (ui_dst / asset).write_bytes((PUBLIC_UI / asset).read_bytes())

        # Copy all player avatars for PlayerSeatDesk so zero 404 console errors occur
        av_dst = tmp_dir / "avatars"
        av_dst.mkdir(parents=True, exist_ok=True)
        for av_name in ("player_baron.webp", "player_sniper.webp", "player_kabadayi.webp", "player_kahin.webp"):
            av_src = ROOT / "public" / "avatars" / av_name
            if av_src.exists():
                (av_dst / av_name).write_bytes(av_src.read_bytes())

        entry_tsx = tmp_dir / "harness.tsx"
        entry_tsx.write_text(
            f"""
import React, {{ useState }} from "react";
import {{ createRoot }} from "react-dom/client";
import {{ LazyMotion, domMax }} from "framer-motion";
import {{ GameTooltip }} from "{(COMPONENTS / "GameTooltip.tsx").as_posix()}";
import {{ SceneStateCard }} from "{(COMPONENTS / "SceneStateCard.tsx").as_posix()}";
import {{ PlayerSeatDesk }} from "{(COMPONENTS / "PlayerSeatDesk.tsx").as_posix()}";
import {{ TerminalErrorBoundary }} from "{(COMPONENTS / "TerminalErrorBoundary.tsx").as_posix()}";

const CrashingChild: React.FC = () => {{
  throw new Error("Test sigorta hatası");
}};

const AppHarness: React.FC = () => {{
  const [resetCount, setResetCount] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const [seat, setSeat] = useState({{
    seated: true,
    nickname: "TestPatron",
    avatarId: "player_baron" as const,
    balance: 420,
    realizedPnl: -120,
    wins: 1,
    losses: 2,
    liquidations: 0,
    positions: [
      {{
        id: "pos-1",
        symbol: "BTCUSDT" as const,
        side: "LONG" as const,
        leverage: 10,
        marginUsdt: 200,
        entryPrice: 90000,
        liquidationPrice: 81500,
        openedAtMs: Date.now() - 15000,
      }},
    ],
  }});

  return (
    <div style={{{{ background: "#050608", color: "#f4f4f5", minHeight: "100vh", padding: 24 }}}}>
      <LazyMotion features={{domMax}}>
        <div
          id="overflow-clip-card"
          style={{{{ overflow: "hidden", border: "1px solid #333", padding: 12, marginBottom: 16, width: 320 }}}}
        >
          <GameTooltip side="bottom" align="start" shortcut="1" content="Canlı Tahta Kısayolu">
            <button id="kb-tooltip-btn" type="button" style={{{{ padding: "8px 12px" }}}}>
              Tahta
            </button>
          </GameTooltip>
          <GameTooltip side="top" align="end" accent="rose" content="Hover gecikmeli test aracı">
            <button id="hover-tooltip-btn" type="button" style={{{{ padding: "8px 12px", marginLeft: 12 }}}}>
              Hover Test
            </button>
          </GameTooltip>
        </div>

        <div data-testid="reset-counter" data-reset-count={{resetCount}} data-balance={{seat.balance}} data-open-count={{seat.positions.length}}>
          reset={{resetCount}} balance={{seat.balance}} open={{seat.positions.length}}
        </div>

        <PlayerSeatDesk
          seat={{seat}}
          livePrices={{{{ BTCUSDT: 90500, ETHUSDT: 3200, SOLUSDT: 185 }}}}
          binanceConnected={{true}}
          traders={{[]}}
          openPnlByTrader={{{{}}}}
          onSitToggle={{() => {{}}}}
          onChangeAvatar={{() => {{}}}}
          onOpenTrade={{() => {{}}}}
          onClosePosition={{() => {{}}}}
          onResetBalance={{() => {{
            setResetCount((c) => c + 1);
            setSeat((prev) => ({{ ...prev, balance: 1000, positions: [] }}));
          }}}}
        />

        <div id="scene-cards" style={{{{ display: "grid", gap: 12, marginTop: 16 }}}}>
          <SceneStateCard variant="empty" title="Boş Masa" description="Çay soğumadan sinyal bekleniyor." />
          <SceneStateCard
            variant="offline"
            title="Çevrimdışı Fener"
            description="Bağlantı koptu."
            actionLabel="Tekrar Dene"
            onAction={{() => setRetryCount((c) => c + 1)}}
          />
          <SceneStateCard variant="error" title="Sigorta Attı" description="Hata testi." />
        </div>
        <div data-testid="retry-counter" data-retry-count={{retryCount}}>retry={{retryCount}}</div>
      </LazyMotion>

      <div id="outside-lazy-motion-boundary" style={{{{ marginTop: 16 }}}}>
        <TerminalErrorBoundary>
          <CrashingChild />
        </TerminalErrorBoundary>
      </div>
    </div>
  );
}};

createRoot(document.getElementById("root")!).render(<AppHarness />);
""",
            encoding="utf-8",
        )

        bundle_js = tmp_dir / "bundle.js"
        build_res = subprocess.run(
            [
                str(esbuild_bin),
                str(entry_tsx),
                "--bundle",
                "--format=esm",
                f"--outfile={bundle_js}",
                "--jsx=automatic",
                '--define:process.env.NODE_ENV="production"',
                "--define:import.meta.env={}",
            ],
            cwd=str(ROOT),
            env={**os.environ, "NODE_PATH": str(ROOT / "node_modules")},
            capture_output=True,
            text=True,
            check=False,
        )
        assert build_res.returncode == 0, f"esbuild failed:\n{build_res.stderr}"

        (tmp_dir / "index.html").write_text(
            """<!doctype html>
<html lang="tr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" href="data:," />
    <title>VIS-016 Harness</title>
  </head>
  <body style="margin:0;background:#050608;">
    <div id="root"></div>
    <script type="module" src="/bundle.js"></script>
  </body>
</html>
""",
            encoding="utf-8",
        )

        handler = functools.partial(_QuietHandler, directory=str(tmp_dir))
        httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
        port = httpd.server_address[1]
        server_thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        server_thread.start()

        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(headless=True)
                try:
                    page = browser.new_page(viewport={"width": 1280, "height": 800})
                    errors: list[str] = []
                    page.on("pageerror", lambda err: errors.append(str(err)))
                    page.on("console", lambda msg: errors.append(f"console.{msg.type}: {msg.text}") if msg.type == "error" else None)
                    page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
                    try:
                        page.wait_for_selector("#kb-tooltip-btn", timeout=5000)
                    except Exception as exc:
                        raise AssertionError(f"Harness failed to mount (#kb-tooltip-btn missing). Errors: {errors}") from exc

                    # 1. Keyboard focus tooltip + WAI-ARIA + viewport clamping + Escape dismiss
                    page.locator("#kb-tooltip-btn").focus()
                    tooltip = page.locator('[data-testid="game-tooltip"][role="tooltip"]')
                    tooltip.wait_for(state="visible", timeout=3000)
                    aria_info = page.evaluate(
                        """() => {
                            const btn = document.getElementById("kb-tooltip-btn");
                            const tip = document.querySelector('[data-testid="game-tooltip"][role="tooltip"]');
                            const rect = tip ? tip.getBoundingClientRect() : null;
                            return {
                                describedBy: btn ? btn.getAttribute("aria-describedby") : null,
                                tipId: tip ? tip.id : null,
                                text: tip ? tip.textContent : "",
                                rect: rect ? { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, w: rect.width, h: rect.height } : null,
                                vw: window.innerWidth,
                                vh: window.innerHeight,
                            };
                        }"""
                    )
                    assert aria_info["tipId"], "Tooltip must have an id"
                    assert aria_info["tipId"] in (aria_info["describedBy"] or ""), (
                        f"aria-describedby mismatch: {aria_info}"
                    )
                    assert "Canlı Tahta Kısayolu" in aria_info["text"]
                    assert aria_info["rect"] and aria_info["rect"]["w"] > 20
                    assert aria_info["rect"]["left"] >= 0 and aria_info["rect"]["right"] <= aria_info["vw"]
                    assert aria_info["rect"]["top"] >= 0 and aria_info["rect"]["bottom"] <= aria_info["vh"]

                    page.keyboard.press("Escape")
                    tooltip.wait_for(state="hidden", timeout=3000)

                    # 2. Hover 150ms delay (must NOT appear immediately at 40ms, MUST appear after 260ms)
                    page.locator("#hover-tooltip-btn").hover()
                    page.wait_for_timeout(40)
                    assert page.locator('[data-testid="game-tooltip"]').count() == 0, (
                        "Tooltip opened before 150ms hover delay"
                    )
                    page.wait_for_timeout(240)
                    assert page.locator('[data-testid="game-tooltip"]').is_visible(), (
                        "Tooltip did not appear after 150ms hover delay"
                    )
                    page.mouse.move(5, 5)
                    page.locator('[data-testid="game-tooltip"]').wait_for(state="hidden", timeout=3000)

                    # 3. ConfirmDialog cancel -> state unchanged; confirm -> state reset
                    page.locator('[data-testid="player-seat-reset-btn"]').click()
                    dialog = page.locator('[data-testid="confirm-dialog"]')
                    dialog.wait_for(state="visible", timeout=3000)
                    assert page.locator('[role="dialog"][aria-modal="true"]').is_visible()

                    # Cancel path: balance MUST stay 420 & open positions MUST stay 1
                    page.locator('[data-testid="confirm-dialog-cancel"]').click()
                    dialog.wait_for(state="hidden", timeout=3000)
                    counter = page.locator('[data-testid="reset-counter"]')
                    assert counter.get_attribute("data-reset-count") == "0"
                    assert counter.get_attribute("data-balance") == "420"
                    assert counter.get_attribute("data-open-count") == "1"

                    # Confirm path: balance MUST reset to 1000 & open positions to 0
                    page.locator('[data-testid="player-seat-reset-btn"]').click()
                    dialog.wait_for(state="visible", timeout=3000)
                    page.locator('[data-testid="confirm-dialog-confirm"]').click()
                    dialog.wait_for(state="hidden", timeout=3000)
                    assert counter.get_attribute("data-reset-count") == "1"
                    assert counter.get_attribute("data-balance") == "1000"
                    assert counter.get_attribute("data-open-count") == "0"

                    # 4. SceneStateCard (empty, offline, error + outside-LazyMotion TerminalErrorBoundary)
                    art_stats = page.evaluate(
                        """() => Array.from(document.querySelectorAll('[data-testid="scene-state-artwork"]')).map((img) => ({
                            src: img.getAttribute("src"),
                            complete: img.complete,
                            naturalWidth: img.naturalWidth,
                            naturalHeight: img.naturalHeight,
                        }))"""
                    )
                    assert len(art_stats) == 4, f"Expected 4 SceneStateCard artworks (3 + ErrorBoundary), got {art_stats}"
                    srcs = {a["src"] for a in art_stats}
                    assert srcs == {
                        "/ui/empty-tea-glass.webp",
                        "/ui/offline-lantern.webp",
                        "/ui/error-fuse.webp",
                    }, f"Unexpected artwork srcs: {srcs}"
                    for a in art_stats:
                        assert a["complete"] and a["naturalWidth"] > 0 and a["naturalHeight"] > 0, (
                            f"Broken SceneStateCard artwork: {a}"
                        )

                    # Verify SceneStateCard retry action fires cleanly
                    page.locator('[data-testid="scene-state-action"]').first.click()
                    assert page.locator('[data-testid="retry-counter"]').get_attribute("data-retry-count") == "1"

                    # 5. Touch-friendly GameTooltipInfo toggle on 390x844 mobile viewport
                    page.set_viewport_size({"width": 390, "height": 844})
                    info_btn = page.locator('button[aria-label="6. Koltuk simülasyon bilgisi"]')
                    info_btn.click()
                    page.locator('[data-testid="game-tooltip"]').wait_for(state="visible", timeout=3000)
                    mob_rect = page.evaluate(
                        """() => {
                            const r = document.querySelector('[data-testid="game-tooltip"]').getBoundingClientRect();
                            return { left: r.left, right: r.right, vw: window.innerWidth };
                        }"""
                    )
                    assert mob_rect["left"] >= 0 and mob_rect["right"] <= mob_rect["vw"], (
                        f"Mobile tooltip overflowed viewport: {json.dumps(mob_rect)}"
                    )
                    info_btn.click()
                    page.locator('[data-testid="game-tooltip"]').wait_for(state="hidden", timeout=3000)

                    # Ignore the intentional React ErrorBoundary crash error if logged as uncaught,
                    # otherwise assert zero unexpected pageerrors
                    unexpected = [e for e in errors if "Test sigorta hatası" not in e]
                    assert unexpected == [], f"Unexpected Chromium page errors: {unexpected}"
                finally:
                    browser.close()
        finally:
            httpd.shutdown()
            httpd.server_close()
