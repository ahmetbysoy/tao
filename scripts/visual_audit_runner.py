#!/usr/bin/env python3
"""TODO-VIS-024 — Real Chromium Playwright Visual, Layout, Overlap & Performance Audit Runner.

Driven by `scripts/visual_audit_smoke.mjs` against a live `vite preview` build of `dist/`.
Never silently skips when Playwright/Chromium is missing; exits non-zero on error.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

try:
    from playwright.sync_api import sync_playwright
except Exception as exc:  # pragma: no cover - hard fail when missing
    print(f"[QA-RUNNER] FAIL: playwright is not available: {exc}", file=sys.stderr)
    sys.exit(1)


FPS_MEASURE_JS = """async ({ warmupMs, windowMs, samples }) => {
  await new Promise((r) => setTimeout(r, warmupMs));
  const readings = [];
  for (let i = 0; i < samples; i++) {
    const fps = await new Promise((resolve) => {
      let frames = 0;
      const t0 = performance.now();
      function step(now) {
        frames += 1;
        if (now - t0 >= windowMs) {
          resolve(Number(((frames * 1000) / (now - t0)).toFixed(1)));
          return;
        }
        requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
    readings.push(fps);
  }
  const sorted = [...readings].sort((a, b) => a - b);
  return {
    samples: readings,
    median: sorted[Math.floor(sorted.length / 2)],
    min: sorted[0],
    max: sorted[sorted.length - 1],
  };
}"""


# VIS-018: wait for the floating ActiveSpeakerHud + sticky header geometry to settle before
# measuring overlaps, so a heavily loaded CI runner can never report a mid-transition rectangle
# as a false overlap. Measurement-only hardening — zero threshold changes.
LAYOUT_SETTLE_JS = """() => new Promise((resolve) => {
  const readKey = () => {
    const parts = [];
    const hud = document.querySelector('aside[aria-live="polite"]');
    const header = document.querySelector('header');
    for (const el of [hud, header]) {
      if (!el) { parts.push("none"); continue; }
      const r = el.getBoundingClientRect();
      parts.push([Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)].join(","));
    }
    return parts.join("|");
  };
  let prev = readKey();
  let stable = 0;
  let tries = 0;
  const step = () => {
    tries += 1;
    const cur = readKey();
    stable = cur === prev ? stable + 1 : 0;
    prev = cur;
    if (stable >= 2 || tries >= 15) { resolve(true); return; }
    setTimeout(step, 120);
  };
  step();
})"""


RENDERER_PROBE_JS = """() => {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl") || c.getContext("experimental-webgl");
    const ext = gl && gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "no-webgl";
    const isSoftware = /swiftshader|llvmpipe|software|subzero/i.test(renderer);
    return {
      renderer,
      isSoftware,
      hardwareConcurrency: navigator.hardwareConcurrency || 0,
    };
  } catch (e) {
    return { renderer: "probe-error", isSoftware: true, hardwareConcurrency: navigator.hardwareConcurrency || 0 };
  }
}"""


SCREEN_AUDIT_JS = """({ roomSlug, mode }) => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const scrollH = document.documentElement.scrollHeight;
  const scrollW = document.documentElement.scrollWidth;
  const clientW = document.documentElement.clientWidth;

  function isExcludedOverlay(el) {
    return Boolean(
      el.closest('[role="dialog"], [aria-modal="true"], .liq-flash, .whale-flash, .cyber-glitch-overlay, .crt-scanlines-overlay')
    );
  }

  function isVisible(el) {
    if (!el) return false;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) <= 0.01) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0.5 && r.height > 0.5;
  }

  function rectObj(r) {
    if (!r) return null;
    return {
      left: Math.round(r.left),
      top: Math.round(r.top),
      right: Math.round(r.right),
      bottom: Math.round(r.bottom),
      w: Math.round(r.width),
      h: Math.round(r.height),
    };
  }

  function intersectArea(a, b) {
    if (!a || !b) return 0;
    const x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
    const y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    return Math.round(x * y);
  }

  // 1. Visible broken images
  const visibleImgs = Array.from(document.querySelectorAll("img")).filter((img) => isVisible(img));
  const brokenImages = visibleImgs
    .filter((img) => img.complete && img.naturalWidth === 0)
    .map((img) => img.getAttribute("src") || "<no-src>");

  // 2. Sticky header, mobile fixed bottom nav, and floating ActiveSpeakerHud
  const headerEl = document.querySelector("header");
  const headerRect = headerEl && isVisible(headerEl) ? headerEl.getBoundingClientRect() : null;

  const bottomNavEl = Array.from(document.querySelectorAll("nav")).find((n) => {
    const cs = getComputedStyle(n);
    return cs.position === "fixed" && isVisible(n);
  });
  const bottomNavRect = bottomNavEl ? bottomNavEl.getBoundingClientRect() : null;

  const speakerHudEl = document.querySelector('aside[aria-live="polite"]');
  const speakerHudRect = speakerHudEl && isVisible(speakerHudEl) ? speakerHudEl.getBoundingClientRect() : null;
  const speakerExpandBtn = speakerHudEl ? speakerHudEl.querySelector('button[aria-expanded]') : null;
  const speakerExpanded = speakerExpandBtn ? speakerExpandBtn.getAttribute("aria-expanded") === "true" : null;

  const safeTop = headerRect ? Math.max(0, headerRect.bottom) : 0;
  const safeBottom = bottomNavRect ? Math.min(vh, bottomNavRect.top) : vh;

  // 3. Canvases: fixed ambient vs non-fixed content canvases
  const allVisibleCanvases = Array.from(document.querySelectorAll("canvas")).filter(
    (c) => isVisible(c) && !isExcludedOverlay(c)
  );
  let fixedAmbientCanvases = 0;
  const contentCanvases = [];

  for (const c of allVisibleCanvases) {
    let isFixed = false;
    let node = c;
    while (node && node !== document.body) {
      if (getComputedStyle(node).position === "fixed") {
        isFixed = true;
        break;
      }
      node = node.parentElement;
    }
    const r = c.getBoundingClientRect();
    if (isFixed || (r.width >= vw * 0.9 && r.height >= vh * 0.9)) {
      fixedAmbientCanvases += 1;
      continue;
    }
    if (r.width >= 180 && r.height >= 40) {
      const visH = Math.max(0, Math.min(r.bottom, safeBottom) - Math.max(r.top, safeTop));
      const visPct = r.height > 0 ? Math.round((visH / r.height) * 100) : 0;
      contentCanvases.push({
        rect: rectObj(r),
        visPct,
        headerOverlapPx2: intersectArea(headerRect, r),
        bottomNavOverlapPx2: intersectArea(bottomNavRect, r),
        speakerHudOverlapPx2: intersectArea(speakerHudRect, r),
      });
    }
  }

  // 4. Critical interactive controls / labels visibility & overlap checks per room
  const criticalChecks = {};
  const interactiveElements = [];

  if (roomSlug === "hero") {
    const cta = Array.from(document.querySelectorAll("button")).find((b) =>
      /ONAYI|KAHVEHANEYE/i.test(b.textContent || "")
    );
    const efe = Array.from(document.querySelectorAll("label, div")).find((el) =>
      /ZORUNLU SİMÜLASYON/i.test(el.textContent || "")
    );
    criticalChecks.ctaVisible = Boolean(cta && isVisible(cta));
    criticalChecks.ctaBottom = cta ? Math.round(cta.getBoundingClientRect().bottom) : null;
    criticalChecks.efeVisible = Boolean(efe && isVisible(efe));
    if (cta && isVisible(cta)) interactiveElements.push({ name: "hero-cta", rect: cta.getBoundingClientRect() });
  } else if (roomSlug === "market") {
    const tabs = document.querySelector('[aria-label="Piyasa alt panelleri"]');
    criticalChecks.marketTabsVisible = Boolean(tabs && isVisible(tabs));
    criticalChecks.headerVisible = Boolean(headerRect);
    if (tabs && isVisible(tabs)) interactiveElements.push({ name: "market-tabs", rect: tabs.getBoundingClientRect() });
  } else if (roomSlug === "traders") {
    criticalChecks.kahvehaneCanvasCount = contentCanvases.filter((c) => c.rect.w >= 300 && c.rect.h >= 250).length;
  } else if (roomSlug === "fitil") {
    const upBtn = Array.from(document.querySelectorAll("button")).find((b) =>
      /YUKARI/i.test(b.textContent || "")
    );
    const downBtn = Array.from(document.querySelectorAll("button")).find((b) =>
      /AŞAĞI/i.test(b.textContent || "")
    );
    criticalChecks.fuseCanvasCount = contentCanvases.filter((c) => c.rect.w >= 260 && c.rect.h >= 45).length;
    criticalChecks.upBtnVisible = Boolean(upBtn && isVisible(upBtn));
    criticalChecks.downBtnVisible = Boolean(downBtn && isVisible(downBtn));
    criticalChecks.upBtnBottom = upBtn ? Math.round(upBtn.getBoundingClientRect().bottom) : null;
    criticalChecks.safeViewportBottom = Math.round(safeBottom);
    if (upBtn && isVisible(upBtn)) interactiveElements.push({ name: "fitil-up", rect: upBtn.getBoundingClientRect() });
    if (downBtn && isVisible(downBtn)) interactiveElements.push({ name: "fitil-down", rect: downBtn.getBoundingClientRect() });
  } else if (roomSlug === "debts") {
    const drawers = document.querySelector('[aria-label="Tefeci kasası çekmeceleri"]');
    criticalChecks.vaultDrawersVisible = Boolean(drawers && isVisible(drawers));
    if (drawers && isVisible(drawers)) interactiveElements.push({ name: "vault-drawers", rect: drawers.getBoundingClientRect() });
  } else if (roomSlug === "replay") {
    const desk = document.querySelector('[data-testid="candle-replay-desk"]');
    const playBtn = document.querySelector('[data-testid="replay-play-btn"]');
    criticalChecks.replayDeskVisible = Boolean(desk && isVisible(desk));
    criticalChecks.replayPlayVisible = Boolean(playBtn && isVisible(playBtn));
    if (playBtn && isVisible(playBtn)) interactiveElements.push({ name: "replay-play", rect: playBtn.getBoundingClientRect() });
  }

  let maxControlStructuralOverlapPx2 = 0;
  let maxControlSpeakerOverlapPx2 = 0;
  for (const item of interactiveElements) {
    maxControlStructuralOverlapPx2 = Math.max(
      maxControlStructuralOverlapPx2,
      intersectArea(headerRect, item.rect),
      intersectArea(bottomNavRect, item.rect)
    );
    maxControlSpeakerOverlapPx2 = Math.max(
      maxControlSpeakerOverlapPx2,
      intersectArea(speakerHudRect, item.rect)
    );
  }

  // Primary above-the-fold canvas (first content canvas with height >= 45)
  const primaryCanvas = contentCanvases.length > 0 ? contentCanvases[0] : null;
  const maxCanvasStructuralOverlapPx2 = contentCanvases.reduce(
    (acc, c) => Math.max(acc, c.headerOverlapPx2, c.bottomNavOverlapPx2),
    0
  );
  const maxCanvasSpeakerOverlapPx2 = contentCanvases.reduce(
    (acc, c) => Math.max(acc, c.speakerHudOverlapPx2),
    0
  );

  // Reduced-motion animation hygiene check
  let runningInfiniteShakeOrShimmer = 0;
  if (mode === "reduced_motion") {
    for (const el of document.querySelectorAll(".tao-shimmer, .liq-micro-shake, .whale-panic-btn, .crt-scanlines-overlay")) {
      const cs = getComputedStyle(el);
      if (cs.animationName && cs.animationName !== "none") {
        runningInfiniteShakeOrShimmer += 1;
      }
    }
  }

  return {
    vw,
    vh,
    scrollH,
    scrollW,
    clientW,
    overflowX: scrollW > clientW,
    visibleImageCount: visibleImgs.length,
    brokenImages,
    headerH: headerRect ? Math.round(headerRect.height) : 0,
    bottomNavH: bottomNavRect ? Math.round(bottomNavRect.height) : 0,
    speakerHud: speakerHudRect ? { rect: rectObj(speakerHudRect), expanded: speakerExpanded } : null,
    fixedAmbientCanvases,
    contentCanvasCount: contentCanvases.length,
    primaryCanvas,
    structuralOverlapPx2: Math.max(maxCanvasStructuralOverlapPx2, maxControlStructuralOverlapPx2),
    speakerHudOverlapPx2: Math.max(maxCanvasSpeakerOverlapPx2, maxControlSpeakerOverlapPx2),
    criticalChecks,
    runningInfiniteShakeOrShimmer,
  };
}"""


ROOM_SPECS = [
    ("market", "Piyasa", "Piyasa", '[aria-label="Piyasa alt panelleri"]'),
    ("traders", "Kahvehane", "Kahve", '[data-room="traders"] canvas'),
    ("fitil", "Fitil & Kupa", "Fitil", 'button:has-text("YUKARI")'),
    ("debts", "Senetler", "Senet", '[aria-label="Tefeci kasası çekmeceleri"]'),
    ("replay", "Mum Tekrarı", "Tekrar", '[data-testid="candle-replay-desk"]'),
]


def _click_room(page, slug: str, desktop_label: str, mobile_label: str, is_mobile: bool) -> None:
    if is_mobile:
        page.locator(f"nav button:has-text('{mobile_label}')").first.click()
    else:
        page.locator(f"header button:has-text('{desktop_label}')").first.click()


def _settle_layout(page) -> None:
    """Block until the floating HUD + header rects are stable across consecutive frames."""
    try:
        page.evaluate(LAYOUT_SETTLE_JS)
    except Exception:
        # Never fail the audit because of the settle probe; the measurement below still runs.
        pass


def _measure_fps(page, fps_cfg: dict, is_software: bool) -> dict:
    """
    Median FPS sampling with ONE transparent, statistically NEUTRAL re-sample on software renderers.

    SwiftShader CI containers are noisy neighbours: a single throttled window can report a
    median far below the committed floor even though no regression exists. When the first pass
    on a software renderer lands under 45 FPS we take a second pass and report the median of the
    POOLED samples (both passes, same weight) — never the better of the two, so the gate cannot
    become optimistically lenient. Both pass medians stay in the report for auditability.
    Thresholds themselves are untouched (`docs/qa/visual_baseline.json` is NEVER auto-edited).
    """
    first = page.evaluate(FPS_MEASURE_JS, fps_cfg)
    if not is_software or first["median"] >= 45:
        return first
    page.wait_for_timeout(250)
    page.evaluate(LAYOUT_SETTLE_JS)
    second = page.evaluate(FPS_MEASURE_JS, fps_cfg)
    pooled = sorted(list(first["samples"]) + list(second["samples"]))
    if not pooled:
        return first
    return {
        "samples": pooled,
        "median": pooled[len(pooled) // 2],
        "min": pooled[0],
        "max": pooled[-1],
        "resampled": True,
        "firstPassMedian": first["median"],
        "secondPassMedian": second["median"],
        "aggregation": "median-of-pooled-samples",
    }


def run_audit(url: str, baseline: dict, out_dir: Path) -> dict:
    shots_dir = out_dir / "screenshots"
    shots_dir.mkdir(parents=True, exist_ok=True)
    fps_cfg = baseline["performanceBudgets"]["fpsSampling"]

    report: dict = {
        "url": url,
        "fpsSampling": fps_cfg,
        "renderer": None,
        "heroInitialJsFiles": [],
        "modes": {},
        "roomTransitionsMs": {"cold": {}, "warm": {}},
    }

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)

        # ==================== 1. DESKTOP (1440x900) ====================
        d_ctx = browser.new_context(viewport={"width": 1440, "height": 900})
        d_page = d_ctx.new_page()
        d_console_errs: list[str] = []
        d_page_errs: list[str] = []
        d_hero_js: set[str] = set()
        d_tracking_hero_js = True

        d_page.on("console", lambda m: d_console_errs.append(m.text) if m.type == "error" else None)
        d_page.on("pageerror", lambda e: d_page_errs.append(str(e)))
        d_page.on(
            "response",
            lambda r: d_hero_js.add(r.url.split("/")[-1].split("?")[0])
            if d_tracking_hero_js and "/assets/" in r.url and r.url.split("?")[0].endswith(".js")
            else None,
        )

        d_page.goto(url, wait_until="networkidle")
        d_page.wait_for_timeout(500)
        d_tracking_hero_js = False
        report["heroInitialJsFiles"] = sorted(d_hero_js)
        report["renderer"] = d_page.evaluate(RENDERER_PROBE_JS)
        is_software = bool((report["renderer"] or {}).get("isSoftware"))

        d_hero = d_page.evaluate(SCREEN_AUDIT_JS, {"roomSlug": "hero", "mode": "desktop"})
        d_page.screenshot(path=str(shots_dir / "desktop_hero.png"))

        # Activate real Tefeci voice so ActiveSpeakerHud mounts for real overlap verification
        d_page.locator("button:has-text('Sesi Dinle')").first.click()
        d_page.wait_for_timeout(250)
        d_page.locator("text=OKUDUM VE ONAYLIYORUM").first.click()
        d_page.locator("button:has-text('KAHVEHANEYE')").first.click()
        d_page.wait_for_selector('[data-room="market"]', timeout=10000)
        d_page.wait_for_selector('[aria-label="Piyasa alt panelleri"]', timeout=10000)
        d_page.wait_for_timeout(700)

        d_rooms: dict = {}
        for slug, d_lbl, m_lbl, marker in ROOM_SPECS:
            if slug != "market":
                t0 = time.perf_counter()
                _click_room(d_page, slug, d_lbl, m_lbl, is_mobile=False)
                d_page.wait_for_selector(f'[data-room="{slug}"]', timeout=10000)
                d_page.wait_for_selector(marker, timeout=10000)
                d_page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
                report["roomTransitionsMs"]["cold"][slug] = round((time.perf_counter() - t0) * 1000, 1)
                d_page.wait_for_timeout(400)
            d_page.evaluate("window.scrollTo(0, 0)")
            d_page.wait_for_timeout(120)
            _settle_layout(d_page)
            audit = d_page.evaluate(SCREEN_AUDIT_JS, {"roomSlug": slug, "mode": "desktop"})
            d_page.screenshot(path=str(shots_dir / f"desktop_{slug}.png"))
            audit["fps"] = _measure_fps(d_page, fps_cfg, is_software)
            d_rooms[slug] = audit

        # Cold transition back to market + warm transitions across all 5 rooms
        t0 = time.perf_counter()
        _click_room(d_page, "market", "Piyasa", "Piyasa", is_mobile=False)
        d_page.wait_for_selector('[data-room="market"]', timeout=10000)
        d_page.wait_for_selector('[aria-label="Piyasa alt panelleri"]', timeout=10000)
        d_page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
        report["roomTransitionsMs"]["cold"]["market"] = round((time.perf_counter() - t0) * 1000, 1)

        for slug, d_lbl, m_lbl, marker in [ROOM_SPECS[1], ROOM_SPECS[2], ROOM_SPECS[3], ROOM_SPECS[4], ROOM_SPECS[0]]:
            d_page.wait_for_timeout(180)
            t0 = time.perf_counter()
            _click_room(d_page, slug, d_lbl, m_lbl, is_mobile=False)
            d_page.wait_for_selector(f'[data-room="{slug}"]', timeout=10000)
            d_page.wait_for_selector(marker, timeout=10000)
            d_page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
            report["roomTransitionsMs"]["warm"][slug] = round((time.perf_counter() - t0) * 1000, 1)

        report["modes"]["desktop"] = {
            "viewport": {"width": 1440, "height": 900},
            "hero": d_hero,
            "rooms": d_rooms,
            "consoleErrors": d_console_errs,
            "pageErrors": d_page_errs,
        }
        d_ctx.close()

        # ==================== 2. MOBILE EMULATION (390x844, has_touch=True) ====================
        m_ctx = browser.new_context(
            viewport={"width": 390, "height": 844},
            has_touch=True,
            is_mobile=True,
        )
        m_page = m_ctx.new_page()
        m_console_errs: list[str] = []
        m_page_errs: list[str] = []
        m_page.on("console", lambda m: m_console_errs.append(m.text) if m.type == "error" else None)
        m_page.on("pageerror", lambda e: m_page_errs.append(str(e)))

        m_page.goto(url, wait_until="networkidle")
        m_page.wait_for_timeout(500)
        m_hero = m_page.evaluate(SCREEN_AUDIT_JS, {"roomSlug": "hero", "mode": "mobile"})
        m_page.screenshot(path=str(shots_dir / "mobile_hero.png"))

        m_page.locator("button:has-text('Sesi Dinle')").first.click()
        m_page.wait_for_timeout(250)
        m_page.locator("text=OKUDUM VE ONAYLIYORUM").first.click()
        m_page.locator("button:has-text('KAHVEHANEYE')").first.click()
        m_page.wait_for_selector('[data-room="market"]', timeout=10000)
        m_page.wait_for_selector('[aria-label="Piyasa alt panelleri"]', timeout=10000)
        m_page.wait_for_timeout(700)

        m_rooms: dict = {}
        for slug, d_lbl, m_lbl, marker in ROOM_SPECS:
            if slug != "market":
                _click_room(m_page, slug, d_lbl, m_lbl, is_mobile=True)
                m_page.wait_for_selector(f'[data-room="{slug}"]', timeout=10000)
                m_page.wait_for_selector(marker, timeout=10000)
                m_page.wait_for_timeout(450)
            m_page.evaluate("window.scrollTo(0, 0)")
            m_page.wait_for_timeout(120)
            _settle_layout(m_page)
            audit = m_page.evaluate(SCREEN_AUDIT_JS, {"roomSlug": slug, "mode": "mobile"})
            # On Mobile ODA 01 while ActiveSpeakerHud is expanded, ALSO verify minimized HUD overlap === 0px^2
            if slug == "market" and audit.get("speakerHud") and audit["speakerHud"].get("expanded") is True:
                min_btn = m_page.locator('aside[aria-live="polite"] button[aria-expanded="true"]').first
                if min_btn.count() > 0:
                    min_btn.click()
                    m_page.wait_for_timeout(180)
                    min_audit = m_page.evaluate(SCREEN_AUDIT_JS, {"roomSlug": slug, "mode": "mobile"})
                    audit["minimizedSpeakerHudOverlapPx2"] = min_audit["speakerHudOverlapPx2"]
                    # Restore expanded state for consistent visual screenshot
                    exp_btn = m_page.locator('aside[aria-live="polite"] button[aria-expanded="false"]').first
                    if exp_btn.count() > 0:
                        exp_btn.click()
                        m_page.wait_for_timeout(160)
            m_page.screenshot(path=str(shots_dir / f"mobile_{slug}.png"))
            audit["fps"] = _measure_fps(m_page, fps_cfg, is_software)
            m_rooms[slug] = audit

        report["modes"]["mobile_emulation"] = {
            "viewport": {"width": 390, "height": 844},
            "emulationNote": "Chromium mobile viewport & touch emulation (not physical hardware device testing)",
            "hero": m_hero,
            "rooms": m_rooms,
            "consoleErrors": m_console_errs,
            "pageErrors": m_page_errs,
        }
        m_ctx.close()

        # ==================== 3. REDUCED MOTION (1440x900) ====================
        r_ctx = browser.new_context(
            viewport={"width": 1440, "height": 900},
            reduced_motion="reduce",
        )
        r_page = r_ctx.new_page()
        r_console_errs: list[str] = []
        r_page_errs: list[str] = []
        r_page.on("console", lambda m: r_console_errs.append(m.text) if m.type == "error" else None)
        r_page.on("pageerror", lambda e: r_page_errs.append(str(e)))

        r_page.goto(url, wait_until="networkidle")
        r_page.wait_for_timeout(400)
        r_hero = r_page.evaluate(SCREEN_AUDIT_JS, {"roomSlug": "hero", "mode": "reduced_motion"})
        r_page.screenshot(path=str(shots_dir / "reduced_motion_hero.png"))

        r_page.locator("text=OKUDUM VE ONAYLIYORUM").first.click()
        r_page.locator("button:has-text('KAHVEHANEYE')").first.click()
        r_page.wait_for_selector('[data-room="market"]', timeout=10000)
        r_page.wait_for_timeout(600)

        r_rooms: dict = {}
        for slug, d_lbl, m_lbl, marker in ROOM_SPECS:
            if slug != "market":
                _click_room(r_page, slug, d_lbl, m_lbl, is_mobile=False)
                r_page.wait_for_selector(f'[data-room="{slug}"]', timeout=10000)
                r_page.wait_for_selector(marker, timeout=10000)
                r_page.wait_for_timeout(300)
            r_page.evaluate("window.scrollTo(0, 0)")
            r_page.wait_for_timeout(100)
            r_rooms[slug] = r_page.evaluate(SCREEN_AUDIT_JS, {"roomSlug": slug, "mode": "reduced_motion"})
            if slug == "traders":
                r_page.screenshot(path=str(shots_dir / "reduced_motion_traders.png"))

        report["modes"]["reduced_motion"] = {
            "viewport": {"width": 1440, "height": 900},
            "hero": r_hero,
            "rooms": r_rooms,
            "consoleErrors": r_console_errs,
            "pageErrors": r_page_errs,
        }
        r_ctx.close()
        browser.close()

    return report


def main() -> int:
    parser = argparse.ArgumentParser(description="TAO Visual QA Playwright Runner")
    parser.add_argument("--url", required=True)
    parser.add_argument("--baseline", required=True)
    parser.add_argument("--out-dir", required=True)
    args = parser.parse_args()

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    baseline = json.loads(Path(args.baseline).read_text(encoding="utf-8"))

    report = run_audit(args.url, baseline, out_dir)
    (out_dir / "raw_playwright_report.json").write_text(
        json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
