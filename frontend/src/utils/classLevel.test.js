import { describe, it, expect } from "vitest";
import { classLevel, checkShift } from "./classLevel";

describe("class shift rule", () => {
  it("recognises names", () => {
    expect(classLevel("UKG")).toBe(3);
    expect(classLevel("Class 1")).toBe(4);
    expect(classLevel("Nope")).toBeNull();
  });
  it("allows any jump and flags 2+ classes as far", () => {
    expect(checkShift("UKG", "Class 1").far).toBe(false);
    expect(checkShift("Class 3", "Class 3").far).toBe(false);
    expect(checkShift("Class 1", "Class 4").ok).toBe(true);
    expect(checkShift("Class 1", "Class 4").far).toBe(true);
  });
});
