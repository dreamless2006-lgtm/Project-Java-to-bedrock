// The babies' movements as their own shapes: every kick of every belly presses out a part of the
// baby inside, after its kind. A girl's own baby shows a little foot, a hand (palm, fingers and thumb)
// and the round crown of its head; a zombie baby's hand reaches out on its arm; a creeper baby treads
// with four square feet and shows its face; a slime's is a soft blob, then a little cube with its core;
// an ender baby's long thin fingers and its band of eyes; a skeleton's bony fingers, its skull and its
// ribcage; a goblin's claws and pointed ears; a bunny's long paw and ears; a spiderling's bent legs and
// eyes; a piglet's hooves and snout; a froglet's webbed foot and bulging eyes; the furry girls' puppies,
// kittens, lambs, dragons and chicks their paw, hoof, claw and bird prints and their heads; the pony
// mothers' foals a round little hoof and a foal's head, its ears up and its forelock.
//
// Two kinds of belly: a smooth shell (tools/lib/belly-fit.mjs smoothBelly), whose kick is a patch of
// the skin on a mount turned to the local normal (the patch gives way to the mark, a child of the kick
// sunk just inside the belly at rest), and a box belly (the mod's own bodies, the player's), whose kick
// is a cube resting inside the belly (the cube becomes the shape, the same front, the same depth, so
// it travels and shows exactly as the cube did). Either way it is still the kick bone that moves.

import { rotateAbout } from './bedrock-math.mjs';

const round = (/** @type {number} */ v) => Math.round(v * 1000) / 1000;

/** A part: boxes [x, y, w, h, set back from the front (dz), depth (d)] about the kick, ~2.6 across. */
/** @typedef {[number, number, number, number, number?, number?][]} Part */

const finger = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, dz = 0.1) => /** @type {[number, number, number, number, number, number]} */ ([x, y, w, h, dz, 0.9 - dz]);

/** @type {Record<string, Part>} */
export const PARTS = {
  // the furry girls' (a paw print, a cloven hoof, a dragon's claws, a bird's track, their heads)
  paw: [[-1, -1, 2, 1.5], ...[[-1.2, 0.65], [-0.45, 1.05], [0.45, 1.05], [1.2, 0.65]].map(([x, y]) => finger(x - 0.33, y, 0.66, 0.66))],
  hoof: [[-1.05, -1.1, 0.95, 2.1], [0.1, -1.1, 0.95, 2.1]],
  claws: [[-0.8, -1.1, 1.6, 1.1], ...[-1.1, -0.25, 0.6].map((x) => finger(x, 0.1, 0.5, 1.5))],
  track: [[-0.2, -1.3, 0.4, 0.9], finger(-0.2, -0.4, 0.4, 1.6), finger(-1.1, -0.1, 0.9, 0.4), finger(0.2, -0.1, 0.9, 0.4)],
  puppyHead: [[-1.3, -1, 2.6, 2.2, 0.3, 0.6], [-1.95, -0.35, 0.7, 1.4, 0.35, 0.55], [1.25, -0.35, 0.7, 1.4, 0.35, 0.55], [-0.6, -1.1, 1.2, 0.85]],
  kittenHead: [[-1.2, -0.95, 2.4, 1.9, 0.3, 0.6], [-1.25, 0.95, 0.75, 0.8, 0.35, 0.55], [0.5, 0.95, 0.75, 0.8, 0.35, 0.55], [-0.35, -0.6, 0.7, 0.5]],
  lambHead: [[-1.1, -1, 2.2, 2.1, 0.3, 0.6], [-2.3, 0.2, 1.2, 0.6, 0.35, 0.55], [1.1, 0.2, 1.2, 0.6, 0.35, 0.55], [-0.5, -1.15, 1, 0.8]],
  dragonHead: [[-1.1, -0.8, 2.2, 1.9, 0.3, 0.6], [-1, 1.1, 0.5, 0.9, 0.35, 0.55], [0.5, 1.1, 0.5, 0.9, 0.35, 0.55], [-0.65, -1.3, 1.3, 1]],
  // a foal's single round hoof, and its head: ears up, a long snout, a tuft of forelock
  ponyHoof: [[-0.8, -1.0, 1.6, 1.7], [-1.0, -0.6, 2.0, 1.0], [-0.3, -0.75, 0.6, 0.7, 0.3, 0.6]],
  foalHead: [[-1.1, -0.7, 2.2, 1.9, 0.3, 0.6], [-1.0, 1.15, 0.5, 0.85, 0.35, 0.55], [0.5, 1.15, 0.5, 0.85, 0.35, 0.55], [-0.75, -1.45, 1.5, 0.95], [-0.3, 0.85, 0.6, 0.45, 0.2, 0.7]],
  chickHead: [[-1.05, -0.9, 2.1, 2, 0.3, 0.6], [-0.35, -0.5, 0.7, 0.55], [-0.15, 1.1, 0.3, 0.5, 0.35, 0.55]],
  // a baby's hand: the palm, four fingers, the thumb out to its side
  hand: [[-0.75, -1.2, 1.56, 1.3], ...[-0.75, -0.33, 0.09, 0.51].map((x, i) => finger(x, 0.2, 0.3, [0.85, 1.0, 0.95, 0.72][i])), finger(-1.25, -0.85, 0.5, 0.45), finger(-1.4, -0.45, 0.4, 0.4, 0.15)],
  // a baby's foot: the heel, the sole, the ball of the foot and five toes
  foot: [[-0.5, -1.4, 1.0, 0.85, 0.05, 0.85], [-0.6, -0.6, 1.25, 0.7], [-0.75, 0.05, 1.5, 0.6], finger(-0.78, 0.75, 0.42, 0.48), finger(-0.28, 0.75, 0.3, 0.38), finger(0.08, 0.72, 0.28, 0.34), finger(0.42, 0.66, 0.26, 0.3), finger(0.74, 0.55, 0.24, 0.28)],
  // the round crown of a baby's head: a dome in three layers
  babyHead: [[-0.75, -0.75, 1.5, 1.5], [-1.05, -0.9, 2.1, 1.8, 0.2, 0.7], [-0.9, -1.05, 1.8, 2.1, 0.2, 0.7], [-1.25, -0.6, 2.5, 1.2, 0.4, 0.5], [-0.6, -1.25, 1.2, 2.5, 0.4, 0.5]],
  // a zombie baby's hand reaching out on its arm
  zombieHand: [[-0.4, -1.6, 0.8, 1.3, 0.15, 0.75], [-0.65, -0.35, 1.3, 0.95], ...[-0.65, -0.16, 0.33].map((x, i) => finger(x, 0.7, 0.32, i === 1 ? 0.85 : 0.72)), finger(0.75, -0.2, 0.4, 0.5)],
  // a zombie baby's head: square, its brow heavy, its arms out under it
  zombieHead: [[-1.0, -0.8, 2.0, 2.0, 0.2, 0.7], [-1.0, 0.35, 2.0, 0.35], [-1.45, -1.45, 0.55, 0.95, 0.3, 0.6], [0.9, -1.45, 0.55, 0.95, 0.3, 0.6]],
  // a creeper baby's four square feet, as a creeper stands
  creeperFeet: [[-1.15, -1.15, 0.95, 0.95], [0.2, -1.15, 0.95, 0.95], [-1.15, 0.2, 0.95, 0.95], [0.2, 0.2, 0.95, 0.95]],
  // a creeper baby's head: square, its face standing out of it (the eyes, the frowning mouth)
  creeperHead: [[-1.2, -1.2, 2.4, 2.4, 0.35, 0.55], [-0.9, 0.3, 0.6, 0.6], [0.3, 0.3, 0.6, 0.6], [-0.3, -0.6, 0.6, 0.9], [-0.6, -0.9, 0.3, 0.6], [0.3, -0.9, 0.3, 0.6]],
  // a slime's blob: a soft dome, a droplet beside it
  blob: [[-0.85, -0.65, 1.7, 1.3], [-0.6, -0.95, 1.2, 1.9], [-1.1, -0.35, 2.2, 0.7, 0.2, 0.7], [0.85, 0.75, 0.45, 0.45, 0.25, 0.65]],
  // a little slime: a cube, its core and two eyes standing out of it
  slimeHead: [[-1.2, -1.2, 2.4, 2.4, 0.4, 0.5], [-0.55, -0.85, 1.1, 1.0, 0.15, 0.75], [-0.8, 0.35, 0.4, 0.4], [0.4, 0.35, 0.4, 0.4]],
  // an ender baby's long thin hand: a narrow palm, three long fingers
  enderHand: [[-0.45, -1.4, 0.9, 0.85], finger(-0.45, -0.45, 0.22, 1.85), finger(-0.11, -0.45, 0.22, 2.0), finger(0.23, -0.45, 0.22, 1.85)],
  // an ender baby's head: square, its eyes a band across it
  enderHead: [[-1.1, -1.1, 2.2, 2.2, 0.35, 0.55], [-1.0, -0.05, 0.75, 0.35], [0.25, -0.05, 0.75, 0.35]],
  // a skeleton baby's bony hand: a small palm, each finger two little bones, a thumb
  boneHand: [[-0.6, -1.3, 1.2, 0.75], ...[-0.6, -0.22, 0.16, 0.52].flatMap((x) => [finger(x, -0.45, 0.2, 0.55, 0.05), finger(x, 0.2, 0.2, 0.65)]), finger(-1.05, -1.0, 0.3, 0.45, 0.05), finger(-1.25, -0.45, 0.25, 0.45)],
  // a little skull: the eye holes and nose left open, a row of teeth
  skull: [finger(-1.1, 0.45, 2.2, 0.75), finger(-1.1, -0.55, 0.4, 1.0), finger(0.7, -0.55, 0.4, 1.0), finger(-0.15, -0.25, 0.3, 0.7), finger(-1.1, -0.85, 0.85, 0.3), finger(0.25, -0.85, 0.85, 0.3), ...[-0.7, -0.3, 0.1, 0.5].map((x) => finger(x, -1.35, 0.25, 0.4, 0.15))],
  // a little ribcage: its spine and three pairs of ribs curling down at their ends
  ribs: [[-0.15, -1.4, 0.3, 2.8], ...[0.7, 0.05, -0.6].flatMap((y) => [finger(-1.2, y, 1.0, 0.3), finger(0.2, y, 1.0, 0.3), finger(-1.2, y - 0.35, 0.25, 0.35, 0.15), finger(0.95, y - 0.35, 0.25, 0.35, 0.15)])],
  // a goblin baby's clawed hand: three fingers ending in claws, a thumb
  goblinHand: [[-0.7, -1.2, 1.4, 1.1], ...[-0.7, -0.15, 0.4].flatMap((x) => [finger(x, -0.05, 0.3, 0.75), finger(x + 0.08, 0.7, 0.14, 0.5, 0.2)]), finger(0.75, -0.9, 0.4, 0.4), finger(1.0, -0.55, 0.2, 0.4, 0.2)],
  // a goblin baby's head: round, long pointed ears out to its sides, a big nose
  goblinHead: [[-0.9, -1.0, 1.8, 1.9, 0.3, 0.6], [-1.9, 0.15, 1.0, 0.4, 0.35, 0.55], [-2.3, 0.45, 0.5, 0.3, 0.4, 0.5], [0.9, 0.15, 1.0, 0.4, 0.35, 0.55], [1.8, 0.45, 0.5, 0.3, 0.4, 0.5], [-0.25, -0.55, 0.5, 0.7]],
  // a bunny's long paw: a long pad, four little toes along its top
  bunnyPaw: [[-0.55, -1.4, 1.1, 1.75], ...[-0.7, -0.27, 0.15, 0.55].map((x) => finger(x, 0.5, 0.32, 0.5))],
  // a bunny's head: round, two long ears standing up
  bunnyHead: [[-1.0, -1.1, 2.0, 1.9, 0.3, 0.6], [-0.85, 0.8, 0.5, 1.5, 0.35, 0.55], [0.35, 0.8, 0.5, 1.5, 0.35, 0.55], [-0.2, -0.7, 0.4, 0.35]],
  // a spiderling's legs: a little body, four bent legs reaching out from it
  spiderLegs: [[-0.45, -0.45, 0.9, 0.9], ...[-1, 1].flatMap((sx) => [0.25, -0.47].flatMap((y) => [finger(sx < 0 ? -1.3 : 0.4, y, 0.9, 0.22), finger(sx < 0 ? -1.3 : 1.08, y > 0 ? y : y - 0.65, 0.22, 0.87, 0.15)]))],
  // a spiderling's head: round, its big eyes and little ones, two fangs
  spiderHead: [[-1.1, -1.0, 2.2, 2.0, 0.3, 0.6], [-0.55, 0.2, 0.4, 0.4], [0.15, 0.2, 0.4, 0.4], finger(-0.95, 0.4, 0.25, 0.25, 0.05), finger(0.7, 0.4, 0.25, 0.25, 0.05), finger(-0.8, -0.2, 0.25, 0.25, 0.05), finger(0.55, -0.2, 0.25, 0.25, 0.05), finger(-0.4, -1.3, 0.25, 0.45, 0.2), finger(0.15, -1.3, 0.25, 0.45, 0.2)],
  // a piglet's head: round, a big snout with two nostrils, its ears up
  pigletHead: [[-1.15, -1.0, 2.3, 2.0, 0.35, 0.55], finger(-0.6, -0.65, 1.2, 0.75), [-0.4, -0.45, 0.25, 0.35], [0.15, -0.45, 0.25, 0.35], [-1.15, 0.95, 0.6, 0.55, 0.4, 0.5], [0.55, 0.95, 0.6, 0.55, 0.4, 0.5]],
  // a froglet's webbed foot: three long toes with round tips, the web between them
  webFoot: [[-0.35, -1.4, 0.7, 0.8], finger(-0.95, -0.65, 1.9, 0.8, 0.15), finger(-1.05, 0.1, 0.3, 0.9, 0.05), finger(-0.15, 0.1, 0.3, 1.1, 0.05), finger(0.75, 0.1, 0.3, 0.9, 0.05), [-1.12, 0.95, 0.44, 0.35], [-0.22, 1.15, 0.44, 0.35], [0.68, 0.95, 0.44, 0.35]],
  // a froglet's head: wide, two big eyes bulging on top, its smile
  frogHead: [[-1.3, -0.9, 2.6, 1.5, 0.3, 0.6], finger(-1.2, 0.5, 0.8, 0.7, 0.05), finger(0.4, 0.5, 0.8, 0.7, 0.05), finger(-0.9, -0.6, 1.8, 0.2, 0.2)],
};

/**
 * Each kind of baby: the part each kick shows (by where it kicks: front, left, right, top, bottom;
 * else its head at the front and bottom, its print elsewhere).
 * @type {Record<string, { head: string, print: string, front?: string, left?: string, right?: string, top?: string, bottom?: string }>}
 */
export const KINDS = {
  baby: { head: 'babyHead', print: 'hand', front: 'foot', top: 'foot' },
  zombie: { head: 'zombieHead', print: 'zombieHand', front: 'zombieHand', top: 'foot' },
  creeper: { head: 'creeperHead', print: 'creeperFeet' },
  slime: { head: 'slimeHead', print: 'blob' },
  ender: { head: 'enderHead', print: 'enderHand' },
  skeleton: { head: 'skull', print: 'boneHand', bottom: 'ribs' },
  goblin: { head: 'goblinHead', print: 'goblinHand' },
  bunny: { head: 'bunnyHead', print: 'bunnyPaw' },
  spider: { head: 'spiderHead', print: 'spiderLegs' },
  piglet: { head: 'pigletHead', print: 'hoof' },
  frog: { head: 'frogHead', print: 'webFoot' },
  puppy: { head: 'puppyHead', print: 'paw' },
  kitten: { head: 'kittenHead', print: 'paw' },
  lamb: { head: 'lambHead', print: 'hoof' },
  dragon: { head: 'dragonHead', print: 'claws' },
  chick: { head: 'chickHead', print: 'track' },
  foal: { head: 'foalHead', print: 'ponyHoof' },
};

/**
 * The kind of baby a belly carries, by its model's name (its geometry identifier and file): the
 * first that matches, else a girl's own baby.
 * @type {[RegExp, string][]}
 */
export const KIND_OF = [
  [/pony|pinkie|twilight_sparkle|rainbow_dash|rarity|cadance|cup_cake|chrysalis|changeling|unicorn|pegasus|alicorn/, 'foal'],
  [/lopunny|bunny|rabbit|hare_/, 'bunny'],
  [/zombie|husk(?!y)|drowned/, 'zombie'],
  [/creeper/, 'creeper'],
  [/slime|magma/, 'slime'],
  [/(^|[_./])ender/, 'ender'],
  [/skelly|skeleton|wither|stray|dread|lich|ghoul|bone_colossus|necro/, 'skeleton'],
  [/(^|[_./])(goblin|orc|troll|crablin)/, 'goblin'],
  [/spider/, 'spider'],
  [/pig|hoglin/, 'piglet'],
  [/greninja|frog|ribbit/, 'frog'],
  [/fox|wolf|husky|raccoon|lucario|lycanroc|allie|manglelie/, 'puppy'],
  [/(^|[_./])cat_|luna/, 'kitten'],
  [/sheep|(^|[_./])cow|goat|ram_/, 'lamb'],
  [/dragon|kobold|galath|nidoqueen|reptil/, 'dragon'],
  [/chick|chiken|bluebird|harpy|blaziken|ostrich/, 'chick'],
];
export const kindOf = (/** @type {string} */ name) => KIND_OF.find(([re]) => re.test(name.toLowerCase()))?.[1] ?? 'baby';

const KICK = /^(front|left|right|top|bottom)_kick(_p\d+)?$/;

/**
 * The box of a belly's own cubes (not its kicks) under a bone, each turned by its bone as the game
 * turns it; undefined when it has none.
 * @param {{ bones: any[] }} g @param {string} root
 */
function bellyBox(g, root) {
  const subtree = (/** @type {string} */ n) => [n, ...g.bones.filter((b) => b.parent === n).flatMap((b) => subtree(b.name))];
  const bones = subtree(root).map((n) => g.bones.find((b) => b.name === n)).filter((b) => b && !/kick/.test(b.name));
  const points = bones.flatMap((b) => (b.cubes ?? []).flatMap((/** @type {any} */ c) => {
    const i = c.inflate ?? 0;
    const lo = c.origin.map((/** @type {number} */ o) => o - i), hi = c.origin.map((/** @type {number} */ o, /** @type {number} */ j) => o + c.size[j] + i);
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => [n & 1 ? hi[0] : lo[0], n & 2 ? hi[1] : lo[1], n & 4 ? hi[2] : lo[2]]);
    return b.rotation && b.pivot ? corners.map((v) => rotateAbout(v, b.rotation, b.pivot)) : corners;
  }));
  if (!points.length) return undefined;
  return { min: [0, 1, 2].map((k) => Math.min(...points.map((p) => p[k]))), max: [0, 1, 2].map((k) => Math.max(...points.map((p) => p[k]))) };
}

/**
 * Turns every kick of a belly geometry into its kind of baby's marks (idempotent: a kick already
 * marked is left alone). Returns how many kicks it marked.
 * @param {any} doc a geometry file @param {string} kind a key of KINDS
 */
export function markKicks(doc, kind) {
  const parts = KINDS[kind] ?? KINDS.baby;
  let marked = 0;
  for (const g of doc['minecraft:geometry'] ?? []) {
    const size = g.description?.texture_width ?? 64;
    const byName = new Map(g.bones.map((/** @type {any} */ b) => [b.name, b]));
    // (each box kick's cube as it was, the middle of a belly's kicks measured before any is marked)
    const firstCube = new Map(g.bones.filter((/** @type {any} */ b) => KICK.test(b.name) && b.cubes?.length === 1).map((/** @type {any} */ b) => [b.name, b.cubes[0]]));
    for (const kick of [...g.bones]) {
      const m = KICK.exec(kick.name);
      if (!m) continue;
      const where = /** @type {'front' | 'left' | 'right' | 'top' | 'bottom'} */ (m[1]);
      const part = PARTS[parts[where] ?? (where === 'front' || where === 'bottom' ? parts.head : parts.print)];
      // (the right side's mirrors the left's: a right hand, a left hand)
      const shape = where === 'right' ? part.map(([x, y, w, h, dz, d]) => /** @type {Part[number]} */ ([-(x + w), y, w, h, dz, d])) : part;
      const skin = byName.get(`${kick.name}_skin`);
      if (skin) {
        // A smooth shell: the patch of skin gives way to the mark, as big as the patch was across,
        // sunk just inside the belly at rest (its mount's -z is out of the skin).
        if (!skin.cubes?.length) continue;
        const xs = skin.cubes.flatMap((/** @type {any} */ c) => [c.origin[0], c.origin[0] + c.size[0]]);
        const k = Math.max(0.5, Math.min(1.3, (Math.max(...xs) - Math.min(...xs)) / 2.2));
        skin.cubes = [];
        const spot = { uv: [round(size / 2 - 1), round(size * 0.6)], uv_size: [2, 2] };
        const uv = { north: spot, south: spot, east: spot, west: spot, up: spot, down: spot };
        const [px, py, pz] = kick.pivot;
        const cubes = shape.map(([x, y, w, h, dz = 0, d = 0.9]) => ({ origin: [round(px + x * k), round(py + y * k), round(pz + 0.1 + dz)], size: [round(w * k), round(h * k), d], uv }));
        g.bones.push({ name: `${kick.name}_mark`, parent: kick.name, pivot: [px, py, pz], cubes });
        marked++;
        continue;
      }
      // A box belly: the kick's cube becomes the shape, its front where the cube's was (so it
      // reaches the skin and shows as the cube did) and as deep, a little smaller than the cube's face.
      // The mod's five cubes huddle together, so each shape takes its own place on the belly's face
      // (left, right, above, below the middle of the five, the front's in it), as far as the belly
      // leaves room beyond the cube's own sideways travel.
      if (kick.cubes?.length !== 1) continue;
      const cube = kick.cubes[0];
      const [w0, h0, d0] = cube.size;
      const front = cube.origin[2];
      const lo = [Math.min(...shape.map((b) => b[0])), Math.min(...shape.map((b) => b[1]))];
      const hi = [Math.max(...shape.map((b) => b[0] + b[2])), Math.max(...shape.map((b) => b[1] + b[3]))];
      const k = (0.8 * Math.min(w0, h0)) / Math.max(hi[0] - lo[0], hi[1] - lo[1]);
      const half = [((hi[0] - lo[0]) * k) / 2, ((hi[1] - lo[1]) * k) / 2];
      const centre = [cube.origin[0] + w0 / 2, cube.origin[1] + h0 / 2];
      const belly = bellyBox(g, kick.parent);
      const siblings = g.bones.filter((/** @type {any} */ b) => b.parent === kick.parent && firstCube.has(b.name)).map((/** @type {any} */ b) => firstCube.get(b.name));
      const middle = [0, 1].map((i) => siblings.reduce((a, /** @type {any} */ c) => a + c.origin[i] + c.size[i] / 2, 0) / siblings.length);
      const s = Math.min(w0, h0);
      const slot = { front: [0, 0], left: [-0.6 * s, 0], right: [0.6 * s, 0], top: [0, 0.55 * s], bottom: [0, -0.55 * s] }[where];
      const at = [0, 1].map((i) => {
        const want = middle[i] + slot[i];
        if (!belly) return centre[i];
        // (the travel it had sideways stays: its room on the nearer side)
        const travel = Math.max(0, Math.min(cube.origin[i] - belly.min[i], belly.max[i] - cube.origin[i] - cube.size[i]));
        const [a, b] = [belly.min[i] + half[i] + travel, belly.max[i] - half[i] - travel];
        return a > b ? centre[i] : Math.max(a, Math.min(b, want));
      });
      const [ox, oy] = [at[0] - ((lo[0] + hi[0]) / 2) * k, at[1] - ((lo[1] + hi[1]) / 2) * k];
      // (the colour of the middle of the cube's front face)
      const face = Array.isArray(cube.uv) ? { uv: [round(cube.uv[0] + d0 + w0 / 2 - 0.5), round(cube.uv[1] + d0 + h0 / 2 - 0.5)], uv_size: [1, 1] } : (cube.uv?.north ?? { uv: [0, 0], uv_size: [1, 1] });
      const uv = { north: face, south: face, east: face, west: face, up: face, down: face };
      kick.cubes = shape.map(([x, y, w, h, dz = 0]) => ({ origin: [round(ox + x * k), round(oy + y * k), round(front + dz)], size: [round(w * k), round(h * k), round(Math.max(0.3, d0 - dz))], uv }));
      marked++;
    }
  }
  return marked;
}
