"""Sprint 3 · TODO-VIS-008 Verification Suite (Static + Real Chromium Playwright).

Verifies ALL 12 acceptance criteria for LivePnL Tactical Cards, 20-tick Real Binance Sparkline,
Mechanical Hazard-Cover Kill-Switch, and GPU scaleX Liquidation Bar:
 1. Isolated 20-tick circular buffers per symbol (BTCUSDT, ETHUSDT, SOLUSDT) on a single WS hub.
 2. FIFO eviction when > 20 ticks arrive (capacity strictly <= 20, oldest dropped).
 3. Exact chronological ordering (oldest -> newest) in buffer and SVG polyline coordinates.
 4. Sparkline drawn strictly from real bookTicker mid prices; honest empty state with 0 fake lines.
 5. Entry price rendered as dashed horizontal reference line at accurate mapped Y coordinate.
 6. Sparkline React update rate capped strictly <= 5 Hz under high-frequency WS bursts.
 7. Force-close callback NEVER fires before 900ms hold completion.
 8. Force-close callback fires STRICTLY ONCE at 900ms with hapticMedium + procedural SFX.
 9. Hold aborts cleanly on pointercancel, pointerleave, window blur, and document.hidden.
10. Mobile touch (390x844, has_touch=True) abort & full 900ms hold work smoothly with 0 overflowX.
11. Liquidation bar uses GPU transform: scaleX() (zero width animation), preserves exact math
    (liqDangerPct vs distToLiqPct) and green -> amber -> crimson tiers + event-based critical cue.
12. Zero animate-pulse, zero Math.random(), zero fake/synthetic price generation, zero new npm deps.

Uses a test-only window.WebSocket fixture injected solely inside Playwright (zero live Binance
network dependency, zero test backdoors in production code, zero dist/ dependency).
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
from tests.app_shell_source import read_app_shell  # D2.1: oda modülleri de taranır

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / "src" / "frontend"
COMPONENTS = FRONTEND / "components"
UTILS = FRONTEND / "utils"

FORBIDDEN_PULSE = "animate" + "-pulse"


def _strip_comments(src: str) -> str:
    src = re.sub(r"/\*[\s\S]*?\*/", "", src)
    src = re.sub(r"//.*", "", src)
    return src


def _compile_tailwind_css(extra_source_files: list[Path], out_css: Path) -> None:
    """Compile real Tailwind v4 CSS in-memory via Node ESM `tailwindcss` (no dist/ required)."""
    sources = [str(p) for p in extra_source_files]
    script = f"""
import fs from "node:fs";
import path from "node:path";
import {{ compile }} from "tailwindcss";

const indexCssPath = {json.dumps(str(FRONTEND / "index.css"))};
const twCssPath = {json.dumps(str(ROOT / "node_modules" / "tailwindcss" / "index.css"))};
const sourceFiles = {json.dumps(sources)};
const outPath = {json.dumps(str(out_css))};

const cssInput = fs.readFileSync(indexCssPath, "utf8");
const compiler = await compile(cssInput, {{
  base: path.dirname(indexCssPath),
  loadStylesheet: async (id, base) => {{
    if (id === "tailwindcss") {{
      return {{ content: fs.readFileSync(twCssPath, "utf8"), base: path.dirname(twCssPath) }};
    }}
    const resolved = path.resolve(base, id);
    return {{ content: fs.readFileSync(resolved, "utf8"), base: path.dirname(resolved) }};
  }},
}});

const candidates = new Set();
for (const file of sourceFiles) {{
  const text = fs.readFileSync(file, "utf8");
  for (const m of text.matchAll(/[A-Za-z0-9_:\\/\\.\\[\\]\\(\\)\\-%#,]+/g)) {{
    candidates.add(m[0]);
  }}
}}
fs.writeFileSync(outPath, compiler.build(Array.from(candidates)), "utf8");
"""
    res = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        timeout=30,
    )
    assert res.returncode == 0, f"Tailwind v4 compile failed:\n{res.stderr}\n{res.stdout}"


def test_vis008_structure_invariants_zero_pulse_and_single_ws_wiring() -> None:
    live_pnl_raw = (COMPONENTS / "LivePnL.tsx").read_text(encoding="utf-8")
    live_pnl = _strip_comments(live_pnl_raw)
    ring_raw = (UTILS / "tickHistoryRing.ts").read_text(encoding="utf-8")
    ring = _strip_comments(ring_raw)
    app = _strip_comments(read_app_shell())
    sfx = _strip_comments((UTILS / "sfx.ts").read_text(encoding="utf-8"))
    hub = _strip_comments((UTILS / "binanceStreamHub.ts").read_text(encoding="utf-8"))

    # 1. Zero animate-pulse & zero Math.random in all VIS-008 files
    for name, text in (
        ("LivePnL.tsx", live_pnl_raw),
        ("tickHistoryRing.ts", ring_raw),
        ("sfx.ts", sfx),
        ("binanceStreamHub.ts", hub),
    ):
        assert FORBIDDEN_PULSE not in text, f"{name} must not contain {FORBIDDEN_PULSE}"
        assert "Math.random(" not in text, f"{name} must not use Math.random("

    # 2. TickHistoryRing invariants: capacity 20, >= 200ms (<= 5 Hz), 3 symbols, Float64Array circular ring
    assert "TICK_RING_CAPACITY = 20" in ring
    assert "SPARKLINE_MIN_INTERVAL_MS" in ring
    for sym in ("BTCUSDT", "ETHUSDT", "SOLUSDT"):
        assert f'"{sym}"' in ring, f"Missing tracked symbol {sym} in tickHistoryRing.ts"
    assert "Float64Array" in ring
    assert "requestAnimationFrame(" not in ring, "tickHistoryRing must not spawn raw rAF loops"
    assert "document.hidden" in ring

    # 3. Single shared binanceStreamHub.subscribeBookTicker in App.tsx (zero duplicate WS)
    assert app.count("binanceStreamHub.subscribeBookTicker(") == 1, (
        "App.tsx must feed TickHistoryRing from its single existing binanceStreamHub.subscribeBookTicker"
    )
    assert "tickHistoryRef.current?.push(sym, mid)" in app
    assert "priceHistory={tickHistoryRef.current}" in app
    assert "React.lazy(" in app and "./components/LivePnL" in app

    # 4. LivePnL Kill-Switch, Sparkline, and GPU scaleX liquidation bar invariants
    assert "HOLD_DURATION_MS = 900" in live_pnl
    assert "hapticMedium()" in live_pnl
    assert "playKillSwitchSnap()" in live_pnl
    assert "hazard-tape-banner" in live_pnl
    assert "kill-switch-cover" in live_pnl
    assert "kill-switch-fill" in live_pnl
    assert "sparkline-entry-line" in live_pnl
    assert "strokeDasharray" in live_pnl
    assert "liq-danger-bar" in live_pnl
    assert "scaleX(${liqBarScale})" in live_pnl
    assert "scaleX(${progress / 100})" in live_pnl
    assert "style={{ width:" not in live_pnl, "Liquidation bar must NOT animate CSS width"
    assert "React.memo" in live_pnl, "PositionSparkline must be memoized to isolate 5 Hz updates"
    assert "document.hidden" in live_pnl and "visibilitychange" in live_pnl and "cancelAnimationFrame(" in live_pnl

    # 5. Procedural Kill-Switch SFX in sfx.ts & zero new npm dependencies
    assert "export function playKillSwitchSnap()" in sfx
    pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    assert len(pkg.get("dependencies", {})) <= 9, f"Unexpected npm deps: {pkg.get('dependencies')}"


def test_vis008_real_chromium_sparkline_5hz_killswitch_touch_and_scalex() -> None:
    """Real Chromium Playwright verification of all 12 VIS-008 criteria via test-only WS fixture."""
    esbuild_bin = require_esbuild_and_playwright(ROOT)
    from playwright.sync_api import sync_playwright

    with tempfile.TemporaryDirectory(prefix="tao_vis008_") as tmp:
        tmp_path = Path(tmp)
        entry = tmp_path / "entry.tsx"
        bundle = tmp_path / "bundle.js"
        compiled_css = tmp_path / "compiled.css"
        html_file = tmp_path / "index.html"

        entry.write_text(
            f"""
import React, {{ Profiler, useEffect, useRef, useState }} from "react";
import {{ createRoot }} from "react-dom/client";
import {{ LazyMotion, domMax }} from "framer-motion";
import {{ LivePnL, OpenPosition }} from {json.dumps(str(COMPONENTS / "LivePnL.tsx"))};
import {{ binanceStreamHub }} from {json.dumps(str(UTILS / "binanceStreamHub.ts"))};
import {{ TickHistoryRing }} from {json.dumps(str(UTILS / "tickHistoryRing.ts"))};

const INITIAL_POSITIONS: OpenPosition[] = [
  {{
    positionId: "pos-btc-safe",
    traderId: "kemal",
    nickname: "Tahta Kemal",
    symbol: "BTCUSDT",
    side: "LONG",
    entryPrice: 90000,
    qty: 0.25,
    leverage: 20,
    isolatedMargin: 1125,
    liquidationPrice: 85500,
    stopLoss: 89000,
    takeProfit: 92000,
    reasonEntry: "Emir defteri alıcı dengesi +0.62",
  }},
  {{
    positionId: "pos-eth-warn",
    traderId: "nuri",
    nickname: "Fonlama Nuri",
    symbol: "ETHUSDT",
    side: "SHORT",
    entryPrice: 3000,
    qty: 4.0,
    leverage: 25,
    isolatedMargin: 480,
    liquidationPrice: 3120,
    stopLoss: null,
    takeProfit: null,
    reasonEntry: "Pozitif funding aşırısı (+0.045%)",
  }},
  {{
    positionId: "pos-sol-crit",
    traderId: "selo",
    nickname: "Selo Roket",
    symbol: "SOLUSDT",
    side: "LONG",
    entryPrice: 150.0,
    qty: 50,
    leverage: 75,
    isolatedMargin: 100,
    liquidationPrice: 148.0,
    stopLoss: null,
    takeProfit: null,
    reasonEntry: "75x agresif kırılım girişi",
  }},
];

function Harness() {{
  const ringRef = useRef<TickHistoryRing | null>(null);
  if (!ringRef.current) ringRef.current = new TickHistoryRing();

  const [positions, setPositions] = useState<OpenPosition[]>(INITIAL_POSITIONS);
  const [livePrices, setLivePrices] = useState<Record<string, number>>({{
    BTCUSDT: 90020,
    ETHUSDT: 3054,   // adverseMove=54, distEntryToLiq=120 => liqDangerPct=45% (warn)
    SOLUSDT: 148.4,  // adverseMove=1.6, distEntryToLiq=2.0 => liqDangerPct=80% (critical)
  }});
  const [connected, setConnected] = useState<boolean>(true);
  const closedIdsRef = useRef<string[]>([]);
  const sparklineCommitsRef = useRef<number>(0);

  useEffect(() => {{
    const unsubBook = binanceStreamHub.subscribeBookTicker((tick) => {{
      ringRef.current?.push(tick.symbol, tick.mid);
    }});
    const unsubStatus = binanceStreamHub.subscribeStatus((s) => {{
      setConnected(s.connected);
    }});

    (window as any).__vis008 = {{
      getTicks: (sym: string) => ringRef.current?.getTicks(sym) ?? [],
      getRevision: () => ringRef.current?.getRevision() ?? 0,
      getClosedIds: () => [...closedIdsRef.current],
      resetClosedIds: () => {{ closedIdsRef.current = []; }},
      setLivePrice: (sym: string, px: number) =>
        setLivePrices((prev) => ({{ ...prev, [sym]: px }})),
      restorePositions: () => setPositions(INITIAL_POSITIONS),
      resetCommitCount: () => {{ sparklineCommitsRef.current = 0; }},
      getCommitCount: () => sparklineCommitsRef.current,
    }};

    return () => {{
      unsubBook();
      unsubStatus();
      ringRef.current?.dispose();
    }};
  }}, []);

  return (
    <LazyMotion features={{domMax}}>
      <div className="min-h-screen bg-[#050608] p-4 text-zinc-100">
        <Profiler
          id="live-pnl-tree"
          onRender={{() => {{
            sparklineCommitsRef.current += 1;
          }}}}
        >
          <LivePnL
            positions={{positions}}
            livePrices={{livePrices}}
            binanceConnected={{connected}}
            priceHistory={{ringRef.current}}
            onForceClose={{(pos) => {{
              closedIdsRef.current.push(pos.positionId);
            }}}}
            onTriggerPulse={{() => {{}}}}
          />
        </Profiler>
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
            timeout=60,
        )
        assert build.returncode == 0, f"esbuild failed:\n{build.stderr}\n{build.stdout}"

        _compile_tailwind_css(
            [
                entry,
                COMPONENTS / "LivePnL.tsx",
                COMPONENTS / "CharacterAvatar.tsx",
            ],
            compiled_css,
        )

        html_file.write_text(
            """<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="stylesheet" href="/__harness/compiled.css" />
</head>
<body class="bg-[#050608] text-zinc-100">
  <div id="root"></div>
  <script type="module" src="/__harness/bundle.js"></script>
</body>
</html>
""",
            encoding="utf-8",
        )

        class DualRootHandler(http.server.SimpleHTTPRequestHandler):
            def translate_path(self, path: str) -> str:
                clean = path.split("?", 1)[0]
                if clean.startswith("/__harness/"):
                    return str(tmp_path / clean.removeprefix("/__harness/"))
                return str((ROOT / "public") / clean.lstrip("/"))

            def log_message(self, format: str, *args) -> None:
                return

        handler = functools.partial(DualRootHandler, directory=str(ROOT / "public"))
        httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()

        # Test-only controlled Binance bookTicker WebSocket + Haptic + Audio + Visibility harness
        test_only_init_script = """
        (() => {
          window.__wsInstances = [];
          window.__wsOpenCount = 0;
          window.__vibrateLog = [];
          window.__audioOscCount = 0;

          // Mock navigator.vibrate to verify hapticMedium([35,30,35])
          Object.defineProperty(navigator, "vibrate", {
            configurable: true,
            value: (pattern) => {
              window.__vibrateLog.push(Array.isArray(pattern) ? [...pattern] : pattern);
              return true;
            },
          });

          // Wrap AudioContext to verify procedural Kill-Switch SFX runs cleanly without failing in headless
          const OrigAC = window.AudioContext || window.webkitAudioContext;
          class MockAudioParam {
            setValueAtTime() {}
            exponentialRampToValueAtTime() {}
            linearRampToValueAtTime() {}
            setTargetAtTime() {}
          }
          class MockNode {
            connect(dest) { return dest || this; }
            start() {}
            stop() {}
            disconnect() {}
          }
          class SpyAudioContext {
            constructor() {
              this.state = "running";
              this.currentTime = 0;
              this.sampleRate = 44100;
              this.destination = new MockNode();
            }
            resume() { this.state = "running"; return Promise.resolve(); }
            suspend() { this.state = "suspended"; return Promise.resolve(); }
            createBuffer(ch, len, sr) {
              return { sampleRate: sr, getChannelData: () => new Float32Array(len) };
            }
            createBufferSource() { return new MockNode(); }
            createBiquadFilter() {
              const n = new MockNode();
              n.frequency = new MockAudioParam();
              n.Q = new MockAudioParam();
              return n;
            }
            createOscillator() {
              window.__audioOscCount += 1;
              const n = new MockNode();
              n.frequency = new MockAudioParam();
              return n;
            }
            createGain() {
              const n = new MockNode();
              n.gain = new MockAudioParam();
              return n;
            }
          }
          window.AudioContext = SpyAudioContext;
          window.webkitAudioContext = SpyAudioContext;

          // Controllable document.hidden override
          let mockHidden = false;
          Object.defineProperty(document, "hidden", {
            configurable: true,
            get: () => mockHidden,
          });
          Object.defineProperty(document, "visibilityState", {
            configurable: true,
            get: () => (mockHidden ? "hidden" : "visible"),
          });
          window.__setTabHidden = (val) => {
            mockHidden = Boolean(val);
            document.dispatchEvent(new Event("visibilitychange"));
          };

          // Test-only Binance combined stream WebSocket fixture (zero real network!)
          class MockBinanceWebSocket {
            static CONNECTING = 0;
            static OPEN = 1;
            static CLOSING = 2;
            static CLOSED = 3;
            constructor(url) {
              this.url = url;
              this.readyState = 0;
              this.onopen = null;
              this.onmessage = null;
              this.onclose = null;
              this.onerror = null;
              window.__wsInstances.push(this);
              window.__wsOpenCount += 1;
              setTimeout(() => {
                if (this.readyState === 3) return;
                this.readyState = 1;
                if (typeof this.onopen === "function") this.onopen(new Event("open"));
              }, 10);
            }
            send() {}
            close() {
              this.readyState = 3;
              if (typeof this.onclose === "function") this.onclose(new Event("close"));
            }
          }
          window.WebSocket = MockBinanceWebSocket;

          window.__emitBookTicker = (symbol, bid, ask) => {
            const symLower = symbol.toLowerCase();
            const payload = JSON.stringify({
              stream: `${symLower}@bookTicker`,
              data: {
                s: symbol.toUpperCase(),
                b: String(bid),
                a: String(ask),
              },
            });
            for (const ws of window.__wsInstances) {
              if (ws.readyState === 1 && typeof ws.onmessage === "function") {
                ws.onmessage({ data: payload });
              }
            }
          };
        })();
        """

        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(headless=True)

                # ==================== DESKTOP (1440x900) FULL VERIFICATION ====================
                ctx = browser.new_context(viewport={"width": 1440, "height": 900})
                ctx.add_init_script(test_only_init_script)
                page = ctx.new_page()
                page_errors: list[str] = []
                page.on("pageerror", lambda e: page_errors.append(str(e)))
                page.goto(f"http://127.0.0.1:{port}/__harness/index.html", wait_until="networkidle")
                page.wait_for_selector('[data-testid="live-pnl-card"]', timeout=5000)
                page.wait_for_timeout(80)  # allow MockBinanceWebSocket.onopen

                # Criterion 1: Single shared WebSocket + isolated empty state before ticks
                ws_count = page.evaluate("window.__wsOpenCount")
                assert ws_count == 1, f"Expected strictly 1 shared binanceStreamHub WS, got {ws_count}"
                assert page.locator('[data-testid="sparkline-empty"]').count() == 3
                assert page.locator('[data-testid="sparkline-line"]').count() == 0

                # Criterion 1 & 4: Push 12 BTC, 7 ETH, 0 SOL real bookTicker frames
                page.evaluate("""() => {
                  for (let i = 1; i <= 12; i++) {
                    const mid = 89990 + i * 2;
                    window.__emitBookTicker("BTCUSDT", mid - 0.5, mid + 0.5);
                  }
                  for (let j = 1; j <= 7; j++) {
                    const mid = 3040 + j * 2;
                    window.__emitBookTicker("ETHUSDT", mid - 0.25, mid + 0.25);
                  }
                }""")
                page.wait_for_timeout(280)

                btc_ticks = page.evaluate('window.__vis008.getTicks("BTCUSDT")')
                eth_ticks = page.evaluate('window.__vis008.getTicks("ETHUSDT")')
                sol_ticks = page.evaluate('window.__vis008.getTicks("SOLUSDT")')
                assert btc_ticks == [89990 + i * 2 for i in range(1, 13)], f"BTC mismatch: {btc_ticks}"
                assert eth_ticks == [3040 + j * 2 for j in range(1, 8)], f"ETH mismatch: {eth_ticks}"
                assert sol_ticks == [], f"SOL must remain empty, got {sol_ticks}"

                # SOL card still shows empty state with 0 polylines (no fake line!)
                sol_card = page.locator('[data-testid="live-pnl-card"][data-symbol="SOLUSDT"]')
                assert sol_card.locator('[data-testid="sparkline-empty"]').count() == 1
                assert sol_card.locator('[data-testid="sparkline-line"]').count() == 0

                # Criterion 2 & 3: Push 16 MORE BTC ticks (total 28 > 20) -> oldest 8 evicted, order chronological
                page.evaluate("""() => {
                  for (let i = 13; i <= 28; i++) {
                    const mid = 89990 + i * 2;
                    window.__emitBookTicker("BTCUSDT", mid - 0.5, mid + 0.5);
                  }
                }""")
                page.wait_for_timeout(280)

                btc_after_evict = page.evaluate('window.__vis008.getTicks("BTCUSDT")')
                expected_20 = [89990 + i * 2 for i in range(9, 29)]
                assert len(btc_after_evict) == 20, f"Buffer exceeded 20: {len(btc_after_evict)}"
                assert btc_after_evict == expected_20, f"FIFO eviction / order mismatch: {btc_after_evict}"

                # Criterion 3, 4 & 5: Verify SVG polyline coordinates + dashed entry line math
                btc_svg_check = page.evaluate("""() => {
                  const card = document.querySelector('[data-testid="live-pnl-card"][data-symbol="BTCUSDT"]');
                  const poly = card.querySelector('[data-testid="sparkline-line"]');
                  const entryLine = card.querySelector('[data-testid="sparkline-entry-line"]');
                  const pts = poly.getAttribute("points").trim().split(/\\s+/).map((p) => {
                    const [x, y] = p.split(",").map(Number);
                    return { x, y };
                  });
                  return {
                    count: pts.length,
                    pts,
                    entryY1: Number(entryLine.getAttribute("y1")),
                    entryY2: Number(entryLine.getAttribute("y2")),
                    dash: entryLine.getAttribute("stroke-dasharray"),
                  };
                }""")
                assert btc_svg_check["count"] == 20
                assert btc_svg_check["dash"] == "3 3", f"Entry line not dashed: {btc_svg_check['dash']}"
                assert btc_svg_check["entryY1"] == btc_svg_check["entryY2"], "Entry line must be horizontal"

                # Verify strictly ascending X and exact mapped Y for every single point & entryPrice=90000
                min_v = min([90000] + expected_20)
                max_v = max([90000] + expected_20)
                for idx, pt in enumerate(btc_svg_check["pts"]):
                    if idx > 0:
                        assert pt["x"] > btc_svg_check["pts"][idx - 1]["x"], "Polyline X must be chronological"
                    expected_y = 5.0 + ((max_v - expected_20[idx]) / (max_v - min_v)) * 28.0
                    assert abs(pt["y"] - expected_y) <= 0.2, f"Point {idx} Y mismatch: {pt['y']} vs {expected_y}"
                expected_entry_y = 5.0 + ((max_v - 90000.0) / (max_v - min_v)) * 28.0
                assert abs(btc_svg_check["entryY1"] - expected_entry_y) <= 0.2

                # Single real tick on SOL -> dashed entry line + 1 head dot, ZERO fake polyline
                page.evaluate('window.__emitBookTicker("SOLUSDT", 148.35, 148.45)')
                page.wait_for_timeout(280)
                assert sol_card.locator('[data-testid="sparkline-entry-line"]').count() == 1
                assert sol_card.locator('[data-testid="sparkline-head"]').count() == 1
                assert sol_card.locator('[data-testid="sparkline-line"]').count() == 0

                # Criterion 6: 5 Hz rate cap under heavy 55-tick / 920ms WebSocket burst (ring emits AND React commits)
                page.wait_for_timeout(250)  # settle previous timer window
                burst_stats = page.evaluate("""async () => {
                  const revStart = window.__vis008.getRevision();
                  window.__vis008.resetCommitCount();
                  const start = performance.now();
                  let sent = 0;
                  await new Promise((resolve) => {
                    const iv = setInterval(() => {
                      sent += 1;
                      const mid = 90100 + sent;
                      window.__emitBookTicker("BTCUSDT", mid - 0.5, mid + 0.5);
                      if (sent >= 55 || performance.now() - start >= 920) {
                        clearInterval(iv);
                        resolve();
                      }
                    }, 15);
                  });
                  const elapsedMs = performance.now() - start;
                  const revEnd = window.__vis008.getRevision();
                  const reactCommitsDuringWindow = window.__vis008.getCommitCount();
                  // Wait for trailing flush to ensure final tick reaches UI
                  await new Promise((r) => setTimeout(r, 260));
                  const finalTicks = window.__vis008.getTicks("BTCUSDT");
                  return {
                    sent,
                    elapsedMs,
                    emitsDuringWindow: revEnd - revStart,
                    reactCommitsDuringWindow,
                    lastTick: finalTicks[finalTicks.length - 1],
                    len: finalTicks.length,
                  };
                }""")
                assert burst_stats["sent"] >= 40, f"Burst too small: {burst_stats}"
                assert burst_stats["emitsDuringWindow"] <= 5, (
                    f"Sparkline ring exceeded 5 Hz cap: {burst_stats['emitsDuringWindow']} emits in "
                    f"{burst_stats['elapsedMs']:.0f}ms"
                )
                assert burst_stats["reactCommitsDuringWindow"] <= 5, (
                    f"React render frequency exceeded 5 Hz cap: {burst_stats['reactCommitsDuringWindow']} commits in "
                    f"{burst_stats['elapsedMs']:.0f}ms"
                )
                assert burst_stats["len"] == 20
                assert burst_stats["lastTick"] == 90100 + burst_stats["sent"]

                # Criterion 11: Liquidation bar GPU scaleX + exact math + 3 tiers + zero CSS width
                liq_audit = page.evaluate("""() => {
                  return Array.from(document.querySelectorAll('[data-testid="live-pnl-card"]')).map((card) => {
                    const bar = card.querySelector('[data-testid="liq-danger-bar"]');
                    const style = getComputedStyle(bar);
                    const match = style.transform.match(/matrix\\(([-0-9.e]+),/);
                    return {
                      symbol: card.getAttribute("data-symbol"),
                      tier: bar.getAttribute("data-danger-tier"),
                      dangerPct: Number(bar.getAttribute("data-danger-pct")),
                      distToLiqPct: Number(bar.getAttribute("data-dist-to-liq-pct")),
                      inlineWidth: bar.style.width,
                      inlineTransform: bar.style.transform,
                      computedScaleX: match ? Number(match[1]) : null,
                      hasCritBadge: Boolean(card.querySelector('[data-testid="liq-critical-badge"]')),
                      hasCritFlash: Boolean(card.querySelector('[data-testid="liq-critical-flash"]')),
                      text: card.textContent,
                    };
                  });
                }""")
                by_sym = {row["symbol"]: row for row in liq_audit}
                # Safe BTC (in profit: dangerPct=0 -> min scaleX=0.04)
                assert by_sym["BTCUSDT"]["tier"] == "safe"
                assert by_sym["BTCUSDT"]["dangerPct"] == 0
                assert abs(by_sym["BTCUSDT"]["computedScaleX"] - 0.04) <= 0.01
                assert by_sym["BTCUSDT"]["inlineWidth"] == ""
                # Warn ETH (adverse 54 / 120 = 45%, distToLiq = |3054-3120|/3054*100 = 2.16%)
                assert by_sym["ETHUSDT"]["tier"] == "warn"
                assert by_sym["ETHUSDT"]["dangerPct"] == 45
                assert abs(by_sym["ETHUSDT"]["distToLiqPct"] - 2.16) <= 0.05
                assert abs(by_sym["ETHUSDT"]["computedScaleX"] - 0.45) <= 0.02
                assert by_sym["ETHUSDT"]["inlineWidth"] == ""
                # Critical SOL (adverse 1.6 / 2.0 = 80%, distToLiq = |148.4-148.0|/148.4*100 = 0.27%)
                assert by_sym["SOLUSDT"]["tier"] == "critical"
                assert by_sym["SOLUSDT"]["dangerPct"] == 80
                assert abs(by_sym["SOLUSDT"]["distToLiqPct"] - 0.27) <= 0.05
                assert abs(by_sym["SOLUSDT"]["computedScaleX"] - 0.80) <= 0.02
                assert by_sym["SOLUSDT"]["inlineWidth"] == ""
                assert by_sym["SOLUSDT"]["hasCritBadge"] is True
                assert by_sym["SOLUSDT"]["hasCritFlash"] is True

                # Criterion 7: Release BEFORE 900ms (at 420ms) MUST open hatch, scale fill, and NOT force-close
                btc_btn = page.locator('[data-testid="live-pnl-card"][data-symbol="BTCUSDT"] [data-testid="kill-switch-btn"]')
                box = btc_btn.bounding_box()
                assert box is not None and box["height"] >= 44
                cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2

                page.mouse.move(cx, cy)
                page.mouse.down()
                page.wait_for_timeout(420)
                mid_hold = page.evaluate("""() => {
                  const card = document.querySelector('[data-testid="live-pnl-card"][data-symbol="BTCUSDT"]');
                  const btn = card.querySelector('[data-testid="kill-switch-btn"]');
                  const cover = card.querySelector('[data-testid="kill-switch-cover"]');
                  const fill = card.querySelector('[data-testid="kill-switch-fill"]');
                  const cm = getComputedStyle(cover).transform.match(/matrix\\([^,]+,[^,]+,[^,]+,[^,]+,\\s*([-0-9.e]+),/);
                  const fm = getComputedStyle(fill).transform.match(/matrix\\(([-0-9.e]+),/);
                  return {
                    holding: btn.getAttribute("data-holding"),
                    coverTx: cm ? Number(cm[1]) : 0,
                    fillScaleX: fm ? Number(fm[1]) : 0,
                    closed: window.__vis008.getClosedIds(),
                  };
                }""")
                assert mid_hold["holding"] == "true"
                assert mid_hold["coverTx"] > 20, f"Safety cover failed to slide open: {mid_hold}"
                assert 0.15 < mid_hold["fillScaleX"] < 0.85, f"Fill scaleX out of mid-hold range: {mid_hold}"
                assert mid_hold["closed"] == [], "Force-close must NOT fire before 900ms!"

                page.mouse.up()
                page.wait_for_timeout(650)
                assert page.evaluate("window.__vis008.getClosedIds()") == []

                # Criterion 9a: pointercancel aborts cleanly
                page.mouse.move(cx, cy)
                page.mouse.down()
                page.wait_for_timeout(300)
                page.evaluate("""() => {
                  const btn = document.querySelector('[data-testid="live-pnl-card"][data-symbol="BTCUSDT"] [data-testid="kill-switch-btn"]');
                  btn.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true }));
                }""")
                page.mouse.up()
                page.wait_for_timeout(750)
                assert page.evaluate("window.__vis008.getClosedIds()") == [], "pointercancel must abort hold"

                # Criterion 9b: pointerleave aborts cleanly
                page.mouse.move(cx, cy)
                page.mouse.down()
                page.wait_for_timeout(300)
                page.mouse.move(cx + box["width"] + 40, cy)
                page.wait_for_timeout(750)
                page.mouse.up()
                assert page.evaluate("window.__vis008.getClosedIds()") == [], "pointerleave must abort hold"

                # Criterion 9c: window blur aborts cleanly
                page.mouse.move(cx, cy)
                page.mouse.down()
                page.wait_for_timeout(300)
                page.evaluate('window.dispatchEvent(new Event("blur"))')
                page.wait_for_timeout(750)
                page.mouse.up()
                assert page.evaluate("window.__vis008.getClosedIds()") == [], "window blur must abort hold"

                # Criterion 9d: document.hidden aborts cleanly
                page.mouse.move(cx, cy)
                page.mouse.down()
                page.wait_for_timeout(300)
                page.evaluate("window.__setTabHidden(true)")
                page.wait_for_timeout(750)
                page.mouse.up()
                page.evaluate("window.__setTabHidden(false)")
                assert page.evaluate("window.__vis008.getClosedIds()") == [], "document.hidden must abort hold"

                # Criterion 8: Full >= 900ms hold fires callback STRICTLY ONCE + hapticMedium + SFX
                page.evaluate("window.__vibrateLog = []; window.__audioOscCount = 0;")
                page.mouse.move(cx, cy)
                page.mouse.down()
                page.wait_for_timeout(1150)
                page.mouse.up()
                page.wait_for_timeout(120)

                closed_after_hold = page.evaluate("window.__vis008.getClosedIds()")
                vibrate_log = page.evaluate("window.__vibrateLog")
                osc_count = page.evaluate("window.__audioOscCount")
                assert closed_after_hold == ["pos-btc-safe"], f"Expected single force-close, got {closed_after_hold}"
                assert [35, 30, 35] in vibrate_log, f"Expected hapticMedium [35,30,35] in {vibrate_log}"
                assert osc_count >= 2, f"Expected procedural Kill-Switch SFX oscillators, got {osc_count}"
                assert page_errors == [], f"Desktop page errors: {page_errors}"
                ctx.close()

                # ==================== MOBILE TOUCH (390x844, has_touch=True) ====================
                m_ctx = browser.new_context(
                    viewport={"width": 390, "height": 844},
                    has_touch=True,
                    is_mobile=True,
                )
                m_ctx.add_init_script(test_only_init_script)
                m_page = m_ctx.new_page()
                m_errors: list[str] = []
                m_page.on("pageerror", lambda e: m_errors.append(str(e)))
                m_page.goto(f"http://127.0.0.1:{port}/__harness/index.html", wait_until="networkidle")
                m_page.wait_for_selector('[data-testid="live-pnl-card"]', timeout=5000)
                m_page.wait_for_timeout(80)

                # Feed real ticks on mobile
                m_page.evaluate("""() => {
                  for (let i = 1; i <= 10; i++) {
                    window.__emitBookTicker("BTCUSDT", 89995 + i, 89997 + i);
                  }
                }""")
                m_page.wait_for_timeout(260)

                # Zero horizontal overflow on 390px mobile
                overflow_x = m_page.evaluate(
                    "document.documentElement.scrollWidth > document.documentElement.clientWidth"
                )
                assert overflow_x is False, "Mobile 390x844 LivePnL must have zero horizontal overflow"

                # Mobile touch hold + touch cancel abort
                m_btn = m_page.locator('[data-testid="live-pnl-card"][data-symbol="BTCUSDT"] [data-testid="kill-switch-btn"]')
                m_box = m_btn.bounding_box()
                assert m_box is not None and m_box["height"] >= 44
                mx, my = m_box["x"] + m_box["width"] / 2, m_box["y"] + m_box["height"] / 2

                m_page.evaluate(
                    """({x, y}) => {
                      const btn = document.querySelector('[data-testid="live-pnl-card"][data-symbol="BTCUSDT"] [data-testid="kill-switch-btn"]');
                      btn.dispatchEvent(new PointerEvent("pointerdown", {
                        bubbles: true, cancelable: true, pointerId: 7, pointerType: "touch", clientX: x, clientY: y, isPrimary: true
                      }));
                    }""",
                    {"x": mx, "y": my},
                )
                m_page.wait_for_timeout(300)
                # Touch drag off button (> 8px tolerance) must cancel hold
                m_page.evaluate(
                    """({x, y}) => {
                      const btn = document.querySelector('[data-testid="live-pnl-card"][data-symbol="BTCUSDT"] [data-testid="kill-switch-btn"]');
                      btn.dispatchEvent(new PointerEvent("pointermove", {
                        bubbles: true, cancelable: true, pointerId: 7, pointerType: "touch", clientX: x, clientY: y + 120, isPrimary: true
                      }));
                    }""",
                    {"x": mx, "y": my},
                )
                m_page.wait_for_timeout(750)
                assert m_page.evaluate("window.__vis008.getClosedIds()") == [], "Mobile drag-off must abort hold"

                # Full 900ms touch hold succeeds strictly once
                m_page.evaluate(
                    """({x, y}) => {
                      const btn = document.querySelector('[data-testid="live-pnl-card"][data-symbol="BTCUSDT"] [data-testid="kill-switch-btn"]');
                      btn.dispatchEvent(new PointerEvent("pointerdown", {
                        bubbles: true, cancelable: true, pointerId: 8, pointerType: "touch", clientX: x, clientY: y, isPrimary: true
                      }));
                    }""",
                    {"x": mx, "y": my},
                )
                m_page.wait_for_timeout(1100)
                m_page.evaluate(
                    """({x, y}) => {
                      const btn = document.querySelector('[data-testid="live-pnl-card"][data-symbol="BTCUSDT"] [data-testid="kill-switch-btn"]');
                      btn.dispatchEvent(new PointerEvent("pointerup", {
                        bubbles: true, cancelable: true, pointerId: 8, pointerType: "touch", clientX: x, clientY: y, isPrimary: true
                      }));
                    }""",
                    {"x": mx, "y": my},
                )
                assert m_page.evaluate("window.__vis008.getClosedIds()") == ["pos-btc-safe"]
                assert m_errors == [], f"Mobile page errors: {m_errors}"
                m_ctx.close()
                browser.close()
        finally:
            httpd.shutdown()
