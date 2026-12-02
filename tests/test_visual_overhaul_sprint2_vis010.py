"""Sprint 2 · TODO-VIS-010 Regression Tests (Pure-Python CI-safe + Real React Runtime).

Covers:
1. LoanModal 420ms Wax Seal Slam Ritual, double-submit guard, failed Supabase save guard,
   120ms prefers-reduced-motion confirmation, and custom .tao-slider / .tao-slider-crimson styles.
2. Procedural Web Audio playWaxSealStamp() in sfx.ts (muted/unavailable AudioContext safety).
3. DarkPatternAlerts debtor CharacterAvatar portraits (fear/tilt from real data),
   live top fire pressure bar, <60s critical red state, and AnimatePresence card transitions.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import tempfile
from pathlib import Path
from tests.app_shell_source import read_app_shell  # D2.2: state + kabuk modülleri

REPO = Path(__file__).resolve().parents[1]
FRONTEND = REPO / "src" / "frontend"
COMPONENTS = FRONTEND / "components"
UTILS = FRONTEND / "utils"
PUBLIC = REPO / "public"


def _strip_js_comments(src: str) -> str:
    src = re.sub(r"/\*[\s\S]*?\*/", "", src)
    src = re.sub(r"//.*", "", src)
    return src


def test_sfx_has_procedural_wax_seal_stamp_only():
    src = (UTILS / "sfx.ts").read_text(encoding="utf-8")
    code = _strip_js_comments(src)

    assert "export function playWaxSealStamp(" in code
    assert "Math.random(" not in code, "sfx.ts must remain deterministic (no Math.random)"
    assert "try {" in code and "catch" in code, "playWaxSealStamp must catch AudioContext failures"


def test_index_css_defines_custom_brass_and_crimson_tao_slider():
    css = (FRONTEND / "index.css").read_text(encoding="utf-8")
    for token in (
        ".tao-slider",
        ".tao-slider.tao-slider-crimson",
        "-webkit-appearance: none",
        "appearance: none",
        "::-webkit-slider-runnable-track",
        "::-webkit-slider-thumb",
        "::-moz-range-track",
        "::-moz-range-thumb",
        "--tao-fill-pct",
    ):
        assert token in css, f"index.css missing required .tao-slider rule: {token}"


def test_loan_modal_and_dark_pattern_alerts_structure_and_invariants():
    loan_code = _strip_js_comments((COMPONENTS / "LoanModal.tsx").read_text(encoding="utf-8"))
    for token in (
        "playWaxSealStamp",
        "NORMAL_STAMP_MS = 420",
        "REDUCED_STAMP_MS = 120",
        "submittingRef",
        "senet-wax-seal.webp",
        "MÜHÜRLENDİ",
        "tao-slider",
        "tao-slider-crimson",
        "prefers-reduced-motion: reduce",
        "AnimatePresence",
        'data-testid="loan-stamp-overlay"',
        'data-testid="loan-submit-error"',
    ):
        assert token in loan_code, f"LoanModal.tsx missing required token: {token}"

    assert "Math.random(" not in loan_code
    assert "animate-pulse" not in loan_code

    alerts_code = _strip_js_comments((COMPONENTS / "DarkPatternAlerts.tsx").read_text(encoding="utf-8"))
    for token in (
        "AnimatePresence",
        "<CharacterAvatar",
        "CRITICAL_DUE_THRESHOLD_SEC = 60",
        'data-testid="debt-pressure-bar"',
        'data-testid="urgent-debt-card"',
        "fearTradesRemaining",
        "traderMood",
        "createdAtMs",
    ):
        assert token in alerts_code, f"DarkPatternAlerts.tsx missing required token: {token}"

    assert "Math.random(" not in alerts_code
    assert "animate-pulse" not in alerts_code

    app_code = _strip_js_comments(read_app_shell())
    assert 'const ok = await pushCommand(\n                "ISSUE_DEBT"' in app_code or (
        'await pushCommand(' in app_code and '"ISSUE_DEBT"' in app_code and "return false;" in app_code
    )
    assert "fearTradesRemaining" in app_code
    assert "createdAtMs" in app_code

    assert (PUBLIC / "ui" / "senet-wax-seal.webp").exists()
    assert (PUBLIC / "scenes" / "senet-desk-texture-mobile.webp").exists()


def test_no_new_npm_dependencies_added():
    pkg = json.loads((REPO / "package.json").read_text(encoding="utf-8"))
    deps = set(pkg.get("dependencies", {}).keys())
    assert "framer-motion" in deps
    for forbidden in ("howler", "tone", "gsap", "canvas-confetti-extra"):
        assert forbidden not in deps


def test_loan_modal_and_dark_pattern_alerts_runtime_behavior():
    """Real React 18 + LazyMotion + Chromium behavioral test for TODO-VIS-010.

    Verifies ACTUAL compiled LoanModal, DarkPatternAlerts, and sfx.playWaxSealStamp:
    1. Custom .tao-slider rendered with appearance: none on all 3 sliders.
    2. Rapid double-click submits ONLY ONCE, disables button, plays 420ms wax-seal
       stamp ritual (senet-wax-seal.webp + ring + MÜHÜRLENDİ), and closes after 420ms.
    3. Failed Supabase save (returns false OR throws) NEVER shows MÜHÜRLENDİ, NEVER
       closes the modal, renders inline error alert, and re-enables retry.
    4. prefers-reduced-motion: reduce uses 120ms clean confirm with no shockwave ring.
    5. playWaxSealStamp() works cleanly when enabled, muted, or AudioContext unavailable.
    6. DarkPatternAlerts shows loaded debtor portraits (fear/tilt), live fire pressure bar,
       <60s critical red state vs normal state, and clean AnimatePresence exit.
    """
    from tests.runtime_test_helpers import require_esbuild_and_playwright

    esbuild_bin = require_esbuild_and_playwright(REPO)
    from playwright.sync_api import sync_playwright

    harness_tsx = f"""
import React, {{ useState }} from "react";
import {{ createRoot }} from "react-dom/client";
import {{ LazyMotion, domMax }} from "framer-motion";
import {{ LoanModal, LoanSubmitParams }} from {json.dumps(str(COMPONENTS / "LoanModal.tsx"))};
import {{ DarkPatternAlerts, UrgentDebt }} from {json.dumps(str(COMPONENTS / "DarkPatternAlerts.tsx"))};
import {{ playWaxSealStamp, setSfxEnabled }} from {json.dumps(str(UTILS / "sfx.ts"))};
import type {{ TraderRow }} from {json.dumps(str(UTILS / "supabase.ts"))};

const TRADERS: TraderRow[] = [
  {{
    id: "selo", nickname: "Selo Roket", archetype: "Degen", balance: 120,
    initial_balance: 500, realized_pnl: -220, mood: "panicked", fear_trades_remaining: 2,
    max_leverage: 75, win_count: 5, loss_count: 14, liquidation_count: 3, last_signal: "LONG",
  }},
  {{
    id: "kemal", nickname: "Tahta Kemal", archetype: "Scalper", balance: 450,
    initial_balance: 500, realized_pnl: -40, mood: "focused", fear_trades_remaining: 0,
    max_leverage: 20, win_count: 10, loss_count: 8, liquidation_count: 0, last_signal: "SHORT",
  }},
];

type Mode = "success" | "fail_false" | "fail_throw";
let submitMode: Mode = "success";
let submitDelayMs = 80;
let submitCount = 0;
let closeCount = 0;
let resetReady = true;
let lastPayload: LoanSubmitParams | null = null;
let setModalOpenFn: ((v: boolean) => void) | null = null;
let setDebtsFn: ((v: UrgentDebt[]) => void) | null = null;

const now = Date.now();
const INITIAL_DEBTS: UrgentDebt[] = [
  {{
    debtId: "debt-critical-35s",
    traderId: "selo",
    nickname: "Selo Roket",
    owedUsdt: 4200,
    interestRate: 0.25,
    createdAtMs: now - 445_000,
    dueDateMs: now + 35_000,
    status: "aktif",
    enforcerCount: 1,
    traderBalance: 120,
    traderMood: "panicked",
    fearTradesRemaining: 2,
    realizedPnl: -220,
  }},
  {{
    debtId: "debt-normal-320s",
    traderId: "kemal",
    nickname: "Tahta Kemal",
    owedUsdt: 1500,
    interestRate: 0.12,
    createdAtMs: now - 160_000,
    dueDateMs: now + 320_000,
    status: "aktif",
    enforcerCount: 0,
    traderBalance: 450,
    traderMood: "focused",
    fearTradesRemaining: 0,
    realizedPnl: -40,
  }},
];

function AppHarness() {{
  const [open, setOpen] = useState(true);
  const [debts, setDebts] = useState<UrgentDebt[]>(INITIAL_DEBTS);
  setModalOpenFn = setOpen;
  setDebtsFn = setDebts;

  return (
    <LazyMotion features={{domMax}}>
      <div style={{{{ padding: "16px", background: "#050608", color: "#fff" }}}}>
        <DarkPatternAlerts
          debts={{debts}}
          whalePanicActive={{false}}
          whaleBannerText={{null}}
          onDoubleInterest={{() => {{}}}}
          onSendEnforcer={{() => {{}}}}
          onCollectDebt={{() => {{}}}}
        />
        <LoanModal
          open={{open}}
          traders={{TRADERS}}
          initialTraderId="selo"
          onClose={{() => {{
            closeCount += 1;
            setOpen(false);
          }}}}
          onSubmit={{async (params) => {{
            submitCount += 1;
            lastPayload = params;
            await new Promise((r) => setTimeout(r, submitDelayMs));
            if (submitMode === "fail_false") return false;
            if (submitMode === "fail_throw") throw new Error("Simulated Supabase outage");
            return true;
          }}}}
        />
      </div>
    </LazyMotion>
  );
}}

(window as unknown as Record<string, unknown>).__VIS010_API__ = {{
  resetLoan: (mode: Mode, delayMs = 80) => {{
    resetReady = false;
    submitMode = mode;
    submitDelayMs = delayMs;
    submitCount = 0;
    closeCount = 0;
    lastPayload = null;
    setModalOpenFn?.(false);
    setTimeout(() => {{
      setModalOpenFn?.(true);
      setTimeout(() => {{
        resetReady = true;
      }}, 30);
    }}, 25);
  }},
  isReady: () => resetReady,
  getCounts: () => ({{ submitCount, closeCount, lastPayload }}),
  removeFirstDebt: () => setDebtsFn?.(INITIAL_DEBTS.slice(1)),
  testAudioSafety: () => {{
    setSfxEnabled(true);
    playWaxSealStamp();
    setSfxEnabled(false);
    playWaxSealStamp();
    const orig = window.AudioContext;
    Object.defineProperty(window, "AudioContext", {{ configurable: true, value: undefined }});
    setSfxEnabled(true);
    playWaxSealStamp();
    Object.defineProperty(window, "AudioContext", {{ configurable: true, value: orig }});
    return true;
  }},
}};

createRoot(document.getElementById("root")!).render(<AppHarness />);
"""

    css_text = (FRONTEND / "index.css").read_text(encoding="utf-8")
    # Strip @import "tailwindcss" so raw browser <style> parses .tao-slider rules cleanly
    raw_css = re.sub(r'@import\s+"tailwindcss";', "", css_text)

    cache_root = REPO / ".cache"
    cache_root.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=str(cache_root)) as tmp:
        tmp_path = Path(tmp)
        entry = tmp_path / "vis010_harness.tsx"
        bundle = tmp_path / "vis010_bundle.js"
        entry.write_text(harness_tsx, encoding="utf-8")
        res = subprocess.run(
            [
                str(esbuild_bin),
                str(entry),
                "--bundle",
                "--format=iife",
                "--jsx=automatic",
                "--define:import.meta.env={}",
                f"--outfile={bundle}",
            ],
            cwd=str(REPO),
            env={**os.environ, "NODE_PATH": str(REPO / "node_modules")},
            capture_output=True,
            text=True,
            timeout=30,
        )
        assert res.returncode == 0, f"esbuild failed: {res.stderr}"
        bundle_js = bundle.read_text(encoding="utf-8")

    html = (
        "<!doctype html><html><head><style>"
        + raw_css
        + "</style></head><body style='margin:0;background:#050608'><div id='root'></div></body></html>"
    )

    def _attach_local_assets(page) -> None:
        def _handler(route):
            url = route.request.url
            if url == "http://vis010.local/":
                route.fulfill(status=200, content_type="text/html; charset=utf-8", body=html)
                return
            if url.startswith("http://vis010.local/"):
                rel = url[len("http://vis010.local/"):].split("?")[0]
                disk = (PUBLIC / rel).resolve()
                if disk.is_file() and str(disk).startswith(str(PUBLIC.resolve())):
                    ctype = "image/webp" if disk.suffix == ".webp" else "application/octet-stream"
                    route.fulfill(status=200, content_type=ctype, body=disk.read_bytes())
                    return
            route.abort()

        page.route("**/*", _handler)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        try:
            # --- Context 1: Normal motion ---
            ctx = browser.new_context(viewport={"width": 1280, "height": 860})
            page = ctx.new_page()
            errors: list[str] = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            _attach_local_assets(page)
            page.goto("http://vis010.local/")
            page.add_script_tag(content=bundle_js)
            page.wait_for_timeout(220)

            # 1) Verify playWaxSealStamp audio safety (enabled, muted, missing AudioContext)
            assert page.evaluate("window.__VIS010_API__.testAudioSafety()") is True

            # 2) Verify all 3 sliders in LoanModal use .tao-slider with appearance: none
            slider_info = page.evaluate("""() => {
              const sliders = [...document.querySelectorAll("[role='dialog'] input[type='range']")];
              return sliders.map(s => ({
                hasTaoSlider: s.classList.contains("tao-slider"),
                hasCrimson: s.classList.contains("tao-slider-crimson"),
                appearance: getComputedStyle(s).appearance,
              }));
            }""")
            assert len(slider_info) == 3
            assert all(s["hasTaoSlider"] and s["appearance"] == "none" for s in slider_info)
            assert sum(1 for s in slider_info if s["hasCrimson"]) == 1

            # 3) Double-click + 420ms wax-seal ritual + close timing
            page.evaluate("""() => {
              const btn = document.querySelector("[data-testid='loan-submit-btn']");
              btn.click();
              btn.click();
            }""")
            page.wait_for_selector("[data-testid='loan-stamp-overlay']", timeout=3000)
            page.wait_for_function(
                "() => { const img = document.querySelector(\"[data-testid='loan-wax-seal-stamp']\"); return !!img && img.complete && img.naturalWidth > 0; }",
                timeout=3000,
            )
            mid_stamp = page.evaluate("""() => {
              const sealImg = document.querySelector("[data-testid='loan-wax-seal-stamp']");
              return {
                counts: window.__VIS010_API__.getCounts(),
                phase: document.querySelector("[data-testid='loan-modal-body']")?.getAttribute("data-phase"),
                hasOverlay: !!document.querySelector("[data-testid='loan-stamp-overlay']"),
                hasSealImg: !!sealImg,
                sealNaturalWidth: sealImg ? sealImg.naturalWidth : 0,
                hasRing: !!document.querySelector("[data-testid='loan-stamp-ring']"),
                badgeText: document.querySelector("[data-testid='loan-sealed-badge']")?.textContent || "",
                btnDisabled: document.querySelector("[data-testid='loan-submit-btn']")?.hasAttribute("disabled"),
              };
            }""")
            assert mid_stamp["counts"]["submitCount"] == 1, "Double-click must NEVER double-submit"
            assert mid_stamp["counts"]["closeCount"] == 0, "Modal must NOT close before 420ms stamp completes"
            assert mid_stamp["phase"] == "stamping"
            assert mid_stamp["hasOverlay"] and mid_stamp["hasSealImg"] and mid_stamp["hasRing"]
            assert mid_stamp["sealNaturalWidth"] > 0, "Wax seal WebP must decode cleanly"
            assert "MÜHÜRLENDİ" in mid_stamp["badgeText"]
            assert mid_stamp["btnDisabled"] is True

            # Wait past 420ms -> modal must now be closed
            page.wait_for_function("() => window.__VIS010_API__.getCounts().closeCount === 1", timeout=3000)
            after_close = page.evaluate("window.__VIS010_API__.getCounts()")
            assert after_close["closeCount"] == 1

            # 4) Failed Supabase save (returns false): must NOT stamp, must NOT close, must show error & re-enable
            page.evaluate("window.__VIS010_API__.resetLoan('fail_false', 60)")
            page.wait_for_function("() => window.__VIS010_API__.isReady()", timeout=3000)
            page.wait_for_selector("[data-testid='loan-submit-btn']", timeout=3000)
            page.locator("[data-testid='loan-submit-btn']").click()
            page.wait_for_selector("[data-testid='loan-submit-error']", timeout=3000)
            fail_state = page.evaluate("""() => ({
              counts: window.__VIS010_API__.getCounts(),
              phase: document.querySelector("[data-testid='loan-modal-body']")?.getAttribute("data-phase"),
              hasOverlay: !!document.querySelector("[data-testid='loan-stamp-overlay']"),
              hasError: !!document.querySelector("[data-testid='loan-submit-error']"),
              btnDisabled: document.querySelector("[data-testid='loan-submit-btn']")?.hasAttribute("disabled"),
            })""")
            assert fail_state["counts"]["submitCount"] == 1
            assert fail_state["counts"]["closeCount"] == 0, "Failed save must NOT close modal"
            assert fail_state["phase"] == "error"
            assert fail_state["hasOverlay"] is False, "Failed save must NEVER show MÜHÜRLENDİ"
            assert fail_state["hasError"] is True
            assert fail_state["btnDisabled"] is False, "Submit button must re-enable for retry after error"

            # 5) Failed Supabase save (throws Error): same guarantee
            page.evaluate("window.__VIS010_API__.resetLoan('fail_throw', 50)")
            page.wait_for_function("() => window.__VIS010_API__.isReady()", timeout=3000)
            page.wait_for_selector("[data-testid='loan-submit-btn']", timeout=3000)
            page.locator("[data-testid='loan-submit-btn']").click()
            page.wait_for_selector("[data-testid='loan-submit-error']", timeout=3000)
            throw_state = page.evaluate("""() => ({
              counts: window.__VIS010_API__.getCounts(),
              phase: document.querySelector("[data-testid='loan-modal-body']")?.getAttribute("data-phase"),
              hasOverlay: !!document.querySelector("[data-testid='loan-stamp-overlay']"),
              hasError: !!document.querySelector("[data-testid='loan-submit-error']"),
            })""")
            assert throw_state["counts"]["closeCount"] == 0
            assert throw_state["phase"] == "error"
            assert throw_state["hasOverlay"] is False
            assert throw_state["hasError"] is True

            # 6) DarkPatternAlerts: portraits, fire pressure bar, <60s critical red vs normal, AnimatePresence exit
            dp_state = page.evaluate("""() => {
              const cards = [...document.querySelectorAll("[data-testid='urgent-debt-card']")];
              return cards.map(c => {
                const bar = c.querySelector("[data-testid='debt-pressure-bar']");
                const fill = bar?.firstElementChild;
                const img = c.querySelector("img");
                return {
                  criticalAttr: bar?.getAttribute("data-critical"),
                  fillClass: fill?.className || "",
                  imgSrc: img?.getAttribute("src") || "",
                  imgNaturalWidth: img ? img.naturalWidth : 0,
                  text: c.textContent || "",
                };
              });
            }""")
            assert len(dp_state) == 2
            # First card (35s remaining < 60s): critical crimson + fear portrait decoded cleanly
            assert dp_state[0]["criticalAttr"] == "true"
            assert "from-red-700" in dp_state[0]["fillClass"]
            assert "KRİTİK VADE" in dp_state[0]["text"]
            assert "/avatars/selo_fear.webp" in dp_state[0]["imgSrc"]
            assert dp_state[0]["imgNaturalWidth"] > 0
            # Second card (320s remaining > 60s): non-critical amber + tilt portrait decoded cleanly
            assert dp_state[1]["criticalAttr"] == "false"
            assert "from-amber-700" in dp_state[1]["fillClass"]
            assert "/avatars/kemal_tilt.webp" in dp_state[1]["imgSrc"]
            assert dp_state[1]["imgNaturalWidth"] > 0

            # Remove first debt -> AnimatePresence cleanly exits down to 1 card
            page.evaluate("window.__VIS010_API__.removeFirstDebt()")
            page.wait_for_function(
                "() => document.querySelectorAll(\"[data-testid='urgent-debt-card']\").length === 1",
                timeout=3000,
            )
            remaining_cards = page.locator("[data-testid='urgent-debt-card']").count()
            assert remaining_cards == 1
            assert errors == [], f"Runtime errors in normal context: {errors}"
            ctx.close()

            # --- Context 2: prefers-reduced-motion: reduce (120ms clean confirm, no shockwave ring) ---
            ctx_rm = browser.new_context(viewport={"width": 1280, "height": 860}, reduced_motion="reduce")
            page_rm = ctx_rm.new_page()
            errors_rm: list[str] = []
            page_rm.on("pageerror", lambda e: errors_rm.append(str(e)))
            _attach_local_assets(page_rm)
            page_rm.goto("http://vis010.local/")
            page_rm.add_script_tag(content=bundle_js)
            page_rm.wait_for_selector("[data-testid='loan-submit-btn']", timeout=3000)
            page_rm.evaluate("window.__VIS010_API__.resetLoan('success', 40)")
            page_rm.wait_for_function("() => window.__VIS010_API__.isReady()", timeout=3000)
            page_rm.wait_for_selector("[data-testid='loan-submit-btn']", timeout=3000)
            page_rm.locator("[data-testid='loan-submit-btn']").click()
            page_rm.wait_for_selector("[data-testid='loan-sealed-badge']", timeout=3000)
            rm_mid = page_rm.evaluate("""() => ({
              phase: document.querySelector("[data-testid='loan-modal-body']")?.getAttribute("data-phase"),
              hasBadge: !!document.querySelector("[data-testid='loan-sealed-badge']"),
              hasRing: !!document.querySelector("[data-testid='loan-stamp-ring']"),
            })""")
            assert rm_mid["phase"] == "stamping"
            assert rm_mid["hasBadge"] is True
            assert rm_mid["hasRing"] is False, "Reduced motion must omit shockwave ring"
            page_rm.wait_for_function("() => window.__VIS010_API__.getCounts().closeCount === 1", timeout=3000)
            rm_after = page_rm.evaluate("window.__VIS010_API__.getCounts()")
            assert rm_after["closeCount"] == 1
            assert errors_rm == [], f"Runtime errors in reduced-motion context: {errors_rm}"
            ctx_rm.close()
        finally:
            browser.close()
