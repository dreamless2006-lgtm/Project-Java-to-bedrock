// What a belly does for a while, not saved (pregnancy/belly_life.js): how stuffed with food it is,
// a womb scan's glow, and a fight between the babies inside. Kept apart from the systems so they
// can read it without importing belly_life.js (which imports them).

/** Food in her belly beyond her needs, by entity id: nutrition points, digested over time. */
const fills = new Map();
/** Points to each stuffed level (1-3), and the most a belly takes. */
export const STUFFED_AT = [12, 24, 36];
const FULL = 48;

/** She eats `nutrition` points more; returns her stuffed level (0-3). */
export function stuff(/** @type {string} */ id, /** @type {number} */ nutrition) {
  fills.set(id, Math.min(FULL, (fills.get(id) ?? 0) + Math.max(0, nutrition)));
  return stuffedLevel(id);
}
/** How stuffed she is: 0 (not at all) to 3 (she cannot take another bite). */
export function stuffedLevel(/** @type {string} */ id) {
  const fill = fills.get(id) ?? 0;
  return STUFFED_AT.filter((at) => fill >= at).length;
}
/** She digests `points`; returns her stuffed level. */
export function digest(/** @type {string} */ id, points = 1) {
  const fill = (fills.get(id) ?? 0) - points;
  if (fill <= 0) fills.delete(id);
  else fills.set(id, fill);
  return stuffedLevel(id);
}
export const stuffedIds = () => [...fills.keys()];
/**
 * The belly the client shows: her phase grown one size by each stuffed level, and when she carries
 * nothing a belly of P3 to P5 (P0-P2 are flat).
 */
export const shownBelly = (/** @type {number} */ phase, /** @type {number} */ level) => (level <= 0 ? phase : phase >= 0 ? Math.min(9, phase + level) : 2 + level);

/** A womb scan lights her belly up for a while, in her babies' colour: entity id to { until, kind }. */
const glows = new Map();
export function glow(/** @type {string} */ id, /** @type {string} */ kind, /** @type {number} */ until) {
  glows.set(id, { until, kind });
}
/** The kind her belly glows with now, if a scan lit it up. */
export function glowKind(/** @type {string} */ id, /** @type {number} */ now) {
  const g = glows.get(id);
  if (!g) return undefined;
  if (g.until <= now) {
    glows.delete(id);
    return undefined;
  }
  return g.kind;
}

/** Players in a bath now, their bellies held up by the water (pregnancy/effects.js: no phase slowness). */
export const bathing = new Set();
export const inBath = (/** @type {string} */ id) => bathing.has(id);

/** Her babies are fighting each other in there until this tick (entity id to tick). */
const fights = new Map();
export const startFight = (/** @type {string} */ id, /** @type {number} */ until) => void fights.set(id, until);
export function fighting(/** @type {string} */ id, /** @type {number} */ now) {
  const until = fights.get(id);
  if (until === undefined) return false;
  if (until <= now) {
    fights.delete(id);
    return false;
  }
  return true;
}
/** A belly rub calms them; returns whether they were fighting. */
export const calmFight = (/** @type {string} */ id) => fights.delete(id);
