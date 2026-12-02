import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, m } from "framer-motion";
import { Info } from "lucide-react";
import { TAO_EASE_OUT } from "../utils/motion";

export type GameTooltipSide = "top" | "bottom";
export type GameTooltipAlign = "center" | "start" | "end";
export type GameTooltipAccent = "amber" | "sky" | "rose" | "emerald" | "cyan" | "zinc";

export interface GameTooltipProps {
  /** Tooltip body text or compact rich content. Null/empty disables tooltip. */
  content: React.ReactNode;
  /** Optional keyboard shortcut badge (e.g. "1", "Esc"). */
  shortcut?: string;
  /** Preferred side relative to trigger; auto-flips if near viewport edge. */
  side?: GameTooltipSide;
  /** Horizontal alignment relative to trigger. */
  align?: GameTooltipAlign;
  /** Thin brass / room accent border color. */
  accent?: GameTooltipAccent;
  /** Hover open delay in ms (default: 150ms per TODO-VIS-016). */
  delayMs?: number;
  /** Disable tooltip completely without unwrapping children. */
  disabled?: boolean;
  /** Optional className applied to trigger wrapper. */
  className?: string;
  /** Single interactive trigger element. */
  children: React.ReactElement<Record<string, unknown>>;
}

interface FloatingCoords {
  top: number;
  left: number;
  side: GameTooltipSide;
  tx: string;
}

const ACCENT_BORDER: Record<GameTooltipAccent, string> = {
  amber: "border-amber-400/55 shadow-[0_12px_32px_rgba(0,0,0,0.78),0_0_18px_rgba(245,158,11,0.14)]",
  sky: "border-sky-400/55 shadow-[0_12px_32px_rgba(0,0,0,0.78),0_0_18px_rgba(56,189,248,0.14)]",
  rose: "border-rose-400/55 shadow-[0_12px_32px_rgba(0,0,0,0.78),0_0_18px_rgba(244,63,94,0.16)]",
  emerald: "border-emerald-400/55 shadow-[0_12px_32px_rgba(0,0,0,0.78),0_0_18px_rgba(16,185,129,0.14)]",
  cyan: "border-cyan-400/55 shadow-[0_12px_32px_rgba(0,0,0,0.78),0_0_18px_rgba(34,211,238,0.14)]",
  zinc: "border-zinc-500/50 shadow-[0_12px_32px_rgba(0,0,0,0.78)]",
};

const GAP_PX = 8;

/**
 * TODO-VIS-016: Unified GameTooltip
 * - Dark-glass + thin brass / room-accent border, portaled to body so overflow-hidden cards never clip it
 * - 150ms hover open delay, instant keyboard focus, Escape & scroll dismiss
 * - 120ms GPU opacity + scale (0.96 -> 1) animation
 * - Accessible WAI-ARIA role="tooltip" + aria-describedby
 */
export const GameTooltip: React.FC<GameTooltipProps> = ({
  content,
  shortcut,
  side = "top",
  align = "center",
  accent = "amber",
  delayMs = 150,
  disabled = false,
  className = "",
  children,
}) => {
  const tooltipId = useId();
  const anchorRef = useRef<HTMLSpanElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<FloatingCoords | null>(null);

  const hasContent =
    !disabled &&
    content !== null &&
    content !== undefined &&
    !(typeof content === "string" && content.trim().length === 0);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const measure = useCallback((): FloatingCoords | null => {
    if (typeof window === "undefined" || !anchorRef.current) return null;
    const rect = anchorRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let resolvedSide: GameTooltipSide = side;
    if (side === "top" && rect.top < 54 && vh - rect.bottom > rect.top) {
      resolvedSide = "bottom";
    } else if (side === "bottom" && vh - rect.bottom < 54 && rect.top > vh - rect.bottom) {
      resolvedSide = "top";
    }

    const top =
      resolvedSide === "top"
        ? Math.max(8, rect.top - GAP_PX)
        : Math.min(vh - 8, rect.bottom + GAP_PX);

    let left: number;
    let tx: string;
    if (align === "start") {
      left = Math.max(10, Math.min(vw - 230, rect.left));
      tx = "0%";
    } else if (align === "end") {
      left = Math.max(230, Math.min(vw - 10, rect.right));
      tx = "-100%";
    } else {
      left = Math.max(120, Math.min(vw - 120, rect.left + rect.width / 2));
      tx = "-50%";
    }

    return { top, left, side: resolvedSide, tx };
  }, [align, side]);

  const showNow = useCallback(() => {
    clearTimer();
    const next = measure();
    if (next) {
      setCoords(next);
      setOpen(true);
    }
  }, [clearTimer, measure]);

  const scheduleOpen = useCallback(() => {
    if (!hasContent || typeof window === "undefined") return;
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      showNow();
    }, delayMs);
  }, [clearTimer, delayMs, hasContent, showNow]);

  const closeNow = useCallback(() => {
    clearTimer();
    setOpen(false);
  }, [clearTimer]);

  useEffect(() => clearTimer, [clearTimer]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeNow();
    };
    const onScrollOrResize = () => closeNow();
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [open, closeNow]);

  if (!hasContent) {
    return children;
  }

  const child = React.Children.only(children);
  const childProps = child.props as Record<string, unknown>;

  const existingOnMouseEnter = childProps.onMouseEnter as
    | ((e: React.MouseEvent) => void)
    | undefined;
  const existingOnMouseLeave = childProps.onMouseLeave as
    | ((e: React.MouseEvent) => void)
    | undefined;
  const existingOnFocus = childProps.onFocus as ((e: React.FocusEvent) => void) | undefined;
  const existingOnBlur = childProps.onBlur as ((e: React.FocusEvent) => void) | undefined;
  const existingOnKeyDown = childProps.onKeyDown as
    | ((e: React.KeyboardEvent) => void)
    | undefined;
  const existingDescribedBy = childProps["aria-describedby"] as string | undefined;

  const describedBy = open
    ? existingDescribedBy
      ? `${existingDescribedBy} ${tooltipId}`
      : tooltipId
    : existingDescribedBy;

  const enhancedChild = React.cloneElement(child, {
    "aria-describedby": describedBy,
    onMouseEnter: (e: React.MouseEvent) => {
      existingOnMouseEnter?.(e);
      scheduleOpen();
    },
    onMouseLeave: (e: React.MouseEvent) => {
      existingOnMouseLeave?.(e);
      closeNow();
    },
    onFocus: (e: React.FocusEvent) => {
      existingOnFocus?.(e);
      showNow();
    },
    onBlur: (e: React.FocusEvent) => {
      existingOnBlur?.(e);
      closeNow();
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      existingOnKeyDown?.(e);
      if (e.key === "Escape" && open) {
        closeNow();
      }
    },
  });

  const portalNode =
    typeof document !== "undefined"
      ? createPortal(
          <AnimatePresence>
            {open && coords && (
              <div
                style={{
                  position: "fixed",
                  top: coords.top,
                  left: coords.left,
                  transform: `translate3d(${coords.tx}, ${coords.side === "top" ? "-100%" : "0%"}, 0)`,
                }}
                /* D5.2 (a11y): balon yalnız fare ile görünür (hover-only) — klavye/ekran
                   okuyucu zaten erişemiyor. Landmark dışı olduğu için `region` ihlali
                   veriyordu; aria-hidden ile sahte erişilebilirlik vaadi kaldırıldı.
                   Bilgi, tetikleyicinin kendi erişilebilir adında da var. */
                aria-hidden="true"
                className="pointer-events-none fixed z-[95] w-max max-w-[240px]"
              >
                <m.span
                  id={tooltipId}
                  role="tooltip"
                  data-testid="game-tooltip"
                  data-side={coords.side}
                  initial={{
                    opacity: 0,
                    scale: 0.96,
                    y: coords.side === "top" ? 3 : -3,
                  }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{
                    opacity: 0,
                    scale: 0.96,
                    y: coords.side === "top" ? 2 : -2,
                  }}
                  transition={{ duration: 0.12, ease: TAO_EASE_OUT }}
                  className={`block rounded-lg border bg-[#090c12]/95 px-2.5 py-1.5 text-left font-mono text-[10.5px] leading-snug font-medium text-zinc-100 backdrop-blur-md ${ACCENT_BORDER[accent]}`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span>{content}</span>
                    {shortcut && (
                      <kbd className="rounded border border-amber-400/35 bg-amber-500/15 px-1 py-0.5 font-mono text-[9px] font-black text-amber-200 uppercase">
                        {shortcut}
                      </kbd>
                    )}
                  </span>
                </m.span>
              </div>
            )}
          </AnimatePresence>,
          document.body,
        )
      : null;

  return (
    <span ref={anchorRef} className={`inline-flex ${className}`}>
      {enhancedChild}
      {portalNode}
    </span>
  );
};

interface GameTooltipInfoProps {
  content: React.ReactNode;
  label?: string;
  side?: GameTooltipSide;
  align?: GameTooltipAlign;
  accent?: GameTooltipAccent;
  className?: string;
}

/**
 * Touch-friendly info icon trigger for mobile + desktop.
 * Tap toggles focus so touch devices can inspect contextual help without native hover.
 */
export const GameTooltipInfo: React.FC<GameTooltipInfoProps> = ({
  content,
  label = "Bilgi",
  side = "top",
  align = "center",
  accent = "amber",
  className = "",
}) => {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const wasFocusedRef = useRef(false);
  return (
    <GameTooltip content={content} side={side} align={align} accent={accent} delayMs={80}>
      <button
        ref={btnRef}
        type="button"
        aria-label={label}
        onPointerDown={() => {
          wasFocusedRef.current = document.activeElement === btnRef.current;
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (wasFocusedRef.current) {
            btnRef.current?.blur();
          } else {
            btnRef.current?.focus();
          }
        }}
        className={`inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-700/80 bg-zinc-900/90 text-zinc-400 transition hover:border-amber-400/60 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${className}`}
      >
        <Info className="h-3 w-3" />
      </button>
    </GameTooltip>
  );
};
