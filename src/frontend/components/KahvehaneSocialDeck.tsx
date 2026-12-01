import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import {
  Crown,
  Flame,
  MessageSquare,
  Send,
  ShieldCheck,
  Swords,
  Timer,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { fireConfetti } from "../utils/confetti";
import {
  listItemEnter,
  listItemTransition,
  MAX_STAGGER_ITEMS,
  tactileTap,
  tactileTapSubtle,
} from "../utils/motion";
import { getOrCreateClientId } from "../utils/mahalleKupasi";
import { getPlayerAvatarSrc, PlayerAvatarId } from "../utils/playerSeat";
import { getIsoWeekKey, subscribeWeeklyLeague, WeeklyLeagueRow } from "../utils/weeklyLeague";
import {
  acceptSenetDuel,
  cancelSenetDuel,
  createSenetDuel,
  DuelSide,
  DuelSymbol,
  KahvehaneChatRow,
  postChatMessage,
  QUICK_TACTIC_CHIPS,
  SenetDuelRow,
  settleSenetDuel,
  subscribeKahvehaneChat,
  subscribeSenetDuels,
} from "../utils/kahvehaneSocial";
import {
  buildDuelStageBanner,
  DuelStageBanner,
  selectActiveStageDuel,
} from "../utils/senetDuelBridge";
import { recordPatronAction } from "../utils/patronCareer";
import { pwaNotifications } from "../utils/pwaNotifications";
import { speakAs } from "../utils/tts";
import { playCashRegister, playClick } from "../utils/sfx";
import { hapticMedium, hapticShort } from "../utils/haptics";

interface KahvehaneSocialDeckProps {
  nickname: string;
  avatarId: PlayerAvatarId;
  rankTitle: string;
  livePrices: Record<string, number>;
  onJumpToLeague: () => void;
  onNotify?: (title: string, msg: string, tone?: "gold" | "success" | "danger") => void;
  /** TODO-VIS-018: projects the genuinely ACTIVE duel onto the 2.5D table banner. */
  onActiveDuelChange?: (banner: DuelStageBanner | null) => void;
  /** TODO-VIS-018: brings the 2.5D table stage into view ("Masada İzle"). */
  onFocusStage?: () => void;
}

const DUEL_SYMBOLS: DuelSymbol[] = ["BTCUSDT", "ETHUSDT", "SOLUSDT"];
const DUEL_STAKES = [50, 150, 300];

export const KahvehaneSocialDeck: React.FC<KahvehaneSocialDeckProps> = ({
  nickname,
  avatarId,
  rankTitle,
  livePrices,
  onJumpToLeague,
  onNotify,
  onActiveDuelChange,
  onFocusStage,
}) => {
  const myClientId = useMemo(() => getOrCreateClientId(), []);
  const [leader, setLeader] = useState<WeeklyLeagueRow | null>(null);
  const [messages, setMessages] = useState<KahvehaneChatRow[]>([]);
  const [duels, setDuels] = useState<SenetDuelRow[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  // Duel creator form
  const [duelSymbol, setDuelSymbol] = useState<DuelSymbol>("BTCUSDT");
  const [duelSide, setDuelSide] = useState<DuelSide>("LONG");
  const [duelStake, setDuelStake] = useState<number>(150);
  const [duelBusy, setDuelBusy] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const settledIdsRef = useRef<Set<string>>(new Set());
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const isMeLeader = Boolean(leader && leader.client_id === myClientId);

  useEffect(() => {
    const unsubLeague = subscribeWeeklyLeague(getIsoWeekKey(), (rows) => {
      setLeader(rows.length > 0 ? rows[0] : null);
    });
    const unsubChat = subscribeKahvehaneChat((rows) => {
      setMessages(rows);
    });
    const unsubDuels = subscribeSenetDuels((rows) => {
      setDuels(rows);
    });
    return () => {
      unsubLeague();
      unsubChat();
      unsubDuels();
    };
  }, []);

  // Scroll chat gently to newest message
  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length]);

  // 1s ticker when any duel is ACTIVE
  const hasActiveDuel = useMemo(
    () => duels.some((d) => d.status === "ACTIVE"),
    [duels]
  );

  useEffect(() => {
    if (!hasActiveDuel) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [hasActiveDuel]);

  // TODO-VIS-018: push ONLY the genuinely live duel up to the 2.5D table (zero fake duels).
  const stageDuelKeyRef = useRef<string>("");
  useEffect(() => {
    if (!onActiveDuelChange) return;
    const duel = selectActiveStageDuel(duels, nowMs);
    const banner = duel
      ? buildDuelStageBanner(duel, {
          nowMs,
          livePrice: livePrices[duel.symbol] ?? 0,
        })
      : null;
    const key = banner
      ? `${banner.duelId}:${banner.challengerNickname ?? "-"}:${banner.entryPrice ?? 0}`
      : "";
    if (key === stageDuelKeyRef.current) return;
    stageDuelKeyRef.current = key;
    onActiveDuelChange(banner);
  }, [duels, nowMs, livePrices, onActiveDuelChange]);

  // Clean the table the moment this deck unmounts (room switch / tab change)
  useEffect(() => {
    if (!onActiveDuelChange) return undefined;
    return () => {
      stageDuelKeyRef.current = "";
      onActiveDuelChange(null);
    };
  }, [onActiveDuelChange]);

  // Auto-settle expired ACTIVE duels on live Binance mark price
  useEffect(() => {
    duels.forEach((d) => {
      if (d.status !== "ACTIVE" || !d.ends_at) return;
      const endsMs = new Date(d.ends_at).getTime();
      if (nowMs < endsMs) return;
      if (settledIdsRef.current.has(d.id)) return;
      const mark = livePrices[d.symbol] ?? 0;
      if (!(mark > 0)) return;
      settledIdsRef.current.add(d.id);

      void settleSenetDuel({ duel: d, exitPrice: mark }).then((res) => {
        if (!res.ok) return;
        const iParticipated =
          d.creator_client_id === myClientId || d.challenger_client_id === myClientId;
        const iWon = res.winnerClientId === myClientId;
        if (iWon) {
          playCashRegister();
          recordPatronAction("fitil_win", 1);
          fireConfetti({ particleCount: 42, spread: 62, origin: { y: 0.72 } });
          onNotify?.(
            "Senet Düellosu Kazanıldı!",
            `${d.symbol.replace("USDT", "")} düellosunda ${d.stake_pts} puanı mühürledin!`,
            "success"
          );
          pwaNotifications.sendLocalAlert(
            "duel",
            "Senet Düellosu Kazanıldı!",
            `${d.symbol.replace("USDT", "")} 60sn düellosunu kazandın!`
          );
        } else if (iParticipated) {
          onNotify?.(
            "Senet Düellosu Sonuçlandı",
            `${d.symbol.replace("USDT", "")} düellosunu ${res.winnerNickname ?? "Rakip"} aldı.`,
            "gold"
          );
        }
      });
    });
  }, [duels, nowMs, livePrices, myClientId, onNotify]);

  const handleSendChat = async (textOverride?: string, kind: "chat" | "tactic" | "duel_callout" = "chat") => {
    const body = (textOverride ?? draft).trim();
    if (!body || sending) return;
    setSending(true);
    hapticShort();
    playClick();
    const res = await postChatMessage({
      nickname,
      avatarId,
      rankTitle,
      isLeagueLeader: isMeLeader,
      message: body,
      kind,
    });
    setSending(false);
    if (res.ok) {
      if (!textOverride) setDraft("");
    } else {
      onNotify?.("Sohbet Gönderilemedi", res.error ?? "Bağlantı kontrol et.", "danger");
    }
  };

  const handleCreateDuel = async () => {
    if (duelBusy) return;
    const mark = livePrices[duelSymbol] ?? 0;
    if (!(mark > 0)) {
      onNotify?.("Canlı Fiyat Bekleniyor", "Binance fiyat akışı bağlanınca düello açabilirsin.", "gold");
      return;
    }
    setDuelBusy(true);
    hapticMedium();
    playClick();
    const res = await createSenetDuel({
      symbol: duelSymbol,
      side: duelSide,
      stakePts: duelStake,
      durationSec: 60,
      nickname,
      avatarId,
    });
    setDuelBusy(false);
    if (res.ok) {
      onNotify?.(
        "Senet Düellosu Açıldı!",
        `${duelSymbol.replace("USDT", "")} ${duelSide} · ${duelStake} pts meydan okuman masada!`,
        "gold"
      );
      void postChatMessage({
        nickname,
        avatarId,
        rankTitle,
        isLeagueLeader: isMeLeader,
        message: `${duelSymbol.replace("USDT", "")} ${duelSide} (${duelStake} pts · 60sn) Senet Düellosu açtım, rakip aranıyor!`,
        kind: "duel_callout",
      });
      speakAs(
        "tefeci",
        `${nickname} masaya ${duelSymbol.replace("USDT", "")} senet düellosu koydu, rakip bekleniyor!`,
        { priority: 1, eventKind: "custom" }
      );
    } else {
      onNotify?.("Düello Açılamadı", res.error ?? "Bilinmeyen hata.", "danger");
    }
  };

  const handleAcceptDuel = async (duel: SenetDuelRow) => {
    const mark = livePrices[duel.symbol] ?? 0;
    if (!(mark > 0)) {
      onNotify?.("Canlı Fiyat Bekleniyor", "Binance fiyatı alınmadan düello başlatılamaz.", "gold");
      return;
    }
    hapticMedium();
    playCashRegister();
    const res = await acceptSenetDuel({
      duel,
      nickname,
      avatarId,
      entryPrice: mark,
    });
    if (res.ok) {
      onNotify?.(
        "Düello Başladı — 60 Saniye!",
        `${duel.symbol.replace("USDT", "")} giriş $${mark.toFixed(2)} kilitlendi!`,
        "success"
      );
      speakAs(
        "tefeci",
        `${duel.symbol.replace("USDT", "")} senet düellosu başladı, altmış saniye geri sayım!`,
        { priority: 0, eventKind: "custom" }
      );
    } else {
      onNotify?.("Kabul Edilemedi", res.error ?? "Düello kapandı.", "danger");
    }
  };

  const handleCancelDuel = async (duelId: string) => {
    hapticShort();
    playClick();
    await cancelSenetDuel(duelId);
  };

  return (
    <section className="space-y-4">
      {/* 1. Weekly League #1 Golden Sealed Profile Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-amber-500/40 bg-gradient-to-r from-amber-950/35 via-zinc-950/95 to-black/95 p-3.5 shadow-[0_0_28px_rgba(245,158,11,0.12)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {leader ? (
            <div className="flex min-w-0 items-center gap-3">
              <div className="relative shrink-0">
                <img
                  src={getPlayerAvatarSrc(leader.avatar_id as PlayerAvatarId)}
                  alt={leader.nickname}
                  className="h-12 w-12 rounded-xl border-2 border-amber-400 object-cover shadow-[0_0_16px_rgba(251,191,36,0.4)]"
                />
                <span className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full border border-amber-300 bg-amber-500 text-black shadow">
                  <Crown className="h-3 w-3" />
                </span>
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded border border-amber-400/60 bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] font-black tracking-wider text-amber-200 uppercase">
                    ALTIN MÜHÜRLÜ LİG #1
                  </span>
                  <span className="font-mono text-[10px] text-zinc-400">{leader.week_key}</span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
                  <span className="font-display truncate text-sm font-black text-white uppercase">
                    {leader.nickname}
                  </span>
                  <span className="font-mono text-[11px] font-bold text-amber-300">
                    {leader.rank_title} · {leader.league_score.toLocaleString("tr-TR")} pts
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-300">
                <Crown className="h-5 w-5" />
              </div>
              <div>
                <div className="font-display text-xs font-black text-amber-200 uppercase">
                  Altın Mühürlü Haftalık Liderlik Koltuğu Açık
                </div>
                <div className="font-mono text-[10px] text-zinc-400">
                  ODA 04 Senetler’den skorunu yazan ilk oyuncu sohbet &amp; masada Altın Taç mührü kazanır.
                </div>
              </div>
            </div>
          )}

          <m.button
            type="button"
            {...tactileTapSubtle}
            onClick={() => {
              hapticShort();
              playClick();
              onJumpToLeague();
            }}
            className="tao-btn-ghost min-h-[36px] gap-1.5 rounded-xl border-amber-500/45 bg-amber-500/15 px-3 font-mono text-[10px] font-black text-amber-200 uppercase hover:bg-amber-500/25"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Haftalık Lige Git
          </m.button>
        </div>
      </div>

      {/* 2. Two-Column Deck: Realtime Kahvehane Chat + 60s Live Senet Düellosu */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* LEFT: Canlı Kahvehane Sohbeti */}
        <div className="flex flex-col rounded-2xl border border-cyan-500/25 bg-zinc-950/90 p-4 xl:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display flex items-center gap-1.5 text-sm font-black tracking-wider text-cyan-300 uppercase">
                <MessageSquare className="h-4 w-4 text-cyan-400" />
                Canlı Kahvehane Sohbeti
              </h3>
              <p className="mt-0.5 font-mono text-[10px] text-zinc-400">
                6. Koltuk oyuncuları arası Supabase Realtime taktik &amp; masa muhabbeti (sıfır bot).
              </p>
            </div>
            <span className="rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2 py-0.5 font-mono text-[9px] font-black text-cyan-200 uppercase">
              {messages.length} MESAJ
            </span>
          </div>

          {/* Quick tactical chips */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {QUICK_TACTIC_CHIPS.map((chip) => (
              <m.button
                key={chip.label}
                type="button"
                {...tactileTapSubtle}
                disabled={sending}
                onClick={() => void handleSendChat(chip.text, "tactic")}
                className="tao-btn-ghost rounded-lg px-2 py-1 font-mono text-[10px] font-bold text-zinc-300 hover:border-cyan-400/50 hover:text-cyan-200"
              >
                + {chip.label}
              </m.button>
            ))}
          </div>

          {/* Message stream */}
          <div
            ref={chatScrollRef}
            className="mt-3 h-56 space-y-2 overflow-y-auto rounded-xl border border-zinc-800/80 bg-black/65 p-3"
          >
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <MessageSquare className="h-5 w-5 text-zinc-600" />
                <div className="mt-1.5 font-display text-xs font-bold text-zinc-400 uppercase">
                  Masada Henüz Mesaj Yok
                </div>
                <p className="mt-0.5 max-w-xs text-[11px] text-zinc-500">
                  İlk taktik notunu veya selamını gönder — odadaki diğer 6. Koltuk oyuncularına anında düşer.
                </p>
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {messages.map((msg, idx) => {
                  const isMine = msg.client_id === myClientId;
                  const isDuel = msg.kind === "duel_callout";
                  const animateMsg = idx >= Math.max(0, messages.length - MAX_STAGGER_ITEMS);
                  return (
                    <m.div
                      key={msg.id}
                      initial={animateMsg ? listItemEnter.initial : false}
                      animate={listItemEnter.animate}
                      exit={listItemEnter.exit}
                      transition={listItemTransition(0)}
                      className={`flex items-start gap-2 rounded-xl border px-2.5 py-2 ${
                        isDuel
                          ? "border-amber-500/40 bg-amber-950/20"
                          : isMine
                          ? "border-cyan-500/35 bg-cyan-950/20"
                          : "border-zinc-800/75 bg-zinc-900/50"
                      }`}
                    >
                      <img
                        src={getPlayerAvatarSrc(msg.avatar_id as PlayerAvatarId)}
                        alt={msg.nickname}
                        className="h-7 w-7 shrink-0 rounded-lg border border-zinc-700 object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-display text-[11px] font-black text-white">
                            {msg.nickname}
                          </span>
                          {msg.is_league_leader && (
                            <span className="inline-flex items-center gap-0.5 rounded border border-amber-400/60 bg-amber-500/20 px-1 py-0.2 font-mono text-[8px] font-black text-amber-200 uppercase">
                              <Crown className="h-2.5 w-2.5" /> #1
                            </span>
                          )}
                          <span className="font-mono text-[9px] text-zinc-500">
                            {msg.rank_title}
                          </span>
                        </div>
                        <p className="mt-0.5 break-words text-[11px] leading-snug text-zinc-200">
                          {msg.message}
                        </p>
                      </div>
                    </m.div>
                  );
                })}
              </AnimatePresence>
            )}
          </div>

          {/* Input bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendChat();
            }}
            className="mt-2.5 flex items-center gap-2"
          >
            <input
              type="text"
              maxLength={160}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Kahvehaneye mesaj yaz (maks 160 karakter)..."
              aria-label="Kahvehane sohbet mesajı"
              className="min-h-[38px] flex-1 rounded-xl border border-zinc-800 bg-black/75 px-3 font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-cyan-400/60 focus:outline-none"
            />
            <m.button
              type="submit"
              {...tactileTapSubtle}
              disabled={sending || !draft.trim()}
              className="tao-btn-ghost min-h-[38px] gap-1.5 rounded-xl border-cyan-400/50 bg-cyan-500/20 px-3 font-mono text-[11px] font-black text-cyan-100 uppercase hover:bg-cyan-500/30"
            >
              <Send className="h-3.5 w-3.5" />
              Gönder
            </m.button>
          </form>
        </div>

        {/* RIGHT: 60s Senet Düellosu Arenası */}
        <div className="flex flex-col rounded-2xl border border-amber-500/30 bg-zinc-950/90 p-4 xl:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display flex items-center gap-1.5 text-sm font-black tracking-wider text-amber-300 uppercase">
                <Swords className="h-4 w-4 text-amber-400" />
                60sn Senet Düellosu
              </h3>
              <p className="mt-0.5 font-mono text-[10px] text-zinc-400">
                Gerçek Binance canlı fiyatıyla 1v1 meydan okuma · Kazanan +XP &amp; Lig Puanı alır.
              </p>
            </div>
            <span className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 font-mono text-[9px] font-black text-amber-200 uppercase">
              {duels.filter((d) => d.status === "OPEN" || d.status === "ACTIVE").length} AÇIK/CANLI
            </span>
          </div>

          {/* Duel creation bar */}
          <div className="mt-3 rounded-xl border border-zinc-800/90 bg-black/65 p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {DUEL_SYMBOLS.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => {
                      hapticShort();
                      setDuelSymbol(sym);
                    }}
                    className={`cursor-pointer rounded-lg border px-2 py-1 font-mono text-[10px] font-black transition ${
                      duelSymbol === sym
                        ? "border-amber-400/70 bg-amber-500/20 text-amber-200"
                        : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {sym.replace("USDT", "")}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setDuelSide("LONG")}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-[10px] font-black transition ${
                    duelSide === "LONG"
                      ? "border-emerald-400/70 bg-emerald-500/20 text-emerald-200"
                      : "border-zinc-800 bg-zinc-900 text-zinc-400"
                  }`}
                >
                  <TrendingUp className="h-3 w-3" /> LONG
                </button>
                <button
                  type="button"
                  onClick={() => setDuelSide("SHORT")}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-[10px] font-black transition ${
                    duelSide === "SHORT"
                      ? "border-rose-400/70 bg-rose-500/20 text-rose-200"
                      : "border-zinc-800 bg-zinc-900 text-zinc-400"
                  }`}
                >
                  <TrendingDown className="h-3 w-3" /> SHORT
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {DUEL_STAKES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setDuelStake(st)}
                    className={`cursor-pointer rounded-lg border px-2 py-1 font-mono text-[10px] font-bold transition ${
                      duelStake === st
                        ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                        : "border-zinc-800 bg-zinc-900/70 text-zinc-400"
                    }`}
                  >
                    {st} pts
                  </button>
                ))}
              </div>

              <m.button
                type="button"
                {...tactileTap}
                disabled={duelBusy}
                onClick={() => void handleCreateDuel()}
                className="tao-btn-primary min-h-[34px] gap-1.5 rounded-xl px-3 font-mono text-[10px] font-black uppercase"
              >
                <Flame className="h-3.5 w-3.5 text-amber-300" />
                Senet Düellosu Aç
              </m.button>
            </div>
          </div>

          {/* Duel list */}
          <div className="mt-3 h-48 space-y-2 overflow-y-auto pr-0.5">
            {duels.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-zinc-800 bg-black/50 p-4 text-center">
                <Swords className="h-5 w-5 text-zinc-600" />
                <div className="mt-1.5 font-display text-xs font-bold text-zinc-300 uppercase">
                  Aktif Senet Düellosu Yok
                </div>
                <p className="mt-0.5 max-w-xs text-[11px] text-zinc-500">
                  Yukarıdan coin + yön seçerek 60 saniyelik canlı fiyat düellosu aç; masadaki gerçek bir oyuncu ters yönü alıp mühürlesin.
                </p>
              </div>
            ) : (
              <AnimatePresence initial={false}>
              {duels.slice(0, 8).map((d, idx) => {
                const isCreator = d.creator_client_id === myClientId;
                const mark = livePrices[d.symbol] ?? 0;
                const remSec =
                  d.status === "ACTIVE" && d.ends_at
                    ? Math.max(0, Math.ceil((new Date(d.ends_at).getTime() - nowMs) / 1000))
                    : 0;
                const deltaPct =
                  d.entry_price && mark > 0 ? ((mark - d.entry_price) / d.entry_price) * 100 : 0;

                return (
                  <m.div
                    key={d.id}
                    initial={idx < MAX_STAGGER_ITEMS ? listItemEnter.initial : false}
                    animate={listItemEnter.animate}
                    exit={listItemEnter.exit}
                    transition={listItemTransition(idx)}
                    className={`rounded-xl border p-2.5 ${
                      d.status === "ACTIVE"
                        ? "border-amber-400/60 bg-amber-950/20"
                        : d.status === "OPEN"
                        ? "border-cyan-500/35 bg-black/65"
                        : "border-zinc-800/80 bg-black/45 opacity-85"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] font-black text-white">
                          {d.symbol.replace("USDT", "")}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-black ${
                            d.creator_side === "LONG"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-rose-500/20 text-rose-300"
                          }`}
                        >
                          {d.creator_nickname} ({d.creator_side})
                        </span>
                        <span className="font-mono text-[10px] font-bold text-amber-300">
                          {d.stake_pts} pts
                        </span>
                      </div>

                      {d.status === "OPEN" && (
                        <div className="flex items-center gap-1.5">
                          {isCreator ? (
                            <m.button
                              type="button"
                              {...tactileTapSubtle}
                              onClick={() => void handleCancelDuel(d.id)}
                              className="tao-btn-ghost gap-1 rounded-lg px-2 py-1 font-mono text-[9px] font-bold text-zinc-300 hover:border-rose-500/50 hover:text-rose-200"
                            >
                              <X className="h-3 w-3" /> İptal
                            </m.button>
                          ) : (
                            <m.button
                              type="button"
                              {...tactileTapSubtle}
                              onClick={() => void handleAcceptDuel(d)}
                              className={`rounded-lg px-2.5 py-1 font-mono text-[9px] font-black uppercase ${
                                d.creator_side === "LONG" ? "tao-btn-danger" : "tao-btn-primary"
                              }`}
                            >
                              {d.creator_side === "LONG" ? "SHORT" : "LONG"} Al &amp; Başlat
                            </m.button>
                          )}
                        </div>
                      )}

                      {d.status === "ACTIVE" && (
                        <div className="flex items-center gap-1.5">
                          <span
                            data-testid={`duel-countdown-${d.id}`}
                            data-golden-pulse={remSec > 0 && remSec <= 10 ? "true" : "false"}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-mono text-[10px] font-black ${
                              remSec > 0 && remSec <= 10
                                ? "border-amber-300 bg-amber-400/25 text-amber-100"
                                : "border-amber-400/60 bg-amber-500/20 text-amber-200"
                            }`}
                          >
                            <Timer className="h-3 w-3" />
                            {remSec}s · {deltaPct >= 0 ? "+" : ""}
                            {deltaPct.toFixed(3)}%
                          </span>
                          {onFocusStage && (
                            <m.button
                              type="button"
                              {...tactileTapSubtle}
                              data-testid={`duel-watch-stage-${d.id}`}
                              onClick={() => {
                                hapticShort();
                                playClick();
                                onFocusStage();
                              }}
                              className="rounded-lg border border-amber-500/45 bg-black/60 px-2 py-1 font-mono text-[9px] font-black text-amber-200 uppercase hover:bg-amber-500/20"
                            >
                              Masada İzle
                            </m.button>
                          )}
                        </div>
                      )}

                      {d.status === "SETTLED" && (
                        <span className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[9px] font-black text-emerald-200 uppercase">
                          Kazanan: {d.winner_nickname ?? "—"}
                        </span>
                      )}
                    </div>

                    {d.status === "ACTIVE" && d.challenger_nickname && (
                      <div className="mt-1.5 font-mono text-[10px] text-zinc-400">
                        Rakip: <strong className="text-zinc-200">{d.challenger_nickname}</strong> (
                        {d.challenger_side}) · Giriş: ${d.entry_price?.toFixed(2)}
                      </div>
                    )}
                  </m.div>
                );
              })}
              </AnimatePresence>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
