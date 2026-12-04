import schoolApi from "../api/schoolApi";

// The signed-in school's uploaded logo/signature, fetched once and reused by the
// PDF builders. Nothing about any school is bundled with the app.
let cached = null;
let cachedAt = 0;
const TTL = 5 * 60 * 1000;

export const getSchoolProfile = async () => {
  if (cached && Date.now() - cachedAt < TTL) return cached;
  try {
    cached = (await schoolApi.profile()).data?.data || null;
    cachedAt = Date.now();
  } catch {
    cached = null;
  }
  return cached;
};

export const clearSchoolProfileCache = () => {
  cached = null;
  cachedAt = 0;
};

// data URL -> { dataUrl, w, h } (null when absent or not an image)
export const imageFromDataUrl = (dataUrl) =>
  new Promise((resolve) => {
    if (!dataUrl || typeof Image === "undefined") return resolve(null);
    const img = new Image();
    img.onload = () => resolve({ dataUrl, w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });

export const schoolNameFromProfile = async () => ((await getSchoolProfile())?.nameLines || []).filter(Boolean).join(" ");
