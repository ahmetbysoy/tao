import React from "react";
import { m } from "framer-motion";
import { Loader2, RotateCcw } from "lucide-react";
import { hapticShort } from "../utils/haptics";
import { TAO_EASE_OUT } from "../utils/motion";

export type SceneStateVariant = "empty" | "offline" | "error" | "loading";

interface SceneStateCardProps {
  variant: SceneStateVariant;
  title: string;
  description?: string;
  action?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
  /** Set false inside top-level ErrorBoundary outside LazyMotion for 100% crash-proof plain DOM. */
  animated?: boolean;
  className?: string;
}

const VARIANT_META: Record<
  SceneStateVariant,
  {
    src?: string;
    alt: string;
    containerClass: string;
    imgBorderClass: string;
    titleClass: string;
    btnClass: string;
  }
> = {
  empty: {
    src: "/ui/empty-tea-glass.webp",
    alt: "Boş Kahvehane Masası",
    containerClass: "border-zinc-800/90 bg-zinc-950/80 text-zinc-300",
    imgBorderClass: "border-amber-500/30",
    titleClass: "text-zinc-200",
    btnClass: "tao-btn-primary",
  },
  offline: {
    src: "/ui/offline-lantern.webp",
    alt: "Bağlantı Koptu",
    containerClass: "border-amber-500/45 bg-amber-950/20 text-amber-200",
    imgBorderClass: "border-amber-500/40",
    titleClass: "text-amber-200",
    btnClass: "tao-btn-primary",
  },
  error: {
    src: "/ui/error-fuse.webp",
    alt: "Sigorta Attı",
    containerClass: "border-rose-500/45 bg-rose-950/20 text-rose-100",
    imgBorderClass: "border-amber-500/40",
    titleClass: "text-amber-300",
    btnClass: "tao-btn-danger",
  },
  loading: {
    alt: "Yükleniyor",
    containerClass: "border-zinc-800/90 bg-zinc-950/80 text-zinc-400",
    imgBorderClass: "border-zinc-700",
    titleClass: "text-zinc-300",
    btnClass: "tao-btn-ghost",
  },
};

/**
 * TODO-VIS-016: Unified Empty / Offline / Error / Loading system state card.
 * Uses bespoke /ui/empty-tea-glass.webp, /ui/offline-lantern.webp, /ui/error-fuse.webp artwork
 * with consistent Neo-Noir styling and 200ms GPU entrance (prefers-reduced-motion compliant).
 */
export const SceneStateCard: React.FC<SceneStateCardProps> = ({
  variant,
  title,
  description,
  action,
  actionLabel,
  onAction,
  compact = false,
  animated = true,
  className = "",
}) => {
  const meta = VARIANT_META[variant];
  const imgSize = compact ? "h-11 w-11 rounded-lg" : "h-16 w-16 rounded-2xl";
  const padClass = compact ? "gap-1.5 px-3 py-3.5" : "gap-2.5 px-5 py-6";

  const body = (
    <>
      {variant === "loading" ? (
        <Loader2 className={`${compact ? "h-4 w-4" : "h-5 w-5"} animate-spin text-sky-400`} />
      ) : (
        meta.src && (
          <img
            src={meta.src}
            alt={meta.alt}
            data-testid="scene-state-artwork"
            loading={variant === "error" ? "eager" : "lazy"}
            className={`${imgSize} shrink-0 border ${meta.imgBorderClass} bg-black object-cover shadow-md`}
          />
        )
      )}

      <div className={compact ? "space-y-0.5" : "space-y-1"}>
        <div
          className={`font-display font-black tracking-wider uppercase ${
            compact ? "text-[11px]" : "text-sm"
          } ${meta.titleClass}`}
        >
          {title}
        </div>
        {description && (
          <p
            className={`mx-auto max-w-md font-mono text-zinc-400 ${
              compact ? "text-[10px] leading-snug" : "text-xs leading-relaxed"
            }`}
          >
            {description}
          </p>
        )}
      </div>

      {action ? (
        <div className={compact ? "mt-0.5" : "mt-1.5"}>{action}</div>
      ) : (
        actionLabel &&
        onAction && (
          <button
            type="button"
            data-testid="scene-state-action"
            onClick={() => {
              hapticShort();
              onAction();
            }}
            className={`${meta.btnClass} ${
              compact ? "mt-0.5 min-h-[34px] px-3 text-[10px]" : "mt-1.5 min-h-[44px] px-4 text-xs"
            } inline-flex items-center gap-1.5 rounded-xl font-display font-black tracking-wider uppercase`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {actionLabel}
          </button>
        )
      )}
    </>
  );

  const wrapperClass = `flex flex-col items-center justify-center rounded-xl border border-dashed text-center ${padClass} ${meta.containerClass} ${className}`;

  if (!animated) {
    return (
      <div className={wrapperClass} data-testid={`scene-state-${variant}`}>
        {body}
      </div>
    );
  }

  return (
    <m.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: TAO_EASE_OUT }}
      className={wrapperClass}
      data-testid={`scene-state-${variant}`}
    >
      {body}
    </m.div>
  );
};
