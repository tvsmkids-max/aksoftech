"use strict";

// Encryption at rest for sensitive student identifiers (Aadhaar, PEN, Samagra, APAAR).
//   - AES-256-GCM (authenticated): a changed or corrupted value fails to decrypt instead of
//     returning garbage.
//   - A fresh random IV for every value, so equal numbers never look equal in the database.
//   - Key comes from DATA_ENCRYPTION_KEY (32 bytes, base64 or 64 hex characters). To rotate,
//     put the old key in DATA_ENCRYPTION_KEY_PREVIOUS; old values still open, new ones use the
//     new key, and scripts/encryptStudentIds.js --rotate re-encrypts the rest.
//   - Stored form:  enc:v1:<base64url(iv | tag | ciphertext)>
// Never log values or keys.

const crypto = require("crypto");

const PREFIX = "enc:v1:";
const IV_LEN = 12;
const TAG_LEN = 16;

const fail = (message, statusCode = 500) => Object.assign(new Error(message), { statusCode });

const parseKey = (raw) => {
  if (!raw) return null;
  const v = String(raw).trim();
  const buf = /^[0-9a-fA-F]{64}$/.test(v) ? Buffer.from(v, "hex") : Buffer.from(v, "base64");
  return buf.length === 32 ? buf : null;
};

const currentKey = () => {
  const k = parseKey(process.env.DATA_ENCRYPTION_KEY);
  if (!k) throw fail("Data encryption key is not configured on the server. Contact support.", 503);
  return k;
};
const keyRing = () => [parseKey(process.env.DATA_ENCRYPTION_KEY), parseKey(process.env.DATA_ENCRYPTION_KEY_PREVIOUS)].filter(Boolean);

const isEncrypted = (v) => typeof v === "string" && v.startsWith(PREFIX);
const hasKey = () => !!parseKey(process.env.DATA_ENCRYPTION_KEY);

const encrypt = (plain) => {
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv("aes-256-gcm", currentKey(), iv);
  const ct = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), ct]).toString("base64url");
};

// Returns the plain text, or null when the value cannot be opened (wrong/missing key, tampered).
const decrypt = (stored) => {
  if (!isEncrypted(stored)) return stored ?? null; // legacy plain value (before the migration)
  let raw;
  try {
    raw = Buffer.from(stored.slice(PREFIX.length), "base64url");
  } catch {
    return null;
  }
  if (raw.length < IV_LEN + TAG_LEN + 1) return null;
  for (const key of keyRing()) {
    try {
      const d = crypto.createDecipheriv("aes-256-gcm", key, raw.subarray(0, IV_LEN));
      d.setAuthTag(raw.subarray(IV_LEN, IV_LEN + TAG_LEN));
      return Buffer.concat([d.update(raw.subarray(IV_LEN + TAG_LEN)), d.final()]).toString("utf8");
    } catch {
      /* try the next key */
    }
  }
  return null;
};

/** Mongoose setter: encrypt on the way in; empty stays empty; already-encrypted stays as is. */
const encryptField = (v) => {
  if (v === undefined || v === null) return v;
  const s = String(v).trim();
  if (s === "") return "";
  if (isEncrypted(s)) return s;
  return encrypt(s);
};

/** ********1234 — only the last four characters are shown. */
const maskValue = (plain) => {
  const s = String(plain ?? "");
  if (!s) return "";
  const tail = s.length > 4 ? s.slice(-4) : "";
  return "*".repeat(Math.max(s.length - tail.length, 4)) + tail;
};

/** What the API sends instead of the real number. Works for encrypted and not-yet-migrated values. */
const maskStored = (stored) => {
  if (stored === undefined || stored === null || stored === "") return "";
  const plain = decrypt(stored);
  return plain === null ? "********" : maskValue(plain);
};

/** A value the browser sent back unchanged from a masked display (contains the mask character). */
const looksMasked = (v) => typeof v === "string" && v.includes("*");

module.exports = { encrypt, decrypt, encryptField, isEncrypted, hasKey, maskValue, maskStored, looksMasked, PREFIX };
