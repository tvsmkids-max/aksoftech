import React from "react";
import ReactDOM from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import "./index.css";
import { reloadOnceForNewVersion } from "./utils/lazyWithRetry";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

// ─── Updates ───
// New releases are picked up the way normal websites do it: the app asks for a fresh copy
// when it is opened or comes back to the screen. No banner, no forced reload mid-work.
// (A once-a-day quiet refresh lives in DailyRefresh; a missing old file reloads once.)
if ("serviceWorker" in navigator) {
  registerSW({
    immediate: true,
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      let last = 0;
      const check = () => {
        if (Date.now() - last < 30000) return;
        last = Date.now();
        reg.update().catch(() => {});
      };
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") check();
      });
      window.addEventListener("online", check);
    },
  });
}

window.addEventListener("vite:preloadError", (e) => {
  e.preventDefault();
  reloadOnceForNewVersion();
});
