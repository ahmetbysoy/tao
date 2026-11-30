import { TraderExpression } from "./avatars";
import { DebtRow, PositionRow, TraderRow } from "./supabase";
import { VoiceEventKind } from "./voiceManifest";

export type DnaMetricId = "riskAppetite" | "discipline" | "tiltResistance";

export interface TraderDnaMetric {
  id: DnaMetricId;
  label: string;
  score: number;
  barClass: string;
  textClass: string;
  evidence: string;
  formulaTooltip: string;
}

export interface DossierExpressionOption {
  expression: Exclude<TraderExpression, "talking">;
  labelTr: string;
  voiceEvent: VoiceEventKind;
  accentClass: string;
}

/**
 * 5 gerçek WebP ifade portresi + gerçek AI Türkçe stüdyo ses eşleşmesi.
 * Tüm çekirdek traderlar (selo, mehmet, nuri, kemal, sevil) bu 5 görsel ve
 * 5 ses olayına diskte birebir sahiptir.
 */
export const DOSSIER_EXPRESSION_GALLERY: readonly DossierExpressionOption[] = [
  {
    expression: "idle",
    labelTr: "Normal",
    voiceEvent: "intro",
    accentClass: "border-zinc-500/70 bg-zinc-800/70 text-zinc-100",
  },
  {
    expression: "profit",
    labelTr: "Kârda",
    voiceEvent: "big_profit",
    accentClass: "border-emerald-400/75 bg-emerald-500/20 text-emerald-100",
  },
  {
    expression: "fear",
    labelTr: "Korku",
    voiceEvent: "fear",
    accentClass: "border-yellow-400/75 bg-yellow-500/20 text-yellow-100",
  },
  {
    expression: "tilt",
    labelTr: "Tilt",
    voiceEvent: "debt_pressure",
    accentClass: "border-rose-400/75 bg-rose-500/20 text-rose-100",
  },
  {
    expression: "liquidated",
    labelTr: "Likide",
    voiceEvent: "liquidation",
    accentClass: "border-red-500/80 bg-red-600/25 text-red-100",
  },
];

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * TODO-VIS-017: %100 gerçek canlı veritabanı / pozisyon / borç telemetrisinden
 * deterministik Karakter DNA barları (Risk İştahı, Disiplin, Tilt Direnci) üretir.
 * Sıfır sabit/uydurma istatistik tablosu içerir.
 */
export function computeTraderDnaMetrics(input: {
  trader: TraderRow;
  positions: PositionRow[];
  debts: DebtRow[];
  openPnl: number;
  nowMs?: number;
}): TraderDnaMetric[] {
  const { trader, positions, debts, openPnl } = input;
  const nowMs = input.nowMs ?? Date.now();

  const traderPositions = positions.filter((p) => p.trader_id === trader.id);
  const openPositions = traderPositions.filter((p) => p.status === "open");
  const traderDebts = debts.filter((d) => d.trader_id === trader.id);

  const maxLev = Math.max(1, Number(trader.max_leverage) || 10);
  const balance = Math.max(0, Number(trader.balance) || 0);
  const initialBalance = Math.max(100, Number(trader.initial_balance) || 1000);
  const realizedPnl = Number(trader.realized_pnl) || 0;
  const wins = Math.max(0, Number(trader.win_count) || 0);
  const losses = Math.max(0, Number(trader.loss_count) || 0);
  const liqCount = Math.max(0, Number(trader.liquidation_count) || 0);
  const fearLeft = Math.max(0, Number(trader.fear_trades_remaining) || 0);
  const mood = String(trader.mood || "focused").toLowerCase();

  // 1. Risk İştahı: maks kaldıraç tavanı + gerçek pozisyon ort. kaldıracı + açık marjin oranı
  const levCeilingNorm = Math.min(1, maxLev / 75);
  const avgRealizedLev =
    traderPositions.length > 0
      ? traderPositions.reduce((s, p) => s + Math.max(1, Number(p.leverage) || 1), 0) /
        traderPositions.length
      : null;
  const avgLevNorm = avgRealizedLev !== null ? Math.min(1, avgRealizedLev / 75) : levCeilingNorm;
  const openMargin = openPositions.reduce(
    (s, p) => s + Math.max(0, Number(p.isolated_margin) || 0),
    0
  );
  const exposureRatio =
    balance + openMargin > 0 ? Math.min(1, openMargin / (balance + openMargin)) : 0;

  const riskScore = clampScore(
    (levCeilingNorm * 0.6 + avgLevNorm * 0.4) * 88 + exposureRatio * 12
  );
  const riskEvidence =
    avgRealizedLev !== null
      ? `Maks ${maxLev}x · Ort ${Math.round(avgRealizedLev)}x`
      : `Maks ${maxLev}x · ${openPositions.length} açık`;

  // 2. Disiplin: kaldıraç tutuculuğu + gerçek kazanma oranı + stop-loss kullanımı + likide olmama - geciken senet
  const totalClosed = wins + losses;
  const winRatio = totalClosed > 0 ? wins / totalClosed : 0.5;
  const liqRate = totalClosed > 0 ? Math.min(1, liqCount / totalClosed) : liqCount > 0 ? 1 : 0;
  const withStopLoss = traderPositions.filter(
    (p) => p.stop_loss !== null && Number.isFinite(Number(p.stop_loss)) && Number(p.stop_loss) > 0
  ).length;
  const stopLossRatio =
    traderPositions.length > 0 ? withStopLoss / traderPositions.length : 0.5;
  const overdueDebts = traderDebts.filter(
    (d) =>
      d.status === "gecikti" ||
      d.status === "patladı" ||
      (d.status === "aktif" && Number(d.due_date_ms) <= nowMs)
  ).length;

  const disciplineScore = clampScore(
    (1 - Math.min(1, maxLev / 85)) * 32 +
      winRatio * 34 +
      stopLossRatio * 20 +
      (1 - liqRate) * 14 -
      Math.min(24, overdueDebts * 12)
  );
  const winPct = totalClosed > 0 ? Math.round(winRatio * 100) : 0;
  const slPct =
    traderPositions.length > 0 ? Math.round(stopLossRatio * 100) : null;
  const disciplineEvidence =
    totalClosed > 0
      ? `%${winPct} Win · ${liqCount} Liq${slPct !== null ? ` · %${slPct} SL` : ""}`
      : `${liqCount} Liq · ${overdueDebts} Geciken Senet`;

  // 3. Tilt Direnci: kaldıraç soğukkanlılığı + gerçek toplam PnL / başlangıç dengesi - likide izleri - korku/panik
  const totalNet = realizedPnl + openPnl;
  const netRatio = totalNet / initialBalance;
  const pnlImpact =
    netRatio < 0
      ? -Math.min(30, Math.abs(netRatio) * 35)
      : Math.min(12, netRatio * 14);
  const moodDelta =
    mood === "busted"
      ? -28
      : mood === "panicked" || mood === "angry"
      ? -16
      : mood === "focused"
      ? 6
      : 0;
  const fearPenalty = fearLeft > 0 ? -14 : 0;
  const liqScarPenalty = -Math.min(24, liqCount * 6);

  const tiltScore = clampScore(
    92 - Math.min(52, levCeilingNorm * 44) + pnlImpact + moodDelta + fearPenalty + liqScarPenalty
  );
  const netSign = totalNet >= 0 ? "+" : "-";
  const tiltEvidence = `Ruh: ${trader.mood} · ${fearLeft} Korku · ${netSign}$${Math.abs(
    Math.round(totalNet)
  )}`;

  return [
    {
      id: "riskAppetite",
      label: "Risk İştahı",
      score: riskScore,
      barClass:
        riskScore >= 70
          ? "from-rose-600 via-rose-500 to-amber-400"
          : riskScore >= 40
          ? "from-amber-600 via-amber-400 to-yellow-300"
          : "from-cyan-600 via-cyan-400 to-emerald-300",
      textClass:
        riskScore >= 70
          ? "text-rose-300"
          : riskScore >= 40
          ? "text-amber-300"
          : "text-cyan-300",
      evidence: riskEvidence,
      formulaTooltip:
        "Gerçek maksimum kaldıraç tavanı, açılan pozisyonların ortalama kaldıracı ve aktif marjin yoğunluğundan anlık hesaplanır.",
    },
    {
      id: "discipline",
      label: "Disiplin",
      score: disciplineScore,
      barClass:
        disciplineScore >= 65
          ? "from-emerald-600 via-emerald-400 to-teal-300"
          : disciplineScore >= 40
          ? "from-amber-600 via-amber-400 to-yellow-300"
          : "from-rose-600 via-rose-500 to-orange-400",
      textClass:
        disciplineScore >= 65
          ? "text-emerald-300"
          : disciplineScore >= 40
          ? "text-amber-300"
          : "text-rose-300",
      evidence: disciplineEvidence,
      formulaTooltip:
        "Gerçek kazanma oranı, stop-loss kullanımı, likidasyondan kaçınma oranı ve geciken senet cezasından anlık hesaplanır.",
    },
    {
      id: "tiltResistance",
      label: "Tilt Direnci",
      score: tiltScore,
      barClass:
        tiltScore >= 65
          ? "from-cyan-600 via-sky-400 to-emerald-300"
          : tiltScore >= 40
          ? "from-amber-600 via-amber-400 to-yellow-300"
          : "from-red-600 via-rose-500 to-orange-400",
      textClass:
        tiltScore >= 65
          ? "text-cyan-300"
          : tiltScore >= 40
          ? "text-amber-300"
          : "text-rose-300",
      evidence: tiltEvidence,
      formulaTooltip:
        "Gerçek ruh hali, korku modu, kümülatif drawdown ve likidasyon geçmişine göre tilt eşiği direncini canlı ölçer.",
    },
  ];
}
