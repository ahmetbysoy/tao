"""T-ILH-03 — Teyit puanı (0-100) ve veto katmanı.

İlham: `ahmetbysoy/tefeci` → `strategyBrain.ts:120-200`. Orada sinyal bir bool
değil, **ağırlıklı puan**; ve iki tür "hayır" var: sahte duvar (defter bir yönde
dolu, akış ters) ve makas/aşırı bölge uyarıları. Bu modül o fikri TAO'ya taşır.

Üç bilinçli fark:
  1. **Deterministik**: rastgelelik yok; aynı snapshot → aynı puan.
  2. **Muhafazakâr** (kullanıcı kararı, 2 Aralık 2026): puan ve veto yalnız
     *kayda geçer*; `execute_order` kararı bu fazda değişmez. Kapıya dönüşmesi
     ayrı bir karardır (T-ILH-03b) ve test onu kilitler.
  3. **Snapshot tabanlı**: her trader zaten `TradeSignal.signal_snapshot` ile
     sinyalini gerekçelendiriyor; puan o kanıtın üstünden hesaplanır.

Snapshot anahtarları (hepsi opsiyonel; eksik olan katkı vermez):
  obi          — emir defteri alıcı oranı (0..1)
  rsi          — RSI(14)
  cvd_ratio    — taker alıcı oranı (0..1) [T-ILH-04 ile motele girecek]
  volume_surge — hacim patlama katsayısı (1.0 = normal)
  liq_notional — son likidasyon büyüklüğü (USDT)
  spread_pct   — makas yüzdesi

Vetolar (bu fazda danışman):
  * spoofing   — defter güçlü alıcı ama CVD satıcı (ya da tersi)
  * makas      — spread > 0.08%
  * aşırı bölge— LONG sinyalde RSI ≥ 80 / SHORT sinyalde RSI ≤ 20 (tepe/dip kovalamak)
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Mapping, Optional, Tuple

#: Ağırlıklar tek kaynak: testler bunları sabitler. Toplam 100.
DEFAULT_WEIGHTS: Mapping[str, int] = {
    "orderbook": 25,
    "momentum": 20,
    "flow": 25,
    "volume": 15,
    "liquidation": 15,
}

#: 0.5'ten bu kadar sapma "tam güç" sayılır (0.85 / 0.15).
_FULL_EDGE = 0.35

#: Sahte duvar: defter bu kadar güçlü, akış bu kadar tersse duvar sahte.
SPOOF_BOOK = 0.65
SPOOF_FLOW = 0.40

#: Makas bu yüzdenin üstündeyse tahta güvenilmez.
WIDE_SPREAD_PCT = 0.08

#: Aşırı bölge eşikleri (LONG için üst, SHORT için alt).
OVERBOUGHT_RSI = 80.0
OVERSOLD_RSI = 20.0

_LONG = "LONG"
_SHORT = "SHORT"


@dataclass(frozen=True, slots=True)
class ConfidenceResult:
    """Bir sinyalin teyit fotoğrafı."""

    score: int
    breakdown: Tuple[Tuple[str, int], ...]
    veto: Optional[str]


def _num(snapshot: Mapping[str, Any], key: str) -> Optional[float]:
    value = snapshot.get(key)
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        try:
            return float(value)
        except ValueError:
            return None
    return None


def _edge_points(value: float, weight: int) -> int:
    """0.5'ten sapmayı 0..weight aralığına çevirir (yön zaten seçilmiş)."""
    return int(round(min(1.0, abs(value - 0.5) / _FULL_EDGE) * weight))


def _signed_edge(value: float, side: str, weight: int) -> int:
    """Yönlü kenar: değer seçilen yönü desteklemiyorsa 0."""
    favors_long = value > 0.5
    if (side == _LONG) != favors_long:
        return 0
    return _edge_points(value, weight)


def _momentum_points(rsi: float, side: str, weight: int) -> int:
    """RSI: trend devamı (50-70 / 30-50) ve aşırı bölgeden dönüş puanı."""
    if side == _LONG:
        if 50.0 < rsi <= 70.0:
            return int(round(min(1.0, (rsi - 50.0) / 20.0) * weight))
        if rsi < 30.0:
            return int(round(min(1.0, (30.0 - rsi) / 15.0) * weight))
        return 0
    if 30.0 <= rsi < 50.0:
        return int(round(min(1.0, (50.0 - rsi) / 20.0) * weight))
    if rsi > 70.0:
        return int(round(min(1.0, (rsi - 70.0) / 15.0) * weight))
    return 0


def _volume_points(surge: float, weight: int) -> int:
    if surge <= 1.0:
        return 0
    return int(round(min(1.0, (surge - 1.0) / 2.0) * weight))


def _liquidation_points(notional: float, weight: int) -> int:
    """Likidasyon akışı ters yön teyidi sayılır (stop avı sonrası dönüş)."""
    if notional <= 0:
        return 0
    return weight if notional >= 10_000.0 else int(round(weight * notional / 10_000.0))


def _breakdown(
    snapshot: Mapping[str, Any], side: str, weights: Mapping[str, int]
) -> Tuple[Tuple[str, int], ...]:
    obi = _num(snapshot, "obi")
    rsi = _num(snapshot, "rsi")
    cvd = _num(snapshot, "cvd_ratio")
    surge = _num(snapshot, "volume_surge")
    liq = _num(snapshot, "liq_notional")

    parts = {
        "orderbook": _signed_edge(obi, side, weights["orderbook"]) if obi is not None else 0,
        "momentum": _momentum_points(rsi, side, weights["momentum"]) if rsi is not None else 0,
        "flow": _signed_edge(cvd, side, weights["flow"]) if cvd is not None else 0,
        "volume": _volume_points(surge, weights["volume"]) if surge is not None else 0,
        "liquidation": (
            _liquidation_points(liq, weights["liquidation"]) if liq is not None else 0
        ),
    }
    # Sıfır katkılar raporda görünmez (gürültü yok), sıra sabit.
    return tuple((name, pts) for name, pts in parts.items() if pts > 0)


def _veto_reason(
    snapshot: Mapping[str, Any], side: str
) -> Optional[str]:
    spread = _num(snapshot, "spread_pct")
    if spread is not None and spread > WIDE_SPREAD_PCT:
        return f"makas çok açık (%{spread:.3f}) — tahta güvenilmez"

    obi = _num(snapshot, "obi")
    cvd = _num(snapshot, "cvd_ratio")
    if obi is not None and cvd is not None:
        if obi >= SPOOF_BOOK and cvd < SPOOF_FLOW:
            return "spoofing: alış duvarı var ama CVD satıcı (sahte duvar)"
        if obi <= 1.0 - SPOOF_BOOK and cvd > 1.0 - SPOOF_FLOW:
            return "spoofing: satış duvarı var ama CVD alıcı (sahte duvar)"

    rsi = _num(snapshot, "rsi")
    if rsi is not None:
        if side == _LONG and rsi >= OVERBOUGHT_RSI:
            return f"aşırı alım tepesinde long (RSI {rsi:.0f})"
        if side == _SHORT and rsi <= OVERSOLD_RSI:
            return f"aşırı satım dibinde short (RSI {rsi:.0f})"

    return None


def score_signal(
    side: str,
    snapshot: Mapping[str, Any],
    weights: Optional[Mapping[str, int]] = None,
) -> ConfidenceResult:
    """Sinyali 0-100 arası puanla; varsa veto gerekçesini döndür (saf fonksiyon)."""
    w = dict(DEFAULT_WEIGHTS if weights is None else weights)
    norm_side = _LONG if str(side).upper() in ("LONG", "BUY") else _SHORT

    veto = _veto_reason(snapshot, norm_side)
    if veto is not None:
        return ConfidenceResult(score=0, breakdown=(), veto=veto)

    breakdown = _breakdown(snapshot, norm_side, w)
    return ConfidenceResult(
        score=min(100, sum(points for _, points in breakdown)),
        breakdown=breakdown,
        veto=None,
    )
