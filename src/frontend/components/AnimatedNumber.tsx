import React, { useEffect, useRef, useState } from "react";

interface AnimatedNumberProps {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  className?: string;
}

/**
 * FAZ B4 + FAZ 6: Data-Triggered Tabular Numeric Counter.
 * Smoothly interpolates real numeric transitions and flashes subtle semantic tint ONLY on value change.
 */
export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  prefix = "",
  suffix = "",
  decimals = 2,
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
    const duration = 360;
    const startMs = performance.now();
    let rafId = 0;

    const step = (now: number) => {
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

    rafId = window.requestAnimationFrame(step);
    const clearTone = window.setTimeout(() => setDeltaSign(null), 550);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(clearTone);
    };
  }, [value]);

  const formatted = display.toLocaleString("en-US", {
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
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};
