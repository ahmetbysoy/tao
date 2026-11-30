#!/usr/bin/env node
/**
 * CI & Local Main Entry JS Bundle Gzip Budget Gate.
 * Uses Vite's exact decimal kB measurement (bytes / 1000) with Node zlib's default compression level (level 6)
 * and exits non-zero whenever dist/assets/index-*.js exceeds the 72.00 kB budget.
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const MAX_MAIN_JS_GZIP_BYTES = 72_000; // 72.00 kB Vite decimal gzip cap

const distDir = path.resolve(process.argv[2] || path.join(process.cwd(), "dist", "assets"));
if (!fs.existsSync(distDir)) {
  console.error(`[BUDGET] FAIL: build assets directory not found: ${distDir}`);
  process.exit(1);
}

const mainChunks = fs
  .readdirSync(distDir)
  .filter((name) => /^index-[^.]+\.js$/.test(name))
  .sort();

if (mainChunks.length === 0) {
  console.error(`[BUDGET] FAIL: no main entry JS chunk (index-*.js) found in ${distDir}`);
  process.exit(1);
}

let failed = false;
for (const file of mainChunks) {
  const fullPath = path.join(distDir, file);
  const raw = fs.readFileSync(fullPath);
  // Match Vite's exact default zlib level-6 decimal kB gzip metric (bytes / 1000)
  const gz = zlib.gzipSync(raw);
  const rawKb = (raw.length / 1000).toFixed(2);
  const gzKb = (gz.length / 1000).toFixed(2);
  const capKb = (MAX_MAIN_JS_GZIP_BYTES / 1000).toFixed(2);

  if (gz.length > MAX_MAIN_JS_GZIP_BYTES) {
    console.error(
      `[BUDGET] FAIL: ${file} gzip ${gzKb} kB (${gz.length} B) exceeds ${capKb} kB (${MAX_MAIN_JS_GZIP_BYTES} B) cap (raw ${rawKb} kB)`
    );
    failed = true;
  } else {
    console.log(
      `[BUDGET] PASS: ${file} raw=${rawKb} kB, gzip=${gzKb} kB / ${capKb} kB max (${gz.length} B)`
    );
  }
}

if (failed) {
  process.exit(1);
}
