import { JargonLevel, lineFor } from "../content/dialogues";
import React, { useEffect, useMemo, useState } from "react";
import {
  BadgeDollarSign,
  Coins,
  Gavel,
  HandHeart,
  Handshake,
  LifeBuoy,
  ScanSearch,
  ShieldAlert,
} from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import { CommandType, DebtRow, TraderRow } from "../utils/supabase";
import { TefeciLedgerRow, computeRoe } from "../utils/tefeciLedger";
import { TefeciLeagueRow, fetchTefeciLeague } from "../utils/tefeciLeague";
import { resolveTefeciStage } from "../utils/patronCareer";

/**
 * FAZ C2.1 — Tefeci Masası.
 *
 * Ekonomik kararların tek yüzeyi: her komutun sermaye/itibar maliyeti görünür,
 * böylece "hemen tahsil" (nakit) ile "uzun vade" (itibar/faiz) çelişkisi
 * oyuncuya açıkça sorulur. Maliyet metinleri motordaki COST_RULES ile
 * birebir aynı sözleşmeyi anlatır (src/backend/tefeci_economy.py).
 */

export type { TefeciLedgerRow };

interface TefeciMasasiProps {
  open: boolean;
  debts: DebtRow[];
  traders: TraderRow[];
  ledger: TefeciLedgerRow | null;
  /** C3.1 — kendi satırını sıralamada işaretlemek için oturum sahibinin uid'i. */
  myUserId?: string | null;
  onClose: () => void;
  onCommand: (
    type: CommandType,
    traderId: string,
    payload: Record<string, unknown>,
    label: string
  ) => Promise<boolean>;
}

interface CommandSpec {
  type: CommandType;
  label: string;
  cost: string;
  hint: string;
  tone: string;
  icon: React.ReactNode;
  needsDebt: boolean;
}

const COMMANDS: CommandSpec[] = [
  {
    type: "COLLECT_DEBT",
    label: "Tahsil Et",
    cost: "sermaye +tahsilat · itibar +2",
    hint: "Nakit şimdi. Borçlu kasası boşalır, güven artar.",
    tone: "border-emerald-500/40 bg-emerald-500/10 text-emerald-200",
    icon: <Coins className="h-4 w-4" />,
    needsDebt: true,
  },
  {
    type: "RESTRUCTURE",
    label: "Yapılandır",
    cost: "sermaye +%10 teminat · faiz ×0.6 · vade ×1.5",
    hint: "Borçlu rahat nefes alır; uzun vadede daha çok faiz toplarsın.",
    tone: "border-sky-500/40 bg-sky-500/10 text-sky-200",
    icon: <Handshake className="h-4 w-4" />,
    needsDebt: true,
  },
  {
    type: "SEIZE_COLLATERAL",
    label: "Teminata El Koy",
    cost: "sermaye +borç · itibar −1",
    hint: "Kasadan borç kadar kes, borcu 1$'a indir. Faiz geleceğini yakarsın.",
    tone: "border-amber-500/40 bg-amber-500/10 text-amber-200",
    icon: <Gavel className="h-4 w-4" />,
    needsDebt: true,
  },
  {
    type: "FORGIVE",
    label: "Borcu Affet",
    cost: "itibar +15 · sermaye değişmez (zarar yazılır)",
    hint: "Alacağı silersin. İtibar tavanına yaklaşırsın, kasa aynı kalır.",
    tone: "border-violet-500/40 bg-violet-500/10 text-violet-200",
    icon: <HandHeart className="h-4 w-4" />,
    needsDebt: true,
  },
  {
    type: "COACH_LIMIT",
    label: "Koçluk Ver",
    cost: "itibar +1 · 3 işlem kaldıraç tavanı",
    hint: "Trader'ı dizginle: 3 işlem boyunca max_lev'in %80'i tavan olur.",
    tone: "border-teal-500/40 bg-teal-500/10 text-teal-200",
    icon: <LifeBuoy className="h-4 w-4" />,
    needsDebt: false,
  },
  {
    type: "AUDIT_STRATEGY",
    label: "Stratejiyi Denetle",
    cost: "ücretsiz",
    hint: "StrategyState.params + ROE raporu bildirim merkezine düşer.",
    tone: "border-zinc-600/60 bg-zinc-800/40 text-zinc-200",
    icon: <ScanSearch className="h-4 w-4" />,
    needsDebt: false,
  },
];

const money = (value: number) =>
  `$${value.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

const statusLabel = (status: string) => {
  switch (status) {
    case "gecikti":
      return "GECİKMİŞ";
    case "aktif":
      return "AKTİF";
    case "patladı":
      return "PATLADI";
    case "ödendi":
      return "ÖDENDİ";
    default:
      return status.toUpperCase();
  }
};

export const TefeciMasasi: React.FC<TefeciMasasiProps> = ({
  open,
  debts,
  traders,
  ledger,
  myUserId = null,
  onClose,
  onCommand,
}) => {
  const active = useMemo(
    () => debts.filter((d) => d.status === "aktif" || d.status === "gecikti"),
    [debts]
  );
  const [selectedId, setSelectedId] = useState<string>("");
  const [busy, setBusy] = useState<string>("");
  // C3.1: mahalle sıralaması (ROE) — panel açılınca bir kez okunur.
  const [league, setLeague] = useState<TefeciLeagueRow[]>([]);
  const [leagueError, setLeagueError] = useState<string>("");

  useEffect(() => {
    if (!open) return;
    let alive = true;
    void fetchTefeciLeague(8)
      .then((rows) => {
        if (!alive) return;
        setLeague(rows);
        setLeagueError(rows.length === 0 ? "Sıralama henüz boş — ilk hafta verisi bekleniyor." : "");
      })
      .catch(() => {
        if (alive) setLeagueError("Sıralama okunamadı.");
      });
    return () => {
      alive = false;
    };
  }, [open]);

  // Seçim borç üzerinden yapılır ama koçluk/denetim borçsuz da çalışır.
  const selectedDebt = active.find((d) => d.id === selectedId) ?? active[0] ?? null;
  const selectedTraderId = selectedDebt?.trader_id ?? traders[0]?.id ?? "";
  const nickname =
    traders.find((t) => t.id === selectedTraderId)?.nickname ?? selectedTraderId;

  const roe = useMemo(() => computeRoe(ledger), [ledger]);
  const stage = useMemo(
    () =>
      resolveTefeciStage({
        capital: ledger?.capital ?? 0,
        reputation: ledger?.reputation ?? 0,
      }),
    [ledger]
  );

  // T-ILH-10 / T-ILH-06: pazarlık repliği (deterministik) + jargon anahtarı
  const [jargon, setJargon] = useState<JargonLevel>("orta");
  const [offerRate, setOfferRate] = useState<number>(25);
  const offerSeed = useMemo(
    () => selectedTraderId.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0) + offerRate,
    [selectedTraderId, offerRate]
  );
  const offerLine = useMemo(
    () =>
      lineFor(
        "tefeci",
        "loanRequest",
        offerSeed,
        { rate: offerRate, name: nickname, symbol: "tahta" },
        jargon
      ),
    [offerSeed, offerRate, nickname, jargon]
  );

  const negotiate = async () => {
    if (!selectedTraderId || busy) return;
    setBusy("NEGOTIATE_LOAN");
    try {
      await onCommand(
        "NEGOTIATE_LOAN",
        selectedTraderId,
        {
          trader_id: selectedTraderId,
          principal: 1000,
          rate: Math.max(2, Math.min(50, offerRate)) / 100,
          term_days: 10,
          round_no: 1,
        },
        "Pazarlık"
      );
    } finally {
      setBusy("");
    }
  };

  const run = async (spec: CommandSpec) => {
    if (!selectedTraderId || busy) return;
    if (spec.needsDebt && !selectedDebt) return;
    setBusy(spec.type);
    try {
      await onCommand(
        spec.type,
        selectedTraderId,
        {
          trader_id: selectedTraderId,
          ...(spec.needsDebt && selectedDebt ? { debt_id: selectedDebt.id } : {}),
        },
        spec.label
      );
    } finally {
      setBusy("");
    }
  };

  return (
    <BottomSheet
      open={open}
      title="Tefeci Masası"
      subtitle={`${nickname} · ${stage.current.title} · sermaye ${
        ledger ? money(ledger.capital) : "—"
      } · itibar ${ledger ? Math.round(ledger.reputation) : "—"}/100`}
      icon={<BadgeDollarSign className="h-5 w-5 text-amber-400" />}
      accentClass="border-amber-500/40"
      onClose={onClose}
    >
      {/* pb-8: son uyarı satırı mobilde kırpılmasın (canlı ekran görüntüsünde görüldü). */}
      <div className="space-y-3 pb-8">
        <div className="grid grid-cols-3 gap-2 rounded-xl border border-zinc-800 bg-black/40 p-3">
          <div>
            <p className="text-[10px] font-bold tracking-wider text-zinc-500 uppercase">Sermaye</p>
            <p className="font-mono text-sm font-black tabular-nums text-amber-300">
              {ledger ? money(ledger.capital) : "—"}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold tracking-wider text-zinc-500 uppercase">İtibar</p>
            <p className="font-mono text-sm font-black tabular-nums text-sky-300">
              {ledger ? `${Math.round(ledger.reputation)}/100` : "—"}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold tracking-wider text-zinc-500 uppercase">ROE</p>
            <p
              className={`font-mono text-sm font-black tabular-nums ${
                roe >= 0 ? "text-emerald-300" : "text-rose-300"
              }`}
            >
              {ledger ? `${roe >= 0 ? "+" : ""}${roe.toFixed(1)}%` : "—"}
            </p>
          </div>
        </div>

        {/* C3.1/C3.2: MAHALLE SIRALAMASI — sermaye getirisi (ROE) bazlı lig. */}
        <div className="rounded-xl border border-zinc-800 bg-black/40 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-[10px] font-black tracking-wider text-zinc-400 uppercase">
              Mahalle Sıralaması
            </p>
            <span
              className={`rounded border px-1.5 py-0.5 text-[9px] font-black tracking-wide uppercase ${stage.current.badgeCls}`}
            >
              {stage.current.title}
            </span>
          </div>

          {leagueError ? (
            <p className="text-[11px] text-zinc-500">{leagueError}</p>
          ) : (
            <ol className="space-y-1">
              {league.map((row, index) => {
                const isMe = Boolean(myUserId && row.user_id === myUserId);
                return (
                  <li
                    key={`${row.user_id ?? row.nickname}-${index}`}
                    className={`flex items-center gap-2 rounded px-1.5 py-1 text-[11px] ${
                      isMe ? "bg-amber-500/10 text-amber-200" : "text-zinc-300"
                    }`}
                  >
                    <span className="w-4 shrink-0 font-mono text-[10px] font-black tabular-nums text-zinc-500">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-bold">
                      {row.nickname}
                      {isMe ? " (sen)" : ""}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                      {money(row.capital)}
                    </span>
                    <span
                      className={`w-12 shrink-0 text-right font-mono text-[10px] font-black tabular-nums ${
                        row.roe >= 0 ? "text-emerald-300" : "text-rose-300"
                      }`}
                    >
                      {row.roe >= 0 ? "+" : ""}
                      {row.roe.toFixed(1)}%
                    </span>
                  </li>
                );
              })}
            </ol>
          )}

          {stage.next ? (
            <div className="mt-2">
              <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full rounded-full bg-amber-500"
                  style={{ width: `${stage.progressPct}%` }}
                />
              </div>
              <p className="mt-1 text-[10px] text-zinc-500">
                Sıradaki basamak: {stage.next.title} · {money(stage.next.minCapital)} sermaye +{" "}
                {stage.next.minReputation} itibar ({stage.progressPct}%)
              </p>
            </div>
          ) : (
            <p className="mt-2 text-[10px] text-amber-300">
              En üst basamak: {stage.current.title}. Artık efsanesin.
            </p>
          )}
        </div>

        {active.length === 0 ? (
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-200">
            <ShieldAlert className="mr-1 inline h-3.5 w-3.5" />
            Aktif senet yok. Tahsilat/yapılandırma için önce senet kes.
          </p>
        ) : (
          <label className="block">
            <span className="mb-1 block text-[10px] font-bold tracking-wider text-zinc-500 uppercase">
              Hangi senet?
            </span>
            <select
              value={selectedDebt?.id ?? ""}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-bold text-zinc-100 focus:border-amber-500 focus:outline-none"
            >
              {active.map((d) => (
                <option key={d.id} value={d.id}>
                  {traders.find((t) => t.id === d.trader_id)?.nickname ?? d.trader_id} ·{" "}
                  {money(d.principal)} · %{Math.round(d.interest_rate * 100)} ·{" "}
                  {statusLabel(d.status)}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black tracking-wide text-amber-200 uppercase">
              Pazarlık · teklif {offerRate}%
            </span>
            <button
              type="button"
              onClick={() => setJargon((prev) => (prev === "orta" ? "temiz" : "orta"))}
              className="min-h-11 rounded border border-zinc-700 px-2 font-mono text-[10px] font-bold text-zinc-300"
              aria-label={`Jargon seviyesi: ${jargon === "orta" ? "orta" : "temiz"}`}
            >
              {jargon === "orta" ? "ORTA" : "TEMİZ"}
            </button>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-zinc-200">{offerLine}</p>
          <input
            type="range"
            min={8}
            max={50}
            step={1}
            value={offerRate}
            onChange={(event) => setOfferRate(Number(event.target.value))}
            className="mt-2 w-full accent-amber-500"
            aria-label="Teklif faizi (yüzde)"
          />
          <button
            type="button"
            disabled={Boolean(busy) || !selectedTraderId}
            onClick={negotiate}
            className={`mt-2 w-full min-h-11 rounded-lg border border-amber-500/40 bg-amber-500/10 font-mono text-[11px] font-black tracking-wide text-amber-200 uppercase ${
              busy ? "cursor-not-allowed opacity-40" : "hover:bg-amber-500/20"
            }`}
          >
            {busy === "NEGOTIATE_LOAN" ? "Pazarlık sürüyor…" : "Teklifi Gönder"}
          </button>
          <p className="mt-1 text-[10px] text-zinc-500">
            Karşı teklif gelirse oran düşer, vade uzar; 3. turda anlaşma zorunlu.
          </p>
        </div>

        <div className="space-y-2">
          {COMMANDS.map((spec) => {
            const disabled =
              Boolean(busy) || !selectedTraderId || (spec.needsDebt && !selectedDebt);
            return (
              <button
                key={spec.type}
                type="button"
                disabled={disabled}
                onClick={() => run(spec)}
                className={`w-full rounded-xl border p-3 text-left transition ${spec.tone} ${
                  disabled ? "cursor-not-allowed opacity-40" : "cursor-pointer hover:brightness-125"
                }`}
              >
                <div className="flex items-center gap-2">
                  {spec.icon}
                  <span className="text-xs font-black tracking-wide uppercase">{spec.label}</span>
                  <span className="ml-auto font-mono text-[10px] font-bold text-zinc-400">
                    {spec.cost}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-300">{spec.hint}</p>
              </button>
            );
          })}
        </div>

        <p className="text-[10px] leading-relaxed text-zinc-500">
          Maliyet motor tarafında uygulanır: sermayesi yetmeyen komut reddedilir ve oyun durumu
          değişmez. Reddedilen denemeler bildirim merkezinde görünür.
        </p>
      </div>
    </BottomSheet>
  );
};
