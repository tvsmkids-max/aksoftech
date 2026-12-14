import { lazy } from "react";

const FLAG = "sams_chunk_reload";

export const isChunkError = (err) =>
  /Loading chunk|Loading CSS chunk|dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i.test(
    String(err?.message || err || ""),
  );

// After a new release the old page may ask for a file that no longer exists.
// Reload once to pick up the new version; if it still fails, show the normal error.
export const reloadOnceForNewVersion = () => {
  try {
    const last = Number(sessionStorage.getItem(FLAG) || 0);
    if (Date.now() - last < 30000) return false;
    sessionStorage.setItem(FLAG, String(Date.now()));
  } catch {
    /* storage blocked: still try one reload */
  }
  window.location.reload();
  return true;
};

export const lazyWithRetry = (factory) =>
  lazy(() =>
    factory().catch((err) => {
      if (isChunkError(err) && reloadOnceForNewVersion()) {
        return new Promise(() => {}); // page is reloading
      }
      throw err;
    }),
  );
