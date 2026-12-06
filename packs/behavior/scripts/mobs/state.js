// Data the scripts keep for one preggo mob (Java: TamablePreggoMobDataImpl,
// TamablePregnantPreggoMobDataImpl, HostilePregnantPreggoMobDataImpl and the female entity data),
// persisted as JSON in the entity's dynamic property "minepreggo:mob".

import { FULLNESS } from './families.js';

/** @typedef {import('../pregnancy/state.js').Pregnancy} Pregnancy */

/**
 * @typedef {object} WildPregnancy naturally spawned hostile pregnant mob (HostilePregnantPreggoMobDataImpl)
 * @property {number} [phase] her phase (never changes; the client renders the belly from it)
 * @property {number} lastPhase
 * @property {number} babies
 * @property {number} totalDays days elapsed since P0 (used for death drops)
 * @property {number} painProbability chance that a hit incapacitates her
 * @property {number} cooldown ticks an incapacitation lasts
 * @property {number} painTimer
 * @property {boolean} incapacitated
 * @property {number} [kick] fetal movement intensity (0-2) shown while incapacitated by an inducement potion
 */

/**
 * @typedef {object} MobData
 * @property {number} fullness 0-30
 * @property {number} hungerTimer
 * @property {number} healTimer
 * @property {boolean} savage
 * @property {string | undefined} owner player id of the owner, recorded when she is tamed
 * @property {Pregnancy | null} pregnancy tamed (or wild-but-tamable) pregnancy, same shape as the player's
 * @property {WildPregnancy | null} wild
 * @property {{ type: 'PARTUM' | 'MISCARRIAGE', timer: number } | null} post
 * @property {{ level: number, timer: number, elapsed: number } | null} lactation
 * @property {{ endTick: number, amplifier: number, sire?: string } | null} pending pending impregnation from a potion (or a courting); sire: a crossbred litter's father's kind
 * @property {string} [sire] the father's kind of the litter she carries, when not hers (pregnancy/crossbreed.js)
 * @property {string} [mutation] the kind of the version of her a crossbred litter made (pregnancy/cross_births.js)
 * @property {{ typeId: string, born?: number, name?: string, giver: string, left: number }} [nursing] the baby she nurses now, given by a player (pregnancy/nursing.js)
 * @property {number} moveTimer ticks walked since the last back pain (P4+)
 * @property {number} hurtCooldown pregnancy pain damage cooldown
 * @property {number} courting ticks a vanilla counterpart has been next to her
 */

const KEY = 'minepreggo:mob';

/** @returns {MobData} */
export function newMobData() {
  return {
    fullness: FULLNESS.initial,
    hungerTimer: 0,
    healTimer: 0,
    savage: false,
    owner: undefined,
    pregnancy: null,
    wild: null,
    post: null,
    lactation: null,
    pending: null,
    moveTimer: 0,
    hurtCooldown: 0,
    courting: 0,
  };
}

/** One loaded mob: its persisted data plus what was last sent to clients. */
export class MobRecord {
  /** @param {import('@minecraft/server').Entity} entity */
  constructor(entity) {
    this.entity = entity;
    /** @type {MobData} */
    this.data = { ...newMobData(), ...read(entity) };
    this.dirty = false;
    /** @type {{ pose?: string, kick?: number, growth?: number, scene?: string, sire?: number, mutation?: number, glow?: number, nursing?: boolean }} values last written to entity properties */
    this.sent = {};
    /** @type {{ x: number, z: number } | undefined} */
    this.lastPosition = undefined;
    this.moving = false;
    /** system.currentTick of the last pregnancy-pain damage, which must not hurt the pregnancy itself */
    this.selfHurtTick = -1;
    /** while in the future, the debug command owns the client properties */
    this.debugUntil = 0;
    /**
     * While set, a scene owns part of what the client shows (jenny/scenes.js, jenny/belly_scenes.js,
     * jenny/port.js): her pose, and what her belly does during it (a burst of kicks of a strength,
     * a contraction, calm).
     * @type {{ pose?: string, state?: 'none' | 'calm' | 'kicking' | 'contraction', kick?: number } | null}
     */
    this.scene = null;
    /** @type {string | undefined} the player helping her give birth, who catches the babies (jenny/belly_scenes.js) */
    this.birthHelper = undefined;
    /**
     * While set, a scene lays her eggs (jenny/kobold_eggs.js): it drives her labor itself, and the
     * progress of the egg on its way out is what the client shows.
     * @type {{ progress: number } | undefined}
     */
    this.laying = undefined;
    /** system.currentTick of the last belly rub (pregnancy/belly_life.js: it calms her babies' fights) */
    this.rubbedAt = -100;
  }

  save() {
    this.entity.setDynamicProperty(KEY, JSON.stringify(this.data));
    this.dirty = false;
  }
}

/** @param {import('@minecraft/server').Entity} entity @returns {Partial<MobData>} */
function read(entity) {
  const raw = entity.getDynamicProperty(KEY);
  if (typeof raw !== 'string') return {};
  try {
    return JSON.parse(raw);
  } catch {
    console.warn(`[minepreggo] discarding unreadable mob data of ${entity.typeId}`);
    return {};
  }
}
