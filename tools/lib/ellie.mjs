// Ellie, after "9 Months With Ellie" (her storyline: scripts/story/ellie.js), as a curvy girl of our own like
// the Pokémon and furry girls (tools/lib/pokemon.mjs): pale and freckled, an orange-red bob, green eyes
// with eyeshadow, a grin; dressed in a white tank top and black panties. A grown woman (she lives on her own
// and works an office job). Her model is ours, made at import time like the others.
import { builder, curvyBody, solid, over } from './pokemon.mjs';

/** @typedef {number[]} Colour @typedef {(face: string, x: number, y: number, i: number, j: number) => Colour | undefined} Paint */
const SKIN = [252, 226, 204], HAIR = [228, 86, 44], EYE = [84, 168, 72], SHADOW = [236, 156, 128], FRECKLE = [214, 140, 100];
const W = [250, 250, 252], K = [30, 22, 22];

/** Her face (14 x 14): eyeshadow above lashed green eyes, freckles across her cheeks, a grin. */
const face = /** @type {Paint} */ ((f, _x, y, i, j) => {
  if (f !== 'north') return f === 'down' ? SKIN : SKIN;
  for (const [c0, s] of /** @type {const} */ ([[2, -1], [8, 1]])) {
    const ci = i - c0;
    if (j === 3 && ci >= 0 && ci <= 3) return SHADOW;
    if (j === 4 && ci >= -1 && ci <= 4) return K;
    if (ci >= 0 && ci <= 3 && j >= 5 && j <= 7) {
      if (ci === 1 || ci === 2) return j === 5 && ci === (s < 0 ? 1 : 2) ? W : j === 6 && ci === (s < 0 ? 2 : 1) ? [30, 60, 30] : EYE;
      return W;
    }
  }
  if ((j === 9 && (i === 2 || i === 4 || i === 9 || i === 11)) || (j === 10 && (i === 3 || i === 10))) return FRECKLE;
  if (j === 9 && (i === 1 || i === 12)) return [246, 170, 170];
  // her grin: its corners up, teeth between
  if (j === 11 && (i === 5 || i === 8)) return K;
  if (j === 12 && i >= 6 && i <= 7) return W;
  if (j === 12 && (i === 5 || i === 8)) return K;
  return SKIN;
});

function ellie() {
  const b = builder('nine_months_ellie', 2);
  const TOP = [248, 248, 250], PANTIES = [34, 28, 30];
  const chest = solid(SKIN), hips = solid(SKIN);
  curvyBody(b, {
    chest, waist: solid(SKIN), hips, bust: solid(SKIN), neck: solid(SKIN),
    upperArm: solid(SKIN), forearm: solid(SKIN), thigh: solid(SKIN), calf: solid(SKIN), foot: solid(SKIN),
  }, {
    bust: solid(TOP), chest: over(chest, TOP, (f, x, y) => f !== 'up' && (y > 0.12 || Math.abs(x - 0.5) > 0.3)),
    hips: over(hips, PANTIES, (f, x, y) => f === 'down' || (f === 'north' ? y > 0.3 && Math.abs(x - 0.5) < 0.2 + 0.3 * y : f === 'south' ? y > 0.2 : y > 0.5)),
  });
  b.bone('head', undefined, [0, 26.5, 0]);
  b.cube('head', [-3.5, 27, -3.5], [7, 7, 7], face);
  // her ears, and her bob: a swept fringe, to her jaw at her sides, short at the back
  for (const s of [-1, 1]) b.cube('head', [s < 0 ? -3.9 : 3.5, 29.4, -0.6], [0.4, 1.6, 1.2], solid(SKIN));
  const H = solid(HAIR);
  b.cube('head', [-3.8, 33.4, -3.8], [7.6, 1.2, 7.6], H);
  b.cube('head', [-3.8, 31.8, -4], [7.6, 1.8, 1], (_f, x) => (x > 0.7 ? [204, 70, 36] : HAIR));
  b.cube('head', [-3.8, 30.6, -4], [3.2, 1.4, 1], H);
  for (const s of [-1, 1]) b.cube('head', [s < 0 ? -4 : 3.1, 27.4, -3.6], [0.9, 5.6, 4.4], H);
  b.cube('head', [-3.8, 26.8, 2.9], [7.6, 6.8, 1.1], H);
  return [b.done()];
}

/** Ellie (tools/import-jenny-preggo.mjs): a Jenny's Preggo Mob, her story her own. */
export const ELLIE_GIRLS = [
  { made: ellie, key: 'nine_months_ellie', name: 'Ellie (9 Months)', birth: 'kum:bia', curves: 'lush', navel: true, clothes: true, grow: 1.2, tone: SKIN,
    kicks: { name: 'jp_nine_months_ellie', order: [0, 1, 2, 3, 4], rate: 1.0, emphasis: [1.0, 1.1, 1.0, 1.2, 1.1] },
    treats: ['minecraft:cake', 'minecraft:cookie', 'minecraft:pumpkin_pie'], biomes: ['plains', 'meadow'], egg: { base_color: '#fce2cc', overlay_color: '#e4562c' } },
];
