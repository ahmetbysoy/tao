import React, { useEffect, useMemo, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Banknote, FileText, Flame, Network, Skull, Timer, UserX, Waves } from "lucide-react";
import { DebtRow, TraderRow } from "../utils/supabase";
import {
  computeDebtEndurance,
  formatDurationCompact,
  getEnduranceBadgeStyle,
} from "../utils/debtEndurance";
import {
  computeDebtInterestFlow,
  dashPatternPeriod,
  DebtInterestFlow,
} from "../utils/debtInterestFlow";
import { hapticMedium, hapticShort } from "../utils/haptics";
import { playClick } from "../utils/sfx";
import { TraderVoiceId } from "../utils/tts";
import {
  getTraderAvatarSrc,
  isTraderInFearVisualState,
  TEFECI_AVATAR_SRC,
} from "../utils/avatars";
import { DataProvenanceBadge } from "./DataProvenanceBadge";
import { CharacterAvatar } from "./CharacterAvatar";

interface DebtNetworkGraphProps {
  traders: TraderRow[];
  debts: DebtRow[];
  openPnlByTrader: Record<string, number>;
  tefeciProfit: number;
  shockwaveKey: number;
  onDoubleInterest: (debtId: string, traderId: TraderVoiceId, nickname: string) => void;
  onSendEnforcer: (debtId: string, traderId: TraderVoiceId, nickname: string) => void;
  onCollectDebt: (trader: TraderRow, debt: DebtRow) => void;
  onOpenDossier?: (traderId: TraderVoiceId) => void;
}

const NODE_POSITIONS: Record<string, { x: number; y: number; color: string }> = {
  selo: { x: 140, y: 84, color: "#fb7185" },
  mehmet: { x: 580, y: 84, color: "#fbbf24" },
  nuri: { x: 115, y: 245, color: "#22d3ee" },
  kemal: { x: 605, y: 245, color: "#34d399" },
  sevil: { x: 360, y: 300, color: "#c084fc" },
};

/**
 * Faz 2: Interactive SVG Network Node Graph for İntikam Defteri (Debt Relationships).
 * Center hub = Tefeci Kasa. Nodes scale by total debt/equity; laser edges thicken & turn red-hot
 * with compounding interest rate & overdue status.
 */
export const DebtNetworkGraph: React.FC<DebtNetworkGraphProps> = ({
  traders,
  debts,
  openPnlByTrader,
  tefeciProfit,
  shockwaveKey,
  onDoubleInterest,
  onSendEnforcer,
  onCollectDebt,
  onOpenDossier,
}) => {
  const [selectedId, setSelectedId] = useState<TraderVoiceId | null>("selo");

  // TODO-VIS-019: 5s canlı saat — gecikme süresi ve baskı gerçek zamanla ilerlesin
  const hasOpenDebt = useMemo(
    () => debts.some((d) => d.status === "aktif" || d.status === "gecikti"),
    [debts]
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    if (!hasOpenDebt) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, [hasOpenDebt]);

  const reducedMotion = Boolean(useReducedMotion());

  const nodes = useMemo(() => {
    const now = nowMs;
    return traders.map((tr) => {
      const activeDebts = debts.filter(
        (d) => d.trader_id === tr.id && (d.status === "aktif" || d.status === "gecikti")
      );
      const totalRepaid = debts
        .filter((d) => d.trader_id === tr.id)
        .reduce((acc, d) => acc + Number(d.total_repaid ?? 0), 0);
      const totalOwed = activeDebts.reduce(
        (acc, d) => acc + Math.max(0, Number(d.principal) - Number(d.total_repaid ?? 0)),
        0
      );
      const maxRate = activeDebts.reduce(
        (acc, d) => Math.max(acc, Number(d.interest_rate ?? 0)),
        0
      );
      const overdue = activeDebts.some(
        (d) => d.status === "gecikti" || Number(d.due_date_ms) <= now
      );
      const equity = Math.max(50, Number(tr.balance ?? 0) + (openPnlByTrader[tr.id] ?? 0));
      const stressRatio = Math.min(2.5, totalOwed / equity);
      const coveragePct =
        totalOwed > 0 ? Math.min(200, Math.round((equity / totalOwed) * 100)) : 200;
      const pos = NODE_POSITIONS[tr.id] ?? { x: 360, y: 260, color: "#a1a1aa" };
      const radius = Math.round(24 + Math.min(14, (totalOwed + equity) / 350));

      // TODO-VIS-019: gerçek faiz motoru (debtEndurance.ts / tur2_engine.py aynası) → görsel akış
      const primaryDebt = activeDebts[0] ?? null;
      const createdAtMs = primaryDebt
        ? primaryDebt.created_at
          ? Date.parse(primaryDebt.created_at) || Number(primaryDebt.due_date_ms) - 600_000
          : Number(primaryDebt.due_date_ms) - 600_000
        : now;
      // VIS-019 bakım notu: faiz parametreleri eksik/null ise VARSAYILAN oran UYDURULMAZ.
      // Akış ve baskı kartı bu durumda gizlenir (sıfır sahte veri), diğer bileşenlerin
      // gerçek kolon varsayımları yalnızca bu görselleştirmeyi etkiler.
      const rateUsable =
        !!primaryDebt &&
        primaryDebt.interest_rate !== null &&
        primaryDebt.interest_rate !== undefined &&
        Number.isFinite(Number(primaryDebt.interest_rate)) &&
        primaryDebt.compounding_period_s !== null &&
        primaryDebt.compounding_period_s !== undefined &&
        Number(primaryDebt.compounding_period_s) > 0;
      const endurance = primaryDebt && rateUsable
        ? computeDebtEndurance({
            principal: Number(primaryDebt.principal),
            totalRepaid: Number(primaryDebt.total_repaid ?? 0),
            interestRate: Number(primaryDebt.interest_rate),
            compoundingPeriodS: Number(primaryDebt.compounding_period_s),
            createdAtMs,
            dueDateMs: Number(primaryDebt.due_date_ms),
            nowMs: now,
            traderEquity: equity,
            enforcerCount: Number(primaryDebt.enforcer_count ?? 0),
            status: primaryDebt.status,
          })
        : null;
      const flow: DebtInterestFlow = endurance
        ? computeDebtInterestFlow(endurance)
        : computeDebtInterestFlow({
            owedUsdt: 0,
            elapsedMs: 0,
            remainingMs: 0,
            overdueMs: 0,
            isOverdue: false,
            burnRatePerMin: 0,
            debtToEquityRatio: 0,
            pressurePct: 0,
            badge: "BORÇSUZ",
          });

      return {
        trader: tr,
        primaryDebt,
        endurance,
        rateUsable,
        flow,
        totalOwed,
        totalRepaid,
        equity,
        coveragePct,
        maxRate,
        overdue,
        stressRatio,
        radius,
        ...pos,
      };
    });
  }, [traders, debts, openPnlByTrader, nowMs]);

  const selectedNode = nodes.find((n) => n.trader.id === selectedId) ?? nodes[0] ?? null;
  const cx = 360;
  const cy = 165;

  return (
    <section className="rounded-2xl border border-rose-500/35 bg-gradient-to-br from-[#12080d] via-zinc-950 to-zinc-950 p-3.5 shadow-2xl sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display flex items-center gap-2 text-sm font-black tracking-wider text-rose-300 uppercase sm:text-base">
              <Network className="h-4 w-4 text-rose-400" />
              İntikam Defteri · Dinamik Borç İlişkileri Ağı
            </h3>
            <DataProvenanceBadge kind="simulation" sourceLabel="Canlı Borç Ağı" />
          </div>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            Bağlantı kalınlığı = Borç + Faiz yükü · Akan parçacıklar = Aktif faiz/tahsilat akışı · Seçili düğüm = Ekonomik profil.
          </p>
        </div>
      </div>

      {/* Interactive Network SVG */}
      <div className="relative mt-3 overflow-hidden rounded-xl border border-zinc-800/90 bg-black/75">
        <svg
          viewBox="0 0 720 355"
          className="h-[260px] w-full select-none sm:h-[320px]"
          role="img"
          aria-label="Tefeci borç ilişkileri ağı"
          data-testid="debt-network-svg"
          data-flow-reduced-motion={reducedMotion ? "true" : "false"}
        >
          <defs>
            <radialGradient id="tefeciHubGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
            </radialGradient>
            <clipPath id="clipTefeciHub">
              <circle cx={cx} cy={cy} r="32" />
            </clipPath>
            {nodes.map((n) => (
              <clipPath key={`clip-${n.trader.id}`} id={`clip-${n.trader.id}`}>
                <circle cx={n.x} cy={n.y} r={n.radius - 2} />
              </clipPath>
            ))}
          </defs>

          {/* Subtle radar rings around Tefeci center */}
          <circle cx={cx} cy={cy} r="90" fill="none" stroke="#27272a" strokeDasharray="4 6" />
          <circle cx={cx} cy={cy} r="165" fill="none" stroke="#27272a" strokeDasharray="2 6" />
          <circle cx={cx} cy={cy} r="85" fill="url(#tefeciHubGlow)" />

          {/* Golden Shockwave Ring triggered by "FAİZİ KATLA" */}
          {shockwaveKey > 0 && (
            <circle
              key={shockwaveKey}
              cx={cx}
              cy={cy}
              r="34"
              fill="none"
              stroke="#fbbf24"
              strokeWidth="4"
              className="fx-gold-shockwave"
            />
          )}

          {/* Laser Edges connecting Tefeci Kasa -> Each Debtor (debt-scaled + animated flow pulses) */}
          {nodes.map((n) => {
            const flow = n.flow;
            const hasDebt = n.totalOwed > 0 && flow.tier !== "idle";
            const edgeColor = hasDebt ? flow.strokeColor : "#3f3f46";
            const debtWeight = Math.min(3.5, n.totalOwed / 450);
            const strokeW = hasDebt
              ? Math.min(8, 1.7 + debtWeight + flow.intensity01 * 3.4)
              : 1.2;
            const midX = (cx + n.x) / 2;
            const midY = (cy + n.y) / 2;
            const pathId = `debt-path-${n.trader.id}`;
            const dashPeriod = dashPatternPeriod(flow.dashPattern);

            return (
              <g key={`edge-${n.trader.id}`}>
                <path
                  id={pathId}
                  data-testid={`debt-flow-edge-${n.trader.id}`}
                  data-flow-active={hasDebt ? "true" : "false"}
                  data-flow-tier={flow.tier}
                  data-flow-duration={String(flow.dashDurationSec)}
                  data-flow-burn-rate={String(flow.burnRatePerMin)}
                  data-flow-intensity={String(flow.intensity01)}
                  data-flow-overdue={flow.isOverdue ? "true" : "false"}
                  d={`M ${n.x} ${n.y} L ${cx} ${cy}`}
                  fill="none"
                  stroke={edgeColor}
                  strokeWidth={strokeW}
                  strokeOpacity={hasDebt ? 0.5 + flow.intensity01 * 0.4 : 0.35}
                  strokeDasharray={hasDebt ? flow.dashPattern : undefined}
                  strokeLinecap={hasDebt ? "round" : undefined}
                >
                  {/* TODO-VIS-019: bileşik faiz akışı — süre GERÇEK burn rate'ten türetilir,
                      prefers-reduced-motion altında hiç render edilmez (statik kalır). */}
                  {hasDebt && !reducedMotion && (
                    <animate
                      attributeName="stroke-dashoffset"
                      from="0"
                      to={String(-dashPeriod * 2)}
                      dur={`${flow.dashDurationSec}s`}
                      repeatCount="indefinite"
                    />
                  )}
                </path>
                {/* Meaningful motion: capital interest/collection pulse flowing to Tefeci */}
                {hasDebt && !reducedMotion && (
                  <circle
                    r={flow.isOverdue ? 4 : 3}
                    fill={flow.isOverdue ? "#fca5a5" : "#fde68a"}
                    data-testid={`debt-flow-pulse-${n.trader.id}`}
                    data-flow-duration={String(flow.pulseDurationSec)}
                  >
                    <animateMotion
                      dur={`${flow.pulseDurationSec}s`}
                      repeatCount="indefinite"
                      path={`M ${n.x} ${n.y} L ${cx} ${cy}`}
                    />
                  </circle>
                )}
                {hasDebt && (
                  <g>
                    <rect
                      x={midX - 42}
                      y={midY - 11}
                      width="84"
                      height="20"
                      rx="6"
                      fill="#09090b"
                      stroke={edgeColor}
                      strokeWidth="1"
                    />
                    <text
                      x={midX}
                      y={midY + 3}
                      textAnchor="middle"
                      fill={n.overdue ? "#fca5a5" : "#fde68a"}
                      fontSize="10"
                      fontFamily="monospace"
                      fontWeight="bold"
                    >
                      ${n.totalOwed.toFixed(0)} · %{(n.maxRate * 100).toFixed(0)}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Center Tefeci Boss Node */}
          <g>
            <image
              href={TEFECI_AVATAR_SRC}
              x={cx - 32}
              y={cy - 32}
              width="64"
              height="64"
              clipPath="url(#clipTefeciHub)"
              preserveAspectRatio="xMidYMid slice"
            />
            <circle cx={cx} cy={cy} r="32" fill="none" stroke="#f59e0b" strokeWidth="3" />
            <rect x={cx - 56} y={cy + 36} width="112" height="19" rx="5" fill="#18181b" stroke="#f59e0b" />
            <text
              x={cx}
              y={cy + 49}
              textAnchor="middle"
              fill="#fde68a"
              fontSize="10"
              fontFamily="monospace"
              fontWeight="bold"
            >
              TEFECİ · ${tefeciProfit.toFixed(0)}
            </text>
          </g>

          {/* Orbiting Trader Nodes */}
          {nodes.map((n) => {
            const selected = selectedNode?.trader.id === n.trader.id;
            return (
              <g
                key={n.trader.id}
                data-testid={`debt-node-${n.trader.id}`}
                data-node-overdue={n.overdue ? "true" : "false"}
                data-node-owed={String(Math.round(n.totalOwed))}
                className="cursor-pointer"
                onClick={() => {
                  hapticShort();
                  playClick();
                  setSelectedId(n.trader.id);
                }}
              >
                {selected && (
                  <circle
                    cx={n.x}
                    cy={n.y}
                    r={n.radius + 7}
                    fill="none"
                    stroke="#ffffff"
                    strokeOpacity="0.65"
                    strokeWidth="2"
                    strokeDasharray="4 4"
                  />
                )}
                {n.overdue && (
                  <circle
                    cx={n.x}
                    cy={n.y}
                    r={n.radius + 4}
                    fill="none"
                    stroke="#ef4444"
                    strokeWidth="2.5"
                  />
                )}
                <image
                  href={getTraderAvatarSrc(
                    n.trader.id,
                    isTraderInFearVisualState(n.trader) || n.overdue
                  )}
                  x={n.x - (n.radius - 2)}
                  y={n.y - (n.radius - 2)}
                  width={(n.radius - 2) * 2}
                  height={(n.radius - 2) * 2}
                  clipPath={`url(#clip-${n.trader.id})`}
                  preserveAspectRatio="xMidYMid slice"
                />
                <circle
                  cx={n.x}
                  cy={n.y}
                  r={n.radius}
                  fill="none"
                  stroke={n.overdue ? "#ef4444" : n.color}
                  strokeWidth={selected ? 3.2 : 2.2}
                />
                <text
                  x={n.x}
                  y={n.y + n.radius + 14}
                  textAnchor="middle"
                  fill="#f4f4f5"
                  fontSize="11"
                  fontFamily="monospace"
                  fontWeight="bold"
                >
                  {n.trader.nickname}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected Node Interactive Command Strip */}
      {selectedNode && (
        <div className="mt-3 flex flex-col gap-2.5 rounded-xl border border-zinc-800 bg-zinc-900/55 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <CharacterAvatar
              traderId={selectedNode.trader.id}
              alt={selectedNode.trader.nickname}
              fear={selectedNode.overdue || isTraderInFearVisualState(selectedNode.trader)}
              sizeClass="h-11 w-11"
              roundedClass="rounded-xl"
            />
            <div className="font-mono text-xs">
              <div className="flex items-center gap-2 font-black text-white">
                <span>{selectedNode.trader.nickname}</span>
                {selectedNode.overdue && (
                  <span className="inline-flex items-center gap-1 rounded bg-red-600/30 px-1.5 py-0.5 text-[10px] text-red-300">
                    <Skull className="h-3 w-3" /> GECİKTİ
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-[11px] text-zinc-400 tabular-nums">
                Borç: <strong className="text-amber-300">${selectedNode.totalOwed.toFixed(2)}</strong> ·
                Tahsil: <strong className="text-sky-300">${selectedNode.totalRepaid.toFixed(0)}</strong> ·
                Faiz: <strong className="text-rose-300">%{(selectedNode.maxRate * 100).toFixed(1)}</strong> ·
                Özsermaye: <strong className="text-emerald-300">${selectedNode.equity.toFixed(0)}</strong>
              </div>
              <div className="mt-1.5 flex items-center gap-2 text-[10px]">
                <span className="text-zinc-500">Özsermaye / Borç Karşılama:</span>
                <div className="h-1.5 w-24 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className={`h-full ${
                      selectedNode.coveragePct < 80
                        ? "bg-rose-500"
                        : selectedNode.coveragePct < 130
                        ? "bg-amber-400"
                        : "bg-emerald-500"
                    }`}
                    style={{ width: `${Math.min(100, selectedNode.coveragePct / 2)}%` }}
                  />
                </div>
                <span className="font-bold text-zinc-200">
                  {selectedNode.totalOwed > 0 ? `%${selectedNode.coveragePct}` : "Borçsuz"}
                </span>
              </div>
            </div>
          </div>

          {selectedNode.primaryDebt ? (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  hapticMedium();
                  onDoubleInterest(
                    selectedNode.primaryDebt!.id,
                    selectedNode.trader.id,
                    selectedNode.trader.nickname
                  );
                }}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-xl border border-amber-500/60 bg-amber-600/20 px-3 text-[11px] font-black text-amber-200 uppercase transition hover:bg-amber-600/35 active:scale-95"
              >
                <Flame className="h-3.5 w-3.5" />
                Faizi Katla
              </button>
              <button
                type="button"
                onClick={() => {
                  hapticMedium();
                  onSendEnforcer(
                    selectedNode.primaryDebt!.id,
                    selectedNode.trader.id,
                    selectedNode.trader.nickname
                  );
                }}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-xl border border-yellow-500/60 bg-yellow-500/15 px-3 text-[11px] font-black text-yellow-200 uppercase transition hover:bg-yellow-500/30 active:scale-95"
              >
                <UserX className="h-3.5 w-3.5" />
                Çırak
              </button>
              <button
                type="button"
                onClick={() => {
                  hapticMedium();
                  onCollectDebt(selectedNode.trader, selectedNode.primaryDebt!);
                }}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-xl border border-emerald-500/60 bg-emerald-600/20 px-3 text-[11px] font-black text-emerald-200 uppercase transition hover:bg-emerald-600/35 active:scale-95"
              >
                <Banknote className="h-3.5 w-3.5" />
                Tahsil Et
              </button>
              {onOpenDossier && (
                <button
                  type="button"
                  onClick={() => {
                    hapticShort();
                    onOpenDossier(selectedNode.trader.id);
                  }}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-[11px] font-black text-zinc-200 uppercase transition hover:border-amber-400/60 hover:text-amber-200 active:scale-95"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Dosya
                </button>
              )}
            </div>
          ) : (
            <span className="font-mono text-[11px] text-zinc-500">
              Aktif senet yok — Temiz sicil.
            </span>
          )}
        </div>
      )}

      {/* TODO-VIS-019: Seçili düğüm için GERÇEK bileşik faiz baskı kartı
          (tüm sayılar debtEndurance.ts → tur2_engine.py aynasından gelir, sıfır sahte faiz) */}
      {selectedNode && (
        <div
          data-testid="debt-pressure-card"
          data-pressure-pct={String(selectedNode.flow.pressurePct)}
          data-burn-rate={String(selectedNode.flow.burnRatePerMin)}
          data-flow-tier={selectedNode.flow.tier}
          data-endurance-badge={selectedNode.endurance?.badge ?? "BORÇSUZ"}
          data-overdue={selectedNode.flow.isOverdue ? "true" : "false"}
          data-flow-duration={String(selectedNode.flow.dashDurationSec)}
          data-flow-reduced-motion={reducedMotion ? "true" : "false"}
          data-rate-usable={selectedNode.rateUsable ? "true" : "false"}
          className="mt-2.5 overflow-hidden rounded-xl border border-amber-500/25 bg-black/55 p-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-black tracking-wider text-amber-300 uppercase">
              <Waves className="h-3 w-3 text-amber-400" />
              Bileşik Faiz Baskısı · {selectedNode.trader.nickname}
            </div>
            {selectedNode.endurance && selectedNode.totalOwed > 0 && selectedNode.rateUsable ? (
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[9px] font-black uppercase ${getEnduranceBadgeStyle(
                  selectedNode.endurance.badge
                )}`}
              >
                {selectedNode.endurance.badge}
              </span>
            ) : (
              <span className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[9px] font-black text-emerald-300 uppercase">
                TEMİZ SİCİL · AKIŞ YOK
              </span>
            )}
          </div>

          {selectedNode.endurance && selectedNode.totalOwed > 0 ? (
            <>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5 font-mono text-[10px] tabular-nums sm:grid-cols-4">
                <div className="rounded-lg bg-zinc-900/70 px-2 py-1">
                  <div className="text-[8px] text-zinc-500 uppercase">Burn / dk</div>
                  <div className="font-black" style={{ color: selectedNode.flow.strokeColor }}>
                    +${selectedNode.flow.burnRatePerMin.toFixed(2)}
                  </div>
                </div>
                <div className="rounded-lg bg-zinc-900/70 px-2 py-1">
                  <div className="text-[8px] text-zinc-500 uppercase">Kalan borç</div>
                  <div className="font-black text-amber-300">
                    ${selectedNode.endurance.owedUsdt.toFixed(2)}
                  </div>
                </div>
                <div className="rounded-lg bg-zinc-900/70 px-2 py-1">
                  <div className="text-[8px] text-zinc-500 uppercase">
                    {selectedNode.endurance.isOverdue ? "Gecikme" : "Vadeye kalan"}
                  </div>
                  <div
                    className={`font-black ${
                      selectedNode.endurance.isOverdue ? "text-rose-300" : "text-cyan-300"
                    }`}
                  >
                    {formatDurationCompact(
                      selectedNode.endurance.isOverdue
                        ? selectedNode.endurance.overdueMs
                        : selectedNode.endurance.remainingMs
                    )}
                  </div>
                </div>
                <div className="rounded-lg bg-zinc-900/70 px-2 py-1">
                  <div className="text-[8px] text-zinc-500 uppercase">Akış hızı</div>
                  <div className="font-black text-zinc-200">
                    {selectedNode.flow.dashDurationSec.toFixed(2)}sn
                  </div>
                </div>
              </div>

              <div className="mt-1.5 flex items-center gap-2 font-mono text-[9px]">
                <Timer className="h-3 w-3 shrink-0 text-zinc-500" />
                <div
                  data-testid="debt-pressure-meter"
                  className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800"
                >
                  <div
                    className="h-full rounded-full transition-[width] duration-700 ease-out"
                    style={{
                      width: `${Math.max(3, Math.round(selectedNode.flow.pressurePct))}%`,
                      backgroundColor:
                        selectedNode.flow.pressurePct >= 70
                          ? "#f43f5e"
                          : selectedNode.flow.pressurePct >= 35
                          ? "#f59e0b"
                          : "#22d3ee",
                    }}
                  />
                </div>
                <span className="shrink-0 font-black text-zinc-200">
                  %{selectedNode.flow.pressurePct} baskı
                </span>
              </div>
              <div className="mt-1 truncate font-mono text-[9px] text-zinc-500">
                {selectedNode.flow.label}
                {reducedMotion ? " · hareket kapalı (statik akış)" : ""}
              </div>
            </>
          ) : (
            <p className="mt-1.5 font-mono text-[10px] text-zinc-500">
              {selectedNode.totalOwed > 0 && !selectedNode.rateUsable
                ? "Faiz parametreleri (oran / bileşik periyot) eksik: akış ve baskı UYDURULMAZ, gizlenir."
                : "Bu düğümde aktif senet yok: faiz akışı ve baskı sıfır — sahte veri üretilmez."}
            </p>
          )}
        </div>
      )}
    </section>
  );
};
