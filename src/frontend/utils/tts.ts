/**
 * TAO — Provider-Agnostic AI Voice Facade (FAZ D2).
 * Backwards-compatible API wrapping VoiceOrchestrator:
 *   Tier 0: Pre-generated Turkish AI Voice Bank (/audio/voices/*.mp3) + real-time AnalyserNode lip-sync
 *   Tier 1: Optional Dynamic Edge TTS Adapter (ElevenLabs / Google Chirp 3 HD)
 *   Tier 2: Web Speech API offline fallback
 */

import {
  pickNonRepeatingStreetDelivery,
  StreetEventKind,
  StreetVoiceDelivery,
  TraderVoiceId,
  VoiceGender,
} from "./streetDialogue";
import {
  CHARACTER_VOICE_META,
  findStaticAiClip,
  VoiceEventKind,
} from "./voiceManifest";
import {
  voiceOrchestrator,
  VoicePriority,
  VoiceVerbosity,
} from "./voiceOrchestrator";

export type {
  StreetEventKind,
  StreetVoiceDelivery,
  TraderVoiceId,
  VoiceGender,
  VoicePriority,
  VoiceVerbosity,
};

export function unlockAudio(): boolean {
  return voiceOrchestrator.unlock();
}

export function isAudioUnlocked(): boolean {
  return voiceOrchestrator.isUnlocked();
}

export function setTtsEnabled(enabled: boolean): void {
  voiceOrchestrator.setEnabled(enabled);
}

export function isTtsEnabled(): boolean {
  return voiceOrchestrator.isEnabled();
}

export function stopSpeaking(): void {
  voiceOrchestrator.stopAll();
}

export function getVoiceVolume(): number {
  return voiceOrchestrator.getVolume();
}

export function setVoiceVolume(vol: number): void {
  voiceOrchestrator.setVolume(vol);
}

export function getVoiceVerbosity(): VoiceVerbosity {
  return voiceOrchestrator.getVerbosity();
}

export function setVoiceVerbosity(v: VoiceVerbosity): void {
  voiceOrchestrator.setVerbosity(v);
}

export function speakAs(
  character: TraderVoiceId,
  text: string,
  overrideProsody?: {
    pitch?: number;
    rate?: number;
    priority?: VoicePriority;
    eventKind?: VoiceEventKind | "custom";
  }
): void {
  voiceOrchestrator.enqueue({
    speaker: character,
    text,
    eventKind: overrideProsody?.eventKind ?? "custom",
    priority: overrideProsody?.priority ?? 1,
    pitch: overrideProsody?.pitch,
    rate: overrideProsody?.rate,
  });
}

/**
 * Preview a character's real AI Turkish signature voice clip immediately (used in HeroGate & Voice Studio).
 */
export function previewCharacterVoice(
  speaker: TraderVoiceId,
  eventKind?: VoiceEventKind
): void {
  voiceOrchestrator.unlock();
  const meta = CHARACTER_VOICE_META[speaker] ?? CHARACTER_VOICE_META.tefeci;
  const targetKind: VoiceEventKind =
    eventKind ?? (speaker === "tefeci" ? "enter_neighborhood" : "intro");
  const clip = findStaticAiClip(speaker, targetKind, 0);
  voiceOrchestrator.stopCurrent();
  voiceOrchestrator.enqueue({
    speaker,
    text: clip?.text ?? `${meta.name} hazır.`,
    eventKind: clip?.eventKind ?? targetKind,
    priority: 0,
    forceBypassCooldown: true,
    preferredStaticUrl: clip?.url ?? meta.introUrl,
  });
}

/**
 * Speak a guaranteed non-repeating street dialogue line through the 3-tier AI voice engine.
 * Automatically maps critical events (liquidation/whale) to P0_CRITICAL priority.
 */
export function speakStreetEvent(
  speaker: TraderVoiceId,
  eventKind: StreetEventKind,
  seedNumber: number,
  includeSpeakerPrefix = false
): StreetVoiceDelivery {
  const delivery = pickNonRepeatingStreetDelivery(
    speaker,
    eventKind,
    seedNumber,
    includeSpeakerPrefix
  );

  const staticClip = findStaticAiClip(speaker, eventKind, seedNumber);
  const priority: VoicePriority =
    eventKind === "liquidation" || eventKind === "enter_neighborhood"
      ? 0
      : eventKind === "debt_pressure" || eventKind === "wick_catch" || eventKind === "big_profit"
      ? 1
      : 2;

  voiceOrchestrator.enqueue({
    speaker,
    text: staticClip ? staticClip.text : delivery.text,
    eventKind,
    priority,
    seedNumber,
    pitch: delivery.pitch,
    rate: delivery.rate,
    preferredStaticUrl: staticClip?.url,
    forceBypassCooldown: eventKind === "enter_neighborhood",
  });

  return staticClip ? { ...delivery, text: staticClip.text } : delivery;
}
