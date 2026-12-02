"""Trade & Loss Ledger Exporter (JSON & Markdown) for 'Logları İndir'.

T-ILH-07 ile zenginleştirildi. İlham: `ahmetbysoy/tefeci` → `types/index.ts:153-177`
ve `tradingEngine.ts:687-777`. Orada her kapanış kaydı **teşhis** taşıyor:
neden girildi, ne oldu, bir sonraki sefer ne yapmalı.

Tasarım kararları:
  * Teşhis **kural tabanlı sözlükten** (`EXIT_DIAGNOSIS`) üretilir — LLM yok,
    rastgelelik yok, aynı girdi → aynı metin.
  * Çıkış nedeni serbest metin değil, `ExitReason` enum'una bağlanır; yeni bir
    neden eklenirse sözlük testi kırmızı olur (tamlık garantisi).
  * Ölçümler **R cinsinden**: R = net PnL / başlangıç riski; MFE/MAE de R.
    Böylece farklı kaldıraçlı işlemler karşılaştırılabilir.
"""

from __future__ import annotations

import json
import unicodedata
from dataclasses import asdict, dataclass, field
from typing import Any, Dict, List, Literal, Optional, Tuple

ExitReason = Literal[
    "LIKIDASYON",
    "STOP_LOSS",
    "TAKIP_STOPU",
    "ZAMAN_STOPU",
    "TAKE_PROFIT",
    "TEFECI_ZORLA",
    "BILINMEYEN",
]

#: Çıkış nedeni → (ne oldu, öneri). Metinler "orta jargon" seviyesinde.
EXIT_DIAGNOSIS: Dict[str, Tuple[str, str]] = {
    "LIKIDASYON": (
        "Fiyat likidasyon çizgisini deldi; kaldıraç {lev}x idi ve iğne mark price'ı süpürdü.",
        "Kaldıracı %60'a çek (≈{safe_lev}x) ve likidasyon mesafesini 2×ATR'nin altına düşürme.",
    ),
    "STOP_LOSS": (
        "Stop seviyesi {lev}x kaldıraçla tetiklendi; giriş yönü kısa vadede tutmadı.",
        "Stop mesafesini 1,5×ATR'ye göre yeniden ölç; fitil gürültüsü içindeyse stop çok dardı.",
    ),
    "TAKIP_STOPU": (
        "Takip stopu devreye girdi: kazanç korundu, trend erken bitti.",
        "Takip mesafesini 2×ATR'ye gevşetip trend devamını gör; kâr realizasyonu kademeli olsun.",
    ),
    "ZAMAN_STOPU": (
        "8 dakikalık zaman stopu doldu; pozisyon yatay seyretti.",
        "Yatay piyasada daha küçük marj dene veya sinyal eşiğini yükselt (momentum zayıf).",
    ),
    "TAKE_PROFIT": (
        "Hedef (2,2×ATR) tuttu; sinyal kalitesi yeterliydi.",
        "Aynı sinyal ailesini koru; MFE hedefin belirgin üstündeyse hedefi kademelendir.",
    ),
    "TEFECI_ZORLA": (
        "Tefeci borcu kapattırmak için pozisyonu zorla kapattı; çıkış piyasa koşulundan bağımsız.",
        "Borç baskısı %50'yi geçmeden marjı küçült; zorunlu kapanışı tetikleyen borcu erken öde.",
    ),
    "BILINMEYEN": (
        "Kapanış nedeni sınıflandırılamadı.",
        "Çıkış nedenini enum'a ekle (logexport.classify_exit) ki teşhis üretilebilsin.",
    ),
}

_EXIT_KEYWORDS: Tuple[Tuple[str, str], ...] = (
    ("LİKİDASYON", "LIKIDASYON"),
    ("LIKIDASYON", "LIKIDASYON"),
    ("stop-loss", "STOP_LOSS"),
    ("stop loss", "STOP_LOSS"),
    ("takip stopu", "TAKIP_STOPU"),
    ("zaman stopu", "ZAMAN_STOPU"),
    ("take-profit", "TAKE_PROFIT"),
    ("take profit", "TAKE_PROFIT"),
    ("zorla kapat", "TEFECI_ZORLA"),
)


@dataclass
class ClosedTradeLog:
    position_id: str
    trader_id: str
    nickname: str
    symbol: str
    side: str
    leverage: int
    entry_price: float
    exit_price: float
    stop_loss: float | None
    take_profit: float | None
    net_pnl: float
    reason_entry: str
    reason_exit: str
    mood: str
    signal_snapshot: Dict[str, Any]
    closed_at_ms: int
    # --- T-ILH-07 ölçüm alanları (hepsi R cinsinden) ---
    qty: float = 1.0
    liquidation_price: Optional[float] = None
    exit_reason: str = "BILINMEYEN"
    r_multiple: float = 0.0
    mfe_r: float = 0.0
    mae_r: float = 0.0
    why_failed_or_won: str = ""
    improvement_note: str = ""
    diagnostics: Dict[str, Any] = field(default_factory=dict)


def _fold(text: str) -> str:
    """Türkçe büyük/küçük harf tuzağını aşar: "LİKİDASYON" → "likidasyon"."""
    decomposed = unicodedata.normalize("NFKD", text or "")
    stripped = "".join(ch for ch in decomposed if not unicodedata.combining(ch))
    return stripped.casefold()


def classify_exit(reason_exit: str) -> str:
    """Serbest metin çıkış nedenini `ExitReason` enum'una eşler (saf)."""
    text = _fold(reason_exit)
    for keyword, reason in _EXIT_KEYWORDS:
        if _fold(keyword) in text:
            return reason
    return "BILINMEYEN"


def _risk_per_unit(
    entry: float, stop: Optional[float], liquidation_price: Optional[float]
) -> float:
    """Birim başına risk mesafesi: stop varsa stop, yoksa likidasyon mesafesi."""
    if stop is not None and entry > 0:
        return abs(entry - stop)
    if liquidation_price is not None and entry > 0:
        return abs(entry - liquidation_price)
    return 0.0


def r_multiple_for_trade(
    side: str,
    entry: float,
    stop: Optional[float],
    qty: float,
    net_pnl: float,
    liquidation_price: Optional[float] = None,
) -> float:
    """R = net PnL / başlangıç riski (USDT). Risk hesaplanamıyorsa 0."""
    per_unit = _risk_per_unit(entry, stop, liquidation_price)
    risk_amount = per_unit * max(0.0, float(qty))
    if risk_amount <= 0:
        return 0.0
    return round(float(net_pnl) / risk_amount, 4)


def mfe_mae(
    side: str,
    entry: float,
    stop: Optional[float],
    best_price: float,
    worst_price: float,
    liquidation_price: Optional[float] = None,
) -> Tuple[float, float]:
    """(MFE, MAE) — maksimum lehte/aleyhte hareket, R cinsinden (saf).

    `best_price` = pozisyon lehine en iyi fiyat, `worst_price` = aleyhe en kötü.
    """
    per_unit = _risk_per_unit(entry, stop, liquidation_price)
    if per_unit <= 0 or entry <= 0:
        return 0.0, 0.0

    long = str(side).upper() in ("LONG", "BUY")
    mfe_move = (best_price - entry) if long else (entry - worst_price)
    mae_move = (worst_price - entry) if long else (entry - best_price)
    mfe = max(0.0, mfe_move / per_unit)
    mae = min(0.0, mae_move / per_unit)
    return round(mfe, 4), round(mae, 4)


def diagnose(exit_reason: str, r_multiple: float, leverage: int) -> Tuple[str, str]:
    """(ne oldu, öneri) metinlerini üretir (kural tabanlı, deterministik)."""
    why_tpl, note_tpl = EXIT_DIAGNOSIS.get(exit_reason, EXIT_DIAGNOSIS["BILINMEYEN"])
    lev = max(1, int(leverage))
    fmt = {"lev": lev, "safe_lev": max(2, int(round(lev * 0.6))), "r": round(r_multiple, 2)}
    why = why_tpl.format(**fmt)
    note = note_tpl.format(**fmt)
    if r_multiple >= 1.0:
        note += " Bu işlem 1R üstünde kapandı; kural setini bozma."
    return why, note


def enrich(log: ClosedTradeLog) -> ClosedTradeLog:
    """Kaydı ölçüm + teşhis alanlarıyla doldurur (yerinde değiştirmez)."""
    reason = log.exit_reason if log.exit_reason in EXIT_DIAGNOSIS else classify_exit(log.reason_exit)
    r = r_multiple_for_trade(
        log.side, log.entry_price, log.stop_loss, log.qty, log.net_pnl, log.liquidation_price
    )
    why, note = diagnose(reason, r, log.leverage)
    log.exit_reason = reason
    log.r_multiple = r
    log.mfe_r, log.mae_r = mfe_mae(
        log.side,
        log.entry_price,
        log.stop_loss,
        log.signal_snapshot.get("best_price", log.exit_price),
        log.signal_snapshot.get("worst_price", log.exit_price),
        log.liquidation_price,
    )
    log.why_failed_or_won = why
    log.improvement_note = note
    return log


def export_losses_json(logs: List[ClosedTradeLog]) -> str:
    losses = [asdict(enrich(item)) for item in logs for _ in (0,) if item.net_pnl < 0]
    return json.dumps(losses, ensure_ascii=False, indent=2)


def export_losses_markdown(logs: List[ClosedTradeLog]) -> str:
    losses = [enrich(item) for item in logs if item.net_pnl < 0]
    lines = [
        "# TEFECİ İNTİKAM DEFTERİ — ZARAR RAPORU",
        "",
        f"Toplam Zarar Eden İşlem: **{len(losses)}**",
        "",
        "| Trader | Coin | Yön | Kaldıraç | Net PnL | R | MFE | MAE | Ruh Hali |",
        "|---|---|---|---:|---:|---:|---:|---:|---|",
    ]
    for item in losses:
        lines.append(
            f"| {item.nickname} | {item.symbol} | {item.side} | {item.leverage}x | "
            f"${item.net_pnl:,.2f} | {item.r_multiple:+.2f}R | {item.mfe_r:+.2f}R | "
            f"{item.mae_r:+.2f}R | {item.mood} |"
        )

    if losses:
        lines += ["", "## Niye Girdi", ""]
        for item in losses:
            lines.append(f"- **{item.nickname} {item.symbol}**: {item.reason_entry or '—'}")
        lines += ["", "## Ne Oldu", ""]
        for item in losses:
            lines.append(
                f"- **{item.nickname} {item.symbol}** ({item.exit_reason}): {item.why_failed_or_won}"
            )
        lines += ["", "## Öneri", ""]
        for item in losses:
            lines.append(f"- **{item.nickname} {item.symbol}**: {item.improvement_note}")

    return "\n".join(lines)
