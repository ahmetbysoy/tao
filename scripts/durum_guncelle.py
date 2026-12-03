#!/usr/bin/env python3
"""`docs/DURUM.md` makine bloğunu tazeler.

Kullanım:
    python scripts/durum_guncelle.py
    python scripts/durum_guncelle.py --set testler="438 passed, 2 skipped" --set bundle_kb=58.87
    python scripts/durum_guncelle.py --check     # yazmaz, sadece eksik/yanlış alanları raporlar

Neden var: sohbet bağlamı kopsa bile "şu an ne çalışıyor" sorusunun cevabı depoda
kalsın. `tests/test_docs_structure.py` bloğun dolu ve taze olduğunu denetler.
"""

from __future__ import annotations

import argparse
import datetime as dt
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DOC = ROOT / "docs" / "DURUM.md"
START = "<!-- DURUM:START -->"
END = "<!-- DURUM:END -->"

#: Blokta bulunması zorunlu anahtarlar ve varsayılan/doğrulanan değerleri.
REQUIRED = {
    "guncellendi": None,          # bugünün tarihi
    "commit": None,               # kısa HEAD sha
    "motor": "github-actions",    # Render DEĞİL
    "workflow": "engine.yml",
    "kilit": "engine_lease",
    "frontend": "vercel",
}


def _git(*args: str) -> str:
    try:
        return subprocess.run(
            ["git", *args], cwd=ROOT, check=True, capture_output=True, text=True
        ).stdout.strip()
    except Exception:
        return ""


def parse_block(text: str) -> dict[str, str]:
    if START not in text or END not in text:
        return {}
    body = text.split(START, 1)[1].split(END, 1)[0]
    out: dict[str, str] = {}
    for line in body.splitlines():
        line = line.strip()
        if not line or line.startswith("#") or ":" not in line:
            continue
        key, value = line.split(":", 1)
        out[key.strip()] = value.strip().strip('"')
    return out


def render_block(values: dict[str, str]) -> str:
    order = [
        "guncellendi", "commit", "motor", "workflow", "kilit",
        "frontend", "kiracı", "testler", "bundle_kb",
    ]
    keys = [k for k in order if k in values] + sorted(set(values) - set(order))
    lines = [START] + [f"{k}: {values[k]}" for k in keys] + [END]
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="docs/DURUM.md makine bloğunu tazeler")
    parser.add_argument("--set", action="append", default=[], metavar="ANAHTAR=DEGER")
    parser.add_argument("--check", action="store_true", help="yazmadan denetle")
    args = parser.parse_args(argv)

    if not DOC.exists():
        print(f"[DURUM] {DOC} yok", file=sys.stderr)
        return 1

    text = DOC.read_text(encoding="utf-8")
    values = parse_block(text)

    values["guncellendi"] = dt.date.today().isoformat()
    sha = _git("rev-parse", "--short", "HEAD")
    if sha:
        values["commit"] = sha
    for key, default in REQUIRED.items():
        if default is not None:
            values.setdefault(key, default)
    for item in args.set:
        if "=" not in item:
            print(f"[DURUM] --set biçimi ANAHTAR=DEGER olmalı: {item}", file=sys.stderr)
            return 2
        key, value = item.split("=", 1)
        values[key.strip()] = value.strip()

    missing = [k for k in REQUIRED if k not in values]
    if args.check:
        if missing:
            print(f"[DURUM] eksik alanlar: {', '.join(missing)}")
            return 1
        print(f"[DURUM] blok tamam: motor={values['motor']} workflow={values['workflow']} commit={values.get('commit')}")
        return 0

    new_text = text
    if START in text and END in text:
        pattern = re.compile(re.escape(START) + r".*?" + re.escape(END), re.S)
        new_text = pattern.sub(render_block(values), text, count=1)
    else:
        new_text = text + "\n\n" + render_block(values) + "\n"

    DOC.write_text(new_text, encoding="utf-8")
    print(f"[DURUM] güncellendi: {DOC.relative_to(ROOT)} → motor={values['motor']} commit={values.get('commit')}")
    if missing:
        print(f"[DURUM] UYARI eksik alanlar: {', '.join(missing)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
