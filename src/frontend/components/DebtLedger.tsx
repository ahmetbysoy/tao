import React, { useMemo, useState } from "react";
import { m } from "framer-motion";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Filter,
  Search,
  Skull,
} from "lucide-react";
import { getTraderAvatarSrc } from "../utils/avatars";
import { panelReveal, tactileTapSubtle } from "../utils/motion";
import { SceneStateCard } from "./SceneStateCard";

export interface LedgerEntry {
  positionId: string;
  traderId: string;
  nickname: string;
  symbol: string;
  side: "LONG" | "SHORT";
  leverage: number;
  entryPrice: number;
  exitPrice: number | null;
  netPnl: number;
  reasonEntry: string;
  reasonExit: string;
  mood: string;
  closedAtMs: number | null;
}

interface DebtLedgerProps {
  entries: LedgerEntry[];
  embedded?: boolean;
  onExportJson: (filtered: LedgerEntry[]) => void;
  onExportMarkdown: (filtered: LedgerEntry[]) => void;
}

type OutcomeFilter = "ALL" | "LOSS" | "WIN" | "LIQ";

const PAGE_SIZE = 20;

export const DebtLedger: React.FC<DebtLedgerProps> = ({
  entries,
  embedded = false,
  onExportJson,
  onExportMarkdown,
}) => {
  const [traderFilter, setTraderFilter] = useState<string>("ALL");
  const [symbolFilter, setSymbolFilter] = useState<string>("ALL");
  const [outcomeFilter, setOutcomeFilter] = useState<OutcomeFilter>("ALL");
  const [search, setSearch] = useState<string>("");
  const [page, setPage] = useState<number>(1);

  const uniqueTraders = useMemo(
    () => Array.from(new Set(entries.map((e) => e.nickname))).sort(),
    [entries]
  );

  const uniqueSymbols = useMemo(
    () => Array.from(new Set(entries.map((e) => e.symbol))).sort(),
    [entries]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...entries]
      .sort((a, b) => (b.closedAtMs ?? 0) - (a.closedAtMs ?? 0))
      .filter((row) => {
        if (traderFilter !== "ALL" && row.nickname !== traderFilter) return false;
        if (symbolFilter !== "ALL" && row.symbol !== symbolFilter) return false;
        if (outcomeFilter === "LOSS" && row.netPnl >= 0) return false;
        if (outcomeFilter === "WIN" && row.netPnl < 0) return false;
        if (
          outcomeFilter === "LIQ" &&
          !row.reasonExit.toUpperCase().includes("LİKİD")
        ) {
          return false;
        }
        if (q) {
          const hay =
            `${row.nickname} ${row.symbol} ${row.reasonEntry} ${row.reasonExit} ${row.mood}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [entries, traderFilter, symbolFilter, outcomeFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pageRows = useMemo(
    () => filtered.slice(startIdx, startIdx + PAGE_SIZE),
    [filtered, startIdx]
  );

  const totalNet = filtered.reduce((acc, r) => acc + r.netPnl, 0);
  const wins = filtered.filter((r) => r.netPnl >= 0).length;
  const liqCount = filtered.filter((r) =>
    r.reasonExit.toUpperCase().includes("LİKİD")
  ).length;
  const winRate = filtered.length > 0 ? Math.round((wins / filtered.length) * 100) : 0;

  return (
    <section
      className={
        embedded
          ? "space-y-3"
          : "rounded-xl border border-rose-500/25 bg-[#0a0709]/95 p-3.5 shadow-xl sm:p-4"
      }
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          {!embedded && (
            <h2 className="font-display flex items-center gap-2 text-sm font-black tracking-wider text-rose-400 uppercase sm:text-base">
              <BookOpen className="h-4 w-4 text-rose-500" />
              İntikam Defteri (Arşiv · 20 Satır/Sayfa)
            </h2>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-zinc-400">
            <span className="rounded-md border border-zinc-800 bg-black/50 px-2 py-0.5">
              Kayıt: <strong className="text-zinc-100">{filtered.length}</strong>
            </span>
            <span className="rounded-md border border-zinc-800 bg-black/50 px-2 py-0.5">
              Kazanma: <strong className="text-zinc-100">%{winRate}</strong>
            </span>
            <span className="rounded-md border border-rose-500/25 bg-rose-950/25 px-2 py-0.5 text-rose-200">
              Likidasyon: <strong>{liqCount}</strong>
            </span>
            <span className="rounded-md border border-zinc-800 bg-black/50 px-2 py-0.5">
              Net:{" "}
              <strong className={totalNet >= 0 ? "text-emerald-400" : "text-red-400"}>
                {totalNet >= 0 ? "+" : ""}
                ${totalNet.toFixed(2)}
              </strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <m.button
            type="button"
            {...tactileTapSubtle}
            onClick={() => onExportJson(filtered)}
            className="tao-btn-ghost min-h-[38px] gap-1.5 rounded-xl px-3 text-xs font-bold"
          >
            <Download className="h-3.5 w-3.5" />
            JSON
          </m.button>
          <m.button
            type="button"
            {...tactileTapSubtle}
            onClick={() => onExportMarkdown(filtered)}
            className="tao-btn-danger min-h-[38px] gap-1.5 rounded-xl px-3 text-xs font-bold"
          >
            <FileText className="h-3.5 w-3.5" />
            Rapor (MD)
          </m.button>
        </div>
      </div>

      {/* Filter toolbar */}
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-zinc-900 bg-black/50 p-2">
        <div className="relative min-w-[160px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Sebep, coin veya trader ara..."
            className="min-h-[38px] w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1 pr-3 pl-8 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Filter className="h-3.5 w-3.5 text-zinc-500" />
          <select
            value={traderFilter}
            onChange={(e) => {
              setTraderFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[38px] rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-200 focus:border-amber-500/60 focus:outline-none"
          >
            <option value="ALL">Tüm Trader&apos;lar</option>
            {uniqueTraders.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          <select
            value={symbolFilter}
            onChange={(e) => {
              setSymbolFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[38px] rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 font-mono text-xs text-zinc-200 focus:border-amber-500/60 focus:outline-none"
          >
            <option value="ALL">Tüm Coin&apos;ler</option>
            {uniqueSymbols.map((sym) => (
              <option key={sym} value={sym}>
                {sym}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-1">
          {(
            [
              ["ALL", "Tümü"],
              ["LOSS", "Zarar"],
              ["WIN", "Kâr"],
              ["LIQ", "Likidasyon"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setOutcomeFilter(id);
                setPage(1);
              }}
              className={`min-h-[38px] cursor-pointer rounded-lg border px-2.5 text-[11px] font-bold transition ${
                outcomeFilter === id
                  ? "border-rose-500/60 bg-rose-500/20 text-rose-200"
                  : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Table (Paginated to 20 rows per page for crisp vertical rhythm) */}
      <div className="overflow-x-auto">
        {filtered.length === 0 ? (
          <SceneStateCard
            variant="empty"
            compact
            title="Filtreye Uyan Kayıt Bulunamadı"
            description="Seçili filtrelere uyan kapanmış pozisyon henüz yok. İşlemler kapandıkça İntikam Defteri otomatik dolar."
          />
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-800 font-mono text-[10px] text-zinc-400 uppercase">
              <tr>
                <th className="py-2 pr-3">Trader</th>
                <th className="py-2 pr-3">Coin / Yön</th>
                <th className="py-2 pr-3">Giriş → Çıkış</th>
                <th className="py-2 pr-3">Net PnL</th>
                <th className="hidden py-2 pr-3 md:table-cell">Giriş Nedeni</th>
                <th className="py-2">Neden Battı / Çıktı?</th>
              </tr>
            </thead>
            <m.tbody
              key={`${safePage}-${outcomeFilter}-${traderFilter}-${symbolFilter}`}
              initial={panelReveal.initial}
              animate={panelReveal.animate}
              transition={panelReveal.transition}
              className="divide-y divide-zinc-900/90"
            >
              {pageRows.map((row) => {
                const isLiq = row.reasonExit.toUpperCase().includes("LİKİD");
                return (
                  <tr
                    key={row.positionId}
                    className={`transition hover:bg-zinc-900/50 ${
                      isLiq ? "bg-red-950/20" : ""
                    }`}
                  >
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-2">
                        <img
                          src={getTraderAvatarSrc(row.traderId, isLiq)}
                          alt={row.nickname}
                          loading="lazy"
                          className="h-7 w-7 shrink-0 rounded-lg border border-zinc-700/80 object-cover"
                        />
                        <div className="min-w-0">
                          <div className="truncate font-bold text-zinc-100">
                            {row.nickname}
                          </div>
                          <div className="font-mono text-[10px] text-zinc-500">
                            {row.mood}
                            {row.closedAtMs
                              ? ` · ${new Date(row.closedAtMs).toLocaleTimeString("tr-TR")}`
                              : ""}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2 pr-3 font-mono whitespace-nowrap">
                      <span className="font-bold text-zinc-200">{row.symbol}</span>{" "}
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                          row.side === "LONG"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-red-500/15 text-red-300"
                        }`}
                      >
                        {row.side} {row.leverage}x
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-mono text-[11px] whitespace-nowrap text-zinc-400">
                      ${row.entryPrice.toFixed(2)} →{" "}
                      {row.exitPrice ? `$${row.exitPrice.toFixed(2)}` : "—"}
                    </td>
                    <td
                      className={`py-2 pr-3 font-mono font-black whitespace-nowrap ${
                        row.netPnl >= 0 ? "text-emerald-400" : "text-red-500"
                      }`}
                    >
                      {row.netPnl >= 0 ? "+" : ""}
                      {row.netPnl.toFixed(2)} $
                    </td>
                    <td className="hidden max-w-[200px] truncate py-2 pr-3 text-zinc-400 md:table-cell">
                      {row.reasonEntry || "—"}
                    </td>
                    <td className="py-2 text-rose-300">
                      <span className="inline-flex items-center gap-1">
                        {isLiq && <Skull className="h-3.5 w-3.5 shrink-0 text-red-500" />}
                        {row.reasonExit}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </m.tbody>
          </table>
        )}
      </div>

      {/* Pagination Footer */}
      {filtered.length > PAGE_SIZE && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-2.5 font-mono text-[11px] text-zinc-400">
          <span>
            Gösterilen:{" "}
            <strong className="text-zinc-200">
              {startIdx + 1}–{Math.min(startIdx + PAGE_SIZE, filtered.length)}
            </strong>{" "}
            / {filtered.length}
          </span>
          <div className="flex items-center gap-1.5">
            <m.button
              type="button"
              {...tactileTapSubtle}
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="tao-btn-ghost min-h-[34px] gap-1 rounded-lg px-2.5 font-bold"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Önceki
            </m.button>
            <span className="rounded-lg border border-rose-500/30 bg-rose-950/30 px-2.5 py-1 font-bold text-rose-200 tabular-nums">
              {safePage} / {totalPages}
            </span>
            <m.button
              type="button"
              {...tactileTapSubtle}
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="tao-btn-ghost min-h-[34px] gap-1 rounded-lg px-2.5 font-bold"
            >
              Sonraki
              <ChevronRight className="h-3.5 w-3.5" />
            </m.button>
          </div>
        </div>
      )}
    </section>
  );
};
