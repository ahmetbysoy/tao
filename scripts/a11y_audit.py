"""D5.2 — Erişilebilirlik (a11y) denetimi. SALT RAPOR: hiçbir şeyi değiştirmez.

Neden: inceleme raporu "erişilebilirlik analizini yeniden çalıştır, sonucu bana
göster; silme/düzeltme yapmadan önce onay al" diyor. Bu betik `dist/` çıktısını
yerel bir sunucuyla açar, gerçek tarayıcıda **axe-core** (WCAG 2.1 A/AA) kurallarını
koşar ve ihlalleri JSON olarak yazar.

Kullanım:
    npm run build && python scripts/a11y_audit.py

Çıkış kodu her zaman 0'dır (rapor aracı). Kapıya çevirmek istenirse
`--fail-on serious` gibi bir eşik eklenebilir; şimdilik bilinçli olarak yok.
"""

from __future__ import annotations

import functools
import http.server
import json
import pathlib
import socketserver
import sys
import threading
import time

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
AXE = ROOT / "node_modules" / "axe-core" / "axe.min.js"
SCAN_BRIDGE = ROOT / "scripts" / "axe_scan.js"
OUT = ROOT / "docs" / "qa" / "a11y_report.json"

# Oyun içi odalar (görsel QA koşucusuyla aynı gezinme sözleşmesi: data-room + nav etiketleri).
ROOMS = [
    ("market", "Piyasa", "Piyasa"),
    ("traders", "Kahvehane", "Kahve"),
    ("fitil", "Fitil & Kupa", "Fitil"),
    ("debts", "Senetler", "Senet"),
    ("replay", "Mum Tekrarı", "Tekrar"),
]

VIEWPORTS = {
    "mobile": {"width": 390, "height": 844, "is_mobile": True, "has_touch": True},
    "desktop": {"width": 1440, "height": 900, "is_mobile": False, "has_touch": False},
}


def serve(directory: pathlib.Path) -> tuple[socketserver.TCPServer, int]:
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(directory))

    class Quiet(handler.func):  # type: ignore[misc]
        def log_message(self, *_args):  # noqa: D401 - sessiz sunucu
            return

    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(directory)))
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, port


def scan(page, label: str) -> dict:
    """axe-core ile tara. Kural setleri ayrımı `scripts/axe_scan.js` içinde."""
    page.add_script_tag(path=str(AXE))
    page.add_script_tag(path=str(SCAN_BRIDGE))
    result = page.evaluate("() => window.__axeScan()")
    return {"label": label, "violations": result}


def enter_game(page, is_mobile: bool) -> bool:
    """Onay + giriş: görsel QA koşucusuyla birebir aynı yol (deterministik)."""
    try:
        page.locator("button:has-text('Sesi Dinle')").first.click()
        page.wait_for_timeout(250)
        page.locator("text=OKUDUM VE ONAYLIYORUM").first.click()
        page.locator("button:has-text('KAHVEHANEYE')").first.click()
        page.wait_for_selector('[data-room="market"]', timeout=15000)
        page.wait_for_timeout(700)
        return True
    except Exception as exc:  # giriş yolu değişirse rapor bunu dürüstçe söyler
        print(f"[A11Y] oyuna girilemedi ({type(exc).__name__}) — oda taramaları atlandı")
        return False


def go_to_room(page, slug: str, desktop_label: str, mobile_label: str, is_mobile: bool) -> bool:
    try:
        if is_mobile:
            page.locator(f"nav button:has-text('{mobile_label}')").first.click()
        else:
            page.locator(f"header button:has-text('{desktop_label}')").first.click()
        page.wait_for_selector(f'[data-room="{slug}"]', timeout=15000)
        page.wait_for_timeout(600)
        return True
    except Exception:
        return False


def main() -> int:
    if not DIST.is_dir():
        print("dist/ yok — önce `npm run build`")
        return 1
    if not AXE.is_file():
        print("axe-core yok — `npm i -D axe-core`")
        return 1
    if not SCAN_BRIDGE.is_file():
        print("scripts/axe_scan.js yok")
        return 1

    from playwright.sync_api import sync_playwright

    httpd, port = serve(DIST)
    url = f"http://127.0.0.1:{port}/"
    report: dict = {"url": url, "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "scans": []}

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(args=["--no-sandbox"])
            for name, vp in VIEWPORTS.items():
                ctx = browser.new_context(
                    viewport={"width": vp["width"], "height": vp["height"]},
                    is_mobile=vp["is_mobile"],
                    has_touch=vp["has_touch"],
                )
                page = ctx.new_page()
                page.goto(url, wait_until="networkidle", timeout=60000)
                page.wait_for_timeout(3000)
                report["scans"].append(scan(page, f"hero-{name}"))

                # Onay kapısı varsa geç, oyun ekranını da denetle.
                for label in ("OKUDUM", "Kabul"):
                    try:
                        el = page.get_by_text(label, exact=False).first
                        if el.is_visible():
                            el.click()
                            page.wait_for_timeout(1500)
                    except Exception:
                        pass
                if page.evaluate("document.body.innerText").strip() != "":
                    report["scans"].append(scan(page, f"consent-{name}"))

                # Oyun içi 5 oda (asıl ürün yüzeyi)
                if enter_game(page, vp["is_mobile"]):
                    for slug, desktop_label, mobile_label in ROOMS:
                        if go_to_room(page, slug, desktop_label, mobile_label, vp["is_mobile"]):
                            report["scans"].append(scan(page, f"room-{slug}-{name}"))
                        else:
                            report["skipped_rooms"] = report.get("skipped_rooms", []) + [
                                f"{slug}-{name}"
                            ]

                    # FAZ B6: Adaptasyon Günlüğü paneli (rozet → panel) ayrı taranır;
                    # panel varsayılan olarak kapalı olduğu için oda taraması onu görmez.
                    try:
                        # Panel taraması odaların son durağından (replay) ODA 01'e döner.
                        go_to_room(page, "market", "Piyasa", "Piyasa", vp["is_mobile"])
                        # Bildirim merkezi ODA 01'in "Pozisyonlar" alt sekmesinde yaşıyor.
                        sub = page.locator('button:has-text("Pozisyonlar")').first
                        if sub.is_visible():
                            sub.click()
                            page.wait_for_timeout(700)
                        page.locator('[aria-label="Adaptasyon günlüğünü aç"]').first.click()
                        page.wait_for_timeout(900)
                        report["scans"].append(scan(page, f"panel-adaptation-{name}"))
                        page.keyboard.press("Escape")
                        page.wait_for_timeout(400)
                    except Exception:
                        report.setdefault("skipped_panels", []).append(f"adaptation-{name}")
                ctx.close()
            browser.close()
    finally:
        httpd.shutdown()

    # Özet
    totals: dict[str, dict] = {}
    for s in report["scans"]:
        for v in s["violations"]:
            key = v["id"]
            entry = totals.setdefault(
                key,
                {
                    "id": key,
                    "impact": v["impact"],
                    "standard": v.get("standard", "wcag"),
                    "help": v["help"],
                    "nodes": 0,
                    "seen_in": [],
                    "targets": v.get("targets", []),
                    "sample": v.get("sample", ""),
                },
            )
            entry["nodes"] += v["nodes"]
            entry["seen_in"].append(s["label"])
    report["summary"] = sorted(totals.values(), key=lambda e: {"critical": 0, "serious": 1, "moderate": 2, "minor": 3}.get(e["impact"], 9))

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    if not report["summary"]:
        print("[A11Y] ihlal yok (WCAG 2.1 A/AA + best-practice, axe-core)")
    else:
        print(f"[A11Y] {len(report['summary'])} kural ihlali:")
        for e in report["summary"]:
            print(f"   • [{e['standard']}/{e['impact']}] {e['id']} — {e['help']} ({e['nodes']} düğüm)")
            if e.get("targets"):
                print(f"       örnek: {e['targets'][0][:100]}")
            print(f"       görüldüğü yerler: {', '.join(sorted(set(e['seen_in'])))}")
    print(f"[RAPOR] {OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
