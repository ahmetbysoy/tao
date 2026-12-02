"""Sprint 2 · TODO-VIS-007 Regression Tests (Pure-Python CI-safe + Real React Runtime).

Covers ODA 03 Fitil Arenası Hierarchy Reform, Live Sparking FitilFuseCanvas,
useCanvasLifecycle reference stability & FitilFuseCanvas effect/particle persistence
under continuous 100ms prop updates, Compact Collapsible MahalleKupasi Invite/Podium
Strip, ?cup=XXXX Invite Priority, and 6/6 Portrait-Enriched Tutarlılık Skor Panosu.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import tempfile
from pathlib import Path
from tests.app_shell_source import read_app_shell  # D2.1: oda modülleri de taranır

REPO = Path(__file__).resolve().parents[1]
FRONTEND = REPO / "src" / "frontend"
COMPONENTS = FRONTEND / "components"
UTILS = FRONTEND / "utils"
AVATARS_DIR = REPO / "public" / "avatars"


def _strip_js_comments(src: str) -> str:
    src = re.sub(r"/\*[\s\S]*?\*/", "", src)
    src = re.sub(r"//.*", "", src)
    return src


def test_use_canvas_lifecycle_memoizes_returned_object_on_quality():
    path = UTILS / "useCanvasLifecycle.ts"
    assert path.exists()
    code = _strip_js_comments(path.read_text(encoding="utf-8"))

    # Outer return object must be memoized so normal parent re-renders preserve identity
    assert re.search(
        r"return\s+useMemo\s*\(\s*\(\)\s*=>\s*\(\{[\s\S]*?\.\.\.stableApi[\s\S]*?\}\)\s*,\s*\[\s*quality\s*,\s*stableApi\s*\]\s*\)",
        code,
    ), "useCanvasLifecycle must memoize its returned state object with [quality, stableApi]"


def test_fitil_fuse_canvas_uses_stable_lifecycle_members_and_persistent_pool():
    path = COMPONENTS / "FitilFuseCanvas.tsx"
    assert path.exists(), "FitilFuseCanvas.tsx must exist for TODO-VIS-007"
    raw = path.read_text(encoding="utf-8")
    code = _strip_js_comments(raw)

    # Mandatory shared canvas lifecycle & deterministic persistent particle pool
    for token in (
        "useCanvasLifecycle",
        "isPaused()",
        "reportFrame(",
        "syncBackingStore(",
        "getFrameIntervalMs(",
        "resetFpsWindow(",
        "particlePoolRef",
        "AmbientParticlePool",
        "prefers-reduced-motion: reduce",
        "sparkPrices",
        "entryPrice",
        "currentPrice",
        "remainingMs <= 3000",
        "lockFlashUntilMs",
        "compactHud",
    ):
        assert token in code, f"FitilFuseCanvas.tsx missing required token: {token}"

    # Effect must depend on stable destructured members, not the outer lifecycle object
    assert "}, [lifecycle]);" not in code, (
        "FitilFuseCanvas render effect must not depend on the outer [lifecycle] object"
    )
    assert re.search(
        r"\[\s*isPaused\s*,\s*resetFpsWindow\s*,\s*qualityRef\s*,\s*getFrameIntervalMs\s*,\s*reportFrame\s*,\s*syncBackingStore\s*,?\s*\]",
        code,
    ), "FitilFuseCanvas effect must declare all stable lifecycle members in deps (exhaustive-deps)"

    # Strict prohibitions
    assert "Math.random(" not in code, "FitilFuseCanvas.tsx must NOT use Math.random("
    assert "animate-pulse" not in code, "FitilFuseCanvas.tsx must NOT use animate-pulse"


def test_fitil_fuse_canvas_and_lifecycle_runtime_stability():
    """Real React 18 + Chromium runtime test over >3s of 100ms prop updates.

    Verifies against the ACTUAL compiled useCanvasLifecycle.ts & FitilFuseCanvas.tsx:
    1. useCanvasLifecycle outer object identity does NOT change across 32+ normal re-renders.
    2. All lifecycle refs & functions keep 100% identity even across high/balanced/low changes.
    3. FitilFuseCanvas render effect does NOT restart (0 cancelAnimationFrame calls) across
       >3.2 seconds of continuous 100ms prop updates.
    4. AmbientParticlePool is instantiated ONCE and preserves live particle state across updates.
    5. Quality tiers (high/balanced/low), prefers-reduced-motion, document.hidden pause,
       off-screen IntersectionObserver pause, and unmount cleanup all behave correctly.
    """
    from tests.runtime_test_helpers import require_esbuild_and_playwright

    esbuild_bin = require_esbuild_and_playwright(REPO)
    from playwright.sync_api import sync_playwright

    harness_tsx = f"""
import React, {{ useEffect, useRef, useState }} from "react";
import {{ createRoot }} from "react-dom/client";
import {{ FitilFuseCanvas }} from {json.dumps(str(COMPONENTS / "FitilFuseCanvas.tsx"))};
import {{ useCanvasLifecycle }} from {json.dumps(str(UTILS / "useCanvasLifecycle.ts"))};
import {{ AmbientParticlePool }} from {json.dumps(str(UTILS / "particlePool.ts"))};
import {{ cinematicDirector, QualityTier }} from {json.dumps(str(UTILS / "cinematicDirector.ts"))};

const poolInstances = new Set<AmbientParticlePool>();
let spawnBurstCalls = 0;
let stepCalls = 0;
let maxParticlesAlive = 0;
let seqSnapshots: number[] = [];
const origSpawn = AmbientParticlePool.prototype.spawnBurst;
const origStep = AmbientParticlePool.prototype.stepAndRender;

AmbientParticlePool.prototype.spawnBurst = function (...args) {{
  poolInstances.add(this);
  spawnBurstCalls += 1;
  return origSpawn.apply(this, args);
}};

AmbientParticlePool.prototype.stepAndRender = function (...args) {{
  poolInstances.add(this);
  stepCalls += 1;
  const res = origStep.apply(this, args);
  const internal = this as unknown as {{ pool?: Array<{{ active: boolean; life: number }}>; seq?: number }};
  if (Array.isArray(internal.pool)) {{
    const alive = internal.pool.filter((p) => p.active && p.life > 0).length;
    if (alive > maxParticlesAlive) maxParticlesAlive = alive;
  }}
  if (typeof internal.seq === "number") {{
    seqSnapshots.push(internal.seq);
  }}
  return res;
}};

const origCancel = window.cancelAnimationFrame.bind(window);
let cancelCalls = 0;
window.cancelAnimationFrame = (id: number) => {{
  cancelCalls += 1;
  return origCancel(id);
}};

const origGetCtx = HTMLCanvasElement.prototype.getContext;
let canvasDrawCalls = 0;
HTMLCanvasElement.prototype.getContext = function (type: string, ...rest: unknown[]) {{
  const ctx = origGetCtx.call(this, type as "2d", ...(rest as []));
  if (type === "2d" && ctx && !(ctx as unknown as {{ __wrapped?: boolean }}).__wrapped) {{
    const origFillRect = ctx.fillRect.bind(ctx);
    ctx.fillRect = (...a: Parameters<CanvasRenderingContext2D["fillRect"]>) => {{
      canvasDrawCalls += 1;
      return origFillRect(...a);
    }};
    (ctx as unknown as {{ __wrapped?: boolean }}).__wrapped = true;
  }}
  return ctx;
}} as typeof HTMLCanvasElement.prototype.getContext;

const lifecycleLog: Array<{{
  renderIdx: number;
  quality: QualityTier;
  outerSameAsPrev: boolean;
  fnsAllSame: boolean;
  refsAllSame: boolean;
  dpr: number;
  paused: boolean;
}}> = [];

let prevLifecycle: ReturnType<typeof useCanvasLifecycle> | null = null;
let lastLifecycle: ReturnType<typeof useCanvasLifecycle> | null = null;
let setUnmountFn: ((v: boolean) => void) | null = null;
let setOffscreenFn: ((v: boolean) => void) | null = null;
let renderCount = 0;

function ProbeHarness() {{
  const [tick, setTick] = useState(0);
  const [unmounted, setUnmounted] = useState(false);
  const [offscreen, setOffscreen] = useState(false);
  const probeRef = useRef<HTMLDivElement | null>(null);
  const lc = useCanvasLifecycle(probeRef, {{
    minWidth: 240,
    minHeight: 54,
    defaultWidth: 540,
    defaultHeight: 68,
    threshold: 0.05,
  }});

  renderCount += 1;
  if (prevLifecycle) {{
    const outerSameAsPrev = Object.is(prevLifecycle, lc);
    const fnsAllSame =
      Object.is(prevLifecycle.isPaused, lc.isPaused) &&
      Object.is(prevLifecycle.getDpr, lc.getDpr) &&
      Object.is(prevLifecycle.getFrameIntervalMs, lc.getFrameIntervalMs) &&
      Object.is(prevLifecycle.syncBackingStore, lc.syncBackingStore) &&
      Object.is(prevLifecycle.reportFrame, lc.reportFrame) &&
      Object.is(prevLifecycle.resetFpsWindow, lc.resetFpsWindow);
    const refsAllSame =
      Object.is(prevLifecycle.isVisibleRef, lc.isVisibleRef) &&
      Object.is(prevLifecycle.isDocumentHiddenRef, lc.isDocumentHiddenRef) &&
      Object.is(prevLifecycle.qualityRef, lc.qualityRef) &&
      Object.is(prevLifecycle.sizeRef, lc.sizeRef);
    lifecycleLog.push({{
      renderIdx: renderCount,
      quality: lc.quality,
      outerSameAsPrev,
      fnsAllSame,
      refsAllSame,
      dpr: lc.getDpr(),
      paused: lc.isPaused(),
    }});
  }}
  prevLifecycle = lc;
  lastLifecycle = lc;

  useEffect(() => {{
    setUnmountFn = setUnmounted;
    setOffscreenFn = setOffscreen;
    const id = window.setInterval(() => {{
      setTick((t) => t + 1);
    }}, 100);
    return () => window.clearInterval(id);
  }}, []);

  const basePrice = 60500;
  const livePrice = basePrice + Math.sin(tick * 0.4) * 18;
  const sparkPrices = Array.from({{ length: 12 }}, (_, i) => basePrice + (i - 6) * 2 + (tick % 5));
  const progress01 = Math.min(0.95, (tick * 100) / 10000);
  const remainingMs = Math.max(500, 10000 - tick * 100);

  return (
    <div style={{{{ paddingTop: offscreen ? "2600px" : "0px" }}}}>
      <div ref={{probeRef}} style={{{{ width: "540px", height: "68px" }}}} />
      {{!unmounted && (
        <FitilFuseCanvas
          active={{true}}
          progress01={{progress01}}
          remainingMs={{remainingMs}}
          direction="UP"
          entryPrice={{basePrice}}
          currentPrice={{livePrice}}
          liveWinning={{livePrice >= basePrice}}
          sparkPrices={{sparkPrices}}
          isFeedFresh={{true}}
          streak={{2}}
          lockFlashUntilMs={{0}}
        />
      )}}
    </div>
  );
}}

(window as unknown as Record<string, unknown>).__TEST_API__ = {{
  getMetrics: () => ({{
    renderCount,
    poolCount: poolInstances.size,
    spawnBurstCalls,
    stepCalls,
    maxParticlesAlive,
    seqMonotonic: seqSnapshots.length >= 2 && seqSnapshots.every((v, i) => i === 0 || v >= seqSnapshots[i - 1]),
    finalSeq: seqSnapshots.length ? seqSnapshots[seqSnapshots.length - 1] : 0,
    cancelCalls,
    canvasDrawCalls,
    lifecycleLog: [...lifecycleLog],
    currentQuality: lastLifecycle?.quality ?? null,
    currentDpr: lastLifecycle?.getDpr() ?? null,
    currentPaused: lastLifecycle?.isPaused() ?? null,
  }}),
  setQuality: (q: QualityTier) => cinematicDirector.setQuality(q, true),
  setOffscreen: (v: boolean) => setOffscreenFn?.(v),
  unmountCanvas: () => setUnmountFn?.(true),
}};

const root = createRoot(document.getElementById("root")!);
root.render(<ProbeHarness />);
"""

    cache_root = REPO / ".cache"
    cache_root.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=str(cache_root)) as tmp:
        tmp_path = Path(tmp)
        entry = tmp_path / "harness.tsx"
        bundle = tmp_path / "bundle.js"
        entry.write_text(harness_tsx, encoding="utf-8")

        res = subprocess.run(
            [
                str(esbuild_bin),
                str(entry),
                "--bundle",
                "--format=iife",
                "--jsx=automatic",
                f"--outfile={bundle}",
            ],
            cwd=str(REPO),
            env={**os.environ, "NODE_PATH": str(REPO / "node_modules")},
            capture_output=True,
            text=True,
            timeout=30,
        )
        assert res.returncode == 0, f"esbuild bundle failed: {res.stderr}"
        bundle_js = bundle.read_text(encoding="utf-8")

    html = (
        "<!doctype html><html><head><style>"
        "body{margin:0;background:#000}"
        "canvas{display:block;width:540px;height:68px}"
        "</style></head><body><div id='root'></div></body></html>"
    )

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        try:
            # --- Part 1: Normal motion, 3.3s continuous 100ms updates + quality & pause tests ---
            ctx = browser.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=2)
            page = ctx.new_page()
            errors: list[str] = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.set_content(html)
            page.add_script_tag(content=bundle_js)

            # Force deterministic starting quality "high"
            page.evaluate("window.__TEST_API__.setQuality('high')")
            page.wait_for_timeout(150)
            baseline = page.evaluate("window.__TEST_API__.getMetrics()")

            # Run 3.3 full seconds of continuous 100ms prop updates (33+ real React renders)
            page.wait_for_timeout(3300)
            after_3s = page.evaluate("window.__TEST_API__.getMetrics()")

            delta_renders = after_3s["renderCount"] - baseline["renderCount"]
            assert delta_renders >= 25, f"Expected >=25 100ms prop renders over 3.3s, got {delta_renders}"
            assert after_3s["cancelCalls"] == 0, (
                f"FitilFuseCanvas effect restarted during 100ms prop updates! cancelCalls={after_3s['cancelCalls']}"
            )
            assert after_3s["poolCount"] == 1, (
                f"AmbientParticlePool was re-created instead of staying persistent! poolCount={after_3s['poolCount']}"
            )
            assert after_3s["spawnBurstCalls"] > baseline["spawnBurstCalls"], "Expected live sparks during high tier"
            assert after_3s["stepCalls"] > baseline["stepCalls"], "Expected particle pool stepping"
            assert after_3s["maxParticlesAlive"] >= 2, (
                f"Expected particles to persist across renders, maxParticlesAlive={after_3s['maxParticlesAlive']}"
            )
            assert after_3s["seqMonotonic"] and after_3s["finalSeq"] > 20, (
                f"Particle pool deterministic PRNG state reset unexpectedly: {after_3s['finalSeq']}"
            )

            # Check useCanvasLifecycle identity during normal prop updates (after initial high set)
            normal_logs = after_3s["lifecycleLog"][len(baseline["lifecycleLog"]):]
            assert len(normal_logs) >= 20
            assert all(row["outerSameAsPrev"] for row in normal_logs), (
                "useCanvasLifecycle returned a new outer object during normal prop updates!"
            )
            assert all(row["fnsAllSame"] and row["refsAllSame"] for row in normal_logs), (
                "useCanvasLifecycle refs or functions changed identity during normal prop updates!"
            )

            # Quality switching: high -> balanced -> low -> high
            page.evaluate("window.__TEST_API__.setQuality('balanced')")
            page.wait_for_timeout(250)
            m_bal = page.evaluate("window.__TEST_API__.getMetrics()")
            assert m_bal["currentQuality"] == "balanced"
            assert m_bal["currentDpr"] <= 1.5
            assert m_bal["cancelCalls"] == 0
            assert m_bal["poolCount"] == 1

            page.evaluate("window.__TEST_API__.setQuality('low')")
            page.wait_for_timeout(200)
            m_low_start = page.evaluate("window.__TEST_API__.getMetrics()")
            page.wait_for_timeout(600)
            m_low_end = page.evaluate("window.__TEST_API__.getMetrics()")
            assert m_low_end["currentQuality"] == "low"
            assert m_low_end["currentDpr"] == 1
            assert m_low_end["spawnBurstCalls"] == m_low_start["spawnBurstCalls"], (
                "low quality tier must suppress new spark bursts"
            )
            assert m_low_end["cancelCalls"] == 0
            assert m_low_end["poolCount"] == 1

            page.evaluate("window.__TEST_API__.setQuality('high')")
            page.wait_for_timeout(450)
            m_high2 = page.evaluate("window.__TEST_API__.getMetrics()")
            assert m_high2["currentQuality"] == "high"
            assert m_high2["spawnBurstCalls"] > m_low_end["spawnBurstCalls"], (
                "switching back to high tier must resume spark bursts"
            )
            assert m_high2["cancelCalls"] == 0
            assert m_high2["poolCount"] == 1

            # Verify ALL lifecycle logs kept 100% fn & ref identity even across all quality transitions
            assert all(row["fnsAllSame"] and row["refsAllSame"] for row in m_high2["lifecycleLog"]), (
                "useCanvasLifecycle functions/refs must keep stable identity even when quality changes"
            )
            # And outer object changed ONLY when quality changed (not on normal renders)
            outer_changes = [row for row in m_high2["lifecycleLog"] if not row["outerSameAsPrev"]]
            assert 1 <= len(outer_changes) <= 5, (
                f"Expected outer lifecycle reference to update only on quality changes, got {len(outer_changes)}"
            )

            # document.hidden pause check
            page.evaluate("""() => {
                Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
                document.dispatchEvent(new Event('visibilitychange'));
            }""")
            page.wait_for_timeout(120)
            m_hid_a = page.evaluate("window.__TEST_API__.getMetrics()")
            page.wait_for_timeout(400)
            m_hid_b = page.evaluate("window.__TEST_API__.getMetrics()")
            assert m_hid_b["currentPaused"] is True
            assert m_hid_b["canvasDrawCalls"] == m_hid_a["canvasDrawCalls"], (
                "Canvas must stop drawing while document.hidden is true"
            )

            # Restore visibility & verify off-screen IntersectionObserver pause
            page.evaluate("""() => {
                Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
                document.dispatchEvent(new Event('visibilitychange'));
            }""")
            page.wait_for_timeout(200)
            page.evaluate("window.__TEST_API__.setOffscreen(true)")
            page.wait_for_timeout(200)
            m_off_a = page.evaluate("window.__TEST_API__.getMetrics()")
            page.wait_for_timeout(400)
            m_off_b = page.evaluate("window.__TEST_API__.getMetrics()")
            assert m_off_b["currentPaused"] is True, "Canvas must pause when scrolled off-screen"
            assert m_off_b["canvasDrawCalls"] == m_off_a["canvasDrawCalls"], (
                "Off-screen canvas must not draw frames"
            )

            # TODO-VIS-022: document.hidden + off-screen IO each actively cancel pending rAF (1 + 1 = 2);
            # unmounting while already paused off-screen leaves cancelCalls cleanly at 2 (0 spurious restarts).
            page.evaluate("window.__TEST_API__.unmountCanvas()")
            page.wait_for_timeout(100)
            m_unmount = page.evaluate("window.__TEST_API__.getMetrics()")
            assert m_hid_b["cancelCalls"] == 1, (
                f"document.hidden pause should cancel active rAF once, got {m_hid_b['cancelCalls']}"
            )
            assert m_off_b["cancelCalls"] == 2, (
                f"off-screen IO pause should cancel resumed rAF once more, got {m_off_b['cancelCalls']}"
            )
            assert m_unmount["cancelCalls"] == 2, (
                f"Unmount while already paused off-screen should keep cancelCalls at 2, got {m_unmount['cancelCalls']}"
            )
            assert errors == [], f"Runtime page errors in lifecycle test: {errors}"
            ctx.close()

            # --- Part 2: prefers-reduced-motion: reduce ---
            ctx_rm = browser.new_context(
                viewport={"width": 1280, "height": 800},
                reduced_motion="reduce",
            )
            page_rm = ctx_rm.new_page()
            errors_rm: list[str] = []
            page_rm.on("pageerror", lambda e: errors_rm.append(str(e)))
            page_rm.set_content(html)
            page_rm.add_script_tag(content=bundle_js)
            page_rm.wait_for_timeout(1200)
            m_rm = page_rm.evaluate("window.__TEST_API__.getMetrics()")
            assert m_rm["cancelCalls"] == 0
            assert m_rm["spawnBurstCalls"] == 0, "prefers-reduced-motion must emit 0 spark bursts"
            assert m_rm["canvasDrawCalls"] > 0, "prefers-reduced-motion must still render static fuse"
            assert errors_rm == [], f"Reduced-motion runtime errors: {errors_rm}"
            ctx_rm.close()
        finally:
            browser.close()


def test_fitil_avi_integrates_canvas_and_six_portrait_leaderboard():
    path = COMPONENTS / "FitilAvi.tsx"
    raw = path.read_text(encoding="utf-8")
    code = _strip_js_comments(raw)

    for token in (
        "<FitilFuseCanvas",
        "playerAvatarId",
        "playerNickname",
        "getPlayerAvatarSrc",
        'data-testid="fitil-consistency-leaderboard"',
        "<CharacterAvatar",
        "lockFlashUntilMs",
        # Preserved invariants
        "fuseCircumference",
        "fuseDashOffset",
        "fitilSparkFill",
        "feverBadge",
        "FİTİL YANIYOR",
        'recordPatronAction("fitil_win"',
    ):
        assert token in code, f"FitilAvi.tsx missing required token: {token}"

    assert "Math.random(" not in code, "FitilAvi.tsx must NOT use Math.random("
    assert "animate-pulse" not in code, "FitilAvi.tsx must NOT use animate-pulse"


def test_mahalle_kupasi_compact_strip_and_invite_auto_expand():
    path = COMPONENTS / "MahalleKupasi.tsx"
    raw = path.read_text(encoding="utf-8")
    code = _strip_js_comments(raw)

    for token in (
        "drawerOpen",
        "Boolean(initialInviteCode)",
        "setDrawerOpen(true)",
        'data-testid="mahalle-kupasi-toggle"',
        'data-testid="mahalle-kupasi-panel"',
        "aria-expanded",
        "Kupa Kur / Katıl",
        "Kürsüyü Aç",
        # Preserved podium invariants
        "ALTIN",
        "GÜMÜŞ",
        "BRONZ",
        "BOŞ KÜRSÜ",
    ):
        assert token in code, f"MahalleKupasi.tsx missing required token: {token}"

    assert "Math.random(" not in code, "MahalleKupasi.tsx must NOT use Math.random("
    assert "animate-pulse" not in code, "MahalleKupasi.tsx must NOT use animate-pulse"


def test_app_wires_player_seat_and_guards_oda03_above_fold():
    raw = read_app_shell()
    code = _strip_js_comments(raw)

    assert "playerAvatarId={playerSeat.avatarId}" in code
    assert "playerNickname={playerSeat.nickname}" in code
    assert 'activeTab !== "debts" && activeTab !== "fitil" && darkPatternDesk' in code
    assert "initialInviteCode={initialInviteCupCode}" in code
    # D2.1: React.lazy kayıtları `state/lazyPanels.tsx`'e taşındı → göreli yol `../components/`.
    assert 'import("../components/FitilAvi")' in code
    assert 'import("../components/MahalleKupasi")' in code


def test_all_six_leaderboard_avatar_assets_exist_on_disk():
    required_avatars = [
        "selo.webp",
        "mehmet.webp",
        "nuri.webp",
        "kemal.webp",
        "sevil.webp",
        "player_baron.webp",
        "player_sniper.webp",
        "player_kabadayi.webp",
        "player_kahin.webp",
    ]
    for filename in required_avatars:
        f = AVATARS_DIR / filename
        assert f.exists() and f.stat().st_size > 1024, f"Missing or empty avatar asset: {f}"


def test_no_unexpected_npm_dependencies_added():
    pkg = json.loads((REPO / "package.json").read_text(encoding="utf-8"))
    deps = set(pkg.get("dependencies", {}).keys())
    for forbidden in ("three", "pixi.js", "phaser", "matter-js", "tsparticles"):
        assert forbidden not in deps, f"Unexpected heavy dependency added: {forbidden}"
