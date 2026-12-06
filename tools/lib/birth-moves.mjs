// The babies' movements in labor, each kind its own (animation.minepreggo.birth_moves.<kind>): while
// she is in labor (the pre-birth and the birth) her babies stop their everyday kicks and move as what
// they are, pressing out the shapes of tools/lib/kick-marks.mjs:
//   baby      turns head-down: its crown presses low and steady, rising with each push, its feet push
//             off the top, its hands slide down her sides
//   zombie    gropes slowly, hands dragging across, with sudden twitches
//   creeper   swells all over together, faster and fuller, trembling at the top, as if about to blow
//   slime     bounces, squashing and stretching like a slime
//   ender     teleports: pops out at one spot after another, never the same place twice
//   skeleton  rattles in bursts of quick little knocks
//   goblin    scrabbles, claws scratching down her sides
//   bunny     thumps, twice and hard, as a rabbit does
//   spider    skitters around her belly, one quick poke after another
//   piglet    roots, its snout pushing and wiggling, its hooves trotting
//   frog      hops from spot to spot across her belly
//   puppy     digs with its paws and nuzzles with its head
//   kitten    kneads, left and right in turn, and stretches long
//   lamb      butts with its head (and backs off), kicks with both hooves at once
//   dragon    coils, a bulge rolling round her belly and turning as it goes
//   chick     pecks in quick bursts and scratches with its feet
//   foal      gallops: its hooves drum in quick pairs, and it bucks against her sides
// Expression-only, like the kick pulses (tools/lib/belly-render.mjs): each crosses the kick's measured
// room to the skin (v.k_<bone>_z) and rises at most its bulge beyond it; slides stay within the room
// the kick has sideways.
import { KINDS } from './kick-marks.mjs';

const MOD = 'minepreggo';
/** Molang: she is in labor (the pre-birth or the birth). */
export const LABOR = "(v.pose == 'prebirth' || v.pose == 'birth')";
/** Molang: she is not in labor. */
export const NOT_LABOR = "(v.pose != 'prebirth' && v.pose != 'birth')";
/**
 * A kind's labor movements; for a navel birth (the belly_navel controller, the player's choice) the
 * front kick is the navel's, held out where her babies come (animation.minepreggo.navel_prebirth and
 * navel_birth), so that variant leaves it be.
 */
export const birthMovesId = (/** @type {string} */ kind, navel = false) => `animation.${MOD}.birth_moves.${KINDS[kind] ? kind : 'baby'}${navel ? '_navel' : ''}`;

const BONES = /** @type {const} */ (['front', 'left', 'right', 'top', 'bottom']);
const n = (/** @type {number} */ v) => v.toFixed(1);
const T = 'q.life_time';
const pulse = (/** @type {number} */ f, /** @type {number} */ phase, /** @type {number} */ sharp) => `math.pow(math.max(0.0, math.sin(${T} * ${n(f)} + ${n(phase)})), ${n(sharp)})`;
const saw = (/** @type {number} */ rate, /** @type {number} */ offset) => `math.mod(${T} * ${rate.toFixed(2)} + ${offset.toFixed(2)}, 1.0)`;

/**
 * One kick's movement: how far out (0..1 of its travel, below 0 a little back in), and its slide,
 * swell and turn.
 * @typedef {{ out: string, x?: string, y?: string, grow?: string, turn?: string }} Move
 * @typedef {(where: typeof BONES[number], i: number, side: string, rise: string) => Move} Mover
 */

/** @type {Record<string, Mover>} */
const MOVERS = {
  baby: (where, i, side, rise) => {
    if (where === 'bottom') return { out: `0.55 + 0.45 * ${pulse(40, 0, 2)}`, y: `-${rise} * 0.5 * ${pulse(40, 0, 2)}` };
    if (where === 'top') return { out: pulse(150, 0, 8) };
    if (where === 'front') return { out: `0.7 * ${pulse(60, 90, 2)}` };
    return { out: `0.6 * ${pulse(70, 30 + i * 180, 3)}`, y: `-${rise} * (${saw(0.25, i * 0.5)} * 2.0 - 1.0)` };
  },
  zombie: (where, i, side) => {
    if (where === 'bottom') return { out: pulse(30, 0, 4) };
    if (where === 'top') return { out: `0.5 * ${pulse(50, 200, 3)}` };
    return { out: `0.55 * ${pulse(35, i * 80, 2)} + 0.45 * ${pulse(23, i * 130, 60)}`, x: `${side} * math.sin(${T} * 25.0 + ${n(i * 90)})` };
  },
  creeper: (_where, i) => {
    const s = `math.pow(math.mod(${T} / 3.0, 1.0), 2.0)`;
    return { out: s, x: `0.15 * ${s} * math.sin(${T} * 2200.0 + ${n(i * 60)})`, grow: `0.35 * ${s}` };
  },
  slime: (_where, i) => {
    const hop = `math.pow(math.abs(math.sin(${T} * 120.0 + ${n(i * 25)})), 0.6)`;
    return { out: hop, grow: `0.25 * (1.0 - ${hop})` };
  },
  ender: (_where, i, side, rise) => {
    const blink = `math.floor(${T} * 1.5)`;
    return { out: `(math.mod(${blink}, 5) == ${i})`, x: `${side} * math.sin(${blink} * 137.0)`, y: `${rise} * math.cos(${blink} * 211.0)` };
  },
  skeleton: (_where, i, side) => {
    const burst = pulse(45, i * 72, 4);
    return { out: `${burst} * (0.65 + 0.35 * math.sin(${T} * 2000.0 + ${n(i * 90)}))`, x: `0.25 * ${side} * math.sin(${T} * 1700.0 + ${n(i * 50)}) * ${burst}` };
  },
  goblin: (where, i, _side, rise) => {
    if (where === 'bottom' || where === 'front') return { out: pulse(60, i * 90, 3) };
    const bout = pulse(28, i * 72, 1);
    return { out: `${bout} * (0.7 + 0.3 * ${pulse(300, i * 50, 4)})`, y: `-${rise} * (${saw(2, i * 0.3)} * 2.0 - 1.0) * ${bout}` };
  },
  bunny: (where, i) => {
    if (where === 'bottom' || where === 'front') return { out: `0.4 * ${pulse(40, i * 90, 2)}` };
    return { out: `math.min(1.0, ${pulse(70, i * 40, 24)} + ${pulse(70, i * 40 - 22, 24)})` };
  },
  spider: (_where, i, side) => ({ out: `math.clamp(1.0 - math.abs(math.mod(${T} * 8.0, 5.0) - ${i}) * 1.5, 0.0, 1.0)`, x: `0.5 * ${side} * math.sin(${T} * 900.0 + ${n(i * 70)})` }),
  piglet: (where, i, side) => {
    if (where === 'bottom' || where === 'front') return { out: `0.5 + 0.5 * ${pulse(80, i * 90, 2)}`, x: `0.6 * ${side} * math.sin(${T} * 400.0)` };
    return { out: `0.6 * ${pulse(240, i * 90, 4)}` };
  },
  frog: (_where, i, _side, rise) => {
    const order = [0, 3, 1, 4, 2][i];
    const here = `(math.mod(math.floor(${T} / 1.2), 5) == ${order})`;
    const frac = `math.mod(${T} / 1.2, 1.0)`;
    return { out: `${here} * math.sin(${frac} * 180.0)`, y: `${rise} * (${frac} * 2.0 - 1.0) * ${here}` };
  },
  puppy: (where, i, side, rise) => {
    if (where === 'bottom' || where === 'front') return { out: `0.7 * ${pulse(70, i * 120, 2)}`, x: `0.5 * ${side} * math.sin(${T} * 90.0 + ${n(i * 40)})` };
    return { out: `0.8 * ${pulse(360, (where === 'right' ? 180 : 0) + i * 30, 3)}`, y: `-${rise} * (${saw(3, i * 0.5)} * 2.0 - 1.0)` };
  },
  kitten: (where, _i, side) => {
    if (where === 'left' || where === 'right') return { out: pulse(110, where === 'right' ? 180 : 0, 2) };
    if (where === 'front') return { out: `0.8 * ${pulse(25, 0, 1)}` };
    if (where === 'top') return { out: `0.5 * ${pulse(60, 90, 2)}`, x: `${side} * math.sin(${T} * 40.0)` };
    return { out: `0.6 * ${pulse(35, 200, 2)}` };
  },
  lamb: (where, i) => {
    if (where === 'bottom' || where === 'front') return { out: `${pulse(55, i * 100, 10)} - 0.15 * ${pulse(55, i * 100 - 40, 4)}` };
    return { out: pulse(130, 90, 6) };
  },
  dragon: (_where, i, side) => {
    const wave = `math.pow(math.max(0.0, math.sin(${T} * 45.0 - ${n(i * 72)})), 2.0)`;
    return { out: wave, x: `${side} * math.cos(${T} * 45.0 - ${n(i * 72)})`, grow: `0.2 * ${wave}`, turn: `25.0 * math.sin(${T} * 45.0 - ${n(i * 72)})` };
  },
  foal: (where, i, side) => {
    if (where === 'bottom' || where === 'front') return { out: `${pulse(85, i * 90, 8)} + 0.6 * ${pulse(85, i * 90 + 55, 8)}` };
    return { out: `0.75 * ${pulse(150, i * 70, 5)}`, x: `0.4 * ${side} * math.sin(${T} * 120.0 + ${n(i * 50)})` };
  },
  chick: (where, i, _side, rise) => {
    if (where === 'bottom' || where === 'front') return { out: `math.pow(math.max(0.0, math.sin(${T} * 1500.0)), 6.0) * (math.mod(${T} + ${(i * 0.7).toFixed(2)}, 2.0) < 0.6)` };
    return { out: `0.5 * ${pulse(300, i * 120, 4)}`, y: `-${rise} * 0.6 * (${saw(2.5, i * 0.4)} * 2.0 - 1.0)` };
  },
};

/**
 * A kind's movements as bones: its labor movements, or (slowed and softened) its everyday ones, or
 * its last ones in a miscarriage, faltering (the controller's v.misc_w fades them out). `time` is the
 * Molang clock they run on (a crossbred pair's own pace), `gate` each kick's share (a crossbred
 * pair's split of the kicks between the two natures).
 * @param {string} kind
 * @param {{ navel?: boolean, tempo?: number, amp?: number, falter?: boolean, time?: string, gate?: (bone: string) => string }} [how]
 */
function bonesOf(kind, { navel = false, tempo = 1, amp = 1, falter = false, time = T, gate } = {}) {
  const mover = MOVERS[kind] ?? MOVERS.baby;
  const clock = tempo === 1 ? time : `(${time} * ${tempo.toFixed(2)})`;
  const slow = (/** @type {string} */ e) => (clock === T ? e : e.replaceAll(T, clock));
  /** @type {Record<string, unknown>} */
  const bones = {};
  BONES.forEach((where, i) => {
    if (navel && where === 'front') return;
    const bone = `${where}_kick`;
    const side = `math.clamp(v.k_${bone}_x + 0.4, 0.15, 1.2)`;
    const rise = `math.clamp(v.k_${bone}_y + 0.4, 0.15, 1.2)`;
    const move = mover(where, i, side, rise);
    const g = gate ? ` * ${gate(bone)}` : '';
    const gated = (/** @type {string} */ e) => (g ? `(${e})${g}` : e);
    let out = slow(move.out);
    if (amp !== 1) out = `(${out}) * ${amp.toFixed(2)}`;
    // (the last movements falter, yet each that comes still reaches the skin: boosted, at most full reach)
    if (falter) out = `math.min(1.0, (${out}) * 2.2 * (0.6 + 0.4 * math.abs(math.sin(${T} * 19.0 + ${n(i * 50)}))))`;
    bones[bone] = {
      position: [move.x ? gated(slow(move.x)) : '0.0', move.y ? gated(slow(move.y)) : '0.0', `-(v.k_${bone}_z + 1.0) * (${out})${g}`],
      ...(move.grow ? { scale: Array(3).fill(`1.0 + (${slow(move.grow)}) * ${amp === 1 ? '' : `${amp.toFixed(2)} * `}v.kick_grow${g}`) } : {}),
      ...(move.turn ? { rotation: [0, 0, gated(slow(move.turn))] } : {}),
    };
  });
  return bones;
}

/** Every kind's labor movements, by animation id. */
export function birthMoveAnimations() {
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const kind of Object.keys(KINDS)) {
    out[birthMovesId(kind)] = { loop: true, bones: bonesOf(kind) };
    out[birthMovesId(kind, true)] = { loop: true, bones: bonesOf(kind, { navel: true }) };
  }
  return out;
}

/** A kind's last movements, in a miscarriage. */
export const miscarriageMovesId = (/** @type {string} */ kind) => `animation.${MOD}.miscarriage_moves.${KINDS[kind] ? kind : 'baby'}`;
/** A crossbred litter's two natures clashing: every kick at once, shaking and twisting. */
export const CLASH_ID = `animation.${MOD}.cross_clash`;
/** The phases of a crossbred litter's movements. */
export const CROSS_PHASES = /** @type {const} */ (['fetal', 'birth', 'birth_navel', 'misc']);
/**
 * A kind's movements in a crossbred litter, as the mother's nature ('self') or the father's ('sire'):
 * on the pair's own clock for that nature (v.cross_tm, v.cross_ts) and over the kicks the pair gives
 * it at the moment (v.sb_<bone> the father's, the rest the mother's): tools/lib/crossbreed.mjs.
 * @param {string} kind @param {'self' | 'sire'} role @param {typeof CROSS_PHASES[number]} phase
 */
export const crossMovesId = (kind, role, phase) => `animation.${MOD}.cross.${role}.${phase}.${KINDS[kind] ? kind : 'baby'}`;

/**
 * Every kind's miscarriage movements (two fifths of the speed, faltering, the controller's v.misc_w
 * fading them under the skin), every kind's crossbred movements as either nature (everyday: its
 * labor movements at a little over half the speed, nine tenths of the reach; labor; miscarriage)
 * and the crossbred clash (v.clash, its pair's own rhythm).
 */
export function crossMoveAnimations() {
  /** @type {Record<string, unknown>} */
  const out = {};
  const ROLES = /** @type {const} */ ({ self: { time: `(${T} * v.cross_tm)`, gate: (/** @type {string} */ b) => `(1.0 - v.sb_${b})` }, sire: { time: `(${T} * v.cross_ts)`, gate: (/** @type {string} */ b) => `v.sb_${b}` } });
  const PHASE = { fetal: { tempo: 0.6, amp: 0.9 }, birth: {}, birth_navel: { navel: true }, misc: { tempo: 0.4, falter: true } };
  for (const kind of Object.keys(KINDS)) {
    out[miscarriageMovesId(kind)] = { loop: true, bones: bonesOf(kind, PHASE.misc) };
    for (const [role, how] of Object.entries(ROLES)) {
      for (const phase of CROSS_PHASES) out[crossMovesId(kind, /** @type {'self' | 'sire'} */ (role), phase)] = { loop: true, bones: bonesOf(kind, { ...PHASE[phase], ...how }) };
    }
  }
  /** @type {Record<string, unknown>} */
  const clash = {};
  BONES.forEach((where, i) => {
    const bone = `${where}_kick`;
    clash[bone] = {
      position: [`0.25 * math.sin(${T} * 1900.0 + ${n(i * 72)}) * v.clash`, `0.15 * math.cos(${T} * 1500.0 + ${n(i * 40)}) * v.clash`, `-(v.k_${bone}_z + 1.0) * v.clash`],
      rotation: [0, 0, `${i % 2 ? '-' : ''}22.0 * v.clash`],
    };
  });
  out[CLASH_ID] = { loop: true, bones: clash };
  return out;
}
