// TAO — TEFECİ Provider-Agnostic Dynamic AI TTS Proxy + SHA-256 Supabase Storage Cache
// Source tracked in git; deployed independently as Supabase Edge Function `tefeci-tts`.
import { handleTtsRequest } from "../tefeci-worker/ttsProvider.ts";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method === "GET") {
    return new Response(
      JSON.stringify({
        status: "ok",
        service: "tefeci-tts",
        providersConfigured: {
          elevenlabs: Boolean(Deno.env.get("ELEVENLABS_API_KEY")),
          google_chirp3: Boolean(Deno.env.get("GOOGLE_TTS_API_KEY")),
        },
        primary: (Deno.env.get("TTS_PRIMARY_PROVIDER") ?? "google_chirp3").toLowerCase(),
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
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const result = await handleTtsRequest(req, supabaseUrl, serviceKey);
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: CORS_HEADERS,
  });
});
