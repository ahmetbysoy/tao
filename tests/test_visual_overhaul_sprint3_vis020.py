"""Sprint 3 · TODO-VIS-020 Regression Suite (Static + Deterministic Math + Real Chromium E2E).

Covers:
1. `battleRoomTelemetry.ts` — SAF/DETERMİNİSTİK efekt karar katmanı:
   - OBI süpürmesi yalnızca |OBI| >= 0.65 eşiği YENİ aşıldığında tetiklenir (ilk karede asla,
     baskın tarafta kalmaya devam ederken tekrar etmez).
   - Sonar dalgası yalnızca YENİ ve >= $50K gerçek likidasyonda oluşur; ilk gözlemde watermark
     kurulur, geçmiş olaylar ASLA yeniden oynatılmaz.
2. `OrderbookDepthVisualizer` — gerçek `depth20` OBI'sinden 600 ms neon süpürme + mobil
   touch-scrub (aynı veri, `touch-action: pan-y`, yatay taşma yok).
3. `LiquidationRadarVisualizer` — gerçek `!forceOrder@arr` olayından 800 ms dairesel sonar dalgası.
4. Mimari kısıtlar: yeni WS/REST hattı yok, ikinci `rAF`/`setInterval` yok, `prefers-reduced-motion`
   altında animasyon yerine statik iz.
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

_TAILWIND_CSS_CACHE = Path(tempfile.gettempdir()) / "vis020_tailwind.css"


def _strip_comments(src: str) -> str:
    src = re.sub(r"/\*[\s\S]*?\*/", "", src)
    src = re.sub(r"//.*", "", src)
    return src


def _ensure_tailwind_css() -> Path | None:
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


def test_vis020_static_contracts_no_new_data_line():
    util_src = _strip_comments((UTILS / "battleRoomTelemetry.ts").read_text(encoding="utf-8"))
    wall_src = _strip_comments((UTILS / "wallLifecycle.ts").read_text(encoding="utf-8"))
    depth_src = _strip_comments((COMPONENTS / "OrderbookDepthVisualizer.tsx").read_text(encoding="utf-8"))
    radar_src = _strip_comments((COMPONENTS / "LiquidationRadarVisualizer.tsx").read_text(encoding="utf-8"))
    app_src = _strip_comments(read_app_shell())

    # 1. Pure, deterministic decision layer
    assert "Math.random(" not in util_src
    assert "fetch(" not in util_src and "WebSocket" not in util_src
    for tok in (
        "export const OBI_SWEEP_THRESHOLD = 0.65",
        "export const OBI_SWEEP_DURATION_MS = 600",
        "export const SONAR_MIN_NOTIONAL_USDT = 50_000",
        "export const SONAR_WAVE_DURATION_MS = 800",
        "export function detectObiSweepCrossing",
        "export function selectFreshSonarPunches",
        "export function resolveBattleRoomEffectMode",
        "export function sonarIntensity01",
    ):
        assert tok in util_src, f"battleRoomTelemetry.ts missing VIS-020 token: {tok}"

    # 1b. Duvar yaşam döngüsü: aynı fiyat seviyesi anahtarı + kanıta dayalı SPOOF
    assert "Math.random(" not in wall_src and "Date.now(" not in wall_src, (
        "wallLifecycle.ts must stay pure/deterministic (no clock, no randomness)"
    )
    for tok in (
        "export const WALL_SHARE_MIN_PCT = 22",
        "export const WALL_SPOOF_MAX_LIFETIME_MS = 12_000",
        "export const WALL_MIN_FRAMES_FOR_SPOOF = 2",
        "export function advanceWallTracker",
        "export function wallWasConsumed",
        "export function isSpoofEvent",
        '"ÇEKİLDİ / SPOOF"',
        '"ÇEKİLDİ"',
        "evidence",
    ):
        assert tok in wall_src, f"wallLifecycle.ts missing VIS-020 maintenance token: {tok}"
    assert "maxBidQty" not in wall_src

    # 2. Depth visualiser reuses the EXISTING real subscription and canvas loop only
    assert "binanceStreamHub.subscribeDepth(" in depth_src, (
        "Depth sweep must derive from the existing real depth20 subscription"
    )
    assert "useCanvasLifecycle(" in depth_src
    assert "detectObiSweepCrossing(" in depth_src
    assert "advanceWallTracker(" in depth_src, (
        "Wall/spoof decisions must come from the price-level lifecycle tracker"
    )
    assert "maxBidQty" not in depth_src and "spoofIndex" not in depth_src, (
        "The old max-order-quantity comparison (spoof false positives) must be gone"
    )
    assert "prevObiRef.current = { symbol: sym, obi }" in depth_src, (
        "OBI reference must be symbol-keyed so a symbol switch cannot fake a crossing"
    )
    assert "sameLevelPrice(" in depth_src
    assert "resolveBattleRoomEffectMode(" in depth_src
    for forbidden in ("setInterval(", "requestAnimationFrame(", "Math.random(", "Math.pow("):
        assert forbidden not in depth_src, f"OrderbookDepthVisualizer must not add {forbidden}"
    for tok in (
        'data-testid="orderbook-depth-canvas"',
        'data-testid="depth-scrub-hint"',
        "touchAction: \"pan-y\"",
        "onPointerDown={handleScrubStart}",
        "onPointerMove={handleScrubMove}",
        "onPointerUp={handleScrubEnd}",
        "dataset.obiSweep =",
        "dataset.scrubPrice =",
    ):
        assert tok in depth_src, f"OrderbookDepthVisualizer.tsx missing VIS-020 token: {tok}"

    # 3. Radar sonar derives only from real forceOrder items, with a no-replay watermark
    assert "selectFreshSonarPunches(" in radar_src
    assert "sonarWatermarkRef" in radar_src
    assert "sonarPunchesRef" in radar_src
    for forbidden in ("setInterval(", "requestAnimationFrame(", "Math.random("):
        assert forbidden not in radar_src, f"LiquidationRadarVisualizer must not add {forbidden}"
    for tok in (
        'data-testid="liquidation-radar-canvas"',
        'data-testid="radar-sonar-legend"',
        "el.dataset.sonarPunchCount =",
        "el.dataset.sonarMode =",
        "sonarWaveProgress01(",
    ):
        assert tok in radar_src, f"LiquidationRadarVisualizer.tsx missing VIS-020 token: {tok}"

    # 4. Neither surface gained a new data source or lost its lazy split
    for src in (depth_src, radar_src):
        assert "wss://" not in src, "No new WebSocket endpoint may be introduced"
    assert re.search(r"const OrderbookDepthVisualizer = React\.lazy\(", app_src) is not None
    assert re.search(r"const LiquidationRadarVisualizer = React\.lazy\(", app_src) is not None


def test_vis020_deterministic_sweep_and_sonar_math():
    esbuild_bin = str(require_esbuild_and_playwright(ROOT))

    script_ts = f"""
import {{
  detectObiSweepCrossing,
  OBI_SWEEP_DURATION_MS,
  resolveDominantSide,
  resolveBattleRoomEffectMode,
  selectFreshSonarPunches,
  SONAR_MIN_NOTIONAL_USDT,
  SONAR_WAVE_DURATION_MS,
  sonarIntensity01,
  sonarWaveProgress01,
  sweepProgress01,
}} from {json.dumps(str(UTILS / "battleRoomTelemetry.ts"))};

const now = 1_760_000_000_000;

const liq = (over: Record<string, any>) => ({{
  id: "x", symbol: "BTCUSDT", notionalUsdt: 120_000, liquidatedSide: "LONG", timestampMs: now, ...over,
}});

// --- OBI sweep crossing ---
const firstFrame = detectObiSweepCrossing(null, 0.9, now);
const balancedToBid = detectObiSweepCrossing(0.2, 0.72, now);
const holdingBid = detectObiSweepCrossing(0.72, 0.75, now);
const bidToAsk = detectObiSweepCrossing(0.72, -0.70, now);
const backToBalanced = detectObiSweepCrossing(0.72, 0.1, now);
const edgeExact = detectObiSweepCrossing(0.0, 0.65, now);
const justUnder = detectObiSweepCrossing(0.0, 0.64, now);

// --- Sonar punches ---
const mountPass = selectFreshSonarPunches([liq({{ id: "old", notionalUsdt: 200_000, timestampMs: now - 30_000 }})], null, now);
const afterMount = selectFreshSonarPunches(
  [liq({{ id: "old", notionalUsdt: 200_000, timestampMs: now - 30_000 }})],
  mountPass.watermarkMs,
  now
);
const freshBig = selectFreshSonarPunches(
  [liq({{ id: "new", notionalUsdt: 120_000, timestampMs: now - 100 }}), liq({{ id: "old", notionalUsdt: 200_000, timestampMs: now - 30_000 }})],
  mountPass.watermarkMs,
  now
);
const freshSmall = selectFreshSonarPunches(
  [liq({{ id: "small", notionalUsdt: 20_000, timestampMs: now - 400 }})],
  freshBig.watermarkMs,
  now
);
// GELECEK zaman damgası: yeni likidasyon SAYILMAZ, watermark'ı da ileri taşımaz
const futureBig = selectFreshSonarPunches(
  [liq({{ id: "future", notionalUsdt: 900_000, timestampMs: now + 5_000 }})],
  freshBig.watermarkMs,
  now
);
const afterFutureReal = selectFreshSonarPunches(
  [liq({{ id: "real", notionalUsdt: 150_000, timestampMs: now - 50 }})],
  futureBig.watermarkMs,
  now
);
const staleBig = selectFreshSonarPunches(
  [liq({{ id: "stale", notionalUsdt: 900_000, timestampMs: now - 20_000 }})],
  now - 60_000,
  now
);
const manyBig = selectFreshSonarPunches(
  [
    liq({{ id: "a", notionalUsdt: 60_000, timestampMs: now - 90 }}),
    liq({{ id: "b", notionalUsdt: 70_000, timestampMs: now - 80 }}),
    liq({{ id: "c", notionalUsdt: 80_000, timestampMs: now - 70 }}),
    liq({{ id: "d", notionalUsdt: 90_000, timestampMs: now - 60 }}),
    liq({{ id: "e", notionalUsdt: 95_000, timestampMs: now - 50 }}),
  ],
  now - 1_000,
  now
);
const noReplay = selectFreshSonarPunches(
  [liq({{ id: "e", notionalUsdt: 95_000, timestampMs: now - 50 }})],
  manyBig.watermarkMs,
  now
);

console.log(
  JSON.stringify({{
    now,
    firstFrame,
    balancedToBid,
    holdingBid,
    bidToAsk,
    backToBalanced,
    edgeExact,
    justUnder,
    dominantBid: resolveDominantSide(0.65),
    dominantBalanced: resolveDominantSide(0.5),
    dominantAsk: resolveDominantSide(-0.66),
    mountPass,
    afterMount,
    freshBig,
    freshSmall,
    futureBig,
    afterFutureReal,
    staleBig,
    manyBig,
    noReplay,
    sweepAt0: sweepProgress01(now, now),
    sweepAt300: sweepProgress01(now, now + 300),
    sweepAfter: sweepProgress01(now, now + OBI_SWEEP_DURATION_MS + 50),
    waveAt400: sonarWaveProgress01(now, now + 400),
    waveAfter: sonarWaveProgress01(now, now + SONAR_WAVE_DURATION_MS + 1),
    intensitySmall: sonarIntensity01(49_999),
    intensityMin: sonarIntensity01(SONAR_MIN_NOTIONAL_USDT),
    intensityWhale: sonarIntensity01(1_000_000),
    modeSweep: resolveBattleRoomEffectMode("high", false),
    modeReduced: resolveBattleRoomEffectMode("high", true),
    modeLowPower: resolveBattleRoomEffectMode("low", false),
  }})
);
"""

    with tempfile.TemporaryDirectory(prefix="vis020_math_") as tmp:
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

    # OBI sweep: yalnızca yeni eşik geçişi
    assert data["firstFrame"] is None, "İlk karede süpürme tetiklenmemeli (sahte efekt yok)"
    assert data["balancedToBid"]["side"] == "bid"
    assert data["balancedToBid"]["intensity01"] == 0.2  # (0.72-0.65)/0.35
    assert data["holdingBid"] is None, "Baskın tarafta kalmak yeniden tetiklememeli"
    assert data["bidToAsk"]["side"] == "ask"
    assert data["backToBalanced"] is None
    assert data["edgeExact"] is not None, "Tam eşik (0.65) geçiş sayılmalı"
    assert data["edgeExact"]["intensity01"] == 0
    assert data["justUnder"] is None
    assert data["dominantBid"] == "bid" and data["dominantAsk"] == "ask"
    assert data["dominantBalanced"] == "balanced"
    assert data["sweepAt0"] == 0 and 0.4 < data["sweepAt300"] < 0.6 and data["sweepAfter"] == 1

    # Sonar: yalnızca yeni ve >= $50K
    assert data["mountPass"]["punches"] == [], "Açılışta geçmiş olay yeniden oynatılmamalı"
    assert data["mountPass"]["watermarkMs"] == data["now"] - 30_000
    assert data["afterMount"]["punches"] == []
    assert len(data["freshBig"]["punches"]) == 1
    assert data["freshBig"]["punches"][0]["id"] == "new"
    assert data["freshBig"]["punches"][0]["notionalUsdt"] == 120_000
    assert data["freshSmall"]["punches"] == [], "$50K altı likidasyon dalga üretmemeli"
    assert data["staleBig"]["punches"] == [], "5 saniyeden eski olay dalga üretmemeli"
    assert len(data["manyBig"]["punches"]) == 3, "Aynı anda en fazla 3 dalga"
    assert data["manyBig"]["punches"][0]["id"] == "e", "En yeni olay önce gelmeli"
    assert data["noReplay"]["punches"] == [], "Tüketilen olay watermark ile tekrar etmemeli"
    assert data["manyBig"]["watermarkMs"] == data["now"] - 50

    # Gelecek zaman damgası: ne vuruş üretir ne de watermark'ı ileri taşır
    assert data["futureBig"]["punches"] == [], "Gelecek damgalı olay yeni likidasyon sayılamaz"
    assert data["futureBig"]["watermarkMs"] == data["now"] - 100, (
        "Gelecek damgalı olay watermark'ı ileri taşımamalı"
    )
    assert len(data["afterFutureReal"]["punches"]) == 1, (
        "Gelecek damgalı olay sonraki GERÇEK likidasyonu susturmamalı"
    )
    assert data["afterFutureReal"]["punches"][0]["id"] == "real"

    assert 0.4 < data["waveAt400"] < 0.6 and data["waveAfter"] == 1
    assert data["intensitySmall"] == 0
    assert 0.4 <= data["intensityMin"] < 0.5
    assert data["intensityWhale"] == 1
    assert data["modeSweep"] == "sweep"
    assert data["modeReduced"] == "static"
    assert data["modeLowPower"] == "static"


def test_vis020_wall_lifecycle_price_level_tracking():
    """Spoof kararı AYNI fiyat seviyesinin yaşam döngüsünden gelir; kanıt yoksa SPOOF denmez."""
    esbuild_bin = str(require_esbuild_and_playwright(ROOT))

    script_ts = f"""
import {{
  advanceWallTracker,
  emptyWallTracker,
  isSpoofEvent,
  WALL_SHARE_MIN_PCT,
  WALL_SPOOF_MAX_LIFETIME_MS,
}} from {json.dumps(str(UTILS / "wallLifecycle.ts"))};

const t0 = 1_760_000_000_000;
const lvl = (price: number, qty: number) => ({{ price, qty }});

// --- A) En büyük emir BAŞKA seviyeye taşınır: spoof üretilmemeli ---
const a1 = advanceWallTracker(emptyWallTracker(), {{
  side: "bid", levels: [lvl(61000, 300), lvl(60999, 100), lvl(60998, 100)], sideTotalQty: 500, bestPrice: 61000, tsMs: t0,
}});
const a2 = advanceWallTracker(a1.state, {{
  side: "bid", levels: [lvl(61000, 300), lvl(60999, 100), lvl(60997, 700)], sideTotalQty: 1100, bestPrice: 61000, tsMs: t0 + 1000,
}});
const a3 = advanceWallTracker(a2.state, {{
  side: "bid", levels: [lvl(61000, 300), lvl(60997, 700)], sideTotalQty: 1000, bestPrice: 61000, tsMs: t0 + 2000,
}});

// --- B) Aynı seviyede duvar oluşup GERİ ÇEKİLDİ (seviye hâlâ geçerli) → kanıtlı SPOOF ---
const b1 = advanceWallTracker(emptyWallTracker(), {{
  side: "bid", levels: [lvl(61000, 600), lvl(60999, 100)], sideTotalQty: 800, bestPrice: 61000, tsMs: t0,
}});
const b2 = advanceWallTracker(b1.state, {{
  side: "bid", levels: [lvl(61000, 600), lvl(60999, 100)], sideTotalQty: 800, bestPrice: 61000, tsMs: t0 + 700,
}});
const b3 = advanceWallTracker(b2.state, {{
  side: "bid", levels: [lvl(61000, 40), lvl(60999, 100)], sideTotalQty: 300, bestPrice: 61000, tsMs: t0 + 1500,
}});

// --- C) Seviye tamamen kayboldu (tükendi/gerçekleşti olabilir) → SPOOF DEĞİL ---
const c1 = advanceWallTracker(emptyWallTracker(), {{
  side: "bid", levels: [lvl(61000, 600), lvl(60999, 100)], sideTotalQty: 800, bestPrice: 61000, tsMs: t0,
}});
const c2 = advanceWallTracker(c1.state, {{
  side: "bid", levels: [lvl(60999, 100), lvl(60998, 90)], sideTotalQty: 400, bestPrice: 60999, tsMs: t0 + 800,
}});

// --- D) Tek karede görünen duvar (kanıt yetersiz: 2 kare gerekli) ---
const d1 = advanceWallTracker(emptyWallTracker(), {{
  side: "ask", levels: [lvl(61010, 500), lvl(61011, 100)], sideTotalQty: 700, bestPrice: 61010, tsMs: t0,
}});
const d2 = advanceWallTracker(d1.state, {{
  side: "ask", levels: [lvl(61010, 30), lvl(61011, 100)], sideTotalQty: 200, bestPrice: 61010, tsMs: t0 + 300,
}});

// --- E) Uzun ömürlü duvar (sabırlı emir) → spoof değil ---
const e1 = advanceWallTracker(emptyWallTracker(), {{
  side: "bid", levels: [lvl(61000, 900), lvl(60999, 100)], sideTotalQty: 1200, bestPrice: 61000, tsMs: t0,
}});
const e2 = advanceWallTracker(e1.state, {{
  side: "bid", levels: [lvl(61000, 900), lvl(60999, 100)], sideTotalQty: 1200, bestPrice: 61000, tsMs: t0 + 4000,
}});
const e3 = advanceWallTracker(e2.state, {{
  side: "bid", levels: [lvl(61000, 50), lvl(60999, 100)], sideTotalQty: 300, bestPrice: 61000, tsMs: t0 + WALL_SPOOF_MAX_LIFETIME_MS + 5_000,
}});

// --- F) Aynı seviyede BÜYÜME ---
const f1 = advanceWallTracker(emptyWallTracker(), {{
  side: "ask", levels: [lvl(61010, 300), lvl(61011, 100)], sideTotalQty: 600, bestPrice: 61010, tsMs: t0,
}});
const f2 = advanceWallTracker(f1.state, {{
  side: "ask", levels: [lvl(61010, 600), lvl(61011, 100)], sideTotalQty: 900, bestPrice: 61010, tsMs: t0 + 600,
}});

// --- G) Kayan nokta toleransı: aynı seviye mikro farkla eşleşmeli (yeni duvar sanılmamalı) ---
const g1 = advanceWallTracker(emptyWallTracker(), {{
  side: "bid", levels: [lvl(61000.00000000001, 400), lvl(60999, 100)], sideTotalQty: 600, bestPrice: 61000, tsMs: t0,
}});
const g2 = advanceWallTracker(g1.state, {{
  side: "bid", levels: [lvl(61000.00000000002, 400), lvl(60999, 100)], sideTotalQty: 600, bestPrice: 61000, tsMs: t0 + 500,
}});

console.log(JSON.stringify({{
  a1: a1.event, a2: a2.event, a3: a3.event,
  b1: b1.event, b2: b2.event, b3: b3.event,
  c1: c1.event, c2: c2.event,
  d1: d1.event, d2: d2.event,
  e1: e1.event, e2: e2.event, e3: e3.event,
  f1: f1.event, f2: f2.event,
  g1: g1.event, g2: g2.event,
  spoofB: isSpoofEvent(b3.event),
  spoofC: isSpoofEvent(c2.event),
  spoofD: isSpoofEvent(d2.event),
  spoofE: isSpoofEvent(e3.event),
  spoofA: isSpoofEvent(a2.event) || isSpoofEvent(a3.event),
  wallsAfterA: a3.state.walls.length,
  minShare: WALL_SHARE_MIN_PCT,
}}));
"""

    with tempfile.TemporaryDirectory(prefix="vis020_wall_") as tmp:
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

    # A) 300/500 = %60 duvar oluşur; en büyük emir 60997'ye taşındığında SPOOF üretilmez
    assert data["a1"]["action"] == "OLUŞTU"
    assert data["a1"]["price"] == 61000
    assert data["a1"]["sharePct"] == 60
    # 60997'de YENİ bir duvar oluşur (bu meşru bir "OLUŞTU" olayıdır) — ama 61000 duvarı
    # hâlâ yerinde olduğu için "çekildi/spoof" ASLA üretilmemeli.
    assert data["a2"]["action"] == "OLUŞTU", data["a2"]
    assert data["a2"]["price"] == 60997
    assert data["a3"] is None, "Değişmeyen defter yeni olay üretmemeli"
    assert data["spoofA"] is False, "Yer değiştiren en büyük emir spoof etiketi üretmemeli"

    # B) Aynı seviyede çökme + fiyat seviyeye ulaşmamış → kanıtlı SPOOF
    assert data["b1"]["action"] == "OLUŞTU"
    assert data["b2"] is None
    assert data["b3"]["action"] == "ÇEKİLDİ / SPOOF", data["b3"]
    assert data["b3"]["evidence"] == "pull"
    assert data["b3"]["price"] == 61000
    assert data["spoofB"] is True

    # C) Seviye tamamen kayboldu → yalnızca ÇEKİLDİ (spoof kanıtı yok)
    assert data["c2"]["action"] == "ÇEKİLDİ", data["c2"]
    assert data["c2"]["evidence"] == "consumed"
    assert data["spoofC"] is False, "Tükenmiş olabilecek duvar spoof sayılmamalı"

    # D) Tek karede görünen duvar spoof sayılmaz (kanıt eşiği 2 kare)
    assert data["d2"]["action"] == "ÇEKİLDİ", data["d2"]
    assert data["spoofD"] is False

    # E) 12 saniyeden uzun yaşayan duvar spoof değil
    assert data["e3"]["action"] == "ÇEKİLDİ", data["e3"]
    assert data["spoofE"] is False

    # F) Aynı seviyede büyüme
    assert data["f1"]["action"] == "OLUŞTU"
    assert data["f2"]["action"] == "BÜYÜDÜ"
    assert data["f2"]["price"] == 61010

    # G) Kayan nokta toleransı: aynı seviye yeniden "oluştu" sanılmamalı
    assert data["g1"]["action"] == "OLUŞTU"
    assert data["g2"] is None
    assert data["wallsAfterA"] == 2  # 61000 + 60997 (yeni duvar) — hareket takip edilir
    assert data["minShare"] == 22


def test_vis020_chromium_e2e_sweep_sonar_and_touch_scrub():
    esbuild_bin = str(require_esbuild_and_playwright(ROOT))
    from playwright.sync_api import sync_playwright

    harness_tsx = f"""
import React, {{ useCallback, useState }} from "react";
import {{ createRoot }} from "react-dom/client";
import {{ LazyMotion, MotionConfig, domMax }} from "framer-motion";
import {{ OrderbookDepthVisualizer }} from {json.dumps(str(COMPONENTS / "OrderbookDepthVisualizer.tsx"))};
import {{ LiquidationRadarVisualizer }} from {json.dumps(str(COMPONENTS / "LiquidationRadarVisualizer.tsx"))};
import {{ binanceStreamHub }} from {json.dumps(str(UTILS / "binanceStreamHub.ts"))};

const NOW = Date.now();

// Test köprüsü: bileşenin GERÇEK aboneliğine (subscribeDepth) gerçek şekilli depth20 kareleri iter.
(window as any).__taoPushDepth = (frame: any) => {{
  (binanceStreamHub as any).depthListeners.forEach((fn: any) => fn(frame));
}};
// Test köprüsü: açık fiyat seviyeleriyle kare iter (duvar yaşam döngüsü senaryoları için).
(window as any).__taoPushLevels = (symbol: string, bids: number[][], asks: number[][], tsMs: number) => {{
  const mk = (rows: number[][]) => rows.map(([price, qty]) => ({{ price, qty }}));
  (window as any).__taoPushDepth({{ symbol, bids: mk(bids), asks: mk(asks), tsMs }});
}};

function depthFrame(bidVol: number, askVol: number, tsMs: number) {{
  const mk = (total: number, base: number) => {{
    const parts = [];
    for (let i = 0; i < 14; i++) {{
      parts.push({{ price: base + i * 0.5, qty: total / 14 }});
    }}
    return parts;
  }};
  return {{
    symbol: "BTCUSDT",
    bids: mk(bidVol, 61000),
    asks: mk(askVol, 61010),
    tsMs,
  }};
}}
(window as any).__taoDepthFrame = depthFrame;

function Harness() {{
  const [symbol, setSymbol] = useState<"BTCUSDT" | "ETHUSDT">("BTCUSDT");
  // Açılışta 30 saniye ÖNCEKİ gerçek şekilli $200K olay var → sonar bunu yeniden oynatmamalı
  const [items, setItems] = useState<any[]>([
    {{ id: "old-whale", symbol: "ETHUSDT", liquidatedSide: "LONG", notionalUsdt: 200_000, price: 3200, tier: "impact", timestampMs: NOW - 30_000 }},
  ]);

  const pushLiq = useCallback((id: string, notional: number) => {{
    setItems((prev) => [
      {{ id, symbol: "SOLUSDT", liquidatedSide: "SHORT", notionalUsdt: notional, price: 145.2, tier: "impact", timestampMs: Date.now() }},
      ...prev,
    ]);
  }}, []);

  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={{domMax}}>
        <div className="min-h-screen space-y-3 bg-zinc-950 p-3 text-white">
          <div className="flex flex-wrap gap-2">
            <button data-testid="push-liq-120k" onClick={{() => pushLiq("new-120k", 120_000)}}>120K</button>
            <button data-testid="push-liq-20k" onClick={{() => pushLiq("new-20k", 20_000)}}>20K</button>
            <button data-testid="push-liq-400k" onClick={{() => pushLiq("new-400k", 400_000)}}>400K</button>
            <button data-testid="switch-symbol" onClick={{() => setSymbol((s) => (s === "BTCUSDT" ? "ETHUSDT" : "BTCUSDT"))}}>
              SYMBOL
            </button>
          </div>

          <OrderbookDepthVisualizer symbol={{symbol}} fundingSnapshots={{[]}} openPositions={{[]}} />

          <LiquidationRadarVisualizer items={{items}} binanceConnected={{true}} cumulativeUsdt={{1_450_000}} />
        </div>
      </LazyMotion>
    </MotionConfig>
  );
}}

createRoot(document.getElementById("root")!).render(<Harness />);
"""

    with tempfile.TemporaryDirectory(prefix="vis020_e2e_") as tmp:
        tmp_path = Path(tmp)
        entry_tsx = tmp_path / "harness.tsx"
        bundle_js = tmp_path / "bundle.js"
        entry_tsx.write_text(harness_tsx, encoding="utf-8")

        for extra in ("avatars", "audio", "images", "ui", "scenes", "zones"):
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
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <link rel="icon" href="data:," />
  <title>VIS-020 Harness</title>
  %s
  <script>
    // Ağ trafiği yok: hub'ın gerçek WS'i no-op'a bağlanır, kareler test köprüsünden gelir.
    window.WebSocket = function () {
      this.close = function () {};
      this.send = function () {};
      this.readyState = 1;
      this.addEventListener = function () {};
    };
  </script>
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

        class QuietServer(socketserver.TCPServer):
            allow_reuse_address = True

            def handle_error(self, request, client_address):  # pragma: no cover
                pass

        server = QuietServer(
            ("127.0.0.1", 0),
            functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(tmp_path)),
        )
        port = server.server_address[1]
        threading.Thread(target=server.serve_forever, daemon=True).start()

        page_errors: list[str] = []
        console_errors: list[str] = []

        def push_frame(page, bid_vol: float, ask_vol: float) -> None:
            page.evaluate(
                """([bidVol, askVol]) => {
                    const f = window.__taoDepthFrame(bidVol, askVol, Date.now());
                    window.__taoPushDepth(f);
                }""",
                [bid_vol, ask_vol],
            )

        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(headless=True)
                try:
                    context = browser.new_context(viewport={"width": 1280, "height": 1100})
                    page = context.new_page()
                    page.on(
                        "console",
                        lambda msg: console_errors.append(msg.text) if msg.type == "error" else None,
                    )
                    page.on("pageerror", lambda err: page_errors.append(str(err)))
                    page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
                    page.wait_for_selector('[data-testid="orderbook-depth-canvas"]', timeout=10_000)
                    page.wait_for_selector('[data-testid="liquidation-radar-canvas"]', timeout=10_000)
                    page.locator('[data-testid="orderbook-depth-canvas"]').scroll_into_view_if_needed()
                    page.wait_for_timeout(400)

                    # --- 1. Açılışta geçmiş $200K olay sonar dalgası ÜRETMEZ ---
                    radar_mount = page.evaluate(
                        """() => {
                            const el = document.querySelector('[data-testid="liquidation-radar-canvas"]');
                            return {
                                count: el.dataset.sonarPunchCount ?? "",
                                last: el.dataset.sonarLastNotional ?? "",
                                legend: document.querySelector('[data-testid="radar-sonar-legend"]').innerText,
                            };
                        }"""
                    )
                    assert radar_mount["count"] in ("", "0"), (
                        f"Mount must not replay historic liquidations: {radar_mount}"
                    )
                    assert radar_mount["last"] == ""
                    assert "50K" in radar_mount["legend"].upper().replace("$50K", "50K")

                    # --- 2. $50K altı yeni olay dalga üretmez ---
                    page.click('[data-testid="push-liq-20k"]')
                    page.wait_for_timeout(350)
                    assert page.evaluate(
                        """() => document.querySelector('[data-testid="liquidation-radar-canvas"]').dataset.sonarPunchCount ?? "" """
                    ) in ("", "0")

                    # --- 3. Yeni $120K gerçek olay → 800ms sonar dalgası ---
                    page.click('[data-testid="push-liq-120k"]')
                    page.wait_for_timeout(250)
                    sonar = page.evaluate(
                        """() => {
                            const el = document.querySelector('[data-testid="liquidation-radar-canvas"]');
                            return {
                                count: el.dataset.sonarPunchCount,
                                last: el.dataset.sonarLastNotional,
                                mode: el.dataset.sonarMode,
                                min: el.dataset.sonarMinNotional,
                                waveMs: el.dataset.sonarWaveMs,
                            };
                        }"""
                    )
                    assert sonar["count"] == "1", sonar
                    assert sonar["last"] == "120000", sonar
                    assert sonar["mode"] == "sweep", sonar
                    assert sonar["min"] == "50000"
                    assert sonar["waveMs"] == "800"

                    # Dalga ömrünü tamamlayınca temizlenir (kalıcı sahte vuruş yok)
                    page.wait_for_selector(
                        '[data-testid="liquidation-radar-canvas"]', timeout=5_000
                    )
                    page.wait_for_timeout(1_200)
                    assert page.evaluate(
                        """() => document.querySelector('[data-testid="liquidation-radar-canvas"]').dataset.sonarPunchCount"""
                    ) == "0"

                    # --- 4. Depth: OBI eşik geçişi → neon süpürme (yalnızca YENİ geçişte) ---
                    push_frame(page, 100, 100)  # dengeli (OBI 0) — ilk kare
                    page.wait_for_timeout(120)
                    first_sweep = page.evaluate(
                        """() => document.querySelector('[data-testid="orderbook-depth-canvas"]').dataset.obiSweep ?? "" """
                    )
                    assert first_sweep in ("", "none"), (
                        f"İlk karede süpürme tetiklenmemeli, gelen: {first_sweep}"
                    )

                    push_frame(page, 614.29, 100)  # OBI +0.72 → BID baskın
                    page.wait_for_timeout(120)
                    sweep_bid = page.evaluate(
                        """() => {
                            const el = document.querySelector('[data-testid="orderbook-depth-canvas"]');
                            return {
                                side: el.dataset.obiSweep,
                                intensity: el.dataset.obiSweepIntensity,
                                mode: el.dataset.obiSweepMode,
                                durMs: el.dataset.obiSweepDurationMs,
                            };
                        }"""
                    )
                    assert sweep_bid["side"] == "bid", sweep_bid
                    assert sweep_bid["mode"] == "sweep"
                    assert sweep_bid["durMs"] == "600"
                    assert abs(float(sweep_bid["intensity"]) - 0.2) < 0.02, sweep_bid

                    # Süpürme bittikten sonra baskın tarafta kalmak YENİDEN tetiklemez
                    page.wait_for_timeout(750)
                    assert page.evaluate(
                        """() => document.querySelector('[data-testid="orderbook-depth-canvas"]').dataset.obiSweep"""
                    ) == "none"
                    push_frame(page, 700, 100)  # hâlâ BID baskın (0.75)
                    page.wait_for_timeout(200)
                    assert page.evaluate(
                        """() => document.querySelector('[data-testid="orderbook-depth-canvas"]').dataset.obiSweep"""
                    ) == "none", "Baskın tarafta kalmak süpürmeyi tekrar tetiklememeli"

                    # Dengeliden ASK baskınlığa geçiş → yeni süpürme
                    push_frame(page, 100, 100)
                    page.wait_for_timeout(80)
                    push_frame(page, 100, 566.67)  # OBI -0.70
                    page.wait_for_timeout(150)
                    assert page.evaluate(
                        """() => document.querySelector('[data-testid="orderbook-depth-canvas"]').dataset.obiSweep"""
                    ) == "ask"

                    # --- 4b. Sembol değişimi: başka sembolün OBI'si referans ALINMAZ ---
                    page.wait_for_timeout(700)  # BTC ask süpürmesi bitsin
                    page.click('[data-testid="switch-symbol"]')  # → ETHUSDT
                    page.wait_for_timeout(200)
                    page.evaluate(
                        """() => window.__taoPushDepth(window.__taoDepthFrame(100, 700, Date.now()))"""
                    )
                    page.evaluate(
                        """() => { const f = window.__taoDepthFrame(100, 700, Date.now()); f.symbol = "ETHUSDT"; window.__taoPushDepth(f); }"""
                    )
                    page.wait_for_timeout(200)
                    cross = page.evaluate(
                        """() => document.querySelector('[data-testid="orderbook-depth-canvas"]').dataset.obiSweep"""
                    )
                    assert cross in ("", "none"), (
                        f"Sembol değişiminde önceki sembolün OBI'si sahte süpürme üretmemeli: {cross}"
                    )
                    # Aynı sembol içinde (ETH) önce dengeli kare, sonra ask baskınlığı →
                    # geçiş tespiti hâlâ çalışıyor (referans sıfırlama tespiti öldürmüyor)
                    page.evaluate(
                        """() => { const f = window.__taoDepthFrame(100, 100, Date.now()); f.symbol = "ETHUSDT"; window.__taoPushDepth(f); }"""
                    )
                    page.wait_for_timeout(120)
                    page.evaluate(
                        """() => { const f = window.__taoDepthFrame(100, 617, Date.now()); f.symbol = "ETHUSDT"; window.__taoPushDepth(f); }"""
                    )
                    page.wait_for_timeout(150)
                    assert page.evaluate(
                        """() => document.querySelector('[data-testid="orderbook-depth-canvas"]').dataset.obiSweep"""
                    ) == "ask"

                    # --- 4c. Duvar yaşam döngüsü: aynı fiyat seviyesi + kanıta dayalı spoof ---
                    push_levels = lambda bids, asks: page.evaluate(
                        """([bids, asks]) => window.__taoPushLevels("ETHUSDT", bids, asks, Date.now())""",
                        [bids, asks],
                    )

                    # W1: 3000 seviyesinde %85 pay ile duvar oluşur
                    push_levels([[3000, 600], [2999, 100]], [[3010, 100], [3011, 100]])
                    page.wait_for_timeout(160)
                    w1 = page.evaluate(
                        """() => {
                            const el = document.querySelector('[data-testid="orderbook-depth-canvas"]');
                            return { action: el.dataset.wallEvent, price: el.dataset.wallEventPrice, evidence: el.dataset.wallEventEvidence };
                        }"""
                    )
                    assert w1["action"] == "OLUŞTU", w1
                    assert w1["price"] == "3000.00" or float(w1["price"]) == 3000.0, w1

                    # W2: en büyük emir BAŞKA seviyeye taşınır → "ÇEKİLDİ / SPOOF" üretilmemeli
                    push_levels([[3000, 600], [2997, 900]], [[3010, 100], [3011, 100]])
                    page.wait_for_timeout(160)
                    w2 = page.evaluate(
                        """() => document.querySelector('[data-testid="orderbook-depth-canvas"]').dataset.wallEvent"""
                    )
                    assert w2 != "ÇEKİLDİ / SPOOF", (
                        "Yer değiştiren en büyük emir spoof etiketi üretmemeli"
                    )

                    # W3: AYNI seviyede (3000) miktar çöker, fiyat seviyeye ulaşmamış → kanıtlı SPOOF
                    push_levels([[3000, 40], [2997, 900]], [[3010, 100], [3011, 100]])
                    page.wait_for_timeout(160)
                    w3 = page.evaluate(
                        """() => {
                            const el = document.querySelector('[data-testid="orderbook-depth-canvas"]');
                            return { action: el.dataset.wallEvent, price: el.dataset.wallEventPrice, evidence: el.dataset.wallEventEvidence, lifeMs: el.dataset.wallEventLifetimeMs };
                        }"""
                    )
                    assert w3["action"] == "ÇEKİLDİ / SPOOF", w3
                    assert w3["evidence"] == "pull", w3
                    assert float(w3["price"]) == 3000.0, w3

                    # W4: seviye TAMAMEN kaybolur (tükendi olabilir) → yalnızca "ÇEKİLDİ"
                    push_levels([[2996, 900]], [[3010, 100], [3011, 100]])
                    page.wait_for_timeout(160)
                    w4 = page.evaluate(
                        """() => {
                            const el = document.querySelector('[data-testid="orderbook-depth-canvas"]');
                            return { action: el.dataset.wallEvent, evidence: el.dataset.wallEventEvidence };
                        }"""
                    )
                    assert w4["action"] == "ÇEKİLDİ", w4
                    assert w4["evidence"] == "consumed", w4

                    # --- 5. Touch-scrub: gerçek derinlikten fiyat/derinlik okuma ---
                    box = page.locator('[data-testid="orderbook-depth-canvas"]').bounding_box()
                    assert box is not None
                    page.mouse.move(box["x"] + box["width"] * 0.25, box["y"] + box["height"] * 0.6)
                    page.mouse.down()
                    page.mouse.move(box["x"] + box["width"] * 0.22, box["y"] + box["height"] * 0.6, steps=4)
                    page.wait_for_timeout(220)
                    scrub = page.evaluate(
                        """() => {
                            const el = document.querySelector('[data-testid="orderbook-depth-canvas"]');
                            return {
                                active: el.dataset.scrubActive,
                                price: el.dataset.scrubPrice,
                                cum: el.dataset.scrubCum,
                                side: el.dataset.scrubSide,
                                touchAction: getComputedStyle(el).touchAction,
                            };
                        }"""
                    )
                    assert scrub["active"] == "true", scrub
                    assert scrub["side"] == "bid", scrub
                    assert float(scrub["price"]) > 0 and float(scrub["cum"]) > 0, scrub
                    assert scrub["touchAction"] == "pan-y", (
                        "Scrub must keep vertical page scrolling (touch-action: pan-y)"
                    )
                    page.mouse.up()
                    page.wait_for_timeout(260)
                    assert page.evaluate(
                        """() => document.querySelector('[data-testid="orderbook-depth-canvas"]').dataset.scrubActive"""
                    ) == "false"

                    page.screenshot(path=str(ROOT / "qa-artifacts" / "vis020_desktop_war_room.png"), full_page=True)
                    context.close()

                    # --- MODE 2: prefers-reduced-motion: reduce → animasyon yerine statik iz ---
                    rm_context = browser.new_context(
                        viewport={"width": 1280, "height": 1100}, reduced_motion="reduce"
                    )
                    rm_page = rm_context.new_page()
                    rm_page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
                    rm_page.wait_for_selector('[data-testid="orderbook-depth-canvas"]', timeout=10_000)
                    rm_page.wait_for_timeout(200)
                    push_frame(rm_page, 100, 100)
                    rm_page.wait_for_timeout(80)
                    push_frame(rm_page, 800, 100)  # OBI +0.78
                    rm_page.wait_for_timeout(150)
                    rm_state = rm_page.evaluate(
                        """() => {
                            const el = document.querySelector('[data-testid="orderbook-depth-canvas"]');
                            return { side: el.dataset.obiSweep, mode: el.dataset.obiSweepMode };
                        }"""
                    )
                    assert rm_state["side"] == "bid", rm_state
                    assert rm_state["mode"] == "static", (
                        "Reduced motion must swap the animated sweep for a static edge"
                    )
                    rm_page.click('[data-testid="push-liq-400k"]')
                    rm_page.wait_for_timeout(250)
                    rm_sonar = rm_page.evaluate(
                        """() => {
                            const el = document.querySelector('[data-testid="liquidation-radar-canvas"]');
                            return { count: el.dataset.sonarPunchCount, mode: el.dataset.sonarMode };
                        }"""
                    )
                    assert rm_sonar["count"] == "1", rm_sonar
                    assert rm_sonar["mode"] == "static", rm_sonar
                    rm_context.close()

                    # --- MODE 3: Mobil 390×844 → touch-scrub yatay sayfa kaydırmayı bozmaz ---
                    m_context = browser.new_context(
                        viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True
                    )
                    m_page = m_context.new_page()
                    m_page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
                    m_page.wait_for_selector('[data-testid="orderbook-depth-canvas"]', timeout=10_000)
                    m_page.locator('[data-testid="orderbook-depth-canvas"]').scroll_into_view_if_needed()
                    push_frame(m_page, 100, 100)
                    m_page.wait_for_timeout(100)
                    push_frame(m_page, 650, 100)
                    m_page.wait_for_timeout(200)
                    m_overflow = m_page.evaluate(
                        """() => ({
                            scrollW: document.documentElement.scrollWidth,
                            clientW: document.documentElement.clientWidth,
                            overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
                            hint: Boolean(document.querySelector('[data-testid="depth-scrub-hint"]')),
                            sweep: document.querySelector('[data-testid="orderbook-depth-canvas"]').dataset.obiSweep,
                        })"""
                    )
                    assert m_overflow["overflowX"] is False, (
                        f"Mobile touch-scrub must not cause horizontal overflow: {m_overflow}"
                    )
                    assert m_overflow["hint"] is True
                    assert m_overflow["sweep"] == "bid", m_overflow
                    m_page.screenshot(
                        path=str(ROOT / "qa-artifacts" / "vis020_mobile_war_room.png"), full_page=True
                    )
                    m_context.close()
                finally:
                    browser.close()
        finally:
            server.shutdown()
            server.server_close()

        assert page_errors == [], f"Uncaught page errors in VIS-020 E2E: {page_errors}"
        assert console_errors == [], f"Console errors in VIS-020 E2E: {console_errors}"
