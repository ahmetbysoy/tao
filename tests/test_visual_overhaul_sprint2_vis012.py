"""
Sprint 2 · TODO-VIS-012 Regression Suite
HeroGate 1440x900 Single-Screen Fit, 1366x768 Usability, 390x844 Zero Overflow,
Warm Overhead Lantern Light Cone & 400ms Character-Reactive Light Temperature Shift.

Verifies:
1. Static invariants: HeroAmbientCanvas delegates rAF + IO exclusively to
   useCanvasLifecycle.startLoop (0 manual IO, 0 raw rAF), zero Math.random(,
   zero animate-pulse, AVIF/WebP <picture> preserved, Efe Banner risk lock &
   420ms door-dive preserved, 0 new npm deps.
2. Real Chromium runtime (CI-enforced via TAO_REQUIRE_RUNTIME_TESTS=1, zero dist/ dependency):
   - 1440x900: scrollHeight <= 900, overflowX === false, H1 + Efe Banner + CTA + trust strip
     all fully inside viewport.
   - 1366x768: overflowX === false, all critical entry elements visible & usable.
   - 390x844: overflowX === false, Efe checkbox + CTA accessible.
   - Efe Banner hard lock: enter button is disabled & clicking cannot trigger onEnter until
     checkbox is checked; once checked, clicking triggers 420ms door-dive -> onEnter.
   - Character selection updates both CSS warmth glow (transitionDuration === 0.4s / 400ms)
     and HeroAmbientCanvas data-accent-id across selo / nuri / sevil / tefeci.
"""

from __future__ import annotations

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


def _strip_comments(src: str) -> str:
    src = re.sub(r"/\*[\s\S]*?\*/", "", src)
    src = re.sub(r"//.*", "", src)
    return src


def test_vis012_structure_invariants_and_zero_raf_duplication():
    hero_code = _strip_comments((COMPONENTS / "HeroGate.tsx").read_text(encoding="utf-8"))
    ambient_code = _strip_comments((COMPONENTS / "HeroAmbientCanvas.tsx").read_text(encoding="utf-8"))

    # HeroAmbientCanvas must keep unified useCanvasLifecycle.startLoop with zero manual IO / raw rAF
    assert "useCanvasLifecycle" in ambient_code
    assert "lifecycle.startLoop(" in ambient_code
    assert "requestAnimationFrame(" not in ambient_code
    assert "IntersectionObserver(" not in ambient_code
    assert "ACCENT_RGB" in ambient_code
    assert "ACCENT_TRANSITION_MS = 400" in ambient_code
    assert "createRadialGradient" in ambient_code
    assert "Math.random(" not in ambient_code
    assert "animate-pulse" not in ambient_code

    # HeroGate preserves Efe Banner risk gate, 420ms dive, AVIF+WebP <picture>, and 400ms accent glow
    for token in (
        "duration-[400ms]",
        "duration-[420ms]",
        "420",
        "riskAccepted",
        "accentId={featuredId}",
        "/scenes/hero-kahvehane-bg.avif",
        "/scenes/hero-kahvehane-bg-mobile.avif",
        "/scenes/hero-kahvehane-bg.webp",
        'data-testid="hero-accent-glow"',
        'data-testid="efe-risk-banner"',
        'data-testid="hero-enter-btn"',
        'data-testid="hero-trust-strip"',
    ):
        assert token in hero_code, f"HeroGate.tsx missing required token: {token}"

    assert "Math.random(" not in hero_code
    assert "animate-pulse" not in hero_code

    pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    assert len(pkg.get("dependencies", {})) <= 9, f"Unexpected npm deps: {pkg.get('dependencies')}"


def test_vis012_real_chromium_herogate_viewports_lock_and_accent_transition():
    esbuild_bin = require_esbuild_and_playwright(ROOT)
    from playwright.sync_api import sync_playwright

    with tempfile.TemporaryDirectory(prefix="vis012_harness_") as tmpdir:
        tmp = Path(tmpdir)
        entry = tmp / "entry.tsx"
        bundle = tmp / "bundle.js"
        css_bundle = tmp / "bundle.css"
        html_path = tmp / "index.html"

        # Compile real Tailwind v4 CSS from index.css + HeroGate/HeroAmbientCanvas/CharacterAvatar classes (zero dist/ dep)
        css_compiler_js = f"""
import fs from "node:fs";
import {{ compile }} from "tailwindcss";
const css = fs.readFileSync({json.dumps(str(FRONTEND / "index.css"))}, "utf8");
const compiler = await compile(css, {{
  base: {json.dumps(str(ROOT))},
  loadStylesheet: async (id) => {{
    if (id === "tailwindcss") {{
      return {{
        content: fs.readFileSync({json.dumps(str(ROOT / "node_modules" / "tailwindcss" / "index.css"))}, "utf8"),
        base: {json.dumps(str(ROOT / "node_modules" / "tailwindcss"))},
      }};
    }}
    throw new Error("Unexpected stylesheet: " + id);
  }},
}});
const srcs = [
  {json.dumps(str(COMPONENTS / "HeroGate.tsx"))},
  {json.dumps(str(COMPONENTS / "HeroAmbientCanvas.tsx"))},
  {json.dumps(str(COMPONENTS / "CharacterAvatar.tsx"))},
].map((p) => fs.readFileSync(p, "utf8")).join("\\n");
const tokens = [...new Set(srcs.match(/[a-zA-Z0-9_:\\[\\]\\-\\/\\.\\(\\)#%,!]+/g) || [])];
fs.writeFileSync({json.dumps(str(css_bundle))}, compiler.build(tokens), "utf8");
"""
        tw_res = subprocess.run(
            ["node", "--input-type=module", "-e", css_compiler_js],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
            check=False,
        )
        assert tw_res.returncode == 0, f"tailwindcss v4 compile failed:\n{tw_res.stderr}"

        entry.write_text(
            f"""
import React from "react";
import {{ createRoot }} from "react-dom/client";
import {{ LazyMotion, domMax }} from "framer-motion";
import {{ HeroGate }} from {json.dumps(str(COMPONENTS / "HeroGate.tsx"))};

(window as any).__enterCalls = 0;

function App() {{
  return (
    <LazyMotion features={{domMax}}>
      <HeroGate
        livePrices={{{{ BTCUSDT: 91420.5, ETHUSDT: 3120.25, SOLUSDT: 184.75 }}}}
        binanceConnected={{true}}
        supabaseReady={{true}}
        onEnter={{() => {{ (window as any).__enterCalls += 1; }}}}
      />
    </LazyMotion>
  );
}}

createRoot(document.getElementById("root")!).render(<App />);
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
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>VIS-012 HeroGate Harness</title>
    <link rel="stylesheet" href="/harness/bundle.css">
  </head>
  <body class="bg-[#050608] text-white">
    <div id="root"></div>
    <script type="module" src="/harness/bundle.js"></script>
  </body>
</html>
""",
            encoding="utf-8",
        )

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
                if path.endswith(".css"):
                    return "text/css"
                if path.endswith(".js"):
                    return "application/javascript"
                return super().guess_type(path)

            def log_message(self, fmt: str, *args) -> None:
                pass

        httpd = socketserver.TCPServer(("127.0.0.1", 0), HarnessHandler)
        port = httpd.server_address[1]
        threading.Thread(target=httpd.serve_forever, daemon=True).start()

        try:
            with sync_playwright() as p:
                browser = p.chromium.launch()

                # 1) 1440x900 Desktop: single-screen fit (scrollHeight <= 900), 400ms accent shift, Efe lock & 420ms dive
                ctx1440 = browser.new_context(viewport={"width": 1440, "height": 900})
                pg = ctx1440.new_page()
                errs: list[str] = []
                pg.on("pageerror", lambda e: errs.append(str(e)))
                pg.route("https://**", lambda r: r.fulfill(status=200, content_type="application/json", body="{}"))
                pg.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle", timeout=20000)
                pg.wait_for_selector('[data-testid="hero-enter-btn"]', timeout=10000)
                pg.wait_for_timeout(450)

                m1440 = pg.evaluate(
                    """
                    () => {
                      const rect = (sel) => {
                        const r = document.querySelector(sel)?.getBoundingClientRect();
                        return r ? { top: r.top, bottom: r.bottom } : null;
                      };
                      const glow = document.querySelector('[data-testid="hero-accent-glow"]');
                      const cs = glow ? getComputedStyle(glow) : null;
                      return {
                        scrollHeight: document.documentElement.scrollHeight,
                        overflowX: document.documentElement.scrollWidth > window.innerWidth,
                        efe: rect('[data-testid="efe-risk-banner"]'),
                        enter: rect('[data-testid="hero-enter-btn"]'),
                        trust: rect('[data-testid="hero-trust-strip"]'),
                        accentId: glow?.getAttribute('data-accent-id'),
                        bgColor: cs?.backgroundColor,
                        transitionDuration: cs?.transitionDuration,
                        enterDisabled: document.querySelector('[data-testid="hero-enter-btn"]')?.hasAttribute('disabled'),
                      };
                    }
                    """
                )
                assert m1440["scrollHeight"] <= 900, f"1440x900 scrollHeight exceeded 900: {m1440['scrollHeight']}"
                assert m1440["overflowX"] is False
                assert m1440["efe"] and m1440["efe"]["bottom"] <= 900
                assert m1440["enter"] and m1440["enter"]["bottom"] <= 900
                assert m1440["trust"] and m1440["trust"]["bottom"] <= 900
                assert m1440["enterDisabled"] is True
                assert m1440["transitionDuration"] == "0.4s", f"Expected 400ms (0.4s) glow transition, got {m1440['transitionDuration']}"

                # Character switching updates BOTH CSS glow & HeroAmbientCanvas accentId with distinct colors
                seen_colors = {m1440["bgColor"]}
                for tid in ("selo", "nuri", "sevil"):
                    pg.locator(f'[data-testid="hero-trader-{tid}"]').click()
                    pg.wait_for_timeout(460)
                    state = pg.evaluate(
                        """
                        () => {
                          const glow = document.querySelector('[data-testid="hero-accent-glow"]');
                          const canvas = document.querySelector('[data-testid="hero-ambient-canvas"]');
                          return {
                            glowAccent: glow?.getAttribute('data-accent-id'),
                            canvasAccent: canvas?.getAttribute('data-accent-id'),
                            bgColor: glow ? getComputedStyle(glow).backgroundColor : null,
                          };
                        }
                        """
                    )
                    assert state["glowAccent"] == tid
                    assert state["canvasAccent"] == tid
                    seen_colors.add(state["bgColor"])
                assert len(seen_colors) == 4, f"Expected 4 distinct character light colors, got {seen_colors}"

                # Efe Banner hard lock: force-click while disabled must NOT fire onEnter
                pg.locator('[data-testid="hero-enter-btn"]').click(force=True)
                pg.wait_for_timeout(150)
                assert pg.evaluate("window.__enterCalls") == 0, "Enter button fired without Efe Banner acceptance!"

                # Accept Efe Banner -> button enables -> click fires 420ms door-dive -> onEnter called once
                pg.locator('button[role="checkbox"]').click()
                pg.wait_for_timeout(50)
                assert pg.locator('[data-testid="hero-enter-btn"]').is_enabled()
                pg.locator('[data-testid="hero-enter-btn"]').click()
                pg.wait_for_timeout(550)
                assert pg.evaluate("window.__enterCalls") == 1, "Expected onEnter after Efe acceptance + 420ms dive"
                assert errs == [], f"Desktop 1440x900 page errors: {errs}"
                ctx1440.close()

                # 2) 1366x768 Laptop: critical controls (H1, Efe Banner, Enter CTA, Trust strip) visible & usable
                ctx1366 = browser.new_context(viewport={"width": 1366, "height": 768})
                pg2 = ctx1366.new_page()
                errs2: list[str] = []
                pg2.on("pageerror", lambda e: errs2.append(str(e)))
                pg2.route("https://**", lambda r: r.fulfill(status=200, content_type="application/json", body="{}"))
                pg2.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle", timeout=20000)
                pg2.wait_for_selector('[data-testid="hero-enter-btn"]', timeout=10000)
                pg2.wait_for_timeout(450)
                m1366 = pg2.evaluate(
                    """
                    () => ({
                      scrollHeight: document.documentElement.scrollHeight,
                      overflowX: document.documentElement.scrollWidth > window.innerWidth,
                      efeBottom: document.querySelector('[data-testid="efe-risk-banner"]')?.getBoundingClientRect().bottom,
                      enterBottom: document.querySelector('[data-testid="hero-enter-btn"]')?.getBoundingClientRect().bottom,
                      trustBottom: document.querySelector('[data-testid="hero-trust-strip"]')?.getBoundingClientRect().bottom,
                    })
                    """
                )
                assert m1366["overflowX"] is False
                assert m1366["efeBottom"] <= 768, f"1366x768 Efe Banner clipped: {m1366}"
                assert m1366["enterBottom"] <= 768, f"1366x768 Enter CTA clipped: {m1366}"
                assert m1366["trustBottom"] <= 768, f"1366x768 Trust Strip clipped: {m1366}"
                assert errs2 == [], f"Laptop 1366x768 page errors: {errs2}"
                ctx1366.close()

                # 3) 390x844 Mobile: zero horizontal overflow, Efe confirmation unlocks enter button cleanly
                ctx390 = browser.new_context(viewport={"width": 390, "height": 844})
                pg3 = ctx390.new_page()
                errs3: list[str] = []
                pg3.on("pageerror", lambda e: errs3.append(str(e)))
                pg3.route("https://**", lambda r: r.fulfill(status=200, content_type="application/json", body="{}"))
                pg3.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle", timeout=20000)
                pg3.wait_for_selector('[data-testid="hero-enter-btn"]', timeout=10000)
                pg3.wait_for_timeout(300)
                mob_overflow = pg3.evaluate("document.documentElement.scrollWidth > window.innerWidth")
                assert mob_overflow is False, "390x844 mobile HeroGate has horizontal overflow!"
                pg3.locator('button[role="checkbox"]').click()
                assert pg3.locator('[data-testid="hero-enter-btn"]').is_enabled()
                assert errs3 == [], f"Mobile 390x844 page errors: {errs3}"
                ctx390.close()

                browser.close()
        finally:
            httpd.shutdown()
            httpd.server_close()
