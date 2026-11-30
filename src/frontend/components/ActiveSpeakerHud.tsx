import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { ChevronDown, ChevronUp, FileText, VolumeX } from "lucide-react";
import { ActiveVoiceState, voiceBus } from "../utils/voiceBus";
import { CHARACTER_VOICE_META } from "../utils/voiceManifest";
import { stopSpeaking, TraderVoiceId } from "../utils/tts";
import { CharacterAvatar } from "./CharacterAvatar";
import { GameTooltip } from "./GameTooltip";
import { hapticShort } from "../utils/haptics";

const BAR_WEIGHTS = [0.45, 0.78, 1.0, 0.9, 1.0, 0.72, 0.42];

interface ActiveSpeakerHudProps {
  onOpenDossier?: (traderId: TraderVoiceId) => void;
}

/**
 * FAZ C2 + D2 + TODO-015 + TODO-VIS-002:
 * Non-occluding Compact Radio Speaker HUD.
 * - Desktop: docked bottom-right (clear of left candlestick chart & radar labels) with 1-click minimize.
 * - Mobile: slim 48px single-row radio strip above BottomNav (clear of raised 2.5D Kahvehane seats),
 *   tap to expand full quote or mute instantly.
 */
export const ActiveSpeakerHud: React.FC<ActiveSpeakerHudProps> = ({
  onOpenDossier,
}) => {
  const [voiceState, setVoiceState] = useState<ActiveVoiceState>(() =>
    voiceBus.getState()
  );
  const [expanded, setExpanded] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);

  useEffect(() => {
    const unsubState = voiceBus.subscribe((next) => {
      setVoiceState(next);
      if (!next.speaking) {
        setExpanded(false);
      }
    });
    const unsubAmp = voiceBus.subscribeAmplitude((amp) => {
      BAR_WEIGHTS.forEach((weight, i) => {
        const el = barRefs.current[i];
        if (!el) return;
        const wave = Math.max(0.18, Math.min(1, amp * weight + (amp > 0.04 ? 0.14 : 0)));
        el.style.transform = `scaleY(${wave.toFixed(2)})`;
      });
    });
    return () => {
      unsubState();
      unsubAmp();
    };
  }, []);

  const speaker = voiceState.speaker;
  const meta = speaker ? CHARACTER_VOICE_META[speaker] : null;

  return (
    <AnimatePresence>
      {voiceState.speaking && speaker && meta && (
        <m.aside
          key={`${speaker}-${voiceState.startedAtMs}`}
          initial={{ opacity: 0, y: 14, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.96 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          aria-live="polite"
          style={{ borderColor: `${meta.accentHex}88` }}
          className={
            minimized
              ? "fixed right-3 bottom-[72px] z-40 flex items-center gap-2 rounded-full border bg-[#090b10]/95 px-2 py-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.75)] backdrop-blur-md lg:right-5 lg:bottom-4"
              : "fixed right-2.5 bottom-[72px] left-2.5 z-40 mx-auto flex max-w-md items-center gap-2 rounded-2xl border bg-[#090b10]/95 px-2.5 py-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.78)] backdrop-blur-md lg:right-5 lg:bottom-4 lg:left-auto lg:mx-0 lg:w-[356px]"
          }
        >
          <CharacterAvatar
            traderId={speaker}
            alt={meta.name}
            expression="talking"
            sizeClass={minimized ? "h-8 w-8" : "h-9 w-9 sm:h-10 sm:w-10"}
            roundedClass={minimized ? "rounded-full" : "rounded-xl"}
          />

          {!minimized ? (
            <button
              type="button"
              onClick={() => {
                hapticShort();
                setExpanded((e) => !e);
              }}
              className="min-w-0 flex-1 cursor-pointer text-left"
              title={expanded ? "Altyazıyı daralt" : "Tam altyazıyı gör"}
            >
              <div className="flex items-center gap-1.5">
                <span
                  className="font-display truncate text-[11px] font-black tracking-wide uppercase"
                  style={{ color: meta.accentHex }}
                >
                  {meta.name}
                </span>
                <span
                  className={`shrink-0 rounded px-1 py-0.5 font-mono text-[8px] font-bold uppercase ${
                    voiceState.source === "browser_fallback"
                      ? "border border-zinc-700 bg-zinc-900 text-zinc-400"
                      : "border border-emerald-500/40 bg-emerald-950/50 text-emerald-300"
                  }`}
                >
                  {voiceState.source === "browser_fallback" ? "YEDEK" : "AI SES"}
                </span>

                {/* Real-time 7-bar audio waveform */}
                <div className="ml-auto flex h-3.5 items-end gap-0.5" aria-hidden="true">
                  {BAR_WEIGHTS.map((_, i) => (
                    <span
                      key={i}
                      ref={(el) => {
                        barRefs.current[i] = el;
                      }}
                      className="h-3 w-0.5 origin-bottom rounded-full transition-transform duration-75 sm:w-1"
                      style={{
                        backgroundColor: meta.accentHex,
                        transform: "scaleY(0.22)",
                      }}
                    />
                  ))}
                </div>
              </div>

              <p
                className={`mt-0.5 text-[11px] leading-snug text-zinc-200 ${
                  expanded ? "line-clamp-4" : "truncate"
                }`}
              >
                &ldquo;{voiceState.text}&rdquo;
              </p>
            </button>
          ) : (
            <div className="flex h-3.5 items-end gap-0.5 pr-1" aria-hidden="true">
              {BAR_WEIGHTS.slice(0, 5).map((_, i) => (
                <span
                  key={i}
                  ref={(el) => {
                    barRefs.current[i] = el;
                  }}
                  className="h-3 w-1 origin-bottom rounded-full transition-transform duration-75"
                  style={{
                    backgroundColor: meta.accentHex,
                    transform: "scaleY(0.28)",
                  }}
                />
              ))}
            </div>
          )}

          <div className="flex shrink-0 items-center gap-1">
            {!minimized && onOpenDossier && speaker !== "tefeci" && (
              <GameTooltip align="end" content={`${meta.name} istihbarat dosyasını aç`}>
                <button
                  type="button"
                  onClick={() => {
                    hapticShort();
                    onOpenDossier(speaker);
                  }}
                  aria-label={`${meta.name} dosyasını aç`}
                  className="flex min-h-[36px] cursor-pointer items-center gap-1 rounded-lg border border-amber-500/45 bg-amber-500/15 px-2 font-mono text-[10px] font-black text-amber-200 uppercase transition hover:bg-amber-500/25 active:scale-95"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Dosya</span>
                </button>
              </GameTooltip>
            )}
            <GameTooltip align="end" content={minimized ? "Genişlet" : "Küçült"}>
              <button
                type="button"
                onClick={() => {
                  hapticShort();
                  setMinimized((mState) => !mState);
                }}
                aria-expanded={!minimized}
                aria-label={minimized ? "Konuşma çubuğunu genişlet" : "Konuşma çubuğunu küçült"}
                className="flex min-h-[36px] min-w-[34px] cursor-pointer items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 transition hover:text-zinc-100 active:scale-95"
              >
                {minimized ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            </GameTooltip>
            <GameTooltip align="end" accent="rose" content="Sesi sustur">
              <button
                type="button"
                onClick={() => {
                  hapticShort();
                  stopSpeaking();
                }}
                aria-label="Sesi sustur"
                className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-300 transition hover:border-red-500/50 hover:text-red-300 active:scale-95"
              >
                <VolumeX className="h-3.5 w-3.5" />
              </button>
            </GameTooltip>
          </div>
        </m.aside>
      )}
    </AnimatePresence>
  );
};
