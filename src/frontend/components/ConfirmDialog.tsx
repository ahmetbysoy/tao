import React, { useEffect, useRef } from "react";
import { m } from "framer-motion";
import { AlertTriangle, RotateCcw, ShieldAlert } from "lucide-react";
import { hapticMedium, hapticShort } from "../utils/haptics";
import { tactileTap, tactileTapSubtle } from "../utils/motion";
import { BottomSheet } from "./BottomSheet";

export type ConfirmDialogTone = "danger" | "amber" | "cyan";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  subtitle?: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmDialogTone;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

const TONE_STYLE: Record<
  ConfirmDialogTone,
  {
    accentClass: string;
    badgeBg: string;
    cardBorder: string;
    confirmClass: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  danger: {
    accentClass: "border-rose-500/45",
    badgeBg: "border-rose-500/45 bg-rose-500/15 text-rose-300",
    cardBorder: "border-rose-500/30 bg-rose-950/20 text-rose-100",
    confirmClass: "tao-btn-danger",
    Icon: ShieldAlert,
  },
  amber: {
    accentClass: "border-amber-500/45",
    badgeBg: "border-amber-500/45 bg-amber-500/15 text-amber-300",
    cardBorder: "border-amber-500/30 bg-amber-950/20 text-amber-100",
    confirmClass: "tao-btn-primary",
    Icon: RotateCcw,
  },
  cyan: {
    accentClass: "border-cyan-500/45",
    badgeBg: "border-cyan-500/45 bg-cyan-500/15 text-cyan-300",
    cardBorder: "border-cyan-500/30 bg-cyan-950/20 text-cyan-100",
    confirmClass: "tao-btn-primary",
    Icon: AlertTriangle,
  },
};

/**
 * TODO-VIS-016: Unified ConfirmDialog built on BottomSheet for irreversible or destructive actions.
 * - Safe default focus on Cancel button, Escape support, >= 44px tactile 3-tier game buttons.
 */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  subtitle = "Bu işlem hemen uygulanır — devam etmeden önce onayla",
  description,
  confirmLabel = "Onayla",
  cancelLabel = "Vazgeç",
  tone = "danger",
  busy = false,
  onConfirm,
  onCancel,
}) => {
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const style = TONE_STYLE[tone];
  const Icon = style.Icon;

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const id = window.setTimeout(() => {
      cancelBtnRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(id);
  }, [open]);

  return (
    <BottomSheet
      open={open}
      title={title}
      subtitle={subtitle}
      accentClass={style.accentClass}
      maxWidthClass="sm:max-w-md"
      icon={
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${style.badgeBg}`}
        >
          <Icon className="h-4.5 w-4.5" />
        </span>
      }
      onClose={onCancel}
    >
      <div className="space-y-4" data-testid="confirm-dialog">
        <div
          className={`rounded-xl border px-3.5 py-3 font-mono text-xs leading-relaxed ${style.cardBorder}`}
        >
          {description}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <m.button
            ref={cancelBtnRef}
            type="button"
            disabled={busy}
            data-testid="confirm-dialog-cancel"
            {...tactileTapSubtle}
            onClick={() => {
              hapticShort();
              onCancel();
            }}
            className="tao-btn-ghost min-h-[44px] w-full rounded-xl px-4 font-display text-xs font-black tracking-wider uppercase"
          >
            {cancelLabel}
          </m.button>

          <m.button
            type="button"
            disabled={busy}
            data-testid="confirm-dialog-confirm"
            {...tactileTap}
            onClick={() => {
              hapticMedium();
              onConfirm();
            }}
            className={`${style.confirmClass} min-h-[44px] w-full rounded-xl px-4 font-display text-xs font-black tracking-wider uppercase`}
          >
            {busy ? "İşleniyor..." : confirmLabel}
          </m.button>
        </div>
      </div>
    </BottomSheet>
  );
};
