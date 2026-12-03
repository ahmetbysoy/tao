"""T0.1 — akış tipi başına veri sağlığı (F1/F8).

Eski `health.py` yalnız "son mesaj yaşı" tutuyordu. `bookTicker` saniyede yüzlerce
mesaj attığı için feed **her zaman sağlıklı** görünüyordu; `aggTrade`/`markPrice`
ölmüş olsa bile. Bu dosya, körlüğün artık **yakalandığını** doğrular.

Senaryo (gerçek F1 hatası): yalnız bookTicker akıyor → Selo (aggTrade) ve Nuri
(markPrice) sinyal üretse bile emirleri reddedilmeli; Kemal (depth) ve Sevil
(bookTicker) çalışmaya devam edebilmeli.
"""

from __future__ import annotations

from src.backend.health import (
    FEED_MARKET,
    FEED_PUBLIC,
    STALE_LIMIT_MS,
    FeedHealthTracker,
    allows_trading,
    stale_streams,
    trader_requires,
)


def _tracker() -> FeedHealthTracker:
    return FeedHealthTracker(
        streams=("btcusdt",),
        routes=(FEED_PUBLIC, FEED_MARKET),
    )


#: F1 senaryosu: yalnız public rotası akıyor, market rotası "bağlı ama sessiz".
NOW = 60_000


def _sign(now_ms: int = NOW) -> FeedHealthTracker:
    """public akışları canlı, market akışları ölü tracker (gerçek F1 hatası)."""
    t = _tracker()
    t.record_connect(0, route=FEED_PUBLIC)
    t.record_connect(0, route=FEED_MARKET)
    # public akışları şu ana kadar akıyor (gerçekte saniyede yüzlerce mesaj)
    for name in ("bookTicker", "depth20@100ms"):
        for ts in range(1_000, now_ms, 1_000):
            t.record_message(ts, stream=name)
    return t


def test_stream_level_age_and_counts_are_reported():
    t = _sign()
    snap = t.snapshot(now_ms=NOW + 100)
    report = snap.as_dict()["feed_streams"]
    assert report["bookTicker"]["messages"] > 0
    assert report["bookTicker"]["age_ms"] == 1_100
    assert report["bookTicker"]["route"] == FEED_PUBLIC
    # Hiç mesaj almayan akış raporda "yok" değil, "0 mesaj" olarak görünür.
    assert report["aggTrade"]["messages"] == 0
    assert report["markPrice@1s"]["route"] == FEED_MARKET


def test_only_book_ticker_flowing_makes_agg_trade_and_mark_price_stale():
    t = _sign()
    snap = t.snapshot(now_ms=NOW + 100)
    report = snap.feed_streams
    assert report["aggTrade"]["stale"] is True
    assert report["markPrice@1s"]["stale"] is True
    assert report["bookTicker"]["stale"] is False
    assert report["depth20@100ms"]["stale"] is False


def test_force_order_is_never_considered_stale():
    t = _sign()
    snap = t.snapshot(now_ms=NOW + STALE_LIMIT_MS * 100)
    assert snap.feed_streams["forceOrder"]["stale"] is False


def test_traders_that_depend_on_dead_streams_are_blocked():
    """F1'in canlı sonucu: yalnız bookTicker akarken Selo/Nuri emir açamaz."""
    t = _sign()
    snap = t.snapshot(now_ms=NOW + 100)

    # Kontrol: bayat akışa bağlı olmayanlar geçebilir
    assert allows_trading(snap, trader_requires("sevil")) is True
    assert allows_trading(snap, trader_requires("kemal")) is True

    # F1 kurbanları: Selo (aggTrade), Nuri (markPrice@1s)
    assert allows_trading(snap, trader_requires("selo")) is False
    assert allows_trading(snap, trader_requires("nuri")) is False
    assert "aggTrade" in stale_streams(snap, trader_requires("selo"))


def test_route_level_requires_blocks_whole_route():
    """Rota adı verilirse rotanın tüm akışları bayatsa rota bayat sayılır."""
    t = _sign()
    snap = t.snapshot(now_ms=NOW + 100)
    assert stale_streams(snap, (FEED_MARKET,)) == (FEED_MARKET,)
    assert stale_streams(snap, (FEED_PUBLIC,)) == ()


def test_cold_start_does_not_block_trading():
    """Yeni bağlanmış süreçte akış 'bayat' sayılmaz (ilk saniyeler)."""
    t = _tracker()
    t.record_connect(0, route=FEED_PUBLIC)
    t.record_connect(0, route=FEED_MARKET)
    snap = t.snapshot(now_ms=2_000)  # stale limit'ten taze
    assert stale_streams(snap, trader_requires("selo")) == ()


def test_partial_route_disconnect_blocks_globally():
    """Market rotası koptuğunda yarısı kör motorla emir açmak yasak."""
    t = _sign()
    t.record_disconnect(route=FEED_MARKET)
    snap = t.snapshot(now_ms=NOW + 100)
    assert allows_trading(snap, ()) is False


def test_every_trader_has_a_dependency_mapping():
    for trader_id in ("selo", "mehmet", "nuri", "kemal", "sevil"):
        assert trader_requires(trader_id), f"{trader_id} için akış bağımlılığı tanımsız"
    assert trader_requires("bilinmeyen") == ()


def test_worker_uses_per_trader_guard():
    from pathlib import Path

    src = Path("src/backend/worker.py").read_text(encoding="utf-8")
    assert "trader_requires(" in src, "worker trader bazlı akış kapısı kullanmıyor"
    assert "stale_streams(" in src, "red sebebi akış adıyla loglanmıyor"
