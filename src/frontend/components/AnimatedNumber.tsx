import React, { useEffect, useRef, useState } from "react";

interface AnimatedNumberProps {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  showSign?: boolean;
  className?: string;
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * FAZ B4 + FAZ 6 + TODO-VIS-014: Data-Triggered Tabular Numeric Counter.
 * Smoothly interpolates real numeric transitions, snaps cleanly under prefers-reduced-motion,
 * and flashes subtle semantic tint ONLY on value change.
 */
export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  prefix = "",
  suffix = "",
  decimals = 2,
  showSign = false,
  className = "",
}) => {
  const [display, setDisplay] = useState<number>(value);
  const [deltaSign, setDeltaSign] = useState<"up" | "down" | null>(null);
  const displayRef = useRef<number>(value);

  useEffect(() => {
    const startVal = displayRef.current;
    const diff = value - startVal;
    if (Math.abs(diff) < 1e-6) return;

    setDeltaSign(diff > 0 ? "up" : "down");

    if (prefersReducedMotion() || (typeof document !== "undefined" && document.hidden)) {
      displayRef.current = value;
      setDisplay(value);
      const clearTone = window.setTimeout(() => setDeltaSign(null), 300);
      return () => window.clearTimeout(clearTone);
    }

    const duration = 360;
    const startMs = performance.now();
    let rafId = 0;

    const snapFinal = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      displayRef.current = value;
      setDisplay(value);
    };

    const step = (now: number) => {
      rafId = 0;
      if (typeof document !== "undefined" && document.hidden) {
        snapFinal();
        return;
      }
      const p = Math.min(1, (now - startMs) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const cur = startVal + diff * eased;
      displayRef.current = cur;
      setDisplay(cur);
      if (p < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        displayRef.current = value;
      }
    };

    const onVis = () => {
      if (document.hidden) snapFinal();
    };
    document.addEventListener("visibilitychange", onVis);
    rafId = window.requestAnimationFrame(step);
    const clearTone = window.setTimeout(() => setDeltaSign(null), 550);

    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(clearTone);
    };
  }, [value]);

  const absValue = showSign ? Math.abs(display) : display;
  const signPrefix = showSign ? (display >= 0 ? "+" : "-") : "";
  const formatted = absValue.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return (
    <span
      className={`font-mono tabular-nums transition-colors duration-300 ${
        deltaSign === "up"
          ? "text-emerald-300"
          : deltaSign === "down"
          ? "text-rose-300"
          : ""
      } ${className}`}
    >
      {signPrefix}
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};
