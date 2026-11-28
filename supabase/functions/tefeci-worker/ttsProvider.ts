/**
 * FAZ D2: Provider-Agnostic Dynamic AI TTS Router & SHA-256 Supabase Storage Cache.
 * Supports switching providers via `TTS_PRIMARY_PROVIDER` env ("elevenlabs" | "google_chirp3")
 * without touching application code. Never exposes API keys to the browser.
 *
 * Security & Budget Controls:
 *  - Max 260 characters per request
 *  - Deterministic SHA-256 cache key in Supabase Storage bucket `tts-cache` (never synthesizes same text twice)
 *  - In-memory daily character cap (`TTS_DAILY_CHAR_CAP`, default 25_000)
 *  - Graceful `{ ok: false, fallback: "static_or_browser" }` when no provider key is configured
 */

export interface TtsRequestBody {
  speaker: string;
  text: string;
  emotion?: string;
  wantTimestamps?: boolean;
}

export interface AlignmentPayload {
  characters: string[];
  characterStartSeconds: number[];
  characterEndSeconds: number[];
}

export interface TtsRouteResponse {
  ok: boolean;
  fallback?: "static_or_browser";
  reason?: string;
  provider?: string;
  cached?: boolean;
  audioUrl?: string;
  audioBase64?: string;
  contentType?: string;
  alignment?: AlignmentPayload;
}

const VALID_SPEAKERS = new Set(["selo", "mehmet", "nuri", "kemal", "sevil", "tefeci"]);

/** Default Google Cloud Chirp 3: HD Turkish (tr-TR) voice mapping per character. */
const GOOGLE_CHIRP3_VOICE_MAP: Record<string, string> = {
  selo: "tr-TR-Chirp3-HD-Puck",
  mehmet: "tr-TR-Chirp3-HD-Alnilam",
  nuri: "tr-TR-Chirp3-HD-Iapetus",
  kemal: "tr-TR-Chirp3-HD-Charon",
  sevil: "tr-TR-Chirp3-HD-Kore",
  tefeci: "tr-TR-Chirp3-HD-Enceladus",
};

let dailyUsageDay = "";
let dailyCharCount = 0;

function getTodayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function uint8ToBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

async function lookupStorageCache(
  supabaseUrl: string,
  serviceKey: string,
  objectPath: string
): Promise<string | null> {
  if (!supabaseUrl || !serviceKey) return null;
  const publicUrl = `${supabaseUrl}/storage/v1/object/public/tts-cache/${objectPath}`;
  try {
    const head = await fetch(publicUrl, { method: "HEAD" });
    if (head.ok) return publicUrl;
    return null;
  } catch {
    return null;
  }
}

async function storeInStorageCache(
  supabaseUrl: string,
  serviceKey: string,
  objectPath: string,
  bytes: Uint8Array,
  contentType: string
): Promise<string | null> {
  if (!supabaseUrl || !serviceKey) return null;
  try {
    const res = await fetch(
      `${supabaseUrl}/storage/v1/object/tts-cache/${objectPath}`,
      {
        method: "POST",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": contentType,
          "x-upsert": "true",
          "cache-control": "31536000",
        },
        body: bytes,
      }
    );
    if (!res.ok) return null;
    return `${supabaseUrl}/storage/v1/object/public/tts-cache/${objectPath}`;
  } catch {
    return null;
  }
}

async function synthesizeElevenLabs(
  speaker: string,
  text: string,
  wantTimestamps: boolean
): Promise<{
  bytes: Uint8Array;
  contentType: string;
  alignment?: AlignmentPayload;
} | null> {
  const apiKey = Deno.env.get("ELEVENLABS_API_KEY") ?? "";
  if (!apiKey) return null;
  const envVoiceKey = `ELEVENLABS_VOICE_${speaker.toUpperCase()}`;
  const voiceId =
    Deno.env.get(envVoiceKey) ??
    Deno.env.get("ELEVENLABS_VOICE_DEFAULT") ??
    "";
  if (!voiceId) return null;

  const modelId = Deno.env.get("ELEVENLABS_MODEL_ID") ?? "eleven_flash_v2_5";
  const endpoint = wantTimestamps
    ? `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=mp3_22050_32`
    : `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_22050_32`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      text,
      model_id: modelId,
      voice_settings: {
        stability: speaker === "selo" ? 0.38 : speaker === "sevil" ? 0.68 : 0.52,
        similarity_boost: 0.78,
      },
    }),
  });
  if (!res.ok) return null;

  if (wantTimestamps) {
    const json = (await res.json()) as {
      audio_base64?: string;
      alignment?: {
        characters?: string[];
        character_start_times_seconds?: number[];
        character_end_times_seconds?: number[];
      };
    };
    if (!json.audio_base64) return null;
    const bin = atob(json.audio_base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const alignment: AlignmentPayload | undefined = json.alignment?.characters
      ? {
          characters: json.alignment.characters,
          characterStartSeconds: json.alignment.character_start_times_seconds ?? [],
          characterEndSeconds: json.alignment.character_end_times_seconds ?? [],
        }
      : undefined;
    return { bytes, contentType: "audio/mpeg", alignment };
  }

  const arr = new Uint8Array(await res.arrayBuffer());
  return { bytes: arr, contentType: "audio/mpeg" };
}

async function synthesizeGoogleChirp3(
  speaker: string,
  text: string
): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  const apiKey = Deno.env.get("GOOGLE_TTS_API_KEY") ?? "";
  if (!apiKey) return null;
  const envVoiceKey = `GOOGLE_TTS_VOICE_${speaker.toUpperCase()}`;
  const voiceName =
    Deno.env.get(envVoiceKey) ??
    GOOGLE_CHIRP3_VOICE_MAP[speaker] ??
    "tr-TR-Chirp3-HD-Enceladus";

  const res = await fetch(
    `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        input: { text },
        voice: { languageCode: "tr-TR", name: voiceName },
        audioConfig: { audioEncoding: "MP3", speakingRate: speaker === "selo" ? 1.08 : 1.0 },
      }),
    }
  );
  if (!res.ok) return null;
  const json = (await res.json()) as { audioContent?: string };
  if (!json.audioContent) return null;
  const bin = atob(json.audioContent);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, contentType: "audio/mpeg" };
}

export async function handleTtsRequest(
  req: Request,
  supabaseUrl: string,
  serviceKey: string
): Promise<{ status: number; body: TtsRouteResponse }> {
  let payload: TtsRequestBody;
  try {
    payload = (await req.json()) as TtsRequestBody;
  } catch {
    return { status: 400, body: { ok: false, reason: "invalid_json" } };
  }

  const speaker = String(payload.speaker ?? "").trim().toLowerCase();
  const text = String(payload.text ?? "").replace(/\s+/g, " ").trim().slice(0, 260);
  const emotion = String(payload.emotion ?? "neutral").trim().toLowerCase().slice(0, 32);
  const wantTimestamps = Boolean(payload.wantTimestamps);

  if (!VALID_SPEAKERS.has(speaker) || text.length < 3) {
    return { status: 400, body: { ok: false, reason: "invalid_speaker_or_text" } };
  }

  const primary = (Deno.env.get("TTS_PRIMARY_PROVIDER") ?? "google_chirp3").toLowerCase();
  const hasEleven = Boolean(Deno.env.get("ELEVENLABS_API_KEY"));
  const hasGoogle = Boolean(Deno.env.get("GOOGLE_TTS_API_KEY"));

  if (!hasEleven && !hasGoogle) {
    return {
      status: 200,
      body: {
        ok: false,
        fallback: "static_or_browser",
        reason: "provider_not_configured",
      },
    };
  }

  const chosenProvider =
    primary === "elevenlabs" && hasEleven
      ? "elevenlabs"
      : hasGoogle
        ? "google_chirp3"
        : "elevenlabs";

  // 1. Check SHA-256 Supabase Storage cache before counting against daily cap
  const hash = await sha256Hex(`${chosenProvider}|${speaker}|${emotion}|${text}`);
  const objectPath = `${chosenProvider}/${speaker}/${hash}.mp3`;
  const cachedUrl = await lookupStorageCache(supabaseUrl, serviceKey, objectPath);
  if (cachedUrl) {
    return {
      status: 200,
      body: {
        ok: true,
        provider: chosenProvider,
        cached: true,
        audioUrl: cachedUrl,
        contentType: "audio/mpeg",
      },
    };
  }

  // 2. Daily character budget guard
  const today = getTodayUtc();
  if (dailyUsageDay !== today) {
    dailyUsageDay = today;
    dailyCharCount = 0;
  }
  const dailyCap = Number(Deno.env.get("TTS_DAILY_CHAR_CAP") ?? "25000");
  if (dailyCharCount + text.length > dailyCap) {
    return {
      status: 200,
      body: {
        ok: false,
        fallback: "static_or_browser",
        reason: "daily_char_cap_reached",
      },
    };
  }

  // 3. Synthesize via chosen provider with secondary failover
  const synth =
    chosenProvider === "elevenlabs"
      ? (await synthesizeElevenLabs(speaker, text, wantTimestamps)) ??
        (hasGoogle ? await synthesizeGoogleChirp3(speaker, text) : null)
      : (await synthesizeGoogleChirp3(speaker, text)) ??
        (hasEleven ? await synthesizeElevenLabs(speaker, text, wantTimestamps) : null);

  if (!synth) {
    return {
      status: 200,
      body: {
        ok: false,
        fallback: "static_or_browser",
        reason: "upstream_synthesis_failed",
      },
    };
  }

  dailyCharCount += text.length;
  const savedUrl = await storeInStorageCache(
    supabaseUrl,
    serviceKey,
    objectPath,
    synth.bytes,
    synth.contentType
  );

  return {
    status: 200,
    body: {
      ok: true,
      provider: chosenProvider,
      cached: false,
      audioUrl: savedUrl ?? undefined,
      audioBase64: savedUrl ? undefined : uint8ToBase64(synth.bytes),
      contentType: synth.contentType,
      alignment: "alignment" in synth ? synth.alignment : undefined,
    },
  };
}
