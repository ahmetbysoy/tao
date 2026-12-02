"""T-ILH-10 — Replik havuzu + jargon seviyesi anahtarı.

Kaynak: `ahmetbysoy/tefeci` → `dialogues.ts` (285 satır): her karakter için 8 havuz
(selamlama, kredi talebi, karşı teklif, tehdit tepkisi, likidasyon nidası, büyük
kazanç, işlem girişi, borç ödemesi), `{rate}` şablonu ve plan md Cevap 28'deki
**"orta jargon"** tanımı.

TAO'da replikler bileşen içine gömülüydü; ton ayarı ve deterministik seçim yoktu.
Bu modül içeriği tek yerde toplar:
  * `temiz` seviyede sokak jargonu **hiç geçmez** (yayın güvenli),
  * her havuzun her seviyede en az 2 repliği var,
  * `pick(pool, seed)` **deterministik** (hash tabanlı, `Math.random` yasak),
  * `{rate}`/`{name}`/`{symbol}` yer tutucuları doldurulmadan metin üretilmez.

Davranış testleri TS'i `tsc` ile derleyip `node` ile çalıştırır: sözleşme değil,
gerçek çıktı ölçülür.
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
SRC = REPO / "src" / "frontend" / "content" / "dialogues.ts"


def _compile_and_run(script_body: str) -> dict:
    """dialogues.ts'i geçici dizine derler ve verilen node betiğini çalıştırır."""
    if shutil.which("node") is None or shutil.which("npx") is None:
        pytest.skip("node/npx yok")
    assert SRC.exists(), "src/frontend/content/dialogues.ts eksik"
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / "out"
        subprocess.run(
            [
                "npx",
                "tsc",
                str(SRC),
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
        compiled = next(out.rglob("dialogues.js"))
        harness = Path(tmp) / "probe.js"
        harness.write_text(
            f"const d = require({json.dumps(str(compiled))});\n"
            f"console.log(JSON.stringify((() => {{ {script_body} }})()));\n",
            encoding="utf-8",
        )
        proc = subprocess.run(
            ["node", str(harness)], check=True, capture_output=True, text=True
        )
        return json.loads(proc.stdout.strip().splitlines()[-1])


def test_module_exists_without_randomness():
    assert SRC.exists()
    src = SRC.read_text(encoding="utf-8")
    assert "Math.random" not in src, "replik seçimi rastgele olamaz"


def test_pools_cover_all_eight_kinds_and_have_two_lines_per_level():
    result = _compile_and_run(
        "const report = {};"
        "for (const [speaker, pools] of Object.entries(d.DIALOGUE_POOLS)) {"
        "  report[speaker] = {};"
        "  for (const [kind, lines] of Object.entries(pools)) {"
        "    report[speaker][kind] = {"
        "      total: lines.length,"
        "      temiz: d.linesForLevel(lines, 'temiz').length,"
        "      orta: d.linesForLevel(lines, 'orta').length,"
        "    };"
        "  }"
        "}"
        "return report;"
    )
    seen_kinds = set()
    for speaker, pools in result.items():
        assert len(pools) >= 4, f"{speaker} için en az 4 havuz beklenir"
        for kind, counts in pools.items():
            seen_kinds.add(kind)
            assert counts["total"] >= 2, f"{speaker}.{kind} en az 2 replik içermeli"
            assert counts["temiz"] >= 2, f"{speaker}.{kind} temiz seviyede 2 replik vermeli"
            assert counts["orta"] >= counts["temiz"]
    assert len(seen_kinds) == 8, f"8 havuz türünün tamamı kullanılmalı, görülen: {sorted(seen_kinds)}"


def test_clean_level_never_leaks_slang():
    result = _compile_and_run(
        "const bad = [];"
        "for (const [speaker, pools] of Object.entries(d.DIALOGUE_POOLS)) {"
        "  for (const [kind, lines] of Object.entries(pools)) {"
        "    for (const line of d.linesForLevel(lines, 'temiz')) {"
        "      for (const word of d.SLANG_WORDS) {"
        "        if (line.toLowerCase().includes(word)) bad.push([speaker, kind, word, line]);"
        "      }"
        "    }"
        "  }"
        "}"
        "return bad;"
    )
    assert result == [], f"temiz seviyede jargon kaçağı: {result}"


def test_pick_is_deterministic_per_seed():
    result = _compile_and_run(
        "const lines = d.DIALOGUE_POOLS.selo.tradeEntry;"
        "const out = [];"
        "for (const seed of [1, 7, 42, 1234]) out.push([seed, d.pick(lines, seed), d.pick(lines, seed)]);"
        "return out;"
    )
    for seed, first, second in result:
        assert first == second, f"seed {seed} için seçim kararsız"
    picks = {row[1] for row in result}
    assert len(picks) > 1, "farklı seed'ler farklı replik üretebilmeli"


def test_render_fills_placeholders():
    result = _compile_and_run(
        "return ["
        "  d.render('Faiz %{rate} olur {name}', { rate: 12, name: 'Selo' }),"
        "  d.render('{symbol} tahtası karıştı', { symbol: 'BTCUSDT' }),"
        "];"
    )
    assert result[0] == "Faiz %12 olur Selo"
    assert result[1] == "BTCUSDT tahtası karıştı"


def test_render_refuses_unfilled_placeholder():
    result = _compile_and_run(
        "try { d.render('Faiz %{rate} olur', {}); return 'NO_THROW'; }"
        "catch (e) { return 'THROW'; }"
    )
    assert result == "THROW", "doldurulmamış yer tutucu sessizce geçmemeli"


def test_line_for_returns_rendered_text_with_level_filter():
    result = _compile_and_run(
        "return ["
        "  d.lineFor('kemal', 'counterOffer', 5, { rate: 14 }, 'temiz'),"
        "  d.lineFor('kemal', 'counterOffer', 5, { rate: 14 }, 'orta'),"
        "];"
    )
    for text in result:
        assert "{" not in text and "}" not in text
        assert "14" in text
    assert all(isinstance(t, str) and t for t in result)


def test_line_for_unknown_pool_falls_back_gracefully():
    result = _compile_and_run(
        "try { return d.lineFor('selo', 'bilinmeyenHavuz', 1, {}); }"
        "catch (e) { return 'THROW'; }"
    )
    assert isinstance(result, str) and result and result != "THROW"


def test_negotiation_speech_bridge_uses_counter_offer_event():
    """T-ILH-06'nın `LOAN_COUNTER_OFFER` metni aynı havuzdan seslendirilebilmeli."""
    result = _compile_and_run(
        "return d.lineForEvent('LOAN_COUNTER_OFFER', { trader_id: 'kemal', counter_rate: 0.14 }, 3, 'orta');"
    )
    assert isinstance(result, str) and result
    assert "{" not in result and "}" not in result
