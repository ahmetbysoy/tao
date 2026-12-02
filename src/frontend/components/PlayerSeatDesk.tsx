import React, { useMemo, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import {
  Crosshair,
  Flame,
  RotateCcw,
  Skull,
  TrendingDown,
  TrendingUp,
  Trophy,
  UserCheck,
  X,
} from "lucide-react";
import {
  computePlayerPositionPnl,
  computePlayerSeatTotals,
  getPlayerAvatarSrc,
  PLAYER_AVATAR_OPTIONS,
  PlayerAvatarId,
  PlayerSeatState,
  SeatSide,
  SeatSymbol,
  STARTING_SEAT_BALANCE,
} from "../utils/playerSeat";
import { TraderRow } from "../utils/supabase";
import { cinematicDirector } from "../utils/cinematicDirector";
import { hapticMedium, hapticShort } from "../utils/haptics";
import {
  listItemEnter,
  listItemTransition,
  panelReveal,
  tactileTap,
  tactileTapSubtle,
} from "../utils/motion";
import { AnimatedNumber } from "./AnimatedNumber";
import { ConfirmDialog } from "./ConfirmDialog";
import { GameTooltip, GameTooltipInfo } from "./GameTooltip";

interface PlayerSeatDeskProps {
  seat: PlayerSeatState;
  livePrices: Record<string, number>;
  binanceConnected: boolean;
  traders: TraderRow[];
  openPnlByTrader: Record<string, number>;
  onSitToggle: (nickname: string) => void;
  onChangeAvatar: (avatarId: PlayerAvatarId) => void;
  onOpenTrade: (params: {
    symbol: SeatSymbol;
    side: SeatSide;
    leverage: number;
    marginUsdt: number;
  }) => void;
  onClosePosition: (positionId: string) => void;
  onResetBalance: () => void;
  onFocusCanvas?: (label?: string) => void;
}

const SYMBOLS: SeatSymbol[] = ["BTCUSDT", "ETHUSDT", "SOLUSDT"];
const LEVERAGES = [5, 10, 20, 50] as const;
const MARGINS = [100, 250, 500] as const;

/**
 * Wave 4C: "6. Koltuk — Masaya Sen de Otur" Interactive Live Arena Desk.
 * Compete head-to-head against the 5 AI bots on real live Binance Futures mark prices.
 */
export const PlayerSeatDesk: React.FC<PlayerSeatDeskProps> = ({
  seat,
  livePrices,
  binanceConnected,
  traders,
  openPnlByTrader,
  onSitToggle,
  onChangeAvatar,
  onOpenTrade,
  onClosePosition,
  onResetBalance,
  onFocusCanvas,
}) => {
  const [nickDraft, setNickDraft] = useState(seat.nickname);
  const [symbol, setSymbol] = useState<SeatSymbol>("BTCUSDT");
  const [leverage, setLeverage] = useState<number>(10);
  const [marginUsdt, setMarginUsdt] = useState<number>(250);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const triggerPlayerCanvasFocus = (label?: string) => {
    if (onFocusCanvas) {
      onFocusCanvas(label);
    } else {
      cinematicDirector.emit({
        kind: "focus_seat",
        traderId: "player",
        label: label ?? seat.nickname,
      });
    }
  };

  const totals = useMemo(
    () => computePlayerSeatTotals(seat, livePrices),
    [seat, livePrices]
  );

  // Live rank vs the 5 AI bots by total equity
  const myRank = useMemo(() => {
    const botEquities = traders.map(
      (t) => Number(t.balance ?? 0) + Number(openPnlByTrader[t.id] ?? 0)
    );
    const higherCount = botEquities.filter((eq) => eq > totals.totalEquity).length;
    return higherCount + 1;
  }, [traders, openPnlByTrader, totals.totalEquity]);

  const currentPrice = livePrices[symbol] ?? 0;
  const dec = symbol === "SOLUSDT" ? 3 : 2;
  const activeAvatarOption =
    PLAYER_AVATAR_OPTIONS.find((opt) => opt.id === seat.avatarId) ??
    PLAYER_AVATAR_OPTIONS[0];

  return (
    <section className="rounded-2xl border border-cyan-500/40 bg-gradient-to-br from-[#07131a] via-zinc-950 to-zinc-950 p-4 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border-2 bg-zinc-950 shadow-lg ${activeAvatarOption.ringClass}`}
          >
            <img
              src={getPlayerAvatarSrc(seat.avatarId)}
              alt={activeAvatarOption.label}
              className="h-full w-full object-cover"
            />
            <span className="absolute right-0 bottom-0 left-0 bg-black/75 py-0.5 text-center font-mono text-[8px] font-black tracking-wider text-cyan-200 uppercase">
              SEN
            </span>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-sm font-black tracking-wider text-cyan-200 uppercase">
                6. Koltuk — Masaya Sen de Otur
              </h3>
              <GameTooltipInfo
                accent="cyan"
                align="start"
                label="6. Koltuk simülasyon bilgisi"
                content="Gerçek Binance Futures mark fiyatıyla 5 AI botla izole kaldıraçlı sanal yarış; gerçek para riski içermez."
              />
              <span className="rounded border border-cyan-500/35 bg-cyan-950/50 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-200 uppercase">
                {activeAvatarOption.label}
              </span>
              {seat.seated && (
                <span className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-black text-amber-200">
                  <Trophy className="h-3 w-3" />#{myRank} / 6 Masa Sırası
                </span>
              )}
            </div>
            <p className="font-mono text-[11px] text-zinc-400">
              5 AI botla aynı gerçek Binance Futures fiyatında izole kaldıraçlı sanal yarış
            </p>
          </div>
        </div>

        {seat.seated ? (
          <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
            <div className="rounded-xl border border-zinc-800 bg-black/60 px-3 py-1.5">
              <span className="text-[10px] text-zinc-500">ÖZKAYNAK </span>
              <strong className="text-sm text-white">
                <AnimatedNumber value={totals.totalEquity} prefix="$" decimals={1} />
              </strong>
              <span
                className={`ml-2 text-[11px] font-bold ${
                  totals.openPnl >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                ({totals.openPnl >= 0 ? "+" : ""}
                ${totals.openPnl.toFixed(1)})
              </span>
            </div>
            <GameTooltip
              accent="cyan"
              align="end"
              content="2.5D Kahvehane kamerasını 6. Koltuğa (SEN) odakla ve altın hoş geldin halkasını yak"
            >
              <m.button
                type="button"
                data-testid="player-seat-focus-canvas-btn"
                {...tactileTapSubtle}
                onClick={() => {
                  hapticShort();
                  triggerPlayerCanvasFocus(seat.nickname);
                }}
                className="tao-btn-ghost min-h-[38px] gap-1 rounded-xl border-cyan-500/45 px-3 text-[11px] font-black text-cyan-200 uppercase hover:border-amber-400/70 hover:text-amber-200"
              >
                <Crosshair className="h-3.5 w-3.5" />
                Masada Gör
              </m.button>
            </GameTooltip>
            <GameTooltip
              accent="amber"
              align="end"
              content={
                totals.totalEquity < 50 && seat.positions.length === 0
                  ? `Kasa boşaldı — $${STARTING_SEAT_BALANCE} sanal bakiyeyi onayla ve yenile`
                  : `6. Koltuk kasasını $${STARTING_SEAT_BALANCE} başlangıç bakiyesine sıfırla`
              }
            >
              <m.button
                type="button"
                data-testid="player-seat-reset-btn"
                {...tactileTapSubtle}
                onClick={() => {
                  hapticShort();
                  setConfirmResetOpen(true);
                }}
                className={`${
                  totals.totalEquity < 50 && seat.positions.length === 0
                    ? "tao-btn-primary"
                    : "tao-btn-ghost border-zinc-700/90 text-zinc-300 hover:border-amber-400/60 hover:text-amber-200"
                } min-h-[38px] gap-1 rounded-xl px-3 text-[11px] font-black uppercase`}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {totals.totalEquity < 50 && seat.positions.length === 0
                  ? `$${STARTING_SEAT_BALANCE} Yenile`
                  : "Sıfırla"}
              </m.button>
            </GameTooltip>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              maxLength={18}
              value={nickDraft}
              onChange={(e) => setNickDraft(e.target.value)}
              placeholder="Masa lakabın (örn: Kadıköylü)"
              className="min-h-[40px] rounded-xl border border-zinc-700 bg-black/70 px-3 font-mono text-xs text-white placeholder-zinc-500 outline-none focus:border-cyan-400"
            />
            <m.button
              type="button"
              data-testid="player-seat-sit-btn"
              {...tactileTap}
              onClick={() => {
                hapticMedium();
                const cleanNick = nickDraft.trim() || "Misafir Reis";
                onSitToggle(cleanNick);
                triggerPlayerCanvasFocus(cleanNick);
              }}
              className="tao-btn-primary min-h-[40px] gap-1.5 rounded-xl px-4 font-display text-xs font-black tracking-wider uppercase"
            >
              <Flame className="h-4 w-4 text-amber-300" />
              Masaya Otur ($1,000)
            </m.button>
          </div>
        )}
      </div>

      {/* TODO-006: Selectable 6th Seat Portrait Medallion Strip (synced to 2.5D Table & PNG Karne) */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800/90 bg-black/45 px-2.5 py-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-wider text-zinc-400 uppercase">
          <UserCheck className="h-3.5 w-3.5 text-cyan-400" />
          6. Koltuk Portreni Seç:
        </span>
        <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:items-center">
          {PLAYER_AVATAR_OPTIONS.map((opt) => {
            const selected = seat.avatarId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  hapticShort();
                  onChangeAvatar(opt.id);
                  if (seat.seated) {
                    cinematicDirector.emit({
                      kind: "focus_seat",
                      traderId: "player",
                      label: seat.nickname,
                    });
                  }
                }}
                className={`flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg border px-2 py-1 text-left transition active:scale-95 ${
                  selected
                    ? `${opt.ringClass} bg-cyan-950/45 text-white ring-1`
                    : "border-zinc-800 bg-zinc-950/80 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                }`}
              >
                {/* D5.2 (a11y): görsel, yanındaki metinle aynı adı tekrar ediyordu
                    (axe image-redundant-alt) → dekoratif işaretlendi. */}
                <img
                  src={opt.src}
                  alt=""
                  aria-hidden="true"
                  className="h-7 w-7 shrink-0 rounded-md object-cover"
                />
                <span className="font-mono text-[10px] font-black leading-tight">
                  {opt.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence initial={false}>
      {seat.seated && (
        <m.div
          key="player-seat-console"
          initial={panelReveal.initial}
          animate={panelReveal.animate}
          exit={panelReveal.exit}
          transition={panelReveal.transition}
          className="mt-3.5 space-y-3 border-t border-zinc-800/80 pt-3.5"
        >
          {/* Controls row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {SYMBOLS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => {
                    hapticShort();
                    setSymbol(sym);
                  }}
                  className={`min-h-[36px] cursor-pointer rounded-lg border px-2.5 font-mono text-[11px] font-black transition ${
                    symbol === sym
                      ? "border-cyan-400 bg-cyan-500/20 text-cyan-100"
                      : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {sym.replace("USDT", "")}{" "}
                  <span className="opacity-75">
                    {livePrices[sym] ? `$${livePrices[sym].toFixed(sym === "SOLUSDT" ? 2 : 0)}` : "—"}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {LEVERAGES.map((lev) => (
                <button
                  key={lev}
                  type="button"
                  onClick={() => {
                    hapticShort();
                    setLeverage(lev);
                  }}
                  className={`min-h-[34px] cursor-pointer rounded-lg border px-2 font-mono text-[10px] font-black transition ${
                    leverage === lev
                      ? "border-amber-400 bg-amber-500/20 text-amber-200"
                      : "border-zinc-800 bg-zinc-900 text-zinc-400"
                  }`}
                >
                  {lev}x
                </button>
              ))}
              <span className="mx-0.5 text-zinc-700">|</span>
              {MARGINS.map((marginVal) => (
                <button
                  key={marginVal}
                  type="button"
                  onClick={() => {
                    hapticShort();
                    setMarginUsdt(marginVal);
                  }}
                  className={`min-h-[34px] cursor-pointer rounded-lg border px-2 font-mono text-[10px] font-black transition ${
                    marginUsdt === marginVal
                      ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                      : "border-zinc-800 bg-zinc-900 text-zinc-400"
                  }`}
                >
                  ${marginVal}
                </button>
              ))}
            </div>
          </div>

          {/* LONG / SHORT Live Execution Buttons */}
          <div className="grid grid-cols-2 gap-2.5">
            <m.button
              type="button"
              {...tactileTap}
              disabled={!binanceConnected || currentPrice <= 0 || seat.balance < 25}
              onClick={() => {
                hapticMedium();
                onOpenTrade({ symbol, side: "LONG", leverage, marginUsdt });
              }}
              className="tao-btn-ghost flex min-h-[48px] gap-2 rounded-xl border-emerald-500/70 bg-emerald-500/20 px-4 font-display text-xs font-black tracking-wider text-emerald-200 uppercase hover:border-emerald-400 hover:bg-emerald-500/30"
            >
              <TrendingUp className="h-4 w-4 text-emerald-400" />
              LONG {leverage}x · {symbol.replace("USDT", "")}
            </m.button>
            <m.button
              type="button"
              {...tactileTap}
              disabled={!binanceConnected || currentPrice <= 0 || seat.balance < 25}
              onClick={() => {
                hapticMedium();
                onOpenTrade({ symbol, side: "SHORT", leverage, marginUsdt });
              }}
              className="tao-btn-danger flex min-h-[48px] gap-2 rounded-xl px-4 font-display text-xs font-black tracking-wider uppercase"
            >
              <TrendingDown className="h-4 w-4 text-rose-300" />
              SHORT {leverage}x · {symbol.replace("USDT", "")}
            </m.button>
          </div>

          {/* Active Player Open Positions */}
          {seat.positions.length > 0 ? (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <AnimatePresence initial={false}>
                {seat.positions.map((pos, idx) => {
                  const mark = livePrices[pos.symbol] || pos.entryPrice;
                  const pnl = computePlayerPositionPnl(pos, mark);
                  const roi = (pnl / Math.max(1, pos.marginUsdt)) * 100;
                  const pDec = pos.symbol === "SOLUSDT" ? 3 : 2;
                  return (
                    <m.div
                      key={pos.id}
                      initial={listItemEnter.initial}
                      animate={listItemEnter.animate}
                      exit={listItemEnter.exit}
                      transition={listItemTransition(idx)}
                      className={`flex flex-col justify-between gap-2 rounded-xl border p-2.5 font-mono text-xs ${
                        pnl >= 0
                          ? "border-emerald-500/40 bg-emerald-950/20"
                          : "border-rose-500/45 bg-rose-950/25"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                            pos.side === "LONG"
                              ? "bg-emerald-500/25 text-emerald-200"
                              : "bg-rose-500/25 text-rose-200"
                          }`}
                        >
                          {pos.side} {pos.leverage}x · {pos.symbol.replace("USDT", "")}
                        </span>
                        <span
                          className={`text-sm font-black ${
                            pnl >= 0 ? "text-emerald-300" : "text-rose-300"
                          }`}
                        >
                          {pnl >= 0 ? "+" : ""}${pnl.toFixed(2)} ({roi >= 0 ? "+" : ""}
                          {roi.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-zinc-400">
                        <span>Giriş: ${pos.entryPrice.toFixed(pDec)}</span>
                        <span className="inline-flex items-center gap-0.5 text-amber-300">
                          <Skull className="h-3 w-3" />
                          Liq: ${pos.liquidationPrice.toFixed(pDec)}
                        </span>
                      </div>
                      <m.button
                        type="button"
                        {...tactileTapSubtle}
                        onClick={() => {
                          hapticShort();
                          onClosePosition(pos.id);
                        }}
                        className="tao-btn-ghost min-h-[34px] w-full gap-1 rounded-lg text-[10px] font-black uppercase hover:border-amber-400 hover:text-amber-200"
                      >
                        <X className="h-3.5 w-3.5" />
                        Canlı Fiyattan Kapat (${mark.toFixed(pDec)})
                      </m.button>
                    </m.div>
                  );
                })}
              </AnimatePresence>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800/80 bg-black/40 px-3 py-2 font-mono text-[11px] text-zinc-400">
              <span>
                Serbest Bakiye: <strong className="text-white">${seat.balance.toFixed(1)}</strong> ·
                İstatistik: <strong className="text-emerald-300">{seat.wins}W</strong> /{" "}
                <strong className="text-rose-300">{seat.losses}L</strong> (Liq: {seat.liquidations})
              </span>
              <span className="text-[10px] text-cyan-300">
                {symbol.replace("USDT", "")} Canlı: ${currentPrice > 0 ? currentPrice.toFixed(dec) : "—"}
              </span>
            </div>
          )}
        </m.div>
      )}
      </AnimatePresence>

      <ConfirmDialog
        open={confirmResetOpen}
        title="6. Koltuk Bakiyesini Sıfırla"
        subtitle="Geri alınamaz sanal kasa sıfırlaması"
        tone="amber"
        confirmLabel={`$${STARTING_SEAT_BALANCE} Sıfırla`}
        cancelLabel="Vazgeç"
        description={
          seat.positions.length > 0 ? (
            <>
              Mevcut özkaynağın{" "}
              <strong className="text-white">${totals.totalEquity.toFixed(1)}</strong> ve açık{" "}
              <strong className="text-amber-300">{seat.positions.length} pozisyonun</strong>{" "}
              kapatılarak 6. Koltuk kasan yeniden{" "}
              <strong className="text-emerald-300">${STARTING_SEAT_BALANCE}</strong> başlangıç
              bakiyesine sıfırlanacak. Emin misin?
            </>
          ) : (
            <>
              6. Koltuk kasan (mevcut{" "}
              <strong className="text-white">${totals.totalEquity.toFixed(1)}</strong>) yeniden{" "}
              <strong className="text-emerald-300">${STARTING_SEAT_BALANCE}</strong> sanal
              başlangıç bakiyesine sıfırlanacak. Onaylıyor musun?
            </>
          )
        }
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          setConfirmResetOpen(false);
          onResetBalance();
        }}
      />
    </section>
  );
};
