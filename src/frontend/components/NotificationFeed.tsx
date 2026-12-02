import React, { useMemo, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import {
  AlertTriangle,
  Banknote,
  Bell,
  Brain,
  Flame,
  Radio,
  ShieldAlert,
  Skull,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { EventRow } from "../utils/supabase";
import {
  listItemEnter,
  listItemTransition,
  MAX_STAGGER_ITEMS,
  TAO_SPRING_SNAPPY,
} from "../utils/motion";
import { CharacterAvatar } from "./CharacterAvatar";

interface NotificationFeedProps {
  events: EventRow[];
  /** FAZ B6: ADAPTASYON rozeti → Adaptasyon Günlüğü paneli. */
  onOpenAdaptationLog?: () => void;
  /** FAZ C2.1: Tefeci Masası — ekonomik komutlar (maliyetli kararlar). */
  onOpenTefeciMasasi?: () => void;
}

type FeedFilter = "ALL" | "TRADES" | "COLLECTIONS" | "LIQUIDATION";

function detectCharacterId(msg: string, type: string): string | null {
  const txt = msg.toLowerCase();
  if (txt.includes("selo")) return "selo";
  if (txt.includes("mehmet")) return "mehmet";
  if (txt.includes("nuri")) return "nuri";
  if (txt.includes("kemal")) return "kemal";
  if (txt.includes("sevil")) return "sevil";
  if (
    txt.includes("tefeci") ||
    type === "DOUBLE_INTEREST" ||
    type === "COLLECT_DEBT" ||
    type === "ISSUE_DEBT" ||
    type === "SEND_ENFORCER"
  ) {
    return "tefeci";
  }
  return null;
}

function eventStyle(type: string) {
  switch (type) {
    case "WHALE_ALERT":
      return {
        icon: Skull,
        badge: "bg-red-600/90 text-white border-amber-400",
        label: "BALİNA $1M+",
      };
    case "LIQUIDATION":
      return {
        icon: Skull,
        badge: "bg-red-600/25 text-red-300 border-red-500/50",
        label: "LİKİDASYON",
      };
    case "DOUBLE_INTEREST":
    case "COMPOUND":
      return {
        icon: Flame,
        badge: "bg-amber-500/20 text-amber-300 border-amber-500/40",
        label: type === "DOUBLE_INTEREST" ? "FAİZ x2" : "BİLEŞİK",
      };
    case "SEND_ENFORCER":
      return {
        icon: ShieldAlert,
        badge: "bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/40",
        label: "ÇIRAK",
      };
    case "COLLECT_DEBT":
    case "ISSUE_DEBT":
      return {
        icon: Banknote,
        badge: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
        label: type === "COLLECT_DEBT" ? "TAHSİLAT" : "YENİ BORÇ",
      };
    case "STRATEGY_ADAPTATION":
      return {
        icon: Brain,
        badge: "bg-violet-500/20 text-violet-300 border-violet-500/40",
        label: "ADAPTASYON",
      };
    case "OPEN_POSITION":
    case "CLOSE_POSITION":
    case "FORCE_CLOSE":
      return {
        icon: TrendingUp,
        badge: "bg-cyan-500/20 text-cyan-300 border-cyan-500/40",
        label: type === "OPEN_POSITION" ? "POZİSYON" : "KAPANIŞ",
      };
    default:
      return {
        icon: Radio,
        badge: "bg-zinc-800 text-zinc-300 border-zinc-700",
        label: "SİSTEM",
      };
  }
}

export const NotificationFeed: React.FC<NotificationFeedProps> = ({
  events,
  onOpenAdaptationLog,
  onOpenTefeciMasasi,
}) => {
  const [filter, setFilter] = useState<FeedFilter>("ALL");

  const filtered = useMemo(() => {
    const sorted = [...events].sort((a, b) => b.id - a.id);
    return sorted.filter((ev) => {
      if (filter === "ALL") return true;
      if (filter === "LIQUIDATION") {
        return ev.type === "LIQUIDATION" || ev.type === "WHALE_ALERT";
      }
      if (filter === "TRADES") {
        return ["OPEN_POSITION", "CLOSE_POSITION", "FORCE_CLOSE", "STRATEGY_ADAPTATION"].includes(
          ev.type
        );
      }
      if (filter === "COLLECTIONS") {
        return ["DOUBLE_INTEREST", "SEND_ENFORCER", "COLLECT_DEBT", "ISSUE_DEBT", "COMPOUND"].includes(
          ev.type
        );
      }
      return true;
    });
  }, [events, filter]);

  return (
    <div className="flex h-full flex-col rounded-xl border border-zinc-800/90 bg-zinc-950/90 p-4 shadow-xl">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display flex items-center gap-2 text-sm font-black tracking-wider text-zinc-100 uppercase">
          <Bell className="h-4 w-4 text-amber-400" />
          Canlı Bildirim Merkezi
        </h2>
        {onOpenTefeciMasasi ? (
          <button
            type="button"
            onClick={onOpenTefeciMasasi}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-200 transition hover:bg-amber-500/20"
            aria-label="TEFECİ MASASI — sermaye, itibar ve borç komutları"
          >
            <Wallet className="h-3 w-3" />
            TEFECİ MASASI
          </button>
        ) : null}
        {onOpenAdaptationLog ? (
          <button
            type="button"
            onClick={onOpenAdaptationLog}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-violet-500/40 bg-violet-500/10 px-2 py-0.5 text-[10px] font-bold text-violet-200 transition hover:bg-violet-500/20"
            aria-label="Adaptasyon günlüğünü aç"
          >
            <Brain className="h-3 w-3" /> Adaptasyon Günlüğü
          </button>
        ) : null}
        <div className="flex flex-wrap gap-1">
          {(
            [
              ["ALL", "Tümü"],
              ["TRADES", "İşlem"],
              ["COLLECTIONS", "Tahsilat"],
              ["LIQUIDATION", "Liq"],
            ] as const
          ).map(([id, label]) => {
            const active = filter === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(id)}
                className={`relative cursor-pointer rounded border px-2 py-0.5 text-[10px] font-bold transition ${
                  active
                    ? "border-amber-500/60 text-amber-200"
                    : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {active && (
                  <m.span
                    layoutId="notif-filter-pill"
                    transition={TAO_SPRING_SNAPPY}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded bg-amber-500/18"
                  />
                )}
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div
        className="max-h-60 flex-1 space-y-2 overflow-y-auto pr-1"
        tabIndex={0}
        role="group"
        aria-label="Bildirim listesi"
      >
        {filtered.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-zinc-900 bg-black/40 p-3 text-xs text-zinc-500">
            <AlertTriangle className="h-4 w-4 text-zinc-600" />
            Bu filtrede henüz olay yok.
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {filtered.slice(0, 40).map((ev, idx) => {
              const st = eventStyle(ev.type);
              const Icon = st.icon;
              const charId = detectCharacterId(ev.message, ev.type);
              const timeStr = ev.created_at
                ? new Date(ev.created_at).toLocaleTimeString("tr-TR", {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })
                : "";
              const animateRow = idx < MAX_STAGGER_ITEMS;
              return (
                <m.div
                  key={ev.id}
                  initial={animateRow ? listItemEnter.initial : false}
                  animate={listItemEnter.animate}
                  exit={listItemEnter.exit}
                  transition={listItemTransition(idx)}
                  className="flex items-start gap-2.5 rounded-lg border border-zinc-900 bg-black/50 px-2.5 py-2 text-xs transition-colors hover:border-zinc-800"
                >
                  {charId && (
                    <CharacterAvatar
                      traderId={charId}
                      alt={charId}
                      expression={ev.type === "LIQUIDATION" ? "liquidated" : "idle"}
                      sizeClass="h-7 w-7"
                      roundedClass="rounded-md"
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9px] font-black ${st.badge}`}
                      >
                        <Icon className="h-2.5 w-2.5" />
                        {st.label}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                        {timeStr}
                      </span>
                    </div>
                    <p className="leading-snug text-zinc-200">{ev.message}</p>
                  </div>
                </m.div>
              );
            })}
          </AnimatePresence>
        )}
      </div>
    </div>
  );
};
