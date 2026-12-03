"""Doküman yapısı bekçisi.

Amaç: sohbet bağlamı kopsa bile deponun kendini anlatması. Buradaki kurallar
`docs/README.md`'de söz verilen kuralların aynısıdır — biri diğerinden kopamaz.

K-07: "Render motor sanıldı" hatası bir daha oluşmasın diye, Render'dan bahseden her
doküman aynı dosyada `atıl` ya da `arşiv` damgası taşımak zorunda.
"""

from __future__ import annotations

import datetime as dt
import re
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
CATALOG = DOCS / "README.md"
DURUM = DOCS / "DURUM.md"
OPERASYON = DOCS / "OPERASYON.md"
ARCHIVE = DOCS / "archive"

START = "<!-- DURUM:START -->"
END = "<!-- DURUM:END -->"

REQUIRED_KEYS = ("guncellendi", "commit", "motor", "workflow", "kilit")


def _fold(text: str) -> str:
    """Türkçe büyük/küçük harf güvenli katlama (ARŞİV → arşiv, İSTİSNA → istisna).

    NFKD kullanılmaz: Türkçe harfleri (ş, ğ, ı) ayrıştırıp aramayı bozuyor.
    """
    text = text.replace("İ", "i").replace("I", "ı").lower()
    tablo = str.maketrans("ışğçöüâî", "isgcouai")
    return text.translate(tablo)


def _docs_files() -> list[Path]:
    return sorted(p for p in DOCS.rglob("*.md") if p.is_file())


def _workflows() -> list[Path]:
    return sorted((ROOT / ".github" / "workflows").glob("*.yml"))


def _detail(problems: list[str]) -> str:
    return "\n".join(f"  - {p}" for p in problems)


def test_catalog_lists_every_doc():
    """docs/ altındaki her Markdown dosyası katalogda adıyla geçmeli."""
    catalog = CATALOG.read_text(encoding="utf-8")
    missing = [str(p.relative_to(ROOT)) for p in _docs_files() if p.name not in catalog]
    assert not missing, (
        "docs/README.md kataloğuna eklenmemiş dosyalar:\n" + _detail(missing)
    )


def test_operasyon_names_every_workflow():
    """Her GitHub Actions workflow'u OPERASYON.md'de adıyla anılmalı."""
    text = OPERASYON.read_text(encoding="utf-8")
    missing = [p.name for p in _workflows() if p.name not in text]
    assert not missing, (
        "docs/OPERASYON.md'de geçmeyen workflow'lar:\n" + _detail(missing)
    )


def test_durum_machine_block_is_complete():
    """DURUM.md makine bloğu dolu olmalı ve motoru doğru söylemeli."""
    text = DURUM.read_text(encoding="utf-8")
    assert START in text and END in text, "DURUM.md makine bloğu (DURUM:START/END) yok"

    body = text.split(START, 1)[1].split(END, 1)[0]
    values = {}
    for line in body.splitlines():
        if ":" in line:
            key, value = line.split(":", 1)
            values[key.strip()] = value.strip()

    eksik = [k for k in REQUIRED_KEYS if not values.get(k)]
    assert not eksik, f"DURUM.md makine bloğunda boş alanlar: {eksik}\n{dict(values)}"

    assert values["motor"].lower() == "github-actions", (
        f"motor 'github-actions' olmalı, bulunan: {values['motor']!r} — "
        "Render atıl yoldur (K-02), bkz. docs/OPERASYON.md §6"
    )
    workflow = ROOT / ".github" / "workflows" / values["workflow"]
    assert workflow.exists(), f"DURUM.md'deki workflow dosyası yok: {values['workflow']}"

    raw = values["guncellendi"]
    assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw), f"guncellendi YYYY-AA-GG olmalı: {raw!r}"


def test_durum_is_fresh_relative_to_last_commit():
    """DURUM.md son commit'e 14 günden yakın olmalı (doküman çürümesin)."""
    text = DURUM.read_text(encoding="utf-8")
    body = text.split(START, 1)[1].split(END, 1)[0]
    guncel = None
    for line in body.splitlines():
        if line.strip().startswith("guncellendi:"):
            guncel = line.split(":", 1)[1].strip()
    assert guncel, "DURUM.md'de guncellendi satırı yok"

    try:
        commit_iso = subprocess.run(
            ["git", "log", "-1", "--format=%cs"],
            cwd=ROOT, check=True, capture_output=True, text=True,
        ).stdout.strip()
    except Exception:  # git yoksa (nadir) kuralı atla
        pytest.skip("git yok")

    if not commit_iso:
        pytest.skip("commit yok")

    guncel_t = dt.date.fromisoformat(guncel)
    commit_t = dt.date.fromisoformat(commit_iso)
    fark = abs((commit_t - guncel_t).days)
    assert fark <= 14, (
        f"DURUM.md {guncel} tarihli, son commit {commit_iso} → {fark} gün fark. "
        "`python scripts/durum_guncelle.py` çalıştır ve commit'e ekle."
    )


def test_render_mentions_are_marked_inactive_or_archived():
    """Render'dan bahseden doküman aynı dosyada atıl/arşiv damgası taşımalı (K-07)."""
    ihlal = []
    for path in _docs_files():
        folded = _fold(path.read_text(encoding="utf-8"))
        if "render" not in folded:
            continue
        if not ("atil" in folded or "arsiv" in folded):
            ihlal.append(str(path.relative_to(ROOT)))
    assert not ihlal, (
        "Render'dan bahsedip 'atıl'/'arşiv' damgası taşımayan dokümanlar "
        "(yanlış operasyon yolunu tekrar öğretir):\n" + _detail(ihlal)
    )


def test_archived_docs_are_stamped():
    """Arşivdeki her dosya '> ARŞİV' damgasıyla başlamalı."""
    eksik = [
        str(p.relative_to(ROOT))
        for p in sorted(ARCHIVE.rglob("*"))
        if p.is_file() and not p.name.startswith(".")
        and not _fold(p.read_text(encoding="utf-8")).startswith("> arsiv")
    ]
    assert not eksik, "'> ARŞİV' damgası olmayan arşiv dosyaları:\n" + _detail(eksik)


def test_durum_mentions_active_engine_and_not_render_as_engine():
    """DURUM.md motoru engine.yml olarak, kilit de engine_lease olarak yazmalı."""
    values = {}
    body = DURUM.read_text(encoding="utf-8").split(START, 1)[1].split(END, 1)[0]
    for line in body.splitlines():
        if ":" in line:
            key, value = line.split(":", 1)
            values[key.strip()] = value.strip()
    assert values.get("workflow") == "engine.yml"
    assert values.get("kilit") == "engine_lease"
