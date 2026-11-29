import React from "react";
import ReactDOM from "react-dom/client";
import { domMax, LazyMotion, MotionConfig } from "framer-motion";
import { TerminalErrorBoundary } from "./components/TerminalErrorBoundary";
import { registerPwaServiceWorker } from "./utils/pwaNotifications";
import App from "./App";
import "./index.css";

registerPwaServiceWorker();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <TerminalErrorBoundary>
      <LazyMotion features={domMax}>
        <MotionConfig reducedMotion="user">
          <App />
        </MotionConfig>
      </LazyMotion>
    </TerminalErrorBoundary>
  </React.StrictMode>
);
