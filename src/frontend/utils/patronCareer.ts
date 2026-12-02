/**
 * Wave 4B: Tefeci Patron Career Progression, Daily Missions & 1-Click Wax-Sealed PNG Report Card.
 * 100% deterministic local progression triggered solely by real user actions & live market settlements.
 */

export type PatronMissionId =
  | "collect_debt"
  | "fitil_win"
  | "fitil_streak"
  | "force_close"
  | "issue_senet"
  | "send_enforcer"
  | "player_profit";

export interface PatronRank {
  id: string;
  title: string;
  minXp: number;
  accentHex: string;
  badgeCls: string;
}

export const PATRON_RANKS: PatronRank[] = [
  {
    id: "cirak",
    title: "Çırak",
    minXp: 0,
    accentHex: "#a1a1aa",
    badgeCls: "border-zinc-700 bg-zinc-900 text-zinc-200",
  },
  {
    id: "kahveci",
    title: "Kahveci",
    minXp: 150,
    accentHex: "#34d399",
    badgeCls: "border-emerald-500/50 bg-emerald-950/50 text-emerald-200",
  },
  {
    id: "kasa_sorumlusu",
    title: "Kasa Sorumlusu",
    minXp: 400,
    accentHex: "#38bdf8",
    badgeCls: "border-cyan-500/50 bg-cyan-950/50 text-cyan-200",
  },
  {
    id: "mahalle_agasi",
    title: "Mahalle Ağası",
    minXp: 850,
    accentHex: "#f59e0b",
    badgeCls: "border-amber-500/60 bg-amber-950/50 text-amber-200",
  },
  {
    id: "istanbul_baronu",
    title: "İstanbul Baronu",
    minXp: 1500,
    accentHex: "#fb7185",
    badgeCls: "border-rose-500/60 bg-rose-950/50 text-rose-200",
  },
];

export interface PatronMissionDef {
  id: PatronMissionId;
  title: string;
  target: number;
  xpReward: number;
}

export const DAILY_MISSIONS: PatronMissionDef[] = [
  { id: "collect_debt", title: "Masadan 1 borç tahsil et", target: 1, xpReward: 120 },
  { id: "issue_senet", title: "Yeni tefeci senedi mühürle", target: 1, xpReward: 75 },
  { id: "send_enforcer", title: "Çırağı bir masaya gönder", target: 1, xpReward: 85 },
  { id: "force_close", title: "1 pozisyonu zorla kapat", target: 1, xpReward: 80 },
  { id: "fitil_win", title: "Fitil Avı'nda 1 tur kazan", target: 1, xpReward: 90 },
  { id: "player_profit", title: "6. Koltukta kârlı işlem kapat", target: 1, xpReward: 130 },
];

export interface PatronCareerState {
  xp: number;
  dayKey: string;
  progress: Record<string, number>;
  completed: Record<string, boolean>;
  totalCollections: number;
  totalMissionsCompleted: number;
}

const STORAGE_KEY = "tao_patron_career_v1";

function getUtcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * C3.3 — tefeci kariyer basamakları.
 *
 * Patron rütbesi (PATRON_RANKS) XP ile ilerler: "ne kadar oynadın". Tefeci
 * basamağı ise SERMAYE + İTİBAR ile ilerler: "masada ne kadar ağırlaştın".
 * İkisi bilinçli olarak ayrı: çok oynayıp sermayeyi eriten oyuncu rütbe atlar
 * ama basamak atlayamaz.
 *
 * `minReputation` kapısı, sermayesi şişmiş ama itibarı dibe vurmuş (herkese
 * çıkar sağlayan) oyuncunun üst basamağa tırmanmasını engeller.
 */
export interface TefeciStage {
  id: string;
  title: string;
  minCapital: number;
  minReputation: number;
  accentHex: string;
  badgeCls: string;
}

export const TEFECI_STAGES: TefeciStage[] = [
  {
    id: "bakkal_ciragi",
    title: "Bakkal Çırağı",
    minCapital: 0,
    minReputation: 0,
    accentHex: "#a1a1aa",
    badgeCls: "border-zinc-700 bg-zinc-900 text-zinc-200",
  },
  {
    id: "senet_kesen",
    title: "Senet Kesen",
    minCapital: 12_500,
    minReputation: 35,
    accentHex: "#34d399",
    badgeCls: "border-emerald-500/50 bg-emerald-950/50 text-emerald-200",
  },
  {
    id: "mahalle_tefecisi",
    title: "Mahalle Tefecesi",
    minCapital: 20_000,
    minReputation: 55,
    accentHex: "#38bdf8",
    badgeCls: "border-sky-500/50 bg-sky-950/50 text-sky-200",
  },
  {
    id: "kasa_agasi",
    title: "Kasa Ağası",
    minCapital: 35_000,
    minReputation: 70,
    accentHex: "#f59e0b",
    badgeCls: "border-amber-500/60 bg-amber-950/50 text-amber-200",
  },
  {
    id: "istanbul_tefecisi",
    title: "İstanbul Tefecesi",
    minCapital: 60_000,
    minReputation: 85,
    accentHex: "#fb7185",
    badgeCls: "border-rose-500/60 bg-rose-950/50 text-rose-200",
  },
];

/**
 * Saf fonksiyon: her (sermaye, itibar) girdisinde bir basamak döner.
 * İtibar kapısı tutmayan basamaklar atlanır; en kötü durumda taban basamak
 * döner, böylece çağıran taraf `undefined` ile uğraşmaz.
 */
export function resolveTefeciStage(params: {
  capital: number;
  reputation: number;
}): {
  current: TefeciStage;
  next: TefeciStage | null;
  progressPct: number;
} {
  const capital = Number.isFinite(params.capital) ? Math.max(0, params.capital) : 0;
  const reputation = Number.isFinite(params.reputation) ? params.reputation : 0;

  let current = TEFECI_STAGES[0];
  let next: TefeciStage | null = TEFECI_STAGES[1] ?? null;
  for (let i = 0; i < TEFECI_STAGES.length; i += 1) {
    const stage = TEFECI_STAGES[i];
    if (capital >= stage.minCapital && reputation >= stage.minReputation) {
      current = stage;
      next = TEFECI_STAGES[i + 1] ?? null;
    }
  }
  if (!next) {
    return { current, next: null, progressPct: 100 };
  }
  const span = Math.max(1, next.minCapital - current.minCapital);
  const pct = Math.max(
    0,
    Math.min(100, Math.round(((capital - current.minCapital) / span) * 100))
  );
  return { current, next, progressPct: pct };
}

export function resolvePatronRank(xp: number): {
  current: PatronRank;
  next: PatronRank | null;
  progressPct: number;
} {
  let current = PATRON_RANKS[0];
  let next: PatronRank | null = PATRON_RANKS[1] ?? null;
  for (let i = 0; i < PATRON_RANKS.length; i++) {
    if (xp >= PATRON_RANKS[i].minXp) {
      current = PATRON_RANKS[i];
      next = PATRON_RANKS[i + 1] ?? null;
    }
  }
  if (!next) {
    return { current, next: null, progressPct: 100 };
  }
  const span = Math.max(1, next.minXp - current.minXp);
  const pct = Math.max(0, Math.min(100, Math.round(((xp - current.minXp) / span) * 100)));
  return { current, next, progressPct: pct };
}

export function loadPatronCareer(): PatronCareerState {
  const today = getUtcDayKey();
  const fallback: PatronCareerState = {
    xp: 0,
    dayKey: today,
    progress: {},
    completed: {},
    totalCollections: 0,
    totalMissionsCompleted: 0,
  };
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PatronCareerState>;
    const sameDay = parsed.dayKey === today;
    return {
      xp: Math.max(0, Number(parsed.xp ?? 0) || 0),
      dayKey: today,
      progress: sameDay && parsed.progress ? { ...parsed.progress } : {},
      completed: sameDay && parsed.completed ? { ...parsed.completed } : {},
      totalCollections: Math.max(0, Number(parsed.totalCollections ?? 0) || 0),
      totalMissionsCompleted: Math.max(0, Number(parsed.totalMissionsCompleted ?? 0) || 0),
    };
  } catch {
    return fallback;
  }
}

function savePatronCareer(state: PatronCareerState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export interface CareerUpdateResult {
  state: PatronCareerState;
  xpEarned: number;
  completedMissionTitle: string | null;
  rankedUpTo: PatronRank | null;
}

type CareerListener = (res: CareerUpdateResult) => void;
const listeners = new Set<CareerListener>();

export function subscribePatronCareer(fn: CareerListener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Record a real gameplay action toward today's Patron missions & XP.
 */
export function recordPatronAction(
  missionId: PatronMissionId,
  increment = 1
): CareerUpdateResult {
  const prev = loadPatronCareer();
  const beforeRank = resolvePatronRank(prev.xp).current;
  const def = DAILY_MISSIONS.find((m) => m.id === missionId);

  const next: PatronCareerState = {
    ...prev,
    progress: { ...prev.progress },
    completed: { ...prev.completed },
  };
  if (missionId === "collect_debt") {
    next.totalCollections += increment;
  }

  let xpEarned = 15; // Small base XP for every real action
  let completedMissionTitle: string | null = null;

  if (def && !next.completed[missionId]) {
    const updatedVal = (next.progress[missionId] ?? 0) + increment;
    next.progress[missionId] = updatedVal;
    if (updatedVal >= def.target) {
      next.completed[missionId] = true;
      next.totalMissionsCompleted += 1;
      xpEarned += def.xpReward;
      completedMissionTitle = def.title;
    }
  }

  next.xp += xpEarned;
  savePatronCareer(next);

  const afterRank = resolvePatronRank(next.xp).current;
  const result: CareerUpdateResult = {
    state: next,
    xpEarned,
    completedMissionTitle,
    rankedUpTo: afterRank.id !== beforeRank.id ? afterRank : null,
  };
  listeners.forEach((fn) => {
    try {
      fn(result);
    } catch {
      // isolate subscriber errors
    }
  });
  return result;
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export interface PatronReportCardInput {
  nickname: string;
  avatarSrc?: string;
  career: PatronCareerState;
  tefeciProfit: number;
  fitilPoints: number;
  fitilWins: number;
  fitilLosses: number;
  fitilBestStreak: number;
  playerSeatEquity: number;
  playerSeatPnl: number;
  btcPrice: number;
}

/**
 * Generates a crisp 1080x1350 Wax-Sealed Neo-Noir PNG Report Card offscreen
 * and triggers either Web Share API or direct PNG download.
 */
export async function exportPatronReportCardPng(
  input: PatronReportCardInput
): Promise<boolean> {
  if (typeof document === "undefined") return false;
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;

  const [deskImg, playerImg, fallbackBossImg, sealImg] = await Promise.all([
    loadImg("/scenes/senet-desk-texture.webp"),
    loadImg(input.avatarSrc || "/avatars/tefeci_collect.webp"),
    loadImg("/avatars/tefeci_collect.webp"),
    loadImg("/ui/senet-wax-seal.webp"),
  ]);
  const bossImg = playerImg ?? fallbackBossImg;

  // 1. Background texture + mahogany noir vignette
  ctx.fillStyle = "#06070a";
  ctx.fillRect(0, 0, W, H);
  if (deskImg) {
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.drawImage(deskImg, 0, 0, W, H);
    ctx.restore();
  }
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "rgba(6, 7, 10, 0.72)");
  grad.addColorStop(0.5, "rgba(12, 9, 6, 0.85)");
  grad.addColorStop(1, "rgba(5, 6, 8, 0.96)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Outer brass border
  ctx.strokeStyle = "rgba(245, 158, 11, 0.65)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(36, 36, W - 72, H - 72, 34);
  ctx.stroke();

  // Header tag
  const { current: rank } = resolvePatronRank(input.career.xp);
  ctx.fillStyle = "rgba(245, 158, 11, 0.16)";
  ctx.strokeStyle = "rgba(245, 158, 11, 0.65)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(80, 86, 560, 52, 14);
  ctx.fill();
  ctx.stroke();
  ctx.font = "bold 22px ui-monospace, SFMono-Regular, monospace";
  ctx.fillStyle = "#fcd34d";
  ctx.fillText("TEFECİ TERMİNALİ // MÜHÜRLÜ KARNE", 104, 120);

  // Boss Portrait top-right
  if (bossImg) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(760, 82, 236, 236, 30);
    ctx.clip();
    ctx.drawImage(bossImg, 760, 82, 236, 236);
    ctx.restore();
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(760, 82, 236, 236, 30);
    ctx.stroke();
  }

  // Player Nickname & Rank
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 58px system-ui, -apple-system, sans-serif";
  ctx.fillText(input.nickname.slice(0, 18).toUpperCase(), 80, 212);

  ctx.fillStyle = rank.accentHex;
  ctx.font = "bold 34px ui-monospace, SFMono-Regular, monospace";
  ctx.fillText(`RÜTBE: ${rank.title.toUpperCase()} · ${input.career.xp} XP`, 80, 268);

  const todayStr = new Date().toLocaleDateString("tr-TR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  ctx.fillStyle = "#a1a1aa";
  ctx.font = "600 22px ui-monospace, SFMono-Regular, monospace";
  ctx.fillText(
    `${todayStr} · BTC $${input.btcPrice > 0 ? input.btcPrice.toLocaleString("en-US", { maximumFractionDigits: 0 }) : "CANLI"}`,
    80,
    314
  );

  // Metric Cards (2x2)
  const totalFitil = input.fitilWins + input.fitilLosses;
  const accuracy = totalFitil > 0 ? Math.round((input.fitilWins / totalFitil) * 100) : 0;
  const completedCount = Object.values(input.career.completed).filter(Boolean).length;

  const cards = [
    {
      label: "TEFECİ KASA KÂRI",
      val: `$${input.tefeciProfit.toLocaleString("en-US", { maximumFractionDigits: 0 })}`,
      sub: `${input.career.totalCollections} Tahsilat Tamamlandı`,
      color: "#fbbf24",
    },
    {
      label: "6. KOLTUK ÖZKAYNAK",
      val: `$${input.playerSeatEquity.toLocaleString("en-US", { maximumFractionDigits: 0 })}`,
      sub: `Net PnL: ${input.playerSeatPnl >= 0 ? "+" : ""}$${input.playerSeatPnl.toFixed(1)}`,
      color: input.playerSeatPnl >= 0 ? "#34d399" : "#fb7185",
    },
    {
      label: "FİTİL AVI PUANI",
      val: `${input.fitilPoints.toLocaleString("tr-TR")} p`,
      sub: `%${accuracy} İsabet · En İyi Seri: ${input.fitilBestStreak}x`,
      color: "#38bdf8",
    },
    {
      label: "GÜNLÜK GÖREVLER",
      val: `${completedCount} / ${DAILY_MISSIONS.length}`,
      sub: `Toplam ${input.career.totalMissionsCompleted} Görev Mühürlendi`,
      color: "#c084fc",
    },
  ];

  cards.forEach((c, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 80 + col * 470;
    const y = 395 + row * 230;
    ctx.fillStyle = "rgba(15, 16, 22, 0.88)";
    ctx.strokeStyle = "rgba(63, 63, 70, 0.85)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, 444, 200, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#a1a1aa";
    ctx.font = "bold 20px ui-monospace, SFMono-Regular, monospace";
    ctx.fillText(c.label, x + 28, y + 48);

    ctx.fillStyle = c.color;
    ctx.font = "900 52px ui-monospace, SFMono-Regular, monospace";
    ctx.fillText(c.val, x + 28, y + 122);

    ctx.fillStyle = "#d4d4d8";
    ctx.font = "600 20px system-ui, -apple-system, sans-serif";
    ctx.fillText(c.sub, x + 28, y + 166);
  });

  // Bottom Wax Seal + Verification Footer
  if (sealImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(885, 1110, 108, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(sealImg, 777, 1002, 216, 216);
    ctx.restore();
    ctx.strokeStyle = "rgba(245, 158, 11, 0.8)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(885, 1110, 108, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = "#fef3c7";
  ctx.font = "bold 28px system-ui, -apple-system, sans-serif";
  ctx.fillText("Yeraltı Kahvehanesi · %100 Gerçek Borsa Verisi", 80, 1060);
  ctx.fillStyle = "#a1a1aa";
  ctx.font = "500 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("Sanal oyun/simülasyon karnesidir · Yatırım tavsiyesi değildir.", 80, 1106);
  ctx.fillStyle = "#f59e0b";
  ctx.font = "bold 30px ui-monospace, SFMono-Regular, monospace";
  ctx.fillText("tao-mocha-eight.vercel.app", 80, 1178);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/png")
  );
  if (!blob) return false;

  const fileName = `tefeci-karne-${input.career.dayKey}.png`;
  const file = new File([blob], fileName, { type: "image/png" });
  if (
    typeof navigator !== "undefined" &&
    "canShare" in navigator &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        title: "TEFECİ TERMİNALİ — Mühürlü Karne",
        text: `${input.nickname} (${rank.title}) · Kasa: $${input.tefeciProfit.toFixed(0)} · tao-mocha-eight.vercel.app`,
        files: [file],
      });
      return true;
    } catch {
      // User dismissed share sheet -> fall back to download
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}
