"""T-ILH-08 — Veri sağlığı rozeti ve bayat veride işlem kilidi.

Kaynak fikir: `ahmetbysoy/tefeci` → `binanceFeed.ts:102-112` (`getDataHealth`) ve
`HeaderBar.tsx` (CONNECTED / RECONNECTING / FALLBACK_REST rozeti, 8 sn sessizlik
→ stale). TAO'da feed sağlam ama kimse "veri canlı mı" diye soramiyordu; bayat
veride sinyal üretmek sessiz hatadır.

Sözleşme (saf, ağsız, zamansız — `now_ms` dışarıdan verilir):
  * Mesaj yok / bağlantı yok  → RECONNECTING, işlem yok
  * Son mesaj ≤ stale_limit   → CONNECTED, işlem serbest
  * Son mesaj > stale_limit   → STALE, işlem YOK
"""

from __future__ import annotations

import re
from pathlib import Path

from src.backend.health import STALE_LIMIT_MS, FeedHealthTracker, allows_trading

REPO = Path(__file__).resolve().parents[1]
FEED_SRC = REPO / "src" / "backend" / "feed.py"
WORKER_SRC = REPO / "src" / "backend" / "worker.py"


def _flat(path: Path) -> str:
    """Yorumları sil, boşlukları tekilleştir (kaynak iddiaları için)."""
    text = path.read_text(encoding="utf-8")
    text = re.sub(r"#.*", "", text)
    return re.sub(r"\s+", " ", text)


def test_before_first_message_status_is_reconnecting_and_not_tradable():
    t = FeedHealthTracker(streams=("btcusdt", "ethusdt"))
    snap = t.snapshot(now_ms=1_000)
    assert snap.status == "RECONNECTING"
    assert snap.is_tradable is False
    assert snap.last_msg_age_ms is None


def test_fresh_message_is_connected_and_tradable():
    t = FeedHealthTracker(streams=("btcusdt",))
    t.record_connect(now_ms=0)
    t.record_message(now_ms=1_000)
    snap = t.snapshot(now_ms=2_000)
    assert snap.status == "CONNECTED"
    assert snap.is_tradable is True
    assert snap.last_msg_age_ms == 1_000


def test_stale_after_limit_is_not_tradable():
    t = FeedHealthTracker(streams=("btcusdt",))
    t.record_connect(now_ms=0)
    t.record_message(now_ms=0)
    # Tam sınırda hâlâ taze
    at_limit = t.snapshot(now_ms=STALE_LIMIT_MS)
    assert at_limit.status == "CONNECTED" and at_limit.is_tradable is True
    # Sınırın 1 ms ötesi bayat
    over = t.snapshot(now_ms=STALE_LIMIT_MS + 1)
    assert over.status == "STALE"
    assert over.is_tradable is False


def test_disconnect_forces_reconnecting_even_with_recent_message():
    t = FeedHealthTracker(streams=("btcusdt",))
    t.record_connect(now_ms=0)
    t.record_message(now_ms=1_000)
    t.record_disconnect()
    snap = t.snapshot(now_ms=1_100)
    assert snap.status == "RECONNECTING"
    assert snap.is_tradable is False
    # Kopukken de yaş raporlanır: "veri aldıktan sonra koptu" ayırt edilebilsin
    assert snap.last_msg_age_ms == 100


def test_latency_streams_and_message_counter_are_reported():
    t = FeedHealthTracker(streams=("btcusdt", "solusdt"))
    t.record_connect(now_ms=0)
    for i in range(3):
        t.record_message(now_ms=100 + i)
    t.record_latency(latency_ms=42)
    snap = t.snapshot(now_ms=200)
    assert snap.latency_ms == 42
    assert snap.messages_total == 3
    assert snap.streams == ("btcusdt", "solusdt")
    # Negatif/garbage latency sağlığı bozmaz
    t.record_latency(latency_ms=-5)
    assert t.snapshot(now_ms=200).latency_ms == 42


def test_messages_are_not_counted_before_connect():
    t = FeedHealthTracker(streams=("btcusdt",))
    t.record_message(now_ms=500)  # bağlantı kaydı yok
    snap = t.snapshot(now_ms=600)
    assert snap.messages_total == 0
    assert snap.status == "RECONNECTING"


def test_allows_trading_blocks_stale_and_post_disconnect_but_not_cold_start():
    """Karar kapısı: bayat → yok, veri sonrası kopuk → yok, hiç veri yok → engel yok.

    Soğuk başlangıcı engellemiyoruz çünkü `execute_order` zaten book/depth
    verisi olmadan emir açamıyor; asıl tehlike **bayat fiyatla** işlem açmak.
    """
    # 1. Hiç veri almamış süreç: kapı açık (book kontrolü işi yapar)
    cold = FeedHealthTracker(streams=("btcusdt",))
    assert allows_trading(cold.snapshot(now_ms=1_000)) is True

    # 2. Taze veri: açık
    fresh = FeedHealthTracker(streams=("btcusdt",))
    fresh.record_connect(now_ms=0)
    fresh.record_message(now_ms=1_000)
    assert allows_trading(fresh.snapshot(now_ms=2_000)) is True

    # 3. Bayat veri: KAPALI
    assert allows_trading(fresh.snapshot(now_ms=1_000 + STALE_LIMIT_MS + 5)) is False

    # 4. Veri aldıktan sonra kopan bağlantı: KAPALI
    fresh.record_disconnect()
    assert allows_trading(fresh.snapshot(now_ms=2_000)) is False


def test_feed_exposes_health_snapshot():
    """Canlı feed sağlığı dışarıya açmalı (worker + /health aynı kaynağı okur)."""
    flat = _flat(FEED_SRC)
    assert "FeedHealthTracker(" in flat
    assert "def health(" in flat
    assert "record_message(" in flat and "record_disconnect(" in flat


def test_worker_refuses_orders_on_stale_feed():
    """Bayat veride emir açılmamalı — sessiz hata yerine açık ret."""
    flat = _flat(WORKER_SRC)
    assert "allows_trading(" in flat, "worker feed sağlığını kontrol etmiyor"
    assert re.search(r"if not allows_trading\(", flat), "bayat veri kapısı yok"
    assert "[FEED-GUARD]" in flat, "ret sessiz olmamalı (log izi)"


def test_health_endpoint_reports_feed_block():
    flat = _flat(WORKER_SRC)
    assert '"feed"' in flat, "/health yanıtı feed sağlığını içermeli"
