#!/usr/bin/env node
/**
 * TODO-VIS-024 — Unified Automated Visual, Layout, Overlap & Performance QA Gate.
 *
 * Orchestrates against the real built `dist/` via `vite preview` (zero extra npm deps):
 *  1. Reuses `scripts/check_bundle_budget.mjs` for the 72.00 kB main JS gzip cap.
 *  2. Measures exact HeroGate initial JS transfer (raw + Node zlib level-6 gzip) & forbidden chunks.
 *  3. Executes `scripts/visual_audit_runner.py` across 5 rooms × Desktop (1440x900),
 *     Mobile Emulation (390x844), and `prefers-reduced-motion: reduce`.
 *  4. Evaluates every hard regression gate against committed `docs/qa/visual_baseline.json`
 *     (baseline is NEVER auto-mutated) and saves JSON reports + screenshots as artifacts.
 *  5. Exits non-zero on ANY gate violation so CI blocks deployment cleanly.
 */

import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import zlib from "node:zlib";
import { spawn, spawnSync } from "node:child_process";

const ROOT = process.cwd();
const DIST_DIR = path.join(ROOT, "dist");
const DIST_ASSETS = path.join(DIST_DIR, "assets");
const BASELINE_PATH = path.join(ROOT, "docs", "qa", "visual_baseline.json");

function parseArgs(argv) {
  let outDir = path.join(ROOT, ".cache", "qa-artifacts");
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--out-dir" && argv[i + 1]) {
      outDir = path.resolve(argv[i + 1]);
      i += 1;
    }
  }
  return { outDir };
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 4195;
      srv.close(() => resolve(port));
    });
  });
}

function waitForHttp200(url, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    function attempt() {
      const req = http.get(url, (res) => {
        res.resume();
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 400) {
          resolve();
          return;
        }
        retry();
      });
      req.on("error", retry);
      req.setTimeout(1500, () => {
        req.destroy();
        retry();
      });
    }
    function retry() {
      if (Date.now() >= deadline) {
        reject(new Error(`Timed out waiting for ${url}`));
        return;
      }
      setTimeout(attempt, 200);
    }
    attempt();
  });
}

function measureJsFiles(fileNames) {
  let totalRawBytes = 0;
  let totalGzipBytes = 0;
  const files = {};
  for (const name of fileNames) {
    const fp = path.join(DIST_ASSETS, name);
    if (!fs.existsSync(fp)) continue;
    const raw = fs.readFileSync(fp);
    const gz = zlib.gzipSync(raw);
    totalRawBytes += raw.length;
    totalGzipBytes += gz.length;
    files[name] = {
      rawBytes: raw.length,
      gzipBytes: gz.length,
      gzipKB: Number((gz.length / 1000).toFixed(2)),
    };
  }
  return {
    chunkCount: Object.keys(files).length,
    totalRawBytes,
    totalGzipBytes,
    totalRawKB: Number((totalRawBytes / 1000).toFixed(2)),
    totalGzipKB: Number((totalGzipBytes / 1000).toFixed(2)),
    files,
  };
}

async function main() {
  const { outDir } = parseArgs(process.argv.slice(2));
  fs.mkdirSync(outDir, { recursive: true });

  if (!fs.existsSync(DIST_ASSETS)) {
    console.error(`[QA] FAIL: dist/assets not found at ${DIST_ASSETS}. Run \`npm run build\` first.`);
    process.exit(1);
  }
  if (!fs.existsSync(BASELINE_PATH)) {
    console.error(`[QA] FAIL: committed baseline not found at ${BASELINE_PATH}`);
    process.exit(1);
  }

  const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, "utf8"));

  // 1. Reuse existing 72.00 kB main entry JS budget script (zero duplication)
  const budgetRes = spawnSync(process.execPath, [path.join(ROOT, "scripts", "check_bundle_budget.mjs")], {
    cwd: ROOT,
    encoding: "utf8",
  });
  process.stdout.write(budgetRes.stdout || "");
  process.stderr.write(budgetRes.stderr || "");
  if (budgetRes.status !== 0) {
    console.error("[QA] FAIL: Main JS gzip budget check failed.");
    process.exit(1);
  }

  // 2. Start isolated local vite preview serving built dist/ directly via node (no npx grandchild hang)
  const port = await getFreePort();
  const previewUrl = `http://127.0.0.1:${port}/`;
  const viteBin = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");
  const preview = spawn(
    process.execPath,
    [viteBin, "preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort"],
    { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], detached: true }
  );

  let previewLogs = "";
  preview.stdout.on("data", (d) => { previewLogs += d.toString(); });
  preview.stderr.on("data", (d) => { previewLogs += d.toString(); });

  const stopPreview = () => {
    try {
      if (preview.pid) process.kill(-preview.pid, "SIGTERM");
    } catch {
      try { preview.kill("SIGTERM"); } catch { /* already exited */ }
    }
    try { preview.stdout?.destroy(); } catch { /* ignore */ }
    try { preview.stderr?.destroy(); } catch { /* ignore */ }
    preview.unref();
  };

  try {
    await waitForHttp200(previewUrl, 20_000);

    // 3. Run real Chromium Playwright audit across 5 rooms x Desktop / Mobile Emulation / Reduced Motion
    const pyBin = process.env.PYTHON_BIN || "python3";
    const runRes = spawnSync(
      pyBin,
      [
        path.join(ROOT, "scripts", "visual_audit_runner.py"),
        "--url",
        previewUrl,
        "--baseline",
        BASELINE_PATH,
        "--out-dir",
        outDir,
      ],
      {
        cwd: ROOT,
        env: { ...process.env, TAO_REQUIRE_RUNTIME_TESTS: "1" },
        stdio: "inherit",
        timeout: 240_000,
      }
    );

    if (runRes.status !== 0) {
      console.error(`[QA] FAIL: visual_audit_runner.py exited with code ${runRes.status}`);
      process.exit(runRes.status || 1);
    }

    const rawReportPath = path.join(outDir, "raw_playwright_report.json");
    const pw = JSON.parse(fs.readFileSync(rawReportPath, "utf8"));

    // 4. Evaluate ALL visual, layout, overlap, reduced-motion & performance gates
    const failures = [];
    const warnings = [];

    // 4a. Bundle & Initial HeroGate JS Transfer Gate
    const mainChunkFiles = fs
      .readdirSync(DIST_ASSETS)
      .filter((f) => /^index-[^.]+\.js$/.test(f))
      .sort();
    const mainMetrics = measureJsFiles(mainChunkFiles);
    const heroTransfer = measureJsFiles(pw.heroInitialJsFiles || []);

    const bBudgets = baseline.bundleBudgets;
    if (mainMetrics.totalGzipBytes > bBudgets.mainIndexJsGzipMaxBytes) {
      failures.push(
        `Main index JS gzip ${mainMetrics.totalGzipBytes} B > ${bBudgets.mainIndexJsGzipMaxBytes} B`
      );
    }
    if (heroTransfer.chunkCount === 0) {
      failures.push("HeroGate initial JS transfer captured 0 chunks (unexpected network capture failure)");
    }
    if (heroTransfer.totalRawBytes > bBudgets.heroInitialJsRawMaxBytes) {
      failures.push(
        `HeroGate initial JS raw ${heroTransfer.totalRawKB} kB > ${bBudgets.heroInitialJsRawMaxBytes / 1000} kB`
      );
    }
    if (heroTransfer.totalGzipBytes > bBudgets.heroInitialJsGzipMaxBytes) {
      failures.push(
        `HeroGate initial JS gzip ${heroTransfer.totalGzipKB} kB > ${bBudgets.heroInitialJsGzipMaxBytes / 1000} kB`
      );
    }
    for (const fileName of pw.heroInitialJsFiles || []) {
      for (const forbidden of bBudgets.heroForbiddenChunkPrefixes || []) {
        if (fileName.startsWith(forbidden)) {
          failures.push(`Forbidden lazy chunk leaked into HeroGate initial load: ${fileName}`);
        }
      }
    }

    // 4b. Console errors, page errors, broken images, overflowX across ALL 3 modes
    const lBudgets = baseline.layoutBudgets;
    for (const [modeName, modeData] of Object.entries(pw.modes)) {
      if ((modeData.consoleErrors || []).length > lBudgets.maxConsoleErrors) {
        failures.push(`${modeName}: console errors (${modeData.consoleErrors.length}): ${modeData.consoleErrors.join(" | ")}`);
      }
      if ((modeData.pageErrors || []).length > lBudgets.maxPageErrors) {
        failures.push(`${modeName}: page errors (${modeData.pageErrors.length}): ${modeData.pageErrors.join(" | ")}`);
      }
      const screens = [["hero", modeData.hero], ...Object.entries(modeData.rooms)];
      for (const [slug, s] of screens) {
        if ((s.brokenImages || []).length > lBudgets.maxBrokenImages) {
          failures.push(`${modeName}/${slug}: broken images: ${s.brokenImages.join(", ")}`);
        }
        if (s.overflowX) {
          failures.push(`${modeName}/${slug}: horizontal overflow detected (scrollW=${s.scrollW} > clientW=${s.clientW})`);
        }
      }
    }

    // 4c. Desktop 1440x900 layout, overlap & visibility gates
    const desktop = pw.modes.desktop;
    if (desktop.hero.scrollH > lBudgets.heroDesktopMaxScrollHeightPx) {
      failures.push(
        `desktop/hero: scrollH=${desktop.hero.scrollH}px > ${lBudgets.heroDesktopMaxScrollHeightPx}px`
      );
    }
    if (!desktop.hero.criticalChecks.ctaVisible || !desktop.hero.criticalChecks.efeVisible) {
      failures.push(`desktop/hero: critical CTA or Efe Banner missing/invisible`);
    }
    if (desktop.rooms.debts.scrollH > lBudgets.oda04DesktopMaxScrollHeightPx) {
      failures.push(
        `desktop/debts: scrollH=${desktop.rooms.debts.scrollH}px > ${lBudgets.oda04DesktopMaxScrollHeightPx}px`
      );
    }
    if (!desktop.rooms.market.primaryCanvas || desktop.rooms.market.primaryCanvas.visPct < 100) {
      failures.push(`desktop/market: primary candlestick canvas not 100% visible`);
    }
    if ((desktop.rooms.traders.criticalChecks.kahvehaneCanvasCount || 0) < 1) {
      failures.push(`desktop/traders: 2.5D Kahvehane canvas missing/invisible`);
    }
    if ((desktop.rooms.fitil.criticalChecks.fuseCanvasCount || 0) < 1 || !desktop.rooms.fitil.criticalChecks.upBtnVisible) {
      failures.push(`desktop/fitil: FitilFuseCanvas or YUKARI button missing/invisible`);
    }
    if (!desktop.rooms.debts.criticalChecks.vaultDrawersVisible) {
      failures.push(`desktop/debts: vault drawer tabs missing/invisible`);
    }
    if (!desktop.rooms.replay.criticalChecks.replayDeskVisible || !desktop.rooms.replay.criticalChecks.replayPlayVisible) {
      failures.push(`desktop/replay: replay desk or play control missing/invisible`);
    }
    for (const [slug, s] of Object.entries(desktop.rooms)) {
      if (s.structuralOverlapPx2 > lBudgets.maxDesktopCriticalOverlapPx2) {
        failures.push(`desktop/${slug}: structural nav overlap ${s.structuralOverlapPx2}px^2 > 0`);
      }
      if (s.speakerHudOverlapPx2 > lBudgets.maxDesktopCriticalOverlapPx2) {
        failures.push(`desktop/${slug}: ActiveSpeakerHud critical overlap ${s.speakerHudOverlapPx2}px^2 > 0`);
      }
    }

    // 4d. Mobile Emulation 390x844 layout, overlap & visibility gates
    const mobile = pw.modes.mobile_emulation;
    const mOda01Vis = mobile.rooms.market.primaryCanvas ? mobile.rooms.market.primaryCanvas.visPct : 0;
    if (mOda01Vis < lBudgets.oda01MobileMinChartVisiblePct) {
      failures.push(
        `mobile_emulation/market: chart visibility ${mOda01Vis}% < ${lBudgets.oda01MobileMinChartVisiblePct}%`
      );
    }
    if ((mobile.rooms.traders.criticalChecks.kahvehaneCanvasCount || 0) < 1) {
      failures.push(`mobile_emulation/traders: 2.5D Kahvehane canvas missing/invisible`);
    }
    if ((mobile.rooms.fitil.criticalChecks.fuseCanvasCount || 0) < 1 || !mobile.rooms.fitil.criticalChecks.upBtnVisible) {
      failures.push(`mobile_emulation/fitil: FitilFuseCanvas or YUKARI button missing/invisible`);
    }
    const mobileOda01Exception = lBudgets.knownBaselineExceptions.mobileOda01ActiveSpeakerHudEdgeOverlapPx2;
    const mobileOda01ExpandedCap = mobileOda01Exception.expandedMaxAllowedPx2;
    const mobileOda01MinimizedCap = mobileOda01Exception.minimizedMaxAllowedPx2;

    for (const [slug, s] of Object.entries(mobile.rooms)) {
      if (s.structuralOverlapPx2 > lBudgets.maxMobileStructuralOverlapPx2) {
        failures.push(`mobile_emulation/${slug}: structural header/bottomNav overlap ${s.structuralOverlapPx2}px^2 > 0`);
      }
      if (slug === "market") {
        const minOverlap = s.minimizedSpeakerHudOverlapPx2 ?? 0;
        if (s.speakerHudOverlapPx2 > mobileOda01ExpandedCap) {
          failures.push(
            `mobile_emulation/market: expanded ActiveSpeakerHud overlap ${s.speakerHudOverlapPx2}px^2 exceeded baseline cap ${mobileOda01ExpandedCap}px^2`
          );
        }
        if (minOverlap > mobileOda01MinimizedCap) {
          failures.push(
            `mobile_emulation/market: minimized ActiveSpeakerHud overlap ${minOverlap}px^2 exceeded baseline cap ${mobileOda01MinimizedCap}px^2`
          );
        }
        if (s.speakerHudOverlapPx2 > 0 || minOverlap > 0) {
          warnings.push(
            `Known baseline finding: mobile_emulation/market ActiveSpeakerHud touches bottom 2px of chart (expanded=${s.speakerHudOverlapPx2}px^2 <= ${mobileOda01ExpandedCap}, minimized=${minOverlap}px^2 <= ${mobileOda01MinimizedCap}; target=0px^2).`
          );
        }
      } else if (s.speakerHudOverlapPx2 > 0) {
        failures.push(`mobile_emulation/${slug}: ActiveSpeakerHud overlap ${s.speakerHudOverlapPx2}px^2 > 0`);
      }
    }

    // 4e. Reduced-Motion verification
    const rm = pw.modes.reduced_motion;
    for (const [slug, s] of Object.entries(rm.rooms)) {
      if (s.fixedAmbientCanvases !== 0) {
        failures.push(`reduced_motion/${slug}: expected 0 RoomAmbientCanvas, found ${s.fixedAmbientCanvases}`);
      }
      if (s.runningInfiniteShakeOrShimmer > 0) {
        failures.push(`reduced_motion/${slug}: found ${s.runningInfiniteShakeOrShimmer} running shake/shimmer animations`);
      }
    }

    // 4f. Room Transition Latency Gate
    const pBudgets = baseline.performanceBudgets;
    for (const [slug, ms] of Object.entries(pw.roomTransitionsMs.cold || {})) {
      if (ms > pBudgets.roomTransitionColdMaxMs) {
        failures.push(`roomTransition/cold/${slug}: ${ms}ms > ${pBudgets.roomTransitionColdMaxMs}ms`);
      }
    }
    for (const [slug, ms] of Object.entries(pw.roomTransitionsMs.warm || {})) {
      if (ms > pBudgets.roomTransitionWarmMaxMs) {
        failures.push(`roomTransition/warm/${slug}: ${ms}ms > ${pBudgets.roomTransitionWarmMaxMs}ms`);
      }
    }

    // 4g. FPS Regression Gate (honestly distinguishes GPU vs headless CPU SwiftShader)
    const isSoftware = Boolean(pw.renderer && pw.renderer.isSoftware);
    const heavyRooms = new Set(pBudgets.heavyCanvasDesktopRooms || []);
    const fpsSummary = { desktop: {}, mobile_emulation: {} };

    for (const [slug, s] of Object.entries(desktop.rooms)) {
      const med = s.fps.median;
      const hwTarget = pBudgets.hardwareTargets.desktopMinFps;
      const floor = isSoftware
        ? (heavyRooms.has(slug)
            ? pBudgets.softwareRendererCiFloors.desktopHeavyCanvasRoomsMinFps
            : pBudgets.softwareRendererCiFloors.desktopLightRoomsMinFps)
        : hwTarget;

      fpsSummary.desktop[slug] = {
        medianFps: med,
        samples: s.fps.samples,
        hardwareTargetFps: hwTarget,
        meetsHardwareTarget: med >= hwTarget,
        enforcedFloorFps: floor,
        passedGate: med >= floor,
      };
      if (med < floor) {
        failures.push(
          `FPS/desktop/${slug}: median ${med} FPS < enforced floor ${floor} FPS (samples=${JSON.stringify(s.fps.samples)}, software=${isSoftware})`
        );
      } else if (isSoftware && med < hwTarget) {
        warnings.push(
          `SwiftShader headless CPU note: desktop/${slug} median ${med} FPS (below ${hwTarget} FPS hardware target; above ${floor} FPS CI software floor).`
        );
      }
    }

    for (const [slug, s] of Object.entries(mobile.rooms)) {
      const med = s.fps.median;
      const target = pBudgets.hardwareTargets.mobileEmulationMinFps;
      fpsSummary.mobile_emulation[slug] = {
        medianFps: med,
        samples: s.fps.samples,
        targetFps: target,
        passedGate: med >= target,
      };
      if (med < target) {
        failures.push(
          `FPS/mobile_emulation/${slug}: median ${med} FPS < ${target} FPS (samples=${JSON.stringify(s.fps.samples)})`
        );
      }
    }

    // 5. Produce baseline diff & consolidated QA report artifacts
    const baseBundle = baseline.bundleBudgets.baselineMeasured;
    const qaReport = {
      status: failures.length === 0 ? "PASS" : "FAIL",
      timestamp: new Date().toISOString(),
      baselineCommit: baseline.baselineCommit,
      renderer: pw.renderer,
      bundle: {
        mainIndex: mainMetrics,
        heroInitialJsTransfer: heroTransfer,
        deltaVsBaseline: {
          mainIndexGzipBytes: mainMetrics.totalGzipBytes - baseBundle.mainIndexJsGzipBytes,
          heroInitialJsRawBytes: heroTransfer.totalRawBytes - baseBundle.heroInitialJsRawBytes,
          heroInitialJsGzipBytes: heroTransfer.totalGzipBytes - baseBundle.heroInitialJsGzipBytes,
        },
      },
      roomTransitionsMs: pw.roomTransitionsMs,
      fpsSummary,
      layoutSummary: {
        desktopHeroScrollH: desktop.hero.scrollH,
        desktopOda04ScrollH: desktop.rooms.debts.scrollH,
        mobileOda01ChartVisiblePct: mOda01Vis,
        desktopRoomScrollH: Object.fromEntries(Object.entries(desktop.rooms).map(([k, v]) => [k, v.scrollH])),
        mobileRoomScrollH: Object.fromEntries(Object.entries(mobile.rooms).map(([k, v]) => [k, v.scrollH])),
        reducedMotionAmbientCanvases: Object.fromEntries(
          Object.entries(rm.rooms).map(([k, v]) => [k, v.fixedAmbientCanvases])
        ),
        desktopOverlapsPx2: Object.fromEntries(
          Object.entries(desktop.rooms).map(([k, v]) => [
            k,
            { structural: v.structuralOverlapPx2, speakerHud: v.speakerHudOverlapPx2, speakerHudActive: Boolean(v.speakerHud) },
          ])
        ),
        mobileOverlapsPx2: Object.fromEntries(
          Object.entries(mobile.rooms).map(([k, v]) => [
            k,
            {
              structural: v.structuralOverlapPx2,
              speakerHudExpanded: v.speakerHudOverlapPx2,
              speakerHudMinimized: v.minimizedSpeakerHudOverlapPx2 ?? 0,
              speakerHudActive: Boolean(v.speakerHud),
            },
          ])
        ),
      },
      warnings,
      failures,
    };

    fs.writeFileSync(path.join(outDir, "qa_report.json"), JSON.stringify(qaReport, null, 2));

    const basePerf = baseline.performanceBudgets.baselineMeasured;
    const baseLayout = baseline.layoutBudgets.baselineMeasured;
    const baselineDiff = {
      baselineCommit: baseline.baselineCommit,
      comparedAt: qaReport.timestamp,
      status: qaReport.status,
      bundleDeltaBytes: qaReport.bundle.deltaVsBaseline,
      desktopHeroHeightDeltaPx: desktop.hero.scrollH - baseLayout.heroDesktopScrollHeightPx,
      desktopOda04HeightDeltaPx: desktop.rooms.debts.scrollH - baseLayout.desktopRoomScrollHeightPx.debts,
      desktopMedianFpsDelta: Object.fromEntries(
        Object.entries(fpsSummary.desktop).map(([k, v]) => [
          k,
          Number((v.medianFps - (basePerf.desktopMedianFps[k] || 0)).toFixed(1)),
        ])
      ),
      mobileEmulationMedianFpsDelta: Object.fromEntries(
        Object.entries(fpsSummary.mobile_emulation).map(([k, v]) => [
          k,
          Number((v.medianFps - (basePerf.mobileEmulationMedianFps[k] || 0)).toFixed(1)),
        ])
      ),
    };
    fs.writeFileSync(path.join(outDir, "qa_baseline_diff.json"), JSON.stringify(baselineDiff, null, 2));

    console.log("\n================ TAO VISUAL QA GATE SUMMARY ================");
    console.log(`Status:              ${qaReport.status}`);
    console.log(`Renderer:            ${pw.renderer.renderer} (cores=${pw.renderer.hardwareConcurrency}, software=${isSoftware})`);
    console.log(`Main JS gzip:        ${mainMetrics.totalGzipKB} kB / 72.00 kB (delta ${qaReport.bundle.deltaVsBaseline.mainIndexGzipBytes} B)`);
    console.log(`Hero Initial JS:     raw=${heroTransfer.totalRawKB} kB, gzip=${heroTransfer.totalGzipKB} kB (${heroTransfer.chunkCount} chunks)`);
    console.log(`Hero Desktop H:      ${desktop.hero.scrollH}px / ${lBudgets.heroDesktopMaxScrollHeightPx}px max`);
    console.log(`ODA 04 Desktop H:    ${desktop.rooms.debts.scrollH}px / ${lBudgets.oda04DesktopMaxScrollHeightPx}px max`);
    console.log(`ODA 01 Mobile Chart: ${mOda01Vis}% visible`);
    console.log(`Desktop Median FPS:  ${Object.entries(fpsSummary.desktop).map(([k, v]) => `${k}=${v.medianFps}`).join(", ")}`);
    console.log(`Mobile Emul. FPS:    ${Object.entries(fpsSummary.mobile_emulation).map(([k, v]) => `${k}=${v.medianFps}`).join(", ")}`);
    console.log(`Room Warm Trans(ms): ${Object.entries(pw.roomTransitionsMs.warm).map(([k, v]) => `${k}=${v}`).join(", ")}`);
    console.log(`Artifacts Dir:       ${outDir}`);
    for (const w of warnings) console.log(`[QA WARN] ${w}`);
    for (const f of failures) console.error(`[QA FAIL] ${f}`);
    console.log("============================================================\n");

    stopPreview();
    process.exit(failures.length > 0 ? 1 : 0);
  } catch (err) {
    console.error("[QA] FAIL:", err);
    if (previewLogs) console.error("[QA] vite preview logs:\n", previewLogs);
    stopPreview();
    process.exit(1);
  } finally {
    stopPreview();
  }
}

main();
