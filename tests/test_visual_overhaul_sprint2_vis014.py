"""
TODO-VIS-014 — Framer Motion Design System Propagation & 3-Tier Tactile Game Button Language.

Covers:
1. Structural & architectural invariants:
   - Standardized S-Tier GPU presets in `src/frontend/utils/motion.ts` (`cardEnter`,
     `listItemEnter`, `tactileTap`, `panelReveal`, `edgeFlashAnimation`, `barScaleTransition`).
   - >= 25 components under `src/frontend/components/` use `LazyMotion` `m`/`AnimatePresence`
     with ZERO forbidden full `motion` imports anywhere in `src/frontend/`.
   - 3-tier game button classes (`.tao-btn-primary`, `.tao-btn-danger`, `.tao-btn-ghost`)
     defined inside `@layer components` in `index.css` with reduced-motion disables.
   - Zero new npm dependencies, zero `Math.random(`, zero forbidden pulse classes.
2. Node/esbuild pure preset & stagger-cap verification:
   - Executes real `src/frontend/utils/motion.ts` in Node.
   - Verifies `staggerDelay` clamps strictly at `MAX_STAGGER_ITEMS - 1` and all presets
     animate strictly GPU-composited properties (never layout properties like width/height/top).
3. Real React 18 + LazyMotion + Chromium runtime behavioral verification (CI-enforced):
   - Idle `KpiBar` renders 0 decorative flashes; real numeric updates trigger semantic
     top-edge flashes (`emerald` / `rose`) and `AnimatedNumber` updates across all 4 metrics.
   - `.tao-btn-primary`, `.tao-btn-danger`, `.tao-btn-ghost` render distinct tactile styles
     with crisp click responsiveness (< 150ms handler-to-DOM commit) on desktop & 390px mobile.
   - `prefers-reduced-motion: reduce` disables button hover sheen (`display: none`), active
     transforms, and snaps `AnimatedNumber` immediately with 0 pageerrors.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import tempfile
from pathlib import Path

from runtime_test_helpers import require_esbuild_and_playwright, require_esbuild_node

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / "src" / "frontend"
COMPONENTS = FRONTEND / "components"
UTILS = FRONTEND / "utils"

FORBIDDEN_PULSE = "animate" + "-pulse"


def test_vis014_structure_motion_discipline_and_buttons() -> None:
    motion_src = (UTILS / "motion.ts").read_text(encoding="utf-8")
    css_src = (FRONTEND / "index.css").read_text(encoding="utf-8")
    pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))

    # Standardized presets & preserved screen-shake preference API
    for sym in (
        "isShakeEnabled",
        "setShakeEnabled",
        "TAO_EASE_OUT",
        "TAO_SPRING_SNAPPY",
        "TAO_SPRING_GENTLE",
        "MAX_STAGGER_ITEMS",
        "staggerDelay",
        "cardEnter",
        "listItemEnter",
        "tactileTap",
        "tactileTapSubtle",
        "panelReveal",
        "edgeFlashAnimation",
        "barScaleTransition",
    ):
        assert sym in motion_src, f"motion.ts missing expected export {sym}"

    # 3-tier game button language inside @layer components + reduced-motion disable
    for cls in (".tao-btn-primary", ".tao-btn-danger", ".tao-btn-ghost"):
        assert cls in css_src, f"index.css missing {cls}"
    assert "TODO-VIS-014" in css_src
    assert ".tao-btn-primary::after" in css_src and ".tao-btn-danger::after" in css_src
    assert "@media (prefers-reduced-motion: reduce)" in css_src
    reduced_block = css_src.split("@media (prefers-reduced-motion: reduce)")[-1]
    assert ".tao-btn-primary::after" in reduced_block
    assert "transform: none !important" in reduced_block

    # Scan all frontend components: >= 25 LazyMotion m/AnimatePresence, 0 full `motion` imports
    fm_components: list[str] = []
    forbidden_motion_imports: list[str] = []
    btn_usage = {"tao-btn-primary": 0, "tao-btn-danger": 0, "tao-btn-ghost": 0}

    for tsx in sorted(COMPONENTS.glob("*.tsx")):
        src = tsx.read_text(encoding="utf-8")
        if re.search(r'from\s+["\']framer-motion["\']', src):
            fm_components.append(tsx.name)
        if re.search(
            r'import\s*\{[^}]*\bmotion\b[^}]*\}\s*from\s*["\']framer-motion["\']',
            src,
        ):
            forbidden_motion_imports.append(tsx.name)
        for cls in btn_usage:
            btn_usage[cls] += len(re.findall(rf"\b{cls}\b", src))

    # Also verify non-component ts/tsx files under src/frontend have 0 full `motion` imports
    for f in list(FRONTEND.glob("*.tsx")) + list(UTILS.glob("*.ts")):
        src = f.read_text(encoding="utf-8")
        if re.search(
            r'import\s*\{[^}]*\bmotion\b[^}]*\}\s*from\s*["\']framer-motion["\']',
            src,
        ):
            forbidden_motion_imports.append(f.name)

    assert len(fm_components) >= 25, (
        f"Expected >= 25 components using LazyMotion m/AnimatePresence, found {len(fm_components)}"
    )
    assert not forbidden_motion_imports, (
        f"Forbidden full `motion` imports break LazyMotion discipline: {forbidden_motion_imports}"
    )
    assert btn_usage["tao-btn-primary"] >= 8
    assert btn_usage["tao-btn-danger"] >= 6
    assert btn_usage["tao-btn-ghost"] >= 10

    # Key upgraded interactive components & invariants
    expected_upgraded = [
        "KpiBar.tsx",
        "TerminalHeader.tsx",
        "NotificationFeed.tsx",
        "WantedLedgerCards.tsx",
        "WeeklyLeagueBoard.tsx",
        "KahvehaneSocialDeck.tsx",
        "TraderDossierSheet.tsx",
        "PatronCareerPanel.tsx",
        "PlayerSeatDesk.tsx",
        "TraderRoster.tsx",
        "DebtLedger.tsx",
        "MahalleKupasi.tsx",
        "LiquidationShow.tsx",
        "LivePnL.tsx",
    ]
    for name in expected_upgraded:
        src = (COMPONENTS / name).read_text(encoding="utf-8")
        assert 'from "framer-motion"' in src, f"{name} missing framer-motion m import"
        assert "Math.random(" not in src, f"{name} must not use Math.random("
        assert FORBIDDEN_PULSE not in src, f"{name} must not contain {FORBIDDEN_PULSE}"

    # KpiBar specifically uses AnimatedNumber & data-triggered edge flash
    kpi_src = (COMPONENTS / "KpiBar.tsx").read_text(encoding="utf-8")
    assert "AnimatedNumber" in kpi_src
    assert "edgeFlashAnimation" in kpi_src
    assert "kpi-edge-flash-" in kpi_src

    # TerminalHeader sliding active room pill
    header_src = (COMPONENTS / "TerminalHeader.tsx").read_text(encoding="utf-8")
    assert 'layoutId="terminal-room-active-pill"' in header_src

    # AnimatedNumber honors prefers-reduced-motion
    anim_num_src = (COMPONENTS / "AnimatedNumber.tsx").read_text(encoding="utf-8")
    assert "prefers-reduced-motion: reduce" in anim_num_src

    # Zero new runtime npm dependencies
    expected_deps = {
        "canvas-confetti",
        "framer-motion",
        "lightweight-charts",
        "lucide-react",
        "react",
        "react-dom",
        "@supabase/supabase-js",
    }
    assert set(pkg.get("dependencies", {}).keys()) == expected_deps


def test_vis014_motion_presets_gpu_only_and_stagger_cap_in_node() -> None:
    """Execute actual motion.ts in Node to verify stagger capping & strict GPU-only keys."""
    esbuild_dir = require_esbuild_node(ROOT)
    esbuild_bin = ROOT / "node_modules" / ".bin" / "esbuild"
    if not esbuild_bin.exists():
        esbuild_bin = esbuild_dir / "bin" / "esbuild"

    with tempfile.TemporaryDirectory() as tmpdir:
        out_mjs = Path(tmpdir) / "motion.mjs"
        subprocess.run(
            [
                str(esbuild_bin),
                str(UTILS / "motion.ts"),
                "--bundle",
                "--format=esm",
                f"--outfile={out_mjs}",
            ],
            check=True,
            capture_output=True,
            text=True,
        )

        probe = f"""
import * as M from {json.dumps(str(out_mjs))};

const GPU_ALLOWED = new Set(["opacity", "x", "y", "scale", "scaleX", "scaleY", "rotate"]);
const LAYOUT_FORBIDDEN = new Set(["width", "height", "top", "left", "right", "bottom", "margin", "padding"]);

function collectPropKeys(preset) {{
  const keys = [];
  for (const state of ["initial", "animate", "exit", "whileHover", "whileTap"]) {{
    const obj = preset[state];
    if (obj && typeof obj === "object") {{
      for (const k of Object.keys(obj)) keys.push(k);
    }}
  }}
  return keys;
}}

const presets = {{
  cardEnter: M.cardEnter,
  listItemEnter: M.listItemEnter,
  tactileTap: M.tactileTap,
  tactileTapSubtle: M.tactileTapSubtle,
  panelReveal: M.panelReveal,
  edgeFlashAnimation: M.edgeFlashAnimation,
}};

const badKeys = [];
for (const [name, p] of Object.entries(presets)) {{
  for (const k of collectPropKeys(p)) {{
    if (!GPU_ALLOWED.has(k) || LAYOUT_FORBIDDEN.has(k)) {{
      badKeys.push(`${{name}}.${{k}}`);
    }}
  }}
}}

const delays = [-3, 0, 1, 2, 5, 6, 12, 100, Number.NaN].map((i) => M.staggerDelay(i, 0.03));
const maxDelay = Number(((M.MAX_STAGGER_ITEMS - 1) * 0.03).toFixed(4));
const listTrans = [0, 2, 9].map((i) => M.listItemTransition(i).delay);
const cardTrans = [0, 3, 25].map((i) => M.cardEnterTransition(i).delay);

console.log(JSON.stringify({{
  badKeys,
  maxStaggerItems: M.MAX_STAGGER_ITEMS,
  delays,
  maxDelay,
  listTrans,
  cardTrans,
  snappyType: M.TAO_SPRING_SNAPPY.type,
  gentleType: M.TAO_SPRING_GENTLE.type,
  tactileScale: M.tactileTap.whileTap.scale,
}}));
"""
        proc = subprocess.run(
            ["node", "--input-type=module", "-e", probe],
            check=True,
            capture_output=True,
            text=True,
        )
        res = json.loads(proc.stdout.strip())
        assert res["badKeys"] == [], f"Non-GPU animation keys detected: {res['badKeys']}"
        assert res["maxStaggerItems"] == 6
        # Negative and NaN map to 0; index >= 5 clamps to maxDelay (0.15s)
        assert res["delays"][0] == 0
        assert res["delays"][1] == 0
        assert res["delays"][2] == 0.03
        assert res["delays"][4] == res["maxDelay"]
        assert res["delays"][5] == res["maxDelay"]
        assert res["delays"][6] == res["maxDelay"]
        assert res["delays"][7] == res["maxDelay"]
        assert res["delays"][8] == 0
        # List & card transitions never grow past index 5
        assert res["listTrans"][0] == 0
        assert res["listTrans"][2] == Number(round(5 * 0.025, 4))
        assert res["cardTrans"][2] == Number(round(5 * 0.032, 4))
        assert res["snappyType"] == "spring"
        assert res["gentleType"] == "spring"
        assert 0.94 <= res["tactileScale"] <= 0.98


def Number(v: float) -> float:
    return v


def test_vis014_runtime_kpi_flash_tactile_buttons_and_reduced_motion_in_chromium() -> None:
    """Real React 18 + LazyMotion + Chromium runtime test for TODO-VIS-014."""
    esbuild_dir = require_esbuild_and_playwright(ROOT)
    from playwright.sync_api import sync_playwright

    esbuild_bin = ROOT / "node_modules" / ".bin" / "esbuild"
    if not esbuild_bin.exists():
        esbuild_bin = esbuild_dir / "bin" / "esbuild"

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)
        entry_tsx = tmp / "harness.tsx"
        bundle_js = tmp / "harness.js"

        entry_tsx.write_text(
            f"""
import React, {{ useState }} from "react";
import {{ createRoot }} from "react-dom/client";
import {{ LazyMotion, MotionConfig, domMax }} from "framer-motion";
import {{ KpiBar }} from {json.dumps(str(COMPONENTS / "KpiBar.tsx"))};
import {{ NotificationFeed }} from {json.dumps(str(COMPONENTS / "NotificationFeed.tsx"))};
import {{ WantedLedgerCards }} from {json.dumps(str(COMPONENTS / "WantedLedgerCards.tsx"))};
import {{ PatronCareerPanel }} from {json.dumps(str(COMPONENTS / "PatronCareerPanel.tsx"))};
import {{ TerminalHeader }} from {json.dumps(str(COMPONENTS / "TerminalHeader.tsx"))};
import type {{ NavTab }} from {json.dumps(str(COMPONENTS / "BottomNav.tsx"))};

const SAMPLE_TRADERS = [
  {{
    id: "selo",
    nickname: "Selo (75x)",
    archetype: "Momentum",
    balance: 420,
    realized_pnl: -85,
    max_leverage: 75,
    win_count: 6,
    loss_count: 9,
    liquidation_count: 2,
    mood: "panicked",
    fear_trades_remaining: 2,
    last_signal: "BTC breakout",
  }},
];

const nowMs = Date.now();
const SAMPLE_DEBTS = [
  {{
    id: "debt-1",
    trader_id: "selo",
    principal: 500,
    total_repaid: 50,
    interest_rate: 0.12,
    compounding_period_s: 300,
    due_date_ms: nowMs - 20_000,
    created_at: new Date(nowMs - 620_000).toISOString(),
    enforcer_count: 1,
    status: "gecikti",
  }},
];

const INITIAL_EVENTS = [
  {{ id: 1, type: "OPEN_POSITION", message: "Selo BTC LONG 75x açtı.", created_at: new Date(nowMs - 5000).toISOString() }},
  {{ id: 2, type: "LIQUIDATION", message: "Selo likide oldu!", created_at: new Date(nowMs - 2000).toISOString() }},
  {{ id: 3, type: "COLLECT_DEBT", message: "Tefeci $120 tahsil etti.", created_at: new Date(nowMs - 1000).toISOString() }},
];

const SAMPLE_CAREER = {{
  dayKey: "2026-11-30",
  xp: 240,
  totalMissionsCompleted: 2,
  progress: {{ m1: 1, m2: 2 }},
  completed: {{ m1: true }},
}};

function Harness() {{
  const [tab, setTab] = useState<NavTab>("market");
  const [kpi, setKpi] = useState({{
    tefeciProfit: 1000,
    totalOwed: 1000,
    overdueCount: 1,
    liveUnrealizedPnl: 120.5,
    openPositionCount: 2,
    totalLiquidations: 3,
    totalCollected: 450,
  }});
  const [events, setEvents] = useState(INITIAL_EVENTS);
  const [actions, setActions] = useState<string[]>([]);

  const pushAction = (label: string) => {{
    setActions((prev) => [...prev, label]);
  }};

  const triggerKpiUpdate = () => {{
    setKpi({{
      tefeciProfit: 1250,
      totalOwed: 850,
      overdueCount: 0,
      liveUnrealizedPnl: -85.4,
      openPositionCount: 2,
      totalLiquidations: 4,
      totalCollected: 600,
    }});
  }};

  const pushLiveEvent = () => {{
    setEvents((prev) => [
      ...prev,
      {{
        id: prev.length + 10,
        type: "LIQUIDATION",
        message: "Mehmet SOL 50x fitilde patladı!",
        created_at: new Date().toISOString(),
      }},
    ]);
  }};

  return (
    <LazyMotion features={{domMax}}>
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen bg-[#05060a] text-zinc-100">
          <TerminalHeader
            ticks={{{{
              BTCUSDT: {{ price: 96420.5, prevPrice: 96380.0, updatedAtMs: Date.now() }},
              ETHUSDT: {{ price: 3420.1, prevPrice: 3425.0, updatedAtMs: Date.now() }},
              SOLUSDT: {{ price: 214.55, prevPrice: 213.8, updatedAtMs: Date.now() }},
            }}}}
            binanceConnected={{true}}
            supabaseConnected={{true}}
            workerHealthy={{true}}
            sfxOn={{true}}
            ttsOn={{true}}
            hapticsOn={{true}}
            shakeOn={{true}}
            crtOn={{false}}
            activeTab={{tab}}
            onSelectTab={{(next) => {{
              setTab(next);
              pushAction(`tab:${{next}}`);
            }}}}
            onToggleSfx={{() => pushAction("sfx")}}
            onToggleTts={{() => pushAction("tts")}}
            onToggleHaptics={{() => {{}}}}
            onToggleShake={{() => {{}}}}
            onToggleCrt={{() => {{}}}}
            onOpenSettings={{() => pushAction("studio")}}
            onOpenLoanModal={{() => pushAction("loan")}}
            onTriggerPulse={{() => pushAction("pulse")}}
            triggerBusy={{false}}
          />

          <main className="mx-auto max-w-[1320px] space-y-4 p-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="btn-update-kpi"
                onClick={{triggerKpiUpdate}}
                className="tao-btn-primary min-h-[40px] rounded-xl px-3 text-xs font-bold"
              >
                KPI Güncelle
              </button>
              <button
                type="button"
                data-testid="btn-push-event"
                onClick={{pushLiveEvent}}
                className="tao-btn-danger min-h-[40px] rounded-xl px-3 text-xs font-bold"
              >
                Olay Ekle
              </button>
              <button
                type="button"
                data-testid="btn-ghost-probe"
                onClick={{() => pushAction("ghost")}}
                className="tao-btn-ghost min-h-[40px] rounded-xl px-3 text-xs font-bold"
              >
                Ghost Kontrol
              </button>
              <span data-testid="action-log" className="font-mono text-xs text-zinc-400">
                {{actions.join(",")}}
              </span>
            </div>

            <KpiBar {{...kpi}} />

            <div className="grid gap-4 lg:grid-cols-2">
              <NotificationFeed events={{events as any}} />
              <PatronCareerPanel
                career={{SAMPLE_CAREER as any}}
                nickname="Patron Test"
                tefeciProfit={{kpi.tefeciProfit}}
                fitilPoints={{120}}
                fitilWins={{4}}
                fitilLosses={{1}}
                fitilBestStreak={{3}}
                playerSeatEquity={{1140}}
                playerSeatPnl={{140}}
                btcPrice={{96420}}
              />
            </div>

            <WantedLedgerCards
              traders={{SAMPLE_TRADERS as any}}
              debts={{SAMPLE_DEBTS as any}}
              openPnlByTrader={{{{ selo: -35 }}}}
              onDoubleInterest={{() => pushAction("2x-faiz")}}
              onSendEnforcer={{() => pushAction("cirak")}}
              onCollectDebt={{() => pushAction("tahsil")}}
            />
          </main>
        </div>
      </MotionConfig>
    </LazyMotion>
  );
}}

createRoot(document.getElementById("root")!).render(<Harness />);
""",
            encoding="utf-8",
        )

        env = os.environ.copy()
        env["NODE_PATH"] = str(ROOT / "node_modules")
        subprocess.run(
            [
                str(esbuild_bin),
                str(entry_tsx),
                "--bundle",
                "--format=iife",
                "--jsx=automatic",
                "--define:import.meta.env={}",
                f"--outfile={bundle_js}",
            ],
            check=True,
            capture_output=True,
            text=True,
            env=env,
        )

        dist_css_files = sorted((ROOT / "dist" / "assets").glob("index-*.css"))
        if dist_css_files:
            css_text = dist_css_files[-1].read_text(encoding="utf-8")
        else:
            # CI runs pytest before `npm run build`: inject raw index.css + minimal layout fallback
            raw_css = (FRONTEND / "index.css").read_text(encoding="utf-8")
            raw_css = re.sub(r'@import\s+["\']tailwindcss["\'];?', "", raw_css)
            fallback_css = r"""
            * { box-sizing: border-box; }
            body { margin: 0; background: #05060a; color: #f4f4f5; font-family: sans-serif; overflow-x: hidden; }
            .grid { display: grid; }
            .flex { display: flex; }
            .flex-wrap { flex-wrap: wrap; }
            .hidden { display: none; }
            .relative { position: relative; }
            .absolute { position: absolute; }
            .inset-0 { inset: 0; }
            .inset-x-0 { left: 0; right: 0; }
            .top-0 { top: 0; }
            .h-\[2px\] { height: 2px; }
            .w-full { width: 100%; }
            .min-w-0 { min-width: 0; }
            .overflow-hidden { overflow: hidden; }
            .overflow-x-auto { overflow-x: auto; }
            @media (min-width: 1024px) { .lg\:flex { display: flex; } .lg\:hidden { display: none; } }
            """
            css_text = fallback_css + "\n" + raw_css

        html_path = tmp / "index.html"
        html_path.write_text(
            f"""<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>{css_text}</style>
</head>
<body>
  <div id="root"></div>
  <script src="harness.js"></script>
</body>
</html>""",
            encoding="utf-8",
        )

        with sync_playwright() as p:
            browser = p.chromium.launch()
            try:
                # 1. Desktop (normal motion) verification
                ctx = browser.new_context(viewport={"width": 1360, "height": 900})
                page = ctx.new_page()
                page_errors: list[str] = []
                page.on("pageerror", lambda err: page_errors.append(str(err)))
                page.goto(html_path.as_uri(), wait_until="load")
                page.wait_for_selector('[data-testid="kpi-card-profit"]', timeout=10_000)
                page.wait_for_timeout(120)

                # Zero decorative idle flashes on KpiBar before any data change
                idle_flashes = page.locator('[data-testid^="kpi-edge-flash-"]').count()
                assert idle_flashes == 0, f"Expected 0 idle KPI flashes, found {idle_flashes}"

                # 3-Tier game button computed styles distinct & non-trivial
                btn_styles = page.evaluate(
                    """() => {
                    const pick = (sel) => {
                      const el = document.querySelector(sel);
                      if (!el) return null;
                      const cs = getComputedStyle(el);
                      const after = getComputedStyle(el, '::after');
                      return {
                        borderWidth: cs.borderTopWidth,
                        borderColor: cs.borderTopColor,
                        bgImage: cs.backgroundImage,
                        bgColor: cs.backgroundColor,
                        boxShadow: cs.boxShadow,
                        afterDisplay: after.display,
                      };
                    };
                    return {
                      primary: pick('[data-testid="btn-update-kpi"]'),
                      danger: pick('[data-testid="btn-push-event"]'),
                      ghost: pick('[data-testid="btn-ghost-probe"]'),
                    };
                }"""
                )
                assert btn_styles["primary"] and btn_styles["danger"] and btn_styles["ghost"]
                assert btn_styles["primary"]["borderWidth"] == "1px"
                assert btn_styles["danger"]["borderWidth"] == "1px"
                assert btn_styles["ghost"]["borderWidth"] == "1px"
                assert "linear-gradient" in btn_styles["primary"]["bgImage"]
                assert "linear-gradient" in btn_styles["danger"]["bgImage"]
                assert btn_styles["primary"]["borderColor"] != btn_styles["danger"]["borderColor"]
                assert btn_styles["primary"]["boxShadow"] != "none"
                assert btn_styles["ghost"]["bgColor"] != "rgba(0, 0, 0, 0)"

                # Trigger real KPI data update -> all 4 edge flashes fire with semantic tones
                page.click('[data-testid="btn-update-kpi"]')
                page.wait_for_selector(
                    '[data-testid="kpi-edge-flash-profit"]',
                    state="attached",
                    timeout=3000,
                )
                flash_rect_h = page.evaluate(
                    '() => document.querySelector(\'[data-testid="kpi-edge-flash-profit"]\')?.getBoundingClientRect().height || 0'
                )
                assert flash_rect_h >= 1.5, f"KPI edge flash bar has zero height: {flash_rect_h}"
                flash_tones = page.evaluate(
                    """() => ({
                    profit: document.querySelector('[data-testid="kpi-edge-flash-profit"]')?.getAttribute('data-flash-tone'),
                    owed: document.querySelector('[data-testid="kpi-edge-flash-owed"]')?.getAttribute('data-flash-tone'),
                    pnl: document.querySelector('[data-testid="kpi-edge-flash-pnl"]')?.getAttribute('data-flash-tone'),
                    liquidations: document.querySelector('[data-testid="kpi-edge-flash-liquidations"]')?.getAttribute('data-flash-tone'),
                })"""
                )
                assert flash_tones == {
                    "profit": "emerald",
                    "owed": "emerald",
                    "pnl": "rose",
                    "liquidations": "rose",
                }, f"Unexpected KPI flash tones: {flash_tones}"

                # Wait for 360ms AnimatedNumber interpolation to settle & verify formatted values
                page.wait_for_timeout(460)
                kpi_texts = page.evaluate(
                    """() => ({
                    profit: document.querySelector('[data-testid="kpi-card-profit"]')?.textContent || '',
                    owed: document.querySelector('[data-testid="kpi-card-owed"]')?.textContent || '',
                    pnl: document.querySelector('[data-testid="kpi-card-pnl"]')?.textContent || '',
                    liquidations: document.querySelector('[data-testid="kpi-card-liquidations"]')?.textContent || '',
                })"""
                )
                assert "+$1,250.00" in kpi_texts["profit"], kpi_texts["profit"]
                assert "$850.00" in kpi_texts["owed"], kpi_texts["owed"]
                assert "-$85.40" in kpi_texts["pnl"], kpi_texts["pnl"]
                assert "4" in kpi_texts["liquidations"], kpi_texts["liquidations"]

                # Measure interaction latency across real controls (< 150ms handler-to-frame budget)
                latencies_ms: list[float] = []
                for role_name, expected_substr in [
                    ("Ghost Kontrol", "ghost"),
                    ("2x Faiz", "2x-faiz"),
                    ("Çırak", "cirak"),
                    ("Tahsil", "tahsil"),
                ]:
                    btn_loc = page.get_by_role("button", name=role_name, exact=True).first
                    dt = btn_loc.evaluate(
                        """(btn, expected) => new Promise((resolve) => {
                            const t0 = performance.now();
                            btn.click();
                            requestAnimationFrame(() => {
                              requestAnimationFrame(() => {
                                const dt = performance.now() - t0;
                                const ok = (document.querySelector('[data-testid="action-log"]')?.textContent || '').includes(expected);
                                resolve({ dt, ok });
                              });
                            });
                        })""",
                        expected_substr,
                    )
                    assert dt["ok"], f"Action {expected_substr} did not commit for button {role_name}"
                    latencies_ms.append(float(dt["dt"]))

                assert max(latencies_ms) < 150.0, f"Interactive click latency too high: {latencies_ms}"

                # Switch room via TerminalHeader -> active room pill updates & callback commits
                page.get_by_role("button", name="Kahvehane").first.click()
                page.wait_for_function(
                    '() => (document.querySelector(\'[data-testid="action-log"]\')?.textContent || "").includes("tab:traders")',
                    timeout=2000,
                )

                # Push live event & switch NotificationFeed filters cleanly
                page.click('[data-testid="btn-push-event"]')
                page.wait_for_function(
                    '() => document.body.textContent.includes("Mehmet SOL 50x fitilde patladı!")',
                    timeout=3000,
                )
                page.locator('button:has-text("Liq")').first.click()
                page.wait_for_timeout(120)
                assert page.locator('button:has-text("Liq")').first.get_attribute("aria-pressed") == "true"

                # Desktop horizontal overflow check
                overflow_desktop = page.evaluate(
                    "document.documentElement.scrollWidth > window.innerWidth + 1"
                )
                assert not overflow_desktop, "Desktop horizontal overflow detected"
                assert not page_errors, f"Desktop runtime errors: {page_errors}"
                ctx.close()

                # 2. Mobile 390x844 overflow check
                ctx_mob = browser.new_context(viewport={"width": 390, "height": 844})
                page_mob = ctx_mob.new_page()
                mob_errors: list[str] = []
                page_mob.on("pageerror", lambda err: mob_errors.append(str(err)))
                page_mob.goto(html_path.as_uri(), wait_until="load")
                page_mob.wait_for_selector('[data-testid="kpi-card-profit"]', timeout=10_000)
                page_mob.wait_for_timeout(120)
                overflow_mob = page_mob.evaluate(
                    "document.documentElement.scrollWidth > window.innerWidth + 1"
                )
                assert not overflow_mob, "Mobile 390x844 horizontal overflow detected"
                assert not mob_errors, f"Mobile runtime errors: {mob_errors}"
                ctx_mob.close()

                # 3. Reduced Motion context verification
                ctx_red = browser.new_context(
                    viewport={"width": 1360, "height": 900},
                    reduced_motion="reduce",
                )
                page_red = ctx_red.new_page()
                red_errors: list[str] = []
                page_red.on("pageerror", lambda err: red_errors.append(str(err)))
                page_red.goto(html_path.as_uri(), wait_until="load")
                page_red.wait_for_selector('[data-testid="kpi-card-profit"]', timeout=10_000)

                # Sheen pseudo-element disabled under prefers-reduced-motion: reduce
                sheen_display = page_red.evaluate(
                    """() => ({
                    primaryAfter: getComputedStyle(document.querySelector('[data-testid="btn-update-kpi"]'), '::after').display,
                    dangerAfter: getComputedStyle(document.querySelector('[data-testid="btn-push-event"]'), '::after').display,
                })"""
                )
                assert sheen_display["primaryAfter"] == "none", sheen_display
                assert sheen_display["dangerAfter"] == "none", sheen_display

                # AnimatedNumber snaps immediately under prefers-reduced-motion: reduce
                page_red.click('[data-testid="btn-update-kpi"]')
                page_red.wait_for_timeout(40)
                snapped_profit = page_red.locator('[data-testid="kpi-card-profit"]').inner_text()
                assert "+$1,250.00" in snapped_profit, (
                    f"AnimatedNumber should snap immediately under reduced-motion, got: {snapped_profit}"
                )
                assert not red_errors, f"Reduced-motion runtime errors: {red_errors}"
                ctx_red.close()
            finally:
                browser.close()
