import type { NavTab } from "../components/BottomNav";

export interface RoomTheme {
  id: NavTab;
  code: string;
  title: string;
  shortLabel: string;
  mobileLabel: string;
  subtitle: string;
  materialTag: string;
  accentHex: string;
  headerBorderClass: string;
  headerBeamClass: string;
  navActiveDesktopClass: string;
  navPillMobileClass: string;
  navActiveTextClass: string;
  navIconActiveClass: string;
  mobileHudBeamClass: string;
  bannerShellClass: string;
  badgeClass: string;
  portalHoverClass: string;
}

/**
 * TODO-001: 5-Room Visual Identity Registry.
 * Every tab belongs to one unified neo-noir Istanbul underground financial universe,
 * while expressing its own architectural material, lighting temperature, and HUD trim.
 */
export const ROOM_THEMES: Record<NavTab, RoomTheme> = {
  market: {
    id: "market",
    code: "ODA 01",
    title: "Yeraltı Borsa Masası",
    shortLabel: "Piyasa",
    mobileLabel: "Piyasa",
    subtitle: "Canlı Binance Futures emir akışı, likidasyon radarı ve quant telemetri",
    materialTag: "OBSIDIAN RADAR · CANLI BORSA",
    accentHex: "#38bdf8",
    headerBorderClass: "border-sky-500/25",
    headerBeamClass: "from-transparent via-sky-400/70 to-transparent",
    navActiveDesktopClass:
      "border border-sky-400/50 bg-sky-500/18 text-sky-200 shadow-[0_0_14px_rgba(56,189,248,0.2)]",
    navPillMobileClass: "border border-sky-400/55 bg-sky-500/18",
    navActiveTextClass: "text-sky-300",
    navIconActiveClass: "text-sky-400",
    mobileHudBeamClass: "from-transparent via-sky-400/85 to-transparent",
    bannerShellClass:
      "border-sky-500/30 bg-gradient-to-r from-[#07111e]/92 via-[#070b14]/88 to-[#070b12]/90 shadow-[0_10px_28px_rgba(2,10,24,0.6)]",
    badgeClass: "border-sky-400/45 bg-sky-500/15 text-sky-200",
    portalHoverClass: "hover:border-sky-400/60 hover:bg-sky-950/35",
  },
  traders: {
    id: "traders",
    code: "ODA 02",
    title: "Yeraltı Kahvehanesi",
    shortLabel: "Kahvehane",
    mobileLabel: "Kahve",
    subtitle: "2.5D yaşayan masa, 6. koltuk arenası ve 5 karakterin canlı psikolojisi",
    materialTag: "CEVİZ ÇUHA · FENER IŞIĞI",
    accentHex: "#f59e0b",
    headerBorderClass: "border-amber-500/30",
    headerBeamClass: "from-transparent via-amber-400/75 to-transparent",
    navActiveDesktopClass:
      "border border-amber-400/55 bg-amber-500/20 text-amber-200 shadow-[0_0_14px_rgba(245,158,11,0.24)]",
    navPillMobileClass: "border border-amber-400/55 bg-amber-500/18",
    navActiveTextClass: "text-amber-300",
    navIconActiveClass: "text-amber-400",
    mobileHudBeamClass: "from-transparent via-amber-400/90 to-transparent",
    bannerShellClass:
      "border-amber-500/35 bg-gradient-to-r from-[#1c1006]/92 via-[#120b07]/88 to-[#0c0806]/90 shadow-[0_10px_28px_rgba(24,11,3,0.65)]",
    badgeClass: "border-amber-400/45 bg-amber-500/15 text-amber-200",
    portalHoverClass: "hover:border-amber-400/60 hover:bg-amber-950/35",
  },
  fitil: {
    id: "fitil",
    code: "ODA 03",
    title: "Fitil Arenası & Mahalle Kupası",
    shortLabel: "Fitil & Kupa",
    mobileLabel: "Fitil",
    subtitle: "Gerçek fiyatlarda anlık fitil düellosu, istikrar skoru ve kupa ringi",
    materialTag: "ARENA SPOTU · SKORBORD",
    accentHex: "#fb7185",
    headerBorderClass: "border-rose-500/30",
    headerBeamClass: "from-transparent via-rose-400/75 to-transparent",
    navActiveDesktopClass:
      "border border-rose-400/55 bg-rose-500/20 text-rose-200 shadow-[0_0_14px_rgba(244,63,94,0.24)]",
    navPillMobileClass: "border border-rose-400/55 bg-rose-500/18",
    navActiveTextClass: "text-rose-300",
    navIconActiveClass: "text-rose-400",
    mobileHudBeamClass: "from-transparent via-rose-400/90 to-transparent",
    bannerShellClass:
      "border-rose-500/35 bg-gradient-to-r from-[#1c0810]/92 via-[#12070c]/88 to-[#0b0609]/90 shadow-[0_10px_28px_rgba(24,4,12,0.65)]",
    badgeClass: "border-rose-400/45 bg-rose-500/15 text-rose-200",
    portalHoverClass: "hover:border-rose-400/60 hover:bg-rose-950/35",
  },
  debts: {
    id: "debts",
    code: "ODA 04",
    title: "Tefeci Masası & Senet Kasası",
    shortLabel: "Senetler",
    mobileLabel: "Senet",
    subtitle: "Borç ağı, arananlar panosu, patron kariyeri ve mühürlü intikam defteri",
    materialTag: "MÜHÜRLÜ SENET · ARŞİV KASA",
    accentHex: "#e11d48",
    headerBorderClass: "border-red-500/30",
    headerBeamClass: "from-transparent via-red-500/75 to-transparent",
    navActiveDesktopClass:
      "border border-red-400/55 bg-red-600/20 text-red-200 shadow-[0_0_14px_rgba(225,29,72,0.24)]",
    navPillMobileClass: "border border-red-400/55 bg-red-600/18",
    navActiveTextClass: "text-red-300",
    navIconActiveClass: "text-red-400",
    mobileHudBeamClass: "from-transparent via-red-500/90 to-transparent",
    bannerShellClass:
      "border-red-500/35 bg-gradient-to-r from-[#1a0909]/92 via-[#120808]/88 to-[#0b0607]/90 shadow-[0_10px_28px_rgba(24,5,5,0.65)]",
    badgeClass: "border-red-400/45 bg-red-600/15 text-red-200",
    portalHoverClass: "hover:border-red-400/60 hover:bg-red-950/35",
  },
  replay: {
    id: "replay",
    code: "ODA 05",
    title: "Olay Yeri & Mum Tekrarı",
    shortLabel: "Mum Tekrarı",
    mobileLabel: "Tekrar",
    subtitle: "Geçmiş mum kasetleri, fonlama korelasyonu ve olay yeri adli laboratuvarı",
    materialTag: "FOSFOR KASET · ADLİ İNCELEME",
    accentHex: "#22d3ee",
    headerBorderClass: "border-cyan-500/30",
    headerBeamClass: "from-transparent via-cyan-400/75 to-transparent",
    navActiveDesktopClass:
      "border border-cyan-400/55 bg-cyan-500/18 text-cyan-200 shadow-[0_0_14px_rgba(34,211,238,0.24)]",
    navPillMobileClass: "border border-cyan-400/55 bg-cyan-500/18",
    navActiveTextClass: "text-cyan-300",
    navIconActiveClass: "text-cyan-400",
    mobileHudBeamClass: "from-transparent via-cyan-400/90 to-transparent",
    bannerShellClass:
      "border-cyan-500/35 bg-gradient-to-r from-[#06131f]/92 via-[#060d18]/88 to-[#050811]/90 shadow-[0_10px_28px_rgba(2,14,26,0.65)]",
    badgeClass: "border-cyan-400/45 bg-cyan-500/15 text-cyan-200",
    portalHoverClass: "hover:border-cyan-400/60 hover:bg-cyan-950/35",
  },
};

export const ROOM_ORDER: NavTab[] = ["market", "traders", "fitil", "debts", "replay"];
