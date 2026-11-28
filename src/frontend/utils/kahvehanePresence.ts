/**
 * Wave 4C: Real Supabase Realtime Presence & Ephemeral Table Reactions Room.
 * Tracks concurrent visitors in the underground kahvehane (`kahvehane-room-v1`)
 * and broadcasts lightweight table reactions (tea, wick fire, skull, applause)
 * with zero database writes and strict spam cooldown.
 */

import { getSupabase } from "./supabase";

export type RoomReactionKind = "tea" | "fire" | "skull" | "clap";

export interface RoomReactionEvent {
  id: string;
  kind: RoomReactionKind;
  emoji: string;
  label: string;
  sender: string;
  createdAtMs: number;
}

export const ROOM_REACTIONS: Record<
  RoomReactionKind,
  { emoji: string; label: string }
> = {
  tea: { emoji: "☕", label: "Çay Ismarla" },
  fire: { emoji: "🔥", label: "Fitil!" },
  skull: { emoji: "💀", label: "Geçmiş Olsun" },
  clap: { emoji: "👏", label: "Helal!" },
};

export interface PresenceSnapshot {
  onlineCount: number;
  peers: string[];
  connected: boolean;
}

interface RoomController {
  sendReaction: (kind: RoomReactionKind, senderName: string) => boolean;
  updateNickname: (nickname: string) => void;
  disconnect: () => void;
}

let lastSendMs = 0;

export function connectKahvehaneRoom(params: {
  clientId: string;
  nickname: string;
  onPresence: (snap: PresenceSnapshot) => void;
  onReaction: (ev: RoomReactionEvent) => void;
}): RoomController {
  let currentNick = params.nickname || "Misafir";

  const client = getSupabase();
  if (!client) {
    params.onPresence({ onlineCount: 1, peers: [currentNick], connected: false });
    return {
      sendReaction: (kind, senderName) => {
        const now = Date.now();
        if (now - lastSendMs < 1500) return false;
        lastSendMs = now;
        const meta = ROOM_REACTIONS[kind];
        params.onReaction({
          id: `local-${now}`,
          kind,
          emoji: meta.emoji,
          label: meta.label,
          sender: senderName || currentNick,
          createdAtMs: now,
        });
        return true;
      },
      updateNickname: (nick) => {
        currentNick = nick || "Misafir";
      },
      disconnect: () => {},
    };
  }
  const channel = client.channel("kahvehane-room-v1", {
    config: {
      presence: { key: params.clientId },
      broadcast: { self: true },
    },
  });

  const emitPresence = () => {
    const state = channel.presenceState<{ nickname?: string }>();
    const peers: string[] = [];
    Object.values(state).forEach((entries) => {
      if (Array.isArray(entries) && entries[0]?.nickname) {
        peers.push(String(entries[0].nickname).slice(0, 18));
      } else {
        peers.push("Misafir");
      }
    });
    params.onPresence({
      onlineCount: Math.max(1, peers.length),
      peers: peers.slice(0, 12),
      connected: true,
    });
  };

  channel
    .on("presence", { event: "sync" }, emitPresence)
    .on("presence", { event: "join" }, emitPresence)
    .on("presence", { event: "leave" }, emitPresence)
    .on("broadcast", { event: "reaction" }, (msg) => {
      const payload = (msg as { payload?: RoomReactionEvent })?.payload;
      if (!payload?.kind) return;
      params.onReaction(payload);
    })
    .subscribe(async (status: string) => {
      if (status === "SUBSCRIBED") {
        await channel.track({ nickname: currentNick, joinedAt: Date.now() });
      }
    });

  return {
    sendReaction: (kind, senderName) => {
      const now = Date.now();
      if (now - lastSendMs < 1800) return false;
      lastSendMs = now;
      const meta = ROOM_REACTIONS[kind];
      const payload: RoomReactionEvent = {
        id: `${params.clientId.slice(0, 6)}-${now}`,
        kind,
        emoji: meta.emoji,
        label: meta.label,
        sender: (senderName || currentNick).slice(0, 18),
        createdAtMs: now,
      };
      void channel.send({ type: "broadcast", event: "reaction", payload });
      return true;
    },
    updateNickname: (nick) => {
      currentNick = nick || "Misafir";
      void channel.track({ nickname: currentNick, joinedAt: Date.now() });
    },
    disconnect: () => {
      void client.removeChannel(channel);
    },
  };
}
