import React, { useEffect, useRef, useState } from "react";
import {
  EXPRESSION_RING_STYLES,
  getTraderAvatarSrc,
  TraderExpression,
} from "../utils/avatars";
import { voiceBus } from "../utils/voiceBus";

interface CharacterAvatarProps {
  traderId: string;
  alt: string;
  expression?: TraderExpression;
  fear?: boolean;
  sizeClass?: string;
  roundedClass?: string;
  showExpressionBadge?: boolean;
  className?: string;
}

/**
 * FAZ C1 + C2: Living Character Avatar with Expression States & Real-Time Lip-Sync Feedback.
 * Subscribes directly to voiceBus amplitude (0fps idle when silent) to animate subtle vocal
 * cadence motion and live speaking equalizer bar over the portrait whenever this character speaks.
 */
const CharacterAvatarInner: React.FC<CharacterAvatarProps> = ({
  traderId,
  alt,
  expression,
  fear = false,
  sizeClass = "h-11 w-11",
  roundedClass = "rounded-xl",
  showExpressionBadge = false,
  className = "",
}) => {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const mouthBarRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const unsubState = voiceBus.subscribe((st) => {
      setIsSpeaking(st.speaking && st.speaker === traderId);
    });
    const unsubAmp = voiceBus.subscribeAmplitude((amp, sp) => {
      const active = sp === traderId && amp > 0.03;
      if (mouthBarRef.current) {
        mouthBarRef.current.style.opacity = active ? "1" : "0";
        mouthBarRef.current.style.transform = `scaleY(${(0.35 + amp * 1.15).toFixed(2)})`;
      }
      if (imgRef.current) {
        imgRef.current.style.transform = active
          ? `scale(${(1 + amp * 0.045).toFixed(3)}) translateY(${(-amp * 1.4).toFixed(1)}px)`
          : "scale(1) translateY(0px)";
      }
    });
    return () => {
      unsubState();
      unsubAmp();
    };
  }, [traderId]);

  const effectiveExp: TraderExpression = isSpeaking
    ? "talking"
    : expression ?? (fear ? "fear" : "idle");
  const ring = EXPRESSION_RING_STYLES[effectiveExp];
  const src = getTraderAvatarSrc(traderId, fear, effectiveExp);

  return (
    <div
      className={`relative shrink-0 overflow-hidden border-2 bg-zinc-950 transition-colors duration-200 ${sizeClass} ${roundedClass} ${ring.borderClass} ${className}`}
    >
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        className="h-full w-full object-cover transition-transform duration-75 will-change-transform"
        onError={(e) => {
          const el = e.currentTarget;
          if (!el.src.endsWith(`/avatars/${traderId}.webp`)) {
            el.src = `/avatars/${traderId}.webp`;
          }
        }}
      />

      {/* Lip-sync real-time vocal indicator bar at bottom of portrait when speaking */}
      <div
        ref={mouthBarRef}
        aria-hidden="true"
        className="pointer-events-none absolute right-1 bottom-0.5 left-1 flex h-1.5 origin-bottom items-end justify-center gap-0.5 opacity-0 transition-opacity duration-100"
      >
        <span className="h-full w-1 rounded-full bg-amber-300" />
        <span className="h-full w-1.5 rounded-full bg-amber-400" />
        <span className="h-full w-1 rounded-full bg-amber-300" />
      </div>

      {showExpressionBadge && effectiveExp !== "idle" && (
        <span
          className={`pointer-events-none absolute top-0.5 right-0.5 rounded px-1 py-0.5 font-mono text-[8px] font-black uppercase ${ring.badgeClass}`}
        >
          {ring.badgeText}
        </span>
      )}
    </div>
  );
};

export const CharacterAvatar = React.memo(CharacterAvatarInner);
