"""Sprint 3 · TODO-VIS-018 Regression Suite (Static + Deterministic Math + Real Chromium E2E).

Covers:
1. `senetDuelBridge.ts` — the SINGLE source of truth that projects the genuinely ACTIVE Senet
   Düellosu onto the 2.5D kahvehane table:
   - `selectActiveStageDuel` picks exactly one live duel (ignores `OPEN`/`SETTLED`/`CANCELLED`
     and already-expired rows) → zero fake duels ever reach the table.
   - `buildDuelStageBanner` derives symbol / stake / sides / entry price ONLY from real columns.
   - `recomputeDuelCountdown` marks `goldenPulse` strictly inside the final 10 seconds.
2. `kahvehaneZonePulse.ts` — 4-zone real-density navigator:
   - `computeZonePulse` intensity rises with real open positions, overdue debts, recent
     liquidations, net open PnL and max leverage (a calm zone stays `quiet` at 0 intensity).
   - `pickZoneFocusTarget` deterministically resolves the busiest occupant (lexical tie-break).
3. `IsometricKahvehaneCanvas` "MASA DÜELLOSU" belt + last-10s golden pulse:
   - Still exactly ONE `useCanvasLifecycle` loop and ZERO raw `requestAnimationFrame(`.
   - Renders only while a genuinely live duel exists (`data-testid="masa-duellosu-banner"`),
     publishes `dataset.duelSymbol` / `duelRemainingSec` / `duelGoldenPulse` telemetry, and
     clears both banner and dataset the moment the duel disappears (clean table).
4. `YeraltiKahvehaneMap` → `IsometricKahvehaneCanvas` camera bridge:
   - Zone cards carry real `data-zone-intensity`/`data-zone-tier` glow.
   - Clicking a zone emits the existing `cinematicDirector` `focus_seat` cue so the canvas lands
     on the correct seat (`dataset.focusSeat`), and refuses to fake-focus an empty zone.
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


def test_vis018_static_contracts_single_subscription_and_clean_table():
    bridge_src = _strip_comments((UTILS / "senetDuelBridge.ts").read_text(encoding="utf-8"))
    zone_src = _strip_comments((UTILS / "kahvehaneZonePulse.ts").read_text(encoding="utf-8"))
    iso_src = _strip_comments((COMPONENTS / "IsometricKahvehaneCanvas.tsx").read_text(encoding="utf-8"))
    map_src = _strip_comments((COMPONENTS / "YeraltiKahvehaneMap.tsx").read_text(encoding="utf-8"))
    deck_src = _strip_comments((COMPONENTS / "KahvehaneSocialDeck.tsx").read_text(encoding="utf-8"))
    app_src = _strip_comments(read_app_shell())

    # 1. Pure bridge util: deterministic, no mock duels, no hardcoded per-trader data
    assert "Math.random(" not in bridge_src, "senetDuelBridge.ts must stay fully deterministic"
    for forbidden in ('"selo"', '"mehmet"', '"nuri"', '"kemal"', '"sevil"', "mock", "fake"):
        assert forbidden not in bridge_src, f"senetDuelBridge.ts must never contain {forbidden}"
    for tok in (
        "export const DUEL_GOLDEN_PULSE_WINDOW_SEC = 10",
        "export function selectActiveStageDuel",
        "export function buildDuelStageBanner",
        "export function recomputeDuelCountdown",
        "export function describeDuelStageBanner",
        'row.status !== "ACTIVE"',
        "duel.entry_price",
        "duel.challenger_side",
        "goldenPulse",
    ):
        assert tok in bridge_src, f"senetDuelBridge.ts missing VIS-018 token: {tok}"

    # 2. Zone pulse util: real telemetry only
    assert "Math.random(" not in zone_src
    for tok in (
        "export type KahvehaneZoneId",
        "export const KAHVEHANE_ZONE_IDS",
        "export function computeZonePulse",
        "export function pickZoneFocusTarget",
        "overdueDebts",
        "recentLiquidations",
        "maxLeverage",
        '"quiet"',
        '"critical"',
    ):
        assert tok in zone_src, f"kahvehaneZonePulse.ts missing VIS-018 token: {tok}"
    assert '"selo"' not in zone_src and '"kemal"' not in zone_src, (
        "kuyrukzone pulse must never hardcode character ids"
    )

    # 3. Canvas: SINGLE lifecycle loop, zero second rAF, banner + golden pulse telemetry
    assert len(re.findall(r"\buseCanvasLifecycle\s*\(", iso_src)) == 1, (
        "IsometricKahvehaneCanvas must keep exactly ONE useCanvasLifecycle render loop"
    )
    assert "requestAnimationFrame(" not in iso_src, (
        "IsometricKahvehaneCanvas must never introduce a second raw rAF render loop"
    )
    for tok in (
        "activeDuel?: DuelStageBanner | null",
        'data-testid="masa-duellosu-banner"',
        'data-testid="masa-duellosu-timer"',
        'data-testid="masa-duellosu-progress"',
        "recomputeDuelCountdown",
        "duelGoldenPulse",
        "dataset.duelGoldenPulse",
        "dataset.duelRemainingSec",
        "DUEL_GOLDEN_PULSE_WINDOW_SEC",
        "MASA DÜELLOSU",
    ):
        assert tok in iso_src, f"IsometricKahvehaneCanvas.tsx missing VIS-018 token: {tok}"

    # 4. Zone map: warm density glow + camera focus bridge
    for tok in (
        "computeZonePulse",
        "pickZoneFocusTarget",
        "KAHVEHANE_ZONE_IDS",
        "data-zone-intensity",
        "data-zone-tier",
        "kahvehane-zone-focus-",
        "onFocusStage",
        "focus_seat",
    ):
        assert tok in map_src, f"YeraltiKahvehaneMap.tsx missing VIS-018 token: {tok}"
    assert map_src.count("cinematicDirector.emit(") == 2, (
        "YeraltiKahvehaneMap must emit through the existing cinematicDirector only (trader tap + zone focus)"
    )

    # 5. Social deck: reuses the SINGLE existing duel subscription (no second channel)
    assert deck_src.count("subscribeSenetDuels(") == 1, (
        "KahvehaneSocialDeck must keep exactly ONE live Senet Düellosu subscription"
    )
    assert "senet_duels_live_v1" not in deck_src
    for tok in (
        "onActiveDuelChange",
        "selectActiveStageDuel",
        "buildDuelStageBanner",
        "onActiveDuelChange(null)",
        "Masada İzle",
        "duel-watch-stage-",
    ):
        assert tok in deck_src, f"KahvehaneSocialDeck.tsx missing VIS-018 token: {tok}"

    # 6. App wiring: one duel banner state + shared stage scroll bridge
    assert "activeDuel={activeDuelBanner}" in app_src
    assert "handleActiveDuelChange" in app_src
    assert app_src.count("onFocusStage={handleFocusKahvehaneStage}") == 2, (
        "App must wire the shared stage focus bridge into BOTH the zone map and the social deck"
    )
    assert "scrollKahvehaneStageIntoView" in app_src


def test_vis018_deterministic_duel_selection_countdown_and_zone_pulse():
    """Compile the REAL bridge + zone-pulse utils with esbuild and assert their exact behaviour."""
    esbuild_bin = str(require_esbuild_and_playwright(ROOT))

    script_ts = f"""
import {{
  DUEL_GOLDEN_PULSE_WINDOW_SEC,
  buildDuelStageBanner,
  recomputeDuelCountdown,
  selectActiveStageDuel,
}} from {json.dumps(str(UTILS / "senetDuelBridge.ts"))};
import {{
  KAHVEHANE_ZONE_IDS,
  computeZonePulse,
  pickZoneFocusTarget,
}} from {json.dumps(str(UTILS / "kahvehaneZonePulse.ts"))};

const now = 1_760_000_000_000;
const iso = (offsetSec: number) => new Date(now + offsetSec * 1000).toISOString();

const mk = (over: Record<string, any>) => ({{
  id: "duel-x",
  symbol: "BTCUSDT",
  stake_pts: 150,
  duration_sec: 60,
  creator_client_id: "client-a",
  creator_nickname: "Kadikoylu",
  creator_avatar_id: "player_baron",
  creator_side: "LONG",
  challenger_client_id: null,
  challenger_nickname: null,
  challenger_avatar_id: null,
  challenger_side: null,
  entry_price: null,
  exit_price: null,
  status: "OPEN",
  winner_client_id: null,
  winner_nickname: null,
  created_at: iso(-60),
  started_at: null,
  ends_at: null,
  settled_at: null,
  ...over,
}});

const rows: any[] = [
  mk({{ id: "duel-settled", status: "SETTLED", started_at: iso(-120), ends_at: iso(-60) }}),
  mk({{ id: "duel-open", status: "OPEN" }}),
  mk({{ id: "duel-cancelled", status: "CANCELLED", started_at: iso(-90), ends_at: iso(-30) }}),
  mk({{ id: "duel-expired", status: "ACTIVE", started_at: iso(-90), ends_at: iso(-2) }}),
  mk({{
    id: "duel-live-42",
    status: "ACTIVE",
    started_at: iso(-18),
    ends_at: iso(42),
    challenger_client_id: "client-b",
    challenger_nickname: "Tahta Kemal",
    challenger_avatar_id: "kemal",
    challenger_side: "SHORT",
    entry_price: 60000,
  }}),
  mk({{
    id: "duel-live-7",
    status: "ACTIVE",
    started_at: iso(-53),
    ends_at: iso(7),
    challenger_client_id: "client-c",
    challenger_nickname: "Madam Sevil",
    challenger_avatar_id: "sevil",
    challenger_side: "SHORT",
    entry_price: 59800,
  }}),
];

const selected = selectActiveStageDuel(rows, now);
const banner = buildDuelStageBanner(selected, {{ nowMs: now, livePrice: 60600 }});
const countdownNow = banner ? recomputeDuelCountdown(banner, now) : null;
const countdown18 = banner ? recomputeDuelCountdown(banner, now - 11_000) : null;
const countdownExpired = banner ? recomputeDuelCountdown(banner, now + 60_000) : null;

const quietZone = computeZonePulse({{
  occupantCount: 1,
  openPositions: 0,
  overdueDebts: 0,
  recentLiquidations: 0,
  netPnlUsd: 0,
  maxLeverage: 0,
}});
const hotZone = computeZonePulse({{
  occupantCount: 3,
  openPositions: 3,
  overdueDebts: 2,
  recentLiquidations: 1,
  netPnlUsd: -310,
  maxLeverage: 75,
}});
const warmZone = computeZonePulse({{
  occupantCount: 1,
  openPositions: 1,
  overdueDebts: 0,
  recentLiquidations: 0,
  netPnlUsd: 12,
  maxLeverage: 10,
}});

const tieFocus = pickZoneFocusTarget([
  {{ traderId: "nuri", positions: 1, absPnlUsd: 0, overdueDebts: 0, maxLeverage: 10 }},
  {{ traderId: "kemal", positions: 1, absPnlUsd: 0, overdueDebts: 0, maxLeverage: 10 }},
]);
const busyFocus = pickZoneFocusTarget([
  {{ traderId: "nuri", positions: 1, absPnlUsd: 5, overdueDebts: 0, maxLeverage: 10 }},
  {{ traderId: "sevil", positions: 2, absPnlUsd: 90, overdueDebts: 1, maxLeverage: 25 }},
]);

console.log(JSON.stringify({{
  goldenWindow: DUEL_GOLDEN_PULSE_WINDOW_SEC,
  zoneIds: KAHVEHANE_ZONE_IDS,
  selectedId: selected ? selected.id : null,
  selectedIgnored: rows
    .filter((r) => r.status !== "ACTIVE")
    .map((r) => r.id),
  bannerId: banner ? banner.duelId : null,
  bannerSymbol: banner ? banner.symbolShort : null,
  bannerStake: banner ? banner.stakePts : null,
  bannerSides: banner ? [banner.creatorSide, banner.challengerSide] : null,
  bannerNicknames: banner ? [banner.creatorNickname, banner.challengerNickname] : null,
  bannerDelta: banner ? banner.priceDeltaPct : null,
  countdownNow,
  countdown18,
  countdownExpired,
  noLiveDuel: buildDuelStageBanner(rows[1], {{ nowMs: now, livePrice: 60600 }}),
  expiredBanner: buildDuelStageBanner(rows[3], {{ nowMs: now, livePrice: 60600 }}),
  emptySelection: selectActiveStageDuel([rows[1], rows[2]], now),
  quietZone,
  hotZone,
  warmZone,
  tieFocus,
  busyFocus,
  emptyFocus: pickZoneFocusTarget([]),
}}));
"""

    with tempfile.TemporaryDirectory(prefix="vis018_math_") as tmp:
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

    # --- Duel selection: exactly the most urgent genuinely-live duel ---
    assert data["goldenWindow"] == 10
    assert data["selectedId"] == "duel-live-7", (
        f"Expected the most urgent live duel, got {data['selectedId']}"
    )
    assert data["bannerId"] == "duel-live-7"
    assert data["bannerSymbol"] == "BTC"
    assert data["bannerStake"] == 150
    assert data["bannerSides"] == ["LONG", "SHORT"]
    assert data["bannerNicknames"] == ["Kadikoylu", "Madam Sevil"]
    assert data["bannerDelta"] is not None and 1.3 < data["bannerDelta"] < 1.35, (
        f"Live delta must be derived from the real entry price: {data['bannerDelta']}"
    )
    assert data["emptySelection"] is None, "OPEN/CANCELLED-only rows must never reach the table"
    assert data["noLiveDuel"] is None, "A non-ACTIVE duel must produce NO banner"
    assert data["expiredBanner"] is None, "An expired duel must produce NO banner"

    # --- Countdown: golden pulse strictly inside the final 10 seconds ---
    assert data["countdownNow"]["remainingSec"] == 7
    assert data["countdownNow"]["goldenPulse"] is True
    assert data["countdownNow"]["expired"] is False
    assert 0.88 <= data["countdownNow"]["progress01"] <= 0.9
    assert data["countdown18"]["remainingSec"] == 18, data["countdown18"]
    assert data["countdown18"]["goldenPulse"] is False, "Golden pulse must stay OFF above 10s"
    assert data["countdown18"]["expired"] is False
    assert data["countdownExpired"]["expired"] is True
    assert data["countdownExpired"]["remainingSec"] == 0

    # --- Zone density: real telemetry only ---
    assert len(data["zoneIds"]) == 4
    assert data["quietZone"]["intensity01"] == 0
    assert data["quietZone"]["tier"] == "quiet"
    assert data["quietZone"]["liveEvents"] == 0
    assert data["quietZone"]["label"] == "sakin masa"
    assert data["hotZone"]["intensity01"] > data["warmZone"]["intensity01"] > data["quietZone"]["intensity01"]
    assert data["hotZone"]["tier"] == "critical", data["hotZone"]
    assert data["hotZone"]["liveEvents"] == 6, data["hotZone"]
    assert data["warmZone"]["tier"] in ("warm", "hot"), data["warmZone"]
    assert data["hotZone"]["glowShadow"] != data["quietZone"]["glowShadow"]

    # --- Focus resolver: busiest occupant, deterministic lexical tie-break, no fake focus ---
    assert data["busyFocus"] == "sevil", data["busyFocus"]
    assert data["tieFocus"] == "kemal", f"Lexical tie-break must pick kemal, got {data['tieFocus']}"
    assert data["emptyFocus"] is None


def test_vis018_chromium_e2e_table_banner_golden_pulse_and_zone_camera_bridge():
    """Real Chromium E2E:
    1. Clean table with no duel → no banner, empty duel dataset.
    2. Live duel (42s) → real symbol/stake/sides banner + dataset, no golden pulse.
    3. Final 7s → golden pulse attribute + animated golden box-shadow + no regressions.
    4. Duel removed → banner + dataset fully cleared (zero permanent visual clutter).
    5. Zone card click → existing cinematicDirector focus_seat cue focuses the CORRECT seat;
       an empty zone refuses to fake-focus.
    """
    esbuild_bin = str(require_esbuild_and_playwright(ROOT))
    from playwright.sync_api import sync_playwright

    harness_tsx = f"""
import React, {{ useState }} from "react";
import {{ createRoot }} from "react-dom/client";
import {{ LazyMotion, MotionConfig, domMax }} from "framer-motion";
import {{ IsometricKahvehaneCanvas }} from {json.dumps(str(COMPONENTS / "IsometricKahvehaneCanvas.tsx"))};
import {{ YeraltiKahvehaneMap }} from {json.dumps(str(COMPONENTS / "YeraltiKahvehaneMap.tsx"))};
import {{
  buildDuelStageBanner,
  DuelStageBanner,
}} from {json.dumps(str(UTILS / "senetDuelBridge.ts"))};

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
    fear_trades_remaining: 0,
    max_leverage: 75,
    win_count: 2,
    loss_count: 7,
    liquidation_count: 3,
    last_signal: "FOMO LONG",
  }},
  {{
    id: "mehmet",
    nickname: "Fitilci Mehmet",
    archetype: "Fitil Avcısı",
    balance: 1180,
    initial_balance: 1000,
    realized_pnl: 180,
    mood: "focused",
    fear_trades_remaining: 0,
    max_leverage: 25,
    win_count: 6,
    loss_count: 3,
    liquidation_count: 0,
    last_signal: "WICK CATCH",
  }},
  {{
    id: "kemal",
    nickname: "Tahta Kemal",
    archetype: "Tahta OBI",
    balance: 980,
    initial_balance: 1000,
    realized_pnl: -20,
    mood: "focused",
    fear_trades_remaining: 0,
    max_leverage: 15,
    win_count: 4,
    loss_count: 4,
    liquidation_count: 0,
    last_signal: "OB IMBALANCE",
  }},
];

const CHIPS: any[] = [
  {{
    id: "pos-mehmet-1",
    traderId: "mehmet",
    symbol: "BTCUSDT",
    side: "LONG",
    leverage: 25,
    marginUsdt: 180,
  }},
];
const POSITIONS: any[] = [
  {{
    id: "pos-mehmet-1",
    trader_id: "mehmet",
    symbol: "BTCUSDT",
    side: "LONG",
    leverage: 25,
    entry_price: 60000,
    exit_price: null,
    qty: 0.08,
    isolated_margin: 180,
    liquidation_price: 58200,
    stop_loss: 59400,
    take_profit: 61500,
    entry_fee: 0.6,
    funding_paid: 0,
    pnl: 42,
    status: "open",
    reason_entry: "wick",
    log_reason: "",
    mood: "focused",
    opened_at_ms: NOW - 60_000,
    closed_at_ms: null,
  }},
];
const DEBTS: any[] = [
  {{
    id: "debt-selo-1",
    trader_id: "selo",
    principal: 640,
    initial_principal: 500,
    interest_rate: 0.12,
    compounding_period_s: 300,
    due_date_ms: NOW - 20_000,
    status: "gecikti",
    total_repaid: 0,
    enforcer_count: 1,
  }},
];

const PRICES = {{ BTCUSDT: 60600, ETHUSDT: 3180, SOLUSDT: 184.5 }};

function makeDuel(endsInSec: number): DuelStageBanner | null {{
  const startedSec = 60 - endsInSec;
  const duel = {{
    id: "duel-live-e2e",
    symbol: "BTCUSDT",
    stake_pts: 150,
    duration_sec: 60,
    creator_client_id: "client-me",
    creator_nickname: "Kadikoylu",
    creator_avatar_id: "player_baron",
    creator_side: "LONG",
    challenger_client_id: "client-kemal",
    challenger_nickname: "Tahta Kemal",
    challenger_avatar_id: "kemal",
    challenger_side: "SHORT",
    entry_price: 60000,
    exit_price: null,
    status: "ACTIVE",
    winner_client_id: null,
    winner_nickname: null,
    created_at: new Date(NOW - 60_000).toISOString(),
    started_at: new Date(NOW - startedSec * 1000).toISOString(),
    ends_at: new Date(Date.now() + endsInSec * 1000).toISOString(),
    settled_at: null,
  }};
  return buildDuelStageBanner(duel as any, {{ nowMs: Date.now(), livePrice: 60600 }});
}}

function Harness() {{
  const [activeDuel, setActiveDuel] = useState<DuelStageBanner | null>(null);
  const [focusStageCount, setFocusStageCount] = useState(0);

  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={{domMax}}>
        <div className="min-h-screen bg-zinc-950 p-4 text-white space-y-4">
          <div className="flex flex-wrap gap-2">
            <button data-testid="set-duel-live" onClick={{() => setActiveDuel(makeDuel(42))}}>
              live
            </button>
            <button data-testid="set-duel-final" onClick={{() => setActiveDuel(makeDuel(7))}}>
              final
            </button>
            <button data-testid="set-duel-none" onClick={{() => setActiveDuel(null)}}>
              none
            </button>
            <span data-testid="focus-stage-count">{{focusStageCount}}</span>
          </div>

          <IsometricKahvehaneCanvas
            traders={{TRADERS}}
            openPositions={{CHIPS}}
            debts={{DEBTS}}
            openPnlByTrader={{{{ selo: -95, mehmet: 42, kemal: 0 }}}}
            recentLiqTraders={{{{ selo: NOW - 30_000 }}}}
            livePrices={{PRICES}}
            tefeciProfit={{420}}
            fxEvents={{[]}}
            activeDuel={{activeDuel}}
          />

          <YeraltiKahvehaneMap
            traders={{TRADERS}}
            openPositions={{CHIPS}}
            debts={{DEBTS}}
            livePrices={{PRICES}}
            fundingSnapshots={{[]}}
            binanceConnected={{true}}
            openPnlByTrader={{{{ selo: -95, mehmet: 42, kemal: 0 }}}}
            recentLiqTraders={{{{ selo: NOW - 30_000 }}}}
            onFocusStage={{() => setFocusStageCount((c) => c + 1)}}
          />
        </div>
      </LazyMotion>
    </MotionConfig>
  );
}}

createRoot(document.getElementById("root")!).render(<Harness />);
"""

    with tempfile.TemporaryDirectory(prefix="vis018_e2e_") as tmp:
        tmp_path = Path(tmp)
        entry_tsx = tmp_path / "harness.tsx"
        bundle_js = tmp_path / "bundle.js"
        entry_tsx.write_text(harness_tsx, encoding="utf-8")

        shutil.copytree(PUBLIC / "avatars", tmp_path / "avatars")
        shutil.copytree(PUBLIC / "audio", tmp_path / "audio")
        for extra in ("images", "ui", "scenes", "zones"):
            if (PUBLIC / extra).exists():
                shutil.copytree(PUBLIC / extra, tmp_path / extra)

        html = """<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <link rel="icon" href="data:," />
  <title>VIS-018 Harness</title>
  <style>
    body { margin: 0; background: #09090b; color: #fff; font-family: system-ui, sans-serif; }
    canvas { display: block; width: 100%; height: 380px; }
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
                    page.wait_for_selector('[data-testid="isometric-kahvehane-canvas"]', timeout=10_000)
                    page.wait_for_selector('[data-testid="kahvehane-zone-kaldirac_masasi"]', timeout=10_000)
                    page.wait_for_timeout(350)

                    def canvas_dataset() -> dict:
                        return page.evaluate(
                            """() => {
                                const c = document.querySelector('[data-testid="isometric-kahvehane-canvas"]');
                                return c ? { ...c.dataset } : {};
                            }"""
                        )

                    # --- 1. Clean table: no duel → no banner, no duel telemetry ---
                    assert page.query_selector('[data-testid="masa-duellosu-banner"]') is None, (
                        "A table without a live duel must stay visually clean"
                    )
                    clean_ds = canvas_dataset()
                    assert clean_ds.get("duelSymbol", "") == ""
                    assert clean_ds.get("duelRemainingSec", "") == ""
                    assert clean_ds.get("duelGoldenPulse", "") == ""

                    # --- 2. Live duel (42s): real banner content + telemetry, no golden pulse ---
                    page.click('[data-testid="set-duel-live"]')
                    page.wait_for_selector('[data-testid="masa-duellosu-banner"]', timeout=5_000)
                    page.wait_for_timeout(120)

                    banner = page.query_selector('[data-testid="masa-duellosu-banner"]')
                    assert banner is not None
                    assert banner.get_attribute("data-duel-symbol") == "BTC"
                    assert banner.get_attribute("data-duel-stake-pts") == "150"
                    assert banner.get_attribute("data-duel-golden-pulse") == "false"
                    remaining_live = int(banner.get_attribute("data-duel-remaining-sec") or "0")
                    assert 39 <= remaining_live <= 42, f"Unexpected live countdown: {remaining_live}"
                    banner_opacity = float(
                        page.evaluate(
                            """() => getComputedStyle(
                                document.querySelector('[data-testid="masa-duellosu-banner"]')
                            ).opacity"""
                        )
                    )
                    assert banner_opacity > 0.95, (
                        f"The banner must stay fully opaque (the golden pulse must never re-tween opacity): {banner_opacity}"
                    )
                    banner_text = page.inner_text('[data-testid="masa-duellosu-banner"]')
                    assert "MASA DÜELLOSU" in banner_text
                    assert "Kadikoylu" in banner_text and "Tahta Kemal" in banner_text
                    assert "150 pts" in banner_text
                    live_width = page.evaluate(
                        """() => parseFloat(
                            document.querySelector('[data-testid="masa-duellosu-progress"] > div').style.width
                        )"""
                    )
                    assert 20 <= live_width <= 45, f"Progress bar must track the real elapsed time: {live_width}"

                    live_ds = canvas_dataset()
                    assert live_ds.get("duelSymbol") == "BTC"
                    assert live_ds.get("duelGoldenPulse") == "false"
                    assert int(live_ds.get("duelRemainingSec", "0")) >= 39
                    assert live_ds.get("duelGoldenPulseWindowSec") == "10"

                    # --- 3. Final 7s: golden pulse on banner + real animated golden box-shadow ---
                    page.click('[data-testid="set-duel-final"]')
                    page.wait_for_timeout(160)
                    final_banner = page.query_selector('[data-testid="masa-duellosu-banner"]')
                    assert final_banner is not None
                    assert final_banner.get_attribute("data-duel-golden-pulse") == "true"
                    assert final_banner.get_attribute("data-duel-phase") == "final_seconds"
                    final_opacity = float(
                        page.evaluate(
                            """() => getComputedStyle(
                                document.querySelector('[data-testid="masa-duellosu-banner"]')
                            ).opacity"""
                        )
                    )
                    assert final_opacity > 0.95, (
                        f"Golden pulse must not fade the banner in/out: opacity={final_opacity}"
                    )
                    final_remaining = int(final_banner.get_attribute("data-duel-remaining-sec") or "0")
                    assert 5 <= final_remaining <= 10, f"Unexpected final countdown: {final_remaining}"

                    final_width = page.evaluate(
                        """() => parseFloat(
                            document.querySelector('[data-testid="masa-duellosu-progress"] > div').style.width
                        )"""
                    )
                    assert final_width > live_width, (
                        f"Progress must advance with the real clock: {live_width} -> {final_width}"
                    )

                    shadow_sample = page.evaluate(
                        """() => {
                            const el = document.querySelector('[data-testid="masa-duellosu-banner"] > div');
                            return el ? getComputedStyle(el).boxShadow : "";
                        }"""
                    )
                    assert "251, 191, 36" in shadow_sample, (
                        f"Golden pulse must animate a real golden glow: {shadow_sample!r}"
                    )
                    final_ds = canvas_dataset()
                    assert final_ds.get("duelGoldenPulse") == "true"
                    assert int(final_ds.get("duelRemainingSec", "99")) <= 10

                    # --- 4. Duel disappears → banner + telemetry fully cleared ---
                    page.click('[data-testid="set-duel-none"]')
                    page.wait_for_timeout(180)
                    assert page.query_selector('[data-testid="masa-duellosu-banner"]') is None, (
                        "Duel ended: no persistent visual clutter may remain on the table"
                    )
                    cleared_ds = canvas_dataset()
                    assert cleared_ds.get("duelSymbol", "") == ""
                    assert cleared_ds.get("duelRemainingSec", "") == ""
                    assert cleared_ds.get("duelGoldenPulse", "") == ""

                    # --- 5. Zone density + real camera focus bridge ---
                    zones = page.evaluate(
                        """() => {
                            const ids = ["kaldirac_masasi", "tefeci_masasi", "likidasyon_cukuru", "cay_ocagi"];
                            return ids.map((id) => {
                                const el = document.querySelector(`[data-testid="kahvehane-zone-${id}"]`);
                                return el
                                    ? {
                                          id,
                                          tier: el.getAttribute("data-zone-tier"),
                                          intensity: parseFloat(el.getAttribute("data-zone-intensity") || "0"),
                                          events: Number(el.getAttribute("data-zone-live-events") || 0),
                                          shadow: el.style.boxShadow,
                                      }
                                    : null;
                            });
                        }"""
                    )
                    by_id = {z["id"]: z for z in zones if z}
                    assert len(by_id) == 4, zones
                    # Selo is panicked with an overdue debt → liquidation pit; Mehmet has an open position.
                    assert by_id["likidasyon_cukuru"]["intensity"] > 0
                    assert by_id["kaldirac_masasi"]["intensity"] > 0
                    assert by_id["likidasyon_cukuru"]["shadow"] != "", "Busy zones must glow"
                    assert by_id["tefeci_masasi"]["tier"] == "quiet", by_id["tefeci_masasi"]
                    assert by_id["cay_ocagi"]["events"] == 0, by_id["cay_ocagi"]

                    # Clicking the liquidation pit must focus the panicked trader's real seat.
                    page.click('[data-testid="kahvehane-zone-focus-likidasyon_cukuru"]')
                    page.wait_for_timeout(220)
                    focus_ds = canvas_dataset()
                    assert focus_ds.get("focusSeat") == "selo", (
                        f"Zone click must focus the correct seat, got: {focus_ds}"
                    )
                    assert page.inner_text('[data-testid="focus-stage-count"]').strip() == "1", (
                        "Zone click must also scroll the 2.5D stage into view"
                    )

                    # Clicking the leverage table must move the camera to Mehmet.
                    page.click('[data-testid="kahvehane-zone-focus-kaldirac_masasi"]')
                    page.wait_for_timeout(220)
                    assert canvas_dataset().get("focusSeat") == "mehmet"

                    # An empty zone must never fake a focus.
                    last_focus = canvas_dataset().get("focusSeat")
                    empty_btn = page.query_selector('[data-testid="kahvehane-zone-focus-tefeci_masasi"]')
                    assert empty_btn is not None and empty_btn.is_disabled(), (
                        "Empty zones must be disabled — zero fake camera focus"
                    )
                    assert page.inner_text('[data-testid="focus-stage-count"]').strip() == "2"
                    assert canvas_dataset().get("focusSeat") == last_focus

                    context.close()

                    # --- MODE 2: prefers-reduced-motion: reduce ---
                    rm_context = browser.new_context(
                        viewport={"width": 1280, "height": 1000},
                        reduced_motion="reduce",
                    )
                    rm_page = rm_context.new_page()
                    rm_page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
                    rm_page.wait_for_selector('[data-testid="isometric-kahvehane-canvas"]', timeout=10_000)
                    rm_page.click('[data-testid="set-duel-final"]')
                    rm_page.wait_for_selector('[data-testid="masa-duellosu-banner"]', timeout=5_000)
                    rm_page.wait_for_timeout(160)
                    rm_banner = rm_page.query_selector('[data-testid="masa-duellosu-banner"]')
                    assert rm_banner is not None
                    assert rm_banner.get_attribute("data-duel-golden-pulse") == "true", (
                        "Reduced motion must still communicate the final seconds (static golden state)"
                    )
                    rm_ds = rm_page.evaluate(
                        """() => {
                            const c = document.querySelector('[data-testid="isometric-kahvehane-canvas"]');
                            return c ? { ...c.dataset } : {};
                        }"""
                    )
                    assert rm_ds.get("duelGoldenPulse") == "true"
                    rm_context.close()
                finally:
                    browser.close()
        finally:
            server.shutdown()
            server.server_close()

        assert page_errors == [], f"Uncaught page errors in VIS-018 E2E: {page_errors}"
        assert console_errors == [], f"Console errors in VIS-018 E2E: {console_errors}"
