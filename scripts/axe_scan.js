/* D5.2 — axe tarama köprüsü.
 *
 * `scripts/a11y_audit.py` bu dosyayı sayfaya ekler (add_script_tag) ve
 * `window.__axeScan()` çağırır. JS'i Python string'i içine gömmek yerine ayrı
 * dosyada tutmak, kaçış (escape) hatalarını tamamen ortadan kaldırıyor.
 *
 * İki kural seti ayrı ayrı koşar ve tekilleştirilir:
 *   • WCAG 2.1 A/AA  → erişilebilirlik engeli
 *   • best-practice  → semantik iyileştirme (landmark, heading sırası vb.)
 */
window.__axeScan = async function () {
  const grab = (result, standard) =>
    result.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      standard: standard,
      nodes: v.nodes.length,
      targets: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
      sample: (v.nodes[0] && v.nodes[0].failureSummary ? v.nodes[0].failureSummary : "")
        .split("\n")
        .slice(0, 2)
        .join(" — "),
    }));

  const wcag = await axe.run(document, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    resultTypes: ["violations"],
  });
  const all = await axe.run(document, { resultTypes: ["violations"] });

  const merged = new Map();
  for (const item of [...grab(wcag, "wcag"), ...grab(all, "best-practice")]) {
    const existing = merged.get(item.id);
    if (!existing) {
      merged.set(item.id, item);
      continue;
    }
    // WCAG etiketi varsa onu koru (daha ağır olan).
    if (item.standard === "wcag") existing.standard = "wcag";
    existing.nodes = Math.max(existing.nodes, item.nodes);
    if (!existing.targets.length) existing.targets = item.targets;
  }
  return [...merged.values()];
};
