import React from "react";

interface TerminalSkeletonProps {
  label?: string;
  heightClass?: string;
}

/**
 * FAZ G2 + A3: Branded Neo-Noir Istanbul Underground Skeleton Fallback for React.lazy panels.
 */
export const TerminalSkeleton: React.FC<TerminalSkeletonProps> = ({
  label = "TEFECİ MODÜLÜ YÜKLENİYOR...",
  heightClass = "min-h-[260px]",
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 rounded-2xl border border-amber-500/20 bg-zinc-950/85 p-6 text-center shadow-xl ${heightClass}`}
    >
      <div className="h-8 w-8 rounded-full border-2 border-amber-500/30 border-t-amber-400 animate-spin" />
      <div className="font-mono text-[11px] font-bold tracking-[0.18em] text-amber-300/80 uppercase">
        {label}
      </div>
      <div className="flex w-full max-w-sm flex-col gap-2 pt-1">
        <div className="h-2.5 w-3/4 mx-auto rounded bg-zinc-800/80" />
        <div className="h-2.5 w-1/2 mx-auto rounded bg-zinc-900/90" />
      </div>
    </div>
  );
};
