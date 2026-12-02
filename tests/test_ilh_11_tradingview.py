"""T-ILH-11 (opsiyonel) — TradingView derin bağlantısı.

Kaynak: `ahmetbysoy/tefeci` → `PositionsTab.tsx:70-90`: her pozisyon kartında
`BINANCE:<SYM>.P` için TradingView linki. TAO'da kendi mum grafiği var, bu yüzden
**iframe/modal yok** (CSP + gizlilik + bundle). Yalnız `target="_blank"` + 
`rel="noopener noreferrer"` taşıyan küçük bir bağlantı eklenir.

Erişilebilirlik: dokunma alanı ≥ 44 px (Tailwind `min-h-11`/`min-w-11`), bağlantı
`aria-label` ile adlandırılır.
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[1]
UTIL = REPO / "src" / "frontend" / "utils" / "tradingView.ts"
DOSSIER = REPO / "src" / "frontend" / "components" / "TraderDossierSheet.tsx"


def _run(url_helper_body: str):
    if shutil.which("node") is None or shutil.which("npx") is None:
        pytest.skip("node/npx yok")
    assert UTIL.exists(), "src/frontend/utils/tradingView.ts eksik"
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / "out"
        subprocess.run(
            [
                "npx",
                "tsc",
                str(UTIL),
                "--outDir",
                str(out),
                "--module",
                "commonjs",
                "--target",
                "ES2020",
                "--skipLibCheck",
            ],
            check=True,
            cwd=REPO,
            capture_output=True,
        )
        compiled = next(out.rglob("tradingView.js"))
        harness = Path(tmp) / "probe.js"
        harness.write_text(
            f"const tv = require({json.dumps(str(compiled))});\n"
            f"console.log(JSON.stringify((() => {{ {url_helper_body} }})()));\n",
            encoding="utf-8",
        )
        proc = subprocess.run(["node", str(harness)], check=True, capture_output=True, text=True)
        return json.loads(proc.stdout.strip().splitlines()[-1])


def test_url_uses_binance_perpetual_symbol():
    result = _run("return tv.buildTradingViewUrl('BTCUSDT');")
    assert result is not None
    assert result.startswith("https://www.tradingview.com/chart/?symbol=")
    assert "BINANCE%3ABTCUSDT.P" in result or "BINANCE:BTCUSDT.P" in result


def test_symbol_case_and_whitespace_are_normalised():
    assert _run("return tv.buildTradingViewUrl(' ethusdt ');") == _run(
        "return tv.buildTradingViewUrl('ETHUSDT');"
    )


def test_invalid_symbol_returns_null():
    assert _run("return tv.buildTradingViewUrl('');") is None
    assert _run("return tv.buildTradingViewUrl('BTC USDT');") is None
    assert _run("return tv.buildTradingViewUrl('<script>');") is None


def test_helper_has_no_randomness_and_no_iframe():
    src = UTIL.read_text(encoding="utf-8")
    assert "Math.random" not in src
    assert "iframe" not in src.lower()


def test_component_links_open_safely():
    src = DOSSIER.read_text(encoding="utf-8")
    assert "buildTradingViewUrl" in src, "bileşen yardımcıyı kullanmıyor"
    assert 'rel="noopener noreferrer"' in src
    assert 'target="_blank"' in src
    assert "aria-label" in src


def test_component_touch_target_is_at_least_44px():
    src = DOSSIER.read_text(encoding="utf-8")
    usage = src.index("href={buildTradingViewUrl")
    anchor = src[usage : src.index("</a>", usage)]
    window = anchor
    assert "min-h-11" in window or "min-h-[44px]" in window, "dokunma alanı 44 px altına düşmemeli"
    assert "min-w-11" in window or "min-w-[44px]" in window, "genişlik 44 px olmalı"
