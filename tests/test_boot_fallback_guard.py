"""BOOT-GUARD: siyah ekran yerine okunabilir hata + Yenile.

Kullanıcı raporu: telefonda tamamen siyah ekran (tek gri daire), hiç metin/hata yok.
Kök neden tarayıcıda kesinleşmedi; bu yüzden ürün tarafında *sessiz siyah ekranı*
imkânsız hale getiriyoruz: ana JS parçası yüklenemezse/çalışmazsa index.html'deki
inline boot guardası görünür bir Türkçe mesaj + `Yenile` düğmesi basar.

Kurallar:
- Guard `index.html` içinde INLINE'dır: ana JS paketine girmez, 72.000 B bütçesine etkisi sıfır.
- Module script'ten ÖNCE kaydedilir; yani parça hiç çalışmasa bile dinleyiciler kurulur.
- Uygulama gerçekten mount olduysa (#root dolu) guarda hiçbir şey göstermez.
- `animate-pulse` yok, sahte veri yok, yeni npm bağımlılığı yok.

Statik testler her ortamda koşar; gerçek Chromium testleri
`TAO_REQUIRE_RUNTIME_TESTS=1` / CI altında zorunludur.
"""

from __future__ import annotations

import functools
import http.server
import re
import socketserver
import threading
from pathlib import Path

import pytest

from runtime_test_helpers import require_esbuild_and_playwright

ROOT = Path(__file__).resolve().parents[1]
INDEX_HTML = ROOT / "index.html"

FORBIDDEN_PULSE = "animate" + "-pulse"
BOOT_SCRIPT_TIMEOUT_MS = 12000


def _html() -> str:
    return INDEX_HTML.read_text(encoding="utf-8")


def _boot_block() -> str:
    """`<div id="boot-fallback">` + inline guarda script'i."""
    html = _html()
    start = html.index('id="boot-fallback"')
    end = html.index('type="module"', start)
    return html[start:end]


# ---------------------------------------------------------------- statik kontrat


def test_boot_fallback_present_and_hidden_by_default() -> None:
    html = _html()
    assert 'id="boot-fallback"' in html
    assert 'id="boot-reason"' in html
    # Varsayılan olarak gizli: normal yüklemede asla görünmemeli.
    assert "display:none" in html
    assert "display: flex" not in html or "el.style.display" in html


def test_boot_fallback_has_reload_button() -> None:
    block = _boot_block()
    assert "location.reload()" in block
    assert "Yenile" in block


def test_boot_guard_registered_before_module_script() -> None:
    html = _html()
    guard_pos = html.index("bootFallback")
    module_pos = html.index('type="module"')
    assert guard_pos < module_pos, "guarda module script'ten önce kurulmalı"


def test_boot_guard_listens_for_script_and_link_load_errors() -> None:
    block = _boot_block()
    assert re.search(r'addEventListener\(\s*"error"', block)
    assert 'target.tagName === "SCRIPT"' in block
    assert 'target.tagName === "LINK"' in block
    # Capture phase: kaynak yükleme hataları bubble etmez.
    assert re.search(r"\}\s*,\s*true\s*\)", block), "error dinleyicisi capture phase olmalı"


def test_boot_guard_handles_offline_and_hanging_boot() -> None:
    block = _boot_block()
    assert '"offline"' in block
    assert str(BOOT_SCRIPT_TIMEOUT_MS) in block, "takılan yükleme için zaman aşımı olmalı"


def test_boot_guard_turkish_user_facing_copy() -> None:
    block = _boot_block()
    for phrase in ("Uygulama yüklenemedi", "Bağlantını kontrol", "İnternet bağlantısı yok"):
        assert phrase in block


def test_boot_guard_skips_when_app_already_mounted() -> None:
    block = _boot_block()
    assert "childElementCount > 0" in block, "#root doluysa mesaj basılmamalı"


def test_boot_guard_is_inline_and_bundle_neutral() -> None:
    """Guarda inline olmalı: ayrı dosya/import olursa JS bütçesini yer."""
    html = _html()
    assert "bootFallback" in html
    for frontend_file in (ROOT / "src" / "frontend").rglob("*"):
        if frontend_file.is_file() and frontend_file.suffix in {".ts", ".tsx"}:
            assert "bootFallback" not in frontend_file.read_text(
                encoding="utf-8", errors="ignore"
            ), f"{frontend_file} içine taşınmış: bütçe etkisi doğar"


def test_boot_guard_has_no_forbidden_patterns() -> None:
    block = _boot_block()
    assert FORBIDDEN_PULSE not in block
    assert "Math.random" not in block
    assert "innerHTML" not in block, "kullanıcı metni textContent ile yazılmalı"


# ---------------------------------------------------------------- gerçek Chromium


class _QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args, **kwargs):  # noqa: D102 - sessiz test sunucusu
        return


@pytest.fixture(scope="module")
def static_root_server() -> str:
    """Repo kökünü servis eder: gerçek index.html, /src/frontend/main.tsx yok (404)."""
    handler = functools.partial(_QuietHandler, directory=str(ROOT))
    with socketserver.TCPServer(("127.0.0.1", 0), handler) as httpd:
        httpd.allow_reuse_address = True
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{port}/"
        finally:
            httpd.shutdown()
            thread.join(timeout=5)


def test_runtime_black_screen_is_replaced_by_visible_message(static_root_server: str) -> None:
    """Ana JS parçası 404 ise SİYAH EKRAN DEĞİL, görünür mesaj + Yenile görmeliyiz."""
    require_esbuild_and_playwright(ROOT)
    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-sandbox"])
        page = browser.new_page(viewport={"width": 393, "height": 852})
        page.goto(static_root_server, wait_until="domcontentloaded", timeout=30000)
        page.wait_for_function(
            "getComputedStyle(document.getElementById('boot-fallback')).display === 'flex'",
            timeout=8000,
        )
        text = page.inner_text("#boot-fallback")
        assert "TEFECİ TERMİNALİ" in text
        assert "Yenile" in text
        assert page.evaluate("document.getElementById('root').childElementCount") == 0
        # Düğme gerçekten tıklanabilir olmalı (görünür + boyutlu).
        box = page.locator("#boot-fallback button").bounding_box()
        assert box and box["height"] >= 36 and box["width"] >= 80
        browser.close()


def test_runtime_mounted_app_never_shows_boot_message(static_root_server: str) -> None:
    """#root dolduysa (uygulama açıldı) guarda hata olsa bile mesaj basmamalı."""
    require_esbuild_and_playwright(ROOT)
    from playwright.sync_api import sync_playwright

    mount_script = {
        "status": 200,
        "content_type": "application/javascript",
        "body": 'document.getElementById("root").appendChild(document.createElement("main"));'
        'window.__mounted = true;',
    }

    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-sandbox"])
        page = browser.new_page(viewport={"width": 393, "height": 852})
        page.route("**/src/frontend/main.tsx", lambda route: route.fulfill(**mount_script))
        page.goto(static_root_server, wait_until="networkidle", timeout=30000)
        assert page.evaluate("window.__mounted === true")
        assert page.evaluate("document.getElementById('root').childElementCount") == 1
        # Parça hatası simüle et: mount olmuş uygulama için mesaj çıkmamalı.
        page.evaluate(
            "() => { const s = document.createElement('script');"
            "s.src = '/yok-boyle-bir-parca.js'; document.head.appendChild(s); }"
        )
        page.wait_for_timeout(1500)
        display = page.evaluate(
            "getComputedStyle(document.getElementById('boot-fallback')).display"
        )
        assert display == "none"
        browser.close()
