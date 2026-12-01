"""B2/B3 — Deterministik parametre kalibrasyonu.

Rastgelelik yok: aynı (params, metrics, regime, pressure) → aynı yeni params.
Kurallar oyunun tezinden gelir:

  1) Kötü performans → riski geri çek.
  2) İyi performans → kontrollü büyüme (üst sınır bounds'ta).
  3) STORM rejimi → daha dar stop, daha düşük kaldıraç, daha küçük boyut.
  3b) Drawdown > %15 → marj kısılır.
  4) Borç baskısı > 60 → trader agresifleşir (borç tuzağı dinamiği).
  5) Her durumda PARAM_BOUNDS'a clamp — sınırsız büyüme yok.
"""

from __future__ import annotations

from typing import Dict, List, Tuple

from src.backend.traders.perf import PerfMetrics

#: Parametre isimleri ve izin verilen aralıklar.
PARAM_BOUNDS: Dict[str, Tuple[float, float]] = {
    "margin_scale": (0.50, 1.50),   # trader'ın kendi margin_fraction'ına çarpan
    "max_lev": (2.0, 75.0),         # kaldıraç üst sınırı
    "sl_tightness": (0.60, 1.40),   # <1 = daha dar stop
}

DEFAULT_PARAMS: Dict[str, float] = {
    "margin_scale": 1.0,
    "max_lev": 20.0,
    "sl_tightness": 1.0,
}

#: Kalibrasyon için gereken en az işlem sayısı.
MIN_SAMPLES = 20
#: Bu sayıda yeni işlemden sonra yeniden kalibre et.
RECALIBRATE_EVERY_TRADES = 20
#: Ya da bu süre geçtikten sonra (5 dk).
RECALIBRATE_EVERY_MS = 300_000
#: Borç baskısı eşiği (tur2_engine.pressure_pct ile aynı ölçek).
PRESSURE_AGGRESSIVE = 60
#: Drawdown koruması: yüzde bu eşiği aşınca marj kısılır.
DRAWDOWN_GUARD_PCT = 15.0


def clamp_params(params: Dict[str, float]) -> Dict[str, float]:
    """Bilinmeyen anahtarları atar, bilinenleri aralığa sıkıştırır, 4 haneye yuvarlar."""
    out: Dict[str, float] = {}
    for key, (low, high) in PARAM_BOUNDS.items():
        raw = float(params.get(key, DEFAULT_PARAMS[key]))
        out[key] = round(min(high, max(low, raw)), 4)
    return out


def calibrate(
    params: Dict[str, float],
    metrics: PerfMetrics,
    regime: str,
    pressure_pct: float,
) -> Tuple[Dict[str, float], List[str]]:
    """Yeni parametreleri ve nedenlerini döner (nedenler Adaptasyon Günlüğü'ne gider)."""
    p = clamp_params(params)
    reasons: List[str] = []

    # 1) Kötü performans → riski geri çek
    if metrics.n >= MIN_SAMPLES and metrics.expectancy < 0:
        p["margin_scale"] = p["margin_scale"] * 0.85
        p["max_lev"] = p["max_lev"] * 0.75
        reasons.append(
            f"kötü performans (n={metrics.n}, beklenti={metrics.expectancy:+.2f}) — risk geri çekildi"
        )
    # 2) İyi performans → kontrollü büyüme
    elif metrics.n >= MIN_SAMPLES and metrics.expectancy > 0:
        p["margin_scale"] = p["margin_scale"] * 1.10
        reasons.append(
            f"iyi performans (n={metrics.n}, isabet=%{metrics.win_rate * 100:.0f}) — marj büyütüldü"
        )

    # 3) Rejim uyumu (volatilite hedefli boyutlandırma: STORM'da boyut küçülür)
    if regime == "STORM":
        p["sl_tightness"] = p["sl_tightness"] * 0.90
        p["max_lev"] = p["max_lev"] * 0.50
        p["margin_scale"] = p["margin_scale"] * 0.75
        reasons.append(
            "rejim STORM — stop daraltıldı, kaldıraç yarıya indi, pozisyon boyutu küçüldü"
        )

    # 3b) Drawdown koruması (P1-3): derin düşüşten sonra marj kısılır
    if metrics.max_drawdown_pct > DRAWDOWN_GUARD_PCT:
        p["margin_scale"] = p["margin_scale"] * 0.90
        reasons.append(
            f"drawdown %{metrics.max_drawdown_pct:.1f} > %{DRAWDOWN_GUARD_PCT:.0f} — marj kısıldı"
        )

    # 4) Borç baskısı → agresifleşme (oyunun kalbi)
    if pressure_pct > PRESSURE_AGGRESSIVE:
        p["margin_scale"] = p["margin_scale"] * 1.25
        p["max_lev"] = p["max_lev"] * 1.50
        p["sl_tightness"] = p["sl_tightness"] * 0.90
        reasons.append(f"borç baskısı {pressure_pct:.0f}/100 — agresif moda geçildi")

    clamped = clamp_params(p)
    # Yalnız gerçekten değişen anahtarları raporla (log gürültüsü olmasın).
    reasons = [r for r in reasons if r]
    return clamped, reasons


def describe_change(before: Dict[str, float], after: Dict[str, float]) -> str:
    """'margin_scale 0.8500 → 1.0625, max_lev 20 → 12' biçiminde okunur fark üretir."""
    parts: List[str] = []
    for key in PARAM_BOUNDS:
        if key in before and key in after and before[key] != after[key]:
            parts.append(f"{key} {before[key]:g} → {after[key]:g}")
    return ", ".join(parts)
