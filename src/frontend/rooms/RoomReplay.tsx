import React from "react";
import { CandleReplay } from "../state/lazyPanels";
import { LazyPanelFallback } from "../state/lazyPanels";
import { RoomHeaderBanner } from "../components/RoomHeaderBanner";
import { Suspense } from "react";
import { EventRow } from "../utils/supabase";
import { LiveLiquidationItem } from "../utils/liquidation";
import { MarketFundingRow } from "../utils/supabase";
import { PositionRow } from "../utils/supabase";
import { TraderRow } from "../utils/supabase";

/**
 * D2.1 — ODA 05 — OLAY YERİ & MUM TEKRARI
 *
 * App.tsx'ten taşınan oda modülü. Davranış birebir aynı: yalnız JSX taşındı,
 * state/handler'lar App'te kalıyor ve prop olarak geçiyor (oda App'i import etmez).
 */
export interface RoomReplayProps {
  events: EventRow[];
  fundingSnapshots: MarketFundingRow[];
  liquidationBanner: React.JSX.Element;
  liquidations: LiveLiquidationItem[];
  positionRows: PositionRow[];
  traders: TraderRow[];
}

export default function RoomReplay(props: RoomReplayProps) {
  const {
  events,
  fundingSnapshots,
  liquidationBanner,
  liquidations,
  positionRows,
  traders
  } = props;

  return (
    <>
      <RoomHeaderBanner
        room="replay"
        metrics={[
          { label: "Olay Kaydı", value: String(events.length) },
          { label: "Kayıtlı Poz", value: String(positionRows.length) },
          { label: "Canlı Lik.", value: String(liquidations.length), tone: "danger" },
        ]}
      />
      <Suspense fallback={<LazyPanelFallback variant="replay" label="Mum Tekrarı laboratuvarı yükleniyor..." />}>
        <CandleReplay
          events={events}
          fundingSnapshots={fundingSnapshots}
          positions={positionRows}
          liveLiquidations={liquidations}
          traders={traders}
        />
      </Suspense>
      {liquidationBanner}
      {/* TODO-VIS-024 mobil rötuşu: sayfa sonunda sabit ActiveSpeakerHud
          (`bottom-[72px]`, 50px yüksek → 722..772px bandı) odanın son kartının
          alt 26px'ini örtüyordu (390x844'te 9.333 px²). Kabuk `pb-24` payı
          yalnız alt nav şeridini (63px) hesaplıyor. Bu spacer mobilde HUD
          bandını + alt nav payını rezerve eder; masaüstünde HUD sağ altta ve
          içerik kısa olduğu için gizlenir. */}
      <div aria-hidden="true" data-testid="replay-hud-reserve" className="h-[88px] sm:hidden" />
    </>
  );
}
