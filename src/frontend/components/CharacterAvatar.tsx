import React, { useEffect, useRef, useState } from "react";
import {
  EXPRESSION_RING_STYLES,
  getTraderAvatarSrc,
  getTraderLipSyncSrc,
  LIPSYNC_FRAME_IDS,
  MouthState,
  preloadLipSyncFrames,
  TraderExpression,
} from "../utils/avatars";
import { cinematicDirector } from "../utils/cinematicDirector";
import { voiceBus } from "../utils/voiceBus";

interface CharacterAvatarProps {
  traderId: string;
  alt: string;
  expression?: TraderExpression;
  fear?: boolean;
  sizeClass?: string;
  roundedClass?: string;
  showExpressionBadge?: boolean;
  eager?: boolean;
  className?: string;
}

/**
 * FAZ C1 + C2: Living Character Avatar with Expression States & True 3-Frame Lip-Sync.
 * Subscribes directly to voiceBus (0fps idle when silent) to swap pixel-aligned
 * base / _talk_half.webp / _talk_open.webp frames driven by 300-3400Hz speech formant energy
 * or provider timestamp alignment, with 0px head jitter and zero React tree re-renders.
 */
const CharacterAvatarInner: React.FC<CharacterAvatarProps> = ({
  traderId,
  alt,
  expression,
  fear = false,
  sizeClass = "h-11 w-11",
  roundedClass = "rounded-xl",
  showExpressionBadge = false,
  eager = false,
  className = "",
}) => {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const mouthBarRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const lastFrameRef = useRef<MouthState>("closed");

  const effectiveExp: TraderExpression = isSpeaking
    ? "talking"
    : expression ?? (fear ? "fear" : "idle");
  const ring = EXPRESSION_RING_STYLES[effectiveExp];
  const restingSrc = getTraderAvatarSrc(traderId, fear, effectiveExp);
  const restingSrcRef = useRef<string>(restingSrc);
  restingSrcRef.current = restingSrc;

  useEffect(() => {
    const unsubState = voiceBus.subscribe((st) => {
      const speakingNow = st.speaking && st.speaker === traderId;
      setIsSpeaking(speakingNow);
      if (speakingNow) {
        preloadLipSyncFrames(traderId);
      } else if (imgRef.current && lastFrameRef.current !== "closed") {
        lastFrameRef.current = "closed";
        imgRef.current.src = restingSrcRef.current;
      }
    });

    const unsubAmp = voiceBus.subscribeAmplitude((amp, sp, mouthState) => {
      const active = sp === traderId && amp > 0.03;
      const reduced = cinematicDirector.getQuality() === "low";

      if (mouthBarRef.current) {
        mouthBarRef.current.style.opacity = active ? "1" : "0";
        mouthBarRef.current.style.transform = `scaleY(${(0.35 + amp * 1.15).toFixed(2)})`;
      }

      if (imgRef.current) {
        const nextMouth: MouthState = active && !reduced ? mouthState : "closed";
        if (LIPSYNC_FRAME_IDS.has(traderId) && nextMouth !== lastFrameRef.current) {
          lastFrameRef.current = nextMouth;
          const nextUrl =
            nextMouth === "closed"
              ? restingSrcRef.current
              : getTraderLipSyncSrc(traderId, nextMouth, fear, effectiveExp);
          if (!imgRef.current.src.endsWith(nextUrl)) {
            imgRef.current.src = nextUrl;
          }
        }
        imgRef.current.style.transform =
          active && !reduced
            ? `scale(${(1 + amp * 0.022).toFixed(3)})`
            : "scale(1)";
      }
    });

    return () => {
      unsubState();
      unsubAmp();
    };
  }, [traderId, fear, effectiveExp]);

  return (
    <div
      onMouseEnter={() => preloadLipSyncFrames(traderId)}
      className={`relative shrink-0 overflow-hidden border-2 bg-zinc-950 transition-colors duration-200 ${sizeClass} ${roundedClass} ${ring.borderClass} ${className}`}
    >
      <img
        ref={imgRef}
        src={restingSrc}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        className="h-full w-full object-cover transition-transform duration-75 will-change-transform"
        onError={(e) => {
          const el = e.currentTarget;
          if (!el.src.endsWith(`/avatars/${traderId}.webp`)) {
            el.src = `/avatars/${traderId}.webp`;
          }
        }}
      />

      {/* Real-time vocal equalizer indicator bar at bottom of portrait when speaking */}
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
