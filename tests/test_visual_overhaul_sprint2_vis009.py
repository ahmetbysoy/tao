"""Sprint 2 · TODO-VIS-009 Regression Tests (Structural + Scale Sweep + Real React 18 / Chromium Runtime).

Covers:
1. `TraderRacetrackGauge` adaptive equity scale: leader ALWAYS positioned within 65%-88% of
   track width for every positive equity distribution (eliminating ~85% right-side dead space),
   accurate right-edge next milestone flag (`Sonraki Hedef: $1,600+`), leader slipstream trail,
   and smooth Framer Motion spring transitions.
2. `TraderRadarChart` zero-collision 5-axis spider geometry: angle-aware `textAnchor` + generous
   viewBox padding guaranteeing 0 px² overlap between all 5 axis labels, the outer pentagon,
   each other, and the SVG bounds across Desktop & 390x844 Mobile — both in "Tümü" and single-trader
   focused mode (with luminous fill glow + 260ms polygon morph).
3. Zero Math.random(, zero animate-pulse, zero new npm dependencies, reduced-motion support.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import tempfile
from pathlib import Path

from tests.runtime_test_helpers import require_esbuild_and_playwright, require_esbuild_node

REPO = Path(__file__).resolve().parents[1]
FRONTEND = REPO / "src" / "frontend"
COMPONENTS = FRONTEND / "components"
UTILS = FRONTEND / "utils"
PUBLIC = REPO / "public"


def _strip_js_comments(src: str) -> str:
    src = re.sub(r"/\*[\s\S]*?\*/", "", src)
    src = re.sub(r"//.*", "", src)
    return src


def test_vis009_structure_and_invariants():
    rt_code = _strip_js_comments(
        (COMPONENTS / "TraderRacetrackGauge.tsx").read_text(encoding="utf-8")
    )
    radar_code = _strip_js_comments(
        (COMPONENTS / "TraderRadarChart.tsx").read_text(encoding="utf-8")
    )

    for token in (
        "export function computeAdaptiveRacetrackScale(",
        'data-testid="trader-racetrack-gauge"',
        'data-testid="racetrack-lane"',
        'data-testid="racetrack-bar"',
        'data-testid="racetrack-milestone-flag"',
        'data-testid="racetrack-leader-slipstream"',
        "Sonraki Hedef:",
        "prefers-reduced-motion: reduce",
    ):
        assert token in rt_code, f"TraderRacetrackGauge.tsx missing required token: {token}"

    for token in (
        'data-testid="trader-radar-chart"',
        'data-testid="radar-axis-label"',
        '"radar-outer-pentagon"',
        'data-testid="radar-focused-polygon"',
        "tao-radar-focus-glow",
        "Kâr Faktörü",
        "İsabet",
        "Disiplin",
        "Kaldıraç Kontrolü",
        "Hayatta Kalma",
        "prefers-reduced-motion: reduce",
    ):
        assert token in radar_code, f"TraderRadarChart.tsx missing required token: {token}"

    assert "Math.random(" not in rt_code
    assert "Math.random(" not in radar_code
    assert "animate-pulse" not in rt_code
    assert "animate-pulse" not in radar_code

    pkg = json.loads((REPO / "package.json").read_text(encoding="utf-8"))
    deps = set(pkg.get("dependencies", {}).keys())
    assert "framer-motion" in deps
    for forbidden in ("d3", "echarts", "chart.js", "gsap"):
        assert forbidden not in deps


def test_vis009_adaptive_racetrack_scale_math_across_distributions():
    """Compile and execute computeAdaptiveRacetrackScale across 10 equity distributions in Node."""
    esbuild_dir = require_esbuild_node(REPO)
    esbuild_bin = REPO / "node_modules" / ".bin" / "esbuild"
    if not esbuild_bin.exists():
        esbuild_bin = esbuild_dir / "bin" / "esbuild"

    script = f"""
import {{ computeAdaptiveRacetrackScale }} from {json.dumps(str(COMPONENTS / "TraderRacetrackGauge.tsx"))};

const CASES = [
  [196, 141, 57, 57, 38],
  [190, 155, 120, 95, 88],
  [55, 42, 30, 18, 15],
  [10, 4, 2, 0, 0],
  [420, 380, 310, 290, 250],
  [950, 820, 710, 500, 400],
  [1450, 1200, 990, 850, 800],
  [2400, 1850, 1500, 1300, 1200],
  [18500, 12000, 9000, 6200, 5000],
  [0, 0, 0, 0, 0],
];

const results = CASES.map((eqs) => {{
  const s = computeAdaptiveRacetrackScale(eqs);
  const leaderPct = s.leaderEquity > 0 ? (s.leaderEquity / s.scaleMax) * 100 : 0;
  return {{ eqs, ...s, leaderPct: Number(leaderPct.toFixed(2)) }};
}});

console.log(JSON.stringify(results));
"""

    cache_root = REPO / ".cache"
    cache_root.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=str(cache_root)) as tmp:
        tmp_path = Path(tmp)
        entry = tmp_path / "vis009_scale_check.ts"
        bundle = tmp_path / "vis009_scale_check.cjs"
        entry.write_text(script, encoding="utf-8")

        build = subprocess.run(
            [
                str(esbuild_bin),
                str(entry),
                "--bundle",
                "--platform=node",
                "--format=cjs",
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
        assert build.returncode == 0, f"esbuild failed: {build.stderr}"

        run = subprocess.run(
            ["node", str(bundle)],
            cwd=str(REPO),
            capture_output=True,
            text=True,
            timeout=20,
        )
        assert run.returncode == 0, f"node failed: {run.stderr}"
        rows = json.loads(run.stdout.strip())

    for row in rows:
        if row["leaderEquity"] > 0:
            assert 65.0 <= row["leaderPct"] <= 88.0, (
                f"Leader out of [65%, 88%] target range: {row}"
            )
            assert row["nextMilestone"] > row["scaleMax"], f"Invalid milestone: {row}"
            if row["scaleMax"] < 1000:
                assert row["startLinePct"] is None
            else:
                assert 0 < row["startLinePct"] <= 100.0
        else:
            assert row["scaleMax"] == 400
            assert row["nextMilestone"] == 1600


def test_vis009_racetrack_and_radar_runtime_behavior_in_chromium():
    """Real React 18 + LazyMotion + Chromium runtime geometry & interaction verification.

    Checks Desktop (1360x900), Mobile (390x844), and reduced-motion:
    - TraderRacetrackGauge: leader bar spans 65%-88% of track width for BOTH low ($196) and
      high ($2,400) equity distributions; checkered milestone flag updates; 5/5 avatars load.
    - TraderRadarChart: 0 px² overlap between ALL 5 SVG axis labels, outer pentagon edges/interior,
      other labels, and SVG container bounds — in BOTH 'Tümü' and single-trader focused mode.
    """
    esbuild_bin = require_esbuild_and_playwright(REPO)
    from playwright.sync_api import sync_playwright

    harness_tsx = f"""
import React, {{ useState }} from "react";
import {{ createRoot }} from "react-dom/client";
import {{ LazyMotion, domMax }} from "framer-motion";
import {{ TraderRacetrackGauge }} from {json.dumps(str(COMPONENTS / "TraderRacetrackGauge.tsx"))};
import {{ TraderRadarChart }} from {json.dumps(str(COMPONENTS / "TraderRadarChart.tsx"))};
import type {{ TraderRow }} from {json.dumps(str(UTILS / "supabase.ts"))};

const LOW_TRADERS: TraderRow[] = [
  {{
    id: "nuri", nickname: "Fonlama Nuri", archetype: "Arb", balance: 191.4,
    initial_balance: 1000, realized_pnl: 50.7, mood: "focused", fear_trades_remaining: 0,
    max_leverage: 15, win_count: 14, loss_count: 16, liquidation_count: 0, last_signal: "LONG",
  }},
  {{
    id: "mehmet", nickname: "Fitilci Mehmet", archetype: "Sniper", balance: 140.3,
    initial_balance: 1000, realized_pnl: -84.2, mood: "neutral", fear_trades_remaining: 0,
    max_leverage: 25, win_count: 12, loss_count: 18, liquidation_count: 0, last_signal: "SHORT",
  }},
  {{
    id: "sevil", nickname: "Madam Sevil", archetype: "Disciplined", balance: 57.9,
    initial_balance: 1000, realized_pnl: -22.0, mood: "fear", fear_trades_remaining: 2,
    max_leverage: 10, win_count: 13, loss_count: 17, liquidation_count: 0, last_signal: "LONG",
  }},
  {{
    id: "kemal", nickname: "Tahta Kemal", archetype: "Tape", balance: 56.9,
    initial_balance: 1000, realized_pnl: 24.0, mood: "focused", fear_trades_remaining: 0,
    max_leverage: 20, win_count: 15, loss_count: 15, liquidation_count: 0, last_signal: "SHORT",
  }},
  {{
    id: "selo", nickname: "Selo Roket", archetype: "Degen", balance: 38.0,
    initial_balance: 1000, realized_pnl: -295.5, mood: "panicked", fear_trades_remaining: 3,
    max_leverage: 75, win_count: 7, loss_count: 13, liquidation_count: 2, last_signal: "LONG",
  }},
];

const HIGH_TRADERS: TraderRow[] = LOW_TRADERS.map((t, idx) => ({{
  ...t,
  balance: [2400, 1820, 1380, 1050, 620][idx],
  realized_pnl: [1400, 820, 380, 50, -380][idx],
}}));

function AppHarness() {{
  const [mode, setMode] = useState<"low" | "high">("low");
  const traders = mode === "low" ? LOW_TRADERS : HIGH_TRADERS;
  const openPnl = mode === "low"
    ? {{ nuri: 4.6, mehmet: 0.7, sevil: -0.9, kemal: 0.1, selo: 0 }}
    : {{ nuri: 42.0, mehmet: -18.5, sevil: 11.2, kemal: 5.0, selo: -30.0 }};
  const locked = {{ nuri: 0, mehmet: 0, sevil: 0, kemal: 0, selo: 0 }};

  return (
    <LazyMotion features={{domMax}}>
      <div style={{{{ padding: "12px", background: "#050608", color: "#fff", minHeight: "100vh" }}}}>
        <button
          type="button"
          data-testid="toggle-equity-mode"
          onClick={{() => setMode((m) => (m === "low" ? "high" : "low"))}}
          style={{{{ marginBottom: "10px", padding: "6px 12px" }}}}
        >
          Toggle Equity ({{mode}})
        </button>
        <div style={{{{ display: "flex", flexDirection: "column", gap: "16px" }}}}>
          <TraderRacetrackGauge
            traders={{traders}}
            openPnlByTrader={{openPnl}}
            lockedMarginByTrader={{locked}}
          />
          <TraderRadarChart
            traders={{traders}}
            openPnlByTrader={{openPnl}}
          />
        </div>
      </div>
    </LazyMotion>
  );
}}

createRoot(document.getElementById("root")!).render(<AppHarness />);
"""

    # Use built Tailwind CSS if present, else responsive layout CSS fallback (CI runs pytest before build)
    dist_css_files = sorted((REPO / "dist" / "assets").glob("index-*.css"))
    if dist_css_files:
        page_css = dist_css_files[-1].read_text(encoding="utf-8")
    else:
        raw_css = (FRONTEND / "index.css").read_text(encoding="utf-8")
        page_css = (
            re.sub(r'@import\s+"tailwindcss";', "", raw_css)
            + """
            * { box-sizing: border-box; }
            img { max-width: 100%; display: block; }
            .hidden { display: none; }
            .flex { display: flex; }
            .inline-flex { display: inline-flex; }
            .flex-wrap { flex-wrap: wrap; }
            .grid { display: grid; }
            .items-center { align-items: center; }
            .justify-between { justify-content: space-between; }
            .justify-center { justify-content: center; }
            .relative { position: relative; }
            .absolute { position: absolute; }
            .inset-y-0 { top: 0; bottom: 0; }
            .top-1\\/2 { top: 50%; }
            .-translate-y-1\\/2 { transform: translateY(-50%); }
            .-translate-x-1\\/2 { transform: translateX(-50%); }
            .overflow-hidden { overflow: hidden; }
            .w-full { width: 100%; }
            .h-full { height: 100%; }
            .h-auto { height: auto; }
            .h-8 { height: 32px; }
            .w-8 { width: 32px; }
            .h-7 { height: 28px; }
            .w-7 { width: 28px; }
            .h-5 { height: 20px; }
            .h-4 { height: 16px; }
            .w-4 { width: 16px; }
            .h-3 { height: 12px; }
            .w-3 { width: 12px; }
            .max-w-\\[480px\\] { max-width: 480px; }
            .rounded-full { border-radius: 9999px; }
            .object-cover { object-fit: cover; }
            .p-3 { padding: 12px; }
            .p-3\\.5 { padding: 14px; }
            .space-y-2\\.5 > :not(:first-child) { margin-top: 10px; }
            .space-y-2 > :not(:first-child) { margin-top: 8px; }
            @media (min-width: 768px) {
              .md\\:grid-cols-12 { grid-template-columns: repeat(12, minmax(0, 1fr)); }
              .md\\:col-span-6 { grid-column: span 6 / span 6; }
            }
            """
        )

    cache_root = REPO / ".cache"
    cache_root.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=str(cache_root)) as tmp:
        tmp_path = Path(tmp)
        entry = tmp_path / "vis009_harness.tsx"
        bundle = tmp_path / "vis009_bundle.js"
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

    def _attach_routes(page) -> None:
        def _handler(route):
            url = route.request.url
            if url == "http://vis009.local/":
                route.fulfill(status=200, content_type="text/html; charset=utf-8", body=html)
                return
            if url.startswith("http://vis009.local/"):
                rel = url[len("http://vis009.local/"):].split("?")[0]
                disk = (PUBLIC / rel).resolve()
                if disk.is_file() and str(disk).startswith(str(PUBLIC.resolve())):
                    ctype = "image/webp" if disk.suffix == ".webp" else "application/octet-stream"
                    route.fulfill(status=200, content_type=ctype, body=disk.read_bytes())
                    return
            route.abort()

        page.route("**/*", _handler)

    AUDIT_JS = r"""() => {
      // 1) Racetrack live DOM geometry
      const rtSec = document.querySelector("[data-testid='trader-racetrack-gauge']");
      const lanes = [...rtSec.querySelectorAll("[data-testid='racetrack-lane']")];
      const laneMetrics = lanes.map((ln) => {
        const bar = ln.querySelector("[data-testid='racetrack-bar']");
        const track = bar.parentElement;
        const tr = track.getBoundingClientRect();
        const br = bar.getBoundingClientRect();
        const img = ln.querySelector("img");
        return {
          traderId: ln.getAttribute("data-trader-id"),
          rank: Number(ln.getAttribute("data-rank")),
          attrPct: Number(ln.getAttribute("data-progress-pct")),
          domPct: tr.width > 0 ? Number(((br.width / tr.width) * 100).toFixed(1)) : 0,
          imgLoaded: !!img && img.complete && img.naturalWidth > 0,
        };
      });
      const leader = laneMetrics.find((l) => l.rank === 1);

      // 2) Radar SVG strict zero-collision bounding-box audit
      const svg = document.querySelector("svg[aria-label*='radar grafiği']");
      const svgR = svg.getBoundingClientRect();
      const outer = svg.querySelector("[data-testid='radar-outer-pentagon']");
      const ctm = svg.getScreenCTM();
      const screenPts = outer
        .getAttribute("points")
        .trim()
        .split(/\s+/)
        .map((pair) => {
          const [x, y] = pair.split(",").map(Number);
          return {
            x: x * ctm.a + y * ctm.c + ctm.e,
            y: x * ctm.b + y * ctm.d + ctm.f,
          };
        });

      function segIntersectsRect(x1, y1, x2, y2, r) {
        for (let i = 0; i <= 60; i++) {
          const t = i / 60;
          const px = x1 + (x2 - x1) * t;
          const py = y1 + (y2 - y1) * t;
          if (px >= r.left && px <= r.right && py >= r.top && py <= r.bottom) return true;
        }
        return false;
      }
      function pointInPoly(px, py, pts) {
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const xi = pts[i].x, yi = pts[i].y, xj = pts[j].x, yj = pts[j].y;
          const hit = ((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-9) + xi);
          if (hit) inside = !inside;
        }
        return inside;
      }

      const labelEls = [...svg.querySelectorAll("[data-testid='radar-axis-label']")];
      const labelRects = labelEls.map((el) => ({
        key: el.getAttribute("data-axis-key"),
        text: el.textContent?.trim() || "",
        r: el.getBoundingClientRect(),
      }));

      const labelAudit = labelRects.map((item, idx) => {
        const r = item.r;
        let hitsEdge = false;
        for (let i = 0; i < screenPts.length; i++) {
          const a = screenPts[i], b = screenPts[(i + 1) % screenPts.length];
          if (segIntersectsRect(a.x, a.y, b.x, b.y, r)) hitsEdge = true;
        }
        const corners = [
          [r.left, r.top], [r.right, r.top], [r.left, r.bottom], [r.right, r.bottom]
        ];
        const insidePoly = corners.some(([cx, cy]) => pointInPoly(cx, cy, screenPts));
        const clipped =
          r.left < svgR.left - 0.5 ||
          r.right > svgR.right + 0.5 ||
          r.top < svgR.top - 0.5 ||
          r.bottom > svgR.bottom + 0.5;
        let overlapsOtherLabel = false;
        for (let j = 0; j < labelRects.length; j++) {
          if (j === idx) continue;
          const o = labelRects[j].r;
          if (!(r.right <= o.left || r.left >= o.right || r.bottom <= o.top || r.top >= o.bottom)) {
            overlapsOtherLabel = true;
          }
        }
        return {
          key: item.key,
          text: item.text,
          hitsEdge,
          insidePoly,
          clipped,
          overlapsOtherLabel,
        };
      });

      const focusedPoly = svg.querySelector("[data-testid='radar-focused-polygon']");

      return {
        scaleMax: Number(rtSec.getAttribute("data-scale-max")),
        nextMilestone: Number(rtSec.getAttribute("data-next-milestone")),
        milestoneText: rtSec.querySelector("[data-testid='racetrack-milestone-flag']")?.textContent?.trim() || "",
        hasSlipstream: !!rtSec.querySelector("[data-testid='racetrack-leader-slipstream']"),
        leader,
        allAvatarsLoaded: laneMetrics.every((l) => l.imgLoaded),
        radarLabelCount: labelAudit.length,
        radarCollisions: labelAudit.filter((l) => l.hitsEdge || l.insidePoly || l.clipped || l.overlapsOtherLabel),
        focusedTraderId: focusedPoly ? focusedPoly.getAttribute("data-trader-id") : null,
        focusedPoints: focusedPoly ? focusedPoly.getAttribute("points") : null,
        overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
      };
    }"""

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        try:
            for label, vp, extra in (
                ("desktop", {"width": 1360, "height": 900}, {}),
                ("mobile", {"width": 390, "height": 844}, {"is_mobile": True, "has_touch": True}),
                ("reduced", {"width": 1280, "height": 900}, {"reduced_motion": "reduce"}),
            ):
                ctx = browser.new_context(viewport=vp, **extra)
                page = ctx.new_page()
                errors: list[str] = []
                page.on("pageerror", lambda e: errors.append(str(e)))
                _attach_routes(page)
                page.goto("http://vis009.local/")
                page.add_script_tag(content=bundle_js)
                page.wait_for_selector("[data-testid='racetrack-bar']", timeout=4000)
                page.wait_for_function(
                    "() => [...document.querySelectorAll(\"[data-testid='racetrack-lane'] img\")].every(i => i.complete && i.naturalWidth > 0)",
                    timeout=3000,
                )
                # Let spring layout settle
                page.wait_for_timeout(450)

                low_audit = page.evaluate(AUDIT_JS)
                assert low_audit["leader"] is not None
                assert 65.0 <= low_audit["leader"]["domPct"] <= 88.0, (
                    f"[{label}] Low-equity leader outside 65-88%: {low_audit}"
                )
                assert "$1,600" in low_audit["milestoneText"]
                assert low_audit["hasSlipstream"] is True
                assert low_audit["allAvatarsLoaded"] is True
                assert low_audit["radarLabelCount"] == 5
                assert low_audit["radarCollisions"] == [], (
                    f"[{label}] Radar label collisions (all mode): {low_audit['radarCollisions']}"
                )
                assert low_audit["overflowX"] is False

                # Switch to focused trader ("selo") -> check luminous polygon & 0 label collisions with "(score)" suffix
                page.locator("[data-testid='radar-filter-selo']").click()
                page.wait_for_selector("[data-testid='radar-focused-polygon']", timeout=2000)
                page.wait_for_timeout(320)
                selo_audit = page.evaluate(AUDIT_JS)
                assert selo_audit["focusedTraderId"] == "selo"
                assert selo_audit["radarCollisions"] == [], (
                    f"[{label}] Radar label collisions (selo focused): {selo_audit['radarCollisions']}"
                )

                # Switch to another trader ("kemal") -> verify smooth polygon morph changes points
                page.locator("[data-testid='radar-filter-kemal']").click()
                page.wait_for_timeout(320)
                kemal_audit = page.evaluate(AUDIT_JS)
                assert kemal_audit["focusedTraderId"] == "kemal"
                assert kemal_audit["focusedPoints"] != selo_audit["focusedPoints"]
                assert kemal_audit["radarCollisions"] == [], (
                    f"[{label}] Radar label collisions (kemal focused): {kemal_audit['radarCollisions']}"
                )

                # Switch equity distribution from low ($196) to high ($2,442) -> leader STILL in [65%, 88%]!
                page.locator("[data-testid='toggle-equity-mode']").click()
                page.wait_for_timeout(450)
                high_audit = page.evaluate(AUDIT_JS)
                assert high_audit["scaleMax"] > 2400
                assert high_audit["nextMilestone"] > high_audit["scaleMax"]
                assert 65.0 <= high_audit["leader"]["domPct"] <= 88.0, (
                    f"[{label}] High-equity leader outside 65-88%: {high_audit}"
                )
                assert errors == [], f"[{label}] Runtime errors: {errors}"
                ctx.close()
        finally:
            browser.close()
