import React from "react";
import { m } from "framer-motion";
import { FileWarning, Pin, Volume2, X } from "lucide-react";
import { TraderExpression } from "../utils/avatars";
import { TraderVoiceId } from "../utils/tts";
import { CharacterAvatar } from "./CharacterAvatar";

export interface ReplayEvidenceData {
  id: string;
  candleIdx: number;
  traderId: TraderVoiceId;
  traderName: string;
  expression: TraderExpression;
  badge: string;
  tone: "danger" | "profit" | "amber" | "sky";
  pnlUsd: number | null;
  pnlLabel: string;
  summary: string;
  timestampLabel: string;
  priceLabel: string;
  voiceLine: string;
}

interface ReplayEvidenceCardProps {
  evidence: ReplayEvidenceData;
  reducedMotion?: boolean;
  onSpeak: (evidence: ReplayEvidenceData) => void;
  onDismiss: () => void;
  className?: string;
}

const TONE_STYLES: Record<
  ReplayEvidenceData["tone"],
  { border: string; badge: string; pin: string }
> = {
  danger: {
    border: "border-rose-500/75 shadow-[0_10px_30px_rgba(225,29,72,0.28)]",
    badge: "bg-rose-600/90 text-white",
    pin: "text-rose-400",
  },
  profit: {
    border: "border-emerald-500/70 shadow-[0_10px_28px_rgba(16,185,129,0.22)]",
    badge: "bg-emerald-600/85 text-white",
    pin: "text-emerald-400",
  },
  amber: {
    border: "border-amber-500/70 shadow-[0_10px_28px_rgba(245,158,11,0.24)]",
    badge: "bg-amber-500/90 text-black",
    pin: "text-amber-400",
  },
  sky: {
    border: "border-sky-500/70 shadow-[0_10px_28px_rgba(56,189,248,0.22)]",
    badge: "bg-sky-500/85 text-black",
    pin: "text-sky-400",
  },
};

/**
 * TODO-VIS-011: Crime-Board Forensic Evidence Card anchored to an active replay event candle.
 * Displays real debtor/trader CharacterAvatar expression, real PnL/notional telemetry,
 * concise forensic event summary, and 1-click Turkish voice reaction.
 */
export const ReplayEvidenceCard: React.FC<ReplayEvidenceCardProps> = ({
  evidence,
  reducedMotion = false,
  onSpeak,
  onDismiss,
  className = "",
}) => {
  const toneStyle = TONE_STYLES[evidence.tone];

  return (
    <m.aside
      key={evidence.id}
      data-testid="replay-evidence-card"
      data-trader-id={evidence.traderId}
      data-tone={evidence.tone}
      aria-label={`Olay yeri delil kartı: ${evidence.traderName}`}
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.95 }}
      animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.96 }}
      transition={
        reducedMotion
          ? { duration: 0.08 }
          : { type: "spring", stiffness: 420, damping: 28, duration: 0.22 }
      }
      className={`rounded-xl border bg-[#0b0f18]/95 p-2.5 backdrop-blur-md ${toneStyle.border} ${className}`}
    >
      {/* Top Crime-Board Pin Header */}
      <div className="flex items-center justify-between gap-2 border-b border-zinc-800/90 pb-1.5 font-mono text-[9.5px]">
        <div className="flex min-w-0 items-center gap-1.5">
          <Pin className={`h-3 w-3 shrink-0 -rotate-45 ${toneStyle.pin}`} />
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-black uppercase ${toneStyle.badge}`}
          >
            <FileWarning className="h-2.5 w-2.5" />
            {evidence.badge}
          </span>
          <span className="truncate text-zinc-400 tabular-nums">
            {evidence.timestampLabel} · {evidence.priceLabel}
          </span>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Delil kartını kapat"
          className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md border border-zinc-800 bg-zinc-900/90 text-zinc-400 transition hover:border-zinc-600 hover:text-white"
        >
          <X className="h-3 w-3" />
        </button>
      </div>

      {/* Body: Portrait + Trader Name + Real PnL + Event Summary */}
      <div className="mt-2 flex items-start gap-2.5">
        <CharacterAvatar
          traderId={evidence.traderId}
          alt={evidence.traderName}
          expression={evidence.expression}
          fear={evidence.expression === "fear"}
          sizeClass="h-11 w-11"
          roundedClass="rounded-lg"
          showExpressionBadge
          eager
        />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="font-display truncate text-xs font-black text-white">
              {evidence.traderName}
            </span>
            <span
              data-testid="replay-evidence-pnl"
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-black tabular-nums ${
                evidence.pnlUsd !== null
                  ? evidence.pnlUsd >= 0
                    ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                    : "border border-rose-500/40 bg-rose-500/15 text-rose-300"
                  : "border border-amber-500/40 bg-amber-500/15 text-amber-200"
              }`}
            >
              {evidence.pnlLabel}
            </span>
          </div>

          <p
            data-testid="replay-evidence-summary"
            className="mt-1 line-clamp-2 text-[11px] leading-snug text-zinc-300"
          >
            {evidence.summary}
          </p>
        </div>
      </div>

      {/* Footer: 1-Click Voice Reaction Button */}
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-zinc-800/80 pt-1.5">
        <span className="truncate font-mono text-[9.5px] text-zinc-400 italic">
          &ldquo;{evidence.voiceLine}&rdquo;
        </span>
        <button
          type="button"
          data-testid="replay-evidence-voice-btn"
          onClick={() => onSpeak(evidence)}
          className="inline-flex min-h-[30px] shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-500/15 px-2 font-mono text-[10px] font-bold text-amber-200 transition hover:bg-amber-500/25 active:scale-95"
        >
          <Volume2 className="h-3 w-3" />
          Sesli Tepki
        </button>
      </div>
    </m.aside>
  );
};
