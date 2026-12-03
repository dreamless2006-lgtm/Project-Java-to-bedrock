// Crossbreeding: a mother whose litter's father is of another kind than hers (a monster courting
// her, a species potion, a Potion of Crossbreeding; the player's zombie, creeper, ender or slime
// babies) carries crossbred babies, and her belly shows both natures (the scripts give the father's
// kind to the client as the minepreggo:sire property, 0 for none, else its index in KIND_LIST + 1):
//   everyday   the babies move as both kinds (tools/lib/birth-moves.mjs fetal_moves.<kind>), the
//              two natures taking turns, each at full reach, crossing over in between, at the
//              pair's own rhythm (v.tug: its rate and phase come from the two kinds, so no two
//              pairs take turns alike, nor A x B like B x A)
//   the clash  every few seconds (the pair's own period) both natures push out at once, every kick
//              shaking and twisting (cross_clash)
//   labor      her kind's movements and the father's kind's, swaying the same way (birth_moves.<kind>)
//   miscarriage both kinds' last movements, slowing and faltering as they fade (miscarriage_moves)
// A mother of her own litter (sire 0) keeps her kind's own: the everyday kicks, its labor movements,
// and (new for all) its miscarriage movements.
import { LABOR, NOT_LABOR, CLASH_ID, birthMovesId, fetalMovesId, miscarriageMovesId } from './birth-moves.mjs';
import { KINDS } from './kick-marks.mjs';

const MOD = 'minepreggo';
/** Every kind, in the order of the sire property (index + 1). */
export const KIND_LIST = Object.keys(KINDS);
/** The kinds' names, for the crossbred babies' lore and the potions. */
export const KIND_NAMES = /** @type {Record<string, string>} */ ({
  baby: 'Human', zombie: 'Zombie', creeper: 'Creeper', slime: 'Slime', ender: 'Ender', skeleton: 'Skeleton', goblin: 'Goblin', bunny: 'Bunny',
  spider: 'Spider', piglet: 'Piglin', frog: 'Frog', puppy: 'Puppy', kitten: 'Kitten', lamb: 'Lamb', dragon: 'Dragon', chick: 'Chick',
});
/** Each kind's colour (its potion's liquid). */
export const KIND_COLOURS = /** @type {Record<string, number[]>} */ ({
  baby: [236, 170, 140], zombie: [80, 140, 70], creeper: [60, 200, 60], slime: [120, 220, 110], ender: [150, 60, 200], skeleton: [215, 215, 200], goblin: [120, 160, 50], bunny: [225, 205, 180],
  spider: [110, 30, 40], piglet: [235, 150, 150], frog: [200, 140, 60], puppy: [170, 120, 80], kitten: [240, 170, 60], lamb: [245, 245, 245], dragon: [60, 20, 90], chick: [250, 225, 80],
});
export const kindIndex = (/** @type {string} */ kind) => KIND_LIST.indexOf(KINDS[kind] ? kind : 'baby') + 1;
export const CROSS_CONTROLLER = `controller.animation.${MOD}.cross`;
/** The behavior property the scripts set. */
export const SIRE_PROPERTY = { type: 'int', range: [0, KIND_LIST.length], default: 0, client_sync: true };
/** The pre_animation lines below (to replace them). */
export const CROSS_LINE = /^v\.(sire|kind_self|navel_birth|cross|cross_rate|cross_phase|tug|clash_p|clash|misc_t|misc_w) =/;

/**
 * pre_animation lines: the father's kind, whether the litter is crossbred, the sway between the
 * natures (v.tug, the father's share), the clash, and the miscarriage's fading movements (v.misc_w).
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
    'v.tug = v.cross * math.clamp(0.5 + 1.5 * math.sin(q.life_time * v.cross_rate + v.cross_phase), 0.0, 1.0);',
    'v.clash_p = 3.0 + math.mod(v.kind_self * 3.0 + v.sire * 5.0, 7.0) * 0.5;',
    'v.clash = v.cross * math.max(0.0, 1.0 - math.abs(math.mod(q.life_time + v.cross_phase / 90.0, v.clash_p) - 0.45) / 0.45);',
    `v.misc_t = v.pose == 'miscarriage' ? v.misc_t + ${dt} : 0.0;`,
    "v.misc_w = (v.pose == 'miscarriage') * math.clamp(1.0 - math.pow(v.misc_t / 16.0, 2.0), 0.0, 1.0);",
  ];
}

/** Each pair's sway (rate, phase) and clash period, as the Molang above computes them. */
export function pairRhythm(/** @type {string} */ mother, /** @type {string} */ sire) {
  const a = kindIndex(mother);
  const b = kindIndex(sire);
  return { rate: 24 + ((a * 7 + b * 13) % 17) * 3, phase: (a * 41 + b * 73) % 360, clash: 3 + ((a * 3 + b * 5) % 7) * 0.5 };
}

/** The crossbred litter's controller: a state per father kind, each playing both natures. */
export function crossController() {
  const to = (/** @type {string} */ k) => ({ [k]: `v.cross > 0.0 && v.sire == ${kindIndex(k)}` });
  /** @type {Record<string, unknown>} */
  const states = { none: { transitions: KIND_LIST.map(to) } };
  for (const k of KIND_LIST) {
    states[k] = {
      animations: [
        { cross_fetal_self: `v.kick_w * ${NOT_LABOR} * (1.0 - v.tug)` },
        { [`cross_fetal_${k}`]: `v.kick_w * ${NOT_LABOR} * v.tug` },
        { [`cross_birth_${k}`]: `v.kick_w * ${LABOR} * v.tug * (1.0 - v.navel_birth)` },
        { [`cross_birth_navel_${k}`]: `v.kick_w * ${LABOR} * v.tug * v.navel_birth` },
        { [`cross_misc_${k}`]: 'v.misc_w * v.tug' },
        { cross_clash: 'v.kick_w' },
      ],
      transitions: [{ none: 'v.cross <= 0.0' }, ...KIND_LIST.filter((o) => o !== k).map(to)],
      blend_transition: 0.3,
    };
  }
  return { initial_state: 'none', states };
}

/** The animations (short name to id) a mother of `self` needs for the controller and her miscarriage. */
export function crossAnimationKeys(/** @type {string} */ self) {
  /** @type {Record<string, string>} */
  const keys = { cross_controller: CROSS_CONTROLLER, misc_moves: miscarriageMovesId(self), cross_fetal_self: fetalMovesId(self), cross_clash: CLASH_ID };
  for (const k of KIND_LIST) {
    keys[`cross_fetal_${k}`] = fetalMovesId(k);
    keys[`cross_birth_${k}`] = birthMovesId(k);
    keys[`cross_birth_navel_${k}`] = birthMovesId(k, true);
    keys[`cross_misc_${k}`] = miscarriageMovesId(k);
  }
  return keys;
}
