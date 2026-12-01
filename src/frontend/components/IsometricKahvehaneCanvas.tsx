import React, { useEffect, useRef, useState } from "react";
import { m, useReducedMotion } from "framer-motion";
import { FileText, Flame, Layers, ShieldAlert, Sparkles, Swords, Timer, TrendingDown, TrendingUp, Users, Volume2 } from "lucide-react";
import { DUEL_GOLDEN_PULSE_WINDOW_SEC, DuelStageBanner, describeDuelStageBanner, recomputeDuelCountdown } from "../utils/senetDuelBridge";
import { DebtRow, TraderRow } from "../utils/supabase";
import { hapticShort } from "../utils/haptics";
import { playClick } from "../utils/sfx";
import { speakStreetEvent, StreetEventKind, TraderVoiceId } from "../utils/tts";
import {
  CIRAK_AVATAR_SRC,
  isTraderInFearVisualState,
  LIPSYNC_FRAME_IDS,
  MouthState,
} from "../utils/avatars";
import { AmbientParticlePool } from "../utils/particlePool";
import { voiceBus } from "../utils/voiceBus";
import { cinematicDirector } from "../utils/cinematicDirector";
import { useCanvasLifecycle } from "../utils/useCanvasLifecycle";
import { PlayerAvatarId } from "../utils/playerSeat";
import {
  ROOM_REACTIONS,
  RoomReactionEvent,
  RoomReactionKind,
} from "../utils/kahvehanePresence";
import {
  AabbRect,
  computeKahvehaneGeometry,
  countAabbOverlaps,
  KAHVEHANE_SEATS,
  LabelCandidate,
  resolveLabelCollisions,
} from "../utils/kahvehaneLabelLayout";
import {
  drawCentralBrassLedger,
  drawLiveRoomDynamics,
  drawSeatFurniture,
  drawTeaGlassWithSteam,
  renderStaticKahvehaneRoom,
  StaticRoomMeta,
} from "../utils/kahvehaneRoomRenderer";
import { CharacterAvatar } from "./CharacterAvatar";

export interface KahvehaneFxEvent {
  id: number;
  type: "enforcer" | "collect";
  traderId: string;
  amount?: number;
  createdAtMs: number;
}

export interface KahvehanePlayerSeatSummary {
  seated: boolean;
  nickname: string;
  avatarId?: PlayerAvatarId;
  totalEquity: number;
  openPnl: number;
  openCount: number;
}

interface IsometricKahvehaneCanvasProps {
  traders: TraderRow[];
  openPositions: Array<{
    traderId: string;
    symbol: string;
    side: "LONG" | "SHORT";
    leverage: number;
    marginUsdt?: number;
  }>;
  debts: DebtRow[];
  openPnlByTrader: Record<string, number>;
  recentLiqTraders: Record<string, number>;
  livePrices: Record<string, number>;
  tefeciProfit: number;
  fxEvents?: KahvehaneFxEvent[];
  playerSeat?: KahvehanePlayerSeatSummary;
  /** TODO-VIS-018: genuinely ACTIVE Senet Düellosu projected straight onto the 2.5D table. */
  activeDuel?: DuelStageBanner | null;
  onlineCount?: number;
  reactions?: RoomReactionEvent[];
  onSendReaction?: (kind: RoomReactionKind) => void;
  onOpenDossier?: (traderId: TraderVoiceId) => void;
}

interface DrawableLabelSpec {
  id: string;
  text: string;
  font: string;
  bg: string;
  border: string;
  color: string;
  radius: number;
}

/**
 * FAZ B2 + C2 + E1 + TODO-VIS-004: Living 2.5D Istanbul Underground Kahvehane Canvas.
 * - Offscreen-cached walnut lambri back wall, rain-streaked Bosphorus night windows & live BTC/ETH/SOL Neon Döviz Panosu
 * - Hanging brass lantern volumetric light cone + directional AI vocal spotlight beam
 * - Rim-anchored walnut kahvehane chairs, ince belli Turkish tea glasses with steam & central brass vault ledger
 * - Deterministic AABB zero-collision label solver across Desktop (1440px) & Mobile (390px)
 * - Zero-Math.random() pooled particles, 3-frame lip-sync, 6th Seat ("SEN"), Çırak Raid & Golden Chip FX
 */
export const IsometricKahvehaneCanvas: React.FC<IsometricKahvehaneCanvasProps> = ({
  traders,
  openPositions,
  debts,
  openPnlByTrader,
  recentLiqTraders,
  livePrices,
  tefeciProfit,
  fxEvents = [],
  playerSeat,
  activeDuel = null,
  onlineCount = 1,
  reactions = [],
  onSendReaction,
  onOpenDossier,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticRoomCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticRoomMetaRef = useRef<{
    key: string;
    meta: StaticRoomMeta | null;
  }>({ key: "", meta: null });

  const lifecycle = useCanvasLifecycle(canvasRef, {
    minWidth: 320,
    minHeight: 280,
    defaultWidth: 640,
    defaultHeight: 340,
    threshold: 0.05,
  });
  const avatarImagesRef = useRef<Record<string, HTMLImageElement>>({});
  const tableArtRef = useRef<HTMLImageElement | null>(null);
  const voiceRef = useRef<{
    speaker: TraderVoiceId | null;
    amp: number;
    mouth: MouthState;
  }>({
    speaker: null,
    amp: 0,
    mouth: "closed",
  });

  // FAZ E1: Dynamic 2.5D Camera Rig (smooth lerp pan/zoom focus on events & clicks)
  const cameraRef = useRef<{
    x: number;
    y: number;
    zoom: number;
    targetX: number;
    targetY: number;
    targetZoom: number;
    holdUntilMs: number;
  }>({
    x: 0.5,
    y: 0.5,
    zoom: 1,
    targetX: 0.5,
    targetY: 0.5,
    targetZoom: 1,
    holdUntilMs: 0,
  });

  // FAZ C3 + TODO-005: Seat reaction shake, focus beacon & deterministic inter-character banter bubbles
  const reactionRef = useRef<{
    seatShake: Record<string, number>;
    banter: { seatId: string; text: string; untilMs: number } | null;
    regimeFlashUntilMs: number;
    regimeColor: "crimson" | "emerald" | "amber";
    focusSeatId: string | null;
    focusUntilMs: number;
    focusDurationMs: number;
    playerWelcomeSparkPending: boolean;
  }>({
    seatShake: {},
    banter: null,
    regimeFlashUntilMs: 0,
    regimeColor: "amber",
    focusSeatId: null,
    focusUntilMs: 0,
    focusDurationMs: 3200,
    playerWelcomeSparkPending: false,
  });

  const [showHeatmap, setShowHeatmap] = useState<boolean>(true);
  const showHeatmapRef = useRef<boolean>(showHeatmap);
  showHeatmapRef.current = showHeatmap;

  // TODO-VIS-018: SINGLE 1s countdown timer derived from the real `ends_at` (never a second rAF loop).
  const bannerReducedMotion = useReducedMotion();
  const activeDuelId = activeDuel?.duelId ?? null;
  const [duelClockMs, setDuelClockMs] = useState<number>(() => Date.now());
  useEffect(() => {
    if (!activeDuelId) return;
    setDuelClockMs(Date.now());
    const timer = window.setInterval(() => setDuelClockMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeDuelId]);

  const duelCountdown = activeDuel ? recomputeDuelCountdown(activeDuel, duelClockMs) : null;
  const duelGoldenPulse = Boolean(duelCountdown?.goldenPulse);
  const duelBannerVisible = Boolean(activeDuel && duelCountdown && !duelCountdown.expired);
  const duelRemainingSec = duelCountdown?.remainingSec ?? -1;
  const duelProgress01 = duelCountdown?.progress01 ?? 0;
  const duelBannerLabel =
    activeDuel && duelCountdown ? describeDuelStageBanner(activeDuel, duelCountdown) : "";

  // Read-only duel telemetry on the canvas dataset (consumed by the draw loop + E2E specs).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const live = Boolean(activeDuel && duelRemainingSec > 0);
    canvas.dataset.duelSymbol = live && activeDuel ? activeDuel.symbolShort : "";
    canvas.dataset.duelStakePts = live && activeDuel ? String(activeDuel.stakePts) : "";
    canvas.dataset.duelRemainingSec = live ? String(duelRemainingSec) : "";
    canvas.dataset.duelGoldenPulse = live ? (duelGoldenPulse ? "true" : "false") : "";
    canvas.dataset.duelGoldenPulseWindowSec = String(DUEL_GOLDEN_PULSE_WINDOW_SEC);
  }, [activeDuel, duelRemainingSec, duelGoldenPulse]);

  const stateRef = useRef({
    traders,
    openPositions,
    debts,
    openPnlByTrader,
    recentLiqTraders,
    livePrices,
    tefeciProfit,
    fxEvents,
    playerSeat,
    duelGoldenPulse,
    duelProgress01,
  });
  stateRef.current = {
    traders,
    openPositions,
    debts,
    openPnlByTrader,
    recentLiqTraders,
    livePrices,
    tefeciProfit,
    fxEvents,
    playerSeat,
    duelGoldenPulse,
    duelProgress01,
  };

  const [selectedTrader, setSelectedTrader] = useState<{
    id: TraderVoiceId;
    name: string;
    quote: string;
    isFear: boolean;
  } | null>(null);

  const anyFearMode = traders.some((t) => Number(t.fear_trades_remaining ?? 0) > 0);

  // Subscribe to voiceBus amplitude + mouthState for zero-rerender lip-sync & spotlight on Canvas
  useEffect(() => {
    const u1 = voiceBus.subscribe((st) => {
      voiceRef.current.speaker = st.speaking ? st.speaker : null;
      if (!st.speaking) {
        voiceRef.current.amp = 0;
        voiceRef.current.mouth = "closed";
      }
    });
    const u2 = voiceBus.subscribeAmplitude((amp, sp, mouth) => {
      voiceRef.current.speaker = sp;
      voiceRef.current.amp = amp;
      voiceRef.current.mouth = mouth;
    });
    const u3 = cinematicDirector.subscribeCues((cue) => {
      const now = Date.now();
      const canvas = canvasRef.current;
      const w = canvas ? canvas.clientWidth || 640 : 640;
      const h = canvas ? canvas.clientHeight || 340 : 340;
      const geom = computeKahvehaneGeometry(w, h);
      const isPlayerCue = cue.traderId === "player";
      const targetSeat = isPlayerCue
        ? {
            nx: Math.max(0.08, Math.min(0.92, geom.playerX / Math.max(1, w))),
            ny: Math.max(0.08, Math.min(0.92, geom.playerY / Math.max(1, h))),
          }
        : geom.seats.find((s) => s.id === cue.traderId);
      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      const focusDurationMs = isPlayerCue
        ? 1800
        : cue.kind === "focus_seat"
        ? 3200
        : 2200;
      const targetZoom = isPlayerCue ? 1.2 : cue.kind === "focus_seat" ? 1.18 : 1.14;
      if (targetSeat && !prefersReduced && cinematicDirector.getQuality() !== "low") {
        cameraRef.current.targetX = targetSeat.nx;
        cameraRef.current.targetY = targetSeat.ny;
        cameraRef.current.targetZoom = targetZoom;
        cameraRef.current.holdUntilMs = now + focusDurationMs;
      }
      if (cue.kind === "focus_seat" && cue.traderId) {
        reactionRef.current.focusSeatId = cue.traderId;
        reactionRef.current.focusUntilMs = now + focusDurationMs;
        reactionRef.current.focusDurationMs = focusDurationMs;
        reactionRef.current.regimeColor = "amber";
        reactionRef.current.regimeFlashUntilMs = now + (isPlayerCue ? 1800 : 1400);
        if (isPlayerCue) {
          reactionRef.current.playerWelcomeSparkPending = true;
        }
        if (canvas) {
          canvas.dataset.focusSeat = cue.traderId;
          canvas.dataset.focusDurationMs = String(focusDurationMs);
          canvas.dataset.cameraTargetZoom =
            !prefersReduced && cinematicDirector.getQuality() !== "low"
              ? targetZoom.toFixed(2)
              : "1.00";
          if (targetSeat) {
            canvas.dataset.cameraTargetX = targetSeat.nx.toFixed(3);
            canvas.dataset.cameraTargetY = targetSeat.ny.toFixed(3);
          }
        }
      }
      if (cue.kind === "liquidation" && cue.traderId) {
        reactionRef.current.seatShake[cue.traderId] = now + 900;
        reactionRef.current.regimeColor = "crimson";
        reactionRef.current.regimeFlashUntilMs = now + 2400;
        const neighbor =
          cue.traderId === "selo"
            ? { seatId: "sevil", text: "75x yine patladı..." }
            : cue.traderId === "mehmet"
            ? { seatId: "nuri", text: "Stop şarttı evlat." }
            : { seatId: "mehmet", text: "Fitili ters yedi!" };
        reactionRef.current.banter = { ...neighbor, untilMs: now + 3200 };
      } else if (cue.kind === "whale_hit") {
        reactionRef.current.regimeColor = "crimson";
        reactionRef.current.regimeFlashUntilMs = now + 2600;
        reactionRef.current.banter = {
          seatId: "kemal",
          text: "Tahtada balina var!",
          untilMs: now + 3200,
        };
      } else if (cue.kind === "big_profit" || cue.kind === "debt_collect") {
        reactionRef.current.regimeColor = "emerald";
        reactionRef.current.regimeFlashUntilMs = now + 1800;
        if (cue.traderId) {
          const peer = cue.traderId === "sevil" ? "nuri" : "sevil";
          reactionRef.current.banter = {
            seatId: peer,
            text: cue.kind === "debt_collect" ? "Kasa doluyor!" : "Temiz kâr aldı!",
            untilMs: now + 2800,
          };
        }
      } else if (cue.kind === "enforcer_dispatch" && cue.traderId) {
        reactionRef.current.seatShake[cue.traderId] = now + 1100;
        reactionRef.current.regimeColor = "amber";
        reactionRef.current.regimeFlashUntilMs = now + 2000;
      }
    });
    return () => {
      u1();
      u2();
      u3();
    };
  }, []);

  // Preload portraits (incl. pixel-aligned lip-sync mouth frames) + responsive carved baize table artwork
  useEffect(() => {
    if (!tableArtRef.current) {
      const tableImg = new Image();
      const useMobileFelt = typeof window !== "undefined" && window.innerWidth < 768;
      tableImg.src = useMobileFelt
        ? "/scenes/kahvehane-table-felt-mobile.webp"
        : "/scenes/kahvehane-table-felt.webp";
      tableArtRef.current = tableImg;
    }

    const keys = [
      "selo",
      "mehmet",
      "nuri",
      "kemal",
      "sevil",
      "tefeci",
      "selo_fear",
      "mehmet_fear",
      "nuri_fear",
      "kemal_fear",
      "sevil_fear",
      "selo_profit",
      "mehmet_profit",
      "nuri_profit",
      "kemal_profit",
      "sevil_profit",
      "selo_liquidated",
      "mehmet_liquidated",
      "nuri_liquidated",
      "kemal_liquidated",
      "sevil_liquidated",
      "selo_tilt",
      "mehmet_tilt",
      "nuri_tilt",
      "kemal_tilt",
      "sevil_tilt",
      "selo_talk_half",
      "selo_talk_open",
      "mehmet_talk_half",
      "mehmet_talk_open",
      "nuri_talk_half",
      "nuri_talk_open",
      "kemal_talk_half",
      "kemal_talk_open",
      "sevil_talk_half",
      "sevil_talk_open",
      "tefeci_talk_half",
      "tefeci_talk_open",
      "tefeci_angry",
      "tefeci_collect",
      "cirak",
      "cirak_raid",
      "player_baron",
      "player_sniper",
      "player_kabadayi",
      "player_kahin",
    ];
    keys.forEach((key) => {
      if (avatarImagesRef.current[key]) return;
      const img = new Image();
      img.src = key === "cirak" ? CIRAK_AVATAR_SRC : `/avatars/${key}.webp`;
      avatarImagesRef.current[key] = img;
    });
  }, []);

  // TODO-003 + TODO-VIS-004: Unified Canvas Lifecycle loop with offscreen room cache & collision-free layout
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotionMql =
      typeof window !== "undefined" && window.matchMedia
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;

    const particlePool = new AmbientParticlePool(48);
    let seededForSize = false;
    const seenFxIds = new Set<number>();

    let tick = 0;
    let lastFrameMs = 0;

    return lifecycle.startLoop((tsMs: number) => {
      if (lifecycle.isPaused()) {
        lifecycle.resetFpsWindow(tsMs);
        return;
      }
      const quality = lifecycle.qualityRef.current ?? "high";
      const reducedMotion = Boolean(reducedMotionMql?.matches);
      const targetFps = quality === "low" || reducedMotion ? 10 : 30;
      const minFrameMs = lifecycle.getFrameIntervalMs(targetFps);
      if (tsMs - lastFrameMs < minFrameMs) {
        return;
      }
      lastFrameMs = tsMs;
      lifecycle.reportFrame(tsMs, targetFps);

      if (!reducedMotion) {
        tick += quality === "low" ? 0.014 : 0.05;
      }
      const { width, height, dpr, resized } = lifecycle.syncBackingStore(canvas);
      const geom = computeKahvehaneGeometry(width, height);
      const { cx, cy, rx, ry, avatarR, bossRadius, isCompact } = geom;

      // Offscreen-cached static architectural interior (walnut lambri wall, night windows, floor, lamp)
      const cacheKey = `${Math.round(width)}x${Math.round(height)}@${dpr.toFixed(2)}`;
      if (
        !staticRoomCanvasRef.current ||
        staticRoomMetaRef.current.key !== cacheKey ||
        !staticRoomMetaRef.current.meta
      ) {
        if (!staticRoomCanvasRef.current && typeof document !== "undefined") {
          staticRoomCanvasRef.current = document.createElement("canvas");
        }
        if (staticRoomCanvasRef.current) {
          staticRoomMetaRef.current = {
            key: cacheKey,
            meta: renderStaticKahvehaneRoom(staticRoomCanvasRef.current, geom, dpr),
          };
        }
      }

      if ((!seededForSize || resized) && quality !== "low" && !reducedMotion) {
        particlePool.seedAmbient(width, height, quality === "high" ? 12 : 6, "lantern_mote");
        particlePool.seedAmbient(width, height, quality === "high" ? 8 : 4, "tea_steam");
        seededForSize = true;
      }

      // Smooth 2.5D Camera Rig step (disabled in low power or prefers-reduced-motion mode)
      const cam = cameraRef.current;
      const nowMs = Date.now();
      if (quality === "low" || reducedMotion) {
        cam.x = 0.5;
        cam.y = 0.5;
        cam.zoom = 1;
        cam.targetX = 0.5;
        cam.targetY = 0.5;
        cam.targetZoom = 1;
      } else {
        if (cam.holdUntilMs > 0 && nowMs > cam.holdUntilMs) {
          cam.targetX = 0.5;
          cam.targetY = 0.5;
          cam.targetZoom = 1;
          cam.holdUntilMs = 0;
        }
        cam.x += (cam.targetX - cam.x) * 0.09;
        cam.y += (cam.targetY - cam.y) * 0.09;
        cam.zoom += (cam.targetZoom - cam.zoom) * 0.09;
      }

      const {
        traders: liveTraders,
        openPositions: livePos,
        debts: liveDebts,
        openPnlByTrader: pnlMap,
        recentLiqTraders: liqMap,
        livePrices: liveTicks,
        tefeciProfit: bossProfit,
        fxEvents: liveFx,
        playerSeat: livePlayer,
        duelGoldenPulse: liveDuelGoldenPulse,
        duelProgress01: liveDuelProgress01,
      } = stateRef.current;

      const now = Date.now();
      const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(tick * 2.1);
      const traderById = new Map(liveTraders.map((t) => [t.id, t]));
      const activeSpeaker = voiceRef.current.speaker;
      const activeAmp = voiceRef.current.amp;
      const netRoomPnl = Object.values(pnlMap).reduce((acc, v) => acc + v, 0);
      const seatById = new Map(geom.seats.map((s) => [s.id, s]));

      ctx.save();
      ctx.scale(dpr, dpr);
      if (Math.abs(cam.zoom - 1) > 0.002) {
        ctx.translate(width * 0.5, height * 0.5);
        ctx.scale(cam.zoom, cam.zoom);
        ctx.translate(-cam.x * width, -cam.y * height);
      }

      // 1. Offscreen-Cached Architectural Interior Blit (Lambri Wall + Night Windows + Parquet Floor)
      if (staticRoomCanvasRef.current) {
        ctx.drawImage(staticRoomCanvasRef.current, 0, 0, width, height);
      }

      // 1B. Live Room Dynamics (Window Rain + Real BTC/ETH/SOL Döviz Panosu + Volumetric Brass Lantern)
      const playerWelcomeActive =
        Boolean(livePlayer?.seated) &&
        reactionRef.current.focusSeatId === "player" &&
        reactionRef.current.focusUntilMs > now;
      const playerWelcomeRem01 = playerWelcomeActive
        ? Math.max(
            0,
            Math.min(
              1,
              (reactionRef.current.focusUntilMs - now) /
                Math.max(1, reactionRef.current.focusDurationMs)
            )
          )
        : 0;
      if (
        reactionRef.current.focusSeatId &&
        reactionRef.current.focusUntilMs <= now &&
        canvas.dataset.focusSeat
      ) {
        canvas.dataset.focusSeat = "";
        canvas.dataset.cameraTargetZoom = "1.00";
      }

      const speakerSeat =
        activeSpeaker && activeSpeaker !== "tefeci"
          ? seatById.get(activeSpeaker) ?? null
          : activeSpeaker === "tefeci"
          ? { x: cx, y: geom.bossY }
          : playerWelcomeActive
          ? { x: geom.playerX, y: geom.playerY }
          : null;

      if (staticRoomMetaRef.current.meta) {
        drawLiveRoomDynamics(ctx, geom, staticRoomMetaRef.current.meta, {
          tick,
          quality,
          reducedMotion,
          livePrices: liveTicks,
          netRoomPnl,
          activeSpeakerSeat: speakerSeat,
          activeAmp: activeSpeaker ? activeAmp : playerWelcomeRem01 * 0.7,
        });
      }

      // 2. 2.5D Isometric Carved Kahvehane Table + Bespoke Table Felt Art
      ctx.save();
      // Deep soft floor shadow anchoring the carved mahogany table
      ctx.beginPath();
      ctx.ellipse(cx, cy + 16, rx + 16, ry + 15, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0,0,0,0.72)";
      ctx.fill();

      // Thick carved mahogany bezel rim with warm brass highlight
      const rimGrad = ctx.createLinearGradient(cx, cy - ry - 12, cx, cy + ry + 12);
      rimGrad.addColorStop(0, "#472915");
      rimGrad.addColorStop(0.5, "#2b190d");
      rimGrad.addColorStop(1, "#180d07");
      ctx.beginPath();
      ctx.ellipse(cx, cy + 8, rx + 11, ry + 11, 0, 0, Math.PI * 2);
      ctx.fillStyle = rimGrad;
      ctx.fill();
      ctx.strokeStyle = "rgba(245, 158, 11, 0.58)";
      ctx.lineWidth = 2.1;
      ctx.stroke();

      // Clip bespoke carved baize table artwork inside the table ellipse
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.clip();

      const feltGrad = ctx.createRadialGradient(cx, cy - 10, 10, cx, cy, rx);
      feltGrad.addColorStop(0, "#124233");
      feltGrad.addColorStop(0.75, "#09211b");
      feltGrad.addColorStop(1, "#061513");
      ctx.fillStyle = feltGrad;
      ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);

      const tableImg = tableArtRef.current;
      if (tableImg && tableImg.complete && tableImg.naturalWidth > 0) {
        ctx.globalAlpha = 0.7;
        ctx.drawImage(tableImg, cx - rx * 1.08, cy - ry * 1.15, rx * 2.16, ry * 2.3);
        ctx.globalAlpha = 1;
      }

      // Trigger one-shot pooled particle bursts for new enforcer/collect events
      liveFx.forEach((fx) => {
        if (seenFxIds.has(fx.id) || quality === "low" || reducedMotion) return;
        seenFxIds.add(fx.id);
        const target = seatById.get(fx.traderId as TraderVoiceId);
        if (!target) return;
        particlePool.spawnBurst(
          target.x,
          target.y,
          fx.type === "collect" ? "gold_spark" : "crimson_ember",
          quality === "high" ? 10 : 5
        );
      });

      // Collect all text capsules & obstacles for deterministic zero-overlap AABB pass
      const labelCandidates: LabelCandidate[] = [];
      const labelSpecs = new Map<string, DrawableLabelSpec>();
      const labelObstacles: AabbRect[] = [];

      // 2.5D Leveraged Volume & Risk Depth Heatmap clipped inside table felt
      if (showHeatmapRef.current) {
        geom.seats.forEach((seat) => {
          const trPos = livePos.filter((p) => p.traderId === seat.id);
          const tr = traderById.get(seat.id);
          const leveragedNotional = trPos.reduce(
            (sum, p) => sum + (p.marginUsdt ?? 150) * p.leverage,
            0
          );
          const maxLev = trPos.reduce((m, p) => Math.max(m, p.leverage), 0);
          if (leveragedNotional <= 0 && Number(tr?.balance ?? 1000) >= 850) return;

          const heatIntensity = Math.min(1, Math.max(0.22, leveragedNotional / 18_000));
          const hx = seat.heatX;
          const hy = seat.heatY;
          const hr = (isCompact ? 26 : 36) + heatIntensity * (isCompact ? 30 : 48) + pulse * 4;

          const hGrad = ctx.createRadialGradient(hx, hy, 4, hx, hy, hr);
          if (maxLev >= 50 || leveragedNotional >= 10_000) {
            hGrad.addColorStop(0, `rgba(239, 68, 68, ${0.42 * heatIntensity})`);
            hGrad.addColorStop(0.5, `rgba(249, 115, 22, ${0.24 * heatIntensity})`);
            hGrad.addColorStop(1, "rgba(239, 68, 68, 0)");
          } else if (maxLev >= 20 || leveragedNotional >= 3_000) {
            hGrad.addColorStop(0, `rgba(245, 158, 11, ${0.38 * heatIntensity})`);
            hGrad.addColorStop(0.55, `rgba(250, 204, 21, ${0.18 * heatIntensity})`);
            hGrad.addColorStop(1, "rgba(245, 158, 11, 0)");
          } else {
            hGrad.addColorStop(0, `rgba(34, 211, 238, ${0.32 * heatIntensity})`);
            hGrad.addColorStop(1, "rgba(34, 211, 238, 0)");
          }
          ctx.fillStyle = hGrad;
          ctx.beginPath();
          ctx.ellipse(hx, hy, hr, hr * 0.56, 0, 0, Math.PI * 2);
          ctx.fill();

          // Queue notional chip label into collision solver (droppable on ultra-compact screens so 0 text overlaps)
          if (leveragedNotional > 0 && !isCompact) {
            const nText = `$${(leveragedNotional / 1000).toFixed(1)}K (${maxLev}x)`;
            const nFont = "700 9px ui-monospace, SFMono-Regular, monospace";
            ctx.font = nFont;
            const nw = Math.ceil(ctx.measureText(nText).width + 10);
            const nh = 15;
            const lid = `heat_${seat.id}`;
            labelCandidates.push({
              id: lid,
              x: hx - nw * 0.5,
              y: hy - nh * 0.5,
              w: nw,
              h: nh,
              priority: 4,
              droppable: true,
            });
            labelSpecs.set(lid, {
              id: lid,
              text: nText,
              font: nFont,
              bg: "rgba(9, 15, 13, 0.84)",
              border: maxLev >= 50 ? "rgba(248, 113, 113, 0.5)" : "rgba(251, 191, 36, 0.45)",
              color: maxLev >= 50 ? "#fca5a5" : "#fde68a",
              radius: 4,
            });
          }
        });
      }
      ctx.restore();

      // Table neon emerald-brass rim
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(16, 185, 129, 0.48)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // TODO-VIS-018: Son 10 saniye altın nabız — gerçek geri sayımdan sürülen masa kenar mührü
      if (liveDuelGoldenPulse) {
        const pulseAlpha = reducedMotion
          ? 0.55
          : 0.28 + 0.42 * (0.5 + 0.5 * Math.sin(tick * 6.2));
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(
          cx,
          cy,
          rx + 2.5 + (reducedMotion ? 0 : pulse * 3),
          ry + 2.5 + (reducedMotion ? 0 : pulse * 3),
          0,
          0,
          Math.PI * 2
        );
        ctx.strokeStyle = `rgba(251, 191, 36, ${pulseAlpha.toFixed(3)})`;
        ctx.lineWidth = 2.8;
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx * 0.985, ry * 0.975, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(253, 230, 138, ${(pulseAlpha * 0.6).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        if (!reducedMotion) {
          ctx.setLineDash([4, 6]);
          ctx.lineDashOffset = -tick * 18;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx * 0.9, ry * 0.86, 0, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(253, 224, 71, ${(pulseAlpha * 0.45).toFixed(3)})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.setLineDash([]);
        }
        // Gerçek geri sayım ilerleme yayı (0 → 1)
        const progress = Math.max(0.02, Math.min(1, liveDuelProgress01));
        ctx.beginPath();
        ctx.ellipse(
          cx,
          cy,
          rx * 0.94,
          ry * 0.9,
          0,
          -Math.PI * 0.5,
          -Math.PI * 0.5 + Math.PI * 2 * progress
        );
        ctx.strokeStyle = "rgba(251, 191, 36, 0.9)";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }

      // Inner brass betting ring
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 0.72, ry * 0.68, 0, 0, Math.PI * 2);
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = "rgba(251, 191, 36, 0.32)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // 3. Central Tefeci Kasa Boss + Antique Brass Ledger & Cashbox
      const bossSpeaking = activeSpeaker === "tefeci";
      const bossBreath = reducedMotion || quality === "low" ? 0 : Math.sin(tick * 1.2) * 1.2;
      const bossY = geom.bossY + bossBreath;

      // Central brass debt ledger & cashbox sitting on the emerald felt beside Tefeci
      drawCentralBrassLedger(ctx, cx, bossY, bossRadius, isCompact);

      // Register central Tefeci medallion as obstacle for AABB label solver
      labelObstacles.push({
        id: "obs_boss",
        x: cx - bossRadius - 4,
        y: bossY - bossRadius - 4,
        w: (bossRadius + 4) * 2,
        h: (bossRadius + 4) * 2,
      });

      const hasActiveCollectFx = liveFx.some(
        (f) => f.type === "collect" && now - f.createdAtMs < 2400
      );
      const anyOverdueDebt = liveDebts.some((d) => d.status === "overdue");
      const bossMouth = voiceRef.current.mouth;
      const bossKey =
        bossSpeaking && quality !== "low" && bossMouth !== "closed"
          ? bossMouth === "open"
            ? "tefeci_talk_open"
            : "tefeci_talk_half"
          : hasActiveCollectFx
            ? "tefeci_collect"
            : anyOverdueDebt || reactionRef.current.regimeColor === "crimson"
              ? "tefeci_angry"
              : "tefeci";
      const bossImg = avatarImagesRef.current[bossKey] ?? avatarImagesRef.current.tefeci;

      if (bossSpeaking) {
        const speakR = bossRadius + 9 + activeAmp * 18;
        const spGrad = ctx.createRadialGradient(cx, bossY, bossRadius, cx, bossY, speakR + 12);
        spGrad.addColorStop(0, "rgba(245, 158, 11, 0.52)");
        spGrad.addColorStop(1, "rgba(245, 158, 11, 0)");
        ctx.fillStyle = spGrad;
        ctx.beginPath();
        ctx.arc(cx, bossY, speakR + 12, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(cx, bossY, speakR, 0, Math.PI * 2);
        ctx.strokeStyle = "#fde68a";
        ctx.lineWidth = 2.4;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(cx, bossY, bossRadius + 4 + pulse * 3, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(245, 158, 11, ${0.24 + pulse * 0.25})`;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }

      if (bossImg && bossImg.complete && bossImg.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, bossY, bossRadius, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(
          bossImg,
          cx - bossRadius,
          bossY - bossRadius,
          bossRadius * 2,
          bossRadius * 2
        );
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(cx, bossY, bossRadius, 0, Math.PI * 2);
      ctx.strokeStyle = bossSpeaking ? "#fde047" : "#f59e0b";
      ctx.lineWidth = bossSpeaking ? 3.2 : 2.4;
      ctx.stroke();

      // Queue TEFECİ KASA brass plaque into AABB solver (clean top-inner slot on compact mobile!)
      const kasaText = isCompact
        ? `KASA · $${Math.round(bossProfit).toLocaleString("en-US")}`
        : `TEFECİ KASA · $${Math.round(bossProfit).toLocaleString("en-US")}`;
      const kasaFont = isCompact
        ? "800 9.5px ui-monospace, SFMono-Regular, monospace"
        : "800 10px ui-monospace, SFMono-Regular, monospace";
      ctx.font = kasaFont;
      const kasaW = Math.ceil(ctx.measureText(kasaText).width + 14);
      const kasaH = isCompact ? 16 : 18;
      const kasaY = isCompact
        ? livePlayer?.seated
          ? bossY + bossRadius + 6
          : Math.max(geom.wallBottomY + 6, cy - ry + 6)
        : bossY + bossRadius + 6;
      labelCandidates.push({
        id: "boss_kasa",
        x: cx - kasaW * 0.5,
        y: kasaY,
        w: kasaW,
        h: kasaH,
        priority: 10,
      });
      labelSpecs.set("boss_kasa", {
        id: "boss_kasa",
        text: kasaText,
        font: kasaFont,
        bg: "rgba(24, 15, 7, 0.92)",
        border: "rgba(245, 158, 11, 0.72)",
        color: "#fde68a",
        radius: 6,
      });

      // 4. Render 5 Living Seated Traders (Walnut Chairs + İnce Belli Tea + Chips + Portraits)
      geom.seats.forEach((seat, seatIdx) => {
        const breathY =
          reducedMotion || quality === "low" ? 0 : Math.sin(tick * 1.4 + seatIdx * 1.3) * 1.5;
        const isSpeakingHere = activeSpeaker === seat.id;
        const voiceScale = isSpeakingHere ? 1 + activeAmp * 0.08 : 1;
        const sx = seat.x;
        const sy = seat.y + breathY;
        const tr = traderById.get(seat.id);
        const trPos = livePos.filter((p) => p.traderId === seat.id);
        const pnl = pnlMap[seat.id] ?? 0;
        const totalPnl = Number(tr?.realized_pnl ?? 0) + pnl;
        const bal = Number(tr?.balance ?? 1000);
        const fearLeft = Number(tr?.fear_trades_remaining ?? 0);
        const isFearVisual =
          isTraderInFearVisualState(tr) || (liqMap[seat.id] ?? 0) > now - 90_000;
        const isPanicked =
          tr?.mood === "panicked" ||
          tr?.mood === "busted" ||
          (liqMap[seat.id] ?? 0) > now - 90_000;
        const overdue = liveDebts.some(
          (d) =>
            d.trader_id === seat.id &&
            (d.status === "gecikti" ||
              (d.status === "aktif" && Number(d.due_date_ms) <= now))
        );

        // Register portrait face as AABB obstacle so NO pill overlaps a character's portrait
        labelObstacles.push({
          id: `obs_seat_${seat.id}`,
          x: sx - avatarR - 3,
          y: sy - avatarR - 3,
          w: (avatarR + 3) * 2,
          h: (avatarR + 3) * 2,
        });

        // Subtle ledger tether between Tefeci and active/overdue trader
        if (overdue || trPos.length > 0) {
          ctx.beginPath();
          ctx.moveTo(cx, bossY);
          ctx.lineTo(sx, sy);
          ctx.strokeStyle = overdue
            ? `rgba(239, 68, 68, ${0.35 + pulse * 0.38})`
            : pnl >= 0
            ? "rgba(16, 185, 129, 0.22)"
            : "rgba(251, 113, 133, 0.24)";
          ctx.lineWidth = overdue ? 2.1 : 1.1;
          ctx.setLineDash(overdue ? [5, 4] : [3, 5]);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Physical İnce Belli Turkish Tea Glass with curling steam ON the table felt in front of trader
        drawTeaGlassWithSteam(
          ctx,
          seat.teaX,
          seat.teaY,
          tick,
          isCompact,
          !reducedMotion && quality !== "low",
          seatIdx * 1.17
        );

        // 2.5D Chip Stack resting physically ON the table felt beside the tea glass
        const chipCount = Math.max(
          2,
          Math.min(isCompact ? 7 : 10, Math.round((bal + Math.max(0, pnl)) / 240))
        );
        const chipColor = isPanicked
          ? "#ef4444"
          : pnl > 5
          ? "#10b981"
          : pnl < -5
          ? "#f43f5e"
          : "#f59e0b";
        const chipRx = isCompact ? 8.5 : 10.5;
        const chipRy = isCompact ? 3.8 : 4.6;
        for (let c = 0; c < chipCount; c++) {
          const yOff = seat.chipY - c * (isCompact ? 2.6 : 3.2);
          ctx.beginPath();
          ctx.ellipse(seat.chipX, yOff, chipRx, chipRy, 0, 0, Math.PI * 2);
          ctx.fillStyle = c % 2 === 0 ? chipColor : "#18181b";
          ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.42)";
          ctx.lineWidth = 0.75;
          ctx.stroke();
        }

        // Physical Carved Walnut Kahvehane Chair / Stool tucked directly behind/under character
        drawSeatFurniture(ctx, seat, geom, isSpeakingHere);

        // Real-Time Vocal Spotlight Halo when this character is speaking AI voice
        if (isSpeakingHere) {
          const vRad = avatarR + 13 + activeAmp * 20;
          const vGrad = ctx.createRadialGradient(sx, sy, avatarR * 0.5, sx, sy, vRad);
          vGrad.addColorStop(0, "rgba(251, 191, 36, 0.55)");
          vGrad.addColorStop(0.65, "rgba(251, 191, 36, 0.2)");
          vGrad.addColorStop(1, "rgba(251, 191, 36, 0)");
          ctx.fillStyle = vGrad;
          ctx.beginPath();
          ctx.arc(sx, sy, vRad, 0, Math.PI * 2);
          ctx.fill();

          ctx.beginPath();
          ctx.arc(sx, sy, avatarR + 5 + activeAmp * 12, 0, Math.PI * 2);
          ctx.strokeStyle = "#fde68a";
          ctx.lineWidth = 2.4;
          ctx.stroke();
        }

        // Live Neon PnL Aura
        const auraActive = Math.abs(pnl) >= 1 || Math.abs(totalPnl) >= 5 || isFearVisual;
        if (auraActive) {
          const isPositive = pnl !== 0 ? pnl > 0 : totalPnl >= 0;
          const auraRadius = avatarR + (isCompact ? 11 : 15) + pulse * 6;
          const auraGrad = ctx.createRadialGradient(sx, sy, avatarR * 0.4, sx, sy, auraRadius);
          if (isFearVisual) {
            auraGrad.addColorStop(0, "rgba(250, 204, 21, 0.34)");
            auraGrad.addColorStop(0.6, "rgba(239, 68, 68, 0.2)");
            auraGrad.addColorStop(1, "rgba(239, 68, 68, 0)");
          } else if (isPositive) {
            auraGrad.addColorStop(0, "rgba(16, 185, 129, 0.38)");
            auraGrad.addColorStop(0.65, "rgba(52, 211, 153, 0.14)");
            auraGrad.addColorStop(1, "rgba(16, 185, 129, 0)");
          } else {
            auraGrad.addColorStop(0, "rgba(239, 68, 68, 0.4)");
            auraGrad.addColorStop(0.65, "rgba(244, 63, 94, 0.16)");
            auraGrad.addColorStop(1, "rgba(239, 68, 68, 0)");
          }
          ctx.fillStyle = auraGrad;
          ctx.beginPath();
          ctx.arc(sx, sy, auraRadius, 0, Math.PI * 2);
          ctx.fill();
        }

        // Fear hazard dashed ring
        if (fearLeft > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(sx, sy, avatarR + 5, 0, Math.PI * 2);
          ctx.setLineDash([6, 4]);
          ctx.lineDashOffset = reducedMotion ? 0 : -tick * 24;
          ctx.strokeStyle = "#facc15";
          ctx.lineWidth = 3.2;
          ctx.stroke();
          ctx.restore();
        }

        // Avatar Portrait with REAL 3-Frame Lip-Sync + 4-state emotion variant + seat shake
        const shakeUntil = reactionRef.current.seatShake[seat.id] ?? 0;
        const shakeX =
          !reducedMotion && quality !== "low" && shakeUntil > now
            ? Math.sin(tick * 24) * 3.5 * ((shakeUntil - now) / 1000)
            : 0;
        const drawSx = sx + shakeX;
        const rDraw = avatarR * voiceScale;
        const activeMouth = voiceRef.current.mouth;
        const lipSyncKey =
          isSpeakingHere &&
          quality !== "low" &&
          activeMouth !== "closed" &&
          LIPSYNC_FRAME_IDS.has(seat.id)
            ? activeMouth === "open"
              ? `${seat.id}_talk_open`
              : `${seat.id}_talk_half`
            : null;
        const imgKey =
          lipSyncKey ??
          (tr?.mood === "busted"
            ? `${seat.id}_liquidated`
            : isFearVisual
            ? `${seat.id}_fear`
            : pnl >= 45 || tr?.mood === "euphoric"
            ? `${seat.id}_profit`
            : pnl <= -75
            ? `${seat.id}_liquidated`
            : pnl <= -25 || tr?.mood === "angry"
            ? `${seat.id}_tilt`
            : seat.id);
        const img = avatarImagesRef.current[imgKey] ?? avatarImagesRef.current[seat.id];
        if (img && img.complete && img.naturalWidth > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(drawSx, sy, rDraw, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(img, drawSx - rDraw, sy - rDraw, rDraw * 2, rDraw * 2);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(drawSx, sy, rDraw, 0, Math.PI * 2);
          ctx.fillStyle = "#18181b";
          ctx.fill();
        }

        // Neon Rim
        ctx.beginPath();
        ctx.arc(drawSx, sy, rDraw, 0, Math.PI * 2);
        ctx.strokeStyle = isSpeakingHere
          ? "#fde047"
          : isFearVisual
          ? "#facc15"
          : pnl > 1
          ? "#34d399"
          : pnl < -1
          ? "#f43f5e"
          : seat.color;
        ctx.lineWidth = isSpeakingHere || isFearVisual ? 3.0 : 2.2;
        ctx.stroke();

        // Inter-character reaction banter bubble (FAZ C3)
        const banter = reactionRef.current.banter;
        if (banter && banter.seatId === seat.id && banter.untilMs > now) {
          const bAlpha = Math.min(1, (banter.untilMs - now) / 600);
          ctx.save();
          ctx.globalAlpha = bAlpha;
          ctx.font = "bold 9.5px ui-monospace, SFMono-Regular, monospace";
          const bw = Math.min(148, ctx.measureText(banter.text).width + 16);
          const bx = Math.max(8, Math.min(width - bw - 8, drawSx - bw / 2));
          const by = Math.max(geom.wallBottomY + 4, sy - rDraw - 26);
          ctx.fillStyle = "rgba(15, 15, 22, 0.92)";
          ctx.strokeStyle = "rgba(251, 191, 36, 0.65)";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, 20, 6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#fef3c7";
          ctx.textAlign = "center";
          ctx.fillText(banter.text, bx + bw / 2, by + 13);
          ctx.restore();
        }

        // Queue Seat Nameplate into deterministic zero-overlap AABB solver
        const pillText = isCompact
          ? trPos.length > 0
            ? `${seat.shortLabel} ${trPos[0].leverage}x ${pnl >= 0 ? "+" : ""}$${pnl.toFixed(0)}`
            : `${seat.shortLabel} $${bal.toFixed(0)}`
          : trPos.length > 0
          ? `${seat.shortLabel} · ${trPos[0].side[0]} ${trPos[0].leverage}x ${pnl >= 0 ? "+" : ""}$${pnl.toFixed(0)}`
          : `${seat.shortLabel} · $${bal.toFixed(0)}`;
        const pillFont = isCompact
          ? "700 9px ui-monospace, SFMono-Regular, monospace"
          : "700 10px ui-monospace, SFMono-Regular, monospace";
        ctx.font = pillFont;
        const tw = Math.ceil(ctx.measureText(pillText).width + (isCompact ? 10 : 12));
        const th = isCompact ? 15 : 17;
        const lid = `seat_${seat.id}`;
        labelCandidates.push({
          id: lid,
          x: sx - tw * 0.5,
          y: sy + avatarR + 5,
          w: tw,
          h: th,
          priority: 8,
        });
        labelSpecs.set(lid, {
          id: lid,
          text: pillText,
          font: pillFont,
          bg: "rgba(9, 9, 11, 0.93)",
          border: isSpeakingHere
            ? "rgba(253,224,71,0.9)"
            : isFearVisual
            ? "rgba(250,204,21,0.8)"
            : "rgba(63,63,70,0.9)",
          color: isSpeakingHere
            ? "#fef08a"
            : isFearVisual
            ? "#fde047"
            : pnl > 0
            ? "#6ee7b7"
            : pnl < 0
            ? "#fda4af"
            : "#e4e4e7",
          radius: 5,
        });

        // TODO-005: Golden crosshair beacon when focused from 4-Zone Command Strip
        if (
          reactionRef.current.focusSeatId === seat.id &&
          reactionRef.current.focusUntilMs > now
        ) {
          const rem01 = Math.min(1, (reactionRef.current.focusUntilMs - now) / 3200);
          ctx.save();
          ctx.beginPath();
          ctx.arc(sx, sy, avatarR + 10 + (1 - rem01) * 8, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(251, 191, 36, ${(0.85 * rem01).toFixed(3)})`;
          ctx.lineWidth = 2.4;
          ctx.setLineDash([5, 4]);
          ctx.stroke();
          ctx.restore();
        }
      });

      // 4B. Wave 4C + TODO-006: Live 6th Seat ("SEN") with selectable player portrait medallion
      if (livePlayer?.seated) {
        const px = geom.playerX;
        const py = geom.playerY;
        const pr = geom.playerR;
        const pPnl = livePlayer.openPnl;
        const pColor = pPnl > 0 ? "#34d399" : pPnl < 0 ? "#fb7185" : "#22d3ee";
        const avatarKey = livePlayer.avatarId ?? "player_baron";
        const playerImg =
          avatarImagesRef.current[avatarKey] ?? avatarImagesRef.current.player_baron;

        labelObstacles.push({
          id: "obs_player",
          x: px - pr - 3,
          y: py - pr - 8,
          w: (pr + 3) * 2,
          h: (pr + 3) * 2 + 8,
        });

        // Outer neon ring
        ctx.beginPath();
        ctx.arc(px, py, pr + 4 + pulse * 2.5, 0, Math.PI * 2);
        ctx.strokeStyle =
          pPnl > 0
            ? "rgba(52,211,153,0.45)"
            : pPnl < 0
            ? "rgba(251,113,133,0.45)"
            : "rgba(34,211,238,0.45)";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Circular portrait medallion
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fillStyle = "#082f49";
        ctx.fill();
        if (playerImg && playerImg.complete && playerImg.naturalWidth > 0) {
          ctx.clip();
          ctx.drawImage(playerImg, px - pr, py - pr, pr * 2, pr * 2);
        }
        ctx.restore();

        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.strokeStyle = pColor;
        ctx.lineWidth = 2.6;
        ctx.stroke();

        // Top mini "SEN" badge pill on the medallion rim
        ctx.fillStyle = "rgba(8, 47, 73, 0.94)";
        ctx.beginPath();
        ctx.roundRect(px - 16, py - pr - 7, 32, 13, 4);
        ctx.fill();
        ctx.strokeStyle = pColor;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.font = "900 8px ui-monospace, SFMono-Regular, monospace";
        ctx.fillStyle = "#ecfeff";
        ctx.textAlign = "center";
        ctx.fillText("SEN", px, py - pr + 2);

        // TODO-VIS-017: 6th Seat 1.8s Golden Welcome Ring + Brass Arrival Beacon
        if (playerWelcomeActive) {
          if (reactionRef.current.playerWelcomeSparkPending) {
            reactionRef.current.playerWelcomeSparkPending = false;
            if (!reducedMotion && quality !== "low") {
              particlePool.spawnBurst(
                px,
                py,
                "gold_spark",
                quality === "high" ? 12 : 6
              );
            }
          }
          const prog01 = 1 - playerWelcomeRem01;
          ctx.save();
          if (reducedMotion) {
            ctx.beginPath();
            ctx.arc(px, py, pr + 9, 0, Math.PI * 2);
            ctx.strokeStyle = "rgba(251, 191, 36, 0.85)";
            ctx.lineWidth = 2.6;
            ctx.stroke();
          } else {
            const haloGrad = ctx.createRadialGradient(px, py, pr * 0.5, px, py, pr + 38);
            haloGrad.addColorStop(
              0,
              `rgba(251, 191, 36, ${(0.34 * playerWelcomeRem01).toFixed(3)})`
            );
            haloGrad.addColorStop(1, "rgba(251, 191, 36, 0)");
            ctx.fillStyle = haloGrad;
            ctx.beginPath();
            ctx.arc(px, py, pr + 38, 0, Math.PI * 2);
            ctx.fill();

            ctx.beginPath();
            ctx.arc(px, py, pr + 6 + prog01 * 30, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(251, 191, 36, ${(0.95 * playerWelcomeRem01).toFixed(3)})`;
            ctx.lineWidth = 2.8;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(px, py, pr + 4 + prog01 * 17, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(253, 230, 138, ${(0.8 * playerWelcomeRem01).toFixed(3)})`;
            ctx.lineWidth = 1.6;
            ctx.setLineDash([5, 4]);
            ctx.stroke();
            ctx.setLineDash([]);
          }

          ctx.font = "900 9px ui-monospace, SFMono-Regular, monospace";
          ctx.textAlign = "center";
          ctx.fillStyle = `rgba(254, 240, 138, ${Math.min(1, playerWelcomeRem01 * 1.4).toFixed(3)})`;
          ctx.fillText(
            "HOŞ GELDİN",
            px,
            py - pr - 13 - (reducedMotion ? 0 : prog01 * 8)
          );
          ctx.restore();
        }

        const pTag = `${livePlayer.nickname.slice(0, 10)} · $${livePlayer.totalEquity.toFixed(0)}${
          livePlayer.openCount > 0 ? ` (${pPnl >= 0 ? "+" : ""}$${pPnl.toFixed(0)})` : ""
        }`;
        const pFont = isCompact
          ? "700 9px ui-monospace, SFMono-Regular, monospace"
          : "700 10px ui-monospace, SFMono-Regular, monospace";
        ctx.font = pFont;
        const ptw = Math.ceil(ctx.measureText(pTag).width + 12);
        const pth = 16;
        labelCandidates.push({
          id: "seat_player",
          x: px - ptw * 0.5,
          y: py + pr + 4,
          w: ptw,
          h: pth,
          priority: 9,
        });
        labelSpecs.set("seat_player", {
          id: "seat_player",
          text: pTag,
          font: pFont,
          bg: "rgba(8, 47, 73, 0.94)",
          border: pColor,
          color: "#cffafe",
          radius: 5,
        });
      }

      // 4C. TODO-VIS-004: Resolve & Render ALL Labels Collision-Free (0 overlaps guaranteed)
      const resolvedLabels = resolveLabelCollisions(
        labelCandidates,
        {
          left: 6,
          top: geom.wallBottomY + 4,
          right: width - 6,
          bottom: height - 5,
        },
        labelObstacles,
        3
      );

      const visibleRects: AabbRect[] = [];
      for (const rect of resolvedLabels) {
        if (!rect.visible) continue;
        const spec = labelSpecs.get(rect.id);
        if (!spec) continue;
        visibleRects.push(rect);

        ctx.save();
        ctx.fillStyle = spec.bg;
        ctx.beginPath();
        ctx.roundRect(rect.x, rect.y, rect.w, rect.h, spec.radius);
        ctx.fill();
        ctx.strokeStyle = spec.border;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.font = spec.font;
        ctx.fillStyle = spec.color;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(spec.text, rect.x + rect.w * 0.5, rect.y + rect.h * 0.5 + 0.5);
        ctx.restore();
      }

      // Publish live read-only layout telemetry for E2E overlap & zoomed hit-test verification
      if (typeof window !== "undefined") {
        const toScreen = (wx: number, wy: number) =>
          Math.abs(cam.zoom - 1) > 0.002
            ? {
                screenX: (wx - cam.x * width) * cam.zoom + width * 0.5,
                screenY: (wy - cam.y * height) * cam.zoom + height * 0.5,
              }
            : { screenX: wx, screenY: wy };

        (window as unknown as Record<string, unknown>).__TAO_KAHVEHANE_LAYOUT__ = {
          width: Math.round(width),
          height: Math.round(height),
          zoom: Number(cam.zoom.toFixed(3)),
          overlaps: countAabbOverlaps(visibleRects, 0),
          visibleLabelCount: visibleRects.length,
          labels: visibleRects.map((r) => ({
            id: r.id,
            x: Math.round(r.x),
            y: Math.round(r.y),
            w: Math.round(r.w),
            h: Math.round(r.h),
          })),
          boss: { x: Math.round(cx), y: Math.round(bossY), ...toScreen(cx, bossY) },
          seats: geom.seats.map((s) => ({
            id: s.id,
            x: Math.round(s.x),
            y: Math.round(s.y),
            ...toScreen(s.x, s.y),
          })),
        };
      }

      // 5. Animated 2.5D Çırak (Enforcer) & Cash-Collection Sprites
      const cirakImg = avatarImagesRef.current.cirak;
      liveFx.forEach((fx) => {
        const elapsed = now - fx.createdAtMs;
        const durationMs = fx.type === "enforcer" ? 2800 : 2100;
        if (elapsed < 0 || elapsed > durationMs) return;

        const targetSeat = seatById.get(fx.traderId as TraderVoiceId);
        if (!targetSeat) return;
        const tx = targetSeat.x;
        const ty = targetSeat.y;
        const p = elapsed / durationMs;

        if (fx.type === "enforcer") {
          const cr = 18;
          const travel = p < 0.45 ? p / 0.45 : p < 0.78 ? 1 : 1 - (p - 0.78) / 0.22;
          const ease = 1 - Math.pow(1 - travel, 3);
          const ex = cx + (tx - cx) * ease;
          const ey = bossY + (ty - bossY) * ease - Math.sin(ease * Math.PI) * 26;

          // Wave 5B: Dark crimson shadow trail + dual shockwave on Çırak Raid
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(ex, ey + cr + 4, cr * 0.9, 5, 0, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(cx, bossY);
          ctx.lineTo(ex, ey);
          ctx.strokeStyle = "rgba(239, 68, 68, 0.45)";
          ctx.lineWidth = 6;
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(cx, bossY);
          ctx.lineTo(ex, ey);
          ctx.strokeStyle = "rgba(250, 204, 21, 0.85)";
          ctx.lineWidth = 2.6;
          ctx.setLineDash([7, 5]);
          ctx.stroke();
          ctx.restore();

          if (p >= 0.42 && p <= 0.85) {
            const impactP = (p - 0.42) / 0.43;
            ctx.beginPath();
            ctx.arc(tx, ty, avatarR + impactP * 38, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(250, 204, 21, ${(1 - impactP) * 0.95})`;
            ctx.lineWidth = 3.5;
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(tx, ty, avatarR + impactP * 54, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(239, 68, 68, ${(1 - impactP) * 0.65})`;
            ctx.lineWidth = 2;
            ctx.stroke();

            ctx.font = "bold 11px ui-monospace, SFMono-Regular, monospace";
            ctx.textAlign = "center";
            ctx.fillStyle = "#fde047";
            ctx.fillText("ÇIRAK KAPIDA!", tx, ty - avatarR - 12 - impactP * 14);
          }

          const raidImg = avatarImagesRef.current.cirak_raid ?? cirakImg;
          if (raidImg && raidImg.complete && raidImg.naturalWidth > 0) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(ex, ey, cr, 0, Math.PI * 2);
            ctx.clip();
            ctx.drawImage(raidImg, ex - cr, ey - cr, cr * 2, cr * 2);
            ctx.restore();
          }
          ctx.beginPath();
          ctx.arc(ex, ey, cr, 0, Math.PI * 2);
          ctx.strokeStyle = "#facc15";
          ctx.lineWidth = 2.6;
          ctx.stroke();
        } else if (fx.type === "collect") {
          // Wave 5B: 8 Spinning Golden Brass Chips Arcing into Tefeci Kasa
          for (let i = 0; i < 8; i++) {
            const orbP = Math.max(0, Math.min(1, p * 1.45 - i * 0.06));
            if (orbP <= 0 || orbP >= 1) continue;
            const arcLift = 44 + (i % 4) * 11;
            const spreadX = ((i % 3) - 1) * 10 * Math.sin(orbP * Math.PI);
            const ox = tx + (cx - tx) * orbP + spreadX;
            const oy = ty + (bossY - ty) * orbP - Math.sin(orbP * Math.PI) * arcLift;
            const spinW = Math.max(2.2, 6.8 * Math.abs(Math.cos(tick * 11 + i * 0.9)));

            ctx.save();
            ctx.beginPath();
            ctx.ellipse(ox, oy, spinW, 6.8, 0, 0, Math.PI * 2);
            ctx.fillStyle = i % 3 === 0 ? "#34d399" : "#fbbf24";
            ctx.fill();
            ctx.strokeStyle = "#fef3c7";
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.restore();
          }
          if (p >= 0.62 && p <= 0.98) {
            const burstP = (p - 0.62) / 0.36;
            ctx.beginPath();
            ctx.arc(cx, bossY, 26 + burstP * 32, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(251, 191, 36, ${(1 - burstP) * 0.9})`;
            ctx.lineWidth = 3;
            ctx.stroke();
            ctx.font = "900 11px ui-monospace, SFMono-Regular, monospace";
            ctx.textAlign = "center";
            ctx.fillStyle = "#fde68a";
            ctx.fillText("+$ KASA", cx, bossY - 30 - burstP * 14);
          }

          const amtText = fx.amount ? `+$${fx.amount.toFixed(0)} TAHSİL!` : "+TAHSİL EDİLDİ!";
          ctx.font = "bold 12px ui-monospace, SFMono-Regular, monospace";
          ctx.textAlign = "center";
          ctx.fillStyle = `rgba(52, 211, 153, ${Math.max(0, 1 - p * 0.9)})`;
          ctx.fillText(amtText, cx, bossY - bossRadius - 12 - p * 26);
        }
      });

      // 6. Live Market-Reactive Overhead Brass Lantern Wash + Event Flash
      if (quality !== "low" && !reducedMotion) {
        const lanternFlicker = 0.88 + Math.sin(tick * 2.4) * 0.12;
        const lanternRgb =
          netRoomPnl >= 35
            ? "52, 211, 153"
            : netRoomPnl <= -35
            ? "239, 68, 68"
            : "245, 158, 11";
        const lanternAlpha =
          (netRoomPnl <= -35 || netRoomPnl >= 35 ? 0.095 : 0.07) * lanternFlicker;
        const lanternGrad = ctx.createRadialGradient(cx, cy * 0.78, 16, cx, cy, width * 0.52);
        lanternGrad.addColorStop(0, `rgba(${lanternRgb}, ${lanternAlpha.toFixed(3)})`);
        lanternGrad.addColorStop(1, `rgba(${lanternRgb}, 0)`);
        ctx.fillStyle = lanternGrad;
        ctx.fillRect(0, 0, width, height);
      }

      const regimeFlashActive = reactionRef.current.regimeFlashUntilMs > now;
      if (regimeFlashActive && quality !== "low" && !reducedMotion) {
        const rem = (reactionRef.current.regimeFlashUntilMs - now) / 2400;
        const flick = 0.72 + Math.sin(tick * 8) * 0.28;
        const wash = ctx.createRadialGradient(cx, cy, 20, cx, cy, width * 0.55);
        const rgb =
          reactionRef.current.regimeColor === "crimson"
            ? "239, 68, 68"
            : reactionRef.current.regimeColor === "emerald"
            ? "16, 185, 129"
            : "245, 158, 11";
        wash.addColorStop(0, `rgba(${rgb}, ${(0.18 * rem * flick).toFixed(3)})`);
        wash.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = wash;
        ctx.fillRect(0, 0, width, height);
      }

      // 7. Pooled Ambient Tea Steam, Lantern Motes & Burst Sparks
      if (quality !== "low" && !reducedMotion) {
        particlePool.stepAndRender(ctx, width, height, cinematicDirector.getParticleCap());
      }

      ctx.restore();
    });
  }, [lifecycle]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    // Inverse camera matrix transform (screenToWorld) so zoomed clicks hit with 100% accuracy
    const cam = cameraRef.current;
    const rawX = e.clientX - rect.left;
    const rawY = e.clientY - rect.top;
    const x =
      Math.abs(cam.zoom - 1) > 0.002
        ? (rawX - rect.width * 0.5) / cam.zoom + cam.x * rect.width
        : rawX;
    const y =
      Math.abs(cam.zoom - 1) > 0.002
        ? (rawY - rect.height * 0.5) / cam.zoom + cam.y * rect.height
        : rawY;

    const geom = computeKahvehaneGeometry(rect.width, rect.height);

    // Click central Tefeci Kasa boss
    if (Math.hypot(x - geom.cx, y - geom.bossY) <= geom.bossRadius + 10) {
      hapticShort();
      playClick();
      const delivery = speakStreetEvent(
        "tefeci",
        "debt_pressure",
        (livePrices.BTCUSDT || 60000) + tefeciProfit,
        true
      );
      setSelectedTrader({
        id: "tefeci",
        name: "Tefeci Reis",
        quote: delivery.text,
        isFear: false,
      });
      return;
    }

    for (const seat of geom.seats) {
      if (Math.hypot(x - seat.x, y - seat.y) <= geom.avatarR + 18) {
        hapticShort();
        playClick();
        const tr = traders.find((t) => t.id === seat.id);
        const pnl = openPnlByTrader[seat.id] ?? 0;
        const isFear = isTraderInFearVisualState(tr);
        let kind: StreetEventKind = "wick_catch";
        if (tr?.mood === "panicked" || tr?.mood === "busted") kind = "liquidation";
        else if (pnl >= 10) kind = "big_profit";
        else if (pnl <= -10) kind = "big_loss";
        else if (seat.id === "nuri") kind = "funding_squeeze";

        const delivery = speakStreetEvent(
          seat.id,
          kind,
          (livePrices.BTCUSDT || 60000) + Math.abs(pnl) * 10 + Number(tr?.balance || 0),
          true
        );
        const prefersReduced =
          typeof window !== "undefined" &&
          window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        // Smoothly focus 2.5D camera onto clicked trader
        if (!prefersReduced && cinematicDirector.getQuality() !== "low") {
          cameraRef.current.targetX = seat.nx;
          cameraRef.current.targetY = seat.ny;
          cameraRef.current.targetZoom = 1.15;
          cameraRef.current.holdUntilMs = Date.now() + 2400;
        }
        const metaSeat = KAHVEHANE_SEATS.find((s) => s.id === seat.id);
        setSelectedTrader({
          id: seat.id,
          name: tr?.nickname ?? metaSeat?.label ?? seat.label,
          quote: delivery.text,
          isFear,
        });
        return;
      }
    }
  };

  return (
    <section
      data-testid="isometric-kahvehane-stage"
      className="overflow-hidden rounded-2xl border border-amber-500/40 bg-zinc-950/95 shadow-2xl"
    >
      {anyFearMode && (
        <div className="hazard-tape-banner flex items-center justify-center px-3 py-1.5 shadow">
          <div className="hazard-tape-capsule inline-flex items-center justify-center gap-2 rounded-md px-3 py-1 text-center font-mono text-[11px] font-black tracking-wider uppercase">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-300" />
            <span>
              ÇIRAK KAHVEHANEDE! KORKU MODU AKTİF — HEDEF TRADER KALDIRACI YARIYA İNDİ
            </span>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/90 bg-zinc-950/90 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-amber-400" />
          <h3 className="font-display text-xs font-black tracking-wider text-amber-300 uppercase sm:text-sm">
            2.5D Yaşayan Yeraltı Kahvehanesi · Ses Işığı &amp; Risk Isı Masası
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-2.5 font-mono text-[10px] font-black text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            <Users className="h-3 w-3" />
            {Math.max(1, onlineCount)} Masa İzliyor
          </span>
          <button
            type="button"
            onClick={() => {
              hapticShort();
              setShowHeatmap((prev) => !prev);
            }}
            aria-pressed={showHeatmap}
            className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border px-2.5 font-mono text-[10px] font-black uppercase transition ${
              showHeatmap
                ? "border-orange-400/60 bg-orange-500/20 text-orange-200"
                : "border-zinc-700 bg-zinc-900 text-zinc-400"
            }`}
          >
            <Layers className="h-3 w-3" />
            Isı Katmanı: {showHeatmap ? "AÇIK" : "KAPALI"}
          </button>
          <span className="hidden font-mono text-[10px] text-zinc-400 sm:inline">
            AI Sesle konuşturmak için avatara dokun
          </span>
        </div>
      </div>

      <div className="relative w-full">
        <canvas
          ref={canvasRef}
          data-testid="isometric-kahvehane-canvas"
          onClick={handleCanvasClick}
          className="block h-[330px] w-full cursor-pointer sm:h-[400px]"
          aria-label="Yeraltı Kahvehanesi 2.5D canlı masa haritası"
        />

        {/* TODO-VIS-018: Gerçek aktif Senet Düellosu → 2.5D masa üstü "MASA DÜELLOSU" kemeri */}
        {duelBannerVisible && activeDuel && duelCountdown && (
          <m.div
            key={activeDuel.duelId}
            data-testid="masa-duellosu-banner"
            data-duel-id={activeDuel.duelId}
            data-duel-symbol={activeDuel.symbolShort}
            data-duel-stake-pts={String(activeDuel.stakePts)}
            data-duel-remaining-sec={String(duelRemainingSec)}
            data-duel-golden-pulse={duelGoldenPulse ? "true" : "false"}
            data-duel-phase={
              duelCountdown.goldenPulse ? "final_seconds" : duelCountdown.elapsedSec === 0 ? "starting" : "live"
            }
            role="status"
            aria-label={duelBannerLabel}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute top-2 left-1/2 z-20 w-[calc(100%-1.5rem)] max-w-[430px] -translate-x-1/2"
          >
            <m.div
              animate={
                duelGoldenPulse && !bannerReducedMotion
                  ? {
                      boxShadow: [
                        "0 0 0 rgba(251,191,36,0.18)",
                        "0 0 22px rgba(251,191,36,0.62)",
                        "0 0 0 rgba(251,191,36,0.18)",
                      ],
                    }
                  : { boxShadow: "0 0 12px rgba(251,191,36,0.22)" }
              }
              transition={
                duelGoldenPulse && !bannerReducedMotion
                  ? { duration: 0.9, repeat: Infinity, ease: "easeInOut" }
                  : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }
              }
              className={`overflow-hidden rounded-xl border px-2.5 py-1.5 backdrop-blur-md ${
                duelGoldenPulse
                  ? "border-amber-300/90 bg-[#1b1205]/95"
                  : "border-amber-500/55 bg-black/85"
              }`}
            >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-mono text-[9px] font-black tracking-wider text-amber-300 uppercase">
                <Swords className="h-3 w-3 text-amber-400" />
                MASA DÜELLOSU
              </div>
              <div className="flex items-center gap-1 font-mono text-[9px] font-black">
                <span className="rounded bg-zinc-900/90 px-1.5 py-0.5 text-white">
                  {activeDuel.symbolShort}
                </span>
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-200">
                  {activeDuel.stakePts} pts
                </span>
                <span
                  data-testid="masa-duellosu-timer"
                  className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 ${
                    duelGoldenPulse ? "bg-amber-400 text-black" : "bg-black/70 text-amber-200"
                  }`}
                >
                  <Timer className="h-2.5 w-2.5" />
                  {duelRemainingSec}s
                </span>
              </div>
            </div>

            <div className="mt-1 flex items-center justify-between gap-2 font-mono text-[10px]">
              <span
                className={`inline-flex min-w-0 items-center gap-1 rounded px-1.5 py-0.5 font-black ${
                  activeDuel.creatorSide === "LONG"
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-rose-500/20 text-rose-300"
                }`}
              >
                {activeDuel.creatorSide === "LONG" ? (
                  <TrendingUp className="h-2.5 w-2.5" />
                ) : (
                  <TrendingDown className="h-2.5 w-2.5" />
                )}
                <span className="truncate">{activeDuel.creatorNickname}</span>
              </span>
              <span className="shrink-0 text-[9px] font-black text-zinc-500">VS</span>
              {activeDuel.challengerNickname ? (
                <span
                  className={`inline-flex min-w-0 items-center gap-1 rounded px-1.5 py-0.5 font-black ${
                    activeDuel.challengerSide === "LONG"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-rose-500/20 text-rose-300"
                  }`}
                >
                  <span className="truncate">{activeDuel.challengerNickname}</span>
                  {activeDuel.challengerSide === "LONG" ? (
                    <TrendingUp className="h-2.5 w-2.5" />
                  ) : (
                    <TrendingDown className="h-2.5 w-2.5" />
                  )}
                </span>
              ) : (
                <span className="min-w-0 truncate rounded bg-zinc-900/90 px-1.5 py-0.5 text-zinc-400">
                  rakip bekleniyor
                </span>
              )}
              {activeDuel.priceDeltaPct !== null && (
                <span
                  className={`ml-auto shrink-0 font-black tabular-nums ${
                    activeDuel.priceDeltaPct >= 0 ? "text-emerald-300" : "text-rose-300"
                  }`}
                >
                  {activeDuel.priceDeltaPct >= 0 ? "+" : ""}
                  {activeDuel.priceDeltaPct.toFixed(3)}%
                </span>
              )}
            </div>

            <div
              data-testid="masa-duellosu-progress"
              className="mt-1 h-[3px] w-full overflow-hidden rounded-full bg-white/10"
            >
              <div
                className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${
                  duelGoldenPulse ? "bg-amber-300" : "bg-amber-500/80"
                }`}
                style={{ width: `${Math.round(duelProgress01 * 100)}%` }}
              />
            </div>
            {duelGoldenPulse && (
              <div className="mt-1 text-center font-mono text-[8px] font-black tracking-[0.18em] text-amber-300 uppercase">
                SON {DUEL_GOLDEN_PULSE_WINDOW_SEC} SANİYE · MASA NABZI
              </div>
            )}
            </m.div>
          </m.div>
        )}

        {/* Wave 4C: Ephemeral Realtime Kahvehane Table Reactions */}
        {reactions.length > 0 && (
          <div className="pointer-events-none absolute top-3 right-3 flex flex-col items-end gap-1.5">
            {reactions.slice(0, 4).map((ev) => (
              <div
                key={ev.id}
                className="flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-black/80 px-2.5 py-1 font-mono text-[11px] font-bold text-amber-100 shadow-lg backdrop-blur"
              >
                <span className="text-sm">{ev.emoji}</span>
                <span className="text-amber-300">{ev.sender}:</span>
                <span>{ev.label}</span>
              </div>
            ))}
          </div>
        )}

        {selectedTrader && (
          <div className="absolute right-3 bottom-3 left-3 flex items-center justify-between gap-2 rounded-xl border border-amber-500/55 bg-black/88 px-3 py-2 text-xs shadow-2xl backdrop-blur-md sm:left-auto sm:max-w-md">
            <div className="flex min-w-0 items-center gap-2.5">
              <CharacterAvatar
                traderId={selectedTrader.id}
                alt={selectedTrader.name}
                fear={selectedTrader.isFear}
                sizeClass="h-9 w-9"
                roundedClass="rounded-full"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1 font-mono text-[10px] font-bold text-amber-300 uppercase">
                  <Volume2 className="h-3 w-3" />
                  {selectedTrader.name}
                </div>
                <p className="truncate text-amber-50">
                  &ldquo;{selectedTrader.quote}&rdquo;
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {onOpenDossier && selectedTrader.id !== "tefeci" && (
                <button
                  type="button"
                  onClick={() => {
                    hapticShort();
                    onOpenDossier(selectedTrader.id);
                  }}
                  className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-lg border border-amber-400/55 bg-amber-500/20 px-2.5 font-mono text-[10px] font-black text-amber-100 uppercase hover:bg-amber-500/30 active:scale-95"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Dosya
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedTrader(null)}
                className="min-h-[36px] shrink-0 cursor-pointer rounded-lg border border-zinc-700 px-2 font-mono text-[10px] text-zinc-400 hover:text-white"
              >
                ×
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Legend + Wave 4C Live Room Reactions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 bg-black/65 px-3.5 py-2 font-mono text-[10px] text-zinc-400">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1 text-emerald-400">
            <span className="h-2 w-2 rounded-full bg-emerald-400" /> Kâr Neon Aura
          </span>
          <span className="inline-flex items-center gap-1 text-amber-300">
            <span className="h-2 w-2 rounded-full bg-amber-300" /> AI Ses Spot Işığı
          </span>
          <span className="inline-flex items-center gap-1 text-orange-400">
            <Flame className="h-3 w-3" /> Kaldıraç Isısı
          </span>
        </div>
        {onSendReaction ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {(Object.keys(ROOM_REACTIONS) as RoomReactionKind[]).map((kind) => {
              const r = ROOM_REACTIONS[kind];
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => {
                    hapticShort();
                    onSendReaction(kind);
                  }}
                  className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg border border-zinc-700/90 bg-zinc-900/90 px-2 text-[10px] font-bold text-zinc-200 transition hover:border-amber-400/60 hover:text-amber-200 active:scale-95"
                >
                  <span>{r.emoji}</span>
                  <span className="hidden sm:inline">{r.label}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <span className="text-zinc-500">Çay Buharı · Fener Işığı · %100 Gerçek Veri</span>
        )}
      </div>
    </section>
  );
};
