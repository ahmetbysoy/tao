#!/usr/bin/env node
/**
 * D5.2 — Ölü kod / erişilebilirlik analizi (SALT OKUR, HİÇBİR ŞEY SİLMEZ).
 *
 * Neden: inceleme raporu `kahvehaneZonePulse.ts` için "erişilemez, sil" dedi ve
 * yanıldı (dosya `YeraltiKahvehaneMap.tsx` üzerinden canlıda kullanılıyor).
 * Bu betik, "ölü kod" iddiasını silmeden ÖNCE ölçer:
 *
 *   1. `src/frontend` altındaki her dosya için import grafiği kurar,
 *   2. giriş noktalarından (src/main.tsx) erişimi işaretler,
 *   3. erişilemeyen dosyaları ve hiç import edilmeyen export'ları raporlar.
 *
 * Çıktı JSON + insan okur özet. `--fail-on-dead` verilmedikçe çıkış kodu 0'dır:
 * bu bir RAPOR aracıdır, build kapısı değil.
 *
 * Bağımlılık yok (yalnız node:fs / node:path).
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const FRONTEND = path.join(ROOT, "src", "frontend");
// Gerçek giriş noktası index.html'den geliyor: /src/frontend/main.tsx
const ENTRIES = [
  path.join(FRONTEND, "main.tsx"),
  path.join(FRONTEND, "App.tsx"), // testler/SSR için doğrudan import edilebiliyor
];
const EXTS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".css"];

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (EXTS.includes(path.extname(entry.name))) out.push(full);
  }
  return out;
}

const stripComments = (src) =>
  src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/[^\n]*/g, "$1");

/** `from "..."`, `import("...")`, `require("...")`, `import "..."` */
function importsOf(file) {
  const src = stripComments(fs.readFileSync(file, "utf8"));
  const found = new Set();
  const patterns = [
    /\bfrom\s+["']([^"']+)["']/g,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\bimport\s+["']([^"']+)["']/g,
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(src)) !== null) found.add(m[1]);
  }
  return { specifiers: [...found], src };
}

function resolveSpecifier(fromFile, spec) {
  if (!spec.startsWith(".")) return null; // paket importu
  let base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [
    base,
    ...EXTS.map((e) => base + e),
    ...EXTS.map((e) => path.join(base, "index" + e)),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return null;
}

/** Dosya gövdesinden export isimlerini çıkar (kaba ama deterministik). */
function exportedNames(file) {
  const src = stripComments(fs.readFileSync(file, "utf8"));
  const names = new Set();
  const push = (name) => {
    if (name && name !== "default") names.add(name.trim());
  };
  let m;
  const namedFn = /\bexport\s+(?:async\s+)?(?:function|class|const|let|var|type|interface|enum)\s+([A-Za-z_$][\w$]*)/g;
  while ((m = namedFn.exec(src)) !== null) push(m[1]);
  const declList = /\bexport\s*(?:type\s*)?\{([^}]+)\}/g;
  while ((m = declList.exec(src)) !== null) {
    for (const part of m[1].split(",")) push(part.split(/\s+as\s+/).pop());
  }
  return [...names];
}

// ---------------------------------------------------------------------------

const files = walk(FRONTEND);
const graph = new Map();
for (const file of files) {
  const { specifiers, src } = importsOf(file);
  const deps = [];
  for (const spec of specifiers) {
    const resolved = resolveSpecifier(file, spec);
    if (resolved) deps.push(resolved);
  }
  graph.set(file, { deps, src });
}

// Giriş noktalarından erişilebilirlik (BFS)
const reachable = new Set();
const queue = [...ENTRIES.filter((e) => fs.existsSync(e))];
for (const entry of queue) {
  const entryDeps = graph.get(entry)?.deps ?? importsOf(entry).specifiers
    .map((s) => resolveSpecifier(entry, s))
    .filter(Boolean);
  graph.set(entry, { deps: entryDeps, src: graph.get(entry)?.src ?? "" });
}
while (queue.length) {
  const file = queue.shift();
  const resolved = path.resolve(file);
  if (reachable.has(resolved)) continue;
  reachable.add(resolved);
  for (const dep of graph.get(file)?.deps ?? []) {
    if (!reachable.has(dep)) queue.push(dep);
  }
}

const deadFiles = files
  .filter((f) => !reachable.has(path.resolve(f)))
  .map((f) => ({
    file: path.relative(ROOT, f),
    bytes: fs.statSync(f).size,
    importedBy: files.filter((other) => (graph.get(other)?.deps ?? []).includes(f)).map((o) => path.relative(ROOT, o)),
  }));

// Hiçbir yerde adı geçmeyen export'lar (dosya canlı olsa bile)
const allSources = files.map((f) => graph.get(f)?.src ?? "");
const unusedExports = [];
for (const file of files) {
  if (!reachable.has(path.resolve(file))) continue;
  for (const name of exportedNames(file)) {
    const used = allSources.some((src, i) => {
      if (files[i] === file) return false; // kendi tanımı sayılmaz
      return new RegExp(`\\b${name.replace(/[$]/g, "\\$")}\\b`).test(src);
    });
    if (!used) {
      unusedExports.push({ file: path.relative(ROOT, file), export: name });
    }
  }
}

const report = {
  generated_at: new Date().toISOString(),
  scanned_files: files.length,
  entries: ENTRIES.filter((e) => fs.existsSync(e)).map((e) => path.relative(ROOT, e)),
  reachable_files: reachable.size,
  dead_files: deadFiles,
  unused_exports: unusedExports,
};

const outDir = path.join(ROOT, "docs", "qa");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "dead_code_report.json"), JSON.stringify(report, null, 2) + "\n");

console.log(`[ÖLÜ KOD] taranan dosya: ${files.length}, erişilebilir: ${reachable.size}`);
if (deadFiles.length === 0) {
  console.log("[ÖLÜ KOD] erişilemeyen dosya YOK");
} else {
  console.log(`[ÖLÜ KOD] erişilemeyen ${deadFiles.length} dosya:`);
  for (const d of deadFiles) {
    console.log(`   • ${d.file} (${d.bytes} B) — import eden: ${d.importedBy.join(", ") || "yok"}`);
  }
}
if (unusedExports.length === 0) {
  console.log("[DIŞA AKTARIM] hiç kullanılmayan export YOK");
} else {
  console.log(`[DIŞA AKTARIM] ${unusedExports.length} kullanılmayan export (silme adayı DEĞİL, önce incele):`);
  for (const u of unusedExports.slice(0, 40)) console.log(`   • ${u.file} → ${u.export}`);
  if (unusedExports.length > 40) console.log(`   … +${unusedExports.length - 40} tane daha`);
}
console.log(`[RAPOR] docs/qa/dead_code_report.json`);

if (process.argv.includes("--fail-on-dead") && deadFiles.length > 0) process.exit(1);
