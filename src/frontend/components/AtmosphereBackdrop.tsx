import React, { useEffect, useState } from "react";
import { NavTab } from "./BottomNav";
import { cinematicDirector, QualityTier } from "../utils/cinematicDirector";

interface AtmosphereBackdropProps {
  activeTab: NavTab;
  whalePanicActive: boolean;
}

const TAB_SCENES: Record<
  NavTab,
  { desktop: string; mobile: string; tint: string; opacityHigh: string }
> = {
  market: {
    desktop: "/scenes/market-desk-ambient.webp",
    mobile: "/scenes/market-desk-ambient-mobile.webp",
    tint: "from-[#060910]/90 via-[#050608]/85 to-[#050608]/95",
    opacityHigh: "opacity-30",
  },
  traders: {
    desktop: "/scenes/hero-kahvehane-bg.webp",
    mobile: "/scenes/hero-kahvehane-bg-mobile.webp",
    tint: "from-[#120b05]/88 via-[#07070b]/88 to-[#050608]/96",
    opacityHigh: "opacity-28",
  },
  fitil: {
    desktop: "/fitil/arena-backdrop.webp",
    mobile: "/fitil/arena-backdrop.webp",
    tint: "from-[#13080b]/88 via-[#08070d]/88 to-[#050608]/96",
    opacityHigh: "opacity-30",
  },
  debts: {
    desktop: "/scenes/senet-desk-texture.webp",
    mobile: "/scenes/senet-desk-texture-mobile.webp",
    tint: "from-[#140a07]/88 via-[#08070a]/88 to-[#050608]/96",
    opacityHigh: "opacity-30",
  },
  replay: {
    desktop: "/scenes/replay-archive-bg.webp",
    mobile: "/scenes/replay-archive-bg-mobile.webp",
    tint: "from-[#060d14]/88 via-[#06080d]/90 to-[#050608]/96",
    opacityHigh: "opacity-32",
  },
};

/**
 * FAZ A1: Tab-Specific Layered Scene Atmosphere.
 * Gives each of the 5 terminal sections a distinct visual identity while keeping
 * dark readability veils >= 85% so numerical financial data stays razor sharp.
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
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#050608]"
    >
      {quality !== "low" && (
        <picture>
          <source media="(max-width: 767px)" srcSet={scene.mobile} />
          <img
            src={scene.desktop}
            alt=""
            loading="eager"
            decoding="async"
            className={`h-full w-full object-cover transition-opacity duration-500 ${
              quality === "high" ? scene.opacityHigh : "opacity-20"
            }`}
          />
        </picture>
      )}

      {/* Readability gradient veil tailored per section */}
      <div
        className={`absolute inset-0 bg-gradient-to-b ${scene.tint} transition-colors duration-500`}
      />

      {/* Reactive crimson rim pulse strictly during active real $1M+ Whale event */}
      {whalePanicActive && (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(220,38,38,0.22),transparent_58%)] transition-opacity duration-300" />
      )}
    </div>
  );
};

export const AtmosphereBackdrop = React.memo(AtmosphereBackdropInner);
