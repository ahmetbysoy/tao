import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import {
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Link2,
  LogOut,
  PlusCircle,
  ShieldCheck,
  Trophy,
  Users,
} from "lucide-react";
import { formatDurationCompact } from "../utils/debtEndurance";
import { FitilStats } from "../utils/fitilScoring";
import { hapticMedium, hapticShort } from "../utils/haptics";
import { panelReveal, TAO_SPRING_SNAPPY, tactileTap, tactileTapSubtle } from "../utils/motion";
import {
  ActiveCupSession,
  buildCupInviteUrl,
  createMahalleCup,
  CUP_DURATION_OPTIONS,
  CupParticipantRow,
  CupRow,
  fetchCupByCode,
  getOrCreateClientId,
  joinMahalleCup,
  loadSavedNickname,
  normalizeInviteCode,
  rankCupParticipants,
  saveCupSession,
  subscribeCupParticipants,
} from "../utils/mahalleKupasi";
import { playCashRegister, playClick } from "../utils/sfx";
import { isSupabaseConfigured } from "../utils/supabase";
import { ConfirmDialog } from "./ConfirmDialog";
import { SceneStateCard } from "./SceneStateCard";

interface MahalleKupasiProps {
  activeSession: ActiveCupSession | null;
  initialInviteCode: string | null;
  currentFitilStats: FitilStats;
  onSessionChange: (session: ActiveCupSession | null) => void;
  onNotify: (title: string, message: string, tone?: "danger" | "gold" | "success" | "info") => void;
}

export const MahalleKupasi: React.FC<MahalleKupasiProps> = ({
  activeSession,
  initialInviteCode,
  currentFitilStats,
  onSessionChange,
  onNotify,
}) => {
  const [mode, setMode] = useState<"join" | "create">(initialInviteCode ? "join" : "create");
  const [cupTitle, setCupTitle] = useState("Mahalle Akşam Kupası");
  const [nickname, setNickname] = useState(() => activeSession?.nickname || loadSavedNickname() || "");
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [joinCode, setJoinCode] = useState<string>(() => initialInviteCode ?? "");

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cupMeta, setCupMeta] = useState<CupRow | null>(null);
  const [participants, setParticipants] = useState<CupParticipantRow[]>([]);
  const [copiedType, setCopiedType] = useState<"code" | "link" | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  // TODO-VIS-007: Compact single-row golden invite strip by default so 10s Fitil Arena sits
  // above the fold; auto-expands immediately when entering via a ?cup=XXXX invite link.
  const [drawerOpen, setDrawerOpen] = useState<boolean>(() => Boolean(initialInviteCode));
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);

  const myClientId = useMemo(() => getOrCreateClientId(), []);

  useEffect(() => {
    if (initialInviteCode && !activeSession) {
      setMode("join");
      setJoinCode(initialInviteCode);
      setDrawerOpen(true);
    }
  }, [initialInviteCode, activeSession]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Load cup metadata & subscribe live to cup_participants
  useEffect(() => {
    if (!activeSession) {
      setCupMeta(null);
      setParticipants([]);
      return;
    }

    let cancelled = false;
    fetchCupByCode(activeSession.code).then((row) => {
      if (!cancelled) setCupMeta(row);
    });

    const unsub = subscribeCupParticipants(activeSession.code, setParticipants);
    return () => {
      cancelled = true;
      unsub();
    };
  }, [activeSession]);

  const ranked = useMemo(() => rankCupParticipants(participants), [participants]);

  const remainingMs = cupMeta ? Math.max(0, Number(cupMeta.ends_at_ms) - nowMs) : 0;
  const cupEnded = cupMeta ? cupMeta.status !== "active" || remainingMs <= 0 : false;

  const handleCopy = async (kind: "code" | "link") => {
    if (!activeSession) return;
    const text = kind === "code" ? activeSession.code : buildCupInviteUrl(activeSession.code);
    hapticShort();
    playClick();
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      onNotify(
        kind === "code" ? "Davet Kodu Kopyalandı" : "Davet Linki Kopyalandı",
        kind === "code"
          ? `Arkadaşlarına gönder: ${activeSession.code}`
          : "Link panoya alındı — arkadaşların üyelik açmadan katılabilir!",
        "success"
      );
      window.setTimeout(() => setCopiedType(null), 2000);
    } catch {
      onNotify("Kopyalanamadı", text, "info");
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    hapticMedium();

    const res = await createMahalleCup({
      title: cupTitle,
      hostName: nickname,
      durationMinutes,
      initialStats: currentFitilStats,
    });
    setBusy(false);

    if (res.error || !res.cup) {
      setErrorMsg(res.error ?? "Kupa oluşturulamadı.");
      return;
    }

    playCashRegister();
    setCupMeta(res.cup);
    const nextSession: ActiveCupSession = {
      code: res.cup.code,
      nickname: nickname.trim().slice(0, 24),
    };
    onSessionChange(nextSession);
    onNotify(
      `Mahalle Kupası Açıldı (${res.cup.code})`,
      "Davet kodunu paylaş — arkadaşların üye olmadan anında katılabilir!",
      "gold"
    );
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const norm = normalizeInviteCode(joinCode);
    if (!norm) {
      setErrorMsg("Davet kodu 6-10 harf/rakam olmalı (ör. KUPA7X).");
      return;
    }
    setBusy(true);
    hapticMedium();

    const res = await joinMahalleCup({
      code: norm,
      nickname,
      initialStats: currentFitilStats,
    });
    setBusy(false);

    if (res.error || !res.cup) {
      setErrorMsg(res.error ?? "Kupaya katılınamadı.");
      return;
    }

    playCashRegister();
    setCupMeta(res.cup);
    const nextSession: ActiveCupSession = {
      code: res.cup.code,
      nickname: nickname.trim().slice(0, 24),
    };
    onSessionChange(nextSession);
    onNotify("Kupaya Katıldın!", `${res.cup.title} (${res.cup.code}) masasına oturdun.`, "success");
  };

  const handleLeave = () => {
    hapticShort();
    playClick();
    saveCupSession(null);
    onSessionChange(null);
    onNotify("Kupadan Ayrıldın", "İstediğin zaman davet koduyla tekrar girebilirsin.", "info");
  };

  if (!isSupabaseConfigured()) {
    return (
      <SceneStateCard
        variant="offline"
        compact
        title="Mahalle Kupası Çevrimdışı"
        description="Mahalle Kupası odasına katılmak için Supabase bağlantısı gerekir."
      />
    );
  }

  const leader = ranked[0] ?? null;

  return (
    <section
      data-testid="mahalle-kupasi-panel"
      className={`rounded-xl border border-amber-500/35 bg-gradient-to-br from-[#141008] via-zinc-950 to-zinc-950 shadow-xl transition-all ${
        drawerOpen ? "p-3.5 sm:p-4" : "px-3 py-2 sm:px-3.5 sm:py-2.5"
      }`}
    >
      {/* TODO-VIS-007: Compact Golden Invite Strip (no cup) OR Compact Live Podium Strip (active cup) */}
      {!drawerOpen ? (
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src="/fitil/mahalle-kupasi-trophy.webp"
              alt="Mahalle Kupası"
              loading="lazy"
              className="h-9 w-9 shrink-0 rounded-lg border border-amber-500/45 bg-black object-cover shadow"
            />
            {activeSession ? (
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 font-display text-xs font-black tracking-wider text-amber-300 uppercase sm:text-sm">
                  <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span className="truncate">{cupMeta?.title || "Mahalle Kupası"}</span>
                  <span className="rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-black text-amber-200">
                    {activeSession.code}
                  </span>
                </div>
                <div className="mt-0.5 truncate font-mono text-[10px] text-zinc-400 tabular-nums">
                  {cupEnded ? "Kupa Bitti" : `Kalan ${formatDurationCompact(remainingMs)}`} ·{" "}
                  {ranked.length} yarışmacı
                  {leader ? ` · #1 ${leader.nickname} (${leader.consistency_score}p)` : ""}
                </div>
              </div>
            ) : (
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-display text-xs font-black tracking-wider text-amber-300 uppercase sm:text-sm">
                  <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span className="truncate">Mahalle Kupası</span>
                  <span className="hidden rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-emerald-300 sm:inline">
                    ARKADAŞLA YARIŞ
                  </span>
                </div>
                <p className="truncate text-[10.5px] text-zinc-400">
                  Üyeliksiz davet koduyla özel masa kur veya arkadaşının kupasına katıl.
                </p>
              </div>
            )}
          </div>

          <m.button
            type="button"
            {...tactileTapSubtle}
            aria-expanded={false}
            data-testid="mahalle-kupasi-toggle"
            onClick={() => {
              hapticShort();
              playClick();
              setDrawerOpen(true);
            }}
            className="tao-btn-primary min-h-[38px] shrink-0 gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-[11px] font-black sm:px-3"
          >
            <span>{activeSession ? "Kürsüyü Aç" : "Kupa Kur / Katıl"}</span>
            <ChevronDown className="h-3.5 w-3.5" />
          </m.button>
        </div>
      ) : (
        <AnimatePresence initial={false}>
        <m.div
          key="mahalle-kupasi-expanded"
          initial={panelReveal.initial}
          animate={panelReveal.animate}
          exit={panelReveal.exit}
          transition={panelReveal.transition}
        >
          {/* Expanded Header with bespoke Ottoman-cyberpunk trophy crest */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src="/fitil/mahalle-kupasi-trophy.webp"
                alt="Mahalle Kupası"
                loading="lazy"
                className="h-12 w-12 shrink-0 rounded-xl border border-amber-500/45 bg-black object-cover shadow-lg sm:h-14 sm:w-14"
              />
              <div>
                <h2 className="font-display flex flex-wrap items-center gap-2 text-sm font-black tracking-wider text-amber-300 uppercase sm:text-base">
                  <Trophy className="h-4 w-4 text-amber-400" />
                  Mahalle Kupası
                  <span className="rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                    ÜYELİKSİZ · DAVET KODU
                  </span>
                </h2>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  Aynı linkte arkadaşlarınla yarış — sıralama ham kârla değil{" "}
                  <strong className="text-amber-300">İstikrar Skoru (İsabet × Disiplin)</strong> ile belirlenir.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {activeSession && (
                <m.button
                  type="button"
                  data-testid="cup-leave-btn"
                  {...tactileTapSubtle}
                  onClick={() => {
                    hapticShort();
                    setConfirmLeaveOpen(true);
                  }}
                  className="tao-btn-ghost min-h-[40px] gap-1.5 rounded-xl px-3 text-xs font-bold"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Ayrıl
                </m.button>
              )}
              <m.button
                type="button"
                {...tactileTapSubtle}
                aria-expanded={true}
                data-testid="mahalle-kupasi-toggle"
                onClick={() => {
                  hapticShort();
                  playClick();
                  setDrawerOpen(false);
                }}
                className="tao-btn-ghost min-h-[40px] gap-1 rounded-xl border-amber-500/40 bg-amber-950/35 px-2.5 text-xs font-bold text-amber-200 hover:bg-amber-900/45"
              >
                <span>Daralt</span>
                <ChevronUp className="h-3.5 w-3.5" />
              </m.button>
            </div>
          </div>

      {/* LOBBY VIEW (Not currently in a cup) */}
      {!activeSession ? (
        <div className="space-y-3">
          {/* Mode Switcher */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-zinc-800 bg-black/60 p-1">
            <button
              type="button"
              onClick={() => {
                hapticShort();
                setErrorMsg(null);
                setMode("create");
              }}
              className={`relative min-h-[44px] cursor-pointer rounded-lg text-xs font-black tracking-wider uppercase transition-colors ${
                mode === "create"
                  ? "text-amber-200"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {mode === "create" && (
                <m.span
                  layoutId="mahalle-kupa-mode-pill"
                  transition={TAO_SPRING_SNAPPY}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-lg bg-amber-500/25 ring-1 ring-amber-500/60"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                <PlusCircle className="h-4 w-4" />
                Yeni Kupa Kur
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                hapticShort();
                setErrorMsg(null);
                setMode("join");
              }}
              className={`relative min-h-[44px] cursor-pointer rounded-lg text-xs font-black tracking-wider uppercase transition-colors ${
                mode === "join"
                  ? "text-cyan-200"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {mode === "join" && (
                <m.span
                  layoutId="mahalle-kupa-mode-pill"
                  transition={TAO_SPRING_SNAPPY}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-lg bg-cyan-500/25 ring-1 ring-cyan-500/60"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                <Users className="h-4 w-4" />
                Kodla Katıl
              </span>
            </button>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-red-500/50 bg-red-950/40 px-3 py-2 text-xs text-red-200">
              {errorMsg}
            </div>
          )}

          {mode === "create" ? (
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block font-mono text-[10px] font-bold text-zinc-400 uppercase">
                    Kupa Adı
                  </span>
                  <input
                    value={cupTitle}
                    onChange={(e) => setCupTitle(e.target.value)}
                    maxLength={48}
                    required
                    placeholder="Kadıköy Akşam Kupası"
                    className="min-h-[44px] w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-sm text-white placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block font-mono text-[10px] font-bold text-zinc-400 uppercase">
                    Takma Adın
                  </span>
                  <input
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    maxLength={24}
                    required
                    placeholder="Örn: Beşiktaşlı Mert"
                    className="min-h-[44px] w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-sm text-white placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
                  />
                </label>
              </div>

              <div>
                <span className="mb-1.5 block font-mono text-[10px] font-bold text-zinc-400 uppercase">
                  Kupa Süresi
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {CUP_DURATION_OPTIONS.map((opt) => (
                    <button
                      key={opt.minutes}
                      type="button"
                      onClick={() => {
                        hapticShort();
                        setDurationMinutes(opt.minutes);
                      }}
                      className={`min-h-[44px] cursor-pointer rounded-xl border font-mono text-xs font-bold transition ${
                        durationMinutes === opt.minutes
                          ? "border-amber-500 bg-amber-500/20 text-amber-200"
                          : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <m.button
                type="submit"
                {...tactileTap}
                disabled={busy}
                className="tao-btn-primary min-h-[48px] w-full rounded-xl px-4 text-sm font-black tracking-wider uppercase"
              >
                {busy ? "Kupa Açılıyor..." : "Davet Kodu Oluştur & Başlat"}
              </m.button>
            </form>
          ) : (
            <form onSubmit={handleJoin} className="space-y-3">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block font-mono text-[10px] font-bold text-zinc-400 uppercase">
                    Davet Kodu
                  </span>
                  <input
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    maxLength={12}
                    required
                    placeholder="Örn: KUPA7X"
                    className="min-h-[44px] w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 font-mono text-base font-black tracking-[0.2em] text-cyan-300 uppercase placeholder:tracking-normal placeholder:font-normal placeholder:text-zinc-600 focus:border-cyan-500 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block font-mono text-[10px] font-bold text-zinc-400 uppercase">
                    Takma Adın
                  </span>
                  <input
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    maxLength={24}
                    required
                    placeholder="Örn: Kadıköylü Deniz"
                    className="min-h-[44px] w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-sm text-white placeholder:text-zinc-600 focus:border-cyan-500 focus:outline-none"
                  />
                </label>
              </div>

              <m.button
                type="submit"
                {...tactileTap}
                disabled={busy}
                className="tao-btn-primary min-h-[48px] w-full rounded-xl px-4 text-sm font-black tracking-wider uppercase"
              >
                {busy ? "Masaya Giriliyor..." : "Davet Koduyla Kupaya Katıl"}
              </m.button>
            </form>
          )}
        </div>
      ) : (
        /* ACTIVE CUP ROOM */
        <div className="space-y-3">
          {/* Room Banner + Invite Share Actions */}
          <div className="flex flex-col gap-3 rounded-xl border border-amber-500/40 bg-black/55 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-sm font-black text-white uppercase">
                  {cupMeta?.title ?? "Mahalle Kupası"}
                </span>
                <span className="rounded-md border border-amber-400/60 bg-amber-500/20 px-2 py-0.5 font-mono text-xs font-black tracking-[0.18em] text-amber-200">
                  {activeSession.code}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-3 font-mono text-[11px] text-zinc-400">
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-cyan-400" />
                  {ranked.length} yarışmacı
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-bold ${
                    cupEnded ? "text-red-400" : "text-emerald-400"
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  {cupEnded ? "SÜRE DOLDU" : `Kalan: ${formatDurationCompact(remainingMs)}`}
                </span>
                <span>
                  Sen: <strong className="text-white">{activeSession.nickname}</strong>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex">
              <button
                type="button"
                onClick={() => handleCopy("code")}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-xs font-bold text-zinc-200 transition hover:bg-zinc-800 active:scale-95"
              >
                {copiedType === "code" ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                Kodu Kopyala
              </button>
              <button
                type="button"
                onClick={() => handleCopy("link")}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-amber-500/60 bg-amber-500/20 px-3 text-xs font-black text-amber-200 transition hover:bg-amber-500/30 active:scale-95"
              >
                {copiedType === "link" ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                Davet Linki
              </button>
            </div>
          </div>

          {/* Sync rule note */}
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-950/20 px-3 py-2 text-[11px] text-emerald-200">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              Aşağıdaki Fitil Avı&apos;nda tamamladığın her gerçek 10 sn tur bu tabloya canlı işlenir.
              Sıralama yalnızca <strong>İstikrar Skoru (İsabet × Disiplin)</strong> iledir.
            </span>
          </div>

          {/* TODO-009: Raised Championship Podium Stage (Top-3 Gold / Silver / Bronze) */}
          {ranked.length >= 2 && (
            <div className="grid grid-cols-3 items-end gap-2 rounded-xl border border-amber-500/30 bg-gradient-to-b from-amber-950/25 via-black/70 to-black/90 px-3 pt-4 pb-2.5">
              {[
                { idx: 1, medal: "GÜMÜŞ", ring: "border-zinc-300/70 bg-zinc-800/60", barH: "h-12", badge: "bg-zinc-300 text-black" },
                { idx: 0, medal: "ALTIN", ring: "border-amber-400 bg-amber-500/20 shadow-[0_0_24px_rgba(245,158,11,0.28)]", barH: "h-16", badge: "bg-amber-400 text-black" },
                { idx: 2, medal: "BRONZ", ring: "border-orange-600/70 bg-orange-950/40", barH: "h-9", badge: "bg-orange-600 text-white" },
              ].map((slot) => {
                const p = ranked[slot.idx];
                if (!p) {
                  return (
                    <div
                      key={slot.medal}
                      className="flex flex-col items-center justify-end text-center opacity-40"
                    >
                      <span className="font-mono text-[9px] text-zinc-500">BOŞ KÜRSÜ</span>
                      <div className={`mt-1.5 w-full rounded-t-lg border border-dashed border-zinc-800 ${slot.barH}`} />
                    </div>
                  );
                }
                const isMe = p.client_id === myClientId;
                return (
                  <div
                    key={p.id}
                    className="flex min-w-0 flex-col items-center justify-end text-center"
                  >
                    <span className={`rounded-full px-2 py-0.5 font-mono text-[9px] font-black ${slot.badge}`}>
                      #{slot.idx + 1} {slot.medal}
                    </span>
                    <div className="mt-1 max-w-full truncate font-display text-xs font-black text-white uppercase">
                      {p.nickname}
                      {isMe ? " ★" : ""}
                    </div>
                    <div className="font-mono text-[11px] font-black text-amber-300">
                      {p.recomputedConsistencyScore} pts
                    </div>
                    <div
                      className={`mt-1.5 flex w-full items-center justify-center rounded-t-lg border ${slot.ring} ${slot.barH} font-mono text-[10px] font-bold text-zinc-200`}
                    >
                      %{p.accuracyPct.toFixed(0)} · {p.rounds}T
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Live Realtime Cup Leaderboard */}
          <div className="space-y-1.5">
            {ranked.length === 0 ? (
              <div className="rounded-lg border border-zinc-800 bg-black/40 p-4 text-center text-xs text-zinc-500">
                Yarışmacılar yükleniyor...
              </div>
            ) : (
              ranked.map((row, index) => {
                const isMe = row.client_id === myClientId;
                return (
                  <div
                    key={row.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                      isMe
                        ? "border-amber-500/60 bg-amber-950/25"
                        : "border-zinc-800/90 bg-zinc-900/50"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-black ${
                          index === 0
                            ? "bg-amber-500 text-black"
                            : index === 1
                            ? "bg-zinc-300 text-black"
                            : index === 2
                            ? "bg-orange-700 text-white"
                            : "bg-zinc-800 text-zinc-400"
                        }`}
                      >
                        #{index + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-display text-xs font-black text-white uppercase">
                            {row.nickname}
                          </span>
                          {isMe && (
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-300">
                              SEN
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-zinc-400">
                          {row.rounds} tur · İsabet %{row.accuracyPct.toFixed(0)} · Disiplin{" "}
                          {Number(row.discipline_multiplier).toFixed(2)}x · En iyi seri{" "}
                          {row.best_streak}
                        </div>
                      </div>
                    </div>

                    <div className="text-right font-mono">
                      <div className="flex items-center justify-end gap-1 text-sm font-black text-amber-300">
                        <Award className="h-3.5 w-3.5 text-amber-400" />
                        {row.recomputedConsistencyScore}
                      </div>
                      <div className="text-[10px] text-zinc-500">
                        {Math.round(Number(row.points)).toLocaleString("en-US")} puan
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
        </m.div>
        </AnimatePresence>
      )}

      <ConfirmDialog
        open={confirmLeaveOpen}
        title="Mahalle Kupasından Ayrıl"
        subtitle={activeSession ? `Aktif masa kodu: ${activeSession.code}` : undefined}
        tone="danger"
        confirmLabel="Kupadan Ayrıl"
        cancelLabel="Kupada Kal"
        description={
          <>
            <strong className="text-amber-300">{cupMeta?.title || "Mahalle Kupası"}</strong>{" "}
            masasından ayrılmak üzeresin. İstediğin zaman davet koduyla{" "}
            {activeSession ? `(${activeSession.code}) ` : ""}tekrar katılabilirsin.
          </>
        }
        onCancel={() => setConfirmLeaveOpen(false)}
        onConfirm={() => {
          setConfirmLeaveOpen(false);
          handleLeave();
        }}
      />
    </section>
  );
};
