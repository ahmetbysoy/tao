import { StreetEventKind, TraderVoiceId } from "./streetDialogue";

export type VoiceEventKind =
  | StreetEventKind
  | "intro"
  | "whale_alert"
  | "enforcer"
  | "fear"
  | "market_spike"
  | "funding_flip";

export interface VoiceClipEntry {
  url: string;
  speaker: TraderVoiceId;
  eventKind: VoiceEventKind;
  text: string;
  labelTr?: string;
}

/**
 * Tier 0 Static AI Voice Bank Manifest (FAZ D1 + D3: 40 Studio Turkish AI Clips).
 * Pre-generated with 6 distinct user-selected Turkish AI voices (zero runtime API cost, <40ms CDN fetch).
 * Every clip plays through Web Audio AnalyserNode (300-3400Hz speech band) for real-time 3-frame lip-sync.
 */
export const STATIC_AI_VOICE_CLIPS: VoiceClipEntry[] = [
  // --- CHARACTER INTROS (6) ---
  {
    url: "/audio/voices/selo/intro.mp3",
    speaker: "selo",
    eventKind: "intro",
    labelTr: "Tanıtım",
    text: "Ben Selo Roket! Yetmiş beş kaldıraç açmadan bu masanın tadı çıkmaz reis. Hacim patladı, fitil uzuyor, herkes korkarken ben tahtaya dalıyorum!",
  },
  {
    url: "/audio/voices/mehmet/intro.mp3",
    speaker: "mehmet",
    eventKind: "intro",
    labelTr: "Tanıtım",
    text: "Adım Fitilci Mehmet. Kalabalık panikleyip likide olurken ben tam iğnenin ucunu beklerim. Piyasa şaşırttı sanırlar ama gözüm tek bir fitili bile kaçırmaz!",
  },
  {
    url: "/audio/voices/nuri/intro.mp3",
    speaker: "nuri",
    eventKind: "intro",
    labelTr: "Tanıtım",
    text: "Ben Fonlama Nuri. Herkes aynı yöne yığıldığında acele etmem, sekiz saatlik fonlama oranına ve açık pozisyon ayrışmasına bakarım. Sakin kalan kazanır.",
  },
  {
    url: "/audio/voices/kemal/intro.mp3",
    speaker: "kemal",
    eventKind: "intro",
    labelTr: "Tanıtım",
    text: "Tahta Kemal konuşuyor. Emir defterindeki sahte duvarlar beni kandıramaz. Derinlik dengesini saniyesinde okur, duvar kırıldığı an ağır hamlemi masaya indiririm.",
  },
  {
    url: "/audio/voices/sevil/intro.mp3",
    speaker: "sevil",
    eventKind: "intro",
    labelTr: "Tanıtım",
    text: "Madam Sevil burada. Masada herkes kaldıracı zorlarken ben soğukkanlı kalırım. Disiplin hayatta kalmaktır, hesabımı tek bir hataya kurban etmem.",
  },
  {
    url: "/audio/voices/tefeci/enter_0.mp3",
    speaker: "tefeci",
    eventKind: "enter_neighborhood",
    labelTr: "Karşılama",
    text: "Yeraltı kahvehanesine hoş geldin reis! Döviz panosu canlı, gerçek borsa verisi akıyor, senetler masada hazır. Bakalım bugün kim ayakta kalacak!",
  },

  // --- BIG PROFIT & WICK CATCH (7) ---
  {
    url: "/audio/voices/selo/big_profit_0.mp3",
    speaker: "selo",
    eventKind: "big_profit",
    labelTr: "Büyük Kâr",
    text: "Tahtayı söküp aldık reis, kahvehanede çaylar benden! Sokak soğuk ama bizim pozisyon alev gibi yeşil yakıyor!",
  },
  {
    url: "/audio/voices/selo/wick_catch_0.mp3",
    speaker: "selo",
    eventKind: "wick_catch",
    labelTr: "Fitil Avı",
    text: "Gördün mü o uzun iğneyi? Tam dibinden sıyırıp aldık, yetmiş beş kaldıraç böyle oynanır!",
  },
  {
    url: "/audio/voices/mehmet/big_profit_0.mp3",
    speaker: "mehmet",
    eventKind: "big_profit",
    labelTr: "Büyük Kâr",
    text: "Temiz vurgun! İğneyi yakalayıp üstüne güzel kârı masadan topladım, gerisi izlesin dursun!",
  },
  {
    url: "/audio/voices/mehmet/wick_catch_0.mp3",
    speaker: "mehmet",
    eventKind: "wick_catch",
    labelTr: "Fitil Avı",
    text: "Tam iğnenin ucundan yakaladık, fitil avı şov başladı! Milimetrik okuma, borsa iğnesini cebimize soktuk!",
  },
  {
    url: "/audio/voices/nuri/big_profit_0.mp3",
    speaker: "nuri",
    eventKind: "big_profit",
    labelTr: "Büyük Kâr",
    text: "Bak gördün mü evlat? Sabreden derviş mumun dibinden çayı yudumlarken parayı toplar.",
  },
  {
    url: "/audio/voices/kemal/big_profit_0.mp3",
    speaker: "kemal",
    eventKind: "big_profit",
    labelTr: "Büyük Kâr",
    text: "Orderbook dengesizliği hesapladığım gibi kırıldı. Disiplinli kâr cebe yakışır.",
  },
  {
    url: "/audio/voices/sevil/big_profit_0.mp3",
    speaker: "sevil",
    eventKind: "big_profit",
    labelTr: "Büyük Kâr",
    text: "Aynen böyle! Likidite avını kokladım, temiz kârı alıp masadan kalktım!",
  },

  // --- LIQUIDATION & LOSS (5) ---
  {
    url: "/audio/voices/selo/liquidation_0.mp3",
    speaker: "selo",
    eventKind: "liquidation",
    labelTr: "Likidasyon",
    text: "Siren çaldı! Pozisyon duman oldu, likidasyon çukuruna düştük! Tek mumda bütün teminat kül oldu reis!",
  },
  {
    url: "/audio/voices/mehmet/liquidation_0.mp3",
    speaker: "mehmet",
    eventKind: "liquidation",
    labelTr: "Likidasyon",
    text: "Fitilin ucundan dönecek sandım, iğneyi ters yedik! Neyse, öbür mumda alırız!",
  },
  {
    url: "/audio/voices/nuri/liquidation_0.mp3",
    speaker: "nuri",
    eventKind: "liquidation",
    labelTr: "Likidasyon",
    text: "Kırk yıllık esnafım, böyle ters köşe görmedim! Stop koymamak yine yakıp geçti!",
  },
  {
    url: "/audio/voices/kemal/liquidation_0.mp3",
    speaker: "kemal",
    eventKind: "liquidation",
    labelTr: "Likidasyon",
    text: "Volatilite tüm standart sapmaları aştı. Pozisyon sıfırlandı, risk modeli yeniden kalibre ediliyor.",
  },
  {
    url: "/audio/voices/sevil/liquidation_0.mp3",
    speaker: "sevil",
    eventKind: "liquidation",
    labelTr: "Likidasyon",
    text: "Sert fitil stopları süpürdü! Hiç panik yok, bir sonraki kırılımda fazlasıyla geri alacağım!",
  },

  // --- FEAR / DEBT PRESSURE / MARKET SPIKE / FUNDING / WHALE / ENFORCER (12) ---
  {
    url: "/audio/voices/selo/fear_0.mp3",
    speaker: "selo",
    eventKind: "fear",
    labelTr: "Korku",
    text: "Eyvah eyvah, kırk x kaldıraç hemen kapatıyorum! Çırak masanın dibinde bekliyor, elim ayağım titredi!",
  },
  {
    url: "/audio/voices/selo/debt_pressure_0.mp3",
    speaker: "selo",
    eventKind: "debt_pressure",
    labelTr: "Borç Baskısı",
    text: "Tefeci reis bir nefes ver, şu mum bir dönsün bütün senedi faiziyle masaya bırakacağım! Sıkıştırma beni bu kadar!",
  },
  {
    url: "/audio/voices/selo/market_spike_0.mp3",
    speaker: "selo",
    eventKind: "market_spike",
    labelTr: "Piyasa Alevi",
    text: "Tahta alev aldı reis! Hacim birden fırladı, bu hareketi kaçıran sabaha kadar kahvede çay demler!",
  },
  {
    url: "/audio/voices/mehmet/fear_0.mp3",
    speaker: "mehmet",
    eventKind: "fear",
    labelTr: "Korku",
    text: "Çırak kapıda dikiliyor, gözüm ekrandan çok kapıda kaldı. Kaldıracı kısıyorum, bu tur sakat!",
  },
  {
    url: "/audio/voices/mehmet/debt_pressure_0.mp3",
    speaker: "mehmet",
    eventKind: "debt_pressure",
    labelTr: "Borç Baskısı",
    text: "Faiz saati tıkır tıkır işliyor, vade yaklaştı. Bir tane temiz fitil bulup senedi kapatmam lazım!",
  },
  {
    url: "/audio/voices/mehmet/market_spike_0.mp3",
    speaker: "mehmet",
    eventKind: "market_spike",
    labelTr: "Sert İğne",
    text: "Sert iğne geldi! Emir defteri boşaldı, tam benim sevdiğim fitil avı havası başladı!",
  },
  {
    url: "/audio/voices/nuri/fear_0.mp3",
    speaker: "nuri",
    eventKind: "fear",
    labelTr: "Korku",
    text: "Hesap kitap bozuldu, tefeci baskısı risk modelimi aştı. Temkinli moda geçiyorum, tek adım bile acele yok.",
  },
  {
    url: "/audio/voices/nuri/debt_pressure_0.mp3",
    speaker: "nuri",
    eventKind: "debt_pressure",
    labelTr: "Borç Baskısı",
    text: "Bileşik faiz kâr marjımı eritiyor. Önce borç yükünü hafifletmeden yüksek pozisyon açmak matematiksel hata olur.",
  },
  {
    url: "/audio/voices/nuri/funding_flip_0.mp3",
    speaker: "nuri",
    eventKind: "funding_flip",
    labelTr: "Fonlama",
    text: "Sekiz saatlik fonlama oranı yön değiştirdi! Kalabalık ters tarafta sıkışıyor, veriler net fırsat gösteriyor.",
  },
  {
    url: "/audio/voices/tefeci/debt_pressure_0.mp3",
    speaker: "tefeci",
    eventKind: "debt_pressure",
    labelTr: "Tahsilat",
    text: "Senet saati doluyor, bileşik faiz kudurdu! Vade bitti, çırak kapıda, tahsilat vakti geldi!",
  },
  {
    url: "/audio/voices/tefeci/whale_alert_0.mp3",
    speaker: "tefeci",
    eventKind: "whale_alert",
    labelTr: "Balina Alarmı",
    text: "Balina emir tahtasını yardı geçti! Faizleri yukarı çekin, bu gece kahvehanede hesaplar kabarıyor!",
  },
  {
    url: "/audio/voices/tefeci/enforcer_0.mp3",
    speaker: "tefeci",
    eventKind: "enforcer",
    labelTr: "Çırak Emri",
    text: "Çırak! Git şu masanın başında bekle! Defterdeki senet ödenmeden kimse çayını rahat yudumlayamaz!",
  },

  // --- WAVE 3B EXPANDED STUDIO CLIPS (10 -> 40 TOTAL) ---
  {
    url: "/audio/voices/nuri/market_spike_0.mp3",
    speaker: "nuri",
    eventKind: "market_spike",
    labelTr: "Piyasa Alevi",
    text: "Tahta bir anda alevlendi! Volatilite fırladı, açık faiz şişiyor. Acele edenin pozisyonu yanar, ben makası izliyorum.",
  },
  {
    url: "/audio/voices/kemal/fear_0.mp3",
    speaker: "kemal",
    eventKind: "fear",
    labelTr: "Korku",
    text: "Çırak masanın dibinde, kaldıraç yarıya düştü. Panik yok, duvarları okuyup sakin pozisyon alacağız.",
  },
  {
    url: "/audio/voices/kemal/debt_pressure_0.mp3",
    speaker: "kemal",
    eventKind: "debt_pressure",
    labelTr: "Borç Baskısı",
    text: "Senet saati yaklaştı reis, farkındayım. Tahtada doğru duvarı bulduğum an borcu tek kalemde kapatırım.",
  },
  {
    url: "/audio/voices/kemal/market_spike_0.mp3",
    speaker: "kemal",
    eventKind: "market_spike",
    labelTr: "Duvar Çekildi",
    text: "Emir defteri bir anda boşaldı! Büyük eller sahte duvarı çekti, sert mum geliyor, dikkatli olun!",
  },
  {
    url: "/audio/voices/kemal/funding_flip_0.mp3",
    speaker: "kemal",
    eventKind: "funding_flip",
    labelTr: "Fonlama",
    text: "Fonlama tersine döndü, tahtadaki alıcı dengesi değişti. Kalabalığın tersine oynayan kazanır.",
  },
  {
    url: "/audio/voices/sevil/fear_0.mp3",
    speaker: "sevil",
    eventKind: "fear",
    labelTr: "Korku",
    text: "Çırak geldi diye elimi titretmem. Kaldıracı zaten düşük tutarım, disiplin korkuya yenilmez.",
  },
  {
    url: "/audio/voices/sevil/debt_pressure_0.mp3",
    speaker: "sevil",
    eventKind: "debt_pressure",
    labelTr: "Borç Baskısı",
    text: "Faiz işliyor biliyorum Tefeci Reis, ama panikle işlem açmam. Bollinger sinyalini bekler, temiz öderim.",
  },
  {
    url: "/audio/voices/sevil/funding_flip_0.mp3",
    speaker: "sevil",
    eventKind: "funding_flip",
    labelTr: "Fonlama",
    text: "Fonlama oranı uçtu, herkes aynı yöne yığıldı. Piyasa kalabalığı sever, birazdan tersini gösterir.",
  },
  {
    url: "/audio/voices/sevil/market_spike_0.mp3",
    speaker: "sevil",
    eventKind: "market_spike",
    labelTr: "Bant Açıldı",
    text: "Sert dalga geldi, bantlar açıldı. Acele eden likide olur, soğukkanlı kalan meyvesini toplar.",
  },
  {
    url: "/audio/voices/tefeci/big_profit_0.mp3",
    speaker: "tefeci",
    eventKind: "big_profit",
    labelTr: "Kasa Keyfi",
    text: "Aferin gençler, bugün masadan güzel kâr çıktı! Kazanan borcunu vaktinde öder, kasa da kahvehane de nefes alır.",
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
  big_loss: ["liquidation", "fear", "debt_pressure"],
  tilt_revenge: ["fear", "debt_pressure", "liquidation"],
  wick_catch: ["big_profit", "market_spike"],
  big_profit: ["wick_catch"],
  funding_squeeze: ["funding_flip", "big_profit", "debt_pressure"],
  funding_flip: ["funding_squeeze", "market_spike", "big_profit"],
  market_spike: ["wick_catch", "big_profit", "intro"],
  debt_pressure: ["fear", "enforcer", "liquidation"],
  fear: ["debt_pressure", "liquidation"],
};

export function getClipsForSpeaker(speaker: TraderVoiceId): VoiceClipEntry[] {
  return STATIC_AI_VOICE_CLIPS.filter((c) => c.speaker === speaker);
}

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
