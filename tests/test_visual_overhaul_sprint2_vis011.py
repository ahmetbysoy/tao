"""Sprint 2 · TODO-VIS-011 Regression Tests (Structural + Real React 18 / Chromium Runtime).

Covers:
1. Full-width ResizeObserver-scaled SVG candle chart (paddingX=16, >=85% candle width coverage
   on both desktop and 390x844 mobile).
2. 600ms expanding crimson/amber shockwave ring on event candles (`< Olay` / `Olay >` & playback).
3. Red crime-board string connected `ReplayEvidenceCard` (real CharacterAvatar portrait, real PnL,
   event summary, and 1-click Turkish voice reaction).
4. VHS phosphor CRT layer & real-time SMPTE frame counter.
5. Mobile single-row horizontally scrollable chip strip keeping candle chart above the fold.
6. Strict preservation of `evaluateReplayCandle` math, `test_tur3_replay.py`, reduced-motion,
   zero Math.random(, zero animate-pulse, and zero new npm dependencies.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import tempfile
from pathlib import Path

from tests.runtime_test_helpers import require_esbuild_and_playwright

REPO = Path(__file__).resolve().parents[1]
FRONTEND = REPO / "src" / "frontend"
COMPONENTS = FRONTEND / "components"
UTILS = FRONTEND / "utils"
PUBLIC = REPO / "public"


def _strip_js_comments(src: str) -> str:
    src = re.sub(r"/\*[\s\S]*?\*/", "", src)
    src = re.sub(r"//.*", "", src)
    return src


def test_vis011_components_structure_and_invariants():
    replay_code = _strip_js_comments((COMPONENTS / "CandleReplay.tsx").read_text(encoding="utf-8"))
    evidence_code = _strip_js_comments(
        (COMPONENTS / "ReplayEvidenceCard.tsx").read_text(encoding="utf-8")
    )

    for token in (
        "CHART_PADDING_X = 16",
        "SHOCK_RING_DURATION_MS = 600",
        "ResizeObserver",
        "<ReplayEvidenceCard",
        'data-testid="replay-shock-ring"',
        'data-testid="replay-crime-string"',
        'data-testid="replay-vhs-overlay"',
        'data-testid="replay-frame-counter"',
        'data-testid="replay-mobile-chip-strip"',
        "AnimatePresence",
        "evaluateReplayCandle",
        # Preserved TODO-011 tokens
        "hoveredIdx",
        "KARE DONDURULDU",
        "cursor-crosshair",
        "ev-pin-",
        "liq-pin-",
    ):
        assert token in replay_code, f"CandleReplay.tsx missing required token: {token}"

    for token in (
        'data-testid="replay-evidence-card"',
        'data-testid="replay-evidence-pnl"',
        'data-testid="replay-evidence-summary"',
        'data-testid="replay-evidence-voice-btn"',
        "<CharacterAvatar",
        "Sesli Tepki",
    ):
        assert token in evidence_code, f"ReplayEvidenceCard.tsx missing required token: {token}"

    assert "Math.random(" not in replay_code
    assert "Math.random(" not in evidence_code
    assert "animate-pulse" not in replay_code
    assert "animate-pulse" not in evidence_code

    # evaluateReplayCandle implementation in utils/candleReplay.ts remains intact
    engine_src = (UTILS / "candleReplay.ts").read_text(encoding="utf-8")
    assert "export function evaluateReplayCandle(" in engine_src
    assert "candle.low <= position.liquidationPrice" in engine_src
    assert "candle.high >= position.liquidationPrice" in engine_src


def test_vis011_no_new_npm_dependencies_added():
    pkg = json.loads((REPO / "package.json").read_text(encoding="utf-8"))
    deps = set(pkg.get("dependencies", {}).keys())
    assert "framer-motion" in deps
    for forbidden in ("d3", "echarts", "chart.js", "gsap", "howler"):
        assert forbidden not in deps


def test_candle_replay_vis011_runtime_behavior_in_chromium():
    """Real React 18 + LazyMotion + Chromium behavioral test for TODO-VIS-011.

    Verifies ACTUAL compiled CandleReplay + ReplayEvidenceCard across Desktop (1360x860),
    Mobile (390x844), and prefers-reduced-motion: reduce:
    1. Candles fill >= 85% of SVG chart width on BOTH desktop and 390x844 mobile.
    2. Clicking `Olay >` & `< Olay` triggers the 600ms shockwave ring, renders the red
       crime-board string, opens ReplayEvidenceCard with loaded debtor portrait, real PnL,
       event summary, and working 1-click voice reaction button.
    3. Shockwave ring clears cleanly after 600ms while ReplayEvidenceCard remains readable.
    4. VHS phosphor overlay activates during playback and real-time FRAME counter advances.
    5. Mobile 390x844 renders single-row horizontally scrollable chip strip and places the
       candle chart cleanly above the fold with zero horizontal page overflow.
    6. Reduced-motion mode uses static shock ring (`data-reduced-motion="true"`) and keeps
       VHS phosphor glow calm (`data-active="false"`).
    """
    esbuild_bin = require_esbuild_and_playwright(REPO)
    from playwright.sync_api import sync_playwright

    base_ts = 1_795_900_000_000  # deterministic timestamp anchor
    klines = []
    price = 60_000.0
    for i in range(80):
        ts = base_ts + i * 60_000
        delta = ((i * 37) % 11 - 5) * 28.0
        op = price
        cl = max(55_000.0, op + delta)
        hi = max(op, cl) + 45.0
        lo = min(op, cl) - 42.0
        vol = 110.0 + (i % 7) * 22.0
        klines.append([ts, f"{op:.2f}", f"{hi:.2f}", f"{lo:.2f}", f"{cl:.2f}", f"{vol:.2f}"])
        price = cl

    ev1_ts = base_ts + 20 * 60_000
    ev2_ts = base_ts + 42 * 60_000

    harness_tsx = f"""
import React from "react";
import {{ createRoot }} from "react-dom/client";
import {{ LazyMotion, domMax }} from "framer-motion";
import {{ CandleReplay }} from {json.dumps(str(COMPONENTS / "CandleReplay.tsx"))};
import type {{ EventRow, PositionRow, TraderRow }} from {json.dumps(str(UTILS / "supabase.ts"))};

const TRADERS: TraderRow[] = [
  {{
    id: "selo", nickname: "Selo Roket", archetype: "Degen", balance: 110,
    initial_balance: 500, realized_pnl: -390, mood: "busted", fear_trades_remaining: 2,
    max_leverage: 75, win_count: 3, loss_count: 12, liquidation_count: 4, last_signal: "LONG",
  }},
  {{
    id: "mehmet", nickname: "Fitilci Mehmet", archetype: "Sniper", balance: 690,
    initial_balance: 500, realized_pnl: 190, mood: "focused", fear_trades_remaining: 0,
    max_leverage: 25, win_count: 14, loss_count: 6, liquidation_count: 0, last_signal: "LONG",
  }},
];

const EVENTS: EventRow[] = [
  {{
    id: 101,
    type: "LIQUIDATION",
    trader_id: "selo",
    payload: {{ pnl: -420.5, symbol: "BTCUSDT" }},
    message: "Selo Roket 50x LONG fitilde likide oldu (-$420.50)",
    processed: true,
    created_at: new Date({ev1_ts}).toISOString(),
  }},
  {{
    id: 102,
    type: "COLLECT_PROFIT",
    trader_id: "mehmet",
    payload: {{ pnl: 285.0, symbol: "BTCUSDT" }},
    message: "Fitilci Mehmet dipten fitili yakalayıp +$285.00 kâr aldı",
    processed: true,
    created_at: new Date({ev2_ts}).toISOString(),
  }},
];

const POSITIONS: PositionRow[] = [
  {{
    id: "pos-1",
    trader_id: "selo",
    symbol: "BTCUSDT",
    side: "LONG",
    leverage: 50,
    entry_price: 60120,
    exit_price: 59510,
    qty: 0.25,
    isolated_margin: 420.5,
    liquidation_price: 59510,
    stop_loss: null,
    take_profit: null,
    entry_fee: 4.1,
    funding_paid: 0.2,
    pnl: -420.5,
    status: "liquidated",
    reason_entry: "FOMO breakout",
    log_reason: "Wick liquidation",
    mood: "busted",
    opened_at_ms: {ev1_ts - 180_000},
    closed_at_ms: {ev1_ts},
  }},
];

function AppHarness() {{
  return (
    <LazyMotion features={{domMax}}>
      <div style={{{{ padding: "12px", background: "#050608", color: "#fff", minHeight: "100vh" }}}}>
        <CandleReplay
          events={{EVENTS}}
          positions={{POSITIONS}}
          traders={{TRADERS}}
        />
      </div>
    </LazyMotion>
  );
}}

createRoot(document.getElementById("root")!).render(<AppHarness />);
"""

    # Build Tailwind utility CSS via built dist CSS if available, else minimal layout CSS fallback
    # (CI runs pytest before `npm run build`, so fallback ensures identical responsive layout geometry)
    dist_css_files = sorted((REPO / "dist" / "assets").glob("index-*.css"))
    if dist_css_files:
        page_css = dist_css_files[-1].read_text(encoding="utf-8")
    else:
        raw_css = (FRONTEND / "index.css").read_text(encoding="utf-8")
        page_css = (
            re.sub(r'@import\s+"tailwindcss";', "", raw_css)
            + """
            * { box-sizing: border-box; }
            img { max-width: 100%; height: auto; display: block; }
            .hidden { display: none; }
            .block { display: block; }
            .flex { display: flex; }
            .inline-flex { display: inline-flex; }
            .flex-nowrap { flex-wrap: nowrap; }
            .flex-wrap { flex-wrap: wrap; }
            .items-center { align-items: center; }
            .items-start { align-items: flex-start; }
            .justify-between { justify-content: space-between; }
            .shrink-0 { flex-shrink: 0; }
            .min-w-0 { min-width: 0; }
            .flex-1 { flex: 1 1 0%; }
            .overflow-x-auto { overflow-x: auto; }
            .overflow-hidden { overflow: hidden; }
            .whitespace-nowrap { white-space: nowrap; }
            .pointer-events-none { pointer-events: none; }
            .relative { position: relative; }
            .absolute { position: absolute; }
            .inset-0 { inset: 0; }
            .top-2 { top: 8px; }
            .left-2 { left: 8px; }
            .right-2 { right: 8px; }
            .z-10 { z-index: 10; }
            .z-20 { z-index: 20; }
            .z-30 { z-index: 30; }
            .w-full { width: 100%; }
            .w-\\[296px\\] { width: 296px; }
            .h-11 { height: 44px; }
            .w-11 { width: 44px; }
            .h-6 { height: 24px; }
            .w-6 { width: 24px; }
            .h-4 { height: 16px; }
            .w-4 { width: 16px; }
            .h-3\\.5 { height: 14px; }
            .w-3\\.5 { width: 14px; }
            .h-3 { height: 12px; }
            .w-3 { width: 12px; }
            .h-24 { height: 96px; }
            .object-cover { object-fit: cover; }
            .gap-1\\.5 { gap: 6px; }
            .gap-2 { gap: 8px; }
            .p-2\\.5 { padding: 10px; }
            .min-h-\\[30px\\] { min-height: 30px; }
            .px-2 { padding-left: 8px; padding-right: 8px; }
            @media (min-width: 640px) {
              .sm\\:hidden { display: none !important; }
              .sm\\:flex { display: flex !important; }
              .sm\\:block { display: block !important; }
              .sm\\:inline { display: inline !important; }
            }
            """
        )

    cache_root = REPO / ".cache"
    cache_root.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=str(cache_root)) as tmp:
        tmp_path = Path(tmp)
        entry = tmp_path / "vis011_harness.tsx"
        bundle = tmp_path / "vis011_bundle.js"
        entry.write_text(harness_tsx, encoding="utf-8")
        res = subprocess.run(
            [
                str(esbuild_bin),
                str(entry),
                "--bundle",
                "--format=iife",
                "--jsx=automatic",
                "--define:import.meta.env={}",
                f"--outfile={bundle}",
            ],
            cwd=str(REPO),
            env={**os.environ, "NODE_PATH": str(REPO / "node_modules")},
            capture_output=True,
            text=True,
            timeout=30,
        )
        assert res.returncode == 0, f"esbuild failed: {res.stderr}"
        bundle_js = bundle.read_text(encoding="utf-8")

    html = (
        "<!doctype html><html><head>"
        "<meta name='viewport' content='width=device-width,initial-scale=1'/>"
        "<style>"
        + page_css
        + "</style></head><body style='margin:0;background:#050608'><div id='root'></div></body></html>"
    )
    klines_body = json.dumps(klines)

    def _attach_routes(page) -> None:
        def _handler(route):
            url = route.request.url
            if url == "http://vis011.local/":
                route.fulfill(status=200, content_type="text/html; charset=utf-8", body=html)
                return
            if "fapi.binance.com/fapi/v1/klines" in url:
                route.fulfill(status=200, content_type="application/json", body=klines_body)
                return
            if url.startswith("http://vis011.local/"):
                rel = url[len("http://vis011.local/"):].split("?")[0]
                disk = (PUBLIC / rel).resolve()
                if disk.is_file() and str(disk).startswith(str(PUBLIC.resolve())):
                    ctype = "image/webp" if disk.suffix == ".webp" else "application/octet-stream"
                    route.fulfill(status=200, content_type=ctype, body=disk.read_bytes())
                    return
            route.abort()

        page.route("**/*", _handler)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        try:
            # --- 1) DESKTOP 1360x860 ---
            ctx = browser.new_context(viewport={"width": 1360, "height": 860})
            page = ctx.new_page()
            errors: list[str] = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            _attach_routes(page)
            page.goto("http://vis011.local/")
            page.add_script_tag(content=bundle_js)
            page.wait_for_selector("svg[aria-label*='geçmiş mum replay grafiği'] rect[data-candle-body='true']", timeout=4000)

            # 1a) Full-width candle coverage >= 85%
            desktop_geo = page.evaluate("""() => {
              const svg = document.querySelector("svg[aria-label*='geçmiş mum replay grafiği']");
              const svgRect = svg.getBoundingClientRect();
              const bodies = [...svg.querySelectorAll("rect[data-candle-body='true']")];
              let minX = Infinity, maxX = -Infinity;
              for (const b of bodies) {
                const r = b.getBoundingClientRect();
                minX = Math.min(minX, r.left);
                maxX = Math.max(maxX, r.right);
              }
              const span = maxX - minX;
              return {
                svgWidth: Math.round(svgRect.width),
                candleCount: bodies.length,
                spanPx: Math.round(span),
                coveragePct: Number(((span / svgRect.width) * 100).toFixed(1)),
                vhsBefore: document.querySelector("[data-testid='replay-vhs-overlay']")?.getAttribute("data-active"),
                frameTextBefore: document.querySelector("[data-testid='replay-frame-counter']")?.textContent || "",
                overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
              };
            }""")
            assert desktop_geo["svgWidth"] >= 1100
            assert desktop_geo["coveragePct"] >= 85.0, f"Desktop candle width coverage below 85%: {desktop_geo}"
            assert desktop_geo["vhsBefore"] == "false"
            assert "FRAME 036/080" in desktop_geo["frameTextBefore"]
            assert desktop_geo["overflowX"] is False

            # 1b) Click `Olay >` -> jump to event candle #42 (Fitilci Mehmet +$285)
            page.locator("[data-testid='replay-next-event-btn']").click()
            page.wait_for_selector("[data-testid='replay-shock-ring']", timeout=2000)
            page.wait_for_selector("[data-testid='replay-evidence-card']", timeout=2000)
            page.wait_for_function(
                "() => { const img = document.querySelector(\"[data-testid='replay-evidence-card'] img\"); return !!img && img.complete && img.naturalWidth > 0; }",
                timeout=3000,
            )
            ev_next = page.evaluate("""() => {
              const card = document.querySelector("[data-testid='replay-evidence-card']");
              const img = card?.querySelector("img");
              return {
                traderId: card?.getAttribute("data-trader-id"),
                pnlText: card?.querySelector("[data-testid='replay-evidence-pnl']")?.textContent || "",
                summary: card?.querySelector("[data-testid='replay-evidence-summary']")?.textContent || "",
                imgSrc: img?.getAttribute("src") || "",
                imgWidth: img ? img.naturalWidth : 0,
                hasShockRing: !!document.querySelector("[data-testid='replay-shock-ring']"),
                hasCrimeString: !!document.querySelector("[data-testid='replay-crime-string']"),
                frameText: document.querySelector("[data-testid='replay-frame-counter']")?.textContent || "",
              };
            }""")
            assert ev_next["traderId"] == "mehmet"
            assert "+$285" in ev_next["pnlText"]
            assert "Fitilci Mehmet" in ev_next["summary"]
            assert "/avatars/mehmet_profit.webp" in ev_next["imgSrc"]
            assert ev_next["imgWidth"] > 0
            assert ev_next["hasShockRing"] is True
            assert ev_next["hasCrimeString"] is True
            assert "FRAME 043/080" in ev_next["frameText"]

            # 1-click Voice Reaction button works with zero errors
            page.locator("[data-testid='replay-evidence-voice-btn']").click()

            # Shockwave ring cleans up cleanly after 600ms while Evidence Card remains open
            page.wait_for_function(
                "() => !document.querySelector(\"[data-testid='replay-shock-ring']\")",
                timeout=2000,
            )
            assert page.locator("[data-testid='replay-evidence-card']").count() == 1

            # 1c) Click `< Olay` -> jump to event candle #20 (Selo Roket liquidation -$420.50)
            page.locator("[data-testid='replay-prev-event-btn']").click()
            page.wait_for_selector("[data-testid='replay-shock-ring']", timeout=2000)
            page.wait_for_function(
                "() => document.querySelector(\"[data-testid='replay-evidence-card']\")?.getAttribute('data-trader-id') === 'selo'",
                timeout=2000,
            )
            page.wait_for_function(
                "() => { const img = document.querySelector(\"[data-testid='replay-evidence-card'] img\"); return !!img && img.complete && img.naturalWidth > 0; }",
                timeout=3000,
            )
            ev_prev = page.evaluate("""() => {
              const card = document.querySelector("[data-testid='replay-evidence-card']");
              const img = card?.querySelector("img");
              return {
                traderId: card?.getAttribute("data-trader-id"),
                tone: card?.getAttribute("data-tone"),
                pnlText: card?.querySelector("[data-testid='replay-evidence-pnl']")?.textContent || "",
                imgSrc: img?.getAttribute("src") || "",
                imgWidth: img ? img.naturalWidth : 0,
              };
            }""")
            assert ev_prev["traderId"] == "selo"
            assert ev_prev["tone"] == "danger"
            assert "-$420.5" in ev_prev["pnlText"]
            assert "/avatars/selo_liquidated.webp" in ev_prev["imgSrc"]
            assert ev_prev["imgWidth"] > 0

            # 1d) Playback activates VHS phosphor layer & advances real-time FRAME counter
            before_play_frame = page.locator("[data-testid='replay-frame-counter']").inner_text()
            page.locator("[data-testid='replay-play-btn']").click()
            page.wait_for_function(
                "() => document.querySelector(\"[data-testid='replay-vhs-overlay']\")?.getAttribute('data-active') === 'true'",
                timeout=2000,
            )
            page.wait_for_function(
                "(prev) => (document.querySelector(\"[data-testid='replay-frame-counter']\")?.textContent || '') !== prev",
                arg=before_play_frame,
                timeout=3000,
            )
            page.locator("[data-testid='replay-play-btn']").click()
            assert errors == [], f"Desktop runtime errors: {errors}"
            ctx.close()

            # --- 2) MOBILE 390x844 (Single-Row Chip Strip + Above-the-Fold + >=85% Width) ---
            ctx_m = browser.new_context(
                viewport={"width": 390, "height": 844},
                is_mobile=True,
                has_touch=True,
            )
            page_m = ctx_m.new_page()
            m_errors: list[str] = []
            page_m.on("pageerror", lambda e: m_errors.append(str(e)))
            _attach_routes(page_m)
            page_m.goto("http://vis011.local/")
            page_m.add_script_tag(content=bundle_js)
            page_m.wait_for_selector("svg[aria-label*='geçmiş mum replay grafiği'] rect[data-candle-body='true']", timeout=4000)

            mobile_geo = page_m.evaluate("""() => {
              const svg = document.querySelector("svg[aria-label*='geçmiş mum replay grafiği']");
              const svgRect = svg.getBoundingClientRect();
              const bodies = [...svg.querySelectorAll("rect[data-candle-body='true']")];
              let minX = Infinity, maxX = -Infinity;
              for (const b of bodies) {
                const r = b.getBoundingClientRect();
                minX = Math.min(minX, r.left);
                maxX = Math.max(maxX, r.right);
              }
              const span = maxX - minX;
              const strip = document.querySelector("[data-testid='replay-mobile-chip-strip']");
              const stripRect = strip ? strip.getBoundingClientRect() : null;
              return {
                svgTop: Math.round(svgRect.top),
                svgBottom: Math.round(svgRect.bottom),
                svgWidth: Math.round(svgRect.width),
                coveragePct: Number(((span / svgRect.width) * 100).toFixed(1)),
                stripHeight: stripRect ? Math.round(stripRect.height) : 0,
                stripScrollable: strip ? strip.scrollWidth > strip.clientWidth : false,
                overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
              };
            }""")
            assert mobile_geo["coveragePct"] >= 85.0, f"Mobile candle width coverage below 85%: {mobile_geo}"
            assert mobile_geo["stripHeight"] <= 48, f"Mobile chip strip wrapped to multiple rows: {mobile_geo}"
            assert mobile_geo["stripScrollable"] is True
            assert mobile_geo["svgTop"] < 420 and mobile_geo["svgBottom"] < 700, (
                f"Mobile candle chart not cleanly above the fold: {mobile_geo}"
            )
            assert mobile_geo["overflowX"] is False
            assert m_errors == [], f"Mobile runtime errors: {m_errors}"
            ctx_m.close()

            # --- 3) REDUCED MOTION CONTEXT ---
            ctx_rm = browser.new_context(
                viewport={"width": 1280, "height": 860},
                reduced_motion="reduce",
            )
            page_rm = ctx_rm.new_page()
            rm_errors: list[str] = []
            page_rm.on("pageerror", lambda e: rm_errors.append(str(e)))
            _attach_routes(page_rm)
            page_rm.goto("http://vis011.local/")
            page_rm.add_script_tag(content=bundle_js)
            page_rm.wait_for_selector("[data-testid='replay-next-event-btn']", timeout=4000)
            page_rm.locator("[data-testid='replay-next-event-btn']").click()
            page_rm.wait_for_selector("[data-testid='replay-shock-ring']", timeout=2000)
            rm_ring = page_rm.locator("[data-testid='replay-shock-ring']").get_attribute("data-reduced-motion")
            assert rm_ring == "true"
            page_rm.locator("[data-testid='replay-play-btn']").click()
            rm_vhs = page_rm.locator("[data-testid='replay-vhs-overlay']").get_attribute("data-active")
            assert rm_vhs == "false", "VHS phosphor active glow must stay off under reduced-motion"
            assert rm_errors == [], f"Reduced-motion runtime errors: {rm_errors}"
            ctx_rm.close()
        finally:
            browser.close()
