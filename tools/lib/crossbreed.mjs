// Crossbreeding: a mother whose litter's father is of another kind than hers (a monster courting
// her, a species potion, a Potion of Crossbreeding; the player's zombie, creeper, ender or slime
// babies) carries crossbred babies, and her belly shows both natures (the scripts give the father's
// kind to the client as the minepreggo:sire property, 0 for none, else its index in KIND_LIST + 1):
//   everyday   the babies move as both kinds (tools/lib/birth-moves.mjs cross.<self|sire>.fetal.<kind>),
//              every kick its own: the pair shares the five kicks out between the two natures, each
//              kick passing from one to the other at the pair's rhythm and its own offset (v.sb_<bone>
//              the father's share), and each nature moves on the pair's own clock (v.cross_tm the
//              mother's pace, v.cross_ts the father's). Rhythm, offsets and paces all come from the
//              two kinds, so every one of the 240 pairs moves its own way, A x B unlike B x A
//              (tools/tests/crossbreed.test.mjs plays them all and compares them)
//   the clash  every few seconds (the pair's own period) both natures push out at once, every kick
//              shaking and twisting (cross_clash)
//   labor      the same, with both kinds' labor movements (cross.<self|sire>.birth[_navel].<kind>)
//   miscarriage the same, with both kinds' last movements, slowing and faltering as they fade
// A mother of her own litter (sire 0) keeps her kind's own: the everyday kicks, its labor movements,
// and (new for all) its miscarriage movements.
import { LABOR, NOT_LABOR, CLASH_ID, CROSS_PHASES, birthMoveAnimations, birthMovesId, crossMoveAnimations, crossMovesId, miscarriageMovesId } from './birth-moves.mjs';
import { poseAt } from './geo-render.mjs';
import { evalMolang, runMolang } from './molang-lite.mjs';
import { KINDS } from './kick-marks.mjs';

const MOD = 'minepreggo';
/** Every kind, in the order of the sire property (index + 1). */
export const KIND_LIST = Object.keys(KINDS);
/** The kinds' names, for the crossbred babies' lore and the potions. */
export const KIND_NAMES = /** @type {Record<string, string>} */ ({
  baby: 'Human', zombie: 'Zombie', creeper: 'Creeper', slime: 'Slime', ender: 'Ender', skeleton: 'Skeleton', goblin: 'Goblin', bunny: 'Bunny',
  spider: 'Spider', piglet: 'Piglin', frog: 'Frog', puppy: 'Puppy', kitten: 'Kitten', lamb: 'Lamb', dragon: 'Dragon', chick: 'Chick', foal: 'Foal',
});
/** Each kind's colour (its potion's liquid). */
export const KIND_COLOURS = /** @type {Record<string, number[]>} */ ({
  baby: [236, 170, 140], zombie: [80, 140, 70], creeper: [60, 200, 60], slime: [120, 220, 110], ender: [150, 60, 200], skeleton: [215, 215, 200], goblin: [120, 160, 50], bunny: [225, 205, 180],
  spider: [110, 30, 40], piglet: [235, 150, 150], frog: [200, 140, 60], puppy: [170, 120, 80], kitten: [240, 170, 60], lamb: [245, 245, 245], dragon: [60, 20, 90], chick: [250, 225, 80], foal: [236, 150, 220],
});
export const kindIndex = (/** @type {string} */ kind) => KIND_LIST.indexOf(KINDS[kind] ? kind : 'baby') + 1;
export const CROSS_CONTROLLER = `controller.animation.${MOD}.cross`;
/** The behavior property the scripts set. */
export const SIRE_PROPERTY = { type: 'int', range: [0, KIND_LIST.length], default: 0, client_sync: true };
/** The version of her a crossbred litter made (packs/behavior/scripts/pregnancy/cross_births.js): its kind's index, 0 for none. */
export const MUTATION_PROPERTY = SIRE_PROPERTY;
/**
 * The kinds whose litter kills its mother and makes a version of her (as cross_births.js), and how
 * the client tints that version: the kind's colour over her, pulsing its own way (alpha base,
 * swing and rate in degrees a second; the creeper's flickers like a fuse).
 */
export const MUTATION_TINTS = /** @type {Record<string, { rgb: number[], base: number, swing: number, rate: number }>} */ ({
  creeper: { rgb: [90, 230, 90], base: 0.3, swing: 0.2, rate: 520 },
  zombie: { rgb: [70, 130, 60], base: 0.38, swing: 0.05, rate: 60 },
  skeleton: { rgb: [235, 235, 220], base: 0.32, swing: 0.08, rate: 120 },
  slime: { rgb: [110, 230, 100], base: 0.34, swing: 0.12, rate: 200 },
  ender: { rgb: [150, 50, 210], base: 0.3, swing: 0.15, rate: 300 },
  spider: { rgb: [120, 20, 30], base: 0.3, swing: 0.1, rate: 90 },
  dragon: { rgb: [90, 20, 140], base: 0.34, swing: 0.14, rate: 150 },
});
/** Her render controllers' tint (the variables are only hers: other entities' come out 0). */
export const MUTATION_OVERLAY = { r: 'v.mut_r ?? 0.0', g: 'v.mut_g ?? 0.0', b: 'v.mut_b ?? 0.0', a: 'v.mut_a ?? 0.0' };
/** The pre_animation lines below (to replace them). */
export const CROSS_LINE = /^v\.(sire|kind_self|navel_birth|cross|cross_rate|cross_phase|cross_tm|cross_ts|sb_\w+|tug|clash_p|clash|misc_t|misc_w|mutation|mut_[rgba]) =/;

/** pre_animation lines: the version of her (mutation: Molang for the kind's index) and its tint. */
export function mutationLines(/** @type {string} */ mutation) {
  const kinds = Object.entries(MUTATION_TINTS);
  const pick = (/** @type {(t: typeof MUTATION_TINTS[string]) => string} */ f) => kinds.reduceRight((rest, [k, t]) => `v.mutation == ${kindIndex(k)} ? ${f(t)} : (${rest})`, '0.0');
  const f1 = (/** @type {number} */ n) => (Number.isInteger(n) ? `${n}.0` : String(n));
  return [
    `v.mutation = ${mutation};`,
    `v.mut_r = ${pick((t) => f1(+(t.rgb[0] / 255).toFixed(3)))};`,
    `v.mut_g = ${pick((t) => f1(+(t.rgb[1] / 255).toFixed(3)))};`,
    `v.mut_b = ${pick((t) => f1(+(t.rgb[2] / 255).toFixed(3)))};`,
    `v.mut_a = ${pick((t) => `${f1(t.base)} + ${f1(t.swing)} * math.sin(q.life_time * ${f1(t.rate)})`)};`,
  ];
}
const KICK_BONES = ['front_kick', 'left_kick', 'right_kick', 'top_kick', 'bottom_kick'];

/**
 * pre_animation lines: the father's kind, whether the litter is crossbred, the pair's rhythm, each
 * nature's pace and each kick's share of the father's nature, the clash, and the miscarriage's
 * fading movements (v.misc_w).
 * @param {{ sire: string, self: string, navel: string, dt: string }} o Molang for the sire index and whether births come through the navel; her kind
 */
export function crossLines({ sire, self, navel, dt }) {
  return [
    `v.sire = ${sire};`,
    `v.kind_self = ${kindIndex(self)};`,
    `v.navel_birth = ${navel};`,
    'v.cross = (v.sire > 0 && v.sire != v.kind_self) ? 1.0 : 0.0;',
    'v.cross_rate = 24.0 + math.mod(v.kind_self * 7.0 + v.sire * 13.0, 17.0) * 3.0;',
    'v.cross_phase = math.mod(v.kind_self * 41.0 + v.sire * 73.0, 360.0);',
    // each nature's pace, and each kick's share of the father's nature, all the pair's own
    'v.cross_tm = 0.8 + math.mod(v.kind_self * 13.0 + v.sire * 3.0, 9.0) * 0.06;',
    'v.cross_ts = 0.8 + math.mod(v.kind_self * 5.0 + v.sire * 11.0, 9.0) * 0.06;',
    ...KICK_BONES.map((bone, i) => `v.sb_${bone} = v.cross * math.clamp(0.5 + 1.5 * math.sin(q.life_time * v.cross_rate + v.cross_phase + math.mod(v.kind_self * ${17 + 7 * i}.0 + v.sire * ${29 + 11 * i}.0, 360.0)), 0.0, 1.0);`),
    'v.clash_p = 3.0 + math.mod(v.kind_self * 3.0 + v.sire * 5.0, 7.0) * 0.5;',
    'v.clash = v.cross * math.max(0.0, 1.0 - math.abs(math.mod(q.life_time + v.cross_phase / 90.0, v.clash_p) - 0.45) / 0.45);',
    `v.misc_t = v.pose == 'miscarriage' ? v.misc_t + ${dt} : 0.0;`,
    "v.misc_w = (v.pose == 'miscarriage') * math.clamp(1.0 - math.pow(v.misc_t / 16.0, 2.0), 0.0, 1.0);",
  ];
}

/** Each pair's rhythm (rate, phase), paces, kick offsets and clash period, as the Molang above computes them. */
export function pairRhythm(/** @type {string} */ mother, /** @type {string} */ sire) {
  const a = kindIndex(mother);
  const b = kindIndex(sire);
  return {
    rate: 24 + ((a * 7 + b * 13) % 17) * 3, phase: (a * 41 + b * 73) % 360, clash: 3 + ((a * 3 + b * 5) % 7) * 0.5,
    selfPace: 0.8 + ((a * 13 + b * 3) % 9) * 0.06, sirePace: 0.8 + ((a * 5 + b * 11) % 9) * 0.06,
    offsets: KICK_BONES.map((_, i) => (a * (17 + 7 * i) + b * (29 + 11 * i)) % 360),
  };
}

/** The crossbred litter's controller: a state per father kind, each playing both natures. */
export function crossController() {
  const to = (/** @type {string} */ k) => ({ [k]: `v.cross > 0.0 && v.sire == ${kindIndex(k)}` });
  /** @type {Record<string, unknown>} */
  const states = { none: { transitions: KIND_LIST.map(to) } };
  const everyday = `v.kick_w * ${NOT_LABOR}`;
  const labor = `v.kick_w * ${LABOR} * (1.0 - v.navel_birth)`;
  const navel = `v.kick_w * ${LABOR} * v.navel_birth`;
  for (const k of KIND_LIST) {
    states[k] = {
      animations: [
        { cross_self_fetal: everyday }, { [`cross_fetal_${k}`]: everyday },
        { cross_self_birth: labor }, { [`cross_birth_${k}`]: labor },
        { cross_self_birth_navel: navel }, { [`cross_birth_navel_${k}`]: navel },
        { cross_self_misc: 'v.misc_w' }, { [`cross_misc_${k}`]: 'v.misc_w' },
        { cross_clash: 'v.kick_w' },
      ],
      transitions: [{ none: 'v.cross <= 0.0' }, ...KIND_LIST.filter((o) => o !== k).map(to)],
      blend_transition: 0.3,
    };
  }
  return { initial_state: 'none', states };
}

/** The short names of a phase's animations, for the mother's nature and the father's kind's. */
const NAMES = /** @type {const} */ ({ fetal: ['cross_self_fetal', 'cross_fetal_'], birth: ['cross_self_birth', 'cross_birth_'], birth_navel: ['cross_self_birth_navel', 'cross_birth_navel_'], misc: ['cross_self_misc', 'cross_misc_'] });

/** The animations (short name to id) a mother of `self` needs for the controller and her miscarriage. */
export function crossAnimationKeys(/** @type {string} */ self) {
  /** @type {Record<string, string>} */
  const keys = { cross_controller: CROSS_CONTROLLER, misc_moves: miscarriageMovesId(self), cross_clash: CLASH_ID };
  for (const phase of CROSS_PHASES) {
    keys[NAMES[phase][0]] = crossMovesId(self, 'self', phase);
    for (const k of KIND_LIST) keys[`${NAMES[phase][1]}${k}`] = crossMovesId(k, 'sire', phase);
  }
  return keys;
}

/** @type {Record<string, any> | undefined} */
let ANIMS;
/**
 * Plays a mother's babies' movements at time t, as the game would: her crossbred lines, then every
 * layer the cross controller (a crossbred litter) or the belly controller's own (her kind's labor
 * and miscarriage movements) plays, summed by weight. For the previews and the tests.
 * @param {{ mother: string, sire?: string | null, pose: string, t: number, navel?: boolean, room?: Record<string, { x: number, y: number, z: number }>, misc_t?: number, kick_grow?: number }} o
 * @returns {Record<string, { position: number[], rotation: number[], scale: number[] }>}
 */
export function crossPose({ mother, sire, pose, t, navel = false, room = {}, misc_t = 0, kick_grow = 1 }) {
  ANIMS ??= { ...birthMoveAnimations(), ...crossMoveAnimations() };
  /** @type {Record<string, unknown>} */
  const v = { pose, kick_w: pose === 'miscarriage' ? 0 : 1, kick_grow, misc_t: Math.max(0, misc_t - 0.05) };
  for (const b of KICK_BONES) for (const ax of /** @type {const} */ (['x', 'y', 'z'])) v[`k_${b}_${ax}`] = room[b]?.[ax] ?? 0;
  const env = { v, q: { life_time: t, delta_time: 0.05 } };
  runMolang(crossLines({ sire: String(sire ? kindIndex(sire) : 0), self: mother, navel: navel ? '1.0' : '0.0', dt: 'q.delta_time' }), env);
  const keys = crossAnimationKeys(mother);
  /** @type {[string, string][]} */
  const layers = v.cross
    ? /** @type {any} */ (crossController().states)[/** @type {string} */ (sire)].animations.map((/** @type {Record<string, string>} */ a) => /** @type {[string, string]} */ (Object.entries(a)[0])).map(([name, w]) => [keys[name], w])
    : [[birthMovesId(mother, navel), `v.kick_w * ${LABOR}`], [keys.misc_moves, 'v.misc_w']];
  /** @type {Record<string, { position: number[], rotation: number[], scale: number[] }>} */
  const out = {};
  for (const [id, weight] of layers) {
    const w = evalMolang(weight, env);
    if (!w) continue;
    for (const [bone, p] of Object.entries(poseAt(ANIMS[id], t, { evaluate: env }))) {
      const o = (out[bone] ??= { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
      for (let i = 0; i < 3; i++) {
        if (p.position) o.position[i] += w * p.position[i];
        if (p.rotation) o.rotation[i] += w * p.rotation[i];
        if (p.scale) o.scale[i] *= 1 + w * (p.scale[i] - 1);
      }
    }
  }
  return out;
}
