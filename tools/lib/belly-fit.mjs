// Fits the mod's pregnant bellies onto another character's body. The belly subtree of each
// per-phase predefined player body (the belly cubes and the kick bones) is rescaled from the player
// torso (8 x 12 x 4 units, y 12..24, front face at z -2) onto the character's own waist box and
// hung under copies of her bones from the root down to the hip (pivots and rest rotations), so her
// own animations move it with her. Each belly size is its own geometry, drawn by one render
// controller per size (like the other females) with the mod's Alex "extra" texture of that phase.
// Measured from the Jenny-mod style of rig (body > upperBody > hip > torso ...), which every girl of
// the Jenny Mod Java Port uses.
import { anglesForFront, eulerFromMat, matFromEuler, rotateBedrock } from './bedrock-math.mjs';
import { crowningGeometry, simpleBaby, simpleEgg } from './crowning.mjs';
import { facesOf } from './box-uv.mjs';

/** The player torso box the mod's bellies are built around. */
const PLAYER_BOX = [[-4, 4], [12, 24], [-2, 2]];
/** Bones under the torso and hip that are not the trunk itself (limbs, head, chest, clothes props, the scene partner). */
const NOT_TRUNK = /arm|leg|head|boob|booty|cheek|vagina|tail|wing|hair|eye|mouth|lash|smile|neck|choker|bell|flower|hat|ear|steve|cock|nut|item|shin|knee|foot|hand|finger|thigh|cape|hood|scarf|bag|lamp|cum|backpack|layer|stars|bra|string|asshole|fuckhole|pillow|bed|zipper|bone\d|cloth|skirt|slip|hotpants|dress/i;

const round = (/** @type {number} */ v) => Math.round(v * 10000) / 10000;
const transposed = (/** @type {number[][]} */ m) => [0, 1, 2].map((r) => [0, 1, 2].map((c) => m[c][r]));

const rotate = rotateBedrock;

/**
 * @typedef {object} Body what a belly is fitted to
 * @property {{ name: string, parent?: string, pivot: number[], rotation?: number[] }[]} chain her bones from the root to the hip
 * @property {number[][]} box the waist box [[x0, x1], [y0, y1], [z0, z1]] the player torso maps onto
 * @property {number[]} opening where a baby is born (her 'vagina' bone between her legs, else the bottom of her waist)
 * @property {Outline} [outline] her body's outline at each height (what hides a belly from behind and from the sides)
 * @property {number} [chest] the bottom of her breasts (a belly's top stays under it)
 */

/**
 * Her body's outline, height by height (her trunk, hips, bottom and legs at rest; not her arms, head,
 * hair, tail, wings or chest): at each height the half-width of the solid span around her middle (0
 * where there is none, as between her legs), and the front and the back of her middle there.
 * @typedef {{ y0: number, step: number, half: number[], front: (number | undefined)[], back: (number | undefined)[] }} Outline
 */

/** Her breasts' bones, whatever her rig calls them (not the items or armour pivots held at the chest). */
const CHEST = /boob|breast|bust|^tits?\d*$|tit$/i;
// (nor the add-ons' own breast-growth bones, mp_bust..., empty or shrunk away while she rests)
const NOT_CHEST = /item|pivot|plate|preview|previw|^mp_/i;
/** How far under her breasts a belly's top stays. */
export const CHEST_GAP = 1;
/** A belly kept under her breasts hangs lower by this share of what its top comes down... */
const DROP = 0.5;
/** ...to this share of her torso's height under her waist at most. */
const LOW = 0.4;

/** Where a girl's breasts end when her rig shows none: this share of her waist box up (where most girls' do). */
const CHEST_SHARE = 0.62;

/**
 * A belly's span kept under her breasts (body.chest, CHEST_GAP under them): as its top comes down,
 * its bottom hangs lower (DROP, LOW, never under `floor`), so it stays about as big.
 * @param {Body} body @param {number} y0 @param {number} y1 @param {number} [floor]
 * @returns {[number, number]}
 */
function underChest(body, y0, y1, floor = -Infinity) {
  const chest = body.chest ?? body.box[1][0] + CHEST_SHARE * (body.box[1][1] - body.box[1][0]);
  if (y1 <= chest - CHEST_GAP) return [y0, y1];
  const top = Math.max(chest - CHEST_GAP, floor + 2);
  if (top >= y1) return [y0, y1];
  const lowest = Math.max(floor, body.box[1][0] - LOW * (body.box[1][1] - body.box[1][0]));
  const bottom = y0 > lowest ? Math.max(lowest, y0 - DROP * (y1 - top)) : y0;
  return [Math.min(bottom, top - 2), top];
}

/** What is never her breasts, for a rig that does not name them (limbs, head, what hangs from them, the belly). */
const NOT_UNNAMED_CHEST = /arm|head|hair|tail|wing|leg|foot|item|cape|hood|scarf|bag|backpack|ear|hand|finger|neck|belly|kick|crown|fetus|navel|tummy|^mp_/i;

/**
 * The bottom of her breasts as her rig rests, or undefined when she has none: in her belly's frame,
 * each cube turned by its own rotation and its bones' up to the ones her belly hangs from too (her
 * hip's, else the belly's own ancestors), which turn both alike. Her breasts are the bones her rig
 * names so, else (a rig of unnamed bones) the biggest mirrored pair of pieces standing out of her
 * torso's front, meeting at her middle. A bottom under `above` is not taken (a rig whose breasts
 * rest somewhere else).
 * @param {{ bones: any[] }} geometry
 * @param {string} [hangsFrom] the bone her belly hangs from (else her hip, else the belly's parent)
 * @param {number} [above]
 * @returns {number | undefined}
 */
export function chestBottom(geometry, hangsFrom = 'hip', above = -Infinity) {
  const byName = new Map(geometry.bones.map((b) => [b.name, b]));
  const shared = new Set();
  const anchor = byName.get(hangsFrom) ?? byName.get(byName.get('belly')?.parent);
  for (let b = anchor; b; b = b.parent ? byName.get(b.parent) : undefined) shared.add(b.name);
  const up = (/** @type {any} */ bone) => {
    const chain = [];
    for (let b = bone; b; b = b.parent ? byName.get(b.parent) : undefined) chain.push(b);
    return chain;
  };
  /** a cube's box as her rig rests, in her belly's frame */
  const turned = (/** @type {any} */ bone, /** @type {any} */ cube) => {
    const inflate = cube.inflate ?? 0;
    const min = cube.origin.map((/** @type {number} */ o) => o - inflate);
    const max = cube.origin.map((/** @type {number} */ o, /** @type {number} */ k) => o + cube.size[k] + inflate);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let c = 0; c < 8; c++) {
      let p = [c & 1 ? max[0] : min[0], c & 2 ? max[1] : min[1], c & 4 ? max[2] : min[2]];
      if (cube.rotation && cube.pivot) p = rotate(p.map((v, k) => v - cube.pivot[k]), cube.rotation).map((v, k) => v + cube.pivot[k]);
      for (const b of up(bone)) {
        if (shared.has(b.name)) break;
        if (b.rotation && b.pivot) p = rotate(p.map((v, k) => v - b.pivot[k]), b.rotation).map((v, k) => v + b.pivot[k]);
      }
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
    }
    return { lo, hi };
  };
  const taken = (/** @type {number} */ y) => (Number.isFinite(y) && y >= above ? Math.round(y * 1000) / 1000 : undefined);
  // the bones her rig names her breasts
  const named = (/** @type {any} */ bone) => {
    for (const b of up(bone)) {
      if (NOT_CHEST.test(b.name)) return false;
      if (CHEST.test(b.name)) return true;
    }
    return false;
  };
  let bottom = Infinity;
  for (const bone of geometry.bones) if (named(bone)) for (const cube of bone.cubes ?? []) bottom = Math.min(bottom, turned(bone, cube).lo[1]);
  if (taken(bottom) !== undefined) return taken(bottom);
  // else the biggest mirrored pair standing out of her torso's front, meeting at her middle
  const torso = byName.get('torso');
  if (!torso?.cubes?.length) return undefined;
  const front = Math.min(...torso.cubes.map((/** @type {any} */ c) => turned(torso, c).lo[2]));
  const pieces = geometry.bones
    .filter((b) => b !== torso && !up(b).some((x) => NOT_UNNAMED_CHEST.test(x.name)))
    .flatMap((b) => (b.cubes ?? []).map((/** @type {any} */ c) => turned(b, c)))
    .filter(({ lo, hi }) => lo[2] < front - 0.3 && hi[1] - lo[1] >= 2 && hi[0] - lo[0] >= 1.5);
  const mid = (/** @type {{ lo: number[], hi: number[] }} */ p) => (p.lo[0] + p.hi[0]) / 2;
  const inner = (/** @type {{ lo: number[], hi: number[] }} */ p) => Math.abs(mid(p) < 0 ? p.hi[0] : p.lo[0]);
  let best = 0;
  bottom = Infinity;
  for (const a of pieces) {
    for (const b of pieces) {
      if (mid(a) >= 0 || mid(b) <= 0 || Math.abs(mid(a) + mid(b)) > 0.6 || inner(a) > 1 || inner(b) > 1) continue;
      if (Math.abs(a.lo[1] - b.lo[1]) > 0.8 || Math.abs(a.hi[1] - b.hi[1]) > 0.8) continue;
      const size = [a, b].reduce((sum, p) => sum + (p.hi[0] - p.lo[0]) * (p.hi[1] - p.lo[1]) * (p.hi[2] - p.lo[2]), 0);
      if (size > best && taken(Math.min(a.lo[1], b.lo[1])) !== undefined) [best, bottom] = [size, Math.min(a.lo[1], b.lo[1])];
    }
  }
  return taken(bottom);
}

/** Bones (with what hangs from them) that are not the solid body a belly hides in. */
const NOT_SOLID = /arm|head|hair|tail|wing|boob|breast|item|cape|hood|scarf|bag|backpack|lamp|steve|cock|nut|pillow|bed|stars|tummy|belly|kick|crown|fetus|navel|ear|hand|finger|neck|cum|bone\d|string|zipper/i;

/** The same for a rig that builds her body of unnamed bones (bone1, bone2...): those are her too. */
const NOT_SOLID_UNNAMED = new RegExp(NOT_SOLID.source.replace('|bone\\d', ''), 'i');

/**
 * Measures her body's outline (Outline).
 * @param {{ bones: any[] }} geometry
 * @param {boolean} [unnamed] her body is built of unnamed bones
 * @returns {Outline | undefined}
 */
export function measureOutline(geometry, step = 0.25, unnamed = false) {
  const byName = new Map(geometry.bones.map((b) => [b.name, b]));
  const notSolid = unnamed ? NOT_SOLID_UNNAMED : NOT_SOLID;
  const solid = (/** @type {any} */ bone) => {
    for (let b = bone; b; b = b.parent ? byName.get(b.parent) : undefined) if (notSolid.test(b.name)) return false;
    return true;
  };
  /** @type {{ lo: number[], hi: number[] }[]} */
  const boxes = [];
  for (const bone of geometry.bones) {
    if (!solid(bone)) continue;
    for (const cube of bone.cubes ?? []) {
      const inflate = cube.inflate ?? 0;
      const min = cube.origin.map((/** @type {number} */ o) => o - inflate);
      const max = cube.origin.map((/** @type {number} */ o, /** @type {number} */ k) => o + cube.size[k] + inflate);
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let c = 0; c < 8; c++) {
        let p = [c & 1 ? max[0] : min[0], c & 2 ? max[1] : min[1], c & 4 ? max[2] : min[2]];
        if (cube.rotation && cube.pivot) p = rotate(p.map((v, k) => v - cube.pivot[k]), cube.rotation).map((v, k) => v + cube.pivot[k]);
        if (bone.rotation && bone.pivot) p = rotate(p.map((v, k) => v - bone.pivot[k]), bone.rotation).map((v, k) => v + bone.pivot[k]);
        for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
      }
      // (a sliver is not a body: a strap, a belt's buckle)
      if (hi[0] - lo[0] < 0.2 || hi[1] - lo[1] < 0.2 || hi[2] - lo[2] < 0.2) continue;
      boxes.push({ lo, hi });
    }
  }
  if (!boxes.length) return undefined;
  const y0 = Math.floor(Math.min(...boxes.map((b) => b.lo[1])) / step) * step;
  const y1 = Math.max(...boxes.map((b) => b.hi[1]));
  /** @type {number[]} */
  const half = [];
  /** @type {(number | undefined)[]} */
  const front = [], back = [];
  for (let y = y0 + step / 2; y < y1; y += step) {
    const here = boxes.filter((b) => b.lo[1] <= y && b.hi[1] >= y);
    // the spans across her at this height, joined where they touch, and the one around her middle
    const spans = here.map((b) => [b.lo[0], b.hi[0]]).sort((a, b) => a[0] - b[0]);
    /** @type {number[][]} */
    const joined = [];
    for (const span of spans) {
      const last = joined[joined.length - 1];
      if (last && span[0] <= last[1] + 0.05) last[1] = Math.max(last[1], span[1]);
      else joined.push([...span]);
    }
    const middle = joined.find(([a, b]) => a <= 0 && b >= 0);
    half.push(middle ? Math.round(Math.min(-middle[0], middle[1]) * 1000) / 1000 : 0);
    const central = here.filter((b) => b.lo[0] <= 0.5 && b.hi[0] >= -0.5);
    front.push(central.length ? Math.min(...central.map((b) => b.lo[2])) : undefined);
    back.push(central.length ? Math.max(...central.map((b) => b.hi[2])) : undefined);
  }
  return { y0, step, half, front, back };
}

/**
 * Measures a character geometry: the chain of bones from the root to `hip`, and the waist box the
 * player torso maps onto (as wide as her torso, from just below the hip pivot to the top of the
 * torso, as deep as her torso), or undefined when the rig has no hip.
 * @param {{ bones: any[] }} geometry
 * @param {{ unnamed?: boolean }} [options] unnamed: her body is built of unnamed bones (measureOutline)
 * @returns {Body | undefined}
 */
export function measureBody(geometry, { unnamed = false } = {}) {
  const byName = new Map(geometry.bones.map((b) => [b.name, b]));
  const hip = byName.get('hip');
  if (!hip) return undefined;
  /** @type {Body['chain']} */
  const chain = [];
  for (let bone = hip; bone; bone = bone.parent ? byName.get(bone.parent) : undefined) {
    chain.unshift({ name: bone.name, ...(bone.parent ? { parent: bone.parent } : {}), pivot: [...bone.pivot], ...(bone.rotation ? { rotation: [...bone.rotation] } : {}) });
  }
  const children = (/** @type {string} */ n) => geometry.bones.filter((b) => b.parent === n);
  const bounds = (/** @type {string} */ root) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    let count = 0;
    const visit = (/** @type {any} */ bone, /** @type {number} */ depth) => {
      if (depth > 0 && NOT_TRUNK.test(bone.name)) return;
      for (const cube of bone.cubes ?? []) {
        const inflate = cube.inflate ?? 0;
        count++;
        for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], cube.origin[k] - inflate); hi[k] = Math.max(hi[k], cube.origin[k] + cube.size[k] + inflate); }
      }
      for (const child of children(bone.name)) visit(child, depth + 1);
    };
    const bone = byName.get(root);
    if (bone) visit(bone, 0);
    return count ? { lo, hi } : undefined;
  };
  const torso = bounds('torso');
  const waist = bounds('hip');
  const trunk = torso ?? waist;
  if (!trunk) return undefined;
  const halfWidth = Math.min(4, Math.max(1.5, Math.max(Math.abs(trunk.lo[0]), Math.abs(trunk.hi[0])) * (torso ? 1 : 0.8)));
  const top = torso ? torso.hi[1] : trunk.hi[1] + 6;
  let bottom = hip.pivot[1] - 5;
  if (waist) bottom = Math.max(bottom, waist.lo[1]);
  // A belly as tall as the player's (12 units), within a quarter either way, standing on the waist bottom.
  const height = Math.min(15, Math.max(9, top - bottom));
  const depth = Math.min(4.4, Math.max(2.4, trunk.hi[2] - trunk.lo[2]));
  // Where a baby is born: the rig's own 'vagina' bone when it sits between her legs (some rigs keep
  // spare ones elsewhere), else just above where her legs hang from, else the bottom of her waist.
  const legs = ['legR', 'legL'].map((n) => byName.get(n)).filter(Boolean);
  const legY = legs.length ? legs.reduce((sum, l) => sum + l.pivot[1], 0) / legs.length : undefined;
  const vagina = geometry.bones.find((b) => b.name === 'vagina' && Math.abs(b.pivot[0]) <= 0.5 && (legY === undefined ? b.pivot[1] <= bottom + 3 : Math.abs(b.pivot[1] - (legY - 0.5)) <= 2));
  const middleZ = trunk.lo[2] + depth * 0.4;
  const opening = vagina ? [0, vagina.pivot[1], vagina.pivot[2]] : [0, legY === undefined ? bottom + 0.4 : Math.max(bottom + 0.4, legY - 1.5), middleZ];
  const outline = measureOutline(geometry, 0.25, unnamed);
  // (her breasts somewhere above her waist's lowest quarter)
  const chest = chestBottom(geometry, 'hip', bottom + 0.25 * height);
  return { chain, box: [[-halfWidth, halfWidth], [bottom, bottom + height], [trunk.lo[2], trunk.lo[2] + depth]], opening: opening.map((v) => Math.round(v * 1000) / 1000), ...(outline ? { outline } : {}), ...(chest !== undefined ? { chest } : {}) };
}

/**
 * Box UV as the per-face UVs Bedrock derives from it (Blockbench's layout), so a cube can change
 * size and keep showing the same texels, scaled.
 * @param {number[]} uv @param {number[]} size
 */
function faceUvs(uv, size) {
  const [u, v] = uv;
  const [w, h, d] = size.map((n) => Math.max(1, Math.ceil(n - 1e-6)));
  return {
    east: { uv: [u, v + d], uv_size: [d, h] },
    north: { uv: [u + d, v + d], uv_size: [w, h] },
    west: { uv: [u + d + w, v + d], uv_size: [d, h] },
    south: { uv: [u + 2 * d + w, v + d], uv_size: [w, h] },
    up: { uv: [u + d, v], uv_size: [w, d] },
    down: { uv: [u + d + w, v + d], uv_size: [w, -d] },
  };
}

/** The axis-aligned bounds of cubes after their bone's rest rotation about its pivot. */
function bounds(/** @type {{ cube: any, bone: any }[]} */ items) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const { cube, bone } of items) {
    const inflate = cube.inflate ?? 0;
    const min = cube.origin.map((/** @type {number} */ o) => o - inflate);
    const max = cube.origin.map((/** @type {number} */ o, /** @type {number} */ k) => o + cube.size[k] + inflate);
    for (let c = 0; c < 8; c++) {
      let corner = [c & 1 ? max[0] : min[0], c & 2 ? max[1] : min[1], c & 4 ? max[2] : min[2]];
      if (bone?.rotation && bone.pivot) corner = rotate(corner.map((v, k) => v - bone.pivot[k]), bone.rotation).map((v, k) => v + bone.pivot[k]);
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], corner[k]); hi[k] = Math.max(hi[k], corner[k]); }
    }
  }
  return { lo, hi };
}

/** Texel coordinates on the skin texture for a horizontal span (-1..1 of the belly's half width) and a height (-1..1 of its half height). */
const SKIN = { size: 128, radius: 52 };
/** The corner of the belly texture the shell never uses: the egg-laying girls' egg shell. */
export const EGG_PATCH = { uv: [1, 1], size: [10, 10] };
const texel = (/** @type {number} */ f) => Math.round((SKIN.size / 2 + Math.max(-1, Math.min(1, f)) * SKIN.radius) * 100) / 100;

/** The blocky belly (roundBelly) of a character drawn in big boxes: four rows of two steps, a box with a rounded front. */
export const CUBE_BELLY = { rows: 4, steps: 2 };
/** An angle off the model's axes by more than 20 degrees. */
const turned = (/** @type {number[] | undefined} */ r) => (r ?? []).some((a) => {
  const m = Math.abs(a) % 90;
  return Math.min(m, 90 - m) > 20;
});
/**
 * Her art style, read from her chest: breasts of big boxes square to her body ('cube': a blocky
 * belly suits her, roundBelly with CUBE_BELLY) or of turned or small pieces that make a curve
 * ('round': the smooth belly, smoothBelly), by the share of the chest's volume in round pieces.
 * Undefined when she has no breast bones to tell by.
 * @param {{ bones: any[] }} geometry
 * @returns {'cube' | 'round' | undefined}
 */
export function chestStyle(geometry) {
  const CHEST = /breast|boob|bust/i;
  const children = (/** @type {string} */ n) => geometry.bones.filter((b) => b.parent === n);
  let total = 0, curved = 0;
  const visit = (/** @type {any} */ bone, /** @type {boolean} */ bent) => {
    const t = bent || turned(bone.rotation);
    for (const cube of bone.cubes ?? []) {
      const volume = cube.size[0] * cube.size[1] * cube.size[2];
      total += volume;
      if (t || turned(cube.rotation) || Math.min(...cube.size) < 1.5) curved += volume;
    }
    for (const child of children(bone.name)) visit(child, t);
  };
  for (const bone of geometry.bones) if (CHEST.test(bone.name) && !CHEST.test(bone.parent ?? '')) visit(bone, false);
  return total ? (curved / total < 0.5 ? 'cube' : 'round') : undefined;
}

/**
 * Turns a fitted belly (fitBelly) into a round one: the mod's boxes make way for a stepped
 * half-ellipsoid shell of axis-aligned cubes (rows of height, steps of depth), each mapped onto the
 * skin texture (tools/lib/belly-skin.mjs) by its position so the gradient shades it round. The kick
 * bones stay inside, on the same texture. Axis-aligned cubes only, so nothing depends on the game's
 * rotation conventions.
 * @param {any} fitted a geometry file from fitBelly
 * @param {{ rows?: number, steps?: number, body?: Body }} [options] body: what it was fitted to (its top stays under her breasts)
 */
export function roundBelly(fitted, { rows = 8, steps = 7, body = /** @type {Body | undefined} */ (undefined) } = {}) {
  const doc = JSON.parse(JSON.stringify(fitted));
  const g = doc['minecraft:geometry'][0];
  const byName = new Map(g.bones.map((/** @type {any} */ b) => [b.name, b]));
  const belly = byName.get('belly');
  if (!belly) throw new Error(`${g.description.identifier}: no belly bone`);
  const children = (/** @type {string} */ n) => g.bones.filter((/** @type {any} */ b) => b.parent === n).map((/** @type {any} */ b) => b.name);
  const subtree = (/** @type {string} */ n) => [n, ...children(n).flatMap(subtree)];
  const names = subtree('belly');
  const isKick = (/** @type {string} */ n) => /kick/.test(n);
  const boxes = names.filter((n) => !isKick(n)).flatMap((n) => (byName.get(n)?.cubes ?? []).map((/** @type {any} */ cube) => ({ cube, bone: byName.get(n) })));
  if (!boxes.length) throw new Error(`${g.description.identifier}: the belly has no cubes`);
  const { lo, hi } = bounds(boxes);
  // never up to her chest: its top stays under her breasts (hanging lower instead), and no deeper
  // than about as tall as it is then (a round belly, not a drawer); the kicks inside it move with it
  const [bottom, top] = body ? underChest(body, lo[1], hi[1]) : [lo[1], hi[1]];
  if (bottom !== lo[1] || top !== hi[1]) {
    const tall0 = hi[1] - lo[1], tall = top - bottom, deep = hi[2] - lo[2];
    const f = tall / Math.max(1e-3, tall0);
    const fz = Math.min(1, (0.98 * (tall + 0.3 * Math.max(0, tall0 - tall))) / Math.max(1e-3, deep));
    const y = (/** @type {number} */ v) => bottom + (v - lo[1]) * f;
    const z = (/** @type {number} */ v) => hi[2] - (hi[2] - v) * fz;
    for (const name of names.filter(isKick)) {
      const bone = byName.get(name);
      if (bone.pivot) bone.pivot = [bone.pivot[0], round(y(bone.pivot[1])), round(z(bone.pivot[2]))];
      for (const cube of bone.cubes ?? []) {
        cube.origin = [cube.origin[0], round(y(cube.origin[1] + cube.size[1] / 2) - cube.size[1] / 2), round(z(cube.origin[2] + cube.size[2] / 2) - cube.size[2] / 2)];
        if (cube.pivot) cube.pivot = [cube.pivot[0], round(y(cube.pivot[1])), round(z(cube.pivot[2]))];
      }
    }
    lo[1] = bottom;
    hi[1] = top;
    lo[2] = z(lo[2]);
  }
  const rx = (hi[0] - lo[0]) / 2, ry = (hi[1] - lo[1]) / 2, cy = (lo[1] + hi[1]) / 2;
  const back = hi[2], rz = Math.max(0.5, back - lo[2]);
  /** @type {any[]} */
  const cubes = [];
  for (let i = 0; i < rows; i++) {
    const y0 = lo[1] + (i / rows) * 2 * ry, y1 = y0 + (2 * ry) / rows;
    const fy = ((y0 + y1) / 2 - cy) / ry;
    const row = Math.sqrt(Math.max(0, 1 - fy * fy));
    if (row < 0.12) continue;
    for (let k = 0; k < steps; k++) {
      // angle from the forward axis: thin slabs at the front cap, wider ones toward the sides
      const a0 = (k / steps) * (Math.PI / 2), a1 = ((k + 1) / steps) * (Math.PI / 2);
      const front = back - rz * row * Math.cos(a0);
      const rear = k === steps - 1 ? back + 0.5 : back - rz * row * Math.cos(a1) + 0.3;
      const half = rx * row * Math.sin(a1);
      if (half < 0.25) continue;
      const u0 = texel(-half / rx), u1 = texel(half / rx), v0 = texel(-(y1 - cy) / ry), v1 = texel(-(y0 - cy) / ry);
      const strip = { uv: [u0, v0], uv_size: [round(u1 - u0), round(Math.max(0.5, v1 - v0))] };
      cubes.push({
        origin: [round(-half), round(y0), round(front)],
        size: [round(2 * half), round(y1 - y0), round(rear - front)],
        inflate: 0.05,
        uv: {
          north: strip,
          south: strip,
          up: { uv: [u0, v0], uv_size: [round(u1 - u0), 1] },
          down: { uv: [u0, round(v1 - 1)], uv_size: [round(u1 - u0), 1] },
          east: { uv: [round(u1 - 1), v0], uv_size: [1, round(Math.max(0.5, v1 - v0))] },
          west: { uv: [u0, v0], uv_size: [1, round(Math.max(0.5, v1 - v0))] },
        },
      });
    }
  }
  belly.cubes = cubes;
  delete belly.rotation;
  // The mod's rotated side and bottom boxes go; the kick cubes stay inside and take the skin texture.
  g.bones = g.bones.filter((/** @type {any} */ b) => !names.includes(b.name) || b.name === 'belly' || isKick(b.name));
  const centre = { uv: [SKIN.size / 2 - 2, SKIN.size / 2 - 2], uv_size: [4, 4] };
  for (const name of names.filter(isKick)) {
    for (const cube of byName.get(name)?.cubes ?? []) cube.uv = { north: centre, south: centre, east: centre, west: centre, up: centre, down: centre };
  }
  g.description.texture_width = SKIN.size;
  g.description.texture_height = SKIN.size;
  return doc;
}

/**
 * A player body whose kicks are already drawn as a baby's shapes (tools/lib/kick-marks.mjs) with each
 * kick again the one cube it was drawn in (the shape's box, back to the cube's size), so a belly
 * fitted from it marks its kicks after its own kind of baby.
 * @param {{ bones: any[] }} g
 */
function unmarked(g) {
  const cubeOf = (/** @type {any[]} */ cubes) => {
    const lo = [0, 1, 2].map((k) => Math.min(...cubes.map((c) => c.origin[k])));
    const hi = [0, 1, 2].map((k) => Math.max(...cubes.map((c) => c.origin[k] + c.size[k])));
    // (the shape filled 0.8 of the cube's face: tools/lib/kick-marks.mjs)
    const side = Math.max(hi[0] - lo[0], hi[1] - lo[1]) / 0.8;
    const mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
    return { origin: [round(mid[0] - side / 2), round(mid[1] - side / 2), lo[2]], size: [round(side), round(side), round(hi[2] - lo[2])], uv: cubes[0].uv };
  };
  return { ...g, bones: g.bones.map((b) => (/^(front|left|right|top|bottom)_kick(_p\d+)?$/.test(b.name) && b.cubes?.length > 1 ? { ...b, cubes: [cubeOf(b.cubes)] } : b)) };
}

/**
 * The belly of one per-phase predefined player body fitted onto `body`, as a geometry file.
 * @param {any} playerBody a converted player_body_predefined_pN geometry file
 * @param {string} id the geometry identifier to give it
 * @param {Body} body
 */
export function fitBelly(playerBody, id, body) {
  const src = unmarked(playerBody['minecraft:geometry'][0]);
  const scale = PLAYER_BOX.map(([a, b], k) => (body.box[k][1] - body.box[k][0]) / (b - a));
  const mapPoint = (/** @type {number[]} */ p) => p.map((v, k) => body.box[k][0] + (v - PLAYER_BOX[k][0]) * scale[k]);
  /** The scale factor of each local axis of a bone turned by `rotations` (its own, then its parents'). */
  const axisFactors = (/** @type {number[][]} */ rotations) =>
    [0, 1, 2].map((axis) => {
      let v = [0, 0, 0];
      v[axis] = 1;
      for (const r of rotations) v = rotate(v, r);
      const dominant = v.map(Math.abs).indexOf(Math.max(...v.map(Math.abs)));
      return scale[dominant];
    });

  /** @type {any[]} */
  const bones = src.bones;
  const byName = new Map(bones.map((b) => [b.name, b]));
  /** @type {any[]} */
  const ordered = [];
  const visit = (/** @type {string} */ name) => {
    const bone = byName.get(name);
    if (!bone) return;
    ordered.push(bone);
    for (const child of bones.filter((b) => b.parent === name)) visit(child.name);
  };
  visit('belly');
  if (!ordered.length) throw new Error(`no belly bone in ${src.description.identifier}`);
  /** @type {Map<string, { pivot: number[], rotations: number[][] }>} */
  const placed = new Map();
  const out = [];
  for (const bone of ordered) {
    const parent = bone.name === 'belly' ? undefined : placed.get(bone.parent);
    const parentBone = bone.name === 'belly' ? undefined : byName.get(bone.parent);
    const rotations = [bone.rotation ?? [0, 0, 0], ...(parent?.rotations ?? [])];
    const pivot = parent && parentBone
      ? parent.pivot.map((v, k) => v + (bone.pivot[k] - parentBone.pivot[k]) * axisFactors(parent.rotations)[k])
      : mapPoint(bone.pivot);
    placed.set(bone.name, { pivot, rotations });
    const f = axisFactors(rotations);
    const cubes = (bone.cubes ?? []).map((/** @type {any} */ cube) => {
      const rel = cube.origin.map((/** @type {number} */ o, /** @type {number} */ k) => o - bone.pivot[k]);
      /** @type {any} */
      const copy = {
        ...cube,
        origin: rel.map((/** @type {number} */ r, /** @type {number} */ k) => round(pivot[k] + r * f[k])),
        size: cube.size.map((/** @type {number} */ s, /** @type {number} */ k) => round(s * f[k])),
      };
      if (cube.inflate !== undefined) copy.inflate = round(cube.inflate * Math.min(...f));
      if (Array.isArray(cube.uv)) copy.uv = faceUvs(cube.uv, cube.size);
      return copy;
    });
    out.push({ ...bone, parent: bone.name === 'belly' ? 'hip' : bone.parent, pivot: pivot.map(round), cubes });
  }
  return {
    format_version: '1.12.0',
    'minecraft:geometry': [
      {
        description: {
          identifier: id,
          texture_width: src.description.texture_width,
          texture_height: src.description.texture_height,
          visible_bounds_width: 3,
          visible_bounds_height: 3,
          visible_bounds_offset: [0, 1.5, 0],
        },
        bones: [...body.chain.map((b) => ({ ...b, pivot: [...b.pivot], ...(b.rotation ? { rotation: [...b.rotation] } : {}) })), ...out],
      },
    ],
  };
}

// ---- the smooth shell -----------------------------------------------------------------------------

// A kick on the smooth shell is a patch of the skin itself bulging out, not a block pushing through
// it: tiles shaped and shaded like the shell around the spot rest just under it, the middle ones
// shallow and the rim ones deeper, so when the kick pushes them all out together the middle rises
// most and the rim barely clears the skin - a round bump that follows the belly's curve.
/** How far under the skin the middle of a kick patch rests. */
export const KICK_REST = 0.25;
/** How much deeper the patch's rim rests than its middle. */
const KICK_RIM = 0.7;
/**
 * Where each kick shows on a smooth belly: [height as a share of the belly from the bottom, angle
 * round it in radians, 0 straight ahead and positive toward her left]. Spread over the front and the
 * sides, clear of the navel (straight ahead just below the middle).
 */
export const SHELL_KICK_SPOTS = /** @type {Record<string, [number, number]>} */ ({
  front_kick: [0.58, 0.32],
  top_kick: [0.76, -0.22],
  bottom_kick: [0.27, -0.3],
  left_kick: [0.46, 0.92],
  right_kick: [0.42, -0.95],
});
/** The terraces of a kick patch: [reach as a share of its radius, depth as a share of KICK_RIM]. */
const TERRACES = [[1, 0.5], [0.6, 0]];
/** Tile thickness: enough that no gap opens under a tile at the strongest kick's peak. */
const KICK_THICK = 1.8;
/** How much a skin-patch kick swells as it pushes, next to the mod's cubes (v.kick_grow of the kick pulses). */
export const SHELL_KICK_GROW = 0.35;
/** Where the belly is fullest, as a fraction of its height from the bottom: below the navel. */
const FULLEST = 0.45;

/** The radius of the belly's horizontal section at height fraction t (0 bottom .. 1 top), as a fraction of its widest. */
function profile(/** @type {number} */ t) {
  const u = (t - FULLEST) / (t < FULLEST ? FULLEST : 1 - FULLEST);
  return Math.pow(Math.max(0, 1 - u * u), 0.62);
}

export const anglesForNormal = anglesForFront;

/** A smooth minimum of two non-negative values (about the smaller one, a little under both where they meet). */
const softMin = (/** @type {number} */ a, /** @type {number} */ b) => (a <= 0 || b <= 0 ? Math.max(0, Math.min(a, b)) : (a * b) / Math.pow(a ** 4 + b ** 4, 0.25));

/**
 * How far a belly stands out of her torso's front at each size, as a share of her torso's width: the
 * proportions of the round bellies as they first were (a full-term belly stands out a little more
 * than her torso is wide; the first two sizes stay inside her). The box bellies (proportionBelly) and
 * the goblins' bellies are brought to the same.
 */
export const BELLY_REACH = [0, 0, 0.08, 0.3, 0.62, 0.84, 1.0, 1.1, 1.2, 1.3];

/**
 * A round belly's size at each phase on her, as the mod's pregnant bodies first fitted onto her: its
 * half-width as a share of her torso's; how far its bottom hangs below her waist box's bottom and how
 * far its top stays under the box's top, as shares of the box's height.
 */
const SMOOTH_SIZE = {
  wide: [0.92, 0.95, 1.0, 1.1, 1.15, 1.15, 1.15, 1.15, 1.15, 1.15],
  drop: [-0.02, -0.02, -0.03, -0.03, 0.06, 0.1, 0.1, 0.1, 0.1, 0.1],
  top: [0.33, 0.3, 0.3, 0.3, 0.22, 0.18, 0.15, 0.15, 0.15, 0.15],
};

/**
 * Turns a fitted belly (fitBelly) into a smooth one: the mod's boxes make way for a shell of thin
 * slabs, each turned to lie tangent to a pregnant profile (an ellipsoid-like surface fullest below
 * the navel, as wide as a bit more than her torso, as deep as the mod's belly of that size would be
 * on her), each slab's outer face mapped onto the skin texture (tools/lib/belly-skin.mjs) by its
 * position so the gradient shades the whole thing round. Each kick bone becomes a patch of that skin
 * resting just under it on a mount turned to the local normal, so a kick bulges the skin straight
 * out wherever it is.
 * @param {any} fitted a geometry file from fitBelly
 * @param {Body} body the waist box the belly was fitted to
 * @param {{ rows?: number, steps?: number, phase?: number, belowChest?: boolean }} [options] phase: her belly's size (else read from the geometry's id, ..._pN); belowChest: false lets its top reach up as it always did (the Jenny Mod girls)
 */
export function smoothBelly(fitted, body, { rows = 16, steps = 12, phase = /** @type {number | undefined} */ (undefined), belowChest = true } = {}) {
  const doc = JSON.parse(JSON.stringify(fitted));
  const g = doc['minecraft:geometry'][0];
  const byName = new Map(g.bones.map((/** @type {any} */ b) => [b.name, b]));
  const belly = byName.get('belly');
  if (!belly) throw new Error(`${g.description.identifier}: no belly bone`);
  const children = (/** @type {string} */ n) => g.bones.filter((/** @type {any} */ b) => b.parent === n).map((/** @type {any} */ b) => b.name);
  const subtree = (/** @type {string} */ n) => [n, ...children(n).flatMap(subtree)];
  const names = subtree('belly');
  const isKick = (/** @type {string} */ n) => /kick$/.test(n);
  const boxes = names.filter((n) => !isKick(n) && !/_mount$/.test(n)).flatMap((n) => (byName.get(n)?.cubes ?? []).map((/** @type {any} */ cube) => ({ cube, bone: byName.get(n) })));
  if (!boxes.length) throw new Error(`${g.description.identifier}: the belly has no cubes`);
  const { lo, hi } = bounds(boxes);
  const [bx, by, bz] = body.box;
  const torsoHalf = bx[1], boxHeight = by[1] - by[0], torsoDepth = bz[1] - bz[0];
  const sx = (bx[1] - bx[0]) / (PLAYER_BOX[0][1] - PLAYER_BOX[0][0]);
  const sz = torsoDepth / (PLAYER_BOX[2][1] - PLAYER_BOX[2][0]);
  // Width: the fitted belly's, but never much more than her torso; height: from just under the
  // waist bottom to where the fitted belly ends under her chest.
  const size = phase ?? Number(/_p(\d)$/.exec(g.description.identifier)?.[1]);
  const known = Number.isInteger(size) && size >= 0 && size < BELLY_REACH.length;
  const W = known ? torsoHalf * SMOOTH_SIZE.wide[size] : Math.min((hi[0] - lo[0]) / 2, torsoHalf * 1.15);
  let y0 = known ? by[0] - SMOOTH_SIZE.drop[size] * boxHeight : Math.max(lo[1], by[0] - 0.1 * boxHeight);
  let y1 = known ? by[1] - SMOOTH_SIZE.top[size] * boxHeight : Math.max(y0 + 2, Math.min(hi[1], by[1] - 0.15 * boxHeight));
  const zBack = bz[0] + torsoDepth * 0.45;
  // The mod's depth on her, eased toward (never past) her belly's height (only when her size is not known).
  const reach = Math.max(0.35, (hi[2] - lo[2]) * (sx / sz) * 0.85 - (zBack - hi[2]) * 0.5);
  const modDepth = Math.max(0.35, 0.98 * (y1 - y0) * Math.tanh((1.1 * reach) / (y1 - y0)));
  // Fitted into her body (body.outline, measureOutline): the belly is only ever her front bulging
  // out. Its edge runs inside her, a little behind her front and within her sides at every height,
  // so nothing of it shows from behind or past her flanks, and it is only as tall as her middle is
  // (not down between her legs). Her outline is smoothed so the edge never leaves her: her
  // half-width eroded then averaged (never wider than she is anywhere near), her front averaged,
  // the edge's depth her front dilated then averaged (never in front of her anywhere near).
  const outline = body.outline;
  const MIN_HALF = 1;
  /** @type {(y: number) => { half: number, front: number, rim: number, back: number }} */
  let her = () => ({ half: torsoHalf, front: bz[0], rim: zBack, back: bz[1] });
  let solid = -Infinity;
  if (outline && outline.half.length) {
    const n = outline.half.length, step = outline.step;
    const index = (/** @type {number} */ y) => Math.max(0, Math.min(n - 1, Math.floor((y - outline.y0) / step)));
    // where her middle is solid around the belly's own middle
    let mid = index((y0 + y1) / 2);
    if (outline.half[mid] < MIN_HALF) {
      for (let d = 1; d < n; d++) {
        if (outline.half[mid - d] >= MIN_HALF) { mid -= d; break; }
        if (outline.half[mid + d] >= MIN_HALF) { mid += d; break; }
      }
    }
    let a = mid, b = mid;
    while (a > 0 && outline.half[a - 1] >= MIN_HALF && outline.front[a - 1] !== undefined) a--;
    while (b < n - 1 && outline.half[b + 1] >= MIN_HALF && outline.front[b + 1] !== undefined) b++;
    const bottom = outline.y0 + a * step, top = outline.y0 + (b + 1) * step;
    solid = bottom;
    if (top - bottom >= 2) {
      y0 = Math.max(y0, bottom);
      y1 = Math.min(Math.max(y1, y0 + 2), top);
      if (y1 - y0 < 2) y0 = Math.max(bottom, y1 - 2);
    }
    const K = Math.max(1, Math.round(0.75 / step));
    const at = (/** @type {(number | undefined)[]} */ list, /** @type {number} */ i) => {
      const j = Math.max(0, Math.min(n - 1, i));
      if (list[j] !== undefined) return /** @type {number} */ (list[j]);
      for (let d = 1; d < n; d++) {
        if (list[j - d] !== undefined) return /** @type {number} */ (list[j - d]);
        if (list[j + d] !== undefined) return /** @type {number} */ (list[j + d]);
      }
      return bz[0];
    };
    const halfAt = (/** @type {number} */ i) => (i < 0 || i >= n ? 0 : outline.half[i]);
    const window = (/** @type {number} */ i, /** @type {(j: number) => number} */ f, /** @type {(a: number, b: number) => number} */ pick) => {
      let v = f(i - K);
      for (let d = -K + 1; d <= K; d++) v = pick(v, f(i + d));
      return v;
    };
    const average = (/** @type {number} */ i, /** @type {(j: number) => number} */ f) => {
      let sum = 0;
      for (let d = -K; d <= K; d++) sum += f(i + d);
      return sum / (2 * K + 1);
    };
    const halfS = Array.from({ length: n }, (_, i) => average(i, (j) => window(j, halfAt, Math.min)));
    const frontS = Array.from({ length: n }, (_, i) => average(i, (j) => at(outline.front, j)));
    const rimS = Array.from({ length: n }, (_, i) => {
      const deepest = average(i, (j) => window(j, (k) => at(outline.front, k), Math.max));
      const back = at(outline.back, i);
      return Math.min(deepest + Math.min(0.6, 0.35 * Math.max(0, back - deepest)), Math.max(deepest + 0.1, back - 0.3));
    });
    const lerp = (/** @type {number[]} */ list, /** @type {number} */ y) => {
      const f = (y - outline.y0) / step - 0.5;
      const i = Math.max(0, Math.min(n - 1, Math.floor(f))), j = Math.min(n - 1, i + 1), w = Math.max(0, Math.min(1, f - i));
      return list[i] + (list[j] - list[i]) * w;
    };
    const backS = Array.from({ length: n }, (_, i) => average(i, (j) => at(outline.back, j)));
    her = (y) => ({ half: lerp(halfS, y), front: lerp(frontS, y), rim: lerp(rimS, y), back: lerp(backS, y) });
  }
  // never up to her chest: its top stays under her breasts (hanging lower instead, and standing out
  // a little further than its height alone would let it)
  const tall = y1 - y0;
  if (belowChest) [y0, y1] = underChest(body, y0, y1, solid);
  const H = y1 - y0;
  // In her proportions: how far the belly stands out of her front is a share of her torso's width
  // for the size (BELLY_REACH), kept round: never much deeper than it is tall.
  const d0 = zBack - bz[0];
  const Pmax = known ? (BELLY_REACH[size] > 0 ? BELLY_REACH[size] * 2 * torsoHalf : -0.3) : modDepth - d0;
  const D = Math.max(0.2, softMin(d0 + Pmax, 0.98 * (H + 0.3 * Math.max(0, tall - H))));
  // The round belly of old (an ellipsoid fullest below her navel, as wide as a bit more than her
  // torso), fitted into her: its widest plane is inside her, and where she is narrower than it (a
  // waist) its sides curve in to her as they reach her front, so behind her front it is never wider
  // than she is. Nothing of it shows behind her, beside her or through her back; out in front it is
  // as full as it ever was.
  const MARGIN = 0.45, TUCK = 1.4;
  const smax = (/** @type {number} */ x, /** @type {number} */ k) => (x + Math.sqrt(x * x + k * k)) / 2;
  /** Her middle at a height: the round belly's widest plane, inside her (behind her front, before her back). */
  const centre = (/** @type {{ rim: number, back: number }} */ h) => Math.min(Math.max(zBack, h.rim), Math.max(h.rim, h.back - 0.3));
  /** A point of the surface at height fraction t and angle phi (0 = straight ahead, +/- pi/2 = its edge, inside her). */
  const point = (/** @type {number} */ t, /** @type {number} */ phi) => {
    const r = profile(t), y = y0 + t * H, h = her(y);
    const z = centre(h) - D * r * Math.cos(phi);
    const x = W * r * Math.sin(phi);
    const limit = Math.max(0.2, h.half - MARGIN) + TUCK * (smax(h.front - z, 0.5) - 0.25);
    return [Math.sign(x) * softMin(Math.abs(x), Math.max(0.05, limit)), y, z];
  };
  const rimAt = (/** @type {number} */ t) => point(t, Math.PI / 2)[2];
  const normal = (/** @type {number} */ t, /** @type {number} */ phi) => {
    const e = 1e-3;
    const a = point(t, phi + e).map((v, k) => v - point(t, phi - e)[k]);
    const b = point(Math.min(1, t + e), phi).map((v, k) => v - point(Math.max(0, t - e), phi)[k]);
    let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const len = Math.hypot(...n) || 1;
    n = n.map((v) => v / len);
    // outward: away from the belly's axis (which runs up its edge, inside her)
    const out = [point(t, phi)[0], 0, point(t, phi)[2] - rimAt(t)];
    if (n[0] * out[0] + n[2] * out[2] < 0) n = n.map((v) => -v);
    return n;
  };
  const dist = (/** @type {number[]} */ a, /** @type {number[]} */ b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const R = SKIN.radius, C = SKIN.size / 2;
  /**
   * The texture rectangle a patch of the shell shows: the part of the gradient between its own
   * angles (left to right) and heights (bottom to top), kept inside the texture.
   */
  const clampU = (/** @type {number} */ u) => Math.max(0, Math.min(SKIN.size, u));
  const patchUv = (/** @type {number} */ ta, /** @type {number} */ tb, /** @type {number} */ pa, /** @type {number} */ pb) => {
    let u0 = clampU(C + Math.sin(pa) * R), u1 = clampU(C + Math.sin(pb) * R);
    let v0 = clampU(C - (2 * tb - 1) * R), v1 = clampU(C - (2 * ta - 1) * R);
    if (u1 - u0 < 0.5) [u0, u1] = [Math.min(u0, SKIN.size - 0.5), Math.min(u0, SKIN.size - 0.5) + 0.5];
    if (v1 - v0 < 0.5) [v0, v1] = [Math.min(v0, SKIN.size - 0.5), Math.min(v0, SKIN.size - 0.5) + 0.5];
    const face = { uv: [round(u0), round(v0)], uv_size: [round(u1 - u0), round(v1 - v0)] };
    const um = round(Math.min(SKIN.size - 1, (u0 + u1) / 2)), vm = round(Math.min(SKIN.size - 1, (v0 + v1) / 2));
    const strip = { uv: [um, round(v0)], uv_size: [1, round(v1 - v0)] };
    const flat = { uv: [round(u0), vm], uv_size: [round(u1 - u0), 1] };
    return { north: face, south: face, east: strip, west: strip, up: flat, down: flat };
  };
  const THICK = 0.6, OVERLAP = 1.12;
  /** @type {any[]} */
  const cubes = [];
  const T0 = 0.035, T1 = 0.965;
  // The shell wraps from side to side and ends on the plane inside the torso, where the torso hides its rim.
  const PHI = Math.PI / 2;
  for (let i = 0; i < rows; i++) {
    const ta = T0 + ((T1 - T0) * i) / rows, tb = T0 + ((T1 - T0) * (i + 1)) / rows, tc = (ta + tb) / 2;
    for (let j = 0; j < steps; j++) {
      const pa = -PHI + (2 * PHI * j) / steps, pb = -PHI + (2 * PHI * (j + 1)) / steps, pc = (pa + pb) / 2;
      const centre = point(tc, pc);
      const n = normal(tc, pc);
      const a = dist(point(tc, pa), point(tc, pb)) * OVERLAP;
      const b = dist(point(ta, pc), point(tb, pc)) * OVERLAP;
      if (a < 0.15 || b < 0.15) continue;
      // the slab sits a little inside the surface, its outer face just proud of it
      const pivot = centre.map((v, k) => v - n[k] * 0.2);
      cubes.push({
        origin: [round(pivot[0] - a / 2), round(pivot[1] - b / 2), round(pivot[2] - THICK / 2)],
        size: [round(a), round(b), THICK],
        pivot: pivot.map(round),
        rotation: anglesForNormal(n),
        uv: patchUv(ta, tb, pa, pb),
      });
    }
  }
  // The underside: a flat cap closing the bottom.
  {
    const front = point(T0, 0)[2], rim = rimAt(T0);
    const a = 2 * Math.max(...[0.4, 0.8, 1.2, 1.57].map((p) => point(T0, p)[0])) * 1.02, b = Math.max(0.3, (rim - front) * 1.05);
    cubes.push({ origin: [round(-a / 2), round(y0), round(rim - b)], size: [round(a), 0.5, round(b)], uv: patchUv(0, 0.06, -0.4, 0.4) });
  }
  belly.cubes = cubes;
  delete belly.rotation;
  // The kicks: patches of the skin on mounts turned to the local normal (so a kick's push, along the
  // mount's -z, goes straight out of the skin), drawn by a child bone that turns them back, so each
  // tile keeps its place and slant on the shell.
  const kickBones = names.filter(isKick);
  /** @type {any[]} */
  const mounts = [];
  /** @type {any[]} */
  const skins = [];
  const speed = (/** @type {number} */ t, /** @type {number} */ phi, /** @type {'t' | 'phi'} */ along) => {
    const e = 1e-3;
    const [a, b] = along === 't' ? [point(Math.min(1, t + e), phi), point(Math.max(0, t - e), phi)] : [point(t, phi + e), point(t, phi - e)];
    return Math.max(1e-3, dist(a, b) / (2 * e));
  };
  for (const name of kickBones) {
    const bone = byName.get(name);
    const cube = bone?.cubes?.[0];
    if (!bone || !cube) continue;
    // her own spot on the round belly (the mod's kick cubes huddle low in its box belly)
    const [t, phi] = SHELL_KICK_SPOTS[name] ?? [0.5, 0];
    const surface = point(t, phi);
    const n = normal(t, phi);
    // the bump's radius: about a seventh of the belly's smaller extent, within reason
    const radius = Math.max(0.85, Math.min(1.45, 0.15 * Math.min(2 * W, H, 2.4 * D)));
    const step = radius / 3.5;
    const dt = step / speed(t, phi, 't'), dphi = step / speed(t, phi, 'phi');
    /** @type {any[]} */
    const tiles = [];
    // Three terraces, each a continuous piece of the skin at its own depth: the widest deepest, the
    // smallest shallowest, so a push raises a round bump stepped only at two soft rims.
    for (const [reach, depth] of TERRACES) {
      for (let i = -4; i <= 4; i++) {
        for (let j = -4; j <= 4; j++) {
          if (Math.hypot(i, j) * step > reach * radius + 1e-6) continue;
          const ti = Math.max(0.04, Math.min(0.96, t + i * dt)), pi = Math.max(-1.45, Math.min(1.45, phi + j * dphi));
          const p = point(ti, pi);
          const ni = normal(ti, pi);
          const inset = KICK_REST + KICK_RIM * depth;
          // the tile's outer face rests `inset` under the shell's outer face (which stands 0.1 proud of the surface)
          const centre = p.map((v, k) => v + ni[k] * (0.1 - inset - KICK_THICK / 2));
          const side = step * 1.2;
          tiles.push({
            origin: [round(centre[0] - side / 2), round(centre[1] - side / 2), round(centre[2] - KICK_THICK / 2)],
            size: [round(side), round(side), KICK_THICK],
            pivot: centre.map(round),
            rotation: anglesForNormal(ni),
            uv: patchUv(ti - dt * 0.6, ti + dt * 0.6, pi - dphi * 0.6, pi + dphi * 0.6),
          });
        }
      }
    }
    const turn = anglesForNormal(n);
    const back = eulerFromMat(transposed(matFromEuler(turn))).map(round);
    mounts.push({ name: `${name}_mount`, parent: 'belly', pivot: surface.map(round), rotation: turn });
    bone.parent = `${name}_mount`;
    bone.pivot = surface.map(round);
    delete bone.rotation;
    delete bone.cubes;
    skins.push({ name: `${name}_skin`, parent: name, pivot: surface.map(round), rotation: back, cubes: tiles });
  }
  // The mod's rotated side and bottom boxes go; the kicks stay on their mounts.
  g.bones = [...g.bones.filter((/** @type {any} */ b) => !names.includes(b.name) || b.name === 'belly'), ...mounts, ...kickBones.map((n) => byName.get(n)).filter(Boolean), ...skins];
  g.description.texture_width = SKIN.size;
  g.description.texture_height = SKIN.size;
  return doc;
}

/** How big her baby is next to her (her waist width; the mod's fetus is for a player-sized body). */
export const babyScale = (/** @type {Body} */ body) => Math.max(0.6, Math.min(1.1, (body.box[0][1] - body.box[0][0]) / 6.5));

/**
 * Adds the crowning to a belly geometry (tools/lib/crowning.mjs): a small baby in her skin tone (the
 * middle of the belly texture), or an egg for an egg-laying girl (the corner of the texture), under
 * her hip at her birth opening, head first. The crowning animation shows it only during the birth
 * and slides it out with her pushes.
 * @param {any} doc a belly geometry file from smoothBelly
 * @param {Body} body the waist box the belly was fitted to (and her opening)
 * @param {{ egg?: boolean, mount?: number[] }} [options] an egg instead of a baby; the mount's rotation (the way out)
 */
export function addNewborn(doc, body, { egg = false, mount = /** @type {number[] | undefined} */ (undefined) } = {}) {
  const g = doc['minecraft:geometry'][0];
  if (g.bones.some((/** @type {any} */ b) => b.name === 'crowning')) return doc;
  const c = SKIN.size / 2;
  const baby = egg ? simpleEgg({ uv: EGG_PATCH.uv, uv_size: EGG_PATCH.size }) : simpleBaby({ uv: [c - 4, c - 4], uv_size: [8, 8] });
  const built = crowningGeometry({ id: g.description.identifier, chain: [{ name: 'hip', pivot: [0, 0, 0] }], opening: body.opening, mount, baby })['minecraft:geometry'][0];
  g.bones.push(...built.bones.filter((/** @type {any} */ b) => b.name !== 'hip'));
  return doc;
}

/**
 * The mod's own belly of one size (our mobs' and the player's per-size bodies, and so every belly
 * fitted from them), brought to her body's proportions: no wider than her torso, standing out of
 * her front by her size's share of her torso's width (BELLY_REACH, a little at the first sizes),
 * from her hips to under her chest instead of hanging to her knees. The belly's cubes are scaled
 * (their box UV turned into per-face UV first, so they keep their texels); its kicks, its baby and
 * any other little parts keep their size and move with the surface. Changes `doc` in place.
 * @param {any} doc a geometry file whose geometry has a `belly` bone
 * @param {number} phase her belly's size, 0..9
 * @returns {boolean} whether there was a belly to fit
 * @param {{ underBreasts?: boolean }} [options] underBreasts: false lets its top reach up as before (the
 * bodies the Jenny Mod girls' bellies are fitted from)
 */
export function proportionBelly(doc, phase, { underBreasts = true } = {}) {
  const g = doc['minecraft:geometry']?.[0];
  const bones = /** @type {any[]} */ (g?.bones ?? []);
  if (!bones.some((b) => b.name === 'belly')) return false;
  const names = new Set(['belly']);
  for (let grew = true; grew;) {
    grew = false;
    for (const b of bones) if (b.parent && names.has(b.parent) && !names.has(b.name)) { names.add(b.name); grew = true; }
  }
  const small = (/** @type {string} */ n) => /kick|crown|fetus|baby|navel|egg/i.test(n);
  const box = (/** @type {(b: any) => boolean} */ keep) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const b of bones) if (keep(b)) for (const c of b.cubes ?? []) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], c.origin[k]); hi[k] = Math.max(hi[k], c.origin[k] + c.size[k]); }
    return lo[0] === Infinity ? undefined : { lo, hi };
  };
  const belly = box((b) => names.has(b.name) && !small(b.name));
  if (!belly) return false;
  // her torso: the body bone's own cubes (a player's 8 x 12 x 4 when she has none of her own)
  const own = box((b) => b.name === 'body');
  const torso = own && own.hi[0] - own.lo[0] >= 4 ? own : { lo: [-4, 12, -2], hi: [4, 24, 2] };
  const width = torso.hi[0] - torso.lo[0], front = torso.lo[2], back = torso.hi[2];
  // within her sides (a little inside them), so nothing of it shows from behind
  const fx = Math.min(1, (width - 0.3) / Math.max(1e-3, belly.hi[0] - belly.lo[0]));
  const reach = Math.max(BELLY_REACH[phase] ?? 0.55, 0.06) * width;
  const out = front - belly.lo[2];
  const fz = out > reach ? reach / out : 1;
  // what of it is behind her front stays well inside her (the mod's sides reach back past her back)
  const inside = front + 0.6 * (back - front);
  const fb = belly.hi[2] > inside ? (inside - front) / Math.max(1e-3, belly.hi[2] - front) : 1;
  // from under her chest where the mod has it, hanging down at most a little below her waist
  const tall = belly.hi[1] - belly.lo[1], room = torso.hi[1] - torso.lo[1];
  const chest = underBreasts ? chestBottom(g) : undefined;
  const top = Math.min(belly.hi[1], torso.hi[1] - 1, chest === undefined ? Infinity : chest - CHEST_GAP);
  const fy = Math.min(1, (top - (torso.lo[1] - 0.15 * room)) / Math.max(1e-3, tall));
  if (fx === 1 && fz === 1 && fb === 1 && fy === 1 && top === belly.hi[1]) return true;
  const map = (/** @type {number[]} */ p) => [p[0] * fx, top - (belly.hi[1] - p[1]) * fy, p[2] < front ? front + (p[2] - front) * fz : front + (p[2] - front) * fb];
  for (const b of bones) {
    if (!names.has(b.name)) continue;
    if (b.pivot) b.pivot = map(b.pivot).map(round);
    for (const cube of b.cubes ?? []) {
      const lo = cube.origin, hi = cube.origin.map((/** @type {number} */ o, /** @type {number} */ k) => o + cube.size[k]);
      // (the kicks' limbs, inside her belly, shrink with it; a baby or an egg keeps its size)
      if (small(b.name) && !/kick/i.test(b.name)) {
        const mid = lo.map((/** @type {number} */ v, /** @type {number} */ k) => (v + hi[k]) / 2);
        const moved = map(mid).map((v, k) => v - mid[k]);
        cube.origin = lo.map((/** @type {number} */ v, /** @type {number} */ k) => round(v + moved[k]));
      } else {
        if (Array.isArray(cube.uv)) { cube.uv = facesOf(cube, !!b.mirror); delete cube.mirror; }
        const a = map(lo), z = map(hi);
        cube.origin = a.map(round);
        cube.size = z.map((v, k) => round(Math.max(0.01, v - a[k])));
      }
      if (cube.pivot) cube.pivot = map(cube.pivot).map(round);
    }
  }
  // the kicks' limbs rest a little behind her belly's skin (room to kick out to it, the navel opening
  // in front of them), still inside her
  const skin = box((b) => names.has(b.name) && !small(b.name));
  for (const b of bones) {
    if (!skin || !names.has(b.name) || !/kick/i.test(b.name) || (b.parent && /kick/i.test(b.parent))) continue;
    const limb = [b, ...bones.filter((x) => x !== b && /kick/i.test(x.name) && names.has(x.name) && x.parent === b.name)];
    const cubes = limb.flatMap((x) => x.cubes ?? []);
    if (!cubes.length) continue;
    const near = Math.min(...cubes.map((c) => c.origin[2])), deep = Math.max(...cubes.map((c) => c.origin[2] + c.size[2]));
    const shift = Math.min(skin.lo[2] + LIMB_REST - near, back - 0.3 - deep);
    if (shift <= 0) continue;
    for (const x of limb) {
      if (x.pivot) x.pivot[2] = round(x.pivot[2] + shift);
      for (const c of x.cubes ?? []) {
        c.origin[2] = round(c.origin[2] + shift);
        if (c.pivot) c.pivot[2] = round(c.pivot[2] + shift);
      }
    }
  }
  return true;
}

/** How far behind her belly's skin the kicks' limbs rest in a proportioned belly (proportionBelly). */
const LIMB_REST = 1.3;
