import React, { useEffect, useState } from "react";
import {
  CloudRain,
  Cpu,
  Mic,
  MicOff,
  Monitor,
  Play,
  Sliders,
  Smartphone,
  Square,
  Volume2,
  VolumeX,
  Waves,
} from "lucide-react";
import { ambientAudio } from "../utils/ambientAudio";
import { BottomSheet } from "./BottomSheet";
import { CharacterAvatar } from "./CharacterAvatar";
import {
  CHARACTER_VOICE_META,
  getClipsForSpeaker,
  STATIC_AI_VOICE_CLIPS,
} from "../utils/voiceManifest";
import {
  getVoiceVerbosity,
  getVoiceVolume,
  previewCharacterVoice,
  setVoiceVerbosity,
  setVoiceVolume,
  stopSpeaking,
  TraderVoiceId,
  VoiceVerbosity,
} from "../utils/tts";
import { voiceBus } from "../utils/voiceBus";
import { cinematicDirector, QualityTier } from "../utils/cinematicDirector";
import { hapticShort } from "../utils/haptics";

interface AudioVisualSettingsSheetProps {
  open: boolean;
  onClose: () => void;
  sfxOn: boolean;
  ttsOn: boolean;
  hapticsOn: boolean;
  shakeOn: boolean;
  crtOn: boolean;
  onToggleSfx: () => void;
  onToggleTts: () => void;
  onToggleHaptics: () => void;
  onToggleShake: () => void;
  onToggleCrt: () => void;
}

const CAST_ORDER: TraderVoiceId[] = ["selo", "mehmet", "nuri", "kemal", "sevil", "tefeci"];

/**
 * FAZ A3 + D4: Unified AI Voice Studio, Audio Mixer & Graphics Quality Settings Drawer.
 * Lets users audition all 6 bespoke Turkish AI character voices, configure verbosity,
 * adjust voice volume, and pick High/Balanced/Low graphics quality for mobile battery safety.
 */
export const AudioVisualSettingsSheet: React.FC<AudioVisualSettingsSheetProps> = ({
  open,
  onClose,
  sfxOn,
  ttsOn,
  hapticsOn,
  shakeOn,
  crtOn,
  onToggleSfx,
  onToggleTts,
  onToggleHaptics,
  onToggleShake,
  onToggleCrt,
}) => {
  const [volume, setVolumeState] = useState<number>(() => getVoiceVolume());
  const [ambientOn, setAmbientOn] = useState<boolean>(() => ambientAudio.isEnabled());
  const [ambientVol, setAmbientVol] = useState<number>(() => ambientAudio.getVolume());
  const [verbosity, setVerbosityState] = useState<VoiceVerbosity>(() =>
    getVoiceVerbosity()
  );
  const [quality, setQualityState] = useState<QualityTier>(() =>
    cinematicDirector.getQuality()
  );
  const [activeSpeaker, setActiveSpeaker] = useState<TraderVoiceId | null>(null);
  const [activeSource, setActiveSource] = useState<string>("ai_bank");
  const [measuredFps, setMeasuredFps] = useState<number>(60);
  const [edgeStatus, setEdgeStatus] = useState<{
    checked: boolean;
    online: boolean;
    googleChirp3: boolean;
    elevenlabs: boolean;
    cacheBucket: string;
  }>({
    checked: false,
    online: false,
    googleChirp3: false,
    elevenlabs: false,
    cacheBucket: "tts-cache",
  });

  useEffect(() => {
    const u1 = voiceBus.subscribe((s) => {
      setActiveSpeaker(s.speaking ? s.speaker : null);
      if (s.speaking) setActiveSource(s.source);
    });
    const u2 = cinematicDirector.subscribeQuality(setQualityState);
    const u3 = ambientAudio.subscribe(() => {
      setAmbientOn(ambientAudio.isEnabled());
      setAmbientVol(ambientAudio.getVolume());
    });
    return () => {
      u1();
      u2();
      u3();
    };
  }, []);

  // TODO-016: Lightweight live FPS meter running ONLY while the Studio Drawer is open
  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    let frames = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      frames += 1;
      if (now - lastTs >= 650) {
        const fps = Math.round((frames * 1000) / (now - lastTs));
        setMeasuredFps(Math.min(120, Math.max(1, fps)));
        frames = 0;
        lastTs = now;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [open]);

  // Wave 4 (#4): Live Tier-1 Edge TTS Provider Status Probe when drawer opens
  useEffect(() => {
    if (!open) return;
    let active = true;
    const base =
      (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/+$/, "") ||
      "https://fahpgqokdojjxxotfgig.supabase.co";
    fetch(`${base}/functions/v1/tefeci-tts`, { headers: { Accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setEdgeStatus({
          checked: true,
          online: data.status === "ok",
          googleChirp3: Boolean(data.providersConfigured?.google_chirp3),
          elevenlabs: Boolean(data.providersConfigured?.elevenlabs),
          cacheBucket: String(data.cacheBucket || "tts-cache"),
        });
      })
      .catch(() => {
        if (!active) return;
        setEdgeStatus((prev) => ({ ...prev, checked: true, online: false }));
      });
    return () => {
      active = false;
    };
  }, [open]);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="AI Ses Stüdyosu & Görsel Kalite"
      subtitle="6 benzersiz Türkçe AI ses kimliği · Grafik performans bütçesi"
      icon={<Sliders className="h-5 w-5 text-amber-400" />}
      accentClass="border-amber-500/45"
      maxWidthClass="sm:max-w-2xl"
    >
      <div className="space-y-5">
        {/* 1. AI Voice Studio — 6-Character Multi-Emotion Audition & Comparison Grid */}
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-display text-xs font-black tracking-wider text-amber-300 uppercase">
                Karakter AI Ses Stüdyosu ({STATIC_AI_VOICE_CLIPS.length} Stüdyo Klip · 3-Kare Lip-Sync)
              </h4>
              <p className="font-mono text-[10px] text-zinc-400">
                Aktif Motor:{" "}
                <span className="text-emerald-300">
                  {activeSource === "ai_dynamic"
                    ? "CANLI EDGE AI (SHA-256 ÖNBELLEK)"
                    : activeSource === "browser_fallback"
                      ? "TARAYICI YEDEK"
                      : "STÜDYO AI BANKA (0ms GECİKME)"}
                </span>
              </p>
            </div>
            {activeSpeaker && (
              <button
                type="button"
                onClick={() => {
                  hapticShort();
                  stopSpeaking();
                }}
                className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg border border-rose-500/50 bg-rose-950/50 px-2.5 font-mono text-[10px] font-bold text-rose-200 hover:bg-rose-900/50"
              >
                <Square className="h-3 w-3 fill-current" />
                Sustur
              </button>
            )}
          </div>

          {/* Tier-1 Dynamic AI Voice Edge Probe Badge */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800/90 bg-black/55 px-3 py-2 font-mono text-[10px]">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-bold ${
                  edgeStatus.online
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-zinc-800 text-zinc-400"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    edgeStatus.online ? "bg-emerald-400" : "bg-zinc-500"
                  }`}
                />
                Edge TTS: {edgeStatus.checked ? (edgeStatus.online ? "CANLI" : "BEKLEMEDE") : "KONTROL..."}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 font-bold ${
                  edgeStatus.googleChirp3
                    ? "bg-cyan-500/20 text-cyan-200"
                    : "bg-zinc-900 text-zinc-400"
                }`}
              >
                Google Chirp 3: {edgeStatus.googleChirp3 ? "AKTİF" : "STÜDYO BANKA YEDEKLİ"}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 font-bold ${
                  edgeStatus.elevenlabs
                    ? "bg-purple-500/20 text-purple-200"
                    : "bg-zinc-900 text-zinc-400"
                }`}
              >
                ElevenLabs: {edgeStatus.elevenlabs ? "AKTİF" : "HAZIR"}
              </span>
            </div>
            <span className="text-[9px] text-zinc-500">
              Önbellek: {edgeStatus.cacheBucket}
            </span>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {CAST_ORDER.map((id) => {
              const meta = CHARACTER_VOICE_META[id];
              const clips = getClipsForSpeaker(id);
              const isPlaying = activeSpeaker === id;
              return (
                <div
                  key={id}
                  className={`flex flex-col gap-2 rounded-xl border p-2.5 transition ${
                    isPlaying
                      ? "border-amber-400/70 bg-amber-950/25"
                      : "border-zinc-800/90 bg-zinc-950/80"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <CharacterAvatar
                        traderId={id}
                        alt={meta.name}
                        sizeClass="h-11 w-11"
                        roundedClass="rounded-lg"
                      />
                      <div className="min-w-0">
                        <div
                          className="truncate font-display text-xs font-black uppercase"
                          style={{ color: meta.accentHex }}
                        >
                          {meta.name}
                        </div>
                        <div className="truncate font-mono text-[10px] text-zinc-400">
                          {meta.style}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        hapticShort();
                        if (isPlaying) {
                          stopSpeaking();
                        } else {
                          previewCharacterVoice(id);
                        }
                      }}
                      className={`inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2.5 font-mono text-[10px] font-black uppercase transition active:scale-95 ${
                        isPlaying
                          ? "border-rose-400/60 bg-rose-500/20 text-rose-200"
                          : "border-amber-500/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                      }`}
                    >
                      {isPlaying ? (
                        <>
                          <Square className="h-3 w-3 fill-current" />
                          Dur
                        </>
                      ) : (
                        <>
                          <Play className="h-3 w-3 fill-current" />
                          Dinle
                        </>
                      )}
                    </button>
                  </div>

                  {/* Multi-emotion audition chips for this character */}
                  <div className="flex flex-wrap gap-1 border-t border-zinc-800/70 pt-2">
                    {clips.map((clip) => (
                      <button
                        key={clip.url}
                        type="button"
                        onClick={() => {
                          hapticShort();
                          previewCharacterVoice(id, clip.eventKind);
                        }}
                        className="cursor-pointer rounded border border-zinc-800 bg-zinc-900/90 px-1.5 py-0.5 font-mono text-[9px] font-bold text-zinc-300 transition hover:border-amber-500/50 hover:text-amber-200 active:scale-95"
                      >
                        {clip.labelTr ?? clip.eventKind}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 2. Voice Mixer & Announcement Density */}
        <section className="rounded-xl border border-zinc-800/90 bg-zinc-950/80 p-3 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-display font-bold text-zinc-200 uppercase">
              AI Ses Düzeyi
            </span>
            <span className="font-mono font-bold text-amber-300">
              %{Math.round(volume * 100)}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(volume * 100)}
            onChange={(e) => {
              const v = Number(e.target.value) / 100;
              setVolumeState(v);
              setVoiceVolume(v);
            }}
            aria-label="AI ses düzeyi"
            className="h-7 w-full accent-amber-500"
          />

          {/* Wave 5B: Procedural Rainy Istanbul & Kahvehane Tea-Glass Ambient Soundscape */}
          <div className="rounded-xl border border-cyan-500/25 bg-black/55 p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CloudRain className="h-4 w-4 text-cyan-300" />
                <div>
                  <div className="font-display text-[11px] font-black text-cyan-100 uppercase">
                    Kahvehane &amp; Yağmur Ambiyansı
                  </div>
                  <div className="font-mono text-[9px] text-zinc-400">
                    İstanbul gece yağmuru + çay bardağı tınısı (0 KB Web Audio)
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-pressed={ambientOn}
                onClick={() => {
                  hapticShort();
                  ambientAudio.setEnabled(!ambientOn);
                }}
                className={`min-h-[34px] cursor-pointer rounded-lg border px-2.5 font-mono text-[10px] font-black uppercase transition active:scale-95 ${
                  ambientOn
                    ? "border-cyan-400/70 bg-cyan-500/20 text-cyan-100"
                    : "border-zinc-700 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {ambientOn ? "AÇIK" : "KAPALI"}
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={5}
                max={100}
                value={Math.round(ambientVol * 100)}
                onChange={(e) => {
                  const v = Number(e.target.value) / 100;
                  ambientAudio.setVolume(v);
                }}
                aria-label="Ambiyans ses düzeyi"
                className="h-5 w-full accent-cyan-400"
              />
              <span className="w-9 text-right font-mono text-[10px] font-bold text-cyan-300">
                %{Math.round(ambientVol * 100)}
              </span>
            </div>
          </div>

          <div>
            <div className="mb-1.5 font-mono text-[10px] font-bold text-zinc-400 uppercase">
              Otomatik Seslendirme Yoğunluğu (Gürültü Kontrolü)
            </div>
            <div className="grid grid-cols-3 gap-1.5 font-mono text-[10px]">
              {(
                [
                  { id: "critical", label: "Sadece Kritik", sub: "Balina & Liq" },
                  { id: "balanced", label: "Dengeli", sub: "Önerilen" },
                  { id: "full", label: "Tam Sohbet", sub: "Tüm Olaylar" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    hapticShort();
                    setVerbosityState(opt.id);
                    setVoiceVerbosity(opt.id);
                  }}
                  className={`min-h-[44px] cursor-pointer rounded-lg border px-2 py-1.5 text-center transition ${
                    verbosity === opt.id
                      ? "border-amber-400/70 bg-amber-500/15 text-amber-200"
                      : "border-zinc-800 bg-black/50 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <div className="font-bold">{opt.label}</div>
                  <div className="text-[9px] opacity-75">{opt.sub}</div>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Graphics Quality Tier & Toggles */}
        <section className="rounded-xl border border-zinc-800/90 bg-zinc-950/80 p-3 space-y-3">
          <div className="flex items-center gap-1.5 font-display text-xs font-black text-sky-300 uppercase">
            <Cpu className="h-4 w-4" />
            Görsel Kalite &amp; Mobil Performans Kademesi
          </div>
          <div className="grid grid-cols-3 gap-1.5 font-mono text-[10px]">
            {(
              [
                { id: "high", label: "Yüksek (AAA)", sub: "Parçacık + Sahne" },
                { id: "balanced", label: "Dengeli", sub: "Mobil Önerilen" },
                { id: "low", label: "Düşük Güç", sub: "Pil & Reduced Motion" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  hapticShort();
                  cinematicDirector.setQuality(opt.id);
                }}
                className={`min-h-[44px] cursor-pointer rounded-lg border px-2 py-1.5 text-center transition ${
                  quality === opt.id
                    ? "border-sky-400/70 bg-sky-500/15 text-sky-200"
                    : "border-zinc-800 bg-black/50 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <div className="font-bold">{opt.label}</div>
                <div className="text-[9px] opacity-75">{opt.sub}</div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-[11px] sm:grid-cols-5">
            <button
              type="button"
              onClick={onToggleTts}
              className={`flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 font-bold ${
                ttsOn
                  ? "border-amber-500/60 bg-amber-500/15 text-amber-200"
                  : "border-zinc-800 bg-black/50 text-zinc-500"
              }`}
            >
              {ttsOn ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
              AI Ses
            </button>
            <button
              type="button"
              onClick={onToggleSfx}
              className={`flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 font-bold ${
                sfxOn
                  ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-200"
                  : "border-zinc-800 bg-black/50 text-zinc-500"
              }`}
            >
              {sfxOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              SFX
            </button>
            <button
              type="button"
              onClick={onToggleHaptics}
              className={`flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 font-bold ${
                hapticsOn
                  ? "border-cyan-500/60 bg-cyan-500/15 text-cyan-200"
                  : "border-zinc-800 bg-black/50 text-zinc-500"
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              Titreşim
            </button>
            <button
              type="button"
              onClick={onToggleShake}
              className={`flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 font-bold ${
                shakeOn
                  ? "border-orange-500/60 bg-orange-500/15 text-orange-200"
                  : "border-zinc-800 bg-black/50 text-zinc-500"
              }`}
            >
              <Waves className="h-3.5 w-3.5" />
              Sarsıntı
            </button>
            <button
              type="button"
              onClick={onToggleCrt}
              className={`col-span-2 flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 font-bold sm:col-span-1 ${
                crtOn
                  ? "border-violet-500/60 bg-violet-500/15 text-violet-200"
                  : "border-zinc-800 bg-black/50 text-zinc-500"
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              CRT
            </button>
          </div>

          {/* TODO-016: Live Runtime Performance Telemetry & Keyboard Shortcuts */}
          <div className="mt-2 grid gap-2 border-t border-zinc-800/80 pt-2.5 font-mono text-[10px] sm:grid-cols-2">
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-zinc-800 bg-black/60 px-2.5 py-2">
              <span className="text-zinc-500 uppercase">Canlı FPS:</span>
              <span
                className={`font-black tabular-nums ${
                  measuredFps >= 50
                    ? "text-emerald-400"
                    : measuredFps >= 30
                    ? "text-amber-300"
                    : "text-rose-400"
                }`}
              >
                {measuredFps} FPS
              </span>
              <span className="text-zinc-600">·</span>
              <span className="text-zinc-400">
                DPR {Math.min(2, typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1).toFixed(1)}x
              </span>
              <span className="text-zinc-600">·</span>
              <span className="text-sky-300 uppercase">{quality}</span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-zinc-800 bg-black/60 px-2.5 py-2 text-zinc-400">
              <span className="text-zinc-500 uppercase">Kısayollar:</span>
              <div className="flex flex-wrap items-center gap-1">
                <kbd className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[9px] font-bold text-zinc-200">
                  1–5
                </kbd>
                <span>Odalar</span>
                <kbd className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[9px] font-bold text-zinc-200">
                  M
                </kbd>
                <span>Ses</span>
                <kbd className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[9px] font-bold text-zinc-200">
                  S
                </kbd>
                <span>Stüdyo</span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </BottomSheet>
  );
};
