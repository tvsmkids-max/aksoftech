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

// data URL -> { dataUrl, w, h } (null when absent or not an image).
// Re-encoded as PNG so any uploaded format (JPG, WebP, GIF, SVG) draws in a PDF;
// a format jsPDF cannot read used to make the logo silently disappear.
export const imageFromDataUrl = (dataUrl) =>
  new Promise((resolve) => {
    if (!dataUrl || typeof Image === "undefined") return resolve(null);
    const img = new Image();
    img.onload = () => {
      const w0 = img.naturalWidth;
      const h0 = img.naturalHeight;
      if (!w0 || !h0) return resolve(null);
      try {
        const k = Math.min(1, 600 / Math.max(w0, h0));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(w0 * k);
        canvas.height = Math.round(h0 * k);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve({ dataUrl: canvas.toDataURL("image/png"), w: canvas.width, h: canvas.height });
      } catch {
        resolve({ dataUrl, w: w0, h: h0 });
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });

export const schoolNameFromProfile = async () => ((await getSchoolProfile())?.nameLines || []).filter(Boolean).join(" ");
