import React from "react";
import { m } from "framer-motion";
import { Activity, Flame, History, ScrollText, Users } from "lucide-react";
import { hapticShort } from "../utils/haptics";
import { ROOM_THEMES } from "../utils/roomThemes";
import type { RoomDirection } from "../utils/roomTransition";

export type NavTab = "market" | "traders" | "fitil" | "debts" | "replay";

interface BottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  openPositionCount: number;
  overdueDebtCount: number;
  whalePanicActive: boolean;
  transitionDirection?: RoomDirection;
}

const TABS: Array<{
  id: NavTab;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "market", Icon: Activity },
  { id: "traders", Icon: Users },
  { id: "fitil", Icon: Flame },
  { id: "debts", Icon: ScrollText },
  { id: "replay", Icon: History },
];

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
  openPositionCount,
  overdueDebtCount,
  whalePanicActive,
  transitionDirection = 1,
}) => {
  const activeTheme = ROOM_THEMES[activeTab] ?? ROOM_THEMES.market;

  return (
    <nav
      aria-label="Ana gezinme"
      data-transition-dir={transitionDirection > 0 ? "forward" : "backward"}
      className={`fixed right-0 bottom-0 left-0 z-40 border-t bg-[#07080d]/95 shadow-[0_-8px_28px_rgba(0,0,0,0.78)] backdrop-blur-xl transition-colors duration-300 lg:hidden ${activeTheme.headerBorderClass}`}
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      {/* Room-colored 2px top HUD line */}
      <div
        aria-hidden="true"
        className={`pointer-events-none h-[2px] w-full bg-gradient-to-r ${activeTheme.mobileHudBeamClass}`}
      />
      <div className="mx-auto grid max-w-lg grid-cols-5 px-1.5 py-1.5">
        {TABS.map(({ id, Icon }) => {
          const roomTheme = ROOM_THEMES[id];
          const active = activeTab === id;
          const badge =
            id === "market" && openPositionCount > 0
              ? openPositionCount
              : id === "debts" && overdueDebtCount > 0
              ? overdueDebtCount
              : null;

          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                hapticShort();
                onSelectTab(id);
              }}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1 text-[10px] font-bold transition active:scale-95 ${
                active
                  ? roomTheme.navActiveTextClass
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {active && (
                <m.span
                  layoutId="mobile-nav-pill"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className={`pointer-events-none absolute inset-0 rounded-xl ${roomTheme.navPillMobileClass}`}
                />
              )}
              <div className="relative z-10">
                <Icon
                  className={`h-5 w-5 ${
                    active
                      ? roomTheme.navIconActiveClass
                      : id === "debts" && whalePanicActive
                      ? "text-red-400"
                      : "text-zinc-400"
                  }`}
                />
                {badge !== null && (
                  <m.span
                    key={`${id}-badge-${badge}`}
                    data-testid={`nav-badge-${id}`}
                    initial={{ scale: 0.72, opacity: 0.65 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 520, damping: 24 }}
                    className={`absolute -top-1.5 -right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 font-mono text-[9px] font-black text-white tabular-nums ${
                      id === "debts" ? "bg-red-600" : "bg-emerald-600"
                    }`}
                  >
                    {badge}
                  </m.span>
                )}
              </div>
              <span className="relative z-10 leading-none">
                {roomTheme.mobileLabel}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
