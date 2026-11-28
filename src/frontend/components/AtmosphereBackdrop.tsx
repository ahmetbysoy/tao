import React, { useEffect, useState } from "react";
import { NavTab } from "./BottomNav";
import { cinematicDirector, QualityTier } from "../utils/cinematicDirector";

interface AtmosphereBackdropProps {
  activeTab: NavTab;
  whalePanicActive: boolean;
}

const TAB_SCENES: Record<
  NavTab,
  {
    desktop: string;
    mobile: string;
    baseBg: string;
    veil: string;
    opacityHigh: string;
    opacityBalanced: string;
    textureClass: string;
  }
> = {
  market: {
    desktop: "/scenes/market-desk-ambient.webp",
    mobile: "/scenes/market-desk-ambient-mobile.webp",
    baseBg: "bg-[#04070d]",
    veil: "from-[#050a14]/62 via-[#050810]/76 to-[#04060b]/92",
    opacityHigh: "opacity-[0.42]",
    opacityBalanced: "opacity-[0.28]",
    textureClass: "tao-room-texture-market",
  },
  traders: {
    desktop: "/scenes/hero-kahvehane-bg.webp",
    mobile: "/scenes/hero-kahvehane-bg-mobile.webp",
    baseBg: "bg-[#0c0704]",
    veil: "from-[#180d05]/58 via-[#0d0805]/74 to-[#070504]/92",
    opacityHigh: "opacity-[0.46]",
    opacityBalanced: "opacity-[0.30]",
    textureClass: "tao-room-texture-traders",
  },
  fitil: {
    desktop: "/fitil/arena-backdrop.webp",
    mobile: "/fitil/arena-backdrop.webp",
    baseBg: "bg-[#0b0509]",
    veil: "from-[#18070f]/58 via-[#0d060b]/74 to-[#070407]/92",
    opacityHigh: "opacity-[0.46]",
    opacityBalanced: "opacity-[0.30]",
    textureClass: "tao-room-texture-fitil",
  },
  debts: {
    desktop: "/scenes/senet-desk-texture.webp",
    mobile: "/scenes/senet-desk-texture-mobile.webp",
    baseBg: "bg-[#0b0606]",
    veil: "from-[#180a08]/60 via-[#0e0707]/76 to-[#080505]/92",
    opacityHigh: "opacity-[0.44]",
    opacityBalanced: "opacity-[0.28]",
    textureClass: "tao-room-texture-debts",
  },
  replay: {
    desktop: "/scenes/replay-archive-bg.webp",
    mobile: "/scenes/replay-archive-bg-mobile.webp",
    baseBg: "bg-[#040811]",
    veil: "from-[#05101c]/60 via-[#050a14]/76 to-[#04070d]/92",
    opacityHigh: "opacity-[0.44]",
    opacityBalanced: "opacity-[0.28]",
    textureClass: "tao-room-texture-replay",
  },
};

/**
 * TODO-001 + FAZ A1: 5-Room Architectural Scene Atmosphere.
 * Balances bespoke painted WebP room art with sculpted readability vignettes and
 * distinct per-room surface textures (radar grid / lantern weave / arena cage /
 * archival ledger lines / forensic blueprint) so every tab feels like a separate
 * room inside one neo-noir Istanbul underground universe.
 */
const AtmosphereBackdropInner: React.FC<AtmosphereBackdropProps> = ({
  activeTab,
  whalePanicActive,
}) => {
  const [quality, setQuality] = useState<QualityTier>(() =>
    cinematicDirector.getQuality()
  );

  useEffect(() => cinematicDirector.subscribeQuality(setQuality), []);

  const scene = TAB_SCENES[activeTab] ?? TAB_SCENES.market;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 -z-10 overflow-hidden transition-colors duration-500 ${scene.baseBg}`}
    >
      {quality !== "low" && (
        <picture>
          <source media="(max-width: 767px)" srcSet={scene.mobile} />
          <img
            src={scene.desktop}
            alt=""
            loading="eager"
            decoding="async"
            className={`h-full w-full object-cover object-center transition-opacity duration-500 ${
              quality === "high" ? scene.opacityHigh : scene.opacityBalanced
            }`}
          />
        </picture>
      )}

      {/* Sculpted readability gradient veil: breathes at top/edges, protects financial legibility below */}
      <div
        className={`absolute inset-0 bg-gradient-to-b ${scene.veil} transition-colors duration-500`}
      />

      {/* Room-specific architectural lighting & surface texture (also keeps low-power mode distinct) */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 ${scene.textureClass}`}
      />

      {/* Subtle vignette frame for cinematic depth */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,transparent_48%,rgba(2,3,6,0.68)_100%)]" />

      {/* Reactive crimson rim pulse strictly during active real $1M+ Whale event */}
      {whalePanicActive && (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(220,38,38,0.28),transparent_60%)] transition-opacity duration-300" />
      )}
    </div>
  );
};

export const AtmosphereBackdrop = React.memo(AtmosphereBackdropInner);
