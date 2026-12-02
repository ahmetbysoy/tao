import React, { useMemo, useState } from "react";
import { Brain, Filter, Gauge, TrendingDown, TrendingUp } from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import { EventRow, TraderRow } from "../utils/supabase";

/**
 * FAZ B6 — Adaptasyon Günlüğü.
 *
 * Veri kaynağı: mevcut `events` aboneliğindeki `STRATEGY_ADAPTATION` olayları
 * (motor: `worker._recalibrate_trader`). Yeni WS/REST hattı YOK, panel salt okur.
 *
 * payload sözleşmesi (worker.py):
 *   regime, pressure_pct, reason, params, trades, win_rate, expectancy, max_drawdown_pct
 * İnsan okunur "before → after" özeti olayın `message` alanında gelir.
 */

export interface AdaptationEntry {
  id: number;
  createdAt: string;
  traderId: string | null;
  nickname: string;
  regime: string;
  pressurePct: number;
  reason: string;
  params: Record<string, string | number>;
  trades: number;
  winRate: number;
  maxDrawdownPct: number;
  expectancy: number;
  message: string;
}

const toNumber = (value: unknown, fallback = 0): number => {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
};

const REGIME_LABEL: Record<string, string> = {
  STORM: "FIRTINA",
  HIGH_VOL: "YÜKSEK VOLATİLİTE",
  CHOP: "TESTERE",
  RANGE: "YATAY",
  TREND: "TREND",
  CALM: "SAKİN",
};

const regimeBadgeClass = (regime: string): string => {
  switch (regime) {
    case "STORM":
      return "border-rose-500/50 bg-rose-500/15 text-rose-200";
    case "HIGH_VOL":
      return "border-amber-500/50 bg-amber-500/15 text-amber-200";
    case "TREND":
      return "border-emerald-500/50 bg-emerald-500/15 text-emerald-200";
    case "CHOP":
      return "border-cyan-500/50 bg-cyan-500/15 text-cyan-200";
    default:
      return "border-zinc-700 bg-zinc-900 text-zinc-300";
  }
};

export function parseAdaptationEvents(events: EventRow[], traders: TraderRow[]): AdaptationEntry[] {
  const nicknameById = new Map<string, string>();
  for (const trader of traders) nicknameById.set(trader.id, trader.nickname);

  return events
    .filter((ev) => ev.type === "STRATEGY_ADAPTATION")
    .sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? "") || b.id - a.id)
    .map((ev) => {
      const payload = (ev.payload ?? {}) as Record<string, unknown>;
      const params = (payload.params ?? {}) as Record<string, unknown>;
      const cleanParams: Record<string, string | number> = {};
      for (const [key, value] of Object.entries(params)) {
        cleanParams[key] = typeof value === "number" ? value : String(value ?? "");
      }
      return {
        id: ev.id,
        createdAt: ev.created_at,
        traderId: ev.trader_id,
        nickname:
          (ev.trader_id ? nicknameById.get(ev.trader_id) : undefined) ??
          ev.trader_id ??
          "Sistem",
        regime: String(payload.regime ?? "—"),
        pressurePct: toNumber(payload.pressure_pct),
        reason: String(payload.reason ?? ""),
        params: cleanParams,
        trades: toNumber(payload.trades),
        winRate: toNumber(payload.win_rate),
        maxDrawdownPct: toNumber(payload.max_drawdown_pct),
        expectancy: toNumber(payload.expectancy),
        message: ev.message,
      };
    });
}

export const AdaptationLogItem: React.FC<{ entry: AdaptationEntry; compact?: boolean }> = ({
  entry,
  compact = false,
}) => {
  const clock = useMemo(() => {
    const date = new Date(entry.createdAt);
    if (Number.isNaN(date.getTime())) return "--:--";
    return date.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  }, [entry.createdAt]);

  const paramEntries = Object.entries(entry.params);

  return (
    <li className="rounded-lg border border-zinc-800/90 bg-black/40 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] font-bold tabular-nums text-zinc-400">{clock}</span>
        <span
          className={`rounded border px-1.5 py-0.5 text-[10px] font-black tracking-wide ${regimeBadgeClass(
            entry.regime
          )}`}
        >
          REJİM: {REGIME_LABEL[entry.regime] ?? entry.regime}
        </span>
        <span className="text-[11px] font-bold text-zinc-200">{entry.nickname}</span>
        <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-bold text-zinc-400">
          <Gauge className="h-3 w-3 text-amber-400" />
          Borç baskısı: {entry.pressurePct}/100
          {entry.pressurePct >= 60 ? (
            <span className="text-rose-300">(agresif mod)</span>
          ) : (
            <span className="text-emerald-300">(temkinli mod)</span>
          )}
        </span>
      </div>

      <p className="mt-1.5 text-xs leading-relaxed text-zinc-200">{entry.message}</p>

      {entry.reason ? (
        <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
          <span className="font-bold text-zinc-300">Neden:</span> {entry.reason}
        </p>
      ) : null}

      {!compact && paramEntries.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1">
          {paramEntries.map(([key, value]) => (
            <span
              key={key}
              className="rounded border border-violet-500/30 bg-violet-500/10 px-1.5 py-0.5 font-mono text-[10px] text-violet-200"
            >
              {key} <span className="text-zinc-500">=</span> {String(value)}
            </span>
          ))}
        </div>
      ) : null}

      <div className="mt-2 flex flex-wrap gap-3 text-[10px] font-bold text-zinc-400">
        <span>{entry.trades} işlem</span>
        <span className="inline-flex items-center gap-1">
          {entry.winRate >= 50 ? (
            <TrendingUp className="h-3 w-3 text-emerald-400" />
          ) : (
            <TrendingDown className="h-3 w-3 text-rose-400" />
          )}
          win-rate {(entry.winRate * (entry.winRate <= 1 ? 100 : 1)).toFixed(0)}%
        </span>
        <span>max-DD {entry.maxDrawdownPct.toFixed(1)}%</span>
        <span>beklenti {entry.expectancy.toFixed(2)}</span>
      </div>
    </li>
  );
};

export interface AdaptationLogProps {
  open: boolean;
  onClose: () => void;
  events: EventRow[];
  traders: TraderRow[];
  /** Dossier'dan açıldığında tek trader'a odaklanır. */
  filterTraderId?: string | null;
}

export const AdaptationLog: React.FC<AdaptationLogProps> = ({
  open,
  onClose,
  events,
  traders,
  filterTraderId = null,
}) => {
  const [regimeFilter, setRegimeFilter] = useState<string>("ALL");

  const entries = useMemo(() => parseAdaptationEvents(events, traders), [events, traders]);

  const byTrader = useMemo(
    () => (filterTraderId ? entries.filter((entry) => entry.traderId === filterTraderId) : entries),
    [entries, filterTraderId]
  );

  const regimes = useMemo(() => {
    const seen: string[] = [];
    for (const entry of byTrader) {
      if (entry.regime && !seen.includes(entry.regime)) seen.push(entry.regime);
    }
    return seen;
  }, [byTrader]);

  const visible = useMemo(
    () => (regimeFilter === "ALL" ? byTrader : byTrader.filter((e) => e.regime === regimeFilter)),
    [byTrader, regimeFilter]
  );

  const focusedTrader = filterTraderId
    ? traders.find((trader) => trader.id === filterTraderId)?.nickname ?? filterTraderId
    : null;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Adaptasyon Günlüğü"
      subtitle={
        focusedTrader
          ? `${focusedTrader} — strateji kalibrasyon geçmişi`
          : "Motorun rejim + borç baskısına göre yaptığı kalibrasyonlar"
      }
      icon={<Brain className="h-4 w-4 text-violet-300" />}
      accentClass="border-violet-500/40"
      maxWidthClass="sm:max-w-2xl"
    >
      <section aria-label="Adaptasyon günlüğü" className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-black tracking-wider text-zinc-500 uppercase">
            <Filter className="h-3 w-3" /> Rejim
          </span>
          {[{ id: "ALL", label: "TÜMÜ" }, ...regimes.map((r) => ({ id: r, label: REGIME_LABEL[r] ?? r }))].map(
            (option) => {
              const active = regimeFilter === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRegimeFilter(option.id)}
                  className={`cursor-pointer rounded border px-2 py-0.5 text-[10px] font-bold transition ${
                    active
                      ? "border-violet-500/60 bg-violet-500/15 text-violet-200"
                      : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {option.label}
                </button>
              );
            }
          )}
          <span className="ml-auto text-[10px] font-bold text-zinc-500">{visible.length} kayıt</span>
        </div>

        {visible.length === 0 ? (
          <p className="rounded-lg border border-zinc-900 bg-black/40 p-3 text-xs text-zinc-400">
            Henüz kalibrasyon yok. Motor rejim değiştiğinde veya borç baskısı eşiği aştığında
            trader stratejilerini günceller; kayıtlar burada birikir.
          </p>
        ) : (
          <ul
            className="max-h-[60vh] space-y-2 overflow-y-auto pr-1"
            tabIndex={0}
            aria-label="Kalibrasyon kayıtları"
          >
            {visible.map((entry) => (
              <AdaptationLogItem key={entry.id} entry={entry} />
            ))}
          </ul>
        )}
      </section>
    </BottomSheet>
  );
};
