import React from "react";
import { AnimatePresence, m } from "framer-motion";
import { Flame, X } from "lucide-react";

interface WhaleCinematicBannerProps {
  active: boolean;
  bannerText: string;
  onDismiss?: () => void;
}

/**
 * FAZ B1: Non-blocking Cinematic Real Whale ($1M+ Binance !forceOrder@arr) HUD Banner.
 * Pairs bespoke cyber-leviathan artwork with verified live event metadata without obstructing charts.
 */
export const WhaleCinematicBanner: React.FC<WhaleCinematicBannerProps> = ({
  active,
  bannerText,
  onDismiss,
}) => (
  <AnimatePresence>
    {active && (
      <m.div
        initial={{ opacity: 0, y: -18, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -14, scale: 0.97 }}
        transition={{ duration: 0.24, ease: "easeOut" }}
        className="relative overflow-hidden rounded-2xl border border-red-500/75 bg-gradient-to-r from-[#21070a]/95 via-[#12090d]/95 to-[#1d1106]/95 p-3 shadow-[0_12px_40px_rgba(220,38,38,0.28)]"
      >
        <div className="flex items-center gap-3">
          <img
            src="/ui/whale-alert-emblem.webp"
            alt="Balina Tasfiye Alarmı"
            className="h-14 w-14 shrink-0 rounded-xl border border-red-500/60 bg-black object-cover shadow-lg sm:h-16 sm:w-16"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded bg-red-600 px-2 py-0.5 font-mono text-[10px] font-black tracking-wider text-white uppercase">
                <Flame className="h-3 w-3" />
                GERÇEK $1M+ BALİNA TASFİYESİ
              </span>
              <span className="font-mono text-[10px] text-amber-300">
                Binance !forceOrder@arr
              </span>
            </div>
            <p className="mt-1 text-xs font-semibold text-zinc-100 sm:text-sm">
              {bannerText ||
                "Gerçek piyasada $1M+ zorunlu tasfiye algılandı! Borç faizi otomatik sıkılaştırıldı."}
            </p>
          </div>
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Balina uyarısını kapat"
              className="flex min-h-[36px] min-w-[36px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-zinc-800 bg-black/50 text-zinc-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </m.div>
    )}
  </AnimatePresence>
);
