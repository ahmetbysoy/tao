"""Sprint 3 · TODO-VIS-019 Regression Suite (Static + Deterministic Math + Real Chromium E2E).

Covers:
1. `debtInterestFlow.ts` — bileşik faiz akış GÖRSELLEŞTİRMESİ (sunum katmanı):
   - Kendi faiz matematiğini YAZMAZ; tüm sayılar `debtEndurance.ts::computeDebtEndurance`
     (`src/backend/tur2_engine.py` aynası) tarafından üretilen gerçek snapshot'tan gelir.
   - `computeDebtInterestFlow` akış süresini GERÇEK burn rate / baskı / gecikmeden türetir:
     interest_rate iki katına çıkınca burn iki katına çıkar ve akış hızlanır; gecikmiş borç
     daha hızlı akar; borç sıfırsa akış hiç yoktur (`idle`, duration 0).
2. `DebtNetworkGraph.tsx` canlı bileşik faiz akışı:
   - SVG `stroke-dashoffset` animasyonu + Tefeci kasasına akan parçacık; süreler sabit
     kodlanmamış (eski `1.6s`/`2.8s` yok), gerçek burn rate'ten gelir.
   - `prefers-reduced-motion: reduce` altında `<animate>` hiç render edilmez (statik akış).
   - Seçili düğüm için gerçek baskı kartı (`debt-pressure-card`) — sıfır sahte faiz.
3. `PatronCareerPanel.tsx` rütbe terfi sinematiği:
   - `prevRankIdRef` ile YALNIZCA gerçek rütbe değişiminde tetiklenen, 2.6sn sonra otomatik
     kapanan ve elle kapatılabilen mühürlü "RÜTBE TERFİ" rozeti (sıfır sahte XP).
   - PNG indirmesinden önce mini mühürlü karne önizlemesi (indirmeyle aynı gerçek veriler).
   - Mobil 390×844'te yatay taşma yok.
"""

from __future__ import annotations

import functools
import http.server
import json
import os
import re
import shutil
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
PUBLIC = ROOT / "public"


def _strip_comments(src: str) -> str:
    src = re.sub(r"/\*[\s\S]*?\*/", "", src)
    src = re.sub(r"//.*", "", src)
    return src


_TAILWIND_CSS_CACHE = Path(tempfile.gettempdir()) / "vis019_tailwind.css"


def _ensure_tailwind_css() -> Path | None:
    """Real compiled Tailwind CSS for layout assertions (a CSS-less harness proves nothing about overflow).

    Preference order: cached build → fresh `dist` build → one-off Tailwind CLI compile.
    Returns None (and the layout assertions self-skip) only when no CSS can be produced.
    """
    if _TAILWIND_CSS_CACHE.exists() and _TAILWIND_CSS_CACHE.stat().st_size > 20_000:
        return _TAILWIND_CSS_CACHE
    dist_assets = ROOT / "dist" / "assets"
    if dist_assets.is_dir():
        built = sorted(dist_assets.glob("index-*.css"))
        if built:
            shutil.copy(built[-1], _TAILWIND_CSS_CACHE)
            return _TAILWIND_CSS_CACHE
    try:
        subprocess.run(
            [
                "npx",
                "--yes",
                "@tailwindcss/cli@^4.3.5",
                "-i",
                "src/frontend/index.css",
                "-o",
                str(_TAILWIND_CSS_CACHE),
                "--minify",
            ],
            cwd=str(ROOT),
            check=True,
            capture_output=True,
            text=True,
            timeout=180,
        )
    except Exception:  # pragma: no cover - offline fallback
        return None
    return _TAILWIND_CSS_CACHE if _TAILWIND_CSS_CACHE.exists() else None

_TR_FOLD = str.maketrans(
    {"İ": "i", "I": "i", "ı": "i", "Ş": "s", "ş": "s", "Ğ": "g", "ğ": "g",
     "Ü": "u", "ü": "u", "Ö": "o", "ö": "o", "Ç": "c", "ç": "c"}
)


def _flat(text: str) -> str:
    """Case/ accent-insensitive compare (browser `text-transform: uppercase` mangles Turkish dotted I)."""
    return " ".join(text.translate(_TR_FOLD).casefold().split())


def test_vis019_static_contracts_real_engine_reuse_and_reduced_motion():
    flow_src = _strip_comments((UTILS / "debtInterestFlow.ts").read_text(encoding="utf-8"))
    graph_src = _strip_comments((COMPONENTS / "DebtNetworkGraph.tsx").read_text(encoding="utf-8"))
    panel_src = _strip_comments((COMPONENTS / "PatronCareerPanel.tsx").read_text(encoding="utf-8"))
    engine_src = _strip_comments((UTILS / "debtEndurance.ts").read_text(encoding="utf-8"))
    app_src = _strip_comments(read_app_shell())

    # 1. Flow util is presentation-only: it consumes the snapshot, it never recomputes interest.
    assert "Math.random(" not in flow_src
    for forbidden in ("interest_rate", "compounding_period_s", "Math.pow(", "total_repaid"):
        assert forbidden not in flow_src, (
            f"debtInterestFlow.ts must stay a pure visual mapper, found raw debt math token: {forbidden}"
        )
    for tok in (
        "export type DebtFlowTier",
        "export function computeDebtInterestFlow",
        "export function dashPatternPeriod",
        "burnRatePerMin",
        "burnPctPerMin",
        "dashDurationSec",
        "pulseDurationSec",
        "dashPattern",
        "idle",
        "overdue",
    ):
        assert tok in flow_src, f"debtInterestFlow.ts missing VIS-019 token: {tok}"

    # 2. The authoritative engine is untouched and still exports the real burn-rate math.
    for tok in ("export function computeDebtEndurance", "burnRatePerMin", "formatDurationCompact"):
        assert tok in engine_src, f"debtEndurance.ts lost required real-engine token: {tok}"

    # 3. Graph reuses the engine + drives the flow strictly from it.
    assert "computeDebtEndurance(" in graph_src, (
        "DebtNetworkGraph must reuse the real debtEndurance engine instead of recomputing interest"
    )
    assert "computeDebtInterestFlow(" in graph_src
    assert "Math.pow(" not in graph_src, "DebtNetworkGraph must not re-implement compounding math"
    assert "Math.random(" not in graph_src
    assert "1.6s" not in graph_src and "2.8s" not in graph_src, (
        "debt flow durations must be derived from the real burn rate, never hardcoded"
    )
    for tok in (
        'attributeName="stroke-dashoffset"',
        "strokeDasharray={hasDebt ? flow.dashPattern",
        "!reducedMotion &&",
        "useReducedMotion",
        'data-testid={`debt-flow-edge-',
        'data-testid="debt-pressure-card"',
        'data-testid="debt-pressure-meter"',
        'data-testid="debt-network-svg"',
        "data-flow-reduced-motion",
        "data-flow-duration",
        "data-flow-burn-rate",
        "formatDurationCompact(",
        "getEnduranceBadgeStyle(",
        "data-node-owed",
    ):
        assert tok in graph_src, f"DebtNetworkGraph.tsx missing VIS-019 token: {tok}"

    # 4. Career panel promotion ritual contracts
    assert "Math.random(" not in panel_src
    assert "export const PATRON_PROMOTION_BADGE_MS = 2600" in panel_src, (
        "Promotion badge lifetime must be the specified 2.6s constant"
    )
    for tok in (
        "prevRankIdRef",
        "resolvePatronRank(career.xp)",
        "PATRON_RANKS.find",
        'data-testid="patron-promotion-badge"',
        'data-testid="patron-promotion-close"',
        'data-testid="patron-promotion-countdown"',
        'data-testid="patron-report-preview"',
        'data-testid="patron-report-preview-btn"',
        "data-promotion-from",
        "data-promotion-to",
        "data-preview-xp",
        "AnimatePresence",
        "useReducedMotion",
    ):
        assert tok in panel_src, f"PatronCareerPanel.tsx missing VIS-019 token: {tok}"
    # XP must come from real career state only (no fabricated rewards in the panel)
    assert "career.xp" in panel_src
    assert "xp++" not in panel_src and "xp +=" not in panel_src

    # 4b. Bakım düzeltmeleri (reviewer notları): varsayılan faiz uydurulmaz + sadece terfi kutlanır
    assert "?? 0.08" not in graph_src and "?? 300)" not in graph_src, (
        "DebtNetworkGraph must not fabricate default interest parameters"
    )
    assert "rateUsable" in graph_src
    assert "nextIndex <= previousIndex" in panel_src, (
        "Promotion badge must be suppressed on a real rank downgrade"
    )

    # 5. Both surfaces stay lazy-split so the main entry bundle is untouched
    assert "PatronCareerPanel" in app_src and "DebtNetworkGraph" in app_src
    assert re.search(r"const DebtNetworkGraph = React\.lazy\(", app_src) is not None
    assert re.search(r"const PatronCareerPanel = React\.lazy\(", app_src) is not None


def test_vis019_deterministic_interest_flow_from_real_engine():
    """Compile the REAL engine + flow mapper and prove flow speed follows real compound interest."""
    esbuild_bin = str(require_esbuild_and_playwright(ROOT))

    script_ts = f"""
import {{ computeDebtEndurance }} from {json.dumps(str(UTILS / "debtEndurance.ts"))};
import {{
  computeDebtInterestFlow,
  dashPatternPeriod,
}} from {json.dumps(str(UTILS / "debtInterestFlow.ts"))};

const now = 1_760_000_000_000;

const debt = (over: Record<string, any>) => ({{
  principal: 900,
  totalRepaid: 100,
  interestRate: 0.08,
  compoundingPeriodS: 300,
  createdAtMs: now - 20 * 60_000,
  dueDateMs: now + 10 * 60_000,
  nowMs: now,
  traderEquity: 400,
  enforcerCount: 0,
  status: "aktif",
  ...over,
}});

const snap = (over: Record<string, any>) => computeDebtEndurance(debt(over));

const base = snap({{}});
const doubled = snap({{ interestRate: 0.16 }});
const overdue = snap({{ dueDateMs: now - 10 * 60_000, status: "gecikti" }});
const settled = snap({{ totalRepaid: 900 }});
const tinyRate = snap({{ interestRate: 0.01 }});
const highPressure = snap({{ traderEquity: 120, enforcerCount: 2, dueDateMs: now - 60_000, status: "gecikti" }});

const manualBurn = Number(((900 - 100) * (0.08 / (300 / 60))).toFixed(4));

const flowOf = (s: any) => computeDebtInterestFlow(s);

const out = {{
  manualBurn,
  base: {{ ...flowOf(base), enduranceBurn: base.burnRatePerMin, pressure: base.pressurePct }},
  doubled: {{ ...flowOf(doubled), enduranceBurn: doubled.burnRatePerMin }},
  overdue: {{ ...flowOf(overdue), enduranceBurn: overdue.burnRatePerMin }},
  settled: flowOf(settled),
  tinyRate: flowOf(tinyRate),
  highPressure: flowOf(highPressure),
  repeat: flowOf(base),
  dashPeriodOverdue: dashPatternPeriod(flowOf(overdue).dashPattern),
  dashPeriodBase: dashPatternPeriod(flowOf(base).dashPattern),
  dashPeriodIdle: dashPatternPeriod(flowOf(settled).dashPattern),
}};

console.log(JSON.stringify(out));
"""

    with tempfile.TemporaryDirectory(prefix="vis019_math_") as tmp:
        tmp_path = Path(tmp)
        entry = tmp_path / "check.ts"
        out_js = tmp_path / "check.mjs"
        entry.write_text(script_ts, encoding="utf-8")
        env = {**os.environ, "NODE_PATH": str(ROOT / "node_modules")}
        subprocess.run(
            [
                esbuild_bin,
                str(entry),
                "--bundle",
                "--format=esm",
                "--platform=node",
                "--define:import.meta.env={}",
                f"--outfile={out_js}",
            ],
            check=True,
            cwd=str(ROOT),
            env=env,
            capture_output=True,
            text=True,
        )
        proc = subprocess.run(
            ["node", str(out_js)], check=True, cwd=str(ROOT), capture_output=True, text=True
        )
        data = json.loads(proc.stdout.strip())

    # Real engine math is the single source of truth for the burn rate
    assert data["manualBurn"] == data["base"]["enduranceBurn"], (
        f"Flow must expose the engine burn rate verbatim: {data['base']['enduranceBurn']} vs {data['manualBurn']}"
    )
    assert data["base"]["burnRatePerMin"] == data["base"]["enduranceBurn"]
    assert data["doubled"]["burnRatePerMin"] == round_burn(data["base"]["burnRatePerMin"] * 2)

    # Doubling the REAL interest rate visibly accelerates the flow (shorter animation)
    assert data["doubled"]["dashDurationSec"] < data["base"]["dashDurationSec"], (
        f"Doubled interest must speed the flow: {data['base']['dashDurationSec']} -> {data['doubled']['dashDurationSec']}"
    )
    assert data["doubled"]["intensity01"] > data["base"]["intensity01"]
    assert data["tinyRate"]["dashDurationSec"] > data["base"]["dashDurationSec"], (
        "A tiny 1%/period rate must flow slower than the 8%/period one"
    )

    # Overdue debt flows fastest and is flagged for the red seal
    assert data["overdue"]["tier"] == "overdue"
    assert data["overdue"]["isOverdue"] is True
    assert data["overdue"]["dashDurationSec"] < data["base"]["dashDurationSec"]
    assert data["base"]["tier"] in ("slow", "warm", "hot")
    assert data["highPressure"]["tier"] == "overdue"
    assert data["highPressure"]["pressurePct"] > data["base"]["pressurePct"]

    # A settled / debt-free node has ZERO flow — no fake interest ever rendered
    assert data["settled"]["tier"] == "idle"
    assert data["settled"]["dashDurationSec"] == 0
    assert data["settled"]["pulseDurationSec"] == 0
    assert data["settled"]["intensity01"] == 0
    assert data["settled"]["label"].startswith("Akış yok")
    assert data["dashPeriodIdle"] == 0

    # Dash patterns are real periods (dash + gap) and are length-driven by tier
    assert data["dashPeriodBase"] > 0 and data["dashPeriodOverdue"] > 0

    # Strict determinism: identical snapshot → identical flow payload
    for key in ("tier", "dashDurationSec", "pulseDurationSec", "dashPattern", "intensity01", "label"):
        assert data["repeat"][key] == data["base"][key], f"Flow must be deterministic on {key}"


def round_burn(value: float) -> float:
    return round(float(value), 4)


def test_vis019_chromium_e2e_debt_flow_pressure_card_and_promotion_ritual():
    """Real Chromium E2E across ODA 04 drawer 2 (debt network) & drawer 3 (career panel)."""
    esbuild_bin = str(require_esbuild_and_playwright(ROOT))
    from playwright.sync_api import sync_playwright

    harness_tsx = f"""
import React, {{ useState }} from "react";
import {{ createRoot }} from "react-dom/client";
import {{ LazyMotion, MotionConfig, domMax }} from "framer-motion";
import {{ DebtNetworkGraph }} from {json.dumps(str(COMPONENTS / "DebtNetworkGraph.tsx"))};
import {{ PatronCareerPanel }} from {json.dumps(str(COMPONENTS / "PatronCareerPanel.tsx"))};

const NOW = Date.now();

const TRADERS: any[] = [
  {{
    id: "selo", nickname: "Selo Roket", archetype: "75x Momentum", balance: 410,
    initial_balance: 1000, realized_pnl: -380, mood: "panicked", fear_trades_remaining: 0,
    max_leverage: 75, win_count: 2, loss_count: 7, liquidation_count: 3, last_signal: "FOMO",
  }},
  {{
    id: "mehmet", nickname: "Fitilci Mehmet", archetype: "Fitil Avcısı", balance: 1180,
    initial_balance: 1000, realized_pnl: 180, mood: "focused", fear_trades_remaining: 0,
    max_leverage: 25, win_count: 6, loss_count: 3, liquidation_count: 0, last_signal: "WICK",
  }},
  {{
    id: "nuri", nickname: "Fonlama Nuri", archetype: "Fonlama Avı", balance: 1320,
    initial_balance: 1000, realized_pnl: 320, mood: "focused", fear_trades_remaining: 0,
    max_leverage: 20, win_count: 8, loss_count: 2, liquidation_count: 0, last_signal: "FUNDING",
  }},
  {{
    id: "kemal", nickname: "Eksik Faiz Kemal", archetype: "Belirsiz", balance: 700,
    initial_balance: 1000, realized_pnl: -300, mood: "focused", fear_trades_remaining: 0,
    max_leverage: 30, win_count: 4, loss_count: 5, liquidation_count: 1, last_signal: "NONE",
  }},
];

const DEBTS: any[] = [
  {{
    id: "debt-selo-1",
    trader_id: "selo",
    principal: 900,
    initial_principal: 700,
    interest_rate: 0.24,
    compounding_period_s: 300,
    due_date_ms: NOW - 10 * 60_000,
    status: "gecikti",
    total_repaid: 100,
    enforcer_count: 2,
    created_at: new Date(NOW - 20 * 60_000).toISOString(),
  }},
  {{
    id: "debt-kemal-broken",
    trader_id: "kemal",
    principal: 500,
    initial_principal: 500,
    interest_rate: null,
    compounding_period_s: null,
    due_date_ms: NOW + 20 * 60_000,
    status: "aktif",
    total_repaid: 0,
    enforcer_count: 0,
    created_at: new Date(NOW - 3 * 60_000).toISOString(),
  }},
  {{
    id: "debt-mehmet-1",
    trader_id: "mehmet",
    principal: 300,
    initial_principal: 300,
    interest_rate: 0.02,
    compounding_period_s: 300,
    due_date_ms: NOW + 30 * 60_000,
    status: "aktif",
    total_repaid: 0,
    enforcer_count: 0,
    created_at: new Date(NOW - 5 * 60_000).toISOString(),
  }},
];

function Harness() {{
  const [xp, setXp] = useState(0);
  const career = {{
    xp,
    dayKey: new Date().toISOString().slice(0, 10),
    progress: {{ collect_debt: xp > 0 ? 1 : 0 }},
    completed: {{ collect_debt: xp > 0 }},
    totalCollections: 3,
    totalMissionsCompleted: xp > 0 ? 2 : 0,
  }};

  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={{domMax}}>
        <div className="min-h-screen bg-zinc-950 p-3 text-white space-y-3">
          <div className="flex gap-2">
            <button data-testid="career-bump-420" onClick={{() => setXp(420)}}>420</button>
            <button data-testid="career-bump-900" onClick={{() => setXp(900)}}>900</button>
            <button data-testid="career-reset" onClick={{() => setXp(0)}}>0</button>
          </div>

          <DebtNetworkGraph
            traders={{TRADERS}}
            debts={{DEBTS}}
            openPnlByTrader={{{{ selo: -95, mehmet: 42, nuri: 18, kemal: -20 }}}}
            tefeciProfit={{420}}
            shockwaveKey={{0}}
            onDoubleInterest={{() => {{}}}}
            onSendEnforcer={{() => {{}}}}
            onCollectDebt={{() => {{}}}}
          />

          <PatronCareerPanel
            career={{career as any}}
            nickname="Kadikoylu"
            tefeciProfit={{420}}
            fitilPoints={{180}}
            fitilWins={{3}}
            fitilLosses={{2}}
            fitilBestStreak={{2}}
            playerSeatEquity={{1240}}
            playerSeatPnl={{64}}
            btcPrice={{61000}}
          />
        </div>
      </LazyMotion>
    </MotionConfig>
  );
}}

createRoot(document.getElementById("root")!).render(<Harness />);
"""

    with tempfile.TemporaryDirectory(prefix="vis019_e2e_") as tmp:
        tmp_path = Path(tmp)
        entry_tsx = tmp_path / "harness.tsx"
        bundle_js = tmp_path / "bundle.js"
        entry_tsx.write_text(harness_tsx, encoding="utf-8")

        shutil.copytree(PUBLIC / "avatars", tmp_path / "avatars")
        shutil.copytree(PUBLIC / "audio", tmp_path / "audio")
        for extra in ("images", "ui", "scenes", "zones"):
            if (PUBLIC / extra).exists():
                shutil.copytree(PUBLIC / extra, tmp_path / extra)

        css_path = _ensure_tailwind_css()
        has_real_css = False
        if css_path is not None:
            shutil.copy(css_path, tmp_path / "app.css")
            has_real_css = True

        html = """<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <link rel="icon" href="data:," />
  <title>VIS-019 Harness</title>
  %s
  <style>
    html, body { margin: 0; }
    body { background: #09090b; color: #fff; font-family: system-ui, sans-serif; }
    img { max-width: 72px; max-height: 72px; }
  </style>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="/bundle.js"></script>
</body>
</html>
""" % ('<link rel="stylesheet" href="/app.css" />' if has_real_css else "")
        (tmp_path / "index.html").write_text(html, encoding="utf-8")

        env = {**os.environ, "NODE_PATH": str(ROOT / "node_modules")}
        subprocess.run(
            [
                esbuild_bin,
                str(entry_tsx),
                "--bundle",
                "--format=esm",
                "--platform=browser",
                "--jsx=automatic",
                "--define:import.meta.env={}",
                f"--outfile={bundle_js}",
            ],
            check=True,
            cwd=str(ROOT),
            env=env,
            capture_output=True,
            text=True,
        )

        handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(tmp_path))

        class QuietServer(socketserver.TCPServer):
            allow_reuse_address = True

            def handle_error(self, request, client_address):  # pragma: no cover
                pass

        server = QuietServer(("127.0.0.1", 0), handler)
        port = server.server_address[1]
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()

        console_errors: list[str] = []
        page_errors: list[str] = []

        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(headless=True)
                try:
                    context = browser.new_context(viewport={"width": 1280, "height": 1000})
                    page = context.new_page()
                    page.on(
                        "console",
                        lambda msg: console_errors.append(msg.text)
                        if msg.type == "error" and "play()" not in msg.text
                        else None,
                    )
                    page.on("pageerror", lambda err: page_errors.append(str(err)))
                    page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
                    page.wait_for_selector('[data-testid="debt-network-svg"]', timeout=10_000)
                    page.wait_for_timeout(250)

                    # --- 1. Real overdue debt drives a fast red flow towards the Tefeci hub ---
                    selo_edge = page.evaluate(
                        """() => {
                            const el = document.querySelector('[data-testid="debt-flow-edge-selo"]');
                            if (!el) return null;
                            return {
                                active: el.getAttribute('data-flow-active'),
                                tier: el.getAttribute('data-flow-tier'),
                                duration: parseFloat(el.getAttribute('data-flow-duration') || '0'),
                                burn: parseFloat(el.getAttribute('data-flow-burn-rate') || '0'),
                                dash: el.getAttribute('stroke-dasharray'),
                                stroke: el.getAttribute('stroke'),
                                animateCount: el.querySelectorAll('animate').length,
                                animateDur: el.querySelector('animate')?.getAttribute('dur') || '',
                            };
                        }"""
                    )
                    assert selo_edge is not None
                    assert selo_edge["active"] == "true", selo_edge
                    assert selo_edge["tier"] == "overdue", selo_edge
                    assert 0 < selo_edge["duration"] < 2.4, selo_edge
                    assert selo_edge["burn"] == 38.4, selo_edge  # 800 owed * (0.24 / 5 min) = 38.4 USDT/dk
                    assert selo_edge["stroke"] == "#ef4444", selo_edge
                    assert selo_edge["dash"] == "9 6", selo_edge
                    assert selo_edge["animateCount"] == 1, "Motion allowed: dash flow must animate"
                    assert selo_edge["animateDur"] == f"{selo_edge['duration']}s", selo_edge

                    # --- 2. Cheap active debt flows far slower (real burn-rate ordering) ---
                    mehmet_edge = page.evaluate(
                        """() => {
                            const el = document.querySelector('[data-testid="debt-flow-edge-mehmet"]');
                            return el ? {
                                duration: parseFloat(el.getAttribute('data-flow-duration') || '0'),
                                burn: parseFloat(el.getAttribute('data-flow-burn-rate') || '0'),
                                tier: el.getAttribute('data-flow-tier'),
                            } : null;
                        }"""
                    )
                    assert mehmet_edge is not None
                    assert mehmet_edge["burn"] == 1.2, mehmet_edge  # 300 * (0.02 / 5) = 1.2
                    assert mehmet_edge["duration"] > selo_edge["duration"], (
                        f"Lower real interest must flow slower: {mehmet_edge} vs {selo_edge}"
                    )

                    # --- 3. Debt-free node renders NO flow at all ---
                    nuri_edge = page.evaluate(
                        """() => {
                            const el = document.querySelector('[data-testid="debt-flow-edge-nuri"]');
                            return el ? {
                                active: el.getAttribute('data-flow-active'),
                                tier: el.getAttribute('data-flow-tier'),
                                dash: el.getAttribute('stroke-dasharray'),
                                animateCount: el.querySelectorAll('animate').length,
                            } : null;
                        }"""
                    )
                    assert nuri_edge is not None
                    assert nuri_edge["active"] == "false"
                    assert nuri_edge["tier"] == "idle"
                    assert nuri_edge["dash"] is None
                    assert nuri_edge["animateCount"] == 0

                    # --- 4. Selected-node pressure card mirrors the real engine numbers ---
                    card = page.evaluate(
                        """() => {
                            const el = document.querySelector('[data-testid="debt-pressure-card"]');
                            if (!el) return null;
                            return {
                                burn: parseFloat(el.getAttribute('data-burn-rate') || '0'),
                                pressure: parseInt(el.getAttribute('data-pressure-pct') || '0', 10),
                                badge: el.getAttribute('data-endurance-badge'),
                                overdue: el.getAttribute('data-overdue'),
                                tier: el.getAttribute('data-flow-tier'),
                                text: el.innerText,
                            };
                        }"""
                    )
                    assert card is not None, "Pressure card must render for the selected node"
                    assert card["burn"] == 38.4, card
                    assert card["overdue"] == "true"
                    assert card["badge"] == "KRİTİK GECİKME", card
                    assert card["pressure"] >= 60, card
                    assert "$38.40/dk" in card["text"], card["text"]
                    assert "selo roket" in _flat(card["text"]), card["text"]

                    # Selecting the debt-free node switches the card to the honest empty state
                    page.click('[data-testid="debt-node-nuri"]')
                    page.wait_for_timeout(160)
                    clean_card = page.evaluate(
                        """() => {
                            const el = document.querySelector('[data-testid="debt-pressure-card"]');
                            return el ? {
                                tier: el.getAttribute('data-flow-tier'),
                                badge: el.getAttribute('data-endurance-badge'),
                                text: el.innerText,
                            } : null;
                        }"""
                    )
                    assert clean_card is not None
                    assert clean_card["tier"] == "idle"
                    assert clean_card["badge"] == "BORÇSUZ"
                    assert "temiz sicil" in _flat(clean_card["text"])
                    assert "sahte veri uretilmez" in _flat(clean_card["text"])

                    # --- 5. Career panel: no badge on mount, only on a REAL rank change ---
                    assert page.query_selector('[data-testid="patron-promotion-badge"]') is None, (
                        "Promotion badge must never fire on first mount (zero fake promotion)"
                    )
                    page.click('[data-testid="career-bump-420"]')
                    page.wait_for_selector('[data-testid="patron-promotion-badge"]', timeout=5_000)
                    promo = page.evaluate(
                        """() => {
                            const el = document.querySelector('[data-testid="patron-promotion-badge"]');
                            return {
                                from: el.getAttribute('data-promotion-from'),
                                to: el.getAttribute('data-promotion-to'),
                                dismissMs: el.getAttribute('data-dismiss-ms'),
                                reduced: el.getAttribute('data-reduced-motion'),
                                text: el.innerText,
                            };
                        }"""
                    )
                    assert promo["from"] == "cirak", promo
                    assert promo["to"] == "kasa_sorumlusu", promo
                    assert promo["dismissMs"] == "2600", promo
                    assert promo["reduced"] == "false", promo
                    assert "rutbe terfi" in _flat(promo["text"])
                    assert "kasa sorumlusu" in _flat(promo["text"])
                    assert "420 XP" in promo["text"]

                    # It is a ritual, not a flash: still visible half-way through its 2.6s life
                    page.wait_for_timeout(1_200)
                    assert page.query_selector('[data-testid="patron-promotion-badge"]') is not None, (
                        "Promotion badge must stay on screen for its full 2.6s window"
                    )
                    # Auto-dismiss once the 2600ms life (plus the exit tween) elapses
                    page.wait_for_selector(
                        '[data-testid="patron-promotion-badge"]', state="detached", timeout=5_000
                    )

                    # Manual dismissal also works
                    page.click('[data-testid="career-bump-900"]')
                    page.wait_for_selector('[data-testid="patron-promotion-badge"]', timeout=5_000)
                    page.click('[data-testid="patron-promotion-close"]')
                    page.wait_for_selector(
                        '[data-testid="patron-promotion-badge"]', state="detached", timeout=3_000
                    )

                    # --- 5b. Gerçek rütbe DÜŞÜŞÜ "RÜTBE TERFİ" rozetini tetiklemez ---
                    # (bu noktada XP 900 = Mahalle Ağası; 420'ye düşürülüyor)
                    page.click('[data-testid="career-bump-420"]')
                    page.wait_for_timeout(800)
                    assert page.query_selector('[data-testid="patron-promotion-badge"]') is None, (
                        "Rank downgrade must never render a promotion badge"
                    )
                    # ...ve gerçek terfi hâlâ çalışıyor: aynı XP tekrar yükseltilince rozet iner
                    page.click('[data-testid="career-bump-900"]')
                    page.wait_for_selector('[data-testid="patron-promotion-badge"]', timeout=5_000)
                    page.wait_for_selector(
                        '[data-testid="patron-promotion-badge"]', state="detached", timeout=5_000
                    )

                    # --- 5c. Eksik faiz parametreli senet: akış ve kart SAYI UYDURMAZ ---
                    broken = page.evaluate(
                        """() => {
                            const edge = document.querySelector('[data-testid="debt-flow-edge-kemal"]');
                            return {
                                active: edge.getAttribute('data-flow-active'),
                                tier: edge.getAttribute('data-flow-tier'),
                                animateCount: edge.querySelectorAll('animate').length,
                            };
                        }"""
                    )
                    assert broken["active"] == "false", broken
                    assert broken["tier"] == "idle", broken
                    assert broken["animateCount"] == 0, broken

                    page.click('[data-testid="debt-node-kemal"]')
                    page.wait_for_timeout(200)
                    broken_card = page.evaluate(
                        """() => {
                            const el = document.querySelector('[data-testid="debt-pressure-card"]');
                            return {
                                rateUsable: el.getAttribute('data-rate-usable'),
                                tier: el.getAttribute('data-flow-tier'),
                                text: el.innerText,
                            };
                        }"""
                    )
                    assert broken_card["rateUsable"] == "false", broken_card
                    assert broken_card["tier"] == "idle", broken_card
                    assert "uydurulmaz" in _flat(broken_card["text"]), broken_card["text"]

                    # --- 6. Sealed report-card preview uses the same real values as the export ---
                    assert page.query_selector('[data-testid="patron-report-preview"]') is None
                    page.click('[data-testid="patron-report-preview-btn"]')
                    page.wait_for_selector('[data-testid="patron-report-preview"]', timeout=5_000)
                    preview = page.evaluate(
                        """() => {
                            const el = document.querySelector('[data-testid="patron-report-preview"]');
                            return {
                                xp: el.getAttribute('data-preview-xp'),
                                rank: el.getAttribute('data-preview-rank'),
                                text: el.innerText,
                            };
                        }"""
                    )
                    assert preview["xp"] == "900", preview
                    assert preview["rank"] == "mahalle_agasi", preview
                    assert "mahalle agasi" in _flat(preview["text"])
                    assert "$420" in preview["text"] and "$1240" in preview["text"], preview["text"]
                    page.click('[data-testid="patron-report-preview-btn"]')
                    page.wait_for_selector(
                        '[data-testid="patron-report-preview"]', state="detached", timeout=3_000
                    )

                    context.close()

                    # --- MODE 2: prefers-reduced-motion: reduce → flow freezes (no <animate>) ---
                    rm_context = browser.new_context(
                        viewport={"width": 1280, "height": 1000}, reduced_motion="reduce"
                    )
                    rm_page = rm_context.new_page()
                    rm_page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
                    rm_page.wait_for_selector('[data-testid="debt-network-svg"]', timeout=10_000)
                    rm_page.wait_for_timeout(200)
                    rm_state = rm_page.evaluate(
                        """() => {
                            const svg = document.querySelector('[data-testid="debt-network-svg"]');
                            const edge = document.querySelector('[data-testid="debt-flow-edge-selo"]');
                            return {
                                reduced: svg.getAttribute('data-flow-reduced-motion'),
                                animateCount: edge.querySelectorAll('animate').length,
                                dash: edge.getAttribute('stroke-dasharray'),
                                pulse: Boolean(document.querySelector('[data-testid="debt-flow-pulse-selo"]')),
                                cardReduced: document
                                    .querySelector('[data-testid="debt-pressure-card"]')
                                    .getAttribute('data-flow-reduced-motion'),
                            };
                        }"""
                    )
                    assert rm_state["reduced"] == "true"
                    assert rm_state["animateCount"] == 0, (
                        "Reduced motion must stop the compound-interest flow entirely"
                    )
                    assert rm_state["pulse"] is False, "Reduced motion must not render travelling pulses"
                    assert rm_state["dash"] == "9 6", "Static flow must keep its real dash geometry"
                    assert rm_state["cardReduced"] == "true"
                    rm_context.close()

                    # --- MODE 3: Mobile 390x844 → badge + preview never overflow horizontally ---
                    m_context = browser.new_context(viewport={"width": 390, "height": 844})
                    m_page = m_context.new_page()
                    m_page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
                    m_page.wait_for_selector('[data-testid="debt-network-svg"]', timeout=10_000)
                    m_page.click('[data-testid="career-bump-420"]')
                    m_page.wait_for_selector('[data-testid="patron-promotion-badge"]', timeout=5_000)
                    m_page.click('[data-testid="patron-report-preview-btn"]')
                    m_page.wait_for_selector('[data-testid="patron-report-preview"]', timeout=5_000)
                    m_page.wait_for_timeout(200)
                    overflow = m_page.evaluate(
                        """() => ({
                            scrollW: document.documentElement.scrollWidth,
                            clientW: document.documentElement.clientWidth,
                            badge: (() => {
                                const el = document.querySelector('[data-testid="patron-promotion-badge"]');
                                const r = el.getBoundingClientRect();
                                return { left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) };
                            })(),
                            previewW: Math.round(
                                document.querySelector('[data-testid="patron-report-preview"]').getBoundingClientRect().width
                            ),
                            offenders: (() => {
                                const cw = document.documentElement.clientWidth;
                                const out = [];
                                document.querySelectorAll('*').forEach((el) => {
                                    const r = el.getBoundingClientRect();
                                    if (r.right > cw + 0.5 || r.left < -0.5) {
                                        out.push({
                                            tag: el.tagName,
                                            tid: el.getAttribute('data-testid'),
                                            cls: (el.getAttribute('class') || '').slice(0, 80),
                                            left: Math.round(r.left),
                                            right: Math.round(r.right),
                                        });
                                    }
                                });
                                return out.slice(0, 10);
                            })(),
                        })"""
                    )
                    assert has_real_css, (
                        "VIS-019 mobile layout assertions need the real compiled Tailwind CSS"
                    )
                    assert overflow["scrollW"] <= overflow["clientW"] + 1, (
                        f"Mobile promotion badge must not cause horizontal overflow: {overflow}"
                    )
                    # Overlay must never cover the download / preview actions while it is on screen
                    overlap_actions = m_page.evaluate(
                        """() => {
                            const badge = document
                                .querySelector('[data-testid="patron-promotion-badge"]')
                                .getBoundingClientRect();
                            const hits = [];
                            document.querySelectorAll('button').forEach((btn) => {
                                if (btn.closest('[data-testid="patron-promotion-badge"]')) return;
                                if (btn.textContent && !/Karne|Önizleme|PNG/i.test(btn.textContent)) return;
                                const r = btn.getBoundingClientRect();
                                const ix = Math.max(0, Math.min(badge.right, r.right) - Math.max(badge.left, r.left));
                                const iy = Math.max(0, Math.min(badge.bottom, r.bottom) - Math.max(badge.top, r.top));
                                if (ix * iy > 0) hits.push({ label: btn.textContent.trim().slice(0, 30), area: Math.round(ix * iy) });
                            });
                            return hits;
                        }"""
                    )
                    assert overlap_actions == [], (
                        f"Promotion overlay must not cover karne actions on mobile: {overlap_actions}"
                    )
                    assert overflow["badge"]["left"] >= 0 and overflow["badge"]["right"] <= overflow["clientW"], (
                        f"Promotion badge must stay inside the 390px viewport: {overflow}"
                    )
                    assert overflow["previewW"] <= overflow["clientW"], overflow
                    m_context.close()
                finally:
                    browser.close()
        finally:
            server.shutdown()
            server.server_close()

        assert page_errors == [], f"Uncaught page errors in VIS-019 E2E: {page_errors}"
        assert console_errors == [], f"Console errors in VIS-019 E2E: {console_errors}"
