import React from "react";
import { SceneStateCard } from "./SceneStateCard";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * FAZ A4 + TODO-VIS-016: Branded React ErrorBoundary powered by SceneStateCard (`error` -> ui/error-fuse.webp).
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
          <SceneStateCard
            variant="error"
            animated={false}
            title="Kahvehane Sigortası Attı"
            description={this.state.message}
            actionLabel="Terminali Yeniden Başlat"
            onAction={() => window.location.reload()}
            className="w-full max-w-md rounded-2xl border-solid border-amber-500/40 bg-zinc-950/95 p-6 shadow-2xl"
          />
        </div>
      );
    }
    return this.props.children;
  }
}
