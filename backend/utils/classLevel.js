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

// Any class in the same session is allowed. `far` is true when the student jumps two or more
// classes (e.g. LKG to Class 2): the old marks do not belong to the new class, so they are cleared.
// Names that are not recognised are never treated as far (their data simply moves).
const checkShift = (fromName, toName) => {
  if (normalise(fromName) === normalise(toName)) return { ok: true, far: false };
  const a = classLevel(fromName);
  const b = classLevel(toName);
  return { ok: true, far: a !== null && b !== null && Math.abs(a - b) >= 2 };
};

// True when two class names are the same class (e.g. LKG-A and LKG-B), i.e. a section change.
const sameClass = (a, b) => {
  if (normalise(a) === "" || normalise(b) === "") return false;
  if (normalise(a) === normalise(b)) return true;
  const la = classLevel(a);
  return la !== null && la === classLevel(b);
};

module.exports = { classLevel, checkShift, sameClass };
