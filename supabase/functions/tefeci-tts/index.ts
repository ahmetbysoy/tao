// TAO — TEFECİ Provider-Agnostic Dynamic AI TTS Proxy + Free Zero-Key Turkish Neural MP3 + SHA-256 Supabase Storage Cache
// v2: Supports ElevenLabs & Google Chirp 3 HD when keys are set, AND zero-API-key `free_google_tr` cached permanently in `tts-cache`!

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json",
};

const VALID_SPEAKERS = new Set(["selo", "mehmet", "nuri", "kemal", "sevil", "tefeci"]);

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

function splitForFreeGoogleTts(text: string, maxLen = 175): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const chunks: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length > maxLen && cur) {
      chunks.push(cur);
      cur = w.slice(0, maxLen);
    } else {
      cur = next;
    }
  }
  if (cur) chunks.push(cur);
  return chunks.slice(0, 2);
}

function concatUint8Arrays(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((acc, p) => acc + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

async function lookupStorageCache(
  supabaseUrl: string,
  objectPath: string
): Promise<string | null> {
  if (!supabaseUrl) return null;
  const publicUrl = `${supabaseUrl}/storage/v1/object/public/tts-cache/${objectPath}`;
  try {
    const head = await fetch(publicUrl, { method: "HEAD" });
    return head.ok ? publicUrl : null;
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

async function synthesizeElevenLabs(speaker: string, text: string): Promise<Uint8Array | null> {
  const apiKey = Deno.env.get("ELEVENLABS_API_KEY") ?? "";
  if (!apiKey) return null;
  const voiceId =
    Deno.env.get(`ELEVENLABS_VOICE_${speaker.toUpperCase()}`) ??
    Deno.env.get("ELEVENLABS_VOICE_DEFAULT") ??
    "";
  if (!voiceId) return null;
  const modelId = Deno.env.get("ELEVENLABS_MODEL_ID") ?? "eleven_flash_v2_5";
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_22050_32`,
    {
      method: "POST",
      headers: { "xi-api-key": apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        model_id: modelId,
        voice_settings: { stability: 0.52, similarity_boost: 0.78 },
      }),
    }
  );
  if (!res.ok) return null;
  return new Uint8Array(await res.arrayBuffer());
}

async function synthesizeGoogleChirp3(speaker: string, text: string): Promise<Uint8Array | null> {
  const apiKey = Deno.env.get("GOOGLE_TTS_API_KEY") ?? "";
  if (!apiKey) return null;
  const voiceName =
    Deno.env.get(`GOOGLE_TTS_VOICE_${speaker.toUpperCase()}`) ??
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
  return bytes;
}

/** 100% Free, Zero-API-Key Turkish MP3 synthesis (permanently cached in Supabase Storage tts-cache). */
async function synthesizeFreeGoogleTr(text: string): Promise<Uint8Array | null> {
  const chunks = splitForFreeGoogleTts(text, 175);
  const buffers: Uint8Array[] = [];
  for (const chunk of chunks) {
    const url =
      `https://translate.google.com/translate_tts?ie=UTF-8&tl=tr&client=tw-ob&q=${encodeURIComponent(chunk)}`;
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
          Referer: "https://translate.google.com/",
        },
      });
      if (!res.ok) return null;
      const arr = new Uint8Array(await res.arrayBuffer());
      if (arr.length < 256) return null;
      buffers.push(arr);
    } catch {
      return null;
    }
  }
  return buffers.length > 0 ? concatUint8Arrays(buffers) : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const hasEleven = Boolean(Deno.env.get("ELEVENLABS_API_KEY"));
  const hasGoogle = Boolean(Deno.env.get("GOOGLE_TTS_API_KEY"));
  const activeMode = hasEleven
    ? "elevenlabs"
    : hasGoogle
    ? "google_chirp3"
    : "free_google_tr";

  if (req.method === "GET") {
    return new Response(
      JSON.stringify({
        status: "ok",
        service: "tefeci-tts",
        version: "2.0-free-tr",
        activeMode,
        providersConfigured: {
          elevenlabs: hasEleven,
          google_chirp3: hasGoogle,
          free_google_tr: true,
        },
        cacheBucket: "tts-cache",
      }),
      { status: 200, headers: CORS_HEADERS }
    );
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, reason: "method_not_allowed" }), {
      status: 405,
      headers: CORS_HEADERS,
    });
  }

  let payload: { speaker?: string; text?: string; emotion?: string };
  try {
    payload = (await req.json()) as { speaker?: string; text?: string; emotion?: string };
  } catch {
    return new Response(JSON.stringify({ ok: false, reason: "invalid_json" }), {
      status: 400,
      headers: CORS_HEADERS,
    });
  }

  const speaker = String(payload.speaker ?? "tefeci").trim().toLowerCase();
  const text = String(payload.text ?? "").replace(/\s+/g, " ").trim().slice(0, 260);
  const emotion = String(payload.emotion ?? "neutral").trim().toLowerCase().slice(0, 32);

  if (!VALID_SPEAKERS.has(speaker) || text.length < 3) {
    return new Response(JSON.stringify({ ok: false, reason: "invalid_speaker_or_text" }), {
      status: 400,
      headers: CORS_HEADERS,
    });
  }

  const today = getTodayUtc();
  if (dailyUsageDay !== today) {
    dailyUsageDay = today;
    dailyCharCount = 0;
  }
  const dailyCap = Number(Deno.env.get("TTS_DAILY_CHAR_CAP") ?? "60000");

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const cacheScope = activeMode === "free_google_tr" ? "free_google_tr" : `${activeMode}_${speaker}`;
  const hash = await sha256Hex(`${cacheScope}|${emotion}|${text}`);
  const objectPath = `${cacheScope}/${hash}.mp3`;

  const cachedUrl = await lookupStorageCache(supabaseUrl, objectPath);
  if (cachedUrl) {
    return new Response(
      JSON.stringify({
        ok: true,
        provider: activeMode,
        cached: true,
        audioUrl: cachedUrl,
        contentType: "audio/mpeg",
      }),
      { status: 200, headers: CORS_HEADERS }
    );
  }

  if (dailyCharCount + text.length > dailyCap) {
    return new Response(
      JSON.stringify({ ok: false, fallback: "static_or_browser", reason: "daily_cap_reached" }),
      { status: 200, headers: CORS_HEADERS }
    );
  }

  let bytes: Uint8Array | null = null;
  let usedProvider = activeMode;

  if (hasEleven) {
    bytes = await synthesizeElevenLabs(speaker, text);
    usedProvider = "elevenlabs";
  }
  if (!bytes && hasGoogle) {
    bytes = await synthesizeGoogleChirp3(speaker, text);
    usedProvider = "google_chirp3";
  }
  if (!bytes) {
    bytes = await synthesizeFreeGoogleTr(text);
    usedProvider = "free_google_tr";
  }

  if (!bytes) {
    return new Response(
      JSON.stringify({ ok: false, fallback: "static_or_browser", reason: "synthesis_unavailable" }),
      { status: 200, headers: CORS_HEADERS }
    );
  }

  dailyCharCount += text.length;
  const storedUrl = await storeInStorageCache(
    supabaseUrl,
    serviceKey,
    objectPath,
    bytes,
    "audio/mpeg"
  );

  return new Response(
    JSON.stringify({
      ok: true,
      provider: usedProvider,
      cached: false,
      audioUrl: storedUrl ?? undefined,
      audioBase64: storedUrl ? undefined : uint8ToBase64(bytes),
      contentType: "audio/mpeg",
    }),
    { status: 200, headers: CORS_HEADERS }
  );
});
