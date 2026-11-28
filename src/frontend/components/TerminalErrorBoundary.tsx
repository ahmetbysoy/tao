import React from "react";
import { RotateCcw } from "lucide-react";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * FAZ A4: Branded React ErrorBoundary using bespoke ui/error-fuse.webp illustration.
 */
export class TerminalErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : "Beklenmeyen bir arayüz hatası oluştu.",
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#050608] px-4 text-center text-zinc-100">
          <div className="max-w-md rounded-2xl border border-amber-500/40 bg-zinc-950/95 p-6 shadow-2xl">
            <img
              src="/ui/error-fuse.webp"
              alt="Sigorta Attı"
              className="mx-auto h-28 w-28 rounded-2xl border border-amber-500/35 object-cover"
            />
            <h1 className="mt-4 font-display text-lg font-black tracking-wider text-amber-300 uppercase">
              Kahvehane Sigortası Attı
            </h1>
            <p className="mt-2 font-mono text-xs text-zinc-400">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-amber-400/70 bg-amber-500/20 px-5 font-display text-xs font-black tracking-wider text-amber-200 uppercase transition hover:bg-amber-500/30"
            >
              <RotateCcw className="h-4 w-4" />
              Terminali Yeniden Başlat
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
