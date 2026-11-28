/**
 * FAZ D2: Provider-Agnostic Dynamic AI TTS Adapter (Tier 1).
 * Calls Supabase Edge Function `POST /tefeci-worker/tts` which routes to the configured
 * provider (ElevenLabs / Google Cloud Chirp 3 HD) with SHA-256 Supabase Storage caching.
 * Zero provider API keys ever live in the frontend bundle.
 */

import { TraderVoiceId } from "./streetDialogue";

export interface DynamicTtsAlignment {
  characters: string[];
  characterStartSeconds: number[];
  characterEndSeconds: number[];
}

export interface DynamicTtsResult {
  ok: true;
  audioUrl?: string;
  audioBase64?: string;
  contentType: string;
  provider: string;
  cached: boolean;
  alignment?: DynamicTtsAlignment;
}

export interface TtsProviderAdapter {
  readonly id: string;
  synthesize(req: {
    speaker: TraderVoiceId;
    text: string;
    emotion?: string;
    wantTimestamps?: boolean;
  }): Promise<DynamicTtsResult | null>;
}

const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/+$/, "") ?? "";
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? "";

class DynamicEdgeTtsAdapterImpl implements TtsProviderAdapter {
  readonly id = "supabase_edge_tts";
  /** Back off for 5 minutes if server reports no dynamic provider configured. */
  private disabledUntilMs = 0;

  async synthesize(req: {
    speaker: TraderVoiceId;
    text: string;
    emotion?: string;
    wantTimestamps?: boolean;
  }): Promise<DynamicTtsResult | null> {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
    if (Date.now() < this.disabledUntilMs) return null;

    const cleanText = req.text.trim().slice(0, 260);
    if (cleanText.length < 4) return null;

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);

    try {
      const resp = await fetch(`${SUPABASE_URL}/functions/v1/tefeci-worker/tts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify({
          speaker: req.speaker,
          text: cleanText,
          emotion: req.emotion ?? "neutral",
          wantTimestamps: req.wantTimestamps ?? true,
        }),
        signal: controller.signal,
      });

      if (!resp.ok) {
        if (resp.status === 404 || resp.status === 501 || resp.status === 503) {
          this.disabledUntilMs = Date.now() + 300_000;
        }
        return null;
      }

      const data = (await resp.json()) as {
        ok?: boolean;
        fallback?: string;
        audioUrl?: string;
        audioBase64?: string;
        contentType?: string;
        provider?: string;
        cached?: boolean;
        alignment?: DynamicTtsAlignment;
      };

      if (!data.ok || (!data.audioUrl && !data.audioBase64)) {
        if (data.fallback === "static_or_browser") {
          this.disabledUntilMs = Date.now() + 300_000;
        }
        return null;
      }

      return {
        ok: true,
        audioUrl: data.audioUrl,
        audioBase64: data.audioBase64,
        contentType: data.contentType ?? "audio/mpeg",
        provider: data.provider ?? "edge_ai",
        cached: Boolean(data.cached),
        alignment: data.alignment,
      };
    } catch {
      return null;
    } finally {
      window.clearTimeout(timer);
    }
  }
}

export const dynamicEdgeTtsAdapter: TtsProviderAdapter = new DynamicEdgeTtsAdapterImpl();
