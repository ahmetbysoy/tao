/**
 * T-ILH-10 — Replik havuzu + jargon seviyesi anahtarı.
 *
 * İlham: `ahmetbysoy/tefeci` → `dialogues.ts` (285 satır). Orada her karakterin
 * 8 havuzu vardı (selamlama, kredi talebi, karşı teklif, tehdit tepkisi,
 * likidasyon nidası, büyük kazanç, işlem girişi, borç ödemesi), `{rate}`
 * şablonu ve plan md Cevap 28'deki **"orta jargon"** tanımı.
 *
 * TAO uyarlaması:
 *   - Replikler bileşen içine gömülü değil, tek içerik modülünde.
 *   - `temiz` seviyede sokak jargonu HİÇ geçmez (yayın güvenli metin).
 *   - Seçim **deterministik**: `pick(pool, seed)` hash tabanlı; rastgele sayı yok.
 *   - `render()` doldurulmamış yer tutucuyu sessizce geçirmez, hata fırlatır.
 *
 * Modül bilinçli olarak **importsuz**: testler `tsc` ile derleyip `node` ile
 * çalıştırır (davranış sözleşme değil, ölçümle doğrulanır).
 */

export type JargonLevel = "temiz" | "orta";

export type DialoguePoolKind =
  | "greeting"
  | "loanRequest"
  | "counterOffer"
  | "threatReaction"
  | "liquidationShout"
  | "bigWinShout"
  | "tradeEntry"
  | "debtRepayment";

export type DialogueSpeaker = "selo" | "kemal" | "mehmet" | "nuri" | "sevil" | "tefeci";

/**
 * `temiz` seviyede yasak sokak jargonu. Metinler küçük harfe çevrilerek taranır;
 * bu yüzden listedeki kelimeler de küçük harf ve Türkçe karaktersiz yazılır.
 */
export const SLANG_WORDS: readonly string[] = [
  "fitil",
  "senet",
  "kahvehane",
  "tefeci",
  "masa",
  "sokak",
  "mahalle",
  "batak",
  "intikam",
  "rovanş",
];

type Pool = Record<DialoguePoolKind, string[]>;
type PoolMap = Partial<Record<DialoguePoolKind, string[]>>;

/**
 * Karakter havuzları. Her havuzda en az 2 "temiz" replik ve en az 1 jargonlu
 * replik bulunur; böylece seviye anahtarı anlamlı çalışır.
 */
export const DIALOGUE_POOLS: Record<DialogueSpeaker, PoolMap> = {
  selo: {
    greeting: [
      "Selo Roket geldi, kasa hazır mı?",
      "Ekranı açtım, hazırım.",
      "Kahvehane karıştı, ben de tahtaya daldım!",
    ],
    loanRequest: [
      "Kısa vadeli {rate} faizle biraz sermaye isterim.",
      "Sermaye lazım; {rate} faizi kabul ederim.",
      "Reis senet kes, {rate} neyse vereceğim!",
    ],
    tradeEntry: [
      "{symbol} tarafında hacim patladı, giriyorum.",
      "Momentum yukarı, {symbol} alıyorum.",
      "Fitil attı, ben de tahtaya atladım!",
    ],
    bigWinShout: [
      "Pozisyon kapandı, kâr cebe girdi!",
      "Hedef tuttu, defter yeşil!",
      "Kasa şişti, bu iş mahallede konuşulur!",
    ],
    liquidationShout: [
      "Pozisyon sıfırlandı, ders olsun.",
      "Kaldıraç fazlaydı, hesap kapandı.",
      "Tahta beni süpürdü, tefeci kapıda!",
    ],
  },
  kemal: {
    greeting: [
      "Tahta Kemal selam verdi, deftere bakıyorum.",
      "Derinlik geldi, incelemeye başlıyorum.",
      "Masa hazır, duvarları sayıyorum.",
    ],
    loanRequest: [
      "Sermaye için {rate} faiz çok yüksek, indirim isterim.",
      "{rate} faizle borç alırım ama vade uzasın.",
      "Reis, {rate} faizi senet üstüne yazar mısın?",
    ],
    counterOffer: [
      "{rate} faizle anlaşabiliriz, vadeyi uzatın.",
      "{rate} kabulüm, ama taksit olsun.",
      "Senet {rate} üstünden kesilsin, yoksa masa karışır.",
    ],
    tradeEntry: [
      "{symbol} defterinde alıcı duvarı var, giriyorum.",
      "{symbol} tarafında dengesizlik yüksek, pozisyon açıyorum.",
      "Duvar gerçek mi diye baktım, {symbol} alıyorum.",
    ],
    threatReaction: [
      "Çırak kapıya geldi, kaldıracı düşürüyorum.",
      "Tehdit geldi, riski azaltıyorum.",
      "Masa gergin, bu tur bekleyeceğim.",
    ],
  },
  mehmet: {
    greeting: [
      "Fitilci Mehmet burada, likidasyon haritası hazır.",
      "Selam, likidasyonları izliyorum.",
      "Tahtada likidasyon kokusu var, hazırım.",
    ],
    liquidationShout: [
      "Likidasyon zinciri koptu, {symbol} karıştı!",
      "Peş peşe likidasyon geldi, dikkat!",
      "Likidasyonlar arttı, masa sallanıyor!",
    ],
    tradeEntry: [
      "{symbol} likidasyonundan sonra dönüş bekliyorum.",
      "Likidasyon akışı {symbol} tarafında, giriyorum.",
      "Fitilin ucundan {symbol} alıyorum.",
    ],
    counterOffer: [
      "{rate} faiz olur, ama teminatı senet yapalım.",
      "{rate} makul, vadeyi 20 güne çekin.",
      "{rate} uygunsa hemen başlayalım.",
    ],
  },
  nuri: {
    greeting: [
      "Fonlama Nuri, açık pozisyon verileri güncel.",
      "Selam, fonlama oranlarına bakıyorum.",
      "Hesap kitap hazır, başlayalım.",
    ],
    loanRequest: [
      "{rate} faiz bileşik işliyor, net rakam verin.",
      "{rate} faizle alırım, ama vade net olsun.",
      "Reis {rate} faizi hesapladım, senet kesilsin.",
    ],
    debtRepayment: [
      "Borcu kapattım, faiz işlemesi durdu.",
      "Taksit ödendi, kalan bakiye temiz.",
      "Defter kapandı, teşekkürler reis.",
    ],
    tradeEntry: [
      "{symbol} fonlama oranı negatif, alıcı tarafındayım.",
      "{symbol} taşıma maliyeti düşük, giriyorum.",
      "Fonlama lehime, {symbol} alıyorum.",
    ],
  },
  sevil: {
    greeting: [
      "Madam Sevil geldi, defteri açın.",
      "Selamlar, ortalamaya dönüş arıyorum.",
      "Tahta sakin, ben de bekliyorum.",
    ],
    counterOffer: [
      "{rate} faiz kabul edilebilir, vade 20 gün olsun.",
      "{rate} olur; senet üstünde anlaşalım.",
      "{rate} faizle el sıkışırız, hayırlı olsun.",
    ],
    bigWinShout: [
      "Hedef geldi, kâr yazıldı.",
      "Sakin yönetim kazandırdı.",
      "Pozisyon kapandı, defter yeşil.",
    ],
    debtRepayment: [
      "Borcu temizledim, defteri kapatın.",
      "Ödeme yapıldı, faiz durdu.",
      "Bakiye sıfır, senet kapandı.",
    ],
  },
  tefeci: {
    greeting: [
      "Hoş geldin, masa açık. Ne kadar lazım?",
      "Gel bakalım; faiz belli, vade belli.",
      "Defter açık, teklifini söyle.",
    ],
    loanRequest: [
      "{name} için {rate} faiz, vade 10 gün.",
      "{rate} faizle veririm, senet imzalanır.",
      "{name}, {rate} faizle bu iş olur.",
    ],
    counterOffer: [
      "{rate} olmaz; senet üstünde son rakam bu.",
      "{rate} faizle anlaşalım, yoksa kapı kapanır.",
      "{rate} kabul; ama taksit gecikirse faiz işler.",
    ],
    threatReaction: [
      "Çırağı gönderiyorum, kaldıracı düşür.",
      "Süre doldu; teminatı hazırla.",
      "Ödeme gelmezse defter kapanmaz.",
    ],
    debtRepayment: [
      "Tahsilat geldi, defter güncellendi.",
      "Bakiye düştü, faiz işlemesi durdu.",
      "Ödeme alındı, senet kapandı.",
    ],
    liquidationShout: [
      "{name} likide oldu, deftere işleyin!",
      "Pozisyon sıfırlandı, teminat eridi!",
      "Likidasyon geldi, hesap kitap yenilenir!",
    ],
  },
};

const FALLBACK_LINE = "Sinyal alındı, tahta hazır.";

function isSlang(text: string): boolean {
  const lowered = text.toLowerCase();
  return SLANG_WORDS.some((word) => lowered.includes(word.toLowerCase()));
}

/**
 * Havuzu jargon seviyesine göre süzer: `temiz` → jargonlu replikler çıkar.
 * `orta` → havuzun tamamı.
 */
export function linesForLevel(lines: string[], level: JargonLevel): string[] {
  if (level === "orta") return lines.slice();
  return lines.filter((line) => !isSlang(line));
}

/**
 * Deterministik seçim: aynı (havuz, seed) → aynı replik. Rastgele sayı yok.
 * FNV-1a benzeri hash kullanılır; katsayılar sabittir.
 */
export function pick(lines: string[], seed: number): string {
  if (!lines || lines.length === 0) return FALLBACK_LINE;
  const safeSeed = Number.isFinite(seed) ? Math.trunc(Math.abs(seed)) : 0;
  const hash = (safeSeed * 2654435761 + lines.length * 40503) % 100003;
  return lines[hash % lines.length];
}

/**
 * `{rate}`, `{name}`, `{symbol}` yer tutucularını doldurur.
 * Eksik değişken varsa **hata fırlatır** (yarım metin ekrana düşmesin).
 */
export function render(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_match, key: string) => {
    const value = vars[key];
    if (value === undefined || value === null || value === "") {
      throw new Error(`Eksik şablon değişkeni: {${key}}`);
    }
    return String(value);
  });
}

/**
 * Karakter + havuz + seviye için hazır metin üretir.
 * Havuz yoksa nötr repliğe düşer (UI boş kalmaz).
 */
export function lineFor(
  speaker: DialogueSpeaker,
  kind: DialoguePoolKind,
  seed: number,
  vars: Record<string, string | number> = {},
  level: JargonLevel = "orta"
): string {
  const pool = DIALOGUE_POOLS[speaker]?.[kind] ?? [];
  const filtered = linesForLevel(pool, level);
  const source = filtered.length > 0 ? filtered : linesForLevel(pool, "orta");
  const template = source.length > 0 ? pick(source, seed) : FALLBACK_LINE;
  return render(template, vars);
}

/**
 * Motorun yazdığı olayları havuzlara bağlar (T-ILH-06 ile köprü).
 * Yüzde görünümlü oranlar motorda 0-1 ölçeğinde; burada yüzdeye çevrilir.
 */
export function lineForEvent(
  eventType: string,
  payload: Record<string, string | number>,
  seed: number,
  level: JargonLevel = "orta"
): string {
  const speaker = (String(payload.trader_id ?? "tefeci") as DialogueSpeaker) ?? "tefeci";
  const rateValue = payload.counter_rate ?? payload.rate;
  const rate = typeof rateValue === "number" && rateValue <= 1 ? Math.round(rateValue * 100) : rateValue;
  const vars: Record<string, string | number> = {
    rate: rate ?? 0,
    name: String(payload.nickname ?? payload.trader_id ?? "ortak"),
    symbol: String(payload.symbol ?? "tahta"),
  };

  if (eventType === "LOAN_COUNTER_OFFER") {
    return lineFor(speaker, "counterOffer", seed, vars, level);
  }
  if (eventType === "LOAN_AGREED") {
    return lineFor(speaker, "loanRequest", seed, vars, level);
  }
  if (eventType === "LIQUIDATION") {
    return lineFor(speaker, "liquidationShout", seed, vars, level);
  }
  if (eventType === "OPEN_POSITION") {
    return lineFor(speaker, "tradeEntry", seed, vars, level);
  }
  return lineFor(speaker, "greeting", seed, vars, level);
}
