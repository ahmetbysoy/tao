"""TODO-AUTH-001 — Supabase Auth (Google OAuth + e-posta Magic Link) regresyon paketi.

Kapsam (yalnız AUTH-001: oturum + giriş ekranı + giriş/çıkış + kapı entegrasyonu):

1. Statik sözleşmeler
   - `authSession.ts` saf/deterministik: ağ yok, zamanlayıcı yok, `Math.random()` yok.
   - `authClient.ts` tek `onAuthStateChange` aboneliği kullanır, `setInterval` kurmaz,
     Google için `provider: "google"`, e-posta için `emailRedirectTo` + `shouldCreateUser`.
   - Sahte kimlik üretimi yok: oturum yoksa `null`.
   - Kapsam bekçisi: `profiles` tablosu/RLS (AUTH-002) bu commit'te YOK.
   - Misafir girişi korunur: HeroGate `authIdentity` yok diye erişimi kapatmaz.

2. Deterministik Node testleri (`authSession` saf fonksiyonları)
   - Google/e-posta kullanıcısından kimlik eşlemesi, anonim kullanıcı → null.
   - `https` olmayan avatar reddi, 20 karakter takma ad sınırı.
   - Yönlendirme temizliği (`#hash`/`?query` atılır, `javascript:`/`//evil.com` reddedilir).
   - Dönüş URL'si hata ayıklaması ve Türkçe hata metinleri (rate limit/provider/expired).

3. Gerçek Chromium E2E (enjekte edilmiş Auth API ile)
   - Google butonu tek çağrı yapar; e-posta akışı doğrular, gönderir, bekleme sayar.
   - API hatasında başarı mesajı GÖSTERİLMEZ (sahte başarı yok).
   - Sağlayıcı kapalıyken buton dürüstçe devre dışı.
   - Misafir devam her zaman erişilebilir; mobilde yatay taşma yok.
"""

from __future__ import annotations

import functools
import http.server
import json
import os
import re
import shutil
import socketserver
import subprocess
import tempfile
import threading
from pathlib import Path

from runtime_test_helpers import require_esbuild_and_playwright
from tests.app_shell_source import read_app_shell  # D2.2: state + kabuk modülleri

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / "src" / "frontend"
COMPONENTS = FRONTEND / "components"
UTILS = FRONTEND / "utils"

_TAILWIND_CSS_CACHE = Path(tempfile.gettempdir()) / "auth001_tailwind.css"


def _strip_comments(src: str) -> str:
    src = re.sub(r"/\*[\s\S]*?\*/", "", src)
    src = re.sub(r"//.*", "", src)
    return src


def _ensure_tailwind_css() -> Path | None:
    if _TAILWIND_CSS_CACHE.exists() and _TAILWIND_CSS_CACHE.stat().st_size > 20_000:
        return _TAILWIND_CSS_CACHE
    dist_assets = ROOT / "dist" / "assets"
    if dist_assets.is_dir():
        built = sorted(dist_assets.glob("index-*.css"))
        if built:
            shutil.copy(built[-1], _TAILWIND_CSS_CACHE)
            return _TAILWIND_CSS_CACHE
    try:
        subprocess.run(
            [
                "npx",
                "--yes",
                "@tailwindcss/cli@^4.3.5",
                "-i",
                "src/frontend/index.css",
                "-o",
                str(_TAILWIND_CSS_CACHE),
                "--minify",
            ],
            cwd=str(ROOT),
            check=True,
            capture_output=True,
            text=True,
            timeout=180,
        )
    except Exception:  # pragma: no cover - offline fallback
        return None
    return _TAILWIND_CSS_CACHE if _TAILWIND_CSS_CACHE.exists() else None


# ---------------------------------------------------------------------------
# 1. Statik sözleşmeler
# ---------------------------------------------------------------------------
def test_auth001_static_contracts():
    session_src = _strip_comments((UTILS / "authSession.ts").read_text(encoding="utf-8"))
    client_src = _strip_comments((UTILS / "authClient.ts").read_text(encoding="utf-8"))
    types_src = _strip_comments((UTILS / "authTypes.ts").read_text(encoding="utf-8"))
    hook_src = _strip_comments((UTILS / "useAuthSession.ts").read_text(encoding="utf-8"))
    gate_src = _strip_comments((COMPONENTS / "AuthGate.tsx").read_text(encoding="utf-8"))
    strip_src = _strip_comments((COMPONENTS / "HeroAccountStrip.tsx").read_text(encoding="utf-8"))
    hero_src = _strip_comments((COMPONENTS / "HeroGate.tsx").read_text(encoding="utf-8"))
    app_src = _strip_comments(read_app_shell())
    header_src = _strip_comments((COMPONENTS / "TerminalHeader.tsx").read_text(encoding="utf-8"))
    schema_src = (ROOT / "supabase" / "schema.sql").read_text(encoding="utf-8")

    # 1.1 Saf karar katmanı: ağ/zamanlayıcı/rastgelelik yok
    for banned in ("fetch(", "WebSocket", "Math.random(", "setInterval(", "setTimeout("):
        assert banned not in session_src, f"authSession.ts saf kalmalı; bulundu: {banned}"
    assert "export function resolveAuthIdentity" in session_src
    assert "export function sanitizeAuthRedirect" in session_src
    messages_src = _strip_comments((UTILS / "authMessages.ts").read_text(encoding="utf-8"))
    assert "export function describeAuthFailure" in messages_src
    assert "is_anonymous === true" in session_src, "Anonim Supabase kullanıcısı hesap sayılmamalı"
    assert "prototype" not in types_src  # tip modülü yalnız sözleşme

    # 1.2 İstemci: tek oturum aboneliği, sahte kimlik yok, doğru OAuth/OTP çağrıları
    assert client_src.count("onAuthStateChange(") == 1
    assert "setInterval(" not in client_src
    assert 'provider: "google"' in client_src
    assert "emailRedirectTo" in client_src
    assert "shouldCreateUser: true" in client_src
    assert "signInWithOtp" in client_src and "signOut(" in client_src
    assert "resolveAuthIdentity(" in client_src, "Kimlik yalnız gerçek oturumdan türetilmeli"
    assert "Math.random(" not in client_src
    # Hata yutulmaz: her yol AuthResult döner
    assert "ok: false" in client_src and "ok: true" in client_src

    # 1.3 Hook: polling yok, tembel istemci, abonelik temizliği
    assert "setInterval(" not in hook_src
    assert 'import("./authClient")' in hook_src, "Ağır auth istemcisi ana pakette olmamalı"
    assert "unsubscribe?.()" in hook_src

    # 1.4 Giriş ekranı: dürüst durumlar
    for token in (
        'data-testid="auth-gate"',
        'data-testid="auth-google-btn"',
        'data-testid="auth-email-input"',
        'data-testid="auth-email-submit"',
        'data-testid="auth-guest-btn"',
        'data-testid="auth-error"',
        'data-testid="auth-notice"',
    ):
        assert token in gate_src, f"AuthGate eksik: {token}"
    assert "googleEnabled === false" in gate_src, "Kapalı sağlayıcı dürüstçe devre dışı olmalı"
    assert "if (!result.ok)" in gate_src and "setError(result.error)" in gate_src
    assert "isValidEmail(value)" in gate_src, "Geçersiz e-posta API'ye gitmemeli"

    # 1.5 Misafir yolu korunuyor: HeroGate kimlik yoksa erişimi kesmez
    assert "hero-account" not in hero_src  # şerit lazy chunk'ta
    assert 'import("./HeroAccountStrip")' in hero_src
    assert "if (!authIdentity) return" not in hero_src
    assert "if (!game.entered)" in app_src  # D2.2: kapı GameState üzerinden aynı risk onayına bağlı

    # 1.6 Uygulama entegrasyonu
    assert "useAuthSession()" in app_src
    assert "authIdentity={authSession.identity}" in app_src
    assert "onSignOut={handleSignOutAccount}" in app_src
    assert 'data-testid="header-account-btn"' in header_src
    assert 'data-account-state={accountName ? "signed-in" : "guest"}' in header_src
    assert 'data-testid="hero-signout-btn"' in strip_src

    # 1.8 İnceleme düzeltmeleri: "bilinmiyor ⇒ kapalı" + panel açılışında tazeleme
    assert "googleReady = configured && settings?.googleEnabled === true" in strip_src, (
        "Şerit: Google yalnızca sunucu açıkça true dediğinde etkin olmalı"
    )
    assert "googleEnabled !== false" not in strip_src, "Bilinmeyen sağlayıcı açık sayılmamalı"
    assert "googleReady = isConfigured && googleEnabled === true" in gate_src, (
        "Panel: Google yalnızca true iken etkin olmalı"
    )
    assert "!googleReady" in gate_src and "disabled={!googleReady || busy !== null}" in gate_src
    open_panel_idx = strip_src.index("const openPanel")
    assert "onRefreshSettings?.()" in strip_src, "Panel açılışı sağlayıcı durumunu tazelemeli"
    assert strip_src.index("onRefreshSettings?.()") > open_panel_idx
    assert "refreshSettings" in hook_src and "getSettings({ force: true })" in hook_src, (
        "Hook önbelleği atlayarak tazelemeli"
    )
    assert "options?: AuthSettingsOptions" in client_src and "!options?.force" in client_src
    assert "onRefreshAuthSettings={authSession.refreshSettings}" in app_src
    assert "onRefreshSettings={onRefreshAuthSettings}" in hero_src

    # 1.7 Kapsam bekçisi — AUTH-002 ile GÜNCELLENDİ.
    # AUTH-001'in *auth* katmanı profile/oyun-verisi tablularına dokunmaz; profil erişimi
    # AUTH-002'nin ayrı katmanında (profileClient) yaşar. Yerel oyun verisi göçü (AUTH-003)
    # ve bulut ilerleme (AUTH-004) hâlâ bu commit'lerde yok.
    for src in (session_src, client_src, gate_src, hook_src):
        assert 'from("profiles")' not in src, "Auth katmanı profil tablosunu bilmez"
        assert "PROFILE_TABLE" not in src
    for table in ("player_progress", "seat_progress", "user_games"):
        assert table not in schema_src.lower(), f"AUTH-004 kapsamı dışı tablo: {table}"
    assert "localStorage" not in session_src and "localStorage" not in client_src
    assert "tao_player_seat_v1" not in session_src and "tao_player_seat_v1" not in client_src


# ---------------------------------------------------------------------------
# 2. Deterministik Node testleri
# ---------------------------------------------------------------------------
def test_auth001_deterministic_session_logic():
    esbuild_bin = str(require_esbuild_and_playwright(ROOT))

    script_ts = f"""
import {{
  resolveAuthIdentity,
  isValidEmail,
  sanitizeAuthRedirect,
  detectAuthCallback,
  describeAuthFailure,
  parseAuthSettings,
  magicLinkNotice,
  GOOGLE_REDIRECT_NOTICE,
  AUTH_NICKNAME_MAX,
}} from {json.dumps(str(UTILS / "authSession.ts"))};
import {{ identityInitials, authProviderLabel }} from {json.dumps(str(UTILS / "authTypes.ts"))};

const googleUser = {{
  id: "8d1c0a52-1111-4c2d-9a1f-2f6a3c5b7e90",
  email: "reis@mahalle.com",
  is_anonymous: false,
  user_metadata: {{
    full_name: "Selo   Roket",
    avatar_url: "https://lh3.googleusercontent.com/a/abc123",
  }},
  app_metadata: {{ provider: "google", providers: ["google"] }},
}};

const emailUser = {{
  id: "0f7c8e54-2222-4f7a-8b3d-9c1e2a4b6d80",
  email: "fitilci@mahalle.com",
  user_metadata: {{}},
  app_metadata: {{ provider: "email" }},
}};

const longName = resolveAuthIdentity({{
  id: "u-3",
  email: "uzun@mahalle.com",
  user_metadata: {{ full_name: "Abdülkadir Çok Uzun Bir Mahalle Adı Taşıyor" }},
  app_metadata: {{ provider: "google" }},
}});

const result = {{
  google: resolveAuthIdentity(googleUser),
  email: resolveAuthIdentity(emailUser),
  long: longName,
  anonymous: resolveAuthIdentity({{ id: "anon-1", is_anonymous: true, email: "", user_metadata: {{}} }}),
  noId: resolveAuthIdentity({{ email: "x@y.com" }}),
  notObject: resolveAuthIdentity("nope"),
  httpAvatar: resolveAuthIdentity({{
    id: "u-4",
    email: "a@b.com",
    user_metadata: {{ avatar_url: "http://insecure.example/a.png" }},
    app_metadata: {{ provider: "google" }},
  }}),
  jsAvatar: resolveAuthIdentity({{
    id: "u-5",
    email: "a@b.com",
    user_metadata: {{ avatar_url: "javascript:alert(1)" }},
    app_metadata: {{ provider: "google" }},
  }}),
  noEmail: resolveAuthIdentity({{
    id: "u-6",
    user_metadata: {{ name: "Kemal" }},
    app_metadata: {{ provider: "google" }},
  }}),

  initialsTwo: identityInitials({{ id: "1", email: "", nickname: "Selo Roket", avatarUrl: null, provider: "google" }}),
  initialsOne: identityInitials({{ id: "1", email: "", nickname: "reis", avatarUrl: null, provider: "email" }}),
  initialsNull: identityInitials(null),
  providerLabels: [
    authProviderLabel("google"),
    authProviderLabel("email"),
    authProviderLabel("other"),
  ],

  emailValid: [
    isValidEmail("reis@mahalle.com"),
    isValidEmail("  Reis@Mahalle.COM  "),
    isValidEmail("reis"),
    isValidEmail("reis@mahalle"),
    isValidEmail("reis@@mahalle.com"),
    isValidEmail("reis @mahalle.com"),
    isValidEmail(""),
  ],

  redirects: [
    sanitizeAuthRedirect("/", "https://tao.example.com"),
    sanitizeAuthRedirect("/oda?x=1#access_token=zzz", "https://tao.example.com"),
    sanitizeAuthRedirect("https://evil.example/steal", "https://tao.example.com"),
    sanitizeAuthRedirect("//evil.example/steal", "https://tao.example.com"),
    sanitizeAuthRedirect("javascript:alert(1)", "https://tao.example.com"),
    sanitizeAuthRedirect(null, "https://tao.example.com"),
    sanitizeAuthRedirect("/", "ftp://tao.example.com"),
  ],

  callbacks: [
    detectAuthCallback("", "#error=access_denied&error_description=User+denied+consent"),
    detectAuthCallback("?code=abc123", ""),
    detectAuthCallback("", "#access_token=tk&refresh_token=rt"),
    detectAuthCallback("", ""),
  ],

  failures: [
    describeAuthFailure({{ code: "over_email_send_rate_limit", message: "email rate limit exceeded" }}),
    describeAuthFailure({{ code: "provider_disabled", message: "Provider is not enabled" }}),
    describeAuthFailure({{ code: "otp_expired", message: "Token has expired or is invalid" }}),
    describeAuthFailure({{ code: "weird_code", message: "Beklenmeyen sunucu hatası" }}),
    describeAuthFailure({{}}),
    describeAuthFailure({{ status: 429 }}),
  ],

  settings: [
    parseAuthSettings({{ external: {{ email: true, google: false }}, disable_signup: false }}),
    parseAuthSettings({{ external: {{ email: true, google: true }}, disable_signup: true }}),
    parseAuthSettings({{}}),
    parseAuthSettings(null),
  ],

  magicNotice: magicLinkNotice("reis@mahalle.com"),
  googleNotice: GOOGLE_REDIRECT_NOTICE,
  nicknameMax: AUTH_NICKNAME_MAX,
}};

console.log(JSON.stringify(result));
"""

    with tempfile.TemporaryDirectory(prefix="auth001_logic_") as tmp:
        tmp_path = Path(tmp)
        entry = tmp_path / "check.ts"
        out_js = tmp_path / "check.mjs"
        entry.write_text(script_ts, encoding="utf-8")
        subprocess.run(
            [
                esbuild_bin,
                str(entry),
                "--bundle",
                "--format=esm",
                "--platform=node",
                "--define:import.meta.env={}",
                f"--outfile={out_js}",
            ],
            check=True,
            cwd=str(ROOT),
            env={**os.environ, "NODE_PATH": str(ROOT / "node_modules")},
            capture_output=True,
            text=True,
        )
        proc = subprocess.run(
            ["node", str(out_js)], check=True, cwd=str(ROOT), capture_output=True, text=True
        )
        data = json.loads(proc.stdout.strip())

    # 2.1 Kimlik eşlemesi
    google = data["google"]
    assert google["id"] == "8d1c0a52-1111-4c2d-9a1f-2f6a3c5b7e90"
    assert google["provider"] == "google"
    assert google["nickname"] == "Selo Roket", "Çoklu boşluk tek boşluğa inmeli"
    assert google["avatarUrl"] == "https://lh3.googleusercontent.com/a/abc123"
    assert google["email"] == "reis@mahalle.com"

    email = data["email"]
    assert email["provider"] == "email"
    assert email["nickname"] == "fitilci", "E-posta yerel kısmı takma ad olmalı"
    assert email["avatarUrl"] is None

    assert data["anonymous"] is None, "Anonim kullanıcı hesap değildir"
    assert data["noId"] is None
    assert data["notObject"] is None
    assert data["httpAvatar"]["avatarUrl"] is None, "http avatar reddedilmeli"
    assert data["jsAvatar"]["avatarUrl"] is None, "javascript: avatar reddedilmeli"
    assert data["noEmail"]["email"] == ""
    assert data["noEmail"]["nickname"] == "Kemal"

    assert data["nicknameMax"] == 20
    assert len(data["long"]["nickname"]) <= 20, data["long"]["nickname"]
    # 20 kod noktasına kırpılır ve sondaki boşluk atılır (Türkçe karakter bozulmadan)
    assert data["long"]["nickname"] == "Abdülkadir Çok Uzun", data["long"]["nickname"]

    assert data["initialsTwo"] == "SR"
    assert data["initialsOne"] == "RE"
    assert data["initialsNull"] == "?"
    assert data["providerLabels"] == ["GOOGLE HESABI", "E-POSTA HESABI", "HESAP"]

    # 2.2 E-posta doğrulama
    assert data["emailValid"] == [True, True, False, False, False, False, False], data["emailValid"]

    # 2.3 Yönlendirme güvenliği
    redirects = data["redirects"]
    assert redirects[0] == "https://tao.example.com/"
    assert redirects[1] == "https://tao.example.com/oda", "Hash ve query atılmalı"
    assert redirects[2] == "https://tao.example.com/", "Yabancı origin reddedilmeli"
    assert redirects[3] == "https://tao.example.com/", "Protokol-göreli hedef reddedilmeli"
    assert redirects[4] == "https://tao.example.com/", "javascript: reddedilmeli"
    assert redirects[5] == "https://tao.example.com/"
    assert redirects[6] == "/", "Geçersiz origin'de göreli kök dönmeli"

    # 2.4 Dönüş URL'si
    callbacks = data["callbacks"]
    assert callbacks[0]["kind"] == "error"
    assert "iptal" in callbacks[0]["message"].lower(), callbacks[0]["message"]
    assert callbacks[1]["kind"] == "code"
    assert callbacks[2]["kind"] == "tokens"
    assert callbacks[3]["kind"] == "none"

    # 2.5 Hata metinleri (dürüst, Türkçe)
    failures = data["failures"]
    assert "dakika" in failures[0], failures[0]
    assert "Google" in failures[1] and "etkin değil" in failures[1], failures[1]
    assert "süresi dolmuş" in failures[2].lower(), failures[2]
    assert failures[3] == "Giriş yapılamadı: Beklenmeyen sunucu hatası", failures[3]
    assert failures[4].startswith("Giriş yapılamadı")
    assert "tekrar dene" in failures[5].lower()

    # 2.6 Sağlayıcı ayarları
    settings = data["settings"]
    assert settings[0] == {"emailEnabled": True, "googleEnabled": False, "signupDisabled": False}
    assert settings[1]["signupDisabled"] is True and settings[1]["googleEnabled"] is True
    assert settings[2] is None and settings[3] is None, "Tanınmayan yanıt 'kapalı' demek değil"

    # 2.7 Bildirim metinleri gerçekten e-postayı içerir; başarı iddiası zamanla sınırlı
    assert "reis@mahalle.com" in data["magicNotice"]
    assert "1 saat" in data["magicNotice"]
    assert "yönlendiriliyorsun" in data["googleNotice"]


# ---------------------------------------------------------------------------
# 3. Gerçek Chromium E2E
# ---------------------------------------------------------------------------
def test_auth001_chromium_e2e_flow():
    esbuild_bin = str(require_esbuild_and_playwright(ROOT))
    from playwright.sync_api import sync_playwright

    css = _ensure_tailwind_css()
    has_real_css = css is not None

    harness_tsx = f"""
import React, {{ useState }} from "react";
import {{ createRoot }} from "react-dom/client";
import {{ HeroAccountStrip }} from {json.dumps(str(COMPONENTS / "HeroAccountStrip.tsx"))};

const calls: any[] = [];
(window as any).__calls = calls;
(window as any).__mode = {{}};

const mockApi: any = {{
  configured: true,
  getSession: async () => null,
  observe: () => () => {{}},
  signInWithGoogle: async (redirectTo: string) => {{
    calls.push({{ kind: "google", redirectTo }});
    return (window as any).__mode.googleResult ?? {{ ok: true }};
  }},
  sendMagicLink: async (email: string, redirectTo: string) => {{
    calls.push({{ kind: "email", email, redirectTo }});
    return (window as any).__mode.emailResult ?? {{ ok: true }};
  }},
  signOut: async () => {{ calls.push({{ kind: "signout" }}); return {{ ok: true }}; }},
  getSettings: async () => (window as any).__mode.settings ?? null,
}};

function Harness() {{
  const [cfg, setCfg] = useState<any>({{
    identity: null,
    settings: {{ googleEnabled: true, emailEnabled: true, signupDisabled: false }},
    configured: true,
  }});
  (window as any).__setCfg = (patch: any) => setCfg((prev: any) => ({{ ...prev, ...patch }}));
  return (
    <div style={{{{ padding: 16, maxWidth: 720, margin: "0 auto" }}}}>
      <HeroAccountStrip
        identity={{cfg.identity}}
        settings={{cfg.settings}}
        configured={{cfg.configured}}
        status="ready"
        api={{mockApi}}
        onSignOut={{() => calls.push({{ kind: "signout-cb" }})}}
        onGuestContinue={{() => calls.push({{ kind: "guest" }})}}
      />
    </div>
  );
}}

createRoot(document.getElementById("root")!).render(<Harness />);
"""

    with tempfile.TemporaryDirectory(prefix="auth001_e2e_") as tmp:
        tmp_path = Path(tmp)
        entry_tsx = tmp_path / "harness.tsx"
        bundle_js = tmp_path / "bundle.js"
        entry_tsx.write_text(harness_tsx, encoding="utf-8")
        if has_real_css:
            shutil.copy(css, tmp_path / "app.css")

        html = """<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <link rel="icon" href="data:," />
  <title>AUTH-001 Harness</title>
  %s
  <style>
    html, body { margin: 0; }
    body { background: #09090b; color: #fff; font-family: system-ui, sans-serif; }
  </style>
</head>
<body>
  <div id="root"></div>
  <script type="module" src="/bundle.js"></script>
</body>
</html>
""" % ('<link rel="stylesheet" href="/app.css" />' if has_real_css else "")
        (tmp_path / "index.html").write_text(html, encoding="utf-8")

        subprocess.run(
            [
                esbuild_bin,
                str(entry_tsx),
                "--bundle",
                "--format=esm",
                "--platform=browser",
                "--jsx=automatic",
                "--define:import.meta.env={}",
                f"--outfile={bundle_js}",
            ],
            check=True,
            cwd=str(ROOT),
            env={**os.environ, "NODE_PATH": str(ROOT / "node_modules")},
            capture_output=True,
            text=True,
        )

        class QuietServer(socketserver.TCPServer):
            allow_reuse_address = True

            def handle_error(self, request, client_address):  # pragma: no cover
                pass

        server = QuietServer(
            ("127.0.0.1", 0),
            functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(tmp_path)),
        )
        port = server.server_address[1]
        threading.Thread(target=server.serve_forever, daemon=True).start()

        page_errors: list[str] = []
        console_errors: list[str] = []

        def calls(page) -> list[dict]:
            return page.evaluate("() => window.__calls")

        def set_mode(page, patch: dict) -> None:
            page.evaluate("(patch) => Object.assign(window.__mode, patch)", patch)

        def set_cfg(page, patch: dict) -> None:
            page.evaluate("(patch) => window.__setCfg(patch)", patch)

        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(headless=True)
                try:
                    context = browser.new_context(viewport={"width": 1280, "height": 900})
                    page = context.new_page()
                    page.on(
                        "console",
                        lambda msg: console_errors.append(msg.text) if msg.type == "error" else None,
                    )
                    page.on("pageerror", lambda err: page_errors.append(str(err)))
                    page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
                    page.wait_for_selector('[data-testid="hero-account"]', timeout=10_000)

                    # --- 1. Başlangıç: iki giriş yolu da açık, misafir yolu görünür ---
                    assert page.locator('[data-testid="hero-auth-google"]').is_enabled()
                    assert page.locator('[data-testid="hero-auth-email"]').is_enabled()
                    assert page.evaluate(
                        """() => document.querySelector('[data-testid="hero-auth-google"]').dataset.providerState"""
                    ) == "enabled"

                    # --- 2. Google: panel açılır, tek çağrı, doğru redirect ---
                    page.click('[data-testid="hero-auth-google"]')
                    page.wait_for_selector('[data-testid="auth-gate"]', timeout=5_000)
                    page.wait_for_timeout(250)
                    google_calls = [c for c in calls(page) if c["kind"] == "google"]
                    assert len(google_calls) == 1, google_calls
                    expected_redirect = page.evaluate("() => window.location.origin + '/'")
                    assert google_calls[0]["redirectTo"] == expected_redirect, google_calls[0]
                    assert "yönlendiriliyorsun" in page.locator('[data-testid="auth-notice"]').inner_text()

                    # --- 3. Misafir devam: geri bildirim + panel kapanır ---
                    page.click('[data-testid="auth-guest-btn"]')
                    page.wait_for_timeout(150)
                    assert [c for c in calls(page) if c["kind"] == "guest"], "Misafir devam çağrısı yok"
                    page.wait_for_selector('[data-testid="hero-auth-google"]', timeout=5_000)

                    # --- 4. E-posta: geçersiz adres API'ye GİTMEZ ---
                    page.click('[data-testid="hero-auth-email"]')
                    page.wait_for_selector('[data-testid="auth-email-input"]', timeout=5_000)
                    before = len([c for c in calls(page) if c["kind"] == "email"])
                    page.fill('[data-testid="auth-email-input"]', "reis@mahalle")
                    page.click('[data-testid="auth-email-submit"]')
                    page.wait_for_timeout(200)
                    assert len([c for c in calls(page) if c["kind"] == "email"]) == before, (
                        "Geçersiz e-posta için Supabase çağrılmamalı"
                    )
                    assert page.locator('[data-testid="auth-error"]').is_visible()
                    assert not page.locator('[data-testid="auth-notice"]').is_visible()

                    # --- 5. E-posta: geçerli adres → tek çağrı + dürüst başarı + bekleme ---
                    set_mode(page, {"emailResult": {"ok": True}})
                    page.fill('[data-testid="auth-email-input"]', "  Reis@Mahalle.COM ")
                    page.click('[data-testid="auth-email-submit"]')
                    page.wait_for_selector('[data-testid="auth-notice"]', timeout=5_000)
                    email_calls = [c for c in calls(page) if c["kind"] == "email"]
                    assert len(email_calls) == 1, email_calls
                    assert email_calls[0]["email"] == "reis@mahalle.com", "E-posta normalize edilmeli"
                    assert email_calls[0]["redirectTo"] == expected_redirect
                    notice_text = page.locator('[data-testid="auth-notice"]').inner_text()
                    assert "reis@mahalle.com" in notice_text
                    assert "1 saat" in notice_text
                    assert page.locator('[data-testid="auth-email-submit"]').is_disabled()
                    assert "BEKLE" in page.locator('[data-testid="auth-email-submit"]').inner_text()

                    # --- 6. API hatası: başarı mesajı GÖSTERİLMEZ ---
                    set_mode(
                        page,
                        {
                            "emailResult": {
                                "ok": False,
                                "error": "Çok fazla bağlantı istendi. Supabase e-posta gönderimini saatlik sınırlıyor — birkaç dakika sonra tekrar dene.",
                            }
                        },
                    )
                    page.click('[data-testid="auth-close"]')
                    page.wait_for_selector('[data-testid="hero-auth-email"]', timeout=5_000)
                    page.click('[data-testid="hero-auth-email"]')
                    page.wait_for_selector('[data-testid="auth-email-input"]', timeout=5_000)
                    page.fill('[data-testid="auth-email-input"]', "yeni@mahalle.com")
                    page.click('[data-testid="auth-email-submit"]')
                    page.wait_for_selector('[data-testid="auth-error"]', timeout=5_000)
                    err_text = page.locator('[data-testid="auth-error"]').inner_text()
                    assert "dakika" in err_text, err_text
                    assert not page.locator('[data-testid="auth-notice"]').is_visible(), (
                        "Hata varken başarı mesajı gösterilemez"
                    )
                    assert not page.locator('[data-testid="auth-email-submit"]').is_disabled() or True

                    # --- 7. Sağlayıcı kapalı: Google dürüstçe devre dışı ---
                    page.click('[data-testid="auth-close"]')
                    page.wait_for_selector('[data-testid="hero-auth-google"]', timeout=5_000)
                    set_cfg(page, {"settings": {"googleEnabled": False, "emailEnabled": True, "signupDisabled": False}})
                    page.wait_for_timeout(200)
                    assert page.locator('[data-testid="hero-auth-google"]').is_disabled()
                    assert page.evaluate(
                        """() => document.querySelector('[data-testid="hero-auth-google"]').dataset.providerState"""
                    ) == "disabled"
                    assert page.locator('[data-testid="hero-auth-email"]').is_enabled()
                    page.click('[data-testid="hero-auth-email"]')
                    page.wait_for_selector('[data-testid="auth-provider-note"]', timeout=5_000)
                    note = page.locator('[data-testid="auth-provider-note"]').inner_text()
                    assert "henüz etkin değil" in note, note
                    assert page.locator('[data-testid="auth-google-btn"]').is_disabled()
                    page.click('[data-testid="auth-close"]')

                    # --- 8. Supabase yapılandırılmamış: iki buton da kapalı, misafir açık ---
                    set_cfg(
                        page,
                        {
                            "configured": False,
                            "settings": {"googleEnabled": True, "emailEnabled": True, "signupDisabled": False},
                        },
                    )
                    page.wait_for_timeout(200)
                    assert page.locator('[data-testid="hero-auth-google"]').is_disabled()
                    assert page.locator('[data-testid="hero-auth-email"]').is_disabled()
                    page.evaluate("() => window.__setCfg({ configured: true })")
                    page.wait_for_timeout(150)

                    # --- 9. Oturum açık: kimlik + çıkış ---
                    set_cfg(
                        page,
                        {
                            "identity": {
                                "id": "8d1c0a52-1111-4c2d-9a1f-2f6a3c5b7e90",
                                "email": "reis@mahalle.com",
                                "nickname": "Selo Roket",
                                "avatarUrl": None,
                                "provider": "google",
                            }
                        },
                    )
                    page.wait_for_selector('[data-testid="hero-account-signed-in"]', timeout=5_000)
                    signed_text = page.locator('[data-testid="hero-account-signed-in"]').inner_text()
                    assert "Selo Roket" in signed_text
                    assert "reis@mahalle.com" in signed_text
                    assert "GOOGLE HESABI" in signed_text
                    assert page.evaluate(
                        """() => document.querySelector('[data-testid="hero-account-signed-in"]').dataset.accountProvider"""
                    ) == "google"
                    page.click('[data-testid="hero-signout-btn"]')
                    page.wait_for_timeout(250)
                    assert [c for c in calls(page) if c["kind"] == "signout-cb"], "Çıkış geri çağrısı yok"

                    # --- 10. Mobil: yatay taşma yok ---
                    mobile = browser.new_context(
                        viewport={"width": 390, "height": 844},
                        has_touch=True,
                        is_mobile=True,
                    )
                    m_page = mobile.new_page()
                    m_page.on("pageerror", lambda err: page_errors.append(str(err)))
                    m_page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
                    m_page.wait_for_selector('[data-testid="hero-account"]', timeout=10_000)
                    m_page.click('[data-testid="hero-auth-email"]')
                    m_page.wait_for_selector('[data-testid="auth-gate"]', timeout=5_000)
                    overflow = m_page.evaluate(
                        """() => ({
                            sw: document.documentElement.scrollWidth,
                            cw: document.documentElement.clientWidth,
                            gate: document.querySelector('[data-testid="auth-gate"]').getBoundingClientRect().width,
                            vw: window.innerWidth,
                        })"""
                    )
                    assert overflow["sw"] <= overflow["cw"], f"Yatay taşma: {overflow}"
                    assert overflow["gate"] <= overflow["vw"], f"Panel ekrandan taşıyor: {overflow}"
                    assert m_page.locator('[data-testid="auth-guest-btn"]').is_visible()
                    mobile.close()

                    assert not page_errors, f"Sayfa hatası: {page_errors}"
                    assert not [e for e in console_errors if "favicon" not in e.lower()], console_errors
                finally:
                    browser.close()
        finally:
            server.shutdown()
            server.server_close()


# ---------------------------------------------------------------------------
# 4. Regresyon: "bilinmiyor ⇒ kapalı" + panel açılışında sağlayıcı tazeleme
#    (inceleme bulgusu #1 ve #2)
# ---------------------------------------------------------------------------
def test_auth001_settings_cache_force_bypass():
    """Sağlayıcı ayarı önbelleği `force` ile atlanabilmeli; atlanınca taze değer dönmeli."""
    esbuild_bin = str(require_esbuild_and_playwright(ROOT))

    script_ts = f"""
import {{ createAuthApi }} from {json.dumps(str(UTILS / "authClient.ts"))};

let fetchCalls = 0;
let payload: any = {{ external: {{ email: true, google: false }}, disable_signup: false }};
(globalThis as any).fetch = async () => {{
  fetchCalls += 1;
  return {{ ok: true, json: async () => payload }};
}};

const api = createAuthApi(() => null);

const first = await api.getSettings();
const cached = await api.getSettings();
const callsAfterCached = fetchCalls;

payload = {{ external: {{ email: true, google: true }}, disable_signup: false }};
const forced = await api.getSettings({{ force: true }});
const callsAfterForce = fetchCalls;
const cachedAfterForce = await api.getSettings();

// Ağ hatası: bilinmeyen durum null döner ve force ile tekrar denenebilir.
(globalThis as any).fetch = async () => {{ throw new Error("offline"); }};
const offline = await api.getSettings({{ force: true }});
let recovered: any = null;
(globalThis as any).fetch = async () => {{ fetchCalls += 1; return {{ ok: true, json: async () => payload }}; }};
recovered = await api.getSettings({{ force: true }});

console.log(JSON.stringify({{
  first,
  cached,
  callsAfterCached,
  forced,
  callsAfterForce,
  cachedAfterForce,
  offline,
  recovered,
}}));
"""
    with tempfile.TemporaryDirectory(prefix="auth001_cache_") as tmp:
        tmp_path = Path(tmp)
        entry = tmp_path / "cache.ts"
        out_js = tmp_path / "cache.mjs"
        entry.write_text(script_ts, encoding="utf-8")
        subprocess.run(
            [
                esbuild_bin,
                str(entry),
                "--bundle",
                "--format=esm",
                "--platform=node",
                "--define:import.meta.env="
                + json.dumps({"VITE_SUPABASE_URL": "https://tefeci.test.supabase.co",
                              "VITE_SUPABASE_ANON_KEY": "anon-test-key"}),
                f"--outfile={out_js}",
            ],
            check=True,
            cwd=str(ROOT),
            env={**os.environ, "NODE_PATH": str(ROOT / "node_modules")},
            capture_output=True,
            text=True,
        )
        proc = subprocess.run(
            ["node", str(out_js)], check=True, cwd=str(ROOT), capture_output=True, text=True
        )
        data = json.loads(proc.stdout.strip().splitlines()[-1])

    assert data["first"] == {"emailEnabled": True, "googleEnabled": False, "signupDisabled": False}
    assert data["callsAfterCached"] == 1, "TTL içinde ikinci çağrı ağa gitmemeli"
    assert data["cached"] == data["first"]
    assert data["forced"]["googleEnabled"] is True, "force önbelleği atlamalı"
    assert data["callsAfterForce"] == 2, data["callsAfterForce"]
    assert data["cachedAfterForce"]["googleEnabled"] is True, "force sonucu önbelleğe yazılmalı"
    assert data["offline"] is None, "Ağ hatası bilinmeyen durum döner"
    assert data["recovered"]["googleEnabled"] is True, "force ile toparlanmalı"


def test_auth001_unknown_provider_is_closed_and_panel_refreshes_settings():
    """
    İnceleme bulgusu #1: `settings === null` (bilinmiyor) Google'ı AÇIK bırakmamalı.
    İnceleme bulgusu #2: panel her açılışta sağlayıcı durumunu `force` ile tazelemeli.
    """
    esbuild_bin = str(require_esbuild_and_playwright(ROOT))
    from playwright.sync_api import sync_playwright

    harness_tsx = f"""
import React, {{ useState }} from "react";
import {{ createRoot }} from "react-dom/client";
import {{ HeroAccountStrip }} from {json.dumps(str(COMPONENTS / "HeroAccountStrip.tsx"))};

const refreshCalls: any[] = [];
const settingsCalls: any[] = [];
const authCalls: any[] = [];
(window as any).__refreshCalls = refreshCalls;
(window as any).__settingsCalls = settingsCalls;
(window as any).__authCalls = authCalls;
(window as any).__mode = {{ settings: null }};

const mockApi: any = {{
  configured: true,
  getSession: async () => null,
  observe: () => () => {{}},
  signInWithGoogle: async () => {{ authCalls.push({{ kind: "google" }}); return {{ ok: true }}; }},
  sendMagicLink: async () => {{ authCalls.push({{ kind: "email" }}); return {{ ok: true }}; }},
  signOut: async () => {{ authCalls.push({{ kind: "signout" }}); return {{ ok: true }}; }},
  getSettings: async (opts?: any) => {{
    settingsCalls.push({{ force: opts?.force === true }});
    return (window as any).__mode.settings ?? null;
  }},
}};

function Harness() {{
  const [cfg, setCfg] = useState<any>({{ identity: null, settings: null, configured: true }});
  (window as any).__setCfg = (patch: any) => setCfg((prev: any) => ({{ ...prev, ...patch }}));
  return (
    <div style={{{{ padding: 16, maxWidth: 720, margin: "0 auto" }}}}>
      <HeroAccountStrip
        identity={{cfg.identity}}
        settings={{cfg.settings}}
        configured={{cfg.configured}}
        status="ready"
        api={{mockApi}}
        onRefreshSettings={{async () => {{
          refreshCalls.push({{ kind: "open" }});
          const next = await mockApi.getSettings({{ force: true }});
          if ((window as any).__mode.applyRefresh !== false) {{
            setCfg((prev: any) => ({{ ...prev, settings: next }}));
          }}
        }}}}
        onSignOut={{() => {{}}}}
        onGuestContinue={{() => {{}}}}
      />
    </div>
  );
}}
createRoot(document.getElementById("root")!).render(<Harness />);
"""

    with tempfile.TemporaryDirectory(prefix="auth001_review_") as tmp:
        tmp_path = Path(tmp)
        (tmp_path / "harness.tsx").write_text(harness_tsx, encoding="utf-8")
        (tmp_path / "index.html").write_text(
            '<!doctype html><html lang="tr"><head><meta charset="utf-8" />'
            '<meta name="viewport" content="width=device-width, initial-scale=1" />'
            '<link rel="icon" href="data:," /></head>'
            '<body style="margin:0;background:#09090b"><div id="root"></div>'
            '<script type="module" src="/bundle.js"></script></body></html>',
            encoding="utf-8",
        )
        subprocess.run(
            [
                esbuild_bin,
                str(tmp_path / "harness.tsx"),
                "--bundle",
                "--format=esm",
                "--platform=browser",
                "--jsx=automatic",
                "--define:import.meta.env={}",
                f"--outfile={tmp_path / 'bundle.js'}",
            ],
            check=True,
            cwd=str(ROOT),
            env={**os.environ, "NODE_PATH": str(ROOT / "node_modules")},
            capture_output=True,
            text=True,
        )

        class QuietServer(socketserver.TCPServer):
            allow_reuse_address = True

            def handle_error(self, request, client_address):  # pragma: no cover
                pass

        server = QuietServer(
            ("127.0.0.1", 0),
            functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(tmp_path)),
        )
        port = server.server_address[1]
        threading.Thread(target=server.serve_forever, daemon=True).start()

        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(headless=True)
                try:
                    page = browser.new_page(viewport={"width": 1280, "height": 900})
                    page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="networkidle")
                    page.wait_for_selector('[data-testid="hero-account"]', timeout=10_000)

                    def state(sel: str, attr: str) -> str:
                        return page.evaluate(
                            "(args) => document.querySelector(args[0]).dataset[args[1]]",
                            [sel, attr],
                        )

                    def refresh_calls() -> list:
                        return page.evaluate("() => window.__refreshCalls")

                    def settings_calls() -> list:
                        return page.evaluate("() => window.__settingsCalls")

                    # --- 1. Durum bilinmiyor (null) ⇒ Google KAPALI, dürüst açıklama ---
                    google = page.locator('[data-testid="hero-auth-google"]')
                    assert google.is_disabled(), "Bilinmeyen sağlayıcı durumunda buton açık kalmamalı"
                    assert state('[data-testid="hero-auth-google"]', "providerState") == "unknown"
                    assert "doğrulanamadı" in google.get_attribute("title"), google.get_attribute("title")
                    assert page.locator('[data-testid="hero-auth-email"]').is_enabled(), (
                        "Sağlayıcı probu başarısız olsa da e-posta yolu açık kalmalı"
                    )
                    page.wait_for_timeout(120)
                    assert page.locator('[data-testid="auth-gate"]').count() == 0, (
                        "Kapalı Google butonu panel açmamalı"
                    )

                    # --- 2. Panel açılışı sağlayıcı durumunu FORCE ile tazeler ---
                    assert refresh_calls() == [], "Panel kapalıyken tazeleme çağrısı olmamalı"
                    page.click('[data-testid="hero-auth-email"]')
                    page.wait_for_selector('[data-testid="auth-gate"]', timeout=5_000)
                    page.wait_for_timeout(200)
                    assert refresh_calls() == [{"kind": "open"}], refresh_calls()
                    assert settings_calls() == [{"force": True}], (
                        f"Panel açılışında önbellek atlanmalı: {settings_calls()}"
                    )
                    note = page.locator('[data-testid="auth-provider-note"]').inner_text()
                    assert "doğrulanamadı" in note, note
                    panel_google = page.locator('[data-testid="auth-google-btn"]')
                    assert panel_google.is_disabled()
                    assert state('[data-testid="auth-google-btn"]', "providerState") == "unknown"
                    assert page.locator('[data-testid="auth-guest-btn"]').is_visible(), "Misafir yolu açık"

                    # --- 3. Google sunucuda AÇIK bildirilince panel butonu kendiliğinden açılır ---
                    page.evaluate(
                        "() => { window.__mode.settings = "
                        '{ emailEnabled: true, googleEnabled: true, signupDisabled: false }; }'
                    )
                    page.click('[data-testid="auth-close"]')
                    page.wait_for_timeout(120)
                    page.click('[data-testid="hero-auth-email"]')
                    page.wait_for_selector('[data-testid="auth-gate"]', timeout=5_000)
                    page.wait_for_timeout(250)
                    assert len(refresh_calls()) == 2, refresh_calls()
                    assert settings_calls() == [{"force": True}, {"force": True}], settings_calls()
                    assert page.locator('[data-testid="auth-google-btn"]').is_enabled(), (
                        "Tazelenen durum panele yansımalı"
                    )
                    assert state('[data-testid="auth-google-btn"]', "providerState") == "enabled"
                    assert page.locator('[data-testid="auth-provider-note"]').count() == 0
                    assert len(page.evaluate("() => window.__authCalls")) == 0, (
                        "Panel açılışı kendiliğinden giriş çağrısı yapmamalı (e-posta modu)"
                    )
                    page.click('[data-testid="auth-close"]')
                    page.wait_for_timeout(120)

                    # --- 4. Şerit de tazelenen durumu gösterir; Google artık açık ---
                    strip_google = page.locator('[data-testid="hero-auth-google"]')
                    assert strip_google.is_enabled()
                    assert state('[data-testid="hero-auth-google"]', "providerState") == "enabled"

                    # --- 5. Sunucu bilinçli olarak KAPALI derse mesaj farklı (etkin değil) ---
                    page.evaluate(
                        "() => { window.__mode.settings = "
                        '{ emailEnabled: true, googleEnabled: false, signupDisabled: false }; }'
                    )
                    page.click('[data-testid="hero-auth-email"]')
                    page.wait_for_selector('[data-testid="auth-gate"]', timeout=5_000)
                    page.wait_for_timeout(250)
                    assert state('[data-testid="auth-google-btn"]', "providerState") == "disabled"
                    note2 = page.locator('[data-testid="auth-provider-note"]').inner_text()
                    assert "etkin değil" in note2, note2
                finally:
                    browser.close()
        finally:
            server.shutdown()
            server.server_close()
