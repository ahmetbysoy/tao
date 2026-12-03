#!/usr/bin/env python3
"""T0.3 — canlı teşhis sayımı (rapor Ek-A'nın çalıştırılabilir hâli).

Ne yapar: `SUPABASE_URL` + `SUPABASE_KEY` (service role) varsa olay/pozisyon
tablolarını okur ve Markdown tablo basar. Yoksa **SQL'i yazdırır ve çıkar** —
veri uydurmaz.

Ölçtüğü sorular (rapor bulguları):
  F1 → trader başına 24 saatte açılan işlem sayısı (Selo/Nuri/Mehmet 0 ise feed kördü)
  F1 → `LIQUIDATION` olayı hiç var mı (markPrice ölüyse 0 olur)
  F3 → kapanış nedenine göre ortalama R
  F4 → Mehmet'in tutma süresi dağılımı (çoğu < 2 sn ise anında stop hatası)
  F7 → isabet oranı vs beklenti (yüksek isabet + negatif beklenti = sahte edge)
  K-06 → olay tiplerinin saatlik hızı (spam kaynağı)

Kullanım:
    python -m scripts.diag_signal_census
    python -m scripts.diag_signal_census --hours 24 --out docs/qa/census.md
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Dict, List

QUERIES: Dict[str, str] = {
    "trader_bazinda_acilan": """
select trader_id, count(*) as acilan
from positions
where created_at > now() - interval '{hours} hours'
group by trader_id order by acilan desc
""",
    "likidasyon_sayisi": "select count(*) as likidasyon from events where type = 'LIQUIDATION'",
    "cikis_nedenine_gore": """
select trader_id,
       payload->>'exit_reason' as neden,
       count(*) as adet,
       round(avg((payload->>'r_multiple')::numeric), 3) as ort_r
from events
where type = 'CLOSE_POSITION' and created_at > now() - interval '{hours} hours'
group by 1, 2 order by 1, 3 desc
""",
    "mehmet_hold_ms": """
select trader_id,
       count(*) filter (where (payload->>'hold_ms')::numeric < 2000) as iki_sn_alti,
       count(*) as toplam
from events
where type = 'CLOSE_POSITION' and created_at > now() - interval '{hours} hours'
group by 1 order by 1
""",
    "isabet_vs_beklenti": """
select trader_id,
       count(*) as n,
       round(100.0 * avg(((payload->>'pnl')::numeric > 0)::int), 1) as isabet_pct,
       round(avg((payload->>'pnl')::numeric), 3) as beklenti_usd,
       round(avg((payload->>'r_multiple')::numeric), 3) as ort_r
from events
where type = 'CLOSE_POSITION' and created_at > now() - interval '{hours} hours'
group by 1 order by 1
""",
    "olay_hizi": """
select type, count(*) as adet
from events
where created_at > now() - interval '1 hour'
group by 1 order by 2 desc limit 15
""",
    "eski_acik_pozisyonlar": """
select trader_id, symbol, to_timestamp(opened_at_ms / 1000.0) as acilis
from positions where status = 'open' order by opened_at_ms
""",
}


def _sql(name: str, hours: int) -> str:
    return QUERIES[name].format(hours=hours).strip()


def fetch_rows(base_url: str, key: str, table: str, params: Dict[str, str]) -> List[Dict[str, Any]]:
    url = f"{base_url.rstrip('/')}/rest/v1/{table}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(
        url,
        headers={
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _avg(values: List[float]) -> float:
    return round(sum(values) / len(values), 3) if values else 0.0


def build_report(base_url: str, key: str, hours: int) -> str:
    lines: List[str] = [f"## Canlı teşhis sayımı — son {hours} saat\n"]

    # --- F1: trader başına açılan işlem
    positions = fetch_rows(
        base_url, key, "positions",
        {"select": "trader_id,symbol,status", "limit": "5000"},
    )
    opened: Dict[str, int] = {}
    for row in positions:
        opened[row.get("trader_id", "?")] = opened.get(row.get("trader_id", "?"), 0) + 1
    lines.append("| Trader | Açılan pozisyon (tablo toplamı) |")
    lines.append("|---|---|")
    for trader, count in sorted(opened.items(), key=lambda kv: -kv[1]):
        lines.append(f"| {trader} | {count} |")
    lines.append("")

    # --- CLOSE_POSITION olayları
    events = fetch_rows(
        base_url, key, "events",
        {
            "select": "type,trader_id,payload,created_at",
            "type": "eq.CLOSE_POSITION",
            "order": "created_at.desc",
            "limit": "2000",
        },
    )
    closes = [e for e in events if isinstance(e.get("payload"), dict)]
    by_trader: Dict[str, List[dict]] = {}
    for event in closes:
        by_trader.setdefault(event.get("trader_id", "?"), []).append(event["payload"])

    lines.append("| Trader | n | isabet % | ortalama R | ortalama PnL | hold_ms < 2sn |")
    lines.append("|---|---|---|---|---|---|")
    for trader, payloads in sorted(by_trader.items()):
        pnls = [float(p.get("pnl") or 0) for p in payloads]
        rs = [float(p.get("r_multiple") or 0) for p in payloads]
        holds = [float(p.get("hold_ms") or 0) for p in payloads]
        wins = sum(1 for value in pnls if value > 0)
        fast = sum(1 for value in holds if value < 2000)
        lines.append(
            f"| {trader} | {len(payloads)} | {round(100 * wins / len(payloads), 1)} | "
            f"{_avg(rs)} | {_avg(pnls)} | {fast} |"
        )
    lines.append("")

    # --- çıkış nedeni dağılımı
    reasons: Dict[str, List[float]] = {}
    for payload in (p for payloads in by_trader.values() for p in payloads):
        reason = str(payload.get("exit_reason") or "belirsiz")
        reasons.setdefault(reason, []).append(float(payload.get("r_multiple") or 0))
    lines.append("| Çıkış nedeni | adet | ortalama R |")
    lines.append("|---|---|---|")
    for reason, values in sorted(reasons.items(), key=lambda kv: -len(kv[1])):
        lines.append(f"| {reason} | {len(values)} | {_avg(values)} |")
    lines.append("")

    # --- olay hızı
    all_events = fetch_rows(
        base_url, key, "events",
        {"select": "type", "order": "created_at.desc", "limit": "5000"},
    )
    speeds: Dict[str, int] = {}
    for event in all_events:
        name = event.get("type", "?")
        speeds[name] = speeds.get(name, 0) + 1
    lines.append("| Olay tipi | adet (son 5000) |")
    lines.append("|---|---|")
    for name, count in sorted(speeds.items(), key=lambda kv: -kv[1]):
        lines.append(f"| {name} | {count} |")
    return "\n".join(lines) + "\n"


def main(argv: List[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Canlı teşhis sayımı (rapor Ek-A)")
    parser.add_argument("--hours", type=int, default=24)
    parser.add_argument("--out", default="")
    parser.add_argument("--print-sql", action="store_true", help="yalnız SQL'i yazdır")
    args = parser.parse_args(argv)

    if args.print_sql:
        for name, _ in QUERIES.items():
            print(f"-- {name}\n{_sql(name, args.hours)};\n")
        return 0

    base_url = os.environ.get("SUPABASE_URL", "").strip()
    key = os.environ.get("SUPABASE_KEY", "").strip()
    if not base_url or not key:
        print(
            "[CENSUS] SUPABASE_URL / SUPABASE_KEY yok → SQL yazdırılıyor "
            "(veri uydurulmaz).\n",
            file=sys.stderr,
        )
        return main([*(["--print-sql"]), "--hours", str(args.hours)])

    try:
        report = build_report(base_url, key, args.hours)
    except urllib.error.HTTPError as exc:
        print(f"[CENSUS] HTTP {exc.code}: {exc.reason}", file=sys.stderr)
        return 2

    if args.out:
        with open(args.out, "w", encoding="utf-8") as handle:
            handle.write(report)
        print(f"[CENSUS] yazıldı: {args.out}")
    print(report)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
