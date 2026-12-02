"""TODO-VIS-024 — Permanent Static Visual QA & Architecture Regression Gate.

Guards against silent regressions across future feature waves:
1. Zero unused `public/` assets & zero broken static asset references (comments stripped).
2. Zero `animate-pulse` in executable frontend code/styles (comments stripped).
3. Zero executable `Math.random(` in frontend source (comments stripped).
4. Zero full `motion` imports — preserves `LazyMotion` + `domMax` discipline.
5. `App.tsx` React.lazy & dynamic-import code-splitting non-regression.
6. Unified `useCanvasLifecycle` (`startLoop`) and visibility-guarded `rAF` non-regression.
7. Locked npm dependency surface (zero unintended new packages).
8. Permanent QA runner, committed baseline, and CI pipeline wiring integrity.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from tests.app_shell_source import read_app_shell  # D2.1: oda modülleri de taranır

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
FRONTEND = ROOT / "src" / "frontend"
COMPONENTS = FRONTEND / "components"
UTILS = FRONTEND / "utils"
WORKFLOW = ROOT / ".github" / "workflows" / "ruthless-deploy.yml"
BASELINE_PATH = ROOT / "docs" / "qa" / "visual_baseline.json"

FORBIDDEN_PULSE = "animate" + "-pulse"

ASSET_REF_RE = re.compile(
    r"""["'`](?:https?://[^"'`\s]+)?(/((?:avatars|scenes|ui|fitil|zones|audio)/[A-Za-z0-9._/\-]+\.(?:webp|avif|png|jpg|jpeg|mp3|svg)|(?:favicon\.png|icon-192\.png|icon-512\.png|apple-touch-icon\.png|og-share\.jpg|manifest\.webmanifest|sw\.js)))["'`]"""
)


def _strip_js_ts_css_comments(src: str) -> str:
    """Strip block (`/* ... */`) and line (`// ...`) comments while preserving URLs like https://."""
    # Remove block comments
    out = re.sub(r"/\*[\s\S]*?\*/", "", src)
    # Remove full-line or trailing // comments without eating `http://`, `https://`, `wss://`, `// %100` inside quotes
    cleaned_lines: list[str] = []
    for line in out.splitlines():
        in_single = False
        in_double = False
        in_backtick = False
        escaped = False
        cut_at = None
        i = 0
        n = len(line)
        while i < n:
            ch = line[i]
            if escaped:
                escaped = False
                i += 1
                continue
            if ch == "\\" and (in_single or in_double or in_backtick):
                escaped = True
                i += 1
                continue
            if ch == "'" and not in_double and not in_backtick:
                in_single = not in_single
            elif ch == '"' and not in_single and not in_backtick:
                in_double = not in_double
            elif ch == "`" and not in_single and not in_double:
                in_backtick = not in_backtick
            elif (
                ch == "/"
                and i + 1 < n
                and line[i + 1] == "/"
                and not in_single
                and not in_double
                and not in_backtick
            ):
                cut_at = i
                break
            i += 1
        cleaned_lines.append(line if cut_at is None else line[:cut_at])
    return "\n".join(cleaned_lines)


def _strip_html_comments(src: str) -> str:
    return re.sub(r"<!--[\s\S]*?-->", "", src)


def _collect_referenced_public_assets() -> tuple[set[str], set[str]]:
    """Return (all_referenced_public_relpaths, direct_literal_refs) from executable app files."""
    direct_refs: set[str] = set()

    # 1. HTML / PWA manifest / service worker
    index_html = _strip_html_comments((ROOT / "index.html").read_text(encoding="utf-8"))
    for m in ASSET_REF_RE.finditer(index_html):
        direct_refs.add(m.group(1).lstrip("/"))

    manifest_text = (PUBLIC / "manifest.webmanifest").read_text(encoding="utf-8")
    for m in ASSET_REF_RE.finditer(manifest_text):
        direct_refs.add(m.group(1).lstrip("/"))

    sw_text = _strip_js_ts_css_comments((PUBLIC / "sw.js").read_text(encoding="utf-8"))
    for m in ASSET_REF_RE.finditer(sw_text):
        direct_refs.add(m.group(1).lstrip("/"))

    # 2. All frontend TS/TSX/CSS executable code (comments stripped so commented paths never hide dead assets)
    frontend_sources: dict[Path, str] = {}
    for p in sorted(FRONTEND.rglob("*")):
        if p.is_file() and p.suffix in {".ts", ".tsx", ".css"}:
            stripped = _strip_js_ts_css_comments(p.read_text(encoding="utf-8"))
            frontend_sources[p] = stripped
            for m in ASSET_REF_RE.finditer(stripped):
                direct_refs.add(m.group(1).lstrip("/"))

    # 3. Verified dynamic template families in production code (derived from actual code symbols)
    dynamic_refs: set[str] = set()

    # 3a. avatars.ts: CORE_TRADER_IDS expressions + LIPSYNC_FRAME_IDS mouth frames
    avatars_src = frontend_sources[UTILS / "avatars.ts"]
    core_match = re.search(r"CORE_TRADER_IDS\s*=\s*new Set\(\[([^\]]+)\]\)", avatars_src)
    assert core_match, "Could not parse CORE_TRADER_IDS in avatars.ts"
    core_ids = re.findall(r'"([a-z0-9_]+)"', core_match.group(1))
    for tid in core_ids:
        for suffix in ("", "_fear", "_liquidated", "_profit", "_tilt"):
            dynamic_refs.add(f"avatars/{tid}{suffix}.webp")

    lip_match = re.search(r"LIPSYNC_FRAME_IDS\s*=\s*new Set\(\[([^\]]+)\]\)", avatars_src)
    assert lip_match, "Could not parse LIPSYNC_FRAME_IDS in avatars.ts"
    lip_ids = re.findall(r'"([a-z0-9_]+)"', lip_match.group(1))
    for tid in lip_ids:
        for suffix in ("_talk_half", "_talk_open"):
            dynamic_refs.add(f"avatars/{tid}{suffix}.webp")

    # 3b. AtmosphereBackdrop.tsx: avif: true converts room desktop/mobile .webp -> .avif
    backdrop_src = frontend_sources[COMPONENTS / "AtmosphereBackdrop.tsx"]
    if 'replace(/\\.webp$/, ".avif")' in backdrop_src or "avif:" in backdrop_src:
        for block in re.finditer(
            r'desktop:\s*"/(scenes/[^"]+\.webp)"[^{}]*?mobile:\s*"/(scenes/[^"]+\.webp)"[^{}]*?avif:\s*true',
            backdrop_src,
        ):
            dynamic_refs.add(block.group(1).removesuffix(".webp") + ".avif")
            dynamic_refs.add(block.group(2).removesuffix(".webp") + ".avif")

    # 3c. Service worker & manifest self-references
    if "/sw.js" in index_html or 'register("/sw.js")' in "".join(frontend_sources.values()):
        dynamic_refs.add("sw.js")
    if "manifest.webmanifest" in index_html:
        dynamic_refs.add("manifest.webmanifest")

    return direct_refs | dynamic_refs, direct_refs


def test_qa_zero_unused_public_assets_and_zero_broken_references() -> None:
    all_public_files = {
        p.relative_to(PUBLIC).as_posix()
        for p in PUBLIC.rglob("*")
        if p.is_file()
    }
    referenced, direct_refs = _collect_referenced_public_assets()

    unused = sorted(all_public_files - referenced)
    broken_direct = sorted(ref for ref in direct_refs if not (PUBLIC / ref).is_file())
    broken_dynamic = sorted(ref for ref in referenced if not (PUBLIC / ref).is_file())

    assert unused == [], f"Unused files left in public/ ({len(unused)}): {unused}"
    assert broken_direct == [], f"Broken direct asset references in app code: {broken_direct}"
    assert broken_dynamic == [], f"Broken dynamic asset references in app code: {broken_dynamic}"


def test_qa_zero_animate_pulse_zero_math_random_and_lazymotion_discipline() -> None:
    baseline = json.loads(BASELINE_PATH.read_text(encoding="utf-8"))
    allowed_legacy_pulse: dict[str, int] = (
        baseline.get("staticQaKnownBaselineExceptions", {})
        .get("legacyAnimatePulse", {})
        .get("files", {})
    )
    pulse_hits: dict[str, int] = {}
    random_hits: list[str] = []
    full_motion_hits: list[str] = []

    for p in sorted(FRONTEND.rglob("*")):
        if not p.is_file() or p.suffix not in {".ts", ".tsx", ".css"}:
            continue
        code = _strip_js_ts_css_comments(p.read_text(encoding="utf-8"))
        rel = p.relative_to(ROOT).as_posix()

        pulse_count = code.count(FORBIDDEN_PULSE)
        if pulse_count > 0:
            pulse_hits[rel] = pulse_count
        if p.suffix in {".ts", ".tsx"} and "Math.random(" in code:
            random_hits.append(rel)
        if p.suffix in {".ts", ".tsx"} and re.search(
            r'import\s*\{[^}]*\bmotion\b[^}]*\}\s*from\s*["\']framer-motion["\']',
            code,
        ):
            full_motion_hits.append(rel)

    unexpected_pulse = {
        rel: cnt
        for rel, cnt in pulse_hits.items()
        if cnt > allowed_legacy_pulse.get(rel, 0)
    }
    assert unexpected_pulse == {}, (
        f"Forbidden `{FORBIDDEN_PULSE}` regression found in executable code: {unexpected_pulse}"
    )
    assert random_hits == [], f"Forbidden `Math.random(` found in executable frontend code: {random_hits}"
    assert full_motion_hits == [], f"Forbidden full `motion` import breaks LazyMotion: {full_motion_hits}"

    main_src = _strip_js_ts_css_comments((FRONTEND / "main.tsx").read_text(encoding="utf-8"))
    assert "LazyMotion" in main_src and "domMax" in main_src, "main.tsx must preserve LazyMotion + domMax"


def test_qa_app_lazy_loading_and_canvas_lifecycle_non_regression() -> None:
    app_src = _strip_js_ts_css_comments(read_app_shell())

    # Lazy-split count & required heavy modules
    lazy_matches = re.findall(r"const\s+([A-Za-z0-9_]+)\s*=\s*React\.lazy\(", app_src)
    assert len(lazy_matches) >= 29, (
        f"App.tsx React.lazy split regression: expected >= 29 lazy panels, found {len(lazy_matches)}"
    )
    required_lazy = {
        "LiveCandlestickBoard",
        "IsometricKahvehaneCanvas",
        "CandleReplay",
        "FitilAvi",
        "LivePnL",
        "DarkPatternAlerts",
        "WhaleCinematicBanner",
        "DebtLedger",
        "LoanModal",
        "TraderDossierSheet",
        "AudioVisualSettingsSheet",
        "KahvehaneSocialDeck",
    }
    missing_lazy = sorted(required_lazy - set(lazy_matches))
    assert missing_lazy == [], f"Required heavy panels regressed to eager imports: {missing_lazy}"
    assert 'import("../utils/ambientAudio")' in app_src, "ambientAudio must remain dynamically imported"
    assert 'from "lightweight-charts"' not in app_src, "lightweight-charts must never be eagerly imported in App.tsx"
    assert 'from "canvas-confetti"' not in app_src, "canvas-confetti must never be eagerly imported in App.tsx"

    # All 6 dedicated canvas components must stay on useCanvasLifecycle.startLoop
    canvas_components = [
        "HeroAmbientCanvas.tsx",
        "AtmosphereBackdrop.tsx",
        "FitilFuseCanvas.tsx",
        "IsometricKahvehaneCanvas.tsx",
        "LiquidationRadarVisualizer.tsx",
        "OrderbookDepthVisualizer.tsx",
    ]
    for name in canvas_components:
        code = _strip_js_ts_css_comments((COMPONENTS / name).read_text(encoding="utf-8"))
        assert "useCanvasLifecycle" in code, f"{name} lost useCanvasLifecycle"
        assert ("startLoop(" in code) or ("lifecycle.startLoop" in code), (
            f"{name} must use useCanvasLifecycle.startLoop"
        )
        assert "requestAnimationFrame(" not in code, f"{name} regressed to raw requestAnimationFrame("
        assert "new IntersectionObserver(" not in code, f"{name} regressed to manual IntersectionObserver"

    # Any non-canvas file calling raw requestAnimationFrame must preserve document.hidden + visibilitychange + cancelAnimationFrame
    for p in sorted(FRONTEND.rglob("*.ts*")):
        code = _strip_js_ts_css_comments(p.read_text(encoding="utf-8"))
        if "requestAnimationFrame(" in code:
            rel = p.relative_to(ROOT).as_posix()
            assert "document.hidden" in code, f"{rel} missing document.hidden guard"
            assert "visibilitychange" in code, f"{rel} missing visibilitychange listener"
            assert "cancelAnimationFrame(" in code, f"{rel} missing cancelAnimationFrame cleanup"


def test_qa_locked_npm_dependencies_and_ci_qa_gate_integration() -> None:
    pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    expected_deps = {
        "@supabase/supabase-js",
        "canvas-confetti",
        "framer-motion",
        "lightweight-charts",
        "lucide-react",
        "react",
        "react-dom",
    }
    # GEREKÇELİ GÜNCELLEME (D5.2, 2 Aralık 2026): "axe-core" eklendi.
    # Neden: inceleme raporu erişilebilirlik denetiminin YENİDEN çalıştırılmasını
    # istedi. axe-core yalnız `scripts/a11y_audit.py` tarafından devDependency
    # olarak kullanılıyor; üretim paketine girmiyor (bütçe ölçümü değişmedi:
    # 70.97 kB / 72.00 kB) ve çalışma zamanı bağımlılığı değil. Kilit, çalışma
    # zamanı bağımlılıkları için aynen korunuyor (yukarıdaki expected_deps).
    expected_dev_deps = {
        "@tailwindcss/vite",
        "axe-core",
        "@types/canvas-confetti",
        "@types/react",
        "@types/react-dom",
        "@vitejs/plugin-react",
        "tailwindcss",
        "typescript",
        "vite",
    }
    assert set(pkg.get("dependencies", {}).keys()) == expected_deps, (
        f"Unexpected runtime npm dependency drift: {sorted(pkg.get('dependencies', {}).keys())}"
    )
    assert set(pkg.get("devDependencies", {}).keys()) == expected_dev_deps, (
        f"Unexpected dev npm dependency drift: {sorted(pkg.get('devDependencies', {}).keys())}"
    )

    # Committed static baseline & QA runner files must exist
    assert BASELINE_PATH.is_file(), "Missing committed baseline docs/qa/visual_baseline.json"
    baseline = json.loads(BASELINE_PATH.read_text(encoding="utf-8"))
    assert baseline["bundleBudgets"]["mainIndexJsGzipMaxBytes"] == 72000
    assert baseline["layoutBudgets"]["heroDesktopMaxScrollHeightPx"] <= 900
    assert baseline["layoutBudgets"]["oda04DesktopMaxScrollHeightPx"] <= 2600
    assert baseline["layoutBudgets"]["oda01MobileMinChartVisiblePct"] == 100
    assert baseline["performanceBudgets"]["hardwareTargets"]["desktopMinFps"] == 50
    assert baseline["performanceBudgets"]["hardwareTargets"]["mobileEmulationMinFps"] == 28

    assert (ROOT / "scripts" / "check_bundle_budget.mjs").is_file()
    assert (ROOT / "scripts" / "visual_audit_smoke.mjs").is_file()
    assert (ROOT / "scripts" / "visual_audit_runner.py").is_file()

    # CI workflow integrates QA smoke gate BEFORE deploy-render-vercel and uploads artifacts
    yml = WORKFLOW.read_text(encoding="utf-8")
    assert "main" in yml and "arena/9e19e3a2-tao" in yml
    assert 'TAO_REQUIRE_RUNTIME_TESTS: "1"' in yml
    assert "node scripts/check_bundle_budget.mjs" in yml
    assert "node scripts/visual_audit_smoke.mjs" in yml
    assert "qa-artifacts" in yml
    assert "needs: quant-verify-and-build" in yml
    assert yml.index("node scripts/visual_audit_smoke.mjs") < yml.index("deploy-render-vercel:"), (
        "Visual QA smoke gate must run inside quant-verify-and-build so failures block deployment"
    )
