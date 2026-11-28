import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { FileText, Volume2, VolumeX } from "lucide-react";
import { ActiveVoiceState, voiceBus } from "../utils/voiceBus";
import { CHARACTER_VOICE_META } from "../utils/voiceManifest";
import { stopSpeaking, TraderVoiceId } from "../utils/tts";
import { CharacterAvatar } from "./CharacterAvatar";
import { hapticShort } from "../utils/haptics";

const BAR_WEIGHTS = [0.45, 0.78, 1.0, 0.9, 1.0, 0.72, 0.42];

interface ActiveSpeakerHudProps {
  onOpenDossier?: (traderId: TraderVoiceId) => void;
}

/**
 * FAZ C2 + D2 + TODO-015: Floating Active Speaker HUD with Live Web Audio AnalyserNode Waveform,
 * Speaker-Tinted Accent Rim, 1-Click Dossier Jump & Mute Control.
 */
export const ActiveSpeakerHud: React.FC<ActiveSpeakerHudProps> = ({
  onOpenDossier,
}) => {
  const [voiceState, setVoiceState] = useState<ActiveVoiceState>(() =>
    voiceBus.getState()
  );
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);

  useEffect(() => {
    const unsubState = voiceBus.subscribe(setVoiceState);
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
          initial={{ opacity: 0, y: 18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.96 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          aria-live="polite"
          style={{ borderColor: `${meta.accentHex}88` }}
          className="fixed right-3 bottom-20 left-3 z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl border bg-[#090b10]/95 p-2.5 shadow-[0_12px_40px_rgba(0,0,0,0.75)] backdrop-blur-md lg:right-auto lg:bottom-5 lg:left-5 lg:mx-0"
        >
          <CharacterAvatar
            traderId={speaker}
            alt={meta.name}
            expression="talking"
            sizeClass="h-12 w-12"
            roundedClass="rounded-xl"
          />

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="font-display text-xs font-black tracking-wide uppercase"
                style={{ color: meta.accentHex }}
              >
                {meta.name}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase ${
                  voiceState.source === "browser_fallback"
                    ? "border border-zinc-700 bg-zinc-900 text-zinc-400"
                    : "border border-emerald-500/40 bg-emerald-950/50 text-emerald-300"
                }`}
              >
                {voiceState.source === "browser_fallback" ? "YEDEK SES" : "AI SES"}
              </span>

              {/* Real-time 7-bar audio waveform */}
              <div className="ml-auto flex h-4 items-end gap-0.5" aria-hidden="true">
                {BAR_WEIGHTS.map((_, i) => (
                  <span
                    key={i}
                    ref={(el) => {
                      barRefs.current[i] = el;
                    }}
                    className="h-3.5 w-1 origin-bottom rounded-full transition-transform duration-75"
                    style={{
                      backgroundColor: meta.accentHex,
                      transform: "scaleY(0.22)",
                    }}
                  />
                ))}
              </div>
            </div>

            <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-zinc-200">
              &ldquo;{voiceState.text}&rdquo;
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {onOpenDossier && speaker !== "tefeci" && (
              <button
                type="button"
                onClick={() => {
                  hapticShort();
                  onOpenDossier(speaker);
                }}
                title={`${meta.name} istihbarat dosyasını aç`}
                aria-label={`${meta.name} dosyasını aç`}
                className="flex min-h-[38px] cursor-pointer items-center gap-1 rounded-xl border border-amber-500/45 bg-amber-500/15 px-2 font-mono text-[10px] font-black text-amber-200 uppercase transition hover:bg-amber-500/25 active:scale-95"
              >
                <FileText className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Dosya</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                hapticShort();
                stopSpeaking();
              }}
              title="Konuşmayı sustur"
              aria-label="Konuşmayı sustur"
              className="flex min-h-[38px] min-w-[38px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-zinc-700/80 bg-zinc-900 text-zinc-300 transition hover:border-rose-500/60 hover:text-rose-300 active:scale-95"
            >
              {voiceState.speaking ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
          </div>
        </m.aside>
      )}
    </AnimatePresence>
  );
};
