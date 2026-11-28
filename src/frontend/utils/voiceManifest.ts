import { StreetEventKind, TraderVoiceId } from "./streetDialogue";

export type VoiceEventKind =
  | StreetEventKind
  | "intro"
  | "whale_alert"
  | "enforcer"
  | "fear";

export interface VoiceClipEntry {
  url: string;
  speaker: TraderVoiceId;
  eventKind: VoiceEventKind;
  text: string;
}

/**
 * Tier 0 Static AI Voice Bank Manifest (FAZ D1 — Wave 1 + Wave 2 Complete: 20 Studio Turkish AI Clips).
 * Pre-generated with 6 distinct user-selected Turkish AI voices (zero runtime API cost, <40ms CDN fetch).
 * Every clip plays through Web Audio AnalyserNode for real-time RMS lip-sync & waveform HUD.
 */
export const STATIC_AI_VOICE_CLIPS: VoiceClipEntry[] = [
  // --- CHARACTER INTROS (6) ---
  {
    url: "/audio/voices/selo/intro.mp3",
    speaker: "selo",
    eventKind: "intro",
    text: "Ben Selo Roket! Yetmiş beş kaldıraç açmadan bu masanın tadı çıkmaz reis. Hacim patladı, fitil uzuyor, herkes korkarken ben tahtaya dalıyorum!",
  },
  {
    url: "/audio/voices/mehmet/intro.mp3",
    speaker: "mehmet",
    eventKind: "intro",
    text: "Adım Fitilci Mehmet. Kalabalık panikleyip likide olurken ben tam iğnenin ucunu beklerim. Piyasa şaşırttı sanırlar ama gözüm tek bir fitili bile kaçırmaz!",
  },
  {
    url: "/audio/voices/nuri/intro.mp3",
    speaker: "nuri",
    eventKind: "intro",
    text: "Ben Fonlama Nuri. Herkes aynı yöne yığıldığında acele etmem, sekiz saatlik fonlama oranına ve açık pozisyon ayrışmasına bakarım. Sakin kalan kazanır.",
  },
  {
    url: "/audio/voices/kemal/intro.mp3",
    speaker: "kemal",
    eventKind: "intro",
    text: "Tahta Kemal konuşuyor. Emir defterindeki sahte duvarlar beni kandıramaz. Derinlik dengesini saniyesinde okur, duvar kırıldığı an ağır hamlemi masaya indiririm.",
  },
  {
    url: "/audio/voices/sevil/intro.mp3",
    speaker: "sevil",
    eventKind: "intro",
    text: "Madam Sevil burada. Masada herkes kaldıracı zorlarken ben soğukkanlı kalırım. Disiplin hayatta kalmaktır, hesabımı tek bir hataya kurban etmem.",
  },
  {
    url: "/audio/voices/tefeci/enter_0.mp3",
    speaker: "tefeci",
    eventKind: "enter_neighborhood",
    text: "Yeraltı kahvehanesine hoş geldin reis! Döviz panosu canlı, gerçek borsa verisi akıyor, senetler masada hazır. Bakalım bugün kim ayakta kalacak!",
  },

  // --- BIG PROFIT & WICK CATCH (5) ---
  {
    url: "/audio/voices/selo/big_profit_0.mp3",
    speaker: "selo",
    eventKind: "big_profit",
    text: "Tahtayı söküp aldık reis, kahvehanede çaylar benden! Sokak soğuk ama bizim pozisyon alev gibi yeşil yakıyor!",
  },
  {
    url: "/audio/voices/mehmet/wick_catch_0.mp3",
    speaker: "mehmet",
    eventKind: "wick_catch",
    text: "Tam iğnenin ucundan yakaladık, fitil avı şov başladı! Milimetrik okuma, borsa iğnesini cebimize soktuk!",
  },
  {
    url: "/audio/voices/nuri/big_profit_0.mp3",
    speaker: "nuri",
    eventKind: "big_profit",
    text: "Bak gördün mü evlat? Sabreden derviş mumun dibinden çayı yudumlarken parayı toplar.",
  },
  {
    url: "/audio/voices/kemal/big_profit_0.mp3",
    speaker: "kemal",
    eventKind: "big_profit",
    text: "Orderbook dengesizliği hesapladığım gibi kırıldı. Disiplinli kâr cebe yakışır.",
  },
  {
    url: "/audio/voices/sevil/big_profit_0.mp3",
    speaker: "sevil",
    eventKind: "big_profit",
    text: "Aynen böyle! Likidite avını kokladım, temiz kârı alıp masadan kalktım!",
  },

  // --- LIQUIDATION & LOSS (5) ---
  {
    url: "/audio/voices/selo/liquidation_0.mp3",
    speaker: "selo",
    eventKind: "liquidation",
    text: "Siren çaldı! Pozisyon duman oldu, likidasyon çukuruna düştük! Tek mumda bütün teminat kül oldu reis!",
  },
  {
    url: "/audio/voices/mehmet/liquidation_0.mp3",
    speaker: "mehmet",
    eventKind: "liquidation",
    text: "Fitilin ucundan dönecek sandım, iğneyi ters yedik! Neyse, öbür mumda alırız!",
  },
  {
    url: "/audio/voices/nuri/liquidation_0.mp3",
    speaker: "nuri",
    eventKind: "liquidation",
    text: "Kırk yıllık esnafım, böyle ters köşe görmedim! Stop koymamak yine yakıp geçti!",
  },
  {
    url: "/audio/voices/kemal/liquidation_0.mp3",
    speaker: "kemal",
    eventKind: "liquidation",
    text: "Volatilite tüm standart sapmaları aştı. Pozisyon sıfırlandı, risk modeli yeniden kalibre ediliyor.",
  },
  {
    url: "/audio/voices/sevil/liquidation_0.mp3",
    speaker: "sevil",
    eventKind: "liquidation",
    text: "Sert fitil stopları süpürdü! Hiç panik yok, bir sonraki kırılımda fazlasıyla geri alacağım!",
  },

  // --- FEAR / DEBT / WHALE / ENFORCER (4) ---
  {
    url: "/audio/voices/selo/fear_0.mp3",
    speaker: "selo",
    eventKind: "fear",
    text: "Eyvah eyvah, kırk x kaldıraç hemen kapatıyorum! Çırak masanın dibinde bekliyor, elim ayağım titredi!",
  },
  {
    url: "/audio/voices/tefeci/debt_pressure_0.mp3",
    speaker: "tefeci",
    eventKind: "debt_pressure",
    text: "Senet saati doluyor, bileşik faiz kudurdu! Vade bitti, çırak kapıda, tahsilat vakti geldi!",
  },
  {
    url: "/audio/voices/tefeci/whale_alert_0.mp3",
    speaker: "tefeci",
    eventKind: "whale_alert",
    text: "Balina emir tahtasını yardı geçti! Faizleri yukarı çekin, bu gece kahvehanede hesaplar kabarıyor!",
  },
  {
    url: "/audio/voices/tefeci/enforcer_0.mp3",
    speaker: "tefeci",
    eventKind: "enforcer",
    text: "Çırak! Git şu masanın başında bekle! Defterdeki senet ödenmeden kimse çayını rahat yudumlayamaz!",
  },
];

export const CHARACTER_VOICE_META: Record<
  TraderVoiceId,
  {
    name: string;
    role: string;
    style: string;
    accentHex: string;
    introUrl: string;
  }
> = {
  selo: {
    name: "Selo Roket",
    role: "75x Hacim & Momentum",
    style: "Enerjik, hızlı, coşkulu erkek AI ses",
    accentHex: "#fb7185",
    introUrl: "/audio/voices/selo/intro.mp3",
  },
  mehmet: {
    name: "Fitilci Mehmet",
    role: "50x Likidasyon Fitil Avcısı",
    style: "Keskin, tetikte, agresif erkek AI ses",
    accentHex: "#fbbf24",
    introUrl: "/audio/voices/mehmet/intro.mp3",
  },
  nuri: {
    name: "Fonlama Nuri",
    role: "25x Funding & OI Arbitrajı",
    style: "Sakin, hesapçı, analitik erkek AI ses",
    accentHex: "#22d3ee",
    introUrl: "/audio/voices/nuri/intro.mp3",
  },
  kemal: {
    name: "Tahta Kemal",
    role: "20x Emir Defteri & OBI",
    style: "Derin, otoriter, ağır erkek AI ses",
    accentHex: "#34d399",
    introUrl: "/audio/voices/kemal/intro.mp3",
  },
  sevil: {
    name: "Madam Sevil",
    role: "10x Soğukkanlı Disiplin",
    style: "Kendinden emin, soğukkanlı kadın AI ses",
    accentHex: "#c084fc",
    introUrl: "/audio/voices/sevil/intro.mp3",
  },
  tefeci: {
    name: "Tefeci Reis",
    role: "Yeraltı Kasa & Senet Patronu",
    style: "Güçlü, tok, patron erkek AI ses",
    accentHex: "#f59e0b",
    introUrl: "/audio/voices/tefeci/enter_0.mp3",
  },
};

const EVENT_FALLBACK_MAP: Partial<Record<VoiceEventKind, VoiceEventKind[]>> = {
  big_loss: ["liquidation", "fear"],
  tilt_revenge: ["fear", "liquidation"],
  wick_catch: ["big_profit"],
  big_profit: ["wick_catch"],
  funding_squeeze: ["big_profit", "debt_pressure"],
  debt_pressure: ["enforcer"],
};

export function findStaticAiClip(
  speaker: TraderVoiceId,
  eventKind?: VoiceEventKind,
  seedNumber = 0
): VoiceClipEntry | null {
  if (!eventKind) return null;

  const exact = STATIC_AI_VOICE_CLIPS.filter(
    (c) => c.speaker === speaker && c.eventKind === eventKind
  );
  if (exact.length > 0) {
    const idx = Math.abs(Math.round(seedNumber)) % exact.length;
    return exact[idx];
  }

  // Same-speaker semantic event fallback (keeps studio AI quality for closely related events)
  const fallbacks = EVENT_FALLBACK_MAP[eventKind] ?? [];
  for (const fb of fallbacks) {
    const matches = STATIC_AI_VOICE_CLIPS.filter(
      (c) => c.speaker === speaker && c.eventKind === fb
    );
    if (matches.length > 0) {
      const idx = Math.abs(Math.round(seedNumber)) % matches.length;
      return matches[idx];
    }
  }

  if (eventKind === "intro") {
    return STATIC_AI_VOICE_CLIPS.find((c) => c.speaker === speaker) ?? null;
  }
  return null;
}
