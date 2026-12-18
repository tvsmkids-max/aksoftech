import { describe, it, expect } from "vitest";
import { overallResult } from "./examRank";

const subjects = [{ key: "m" }, { key: "e" }];
const card = (pct, results, complete = true) => ({
  marks: { m: { t: { result: results[0] } }, e: { t: { result: results[1] } } },
  totals: { t: { percentage: pct, complete } },
});

describe("overallResult", () => {
  it("passes at 33% or more even if a subject failed", () => {
    expect(overallResult(card(33, ["fail", "pass"]), "t", subjects)).toBe("PASS");
    expect(overallResult(card(60, ["fail", "pass"]), "t", subjects)).toBe("PASS");
  });
  it("fails below 33%", () => {
    expect(overallResult(card(32.9, ["pass", "pass"]), "t", subjects)).toBe("FAIL");
  });
  it("is incomplete when absent or not complete", () => {
    expect(overallResult(card(50, ["absent", "pass"]), "t", subjects)).toBe("INCOMPLETE");
    expect(overallResult(card(null, ["pass", "pass"], false), "t", subjects)).toBe("INCOMPLETE");
  });
});
