// The platform owner signs in on the normal login page with this organisation
// code. It is not a school: the server rejects it as a school code.
export const OWNER_ORG_CODE = "AKSOFTECH";

// Old /owner/login bookmarks land on the school login with TVSM filled in.
export const OWNER_LOGIN_REDIRECT = "/login?school=TVSM";
// Where an owner whose session ended is sent: the owner code is pre-filled.
export const OWNER_SIGN_IN_PATH = `/login?school=${OWNER_ORG_CODE}`;

export const normalizeCode = (raw) => (typeof raw === "string" ? raw.trim().toUpperCase() : "");
export const isOwnerCode = (raw) => normalizeCode(raw) === OWNER_ORG_CODE;
