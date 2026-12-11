import { describe, expect, it } from "vitest";
import { isOwnerCode, normalizeCode, OWNER_LOGIN_REDIRECT, OWNER_ORG_CODE, OWNER_SIGN_IN_PATH } from "./ownerOrg";

describe("owner organisation code", () => {
  it("recognises AKSOFTECH in any case and spacing, and nothing else", () => {
    expect(OWNER_ORG_CODE).toBe("AKSOFTECH");
    for (const ok of ["AKSOFTECH", "aksoftech", "  AkSoftech "]) expect(isOwnerCode(ok)).toBe(true);
    for (const no of ["TVSM", "", "AKSOFT", null, undefined, 7]) expect(isOwnerCode(no)).toBe(false);
    expect(normalizeCode(" tvsm ")).toBe("TVSM");
  });

  it("old /owner/login links go to the school login with TVSM filled in", () => {
    expect(OWNER_LOGIN_REDIRECT).toBe("/login?school=TVSM");
    expect(OWNER_SIGN_IN_PATH).toBe("/login?school=AKSOFTECH");
  });
});
