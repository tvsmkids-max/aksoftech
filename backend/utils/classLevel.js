"use strict";

// Orders class names so a shift can be limited to one step up or down.
// Pre-school: playgroup/pre-nursery(0) < nursery(1) < LKG(2) < UKG(3) < Class 1(4) ... Class 12(15)

const WORDS = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8,
  ninth: 9, tenth: 10, eleventh: 11, twelfth: 12,
};
const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12 };

const normalise = (name) =>
  String(name || "")
    .toLowerCase()
    .replace(/\b(class|grade|std|standard)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// Returns a number, or null when the name is not recognised.
const classLevel = (name) => {
  const n = normalise(name);
  if (!n) return null;
  const compact = n.replace(/\s+/g, "");

  if (/^(playgroup|playschool|pg|prenursery|prenur|toddler)$/.test(compact)) return 0;
  if (/^(nursery|nur|nurs)$/.test(compact)) return 1;
  if (/^(lkg|kg1|kgi|lowerkg|juniorkg|jrkg|kindergarten1)$/.test(compact)) return 2;
  if (/^(ukg|kg2|kgii|upperkg|seniorkg|srkg|kindergarten2)$/.test(compact)) return 3;

  const digit = compact.match(/^(\d{1,2})(st|nd|rd|th)?$/);
  if (digit) {
    const v = Number(digit[1]);
    return v >= 1 && v <= 12 ? 3 + v : null;
  }
  if (WORDS[compact]) return 3 + WORDS[compact];
  if (ROMAN[compact]) return 3 + ROMAN[compact];
  return null;
};

// Same class name (another section) is always fine. Otherwise only one step up or down.
const checkShift = (fromName, toName) => {
  // `resetsMarks`: a different class (not just another section) starts with empty marks.
  if (normalise(fromName) === normalise(toName)) return { ok: true, resetsMarks: false };
  const a = classLevel(fromName);
  const b = classLevel(toName);
  if (a === null || b === null) {
    const bad = a === null ? fromName : toName;
    return {
      ok: false,
      reason: `The class name "${bad}" is not recognised, so the one-step rule cannot be checked. Name it like "Class 5", "UKG" or "Nursery".`,
    };
  }
  if (Math.abs(a - b) > 1) {
    return { ok: false, reason: `A student can only move one class up or down, not from ${fromName} to ${toName}.` };
  }
  return { ok: true, resetsMarks: true };
};

// True when two class names are the same class (e.g. LKG-A and LKG-B), i.e. a section change.
const sameClass = (a, b) => {
  if (normalise(a) === "" || normalise(b) === "") return false;
  if (normalise(a) === normalise(b)) return true;
  const la = classLevel(a);
  return la !== null && la === classLevel(b);
};

module.exports = { classLevel, checkShift, sameClass };
