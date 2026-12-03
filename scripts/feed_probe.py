#!/usr/bin/env python3
"""T0.2 — canlı WS rota ölçümü: her akıştan kaç mesaj geldi?

Kullanım:
    python -m scripts.feed_probe            # 10 sn, 3 sembol, iki rota
    python -m scripts.feed_probe --secs 20

Çıktı tablosu `docs/OPERASYON.md` §8'deki beklentiyle karşılaştırılır.
`feed.py`'nin gerçek `parse_stream_message` yolunu kullanır — ayrı bir parser yok.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import time
from collections import Counter
from typing import Dict

import websockets

from src.backend.feed import BinanceFuturesFeed, parse_stream_message

SYMBOLS = ("btcusdt", "ethusdt", "solusdt")


async def probe_route(route: str, url: str, secs: float) -> Counter:
    counts: Counter = Counter()
    try:
        async with websockets.connect(url, open_timeout=10, max_queue=4096) as ws:
            deadline = time.monotonic() + secs
            while time.monotonic() < deadline:
                try:
                    raw = await asyncio.wait_for(ws.recv(), timeout=max(0.5, deadline - time.monotonic()))
                except asyncio.TimeoutError:
                    break
                event = parse_stream_message(raw)
                if event is None:
                    counts["(parse edilemedi)"] += 1
                    continue
                counts[BinanceFuturesFeed.stream_name(event)] += 1
    except Exception as exc:  # ağ hatası ölçümü gizlemesin
        counts[f"(hata: {type(exc).__name__})"] += 1
    return counts


async def main(secs: float) -> int:
    feed = BinanceFuturesFeed(symbols=SYMBOLS)
    rows: Dict[str, Counter] = {}
    for route, url in feed.urls.items():
        rows[route] = await probe_route(route, url, secs)

    print(f"\n[FEED-PROBE] {secs:.0f} sn · semboller: {', '.join(SYMBOLS)}\n")
    header = f"{'rota':10} " + " ".join(f"{name:>14}" for name in
                                        ("bookTicker", "depth20@100ms", "aggTrade", "markPrice@1s", "forceOrder"))
    print(header)
    print("-" * len(header))
    totals: Counter = Counter()
    for route, counts in rows.items():
        totals.update(counts)
        print(f"{route:10} " + " ".join(f"{counts.get(name, 0):>14}" for name in
                                        ("bookTicker", "depth20@100ms", "aggTrade", "markPrice@1s", "forceOrder")))
    print("-" * len(header))
    print(f"{'TOPLAM':10} " + " ".join(f"{totals.get(name, 0):>14}" for name in
                                       ("bookTicker", "depth20@100ms", "aggTrade", "markPrice@1s", "forceOrder")))

    zorunlu = ("bookTicker", "depth20@100ms", "aggTrade", "markPrice@1s")
    eksik = [name for name in zorunlu if totals.get(name, 0) == 0]
    if eksik:
        print(f"\n[HATA] Ölü akış(lar): {', '.join(eksik)} — rotalar Binance yapısına uymuyor olabilir.")
        return 1
    print("\n[OK] Zorunlu 4 akış da canlı (forceOrder seyrek olduğu için şart değil).")
    print(json.dumps({"totals": dict(totals)}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--secs", type=float, default=10.0)
    args = parser.parse_args()
    raise SystemExit(asyncio.run(main(args.secs)))
