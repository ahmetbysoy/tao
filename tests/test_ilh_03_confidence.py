"""T-ILH-03 — Teyit puanı (0-100) + veto katmanı. **Muhafazakâr mod.**

Kaynak fikir: `ahmetbysoy/tefeci` → `strategyBrain.ts:120-200`. Orada sinyal bool
değil puanlanmış (fitil 30p, RSI 20p, CVD 25p, likidasyon 25p) ve iki veto var:
  * **çelişki** — iki yön de >40 puan: "kararsız doği, iptal"
  * **spoofing** — emir defteri bir yönde dolu ama CVD ters yönde: "sahte duvar"

Kullanıcı kararı (2 Aralık 2026): **muhafazakâr** — puan üretilir ve loglanır,
giriş eşikleri DEĞİŞMEZ. Yani bu fazda veto **danışman**: `execute_order`'ı
kesmiyor, ama karar kaydına ve Adaptasyon Günlüğü'ne yazılıyor. Kapıya dönüşmesi
ayrı (T-ILH-03b) bir karardır ve bu test onu kilitler: davranış değişmemeli.

Sözleşme: saf fonksiyonlar, `Math.random`/rastgelelik yok, aynı girdi → aynı çıktı.
"""

from __future__ import annotations

import re
import time
from pathlib import Path

import pytest

from src.backend.confidence import (
    DEFAULT_WEIGHTS,
    score_signal,
)

REPO = Path(__file__).resolve().parents[1]
WORKER_SRC = REPO / "src" / "backend" / "worker.py"


def _flat(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"#.*", "", text))


# --- puanlama ---------------------------------------------------------------

def test_neutral_snapshot_scores_zero_and_has_no_veto():
    r = score_signal("LONG", {})
    assert r.score == 0
    assert r.veto is None
    assert r.breakdown == ()


def test_strong_long_orderbook_scores_by_weight():
    r = score_signal("LONG", {"obi": 0.95})
    assert r.score == DEFAULT_WEIGHTS["orderbook"]
    assert r.veto is None
    assert dict(r.breakdown)["orderbook"] == DEFAULT_WEIGHTS["orderbook"]


def test_scores_are_symmetric_for_long_and_short():
    long_r = score_signal("LONG", {"obi": 0.90, "rsi": 68.0})
    short_r = score_signal("SHORT", {"obi": 0.10, "rsi": 32.0})
    assert long_r.score == short_r.score
    assert long_r.veto is None and short_r.veto is None


def test_score_is_capped_at_100():
    r = score_signal(
        "LONG",
        {"obi": 0.99, "rsi": 69.9, "cvd_ratio": 0.99, "volume_surge": 5.0, "liq_notional": 250000.0},
    )
    assert r.score == 100


def test_deterministic_repeat_calls():
    snap = {"obi": 0.72, "rsi": 61.5, "cvd_ratio": 0.66, "volume_surge": 1.8}
    assert score_signal("LONG", snap) == score_signal("LONG", snap)


# --- vetolar ----------------------------------------------------------------

def test_overbought_long_is_vetoed():
    """Tepe kovalamak: defter alıcı ama RSI 80+ → repodaki "RSI 52-75" kuralının aynası."""
    r = score_signal("LONG", {"obi": 0.98, "rsi": 84.0})
    assert r.veto is not None
    assert "aşırı alım" in r.veto
    # Aynı RSI ile SHORT serbest (veto yok)
    assert score_signal("SHORT", {"obi": 0.98, "rsi": 84.0}).veto is None


def test_oversold_short_is_vetoed():
    r = score_signal("SHORT", {"obi": 0.05, "rsi": 16.0})
    assert r.veto is not None
    assert "aşırı satım" in r.veto


def test_spoofing_veto_fires_when_book_and_flow_disagree():
    # Defter alıcı dolu (%90) ama CVD satıcı (%30) → sahte duvar
    r = score_signal("LONG", {"obi": 0.90, "cvd_ratio": 0.30})
    assert r.score == 0, "veto varsa güven puanı sıfırlanır"
    assert r.veto is not None
    assert "spoofing" in r.veto


def test_no_spoofing_veto_when_flow_confirms_book():
    r = score_signal("LONG", {"obi": 0.90, "cvd_ratio": 0.70})
    assert r.veto is None
    assert r.score > 0


def test_wide_spread_veto():
    r = score_signal("LONG", {"obi": 0.80, "spread_pct": 0.25})
    assert r.veto is not None
    assert "makas" in r.veto


# --- worker entegrasyonu (danışman, kapı DEĞİL) -----------------------------

def test_worker_records_confidence_and_veto_in_decision_trail():
    flat = _flat(WORKER_SRC.read_text(encoding="utf-8"))
    assert "score_signal(" in flat, "worker teyit puanını hesaplamıyor"
    assert "confidence" in flat and "veto" in flat, "puan/veto kayda geçmiyor"


def test_worker_does_not_block_on_veto_yet():
    """Muhafazakâr faz: veto emri KESMEZ. Kapıya dönüşürse bu test kırmızı olur."""
    flat = _flat(WORKER_SRC.read_text(encoding="utf-8"))
    assert not re.search(r"if .*\.veto[^:]*:\s*return None", flat), (
        "veto artık emri kesiyor — bu bilinçli bir davranış değişikliğidir (T-ILH-03b)"
    )


def test_confidence_module_has_no_randomness():
    src = (REPO / "src" / "backend" / "confidence.py").read_text(encoding="utf-8")
    assert "random" not in src.lower().replace("randomness", ""), "rastgelelik yasak"


@pytest.mark.asyncio
async def test_execute_order_stamps_confidence_into_position_reason():
    """Davranış testi: puan pozisyon gerekçesine yazılır (denetim izi)."""
    from src.backend.feed import BookTickerEvent
    from src.backend.ledger import DebtLedger, SupabaseSync
    from src.backend.traders import TradeSignal
    from src.backend.worker import TefeciWorker

    worker = TefeciWorker(symbols=("btcusdt",))
    worker.ledger = DebtLedger(sync=SupabaseSync(url="", key=""))
    # Gerçek saat: kapı `feed.health()` içinde sistem saatini kullanıyor
    now = int(time.time() * 1000)
    worker.feed.health_tracker.record_connect(now_ms=now)
    worker.feed.health_tracker.record_message(now_ms=now)
    worker.feed.latest_book["BTCUSDT"] = BookTickerEvent(
        symbol="BTCUSDT",
        bid_price=60000.0,
        bid_qty=50.0,
        ask_price=60001.0,
        ask_qty=10.0,
        event_time_ms=1700000000000,
    )
    trader = worker.trader_map["selo"]
    pos = await worker.execute_order(
        TradeSignal(
            trader_id="selo",
            symbol="BTCUSDT",
            side="LONG",
            leverage=5,
            margin_fraction=0.1,
            stop_loss=None,
            take_profit=None,
            reason="test sinyali",
            signal_snapshot={"obi": 0.90, "rsi": 62.0},
        )
    )
    assert pos is not None
    assert "teyit" in pos.reason_entry
    assert "/100" in pos.reason_entry
