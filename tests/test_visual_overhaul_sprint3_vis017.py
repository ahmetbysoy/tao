"""Sprint 3 · TODO-VIS-017 Regression Suite (Static + Deterministic Math + Real Chromium E2E).

Covers:
1. `traderDnaMetrics.ts` real-data Character DNA bar derivation:
   - Strictly derived from real `TraderRow`, `PositionRow[]`, `DebtRow[]`, `openPnl` — ZERO hardcoded per-trader stats.
   - Deterministic Node verification proving aggressive tilted vs disciplined calm snapshots yield
     strongly separated scores AND mutating live telemetry on the SAME trader id dynamically shifts scores.
   - All 5 expressions in `DOSSIER_EXPRESSION_GALLERY` map to real WebP portraits & real Turkish AI voice clips on disk.
2. `TraderDossierSheet.tsx` "Canlı İstihbarat Dosyası":
   - 3 GPU `scaleX` `320ms` (`TAO_EASE_OUT`) real-data DNA bars (`Risk İştahı`, `Disiplin`, `Tilt Direnci`) + formula tooltips.
   - Interactive 5-Expression Gallery under the 128px portrait switching avatar expression + triggering AI Turkish voice clip + live script readout + "Canlıya Dön" reset.
   - Live `voiceBus` speech-wave border glow (`dossier-voice-glow`) with zero React re-renders per amplitude frame.
3. `PlayerSeatDesk` <-> `IsometricKahvehaneCanvas` 6th Seat 2.5D Camera Bridge:
   - Extends the SINGLE existing `useCanvasLifecycle` / `cameraRef` / `cinematicDirector` `focus_seat` loop (zero second camera engine or render loop).
   - Clicking `Masaya Otur ($1,000)` (`player-seat-sit-btn`) or `Masada Gör` (`player-seat-focus-canvas-btn`) pans & zooms (`1.20x`) onto 6th Seat (`playerX/w, playerY/h`) for `1800ms`, renders circular golden welcome ring + `HOŞ GELDİN` beacon + `gold_spark` burst, and cleanly releases after `1800ms`.
   - Respects `prefers-reduced-motion: reduce` (keeps static golden beacon while clamping `cameraTargetZoom` to `1.00`).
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


def test_vis017_static_contracts_real_data_and_single_camera_loop():
    dna_src = _strip_comments((UTILS / "traderDnaMetrics.ts").read_text(encoding="utf-8"))
    dossier_src = _strip_comments((COMPONENTS / "TraderDossierSheet.tsx").read_text(encoding="utf-8"))
    iso_src = _strip_comments((COMPONENTS / "IsometricKahvehaneCanvas.tsx").read_text(encoding="utf-8"))
    desk_src = _strip_comments((COMPONENTS / "PlayerSeatDesk.tsx").read_text(encoding="utf-8"))
    app_src = _strip_comments(read_app_shell())

    # 1. Zero hardcoded per-character lookup tables in traderDnaMetrics.ts
    for forbidden_id in ("selo:", "mehmet:", "nuri:", "kemal:", "sevil:", '"selo"', '"mehmet"', '"sevil"'):
        assert forbidden_id not in dna_src, (
            f"traderDnaMetrics.ts must derive DNA purely from real fields, never hardcode {forbidden_id}"
        )
    assert "Math.random(" not in dna_src
    for tok in (
        "export function computeTraderDnaMetrics",
        "export const DOSSIER_EXPRESSION_GALLERY",
        "riskAppetite",
        "discipline",
        "tiltResistance",
        "trader.max_leverage",
        "trader.win_count",
        "trader.liquidation_count",
        "trader.fear_trades_remaining",
    ):
        assert tok in dna_src, f"traderDnaMetrics.ts missing required real-data token: {tok}"

    # 2. All 5 core traders have all 5 real WebP expression portraits + real voice clips on disk
    core_traders = ("selo", "mehmet", "nuri", "kemal", "sevil")
    expr_suffixes = ("", "_profit", "_fear", "_tilt", "_liquidated")
    for tid in core_traders:
        for suf in expr_suffixes:
            img_path = PUBLIC / "avatars" / f"{tid}{suf}.webp"
            assert img_path.exists() and img_path.stat().st_size > 2_000, f"Missing expression asset: {img_path}"
        for clip_prefix in ("intro.mp3", "big_profit_0.mp3", "fear_0.mp3", "debt_pressure_0.mp3", "liquidation_0.mp3"):
            clip_path = PUBLIC / "audio" / "voices" / tid / clip_prefix
            assert clip_path.exists() and clip_path.stat().st_size > 1_000, f"Missing studio voice clip: {clip_path}"

    # 3. TraderDossierSheet contracts
    assert "animate-pulse" not in dossier_src
    assert "Math.random(" not in dossier_src
    assert not re.search(
        r"import\s*\{[^}]*\bmotion\b[^}]*\}\s*from\s*[\"']framer-motion[\"']",
        dossier_src,
    ), "TraderDossierSheet.tsx must use LazyMotion `m`, never full `motion`"
    for tok in (
        "computeTraderDnaMetrics",
        "DOSSIER_EXPRESSION_GALLERY",
        "findStaticAiClip",
        "dossier-voice-glow",
        "dossier-expression-gallery",
        "dossier-dna-bars",
        "dossier-expression-reset-btn",
        "scaleX",
        "duration: 0.32",
        "TAO_EASE_OUT",
        "GameTooltipInfo",
        "voiceBus.subscribeAmplitude",
    ):
        assert tok in dossier_src, f"TraderDossierSheet.tsx missing VIS-017 token: {tok}"

    # 4. IsometricKahvehaneCanvas extends its SINGLE existing camera & lifecycle loop
    assert len(re.findall(r"\buseCanvasLifecycle\s*\(", iso_src)) == 1, (
        "IsometricKahvehaneCanvas must keep exactly ONE useCanvasLifecycle render loop"
    )
    assert "requestAnimationFrame(" not in iso_src, (
        "IsometricKahvehaneCanvas must never introduce a second raw rAF render loop"
    )
    for tok in (
        'cue.traderId === "player"',
        "geom.playerX",
        "geom.playerY",
        "1800",
        "playerWelcomeActive",
        "HOŞ GELDİN",
        'data-testid="isometric-kahvehane-stage"',
        'data-testid="isometric-kahvehane-canvas"',
    ):
        assert tok in iso_src, f"IsometricKahvehaneCanvas.tsx missing VIS-017 6th-seat camera token: {tok}"

    # 5. PlayerSeatDesk & App.tsx camera bridge wiring
    for tok in (
        "onFocusCanvas",
        'data-testid="player-seat-sit-btn"',
        'data-testid="player-seat-focus-canvas-btn"',
        'traderId: "player"',
    ):
        assert tok in desk_src, f"PlayerSeatDesk.tsx missing VIS-017 token: {tok}"
    assert "handleFocusPlayerSeatCanvas" in app_src
    assert "onFocusCanvas={handleFocusPlayerSeatCanvas}" in app_src


def test_vis017_deterministic_dna_metrics_pure_real_data():
    """Run real compiled computeTraderDnaMetrics in Node to prove real telemetry drives every bar."""
    esbuild_bin = str(require_esbuild_and_playwright(ROOT))

    script_ts = f"""
import {{ computeTraderDnaMetrics }} from {json.dumps(str(UTILS / "traderDnaMetrics.ts"))};

const now = 1_760_000_000_000;

const aggressiveTrader = {{
  id: "selo",
  nickname: "Selo Roket",
  archetype: "75x Momentum",
  balance: 320,
  initial_balance: 1000,
  realized_pnl: -480,
  mood: "panicked",
  fear_trades_remaining: 2,
  max_leverage: 75,
  win_count: 2,
  loss_count: 8,
  liquidation_count: 3,
  last_signal: "FOMO LONG",
}};

const aggressivePositions = [
  {{
    id: "p1", trader_id: "selo", symbol: "BTCUSDT", side: "LONG", leverage: 60,
    entry_price: 92000, exit_price: null, qty: 0.2, isolated_margin: 240,
    liquidation_price: 90500, stop_loss: null, take_profit: null,
    entry_fee: 1, funding_paid: 0, pnl: -120, status: "open",
    reason_entry: "breakout", log_reason: "", mood: "panicked",
    opened_at_ms: now - 60_000, closed_at_ms: null,
  }},
];

const aggressiveDebts = [
  {{
    id: "d1", trader_id: "selo", principal: 650, initial_principal: 500,
    interest_rate: 0.12, compounding_period_s: 300, due_date_ms: now - 10_000,
    status: "gecikti", total_repaid: 0, enforcer_count: 1,
  }},
];

const disciplinedTrader = {{
  id: "sevil",
  nickname: "Madam Sevil",
  archetype: "10x Disiplin",
  balance: 1320,
  initial_balance: 1000,
  realized_pnl: 320,
  mood: "focused",
  fear_trades_remaining: 0,
  max_leverage: 10,
  win_count: 9,
  loss_count: 2,
  liquidation_count: 0,
  last_signal: "BB MEAN REVERT",
}};

const disciplinedPositions = [
  {{
    id: "p2", trader_id: "sevil", symbol: "ETHUSDT", side: "LONG", leverage: 8,
    entry_price: 3100, exit_price: null, qty: 0.4, isolated_margin: 155,
    liquidation_price: 2740, stop_loss: 3020, take_profit: 3260,
    entry_fee: 0.5, funding_paid: 0, pnl: 45, status: "open",
    reason_entry: "bollinger", log_reason: "", mood: "focused",
    opened_at_ms: now - 120_000, closed_at_ms: null,
  }},
];

// Mutate ONLY real stats on the SAME trader id ("sevil") to prove zero hardcoded lookup by trader.id
const sevilAfterTilt = {{
  ...disciplinedTrader,
  realized_pnl: -520,
  win_count: 2,
  loss_count: 9,
  liquidation_count: 4,
  mood: "busted",
  fear_trades_remaining: 3,
}};

const toMap = (rows: any[]) => Object.fromEntries(rows.map((r) => [r.id, r]));

const out = {{
  aggressive: toMap(computeTraderDnaMetrics({{
    trader: aggressiveTrader as any,
    positions: aggressivePositions as any,
    debts: aggressiveDebts as any,
    openPnl: -120,
    nowMs: now,
  }})),
  disciplined: toMap(computeTraderDnaMetrics({{
    trader: disciplinedTrader as any,
    positions: disciplinedPositions as any,
    debts: [],
    openPnl: 45,
    nowMs: now,
  }})),
  sevilAfterTilt: toMap(computeTraderDnaMetrics({{
    trader: sevilAfterTilt as any,
    positions: [],
    debts: aggressiveDebts.map((d) => ({{ ...d, trader_id: "sevil" }})) as any,
    openPnl: -180,
    nowMs: now,
  }})),
}};

console.log(JSON.stringify(out));
"""

    with tempfile.TemporaryDirectory(prefix="vis017_math_") as tmp:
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
            ["node", str(out_js)],
            check=True,
            cwd=str(ROOT),
            capture_output=True,
            text=True,
        )
        data = json.loads(proc.stdout.strip())

    agg = data["aggressive"]
    dis = data["disciplined"]
    tilt = data["sevilAfterTilt"]

    assert agg["riskAppetite"]["score"] > dis["riskAppetite"]["score"] + 40, (
        f"Expected aggressive riskAppetite >> disciplined: {agg['riskAppetite']} vs {dis['riskAppetite']}"
    )
    assert dis["discipline"]["score"] > agg["discipline"]["score"] + 40, (
        f"Expected disciplined discipline >> aggressive: {dis['discipline']} vs {agg['discipline']}"
    )
    assert dis["tiltResistance"]["score"] > agg["tiltResistance"]["score"] + 40, (
        f"Expected disciplined tiltResistance >> aggressive: {dis['tiltResistance']} vs {agg['tiltResistance']}"
    )

    # Same trader id ("sevil") mutated telemetry must sharply drop discipline & tiltResistance
    assert tilt["discipline"]["score"] < dis["discipline"]["score"] - 30, (
        f"Live telemetry mutation on same trader id must change discipline: {dis['discipline']} -> {tilt['discipline']}"
    )
    assert tilt["tiltResistance"]["score"] < dis["tiltResistance"]["score"] - 35, (
        f"Live telemetry mutation on same trader id must change tiltResistance: {dis['tiltResistance']} -> {tilt['tiltResistance']}"
    )


def test_vis017_chromium_e2e_dossier_and_sixth_seat_camera_bridge():
    """Real Chromium E2E test:
    1. TraderDossierSheet DNA bars + 5-Expression Gallery + live quote + voiceBus glow
    2. PlayerSeatDesk `Masaya Otur ($1,000)` -> IsometricKahvehaneCanvas 1.8s 6th-seat camera focus & golden welcome ring
    3. `Masada Gör` re-focus + `prefers-reduced-motion: reduce` camera zoom clamp
    """
    esbuild_bin = str(require_esbuild_and_playwright(ROOT))
    from playwright.sync_api import sync_playwright

    harness_tsx = f"""
import React, {{ useState }} from "react";
import {{ createRoot }} from "react-dom/client";
import {{ LazyMotion, MotionConfig, domMax }} from "framer-motion";
import {{ TraderDossierSheet }} from {json.dumps(str(COMPONENTS / "TraderDossierSheet.tsx"))};
import {{ IsometricKahvehaneCanvas }} from {json.dumps(str(COMPONENTS / "IsometricKahvehaneCanvas.tsx"))};
import {{ PlayerSeatDesk }} from {json.dumps(str(COMPONENTS / "PlayerSeatDesk.tsx"))};
import {{ cinematicDirector }} from {json.dumps(str(UTILS / "cinematicDirector.ts"))};
import {{ voiceBus }} from {json.dumps(str(UTILS / "voiceBus.ts"))};
import {{ STARTING_SEAT_BALANCE, PlayerSeatState }} from {json.dumps(str(UTILS / "playerSeat.ts"))};

const NOW = Date.now();
const TRADERS: any[] = [
  {{
    id: "selo",
    nickname: "Selo Roket",
    archetype: "75x Momentum",
    balance: 410,
    initial_balance: 1000,
    realized_pnl: -380,
    mood: "panicked",
    fear_trades_remaining: 2,
    max_leverage: 75,
    win_count: 2,
    loss_count: 7,
    liquidation_count: 3,
    last_signal: "FOMO LONG",
  }},
  {{
    id: "sevil",
    nickname: "Madam Sevil",
    archetype: "10x Disiplin",
    balance: 1340,
    initial_balance: 1000,
    realized_pnl: 340,
    mood: "focused",
    fear_trades_remaining: 0,
    max_leverage: 10,
    win_count: 9,
    loss_count: 2,
    liquidation_count: 0,
    last_signal: "BB LONG",
  }},
];

const POSITIONS: any[] = [
  {{
    id: "pos-selo-1", trader_id: "selo", symbol: "BTCUSDT", side: "LONG", leverage: 65,
    entry_price: 92500, exit_price: null, qty: 0.15, isolated_margin: 220,
    liquidation_price: 91100, stop_loss: null, take_profit: null,
    entry_fee: 1, funding_paid: 0, pnl: -95, status: "open",
    reason_entry: "fomo", log_reason: "", mood: "panicked",
    opened_at_ms: NOW - 45_000, closed_at_ms: null,
  }},
  {{
    id: "pos-sevil-1", trader_id: "sevil", symbol: "ETHUSDT", side: "LONG", leverage: 8,
    entry_price: 3120, exit_price: null, qty: 0.35, isolated_margin: 140,
    liquidation_price: 2790, stop_loss: 3040, take_profit: 3280,
    entry_fee: 0.5, funding_paid: 0, pnl: 55, status: "open",
    reason_entry: "bollinger", log_reason: "", mood: "focused",
    opened_at_ms: NOW - 90_000, closed_at_ms: null,
  }},
];

const DEBTS: any[] = [
  {{
    id: "debt-selo-1", trader_id: "selo", principal: 620, initial_principal: 500,
    interest_rate: 0.12, compounding_period_s: 300, due_date_ms: NOW - 15_000,
    status: "gecikti", total_repaid: 0, enforcer_count: 1,
  }},
];

const PRICES = {{ BTCUSDT: 92100, ETHUSDT: 3180, SOLUSDT: 184.5 }};

(window as any).__vis017VoiceBus = voiceBus;
(window as any).__vis017Director = cinematicDirector;

function Harness() {{
  const [dossierId, setDossierId] = useState<string | null>("selo");
  const [seat, setSeat] = useState<PlayerSeatState>({{
    seated: false,
    nickname: "Kadikoylu",
    avatarId: "player_baron",
    balance: STARTING_SEAT_BALANCE,
    realizedPnl: 0,
    wins: 0,
    losses: 0,
    liquidations: 0,
    positions: [],
  }});

  const activeTrader = TRADERS.find((t) => t.id === dossierId) ?? null;
  const openPnl = activeTrader?.id === "selo" ? -95 : 55;

  const focusPlayerCanvas = (label?: string) => {{
    cinematicDirector.emit({{
      kind: "focus_seat",
      traderId: "player",
      label: label ?? seat.nickname,
    }});
    const stage = document.querySelector<HTMLElement>('[data-testid="isometric-kahvehane-stage"]');
    stage?.scrollIntoView({{ behavior: "auto", block: "center" }});
  }};

  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={{domMax}}>
        <div className="min-h-screen bg-zinc-950 p-4 text-white space-y-4">
          <div className="flex gap-2">
            <button data-testid="open-selo-btn" onClick={{() => setDossierId("selo")}}>Selo</button>
            <button data-testid="open-sevil-btn" onClick={{() => setDossierId("sevil")}}>Sevil</button>
            <button data-testid="close-dossier-btn" onClick={{() => setDossierId(null)}}>Kapat</button>
          </div>

          <IsometricKahvehaneCanvas
            traders={{TRADERS}}
            openPositions={{[]}}
            debts={{DEBTS}}
            openPnlByTrader={{{{ selo: -95, sevil: 55 }}}}
            recentLiqTraders={{{{}}}}
            livePrices={{PRICES}}
            tefeciProfit={{420}}
            fxEvents={{[]}}
            playerSeat={{{{
              seated: seat.seated,
              nickname: seat.nickname,
              avatarId: seat.avatarId,
              totalEquity: seat.balance,
              openPnl: 0,
              openCount: seat.positions.length,
            }}}}
          />

          <PlayerSeatDesk
            seat={{seat}}
            livePrices={{PRICES}}
            binanceConnected={{true}}
            traders={{TRADERS}}
            openPnlByTrader={{{{ selo: -95, sevil: 55 }}}}
            onSitToggle={{(nick) => setSeat((prev) => ({{ ...prev, seated: true, nickname: nick }}))}}
            onChangeAvatar={{(avatarId) => setSeat((prev) => ({{ ...prev, avatarId }}))}}
            onOpenTrade={{() => {{}}}}
            onClosePosition={{() => {{}}}}
            onResetBalance={{() => {{}}}}
            onFocusCanvas={{focusPlayerCanvas}}
          />

          <TraderDossierSheet
            open={{Boolean(activeTrader)}}
            trader={{activeTrader}}
            debts={{DEBTS}}
            positions={{POSITIONS}}
            livePrices={{PRICES}}
            openPnl={{openPnl}}
            onClose={{() => setDossierId(null)}}
            onOpenLoanFor={{() => {{}}}}
            onSendEnforcerTo={{() => {{}}}}
            onTriggerTradeFor={{() => {{}}}}
            onCollectFromTrader={{() => {{}}}}
          />
        </div>
      </LazyMotion>
    </MotionConfig>
  );
}}

createRoot(document.getElementById("root")!).render(<Harness />);
"""

    with tempfile.TemporaryDirectory(prefix="vis017_e2e_") as tmp:
        tmp_path = Path(tmp)
        entry_tsx = tmp_path / "harness.tsx"
        bundle_js = tmp_path / "bundle.js"
        entry_tsx.write_text(harness_tsx, encoding="utf-8")

        # Copy real avatars + audio voices so zero broken images or missing studio voice clips occur
        shutil.copytree(PUBLIC / "avatars", tmp_path / "avatars")
        shutil.copytree(PUBLIC / "audio", tmp_path / "audio")
        if (PUBLIC / "images").exists():
            shutil.copytree(PUBLIC / "images", tmp_path / "images")
        if (PUBLIC / "ui").exists():
            shutil.copytree(PUBLIC / "ui", tmp_path / "ui")
        if (PUBLIC / "scenes").exists():
            shutil.copytree(PUBLIC / "scenes", tmp_path / "scenes")

        html = """<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <link rel="icon" href="data:," />
  <title>VIS-017 Harness</title>
  <style>
    body { margin: 0; background: #09090b; color: #fff; font-family: system-ui, sans-serif; }
    canvas { display: block; width: 100%; height: 360px; }
    img { max-width: 64px; max-height: 64px; }
  </style>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="/bundle.js"></script>
</body>
</html>
"""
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
                    # --- MODE 1: Normal Motion Desktop ---
                    context = browser.new_context(viewport={"width": 1280, "height": 900})
                    page = context.new_page()
                    page.on(
                        "console",
                        lambda msg: console_errors.append(msg.text)
                        if msg.type == "error" and "play()" not in msg.text
                        else None,
                    )
                    page.on("pageerror", lambda err: page_errors.append(str(err)))

                    page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
                    page.wait_for_selector('[data-testid="dossier-dna-bars"]', timeout=10_000)

                    # 1. Verify Selo DNA bars rendered with live scores
                    selo_risk = int(page.get_attribute('[data-testid="dossier-dna-bar-riskAppetite"]', "data-score") or "0")
                    selo_disc = int(page.get_attribute('[data-testid="dossier-dna-bar-discipline"]', "data-score") or "0")
                    selo_tilt = int(page.get_attribute('[data-testid="dossier-dna-bar-tiltResistance"]', "data-score") or "0")
                    assert selo_risk >= 70, f"Expected Selo high riskAppetite, got {selo_risk}"
                    assert selo_disc <= 40, f"Expected Selo low discipline, got {selo_disc}"
                    assert selo_tilt <= 40, f"Expected Selo low tiltResistance, got {selo_tilt}"

                    # 2. Verify all 5 Expression Gallery portraits loaded cleanly (naturalWidth > 0)
                    gallery_status = page.evaluate(
                        """() => {
                            const imgs = Array.from(document.querySelectorAll('[data-testid="dossier-expression-gallery"] img'));
                            return {
                                count: imgs.length,
                                broken: imgs.filter((img) => !img.complete || img.naturalWidth === 0).map((img) => img.src),
                            };
                        }"""
                    )
                    assert gallery_status["count"] == 5, f"Expected 5 expression gallery images: {gallery_status}"
                    assert gallery_status["broken"] == [], f"Broken expression gallery portraits: {gallery_status}"

                    # 3. Click 'Korku' expression -> active expression switches to 'fear' + real Turkish script appears
                    page.click('[data-testid="dossier-expression-btn-fear"]')
                    page.wait_for_timeout(120)
                    assert page.get_attribute('[data-testid="dossier-voice-glow"]', "data-active-expression") == "fear"
                    quote_text = page.inner_text('[data-testid="dossier-active-quote"]')
                    assert "Çırak" in quote_text or "Korku" in quote_text or len(quote_text) > 25, (
                        f"Expected real Turkish fear quote, got: {quote_text!r}"
                    )
                    assert page.is_visible('[data-testid="dossier-expression-reset-btn"]')

                    # 4. Trigger live voiceBus speaking + amplitude -> subtle border glow activates
                    glow_check = page.evaluate(
                        """() => {
                            const vb = window.__vis017VoiceBus;
                            vb.setState({ speaking: true, speaker: "selo", text: "Test replik" });
                            vb.pushAmplitude(0.75, "open");
                            const el = document.querySelector('[data-testid="dossier-voice-glow"]');
                            const shadow = el ? el.style.boxShadow : "";
                            return { shadow };
                        }"""
                    )
                    page.wait_for_timeout(50)
                    assert page.get_attribute('[data-testid="dossier-voice-glow"]', "data-speaking") == "true"
                    assert "rgba(245, 158, 11" in glow_check["shadow"], f"Expected golden speech-wave glow: {glow_check}"
                    page.evaluate("() => window.__vis017VoiceBus.reset()")
                    page.wait_for_timeout(50)

                    # Reset expression back to live state
                    page.click('[data-testid="dossier-expression-reset-btn"]')
                    page.wait_for_timeout(80)
                    assert not page.is_visible('[data-testid="dossier-expression-reset-btn"]')

                    # 5. Switch dossier to disciplined Sevil -> DNA scores dynamically flip
                    page.click('[data-testid="close-dossier-btn"]')
                    page.wait_for_timeout(120)
                    page.click('[data-testid="open-sevil-btn"]')
                    page.wait_for_selector('[data-testid="dossier-dna-bars"]', timeout=5_000)

                    sevil_risk = int(page.get_attribute('[data-testid="dossier-dna-bar-riskAppetite"]', "data-score") or "0")
                    sevil_disc = int(page.get_attribute('[data-testid="dossier-dna-bar-discipline"]', "data-score") or "0")
                    sevil_tilt = int(page.get_attribute('[data-testid="dossier-dna-bar-tiltResistance"]', "data-score") or "0")
                    assert sevil_risk < selo_risk - 40, f"Expected Sevil risk ({sevil_risk}) << Selo ({selo_risk})"
                    assert sevil_disc > selo_disc + 40, f"Expected Sevil discipline ({sevil_disc}) >> Selo ({selo_disc})"
                    assert sevil_tilt > selo_tilt + 40, f"Expected Sevil tiltResistance ({sevil_tilt}) >> Selo ({selo_tilt})"

                    # Close dossier to test 6th Seat -> 2.5D Canvas Camera Bridge
                    page.click('[data-testid="close-dossier-btn"]')
                    page.wait_for_timeout(150)

                    # 6. Click `Masaya Otur ($1,000)` -> 1.8s 6th Seat camera zoom & golden ring triggers
                    page.click('[data-testid="player-seat-sit-btn"]')
                    page.wait_for_timeout(120)

                    canvas_focus = page.evaluate(
                        """() => {
                            const c = document.querySelector('[data-testid="isometric-kahvehane-canvas"]');
                            return c ? { ...c.dataset } : null;
                        }"""
                    )
                    assert canvas_focus is not None
                    assert canvas_focus.get("focusSeat") == "player", f"Expected focusSeat=player: {canvas_focus}"
                    assert canvas_focus.get("focusDurationMs") == "1800", f"Expected 1800ms focus: {canvas_focus}"
                    assert float(canvas_focus.get("cameraTargetZoom", "1")) >= 1.15, (
                        f"Expected camera zoom >= 1.15 on normal motion: {canvas_focus}"
                    )
                    assert page.is_visible('[data-testid="player-seat-focus-canvas-btn"]')

                    # Wait past 1.8s window and verify focus releases cleanly
                    page.wait_for_timeout(2_050)
                    after_release = page.evaluate(
                        """() => {
                            const c = document.querySelector('[data-testid="isometric-kahvehane-canvas"]');
                            return c ? { ...c.dataset } : null;
                        }"""
                    )
                    assert after_release.get("focusSeat") == "", (
                        f"Expected 6th-seat focus to release after 1.8s: {after_release}"
                    )
                    assert after_release.get("cameraTargetZoom") == "1.00", (
                        f"Expected camera zoom reset to 1.00: {after_release}"
                    )

                    # Click `Masada Gör` to verify manual re-focus
                    page.click('[data-testid="player-seat-focus-canvas-btn"]')
                    page.wait_for_timeout(100)
                    refocus = page.evaluate(
                        """() => {
                            const c = document.querySelector('[data-testid="isometric-kahvehane-canvas"]');
                            return c ? { ...c.dataset } : null;
                        }"""
                    )
                    assert refocus.get("focusSeat") == "player"
                    assert refocus.get("focusDurationMs") == "1800"
                    context.close()

                    # --- MODE 2: Reduced Motion (prefers-reduced-motion: reduce) ---
                    rm_context = browser.new_context(
                        viewport={"width": 1280, "height": 900},
                        reduced_motion="reduce",
                    )
                    rm_page = rm_context.new_page()
                    rm_page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
                    rm_page.click('[data-testid="close-dossier-btn"]')
                    rm_page.wait_for_timeout(100)
                    rm_page.click('[data-testid="player-seat-sit-btn"]')
                    rm_page.wait_for_timeout(120)
                    rm_focus = rm_page.evaluate(
                        """() => {
                            const c = document.querySelector('[data-testid="isometric-kahvehane-canvas"]');
                            return c ? { ...c.dataset } : null;
                        }"""
                    )
                    assert rm_focus.get("focusSeat") == "player"
                    assert rm_focus.get("cameraTargetZoom") == "1.00", (
                        f"Reduced motion must clamp camera zoom to 1.00, got: {rm_focus}"
                    )
                    rm_context.close()
                finally:
                    browser.close()
        finally:
            server.shutdown()
            server.server_close()

        assert page_errors == [], f"Uncaught page errors in VIS-017 E2E: {page_errors}"
        assert console_errors == [], f"Console errors in VIS-017 E2E: {console_errors}"
