"""
Sprint 2 · TODO-VIS-022 Regression Suite
Tam useCanvasLifecycle & rAF Standardizasyonu + Responsive AVIF/WebP <picture> Optimizasyonu.

Verifies:
1. All 6 Canvas components delegate rAF + IntersectionObserver + document.hidden exclusively to
   useCanvasLifecycle (0 raw requestAnimationFrame / 0 manual IntersectionObserver in Canvas files).
2. Every remaining requestAnimationFrame call site in src/frontend/ (AnimatedNumber,
   AudioVisualSettingsSheet, LiquidationShow, LivePnL, voiceOrchestrator, useCanvasLifecycle)
   guards document.hidden + visibilitychange + cancelAnimationFrame.
3. All 6 responsive AVIF variants for the 3 large scene images (replay-archive-bg,
   senet-desk-texture, hero-kahvehane-bg — desktop + mobile) exist as valid ISO-BMFF AVIF files,
   save >= 35% bytes vs WebP siblings, and are wired via <picture> AVIF+WebP in HeroGate,
   AtmosphereBackdrop, CandleReplay, and LoanModal.
4. Real Chromium runtime (CI-enforced via TAO_REQUIRE_RUNTIME_TESTS=1, zero dist/ dependency):
   - Active rAF ticks when visible, drops to STRICTLY 0 calls when document.hidden === true
     (even while HeroAmbientCanvas, AnimatedNumber, LiquidationShow, LivePnL hold, and
     AudioVisualSettingsSheet FPS + 5-bar acoustic loops are mounted/updating), and resumes cleanly.
   - All 3 large scenes load HTTP 200 AVIF on desktop (1440x900) & mobile (390x844) with valid
     decoded dimensions, and cleanly fall back to HTTP 200 WebP when AVIF is not supported.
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

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "src" / "frontend"
COMPONENTS = FRONTEND / "components"
UTILS = FRONTEND / "utils"
SCENES_DIR = ROOT / "public" / "scenes"


def _strip_comments(src: str) -> str:
    src = re.sub(r"/\*[\s\S]*?\*/", "", src)
    src = re.sub(r"//.*", "", src)
    return src


def test_vis022_static_raf_standardization_and_visibility_guards():
    canvas_files = [
        "HeroAmbientCanvas.tsx",
        "AtmosphereBackdrop.tsx",
        "FitilFuseCanvas.tsx",
        "IsometricKahvehaneCanvas.tsx",
        "LiquidationRadarVisualizer.tsx",
        "OrderbookDepthVisualizer.tsx",
    ]
    for name in canvas_files:
        code = _strip_comments((COMPONENTS / name).read_text(encoding="utf-8"))
        assert "useCanvasLifecycle" in code, f"{name} must use useCanvasLifecycle"
        assert "startLoop" in code, f"{name} must delegate rAF loop to useCanvasLifecycle.startLoop"
        assert "requestAnimationFrame(" not in code, (
            f"{name} must NOT schedule raw requestAnimationFrame — delegate to useCanvasLifecycle.startLoop"
        )
        assert "IntersectionObserver(" not in code, (
            f"{name} must NOT duplicate manual IntersectionObserver — use useCanvasLifecycle"
        )

    hook_code = _strip_comments((UTILS / "useCanvasLifecycle.ts").read_text(encoding="utf-8"))
    for token in ("IntersectionObserver", "visibilitychange", "startLoop", "cancelAnimationFrame", "document.hidden"):
        assert token in hook_code, f"useCanvasLifecycle.ts missing {token}"

    # Global frontend scan: EVERY file that calls requestAnimationFrame( MUST guard document.hidden + visibilitychange + cancelAnimationFrame
    raf_files: list[str] = []
    for path in sorted(FRONTEND.rglob("*.ts*")):
        code = _strip_comments(path.read_text(encoding="utf-8"))
        if "requestAnimationFrame(" in code:
            rel = str(path.relative_to(ROOT))
            raf_files.append(rel)
            assert "document.hidden" in code, f"{rel} calls requestAnimationFrame without document.hidden guard"
            assert "visibilitychange" in code, f"{rel} calls requestAnimationFrame without visibilitychange listener"
            assert "cancelAnimationFrame(" in code, f"{rel} calls requestAnimationFrame without cancelAnimationFrame cleanup"

    expected_raf_hosts = {
        "src/frontend/components/AnimatedNumber.tsx",
        "src/frontend/components/AudioVisualSettingsSheet.tsx",
        "src/frontend/components/LiquidationShow.tsx",
        "src/frontend/components/LivePnL.tsx",
        "src/frontend/utils/useCanvasLifecycle.ts",
        "src/frontend/utils/voiceOrchestrator.ts",
    }
    assert set(raf_files) == expected_raf_hosts, (
        f"Unexpected raw requestAnimationFrame hosts: {sorted(raf_files)}"
    )

    # Global invariants
    for rel in raf_files:
        code = _strip_comments((ROOT / rel).read_text(encoding="utf-8"))
        assert "Math.random(" not in code, f"{rel} must not use Math.random("
        assert "animate-pulse" not in code, f"{rel} must not use animate-pulse"

    pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    assert len(pkg.get("dependencies", {})) <= 9, f"Unexpected npm deps: {pkg.get('dependencies')}"


def test_vis022_responsive_avif_assets_savings_and_picture_wiring():
    scenes = [
        ("replay-archive-bg", False),
        ("replay-archive-bg-mobile", True),
        ("senet-desk-texture", False),
        ("senet-desk-texture-mobile", True),
        ("hero-kahvehane-bg", False),
        ("hero-kahvehane-bg-mobile", True),
    ]

    tot_webp_desktop = 0
    tot_avif_desktop = 0
    tot_webp_all = 0
    tot_avif_all = 0

    for base, is_mobile in scenes:
        webp_path = SCENES_DIR / f"{base}.webp"
        avif_path = SCENES_DIR / f"{base}.avif"
        assert webp_path.is_file(), f"Missing WebP fallback: {webp_path.name}"
        assert avif_path.is_file(), f"Missing AVIF variant: {avif_path.name}"

        header = avif_path.read_bytes()[:32]
        assert b"ftyp" in header and b"avif" in header, f"{avif_path.name} is not a valid ISO-BMFF AVIF file"

        w_sz = webp_path.stat().st_size
        a_sz = avif_path.stat().st_size
        assert 5_000 < a_sz < w_sz, f"{avif_path.name} ({a_sz} B) must be strictly smaller than WebP ({w_sz} B)"

        tot_webp_all += w_sz
        tot_avif_all += a_sz
        if not is_mobile:
            tot_webp_desktop += w_sz
            tot_avif_desktop += a_sz

    desktop_saving = 1.0 - (tot_avif_desktop / tot_webp_desktop)
    total_saving = 1.0 - (tot_avif_all / tot_webp_all)
    assert desktop_saving >= 0.35, f"Desktop AVIF saving {desktop_saving:.1%} below 35% target"
    assert total_saving >= 0.35, f"Total AVIF saving {total_saving:.1%} below 35% target"

    # Verify <picture> AVIF + WebP fallback wiring across all 4 consumer components
    hero_src = (COMPONENTS / "HeroGate.tsx").read_text(encoding="utf-8")
    assert "/scenes/hero-kahvehane-bg.avif" in hero_src
    assert "/scenes/hero-kahvehane-bg-mobile.avif" in hero_src
    assert 'type="image/avif"' in hero_src
    assert "/scenes/hero-kahvehane-bg.webp" in hero_src

    backdrop_src = (COMPONENTS / "AtmosphereBackdrop.tsx").read_text(encoding="utf-8")
    assert 'type="image/avif"' in backdrop_src
    assert 'replace(".webp", ".avif")' in backdrop_src
    assert backdrop_src.count("avif: true") >= 3

    replay_src = (COMPONENTS / "CandleReplay.tsx").read_text(encoding="utf-8")
    assert "/scenes/replay-archive-bg.avif" in replay_src
    assert "/scenes/replay-archive-bg.webp" in replay_src

    loan_src = (COMPONENTS / "LoanModal.tsx").read_text(encoding="utf-8")
    assert "/scenes/senet-desk-texture-mobile.avif" in loan_src
    assert "/scenes/senet-desk-texture-mobile.webp" in loan_src

    vercel_cfg = (ROOT / "vercel.json").read_text(encoding="utf-8")
    assert "scenes" in vercel_cfg and "immutable" in vercel_cfg


def test_vis022_real_chromium_zero_raf_when_hidden_and_avif_picture_resolution():
    esbuild_bin = require_esbuild_and_playwright(ROOT)
    from playwright.sync_api import sync_playwright

    with tempfile.TemporaryDirectory(prefix="vis022_harness_") as tmpdir:
        tmp = Path(tmpdir)
        entry = tmp / "entry.tsx"
        bundle = tmp / "bundle.js"
        html_path = tmp / "index.html"

        entry.write_text(
            f"""
import React, {{ useEffect, useState }} from "react";
import {{ createRoot }} from "react-dom/client";
import {{ LazyMotion, domMax }} from "framer-motion";
import {{ HeroAmbientCanvas }} from {json.dumps(str(COMPONENTS / "HeroAmbientCanvas.tsx"))};
import {{ AnimatedNumber }} from {json.dumps(str(COMPONENTS / "AnimatedNumber.tsx"))};
import {{ LiquidationShow }} from {json.dumps(str(COMPONENTS / "LiquidationShow.tsx"))};
import {{ LivePnL, OpenPosition }} from {json.dumps(str(COMPONENTS / "LivePnL.tsx"))};
import {{ AudioVisualSettingsSheet }} from {json.dumps(str(COMPONENTS / "AudioVisualSettingsSheet.tsx"))};

const POS: OpenPosition = {{
  positionId: "pos-1",
  traderId: "selo",
  nickname: "Kaldıraççı Selo",
  symbol: "BTCUSDT",
  side: "LONG",
  entryPrice: 90000,
  qty: 0.1,
  leverage: 20,
  isolatedMargin: 450,
  liquidationPrice: 86000,
  stopLoss: null,
  takeProfit: null,
  reasonEntry: "Test pozisyon",
}};

function Harness() {{
  const [numVal, setNumVal] = useState(1000);
  const [liqVal, setLiqVal] = useState(25000);
  const [forceClosed, setForceClosed] = useState(0);

  useEffect(() => {{
    (window as any).__vis022 = {{
      bumpNumbers: (a: number, b: number) => {{
        setNumVal(a);
        setLiqVal(b);
      }},
      getForceClosed: () => forceClosed,
    }};
  }}, [forceClosed]);

  return (
    <LazyMotion features={{domMax}}>
      <div style={{{{ width: "100vw", minHeight: "100vh", position: "relative", background: "#050608", color: "#fff" }}}}>
        <div style={{{{ position: "relative", width: 480, height: 320 }}}}>
          <HeroAmbientCanvas rain />
        </div>

        <div data-testid="anim-num"><AnimatedNumber value={{numVal}} prefix="$" decimals={{0}} /></div>

        <div data-testid="liq-wrap">
          <LiquidationShow
            items={{[]}}
            cumulativeUsdt={{liqVal}}
            eventCount={{4}}
            impactCount={{1}}
            whaleCount={{0}}
            binanceConnected={{true}}
            shakeOn={{false}}
            sfxOn={{false}}
            onToggleShake={{() => {{}}}}
            onToggleSfx={{() => {{}}}}
          />
        </div>

        <div data-testid="pnl-wrap">
          <LivePnL
            positions={{[POS]}}
            livePrices={{{{ BTCUSDT: 91200 }}}}
            binanceConnected={{true}}
            onForceClose={{() => setForceClosed((c) => c + 1)}}
            onTriggerPulse={{() => {{}}}}
          />
        </div>

        <AudioVisualSettingsSheet
          open={{true}}
          onClose={{() => {{}}}}
          activeRoom="market"
          sfxOn={{false}}
          ttsOn={{false}}
          hapticsOn={{false}}
          shakeOn={{false}}
          crtOn={{false}}
          btcPrice={{91200}}
          onToggleSfx={{() => {{}}}}
          onToggleTts={{() => {{}}}}
          onToggleHaptics={{() => {{}}}}
          onToggleShake={{() => {{}}}}
          onToggleCrt={{() => {{}}}}
          onNotify={{() => {{}}}}
        />

        {{/* 3 Large Scene <picture> AVIF + WebP fallback probes */}}
        <div data-testid="scene-probes">
          {{["hero-kahvehane-bg", "senet-desk-texture", "replay-archive-bg"].map((name) => (
            <picture key={{name}}>
              <source media="(max-width: 767px)" srcSet={{`/scenes/${{name}}-mobile.avif`}} type="image/avif" />
              <source srcSet={{`/scenes/${{name}}.avif`}} type="image/avif" />
              <source media="(max-width: 767px)" srcSet={{`/scenes/${{name}}-mobile.webp`}} type="image/webp" />
              <img data-scene={{name}} src={{`/scenes/${{name}}.webp`}} alt="" width={{128}} height={{72}} />
            </picture>
          ))}}
          {{/* Simulated non-AVIF browser fallback check (unsupported MIME forces WebP selection) */}}
          <picture>
            <source srcSet="/scenes/hero-kahvehane-bg.avif" type="image/x-unsupported-codec" />
            <img data-scene="webp-fallback" src="/scenes/hero-kahvehane-bg.webp" alt="" width={{128}} height={{72}} />
          </picture>
        </div>
      </div>
    </LazyMotion>
  );
}}

createRoot(document.getElementById("root")!).render(<Harness />);
""",
            encoding="utf-8",
        )

        build = subprocess.run(
            [
                str(esbuild_bin),
                str(entry),
                "--bundle",
                "--format=esm",
                "--platform=browser",
                "--jsx=automatic",
                '--define:import.meta.env={"VITE_SUPABASE_URL":"https://example.invalid","VITE_SUPABASE_ANON_KEY":"test"}',
                f"--outfile={bundle}",
            ],
            cwd=str(ROOT),
            env={**os.environ, "NODE_PATH": str(ROOT / "node_modules")},
            capture_output=True,
            text=True,
            check=False,
        )
        assert build.returncode == 0, f"esbuild failed:\n{build.stderr}"

        html_path.write_text(
            """<!doctype html>
<html>
  <head><meta charset="utf-8"><title>VIS-022 Harness</title></head>
  <body>
    <div id="root"></div>
    <script type="module" src="/harness/bundle.js"></script>
  </body>
</html>
""",
            encoding="utf-8",
        )

        # Lightweight local HTTP server serving /harness/* from tmp and /scenes/* from public/scenes
        class HarnessHandler(http.server.SimpleHTTPRequestHandler):
            def translate_path(self, path: str) -> str:
                clean = path.split("?", 1)[0]
                if clean.startswith("/harness/"):
                    return str(tmp / clean[len("/harness/"):])
                if clean == "/" or clean == "/index.html":
                    return str(html_path)
                return str(ROOT / "public" / clean.lstrip("/"))

            def guess_type(self, path: str) -> str:
                if path.endswith(".avif"):
                    return "image/avif"
                if path.endswith(".webp"):
                    return "image/webp"
                if path.endswith(".js"):
                    return "application/javascript"
                return super().guess_type(path)

            def log_message(self, fmt: str, *args) -> None:
                pass

        httpd = socketserver.TCPServer(("127.0.0.1", 0), HarnessHandler)
        port = httpd.server_address[1]
        server_thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        server_thread.start()

        try:
            with sync_playwright() as p:
                browser = p.chromium.launch()

                def run_viewport(width: int, height: int, is_mobile: bool):
                    ctx = browser.new_context(viewport={"width": width, "height": height})
                    page = ctx.new_page()
                    page_errors: list[str] = []
                    img_statuses: dict[str, int] = {}
                    page.on("pageerror", lambda e: page_errors.append(str(e)))
                    page.on(
                        "response",
                        lambda resp: img_statuses.__setitem__(resp.url, resp.status)
                        if "/scenes/" in resp.url
                        else None,
                    )

                    # Block external fetch probes (e.g. Supabase Edge probe inside Studio)
                    page.route(
                        "https://**",
                        lambda route: route.fulfill(status=200, content_type="application/json", body="{}"),
                    )

                    # Instrument window.requestAnimationFrame + controllable document.hidden BEFORE page scripts run
                    page.add_init_script(
                        """
                        (() => {
                          let hiddenState = false;
                          Object.defineProperty(document, 'hidden', {
                            configurable: true,
                            get: () => hiddenState,
                          });
                          Object.defineProperty(document, 'visibilityState', {
                            configurable: true,
                            get: () => (hiddenState ? 'hidden' : 'visible'),
                          });
                          window.__setTabHidden = (next) => {
                            hiddenState = Boolean(next);
                            document.dispatchEvent(new Event('visibilitychange'));
                          };
                          const origRaf = window.requestAnimationFrame.bind(window);
                          window.__rafCount = 0;
                          window.__resetRafCount = () => { window.__rafCount = 0; };
                          window.requestAnimationFrame = (cb) => {
                            window.__rafCount += 1;
                            return origRaf(cb);
                          };
                        })();
                        """
                    )

                    page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle", timeout=20000)
                    page.wait_for_selector('[data-testid="ambient-toggle-btn"]', timeout=10000)

                    # Enable ambient audio so Studio's 5-bar acoustic rAF loop is ALSO active alongside FPS meter & HeroAmbientCanvas
                    page.locator('[data-testid="ambient-toggle-btn"]').click()
                    page.wait_for_timeout(150)

                    # Verify all 3 scene AVIF probes + WebP fallback loaded HTTP 200 with real decoded dims
                    scene_info = page.evaluate(
                        """
                        () => Array.from(document.querySelectorAll('[data-scene]')).map((img) => ({
                          scene: img.getAttribute('data-scene'),
                          currentSrc: img.currentSrc,
                          complete: img.complete,
                          naturalWidth: img.naturalWidth,
                          naturalHeight: img.naturalHeight,
                        }))
                        """
                    )
                    by_scene = {item["scene"]: item for item in scene_info}
                    expected_suffix = "-mobile.avif" if is_mobile else ".avif"
                    expected_w, expected_h = (720, 405) if is_mobile else (1280, 720)
                    for name in ("hero-kahvehane-bg", "senet-desk-texture", "replay-archive-bg"):
                        info = by_scene[name]
                        assert info["currentSrc"].endswith(f"/scenes/{name}{expected_suffix}"), (
                            f"Expected {name}{expected_suffix}, got {info['currentSrc']}"
                        )
                        assert info["complete"] and info["naturalWidth"] == expected_w and info["naturalHeight"] == expected_h, (
                            f"Unexpected AVIF decoded size for {name}: {info}"
                        )
                        assert img_statuses.get(info["currentSrc"]) == 200

                    fb = by_scene["webp-fallback"]
                    assert fb["currentSrc"].endswith("/scenes/hero-kahvehane-bg.webp")
                    assert fb["complete"] and fb["naturalWidth"] == 1280 and fb["naturalHeight"] == 720
                    assert img_statuses.get(fb["currentSrc"]) == 200

                    # Only run full hidden-tab rAF stress proof on desktop pass
                    if not is_mobile:
                        # 1. While visible: rAF MUST be actively running
                        page.evaluate("window.__resetRafCount()")
                        page.wait_for_timeout(250)
                        raf_visible = page.evaluate("window.__rafCount")
                        assert raf_visible > 0, f"Expected active rAF calls while visible, got {raf_visible}"

                        # 2. Begin holding LivePnL force-close button AND trigger number transitions, then hide tab!
                        hold_btn = page.locator("button:has-text('BASILI TUT')").first
                        hold_box = hold_btn.bounding_box()
                        assert hold_box is not None
                        page.mouse.move(hold_box["x"] + hold_box["width"] / 2, hold_box["y"] + hold_box["height"] / 2)
                        page.mouse.down()
                        page.wait_for_timeout(120)

                        # Switch tab to hidden -> ALL loops (Canvas + FPS + 5-bar + Hold + AnimatedNumber + LiquidationShow) MUST cancel!
                        page.evaluate("window.__setTabHidden(true)")
                        page.wait_for_timeout(120)
                        page.evaluate("window.__resetRafCount()")

                        # Push new live number updates while tab is hidden (must snap cleanly with ZERO rAF!)
                        page.evaluate("window.__vis022.bumpNumbers(4250, 98750)")
                        page.wait_for_timeout(380)

                        raf_hidden = page.evaluate("window.__rafCount")
                        anim_text = page.locator('[data-testid="anim-num"]').text_content()
                        liq_text = page.locator('[data-testid="liq-wrap"]').text_content()
                        force_closed = page.evaluate("window.__vis022.getForceClosed()")

                        assert raf_hidden == 0, f"Expected ZERO rAF calls while document.hidden===true, got {raf_hidden}"
                        assert "$4,250" in (anim_text or ""), f"AnimatedNumber failed to snap while hidden: {anim_text}"
                        assert "$98,750" in (liq_text or ""), f"LiquidationShow failed to snap while hidden: {liq_text}"
                        assert force_closed == 0, "LivePnL hold must abort on document.hidden without firing force-close"

                        page.mouse.up()

                        # 3. Return tab to visible -> loops MUST cleanly resume!
                        page.evaluate("window.__resetRafCount()")
                        page.evaluate("window.__setTabHidden(false)")
                        page.wait_for_timeout(280)
                        raf_resumed = page.evaluate("window.__rafCount")
                        assert raf_resumed > 0, f"Expected rAF loops to resume after tab visible, got {raf_resumed}"

                    assert page_errors == [], f"Uncaught page errors: {page_errors}"
                    ctx.close()

                run_viewport(1440, 900, is_mobile=False)
                run_viewport(390, 844, is_mobile=True)
                browser.close()
        finally:
            httpd.shutdown()
            httpd.server_close()
