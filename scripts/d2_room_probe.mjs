import ts from "typescript";
import fs from "node:fs";

const file = "/home/user/tao/src/frontend/App.tsx";
const cfgPath = "/home/user/tao/tsconfig.json";
const cfg = ts.parseJsonConfigFileContent(
  ts.readConfigFile(cfgPath, ts.sys.readFile).config, ts.sys, "/home/user/tao");
const program = ts.createProgram([file], cfg.options);
const checker = program.getTypeChecker();
const sf = program.getSourceFile(file);
const text = sf.getText();
const startLine = Number(process.argv[2]);
const endLine = Number(process.argv[3]);
const start = sf.getPositionOfLineAndCharacter(startLine - 1, 0);
const end = sf.getPositionOfLineAndCharacter(endLine - 1, 0) + 200;

const found = new Map();
function visit(node) {
  if (ts.isIdentifier(node) && node.getStart() >= start && node.getStart() < end) {
    const parent = node.parent;
    // skip property names in JSX attributes / member access names
    if (parent && ts.isJsxAttribute(parent) && parent.name === node) return;
    if (parent && ts.isPropertyAccessExpression(parent) && parent.name === node) return;
    if (parent && (ts.isPropertyAssignment(parent) || ts.isPropertySignature(parent)) && parent.name === node) return;
    const sym = checker.getSymbolAtLocation(node);
    if (!sym) return;
    const decl = (sym.declarations || [])[0];
    if (!decl) return;
    const dStart = decl.getStart();
    if (dStart >= start && dStart < end) return; // local to block
    const ds = decl.getSourceFile();
    const name = sym.getName();
    if (found.has(name)) return;
    let typeStr;
    try {
      const t = checker.getTypeOfSymbolAtLocation(sym, node);
      typeStr = checker.typeToString(t, node, ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope);
    } catch { typeStr = "unknown"; }
    found.set(name, { type: typeStr, file: ds.fileName.replace("/home/user/tao/", ""), line: ds.getLineAndCharacterOfPosition(dStart).line + 1, text: decl.getText().slice(0, 120).replace(/\s+/g, " ") });
  }
  ts.forEachChild(node, visit);
}
visit(sf);
const out = [...found.entries()].sort((a, b) => a[0].localeCompare(b[0]));
console.log(JSON.stringify(Object.fromEntries(out), null, 1));
