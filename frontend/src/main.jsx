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

// ─── New versions reach open apps quickly ───
// Check for a release every 5 minutes and whenever the app comes back to the screen.
// When the new version takes over, reload; but never in the middle of marking attendance
// or entering marks. In that case wait until the user leaves the page or hides the app.
if ("serviceWorker" in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  const busy = () => /^\/(attendance\/mark|exams\/mine\/[^/]+\/marks)/.test(window.location.pathname);
  let pending = false;

  const applyUpdate = () => {
    if (!busy() || document.visibilityState === "hidden") reloadOnceForNewVersion();
    else pending = true;
  };

  if (hadController) {
    navigator.serviceWorker.addEventListener("controllerchange", applyUpdate);
  }
  document.addEventListener("visibilitychange", () => {
    if (pending && document.visibilityState === "hidden") reloadOnceForNewVersion();
  });

  registerSW({
    immediate: true,
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      const check = () => reg.update().catch(() => {});
      setInterval(check, 5 * 60 * 1000);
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
