"""Sprint 2/3 — TODO-VIS-013 Spatial Directional Room Transitions & 5-Room TerminalSkeleton Tests.

Verifies:
1. Structural invariants: zero animate-pulse, zero Math.random(, LazyMotion + m discipline,
   zero hooks after <HeroGate, all 5 room LazyPanelFallback variants wired, View Transitions
   and GPU .tao-shimmer CSS with prefers-reduced-motion: reduce disabling, zero new npm deps.
2. Node/esbuild directional math sweep across all 25 (5x5) ROOM_ORDER pairs (1->2 forward +1,
   4->2 backward -1) and reduced-motion variant collapse.
3. Real React 18 + LazyMotion + Chromium runtime behavioral verification:
   - All 5 room TerminalSkeleton variants + generic on Desktop (1360x900) & Mobile (390x844),
     distinct layouts, room accent colors, active .tao-shimmer sweep, zero mobile overflow.
   - Native View Transitions progressive enhancement (1->2 forward, 4->2 backward, room-accent
     light sweep, transient view-transition-name cleanup preserving position:sticky).
   - Framer Motion directional fallback when startViewTransition is unavailable (sampled real
     DOMMatrix translateX > 0 from right on 1->2 and translateX < 0 from left on 4->2).
   - prefers-reduced-motion: reduce (startViewTransition skipped, sweep hidden, static shimmer,
     zero horizontal translation).
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import tempfile
from pathlib import Path

from runtime_test_helpers import require_esbuild_and_playwright, require_esbuild_node
from tests.app_shell_source import read_app_shell  # D2.1: oda modülleri de taranır

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / "src" / "frontend"
COMPONENTS = FRONTEND / "components"
UTILS = FRONTEND / "utils"


def _strip_js_comments(src: str) -> str:
    src = re.sub(r"/\*[\s\S]*?\*/", "", src)
    src = re.sub(r"(?m)//.*$", "", src)
    return src


def test_vis013_structure_and_invariants():
    app_raw = read_app_shell()
    app_code = _strip_js_comments(app_raw)
    stage_code = _strip_js_comments(
        (COMPONENTS / "RoomTransitionStage.tsx").read_text(encoding="utf-8")
    )
    skel_code = _strip_js_comments(
        (COMPONENTS / "TerminalSkeleton.tsx").read_text(encoding="utf-8")
    )
    util_code = _strip_js_comments(
        (UTILS / "roomTransition.ts").read_text(encoding="utf-8")
    )
    nav_code = _strip_js_comments(
        (COMPONENTS / "BottomNav.tsx").read_text(encoding="utf-8")
    )
    css_code = (FRONTEND / "index.css").read_text(encoding="utf-8")

    # Zero animate-pulse & zero Math.random( across all VIS-013 files
    for name, src in [
        ("App.tsx", app_code),
        ("RoomTransitionStage.tsx", stage_code),
        ("TerminalSkeleton.tsx", skel_code),
        ("roomTransition.ts", util_code),
        ("BottomNav.tsx", nav_code),
        ("index.css", css_code),
    ]:
        assert "animate-pulse" not in src, f"Forbidden animate-pulse in {name}"
        if name != "index.css":
            assert "Math.random(" not in src, f"Forbidden Math.random( in {name}"

    # LazyMotion discipline: no full `motion` import
    for name, src in [
        ("RoomTransitionStage.tsx", stage_code),
        ("BottomNav.tsx", nav_code),
    ]:
        assert not re.search(
            r'import\s*\{[^}]*\bmotion\b[^}]*\}\s*from\s*["\']framer-motion["\']',
            src,
        ), f"Full motion import forbidden in {name}"

    # App.tsx hook discipline: zero hooks after <HeroGate early return
    hero_idx = app_code.index("<HeroGate")
    after_hero = app_code[hero_idx:]
    for hook in ("useState(", "useEffect(", "useRef(", "useMemo(", "useCallback("):
        assert hook not in after_hero, f"Hook {hook} found after <HeroGate early return"

    # App.tsx wires RoomTransitionStage, prevTabRef, runRoomViewTransition, and all 5 skeleton variants
    for token in (
        "prevTabRef",
        "roomStageRef",
        "runRoomViewTransition",
        "RoomTransitionStage",
        "transitionDirection={navDirection}",
        'variant="market"',
        'variant="traders"',
        'variant="fitil"',
        'variant="debts"',
        'variant="replay"',
    ):
        assert token in app_code, f"App.tsx missing {token}"

    # RoomTransitionStage exposes directional AnimatePresence custom + sweep beam + reduced motion
    for token in (
        "AnimatePresence",
        "custom={direction}",
        "room-transition-sweep",
        "prefers-reduced-motion: reduce",
    ):
        assert token in stage_code, f"RoomTransitionStage.tsx missing {token}"

    # TerminalSkeleton supports all 5 room variants + generic
    for v in ("market", "traders", "fitil", "debts", "replay", "generic"):
        assert f'skeleton-layout-{v}' in skel_code, f"TerminalSkeleton missing {v} layout"

    # index.css defines .tao-shimmer + directional View Transitions + reduced-motion cutoff
    for token in (
        "@keyframes taoShimmerSweep",
        ".tao-shimmer",
        "::view-transition-old(tao-room-stage)",
        "::view-transition-new(tao-room-stage)",
        ':root[data-room-dir="forward"]',
        ':root[data-room-dir="backward"]',
        "prefers-reduced-motion: reduce",
    ):
        assert token in css_code, f"index.css missing {token}"

    # Zero new npm dependencies added
    pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    deps = set(pkg.get("dependencies", {}).keys())
    assert deps == {
        "@supabase/supabase-js",
        "canvas-confetti",
        "framer-motion",
        "lightweight-charts",
        "lucide-react",
        "react",
        "react-dom",
    }


def test_vis013_room_direction_and_variants_math_in_node():
    """Execute actual roomTransition.ts in Node across all 25 room pairs & reduced motion."""
    esbuild_dir = require_esbuild_node(ROOT)
    esbuild_bin = ROOT / "node_modules" / ".bin" / "esbuild"
    if not esbuild_bin.exists():
        esbuild_bin = esbuild_dir / "bin" / "esbuild"

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        bundle_path = tmp_path / "room_transition.cjs"
        subprocess.run(
            [
                str(esbuild_bin),
                str(UTILS / "roomTransition.ts"),
                "--bundle",
                "--platform=node",
                "--format=cjs",
                f"--outfile={bundle_path}",
            ],
            check=True,
            cwd=str(ROOT),
            capture_output=True,
            text=True,
        )

        node_script = tmp_path / "verify_dir.cjs"
        node_script.write_text(
            f"""
const mod = require({json.dumps(str(bundle_path))});
const order = ["market", "traders", "fitil", "debts", "replay"];
const results = [];
for (let i = 0; i < order.length; i++) {{
  for (let j = 0; j < order.length; j++) {{
    const dir = mod.computeRoomDirection(order[i], order[j]);
    const expected = j < i ? -1 : 1;
    if (dir !== expected) {{
      throw new Error(`Mismatch ${{order[i]}} -> ${{order[j]}}: got ${{dir}}, expected ${{expected}}`);
    }}
    results.push({{ from: order[i], to: order[j], dir }});
  }}
}}

const normalVariants = mod.createRoomStageVariants(false);
const reducedVariants = mod.createRoomStageVariants(true);

const out = {{
  pairCount: results.length,
  oneToTwo: mod.computeRoomDirection("market", "traders"),
  fourToTwo: mod.computeRoomDirection("debts", "traders"),
  oneToFive: mod.computeRoomDirection("market", "replay"),
  fiveToOne: mod.computeRoomDirection("replay", "market"),
  enterForward: normalVariants.initial(1),
  exitForward: normalVariants.exit(1),
  enterBackward: normalVariants.initial(-1),
  exitBackward: normalVariants.exit(-1),
  reducedForward: reducedVariants.initial(1),
  reducedBackward: reducedVariants.initial(-1),
  normalTiming: mod.getRoomStageTransition(false),
  reducedTiming: mod.getRoomStageTransition(true),
}};
console.log(JSON.stringify(out));
""",
            encoding="utf-8",
        )

        res = subprocess.run(
            ["node", str(node_script)],
            check=True,
            cwd=str(ROOT),
            capture_output=True,
            text=True,
        )
        data = json.loads(res.stdout)

    assert data["pairCount"] == 25
    assert data["oneToTwo"] == 1
    assert data["fourToTwo"] == -1
    assert data["oneToFive"] == 1
    assert data["fiveToOne"] == -1
    assert data["enterForward"] == {"opacity": 0, "x": 24}
    assert data["exitForward"] == {"opacity": 0, "x": -18}
    assert data["enterBackward"] == {"opacity": 0, "x": -24}
    assert data["exitBackward"] == {"opacity": 0, "x": 18}
    assert data["reducedForward"] == {"opacity": 1, "x": 0}
    assert data["reducedBackward"] == {"opacity": 1, "x": 0}
    assert data["normalTiming"]["duration"] == 0.21
    assert data["reducedTiming"]["duration"] <= 0.01


def test_vis013_spatial_transitions_and_room_skeletons_in_chromium():
    """Real React 18 + LazyMotion + Chromium runtime verification for TODO-VIS-013."""
    esbuild_bin = require_esbuild_and_playwright(ROOT)
    from playwright.sync_api import sync_playwright

    # Extract index.css (stripping @import "tailwindcss"; for standalone harness parity when dist/ is absent)
    raw_css = (FRONTEND / "index.css").read_text(encoding="utf-8")
    inline_vis_css = re.sub(r'@import\s+["\']tailwindcss["\'];?', "", raw_css)

    dist_css_files = sorted((ROOT / "dist" / "assets").glob("index-*.css"))
    dist_css = dist_css_files[0].read_text(encoding="utf-8") if dist_css_files else ""

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        entry_tsx = tmp_path / "harness.tsx"
        bundle_js = tmp_path / "harness.js"

        entry_tsx.write_text(
            f"""
import React, {{ useRef, useState }} from "react";
import {{ createRoot }} from "react-dom/client";
import {{ flushSync }} from "react-dom";
import {{ LazyMotion, MotionConfig, domMax }} from "framer-motion";
import {{ RoomTransitionStage }} from {json.dumps(str(COMPONENTS / "RoomTransitionStage.tsx"))};
import {{ TerminalSkeleton, type SkeletonVariant }} from {json.dumps(str(COMPONENTS / "TerminalSkeleton.tsx"))};
import {{ BottomNav, type NavTab }} from {json.dumps(str(COMPONENTS / "BottomNav.tsx"))};
import {{
  computeRoomDirection,
  isPrefersReducedMotion,
  runRoomViewTransition,
  supportsViewTransitions,
  type RoomDirection,
}} from {json.dumps(str(UTILS / "roomTransition.ts"))};

const ALL_VARIANTS: SkeletonVariant[] = ["market", "traders", "fitil", "debts", "replay", "generic"];

function HarnessApp() {{
  const [activeTab, setActiveTab] = useState<NavTab>("market");
  const prevTabRef = useRef<NavTab>("market");
  const stageRef = useRef<HTMLDivElement>(null);
  const [direction, setDirection] = useState<RoomDirection>(1);
  const [transitionSeq, setTransitionSeq] = useState(0);
  const [usedVt, setUsedVt] = useState<boolean>(() => supportsViewTransitions());
  const [openPos, setOpenPos] = useState(2);
  const [overdue, setOverdue] = useState(1);

  const navigate = (tab: NavTab) => {{
    if (tab === prevTabRef.current) return;
    const dir = computeRoomDirection(prevTabRef.current, tab);
    prevTabRef.current = tab;
    const reduced = isPrefersReducedMotion();

    runRoomViewTransition({{
      direction: dir,
      stageEl: stageRef.current,
      reducedMotion: reduced,
      commit: (viaVt) => {{
        const apply = () => {{
          setDirection(dir);
          setUsedVt(viaVt);
          setTransitionSeq((s) => s + 1);
          setActiveTab(tab);
        }};
        if (viaVt) flushSync(apply);
        else apply();
      }},
    }});
  }};

  return (
    <LazyMotion features={{domMax}}>
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen bg-[#050608] p-4 text-zinc-100 pb-24">
          <div className="mb-3 flex flex-wrap gap-2" data-testid="room-controls">
            {{(["market", "traders", "fitil", "debts", "replay"] as NavTab[]).map((tab, idx) => (
              <button
                key={{tab}}
                type="button"
                data-testid={{`go-${{tab}}`}}
                onClick={{() => navigate(tab)}}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white"
              >
                ODA 0{{idx + 1}} · {{tab}}
              </button>
            ))}}
            <button
              type="button"
              data-testid="bump-badges"
              onClick={{() => {{ setOpenPos((n) => n + 1); setOverdue((n) => n + 1); }}}}
              className="rounded-lg border border-amber-500/40 bg-amber-950/50 px-3 py-1.5 text-xs font-bold text-amber-200"
            >
              Bump Badges
            </button>
          </div>

          <RoomTransitionStage
            activeRoom={{activeTab}}
            direction={{direction}}
            transitionSeq={{transitionSeq}}
            usingViewTransition={{usedVt}}
            stageRef={{stageRef}}
          >
            <section
              data-testid={{`room-content-${{activeTab}}`}}
              className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 min-h-[220px]"
            >
              <h2 className="text-lg font-black uppercase">ROOM: {{activeTab}}</h2>
            </section>
          </RoomTransitionStage>

          <div className="mt-6 space-y-4" data-testid="skeleton-gallery">
            {{ALL_VARIANTS.map((v) => (
              <TerminalSkeleton key={{v}} variant={{v}} label={{`Yükleniyor: ${{v}}`}} />
            ))}}
          </div>

          <BottomNav
            activeTab={{activeTab}}
            onSelectTab={{navigate}}
            openPositionCount={{openPos}}
            overdueDebtCount={{overdue}}
            whalePanicActive={{false}}
            transitionDirection={{direction}}
          />
        </div>
      </MotionConfig>
    </LazyMotion>
  );
}}

createRoot(document.getElementById("root")!).render(<HarnessApp />);
""",
            encoding="utf-8",
        )

        subprocess.run(
            [
                str(esbuild_bin),
                str(entry_tsx),
                "--bundle",
                "--format=iife",
                "--jsx=automatic",
                f"--outfile={bundle_js}",
            ],
            check=True,
            cwd=str(ROOT),
            env={**os.environ, "NODE_PATH": str(ROOT / "node_modules")},
            capture_output=True,
            text=True,
        )

        # Fallback minimal layout utilities when dist/ is absent (CI runs pytest before vite build)
        fallback_css = """
* { box-sizing: border-box; }
body { margin: 0; background: #050608; color: #f4f4f5; font-family: system-ui, sans-serif; }
.relative { position: relative; }
.absolute { position: absolute; }
.fixed { position: fixed; }
.inset-0 { inset: 0; }
.inset-x-0 { left: 0; right: 0; }
.inset-y-0 { top: 0; bottom: 0; }
.right-0 { right: 0; }
.bottom-0 { bottom: 0; }
.left-0 { left: 0; }
.top-0 { top: 0; }
.z-10 { z-index: 10; }
.z-40 { z-index: 40; }
.flex { display: flex; }
.grid { display: grid; }
.grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.grid-cols-5 { grid-template-columns: repeat(5, minmax(0, 1fr)); }
.flex-col { flex-direction: column; }
.flex-wrap { flex-wrap: wrap; }
.flex-1 { flex: 1 1 0%; }
.items-center { align-items: center; }
.items-end { align-items: flex-end; }
.justify-center { justify-content: center; }
.justify-between { justify-content: space-between; }
.gap-1\\.5 { gap: 6px; }
.gap-2 { gap: 8px; }
.gap-3 { gap: 12px; }
.space-y-3 > * + * { margin-top: 12px; }
.space-y-4 > * + * { margin-top: 16px; }
.space-y-5 > * + * { margin-top: 20px; }
.overflow-hidden { overflow: hidden; }
.pointer-events-none { pointer-events: none; }
.p-3 { padding: 12px; }
.p-4 { padding: 16px; }
.p-6 { padding: 24px; }
.px-3 { padding-left: 12px; padding-right: 12px; }
.py-1\\.5 { padding-top: 6px; padding-bottom: 6px; }
.mb-1 { margin-bottom: 4px; }
.mb-3 { margin-bottom: 12px; }
.mb-4 { margin-bottom: 16px; }
.mt-6 { margin-top: 24px; }
.mx-auto { margin-left: auto; margin-right: auto; }
.w-full { width: 100%; }
.w-2\\/3 { width: 66.6667%; }
.w-3\\/5 { width: 60%; }
.h-\\[2px\\] { height: 2px; }
.h-3 { height: 12px; }
.h-8 { height: 32px; }
.h-9 { height: 36px; }
.h-10 { height: 40px; }
.w-10 { width: 40px; }
.h-full { height: 100%; }
.-translate-x-1\\/2.-translate-y-1\\/2 { transform: translate(-50%, -50%); }
.h-12 { height: 48px; }
.h-32 { height: 128px; }
.h-44 { height: 176px; }
.h-52 { height: 208px; }
.h-56 { height: 224px; }
.min-h-\\[220px\\] { min-height: 220px; }
.min-h-\\[300px\\] { min-height: 300px; }
.min-h-\\[320px\\] { min-height: 320px; }
.min-h-\\[340px\\] { min-height: 340px; }
.min-h-\\[48px\\] { min-height: 48px; }
.rounded-full { border-radius: 9999px; }
.rounded-xl { border-radius: 12px; }
.rounded-2xl { border-radius: 16px; }
"""
        html_path = tmp_path / "index.html"
        html_path.write_text(
            f"""<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>{dist_css if dist_css else fallback_css}\n{inline_vis_css}</style>
</head>
<body>
<div id="root"></div>
<script src="harness.js"></script>
</body>
</html>
""",
            encoding="utf-8",
        )

        with sync_playwright() as p:
            browser = p.chromium.launch()
            try:
                # 1) Desktop (1360x900) — Native View Transitions + 5-Room Skeletons
                ctx = browser.new_context(viewport={"width": 1360, "height": 900})
                page = ctx.new_page()
                errors: list[str] = []
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.goto(html_path.as_uri(), wait_until="load")
                page.wait_for_selector('[data-testid="room-content-market"]')

                # Verify all 6 TerminalSkeleton variants render with distinct layouts & active shimmer
                skeleton_info = page.evaluate(
                    """() => {
                    const expectedAccents = {
                      market: '#38bdf8',
                      traders: '#f59e0b',
                      fitil: '#fb7185',
                      debts: '#e11d48',
                      replay: '#22d3ee',
                      generic: '#f59e0b',
                    };
                    const out = {};
                    for (const [variant, accent] of Object.entries(expectedAccents)) {
                      const root = document.querySelector(`[data-skeleton-variant="${variant}"]`);
                      const layout = root?.querySelector(`[data-testid="skeleton-layout-${variant}"]`);
                      const shimmer = root?.querySelector('.tao-shimmer');
                      const shimmerAfter = shimmer ? getComputedStyle(shimmer, '::after') : null;
                      const rect = root?.getBoundingClientRect();
                      out[variant] = {
                        exists: Boolean(root && layout),
                        accentProp: root ? getComputedStyle(root).getPropertyValue('--skeleton-accent').trim() : '',
                        expectedAccent: accent,
                        height: rect ? Math.round(rect.height) : 0,
                        shimmerAnim: shimmerAfter ? shimmerAfter.animationName : '',
                        hasAnimatePulse: root ? Boolean(root.querySelector('.animate-pulse')) : true,
                        ariaBusy: root?.getAttribute('aria-busy'),
                      };
                    }
                    // Verify ODA 02 2.5D oval stage has all 5 seat rings positioned inside the stage box
                    const tradersStage = document.querySelector('[data-testid="skeleton-layout-traders"] > div');
                    const stageRect = tradersStage?.getBoundingClientRect();
                    const seatRings = tradersStage ? Array.from(tradersStage.querySelectorAll('[data-testid="skeleton-trader-seat"]')) : [];
                    const seatsInside = stageRect ? seatRings.filter((el) => {
                      const r = el.getBoundingClientRect();
                      return r.width >= 30 && r.left >= stageRect.left - 4 && r.right <= stageRect.right + 4 && r.top >= stageRect.top - 4 && r.bottom <= stageRect.bottom + 4;
                    }).length : 0;
                    out.__oda02SeatsInside = seatsInside;
                    return out;
                }"""
                )
                assert skeleton_info.pop("__oda02SeatsInside") == 5, "All 5 ODA 02 seat rings must stay inside stage"
                for v, info in skeleton_info.items():
                    assert info["exists"], f"Skeleton {v} missing"
                    assert info["accentProp"] == info["expectedAccent"], f"Skeleton {v} accent mismatch: {info}"
                    assert info["height"] >= 200, f"Skeleton {v} height too small: {info}"
                    assert info["shimmerAnim"] == "taoShimmerSweep", f"Skeleton {v} shimmer missing: {info}"
                    assert not info["hasAnimatePulse"], f"Skeleton {v} has forbidden animate-pulse"
                    assert info["ariaBusy"] == "true"

                # Instrument document.startViewTransition while preserving native behavior
                page.evaluate(
                    """() => {
                    window.__vtCalls = 0;
                    window.__vtDirLog = [];
                    const orig = document.startViewTransition.bind(document);
                    document.startViewTransition = function(cb) {
                      window.__vtCalls += 1;
                      window.__vtDirLog.push(document.documentElement.dataset.roomDir || '');
                      return orig(cb);
                    };
                }"""
                )

                # Forward: 1 -> 2 (market -> traders)
                page.click('[data-testid="go-traders"]')
                page.wait_for_selector('[data-testid="room-content-traders"]')
                page.wait_for_timeout(380)
                after_1_to_2 = page.evaluate(
                    """() => {
                    const shell = document.querySelector('[data-testid="room-transition-shell"]');
                    const stage = document.querySelector('.tao-room-stage-container');
                    const nav = document.querySelector('nav[aria-label="Ana gezinme"]');
                    return {
                      vtCalls: window.__vtCalls,
                      vtDirLog: window.__vtDirLog,
                      rootDir: document.documentElement.dataset.roomDir,
                      stageDir: shell?.getAttribute('data-transition-dir'),
                      stageMode: shell?.getAttribute('data-transition-mode'),
                      stageRoom: shell?.getAttribute('data-room-stage'),
                      vtNameAfterFinish: stage ? stage.style.viewTransitionName : 'missing',
                      navDir: nav?.getAttribute('data-transition-dir'),
                      sweepExists: Boolean(document.querySelector('[data-testid="room-transition-sweep"]')),
                      sweepRoom: document.querySelector('[data-testid="room-transition-sweep"]')?.getAttribute('data-sweep-room'),
                      sweepDir: document.querySelector('[data-testid="room-transition-sweep"]')?.getAttribute('data-sweep-dir'),
                    };
                }"""
                )
                assert after_1_to_2["vtCalls"] == 1
                assert after_1_to_2["vtDirLog"] == ["forward"]
                assert after_1_to_2["rootDir"] == "forward"
                assert after_1_to_2["stageDir"] == "forward"
                assert after_1_to_2["stageMode"] == "view-transition"
                assert after_1_to_2["stageRoom"] == "traders"
                assert after_1_to_2["vtNameAfterFinish"] == "", "viewTransitionName must clear after finish"
                assert after_1_to_2["navDir"] == "forward"
                assert after_1_to_2["sweepExists"] is True
                assert after_1_to_2["sweepRoom"] == "traders"
                assert after_1_to_2["sweepDir"] == "forward"

                # Navigate 2 -> 4 (forward) then 4 -> 2 (backward!)
                page.click('[data-testid="go-debts"]')
                page.wait_for_selector('[data-testid="room-content-debts"]')
                page.wait_for_timeout(320)
                page.click('[data-testid="go-traders"]')
                page.wait_for_selector('[data-testid="room-content-traders"]')
                page.wait_for_timeout(380)

                after_4_to_2 = page.evaluate(
                    """() => {
                    const shell = document.querySelector('[data-testid="room-transition-shell"]');
                    const stage = document.querySelector('.tao-room-stage-container');
                    const nav = document.querySelector('nav[aria-label="Ana gezinme"]');
                    return {
                      vtCalls: window.__vtCalls,
                      vtDirLog: window.__vtDirLog,
                      rootDir: document.documentElement.dataset.roomDir,
                      stageDir: shell?.getAttribute('data-transition-dir'),
                      vtNameAfterFinish: stage ? stage.style.viewTransitionName : 'missing',
                      navDir: nav?.getAttribute('data-transition-dir'),
                      sweepDir: document.querySelector('[data-testid="room-transition-sweep"]')?.getAttribute('data-sweep-dir'),
                    };
                }"""
                )
                assert after_4_to_2["vtCalls"] == 3
                assert after_4_to_2["vtDirLog"] == ["forward", "forward", "backward"]
                assert after_4_to_2["rootDir"] == "backward"
                assert after_4_to_2["stageDir"] == "backward"
                assert after_4_to_2["vtNameAfterFinish"] == ""
                assert after_4_to_2["navDir"] == "backward"
                assert after_4_to_2["sweepDir"] == "backward"
                assert not errors, f"Desktop VT page errors: {errors}"
                ctx.close()

                # 2) Framer Motion Fallback Mode (document.startViewTransition disabled)
                # Samples actual DOMMatrix translateX during 1->2 (positive from right) & 4->2 (negative from left)
                ctx_fb = browser.new_context(viewport={"width": 1360, "height": 900})
                page_fb = ctx_fb.new_page()
                fb_errors: list[str] = []
                page_fb.on("pageerror", lambda e: fb_errors.append(str(e)))
                page_fb.add_init_script(
                    "Object.defineProperty(Document.prototype, 'startViewTransition', { value: undefined, configurable: true });"
                )
                page_fb.goto(html_path.as_uri(), wait_until="load")
                page_fb.wait_for_selector('[data-testid="room-content-market"]')

                # Helper that records all non-zero translateX samples of target room panel while animating
                page_fb.evaluate(
                    """() => {
                    window.__sampleRoomX = (targetRoom) => {
                      const samples = [];
                      const start = performance.now();
                      return new Promise((resolve) => {
                        const tick = () => {
                          const el = document.querySelector(`[data-room-panel="${targetRoom}"]`);
                          if (el) {
                            const tf = getComputedStyle(el).transform;
                            if (tf && tf !== 'none') {
                              const m = new DOMMatrixReadOnly(tf);
                              if (Math.abs(m.m41) > 0.1) samples.push(Number(m.m41.toFixed(2)));
                            }
                          }
                          if (performance.now() - start < 520) {
                            requestAnimationFrame(tick);
                          } else {
                            resolve(samples);
                          }
                        };
                        requestAnimationFrame(tick);
                      });
                    };
                }"""
                )

                # Trigger 1 -> 2 and capture incoming translateX (must enter from RIGHT: +x -> 0)
                fb_1_to_2 = page_fb.evaluate(
                    """async () => {
                    const p = window.__sampleRoomX('traders');
                    document.querySelector('[data-testid="go-traders"]').click();
                    const samples = await p;
                    const shell = document.querySelector('[data-testid="room-transition-shell"]');
                    const panel = document.querySelector('[data-room-panel="traders"]');
                    const finalM = new DOMMatrixReadOnly(getComputedStyle(panel).transform === 'none' ? 'matrix(1,0,0,1,0,0)' : getComputedStyle(panel).transform);
                    return {
                      samples,
                      mode: shell?.getAttribute('data-transition-mode'),
                      dir: shell?.getAttribute('data-transition-dir'),
                      finalX: Number(finalM.m41.toFixed(2)),
                      finalOpacity: Number(getComputedStyle(panel).opacity),
                    };
                }"""
                )
                assert fb_1_to_2["mode"] == "framer-motion"
                assert fb_1_to_2["dir"] == "forward"
                assert any(x > 0 for x in fb_1_to_2["samples"]), (
                    f"1->2 fallback must slide in from right (+x), got samples={fb_1_to_2['samples']}"
                )
                assert abs(fb_1_to_2["finalX"]) < 0.5
                assert fb_1_to_2["finalOpacity"] == 1.0

                # Move to 4 (debts), wait settle, then trigger 4 -> 2 (must enter from LEFT: -x -> 0)
                page_fb.click('[data-testid="go-debts"]')
                page_fb.wait_for_selector('[data-testid="room-content-debts"]')
                page_fb.wait_for_timeout(480)

                fb_4_to_2 = page_fb.evaluate(
                    """async () => {
                    const p = window.__sampleRoomX('traders');
                    document.querySelector('[data-testid="go-traders"]').click();
                    const samples = await p;
                    const shell = document.querySelector('[data-testid="room-transition-shell"]');
                    const panel = document.querySelector('[data-room-panel="traders"]');
                    const finalM = new DOMMatrixReadOnly(getComputedStyle(panel).transform === 'none' ? 'matrix(1,0,0,1,0,0)' : getComputedStyle(panel).transform);
                    return {
                      samples,
                      mode: shell?.getAttribute('data-transition-mode'),
                      dir: shell?.getAttribute('data-transition-dir'),
                      finalX: Number(finalM.m41.toFixed(2)),
                      finalOpacity: Number(getComputedStyle(panel).opacity),
                    };
                }"""
                )
                assert fb_4_to_2["mode"] == "framer-motion"
                assert fb_4_to_2["dir"] == "backward"
                assert any(x < 0 for x in fb_4_to_2["samples"]), (
                    f"4->2 fallback must slide in from left (-x), got samples={fb_4_to_2['samples']}"
                )
                assert abs(fb_4_to_2["finalX"]) < 0.5
                assert fb_4_to_2["finalOpacity"] == 1.0
                assert not fb_errors, f"Fallback page errors: {fb_errors}"
                ctx_fb.close()

                # 3) Mobile (390x844) + BottomNav badge spring & zero horizontal overflow
                ctx_mob = browser.new_context(viewport={"width": 390, "height": 844})
                page_mob = ctx_mob.new_page()
                mob_errors: list[str] = []
                page_mob.on("pageerror", lambda e: mob_errors.append(str(e)))
                page_mob.goto(html_path.as_uri(), wait_until="load")
                page_mob.wait_for_selector('[data-testid="nav-badge-market"]')
                page_mob.click('[data-testid="bump-badges"]')
                page_mob.wait_for_timeout(120)
                mob_metrics = page_mob.evaluate(
                    """() => ({
                    overflowX: document.documentElement.scrollWidth > window.innerWidth,
                    marketBadge: document.querySelector('[data-testid="nav-badge-market"]')?.textContent?.trim(),
                    debtsBadge: document.querySelector('[data-testid="nav-badge-debts"]')?.textContent?.trim(),
                    skeletonCount: document.querySelectorAll('[data-testid="terminal-skeleton"]').length,
                })"""
                )
                assert mob_metrics["overflowX"] is False
                assert mob_metrics["marketBadge"] == "3"
                assert mob_metrics["debtsBadge"] == "2"
                assert mob_metrics["skeletonCount"] == 6
                assert not mob_errors, f"Mobile errors: {mob_errors}"
                ctx_mob.close()

                # 4) prefers-reduced-motion: reduce (VT skipped, shimmer static, sweep hidden)
                ctx_rm = browser.new_context(
                    viewport={"width": 1360, "height": 900},
                    reduced_motion="reduce",
                )
                page_rm = ctx_rm.new_page()
                rm_errors: list[str] = []
                page_rm.on("pageerror", lambda e: rm_errors.append(str(e)))
                page_rm.goto(html_path.as_uri(), wait_until="load")
                page_rm.wait_for_selector('[data-testid="room-content-market"]')

                page_rm.evaluate(
                    """() => {
                    window.__rmVtCalls = 0;
                    const orig = document.startViewTransition?.bind(document);
                    document.startViewTransition = function(cb) {
                      window.__rmVtCalls += 1;
                      return orig ? orig(cb) : cb();
                    };
                }"""
                )

                page_rm.click('[data-testid="go-traders"]')
                page_rm.wait_for_selector('[data-testid="room-content-traders"]')
                page_rm.wait_for_timeout(120)

                rm_state = page_rm.evaluate(
                    """() => {
                    const shell = document.querySelector('[data-testid="room-transition-shell"]');
                    const panel = document.querySelector('[data-room-panel="traders"]');
                    const shimmer = document.querySelector('.tao-shimmer');
                    const shimmerAfter = shimmer ? getComputedStyle(shimmer, '::after') : null;
                    const tf = panel ? getComputedStyle(panel).transform : 'none';
                    const m = new DOMMatrixReadOnly(tf === 'none' ? 'matrix(1,0,0,1,0,0)' : tf);
                    return {
                      vtCalls: window.__rmVtCalls,
                      mode: shell?.getAttribute('data-transition-mode'),
                      sweepCount: document.querySelectorAll('[data-testid="room-transition-sweep"]').length,
                      shimmerAnim: shimmerAfter ? shimmerAfter.animationName : '',
                      translateX: Number(m.m41.toFixed(2)),
                    };
                }"""
                )
                assert rm_state["vtCalls"] == 0, "startViewTransition must NOT fire under reduced motion"
                assert rm_state["mode"] == "reduced"
                assert rm_state["sweepCount"] == 0, "Top light sweep must NOT animate under reduced motion"
                assert rm_state["shimmerAnim"] == "none", f"Shimmer must stop in reduced motion: {rm_state}"
                assert rm_state["translateX"] == 0
                assert not rm_errors, f"Reduced-motion errors: {rm_errors}"
                ctx_rm.close()
            finally:
                browser.close()
