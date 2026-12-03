"""T0.2 — Binance WS rotaları (F1).

Canlı ölçüm (3 Aralık 2026, BTCUSDT, 8 sn, bu deponun kendi script'i):

| URL | bookTicker | depth | aggTrade | markPrice | forceOrder |
|---|---|---|---|---|---|
| eski `/stream` | 8440 | 78 | **0** | **0** | 0 |
| `/public/stream` | 11129 | 78 | 0 | 0 | 0 |
| `/market/stream` | 0 | 0 | 942 | 7 | var |

Yani rotasız bağlantı "sağlıklı görünüp" trader'ların yarısını kör bırakıyordu.
Bu dosya kodun bir daha rotasız URL üretmediğini doğrular.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

from src.backend.feed import (
    DEFAULT_MARKET_URL,
    DEFAULT_PUBLIC_URL,
    ROUTE_STREAMS,
    BinanceFuturesFeed,
    build_stream_url,
    build_stream_urls,
)
from src.backend.health import FEED_MARKET, FEED_PUBLIC, STREAM_ROUTE

SYMBOLS = ("btcusdt", "ethusdt", "solusdt")


def test_two_routes_are_built_and_legacy_route_is_never_used():
    urls = build_stream_urls(SYMBOLS)
    assert set(urls) == {FEED_PUBLIC, FEED_MARKET}
    for url in urls.values():
        # Rotasız `/stream?streams=` (2026-04-23'te kapandı) yasak.
        assert not re.search(r"fstream\.binance\.com/stream\?", url), url
        assert "?streams=" in url


def test_public_route_carries_book_and_depth_only():
    url = build_stream_urls(SYMBOLS)[FEED_PUBLIC]
    assert "btcusdt@bookTicker" in url
    assert "solusdt@depth20@100ms" in url
    assert "aggTrade" not in url and "markPrice" not in url


def test_market_route_carries_agg_trade_mark_price_and_force_order():
    url = build_stream_urls(SYMBOLS)[FEED_MARKET]
    assert "btcusdt@aggTrade" in url
    assert "ethusdt@markPrice@1s" in url
    assert "solusdt@forceOrder" in url
    assert "bookTicker" not in url


def test_every_stream_has_a_route_and_no_stream_is_orphan():
    declared = {s for streams in ROUTE_STREAMS.values() for s in streams}
    assert declared == set(STREAM_ROUTE), "ROUTE_STREAMS ile STREAM_ROUTE ayrıştı"
    # Rapor F1'de kör kalan akışlar mutlaka market rotasında olmalı.
    for critical in ("aggTrade", "markPrice@1s", "forceOrder"):
        assert STREAM_ROUTE[critical] == FEED_MARKET


def test_env_override_changes_route_base(monkeypatch):
    """Rotalar env ile değiştirilebilmeli — modül reload ETMEDEN (reload sınıf
    kimliğini bozuyor ve başka testlerde isinstance kontrollerini çökertiyor)."""
    monkeypatch.setenv("BINANCE_FSTREAM_MARKET_URL", "wss://example.invalid/market/stream")
    urls = build_stream_urls(("btcusdt",))
    assert urls[FEED_MARKET].startswith("wss://example.invalid/market/stream")
    # Public rotası env'den etkilenmemeli
    assert urls[FEED_PUBLIC].startswith("wss://fstream.binance.com/public/stream")


def test_feed_opens_both_routes_and_exposes_urls():
    feed = BinanceFuturesFeed(symbols=SYMBOLS)
    assert set(feed.urls) == {FEED_PUBLIC, FEED_MARKET}
    # Geriye dönük `feed.url` artık public rotasını gösterir (eski rota değil).
    assert feed.url == feed.urls[FEED_PUBLIC]
    assert feed.urls[FEED_PUBLIC] != DEFAULT_MARKET_URL


def test_build_stream_url_helper_defaults_to_public():
    assert build_stream_url(SYMBOLS) == build_stream_urls(SYMBOLS)[FEED_PUBLIC]
    assert build_stream_url(SYMBOLS, FEED_MARKET) == build_stream_urls(SYMBOLS)[FEED_MARKET]


def test_stream_name_mapping_matches_route_table():
    from src.backend.feed import (
        AggTradeEvent,
        BookTickerEvent,
        DepthEvent,
        ForceOrderEvent,
        MarkPriceEvent,
    )

    samples = {
        "bookTicker": BookTickerEvent("BTCUSDT", 1, 1, 2, 1, 0),
        "aggTrade": AggTradeEvent("BTCUSDT", 1, 1, 1, False, 0),
        "markPrice@1s": MarkPriceEvent("BTCUSDT", 1, 1, 0.0, 0, 0),
        "forceOrder": ForceOrderEvent("BTCUSDT", "SELL", 1, 1, 1, 1, 0),
        "depth20@100ms": DepthEvent("BTCUSDT", (), (), 0),
    }
    for expected, event in samples.items():
        assert BinanceFuturesFeed.stream_name(event) == expected


def test_no_source_file_builds_legacy_route_url():
    """Kodun hiçbir yerinde rotasız `/stream?streams=` kalmamalı."""
    root = Path(__file__).resolve().parents[1]
    offenders = []
    for path in (root / "src").rglob("*.py"):
        text = path.read_text(encoding="utf-8")
        if re.search(r'fstream\.binance\.com/stream["?]', text):
            offenders.append(str(path.relative_to(root)))
    assert not offenders, f"Rotasız WS URL'i üreten dosyalar: {offenders}"


@pytest.mark.parametrize("route", [FEED_PUBLIC, FEED_MARKET])
def test_route_streams_use_official_stream_names(route):
    for name in ROUTE_STREAMS[route]:
        assert name in STREAM_ROUTE
