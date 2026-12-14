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

// Check now, every `everyMs`, and each time the app returns to the screen / network.
export const watchForNewVersion = (onNewVersion, everyMs = 10 * 60 * 1000) => {
  let found = false;
  const check = async () => {
    if (found || document.visibilityState === "hidden") return;
    if (await isNewVersionAvailable()) {
      found = true;
      onNewVersion();
    }
  };
  const timer = setInterval(check, everyMs);
  const onVisible = () => document.visibilityState === "visible" && check();
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("online", check);
  window.addEventListener("focus", check);
  check();
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("online", check);
    window.removeEventListener("focus", check);
  };
};

// Pages where an automatic reload would lose typed work.
export const isBusyPage = (path = window.location.pathname) =>
  /^\/(attendance\/mark|exams\/mine\/[^/]+\/marks)/.test(path) || /\/(new|edit|add)(\/|$)/.test(path);
