// Detects a newer release and applies it. Works even when the service worker is stale or broken.

/* global __APP_BUILD__ */
export const CURRENT_BUILD = typeof __APP_BUILD__ === "undefined" ? "dev" : __APP_BUILD__;

// Remove every cached copy of the app and reload from the network.
export const hardRefresh = async () => {
  try {
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if (window.caches) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    }
  } catch {
    /* reload anyway */
  }
  const url = new URL(window.location.href);
  url.searchParams.set("_v", Date.now().toString(36));
  window.location.replace(url.toString());
};

// True when the server has a different build than the one running now.
export const isNewVersionAvailable = async () => {
  if (CURRENT_BUILD === "dev") return false;
  try {
    const res = await fetch(`/version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data?.build) && data.build !== CURRENT_BUILD;
  } catch {
    return false; // offline or blocked: try again later
  }
};

const DAY = 24 * 60 * 60 * 1000;
const KEY = "sams_last_refresh";

const readLast = () => {
  try {
    return Number(localStorage.getItem(KEY) || 0);
  } catch {
    return 0;
  }
};
const writeLast = () => {
  try {
    localStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* storage blocked: skip */
  }
};

// Quiet daily refresh: at most once every 24 hours, only when a newer release exists,
// the app has just come back on screen, and nobody is typing in a form.
// Everything else updates on its own the next time the app is opened.
export const watchDailyRefresh = () => {
  let running = false;
  const run = async () => {
    if (running || document.visibilityState !== "visible") return;
    if (Date.now() - readLast() < DAY) return;
    if (isBusyPage()) return;
    running = true;
    try {
      if (await isNewVersionAvailable()) {
        writeLast();
        await hardRefresh();
      }
    } finally {
      running = false;
    }
  };
  document.addEventListener("visibilitychange", run);
  window.addEventListener("online", run);
  run();
  return () => {
    document.removeEventListener("visibilitychange", run);
    window.removeEventListener("online", run);
  };
};

// Pages where an automatic reload would lose typed work.
export const isBusyPage = (path = window.location.pathname) =>
  /^\/(attendance\/mark|exams\/mine\/[^/]+\/marks)/.test(path) || /\/(new|edit|add)(\/|$)/.test(path);
