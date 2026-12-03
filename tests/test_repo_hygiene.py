"""Depo hijyeni bekçisi.

3 Aralık 2026 temizliğinden sonra bir daha oluşmaması gereken durumlar:
- Ölü Supabase projesine (`fahp…otfgig`, 3 Aralık'ta kapandı) giden işaretçi (kod veya canlı doküman).
- Motoru Render'da sanan **canlı** doküman/yapılandırma (arşiv serbest, bkz. K-10).
- `docs/` dışına taşmış tek seferlik inceleme dosyaları.
"""

from __future__ import annotations

import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]

# Ref parçalardan kurulur: bu dosyanın kendisi de taranıyor ve bekçi testi
# kendi içindeki düz metni "ihlal" saymamalı (ilk sürümde CI'da tam bu oldu).
OLU_PROJE_REF = "fahpgqokdojj" + "xxotfgig"
CANLI_REF = "vetyuatoejllvzycaqfj"

#: Arşiv ve tarihsel kayıt dosyaları bilinçli olarak eski adı anabilir.
TARIHsel = (
    "docs/archive/",
    "docs/AUTH_TODO.md",
    "docs/A2_KOMUT_SAHIPLIGI.md",
    "docs/review/TEFECI_TODO_YENI_ISLER.md",
    "tests/test_repo_hygiene.py",  # bekçinin kendisi
)

TARANACAK_UZANTI = {
    ".py", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".json", ".yml", ".yaml",
    ".md", ".toml", ".sql", ".html", ".css",
}


def _tracked() -> list[Path]:
    try:
        out = subprocess.run(
            ["git", "ls-files"], cwd=ROOT, check=True, capture_output=True, text=True
        ).stdout.splitlines()
    except Exception:
        pytest.skip("git yok")
    return [ROOT / f for f in out if f and (ROOT / f).is_file()]


def test_no_dead_supabase_project_ref_in_code():
    """Kodda ölü proje ref'i kalmamalı (fallback URL'ler sessizce 404'e gidiyordu)."""
    ihlal = []
    for path in _tracked():
        rel = path.relative_to(ROOT).as_posix()
        if rel.startswith(TARIHsel) or path.suffix not in TARANACAK_UZANTI:
            continue
        if OLU_PROJE_REF in path.read_text(encoding="utf-8", errors="ignore"):
            ihlal.append(rel)
    assert not ihlal, (
        f"Ölü proje ref'i ({OLU_PROJE_REF}) taşıyan dosyalar — güncel ref: {CANLI_REF}:\n"
        + "\n".join(f"  - {i}" for i in ihlal)
    )


def test_no_live_doc_claims_render_engine():
    """Canlı doküman 'motor Render'da çalışır' iddiasını taşımamalı (K-07)."""
    yasak = ("render'da çalış", "render'da ayağa", "onrender.com/functions")
    # Düzeltme/olumsuzlama bağlamı: "Render'da çalışıyor" ifadesi yalnız bir yanlış
    # teşhisi ANLATMAK için geçebilir; asıl yasak olan iddia olarak kullanmak.
    baglam = ("değil", "yanlış", "düzeltme", "atıl", "sanı", "artık", "kullanılm")
    ihlal = []
    for path in sorted((ROOT / "docs").rglob("*.md")) + [ROOT / "readme.md", ROOT / "AGENTS.md"]:
        rel = path.relative_to(ROOT).as_posix()
        if rel.startswith("docs/archive/") or not path.exists():
            continue
        satirlar = path.read_text(encoding="utf-8").lower().replace("i̇", "i").splitlines()
        for i, satir in enumerate(satirlar):
            if not any(k in satir for k in yasak):
                continue
            pencere = " ".join(satirlar[max(0, i - 1): i + 2])
            if any(b in pencere for b in baglam):
                continue
            ihlal.append(f"{rel}:{i + 1} → {satir.strip()[:70]!r}")
    assert not ihlal, "Motor Render'da sanılan ifadeler:\n" + "\n".join(f"  - {i}" for i in ihlal)


def test_readme_points_to_agent_entry():
    """Kök readme, ajan girişini ve canlı durum dosyasını işaret etmeli."""
    text = (ROOT / "readme.md").read_text(encoding="utf-8")
    for hedef in ("docs/DURUM.md", "docs/OPERASYON.md", "docs/KARARLAR.md", "AGENTS.md"):
        assert hedef in text, f"readme.md {hedef} dosyasına yönlendirmiyor"


def test_agents_entry_exists_and_is_short():
    """AGENTS.md soğuk başlangıç için var ve kısa olmalı (60 saniyelik özet)."""
    p = ROOT / "AGENTS.md"
    assert p.exists(), "AGENTS.md yok — yeni oturum bağlamı kaybeder"
    satir = len(p.read_text(encoding="utf-8").splitlines())
    assert satir <= 90, f"AGENTS.md çok uzun ({satir} satır); özet olmalı"


def test_docs_script_is_executable_entry():
    """durum_guncelle.py --check çalışır durumda olmalı."""
    r = subprocess.run(
        ["python", "scripts/durum_guncelle.py", "--check"],
        cwd=ROOT, capture_output=True, text=True,
    )
    assert r.returncode == 0, f"durum_guncelle.py --check başarısız:\n{r.stdout}\n{r.stderr}"
