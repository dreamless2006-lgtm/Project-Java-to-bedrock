// Crossbred births (pregnancy/crossbreed.js): every father kind's litter comes its own way.
//   labor     what shows and sounds around her while she labors (each update, now and then)
//   baby      what comes with each baby: a drop, a sound, the way the baby comes out (a slime's
//             bounce out, a frog's hop, an ender baby teleported into the nearest player's arms)
//   finale    the end of the birth. For the monster kinds (TRANSFORMING) it kills her: a creeper's
//             litter makes her belly explode, a zombie's kills her and she rises, a skeleton's
//             bursts her into bones, a slime's into slime, an ender's takes her into the void, a
//             spider's cocoons her, a dragon's burns her up. A moment later a <kind> version of her
//             takes her place (the same mob, so she keeps her skin, name, owner and armour: a mob
//             spawned anew would get another skin), tinted with the kind's colour on the client
//             (the minepreggo:mutation property) and with its traits for good (mutationTraits).
//             The other kinds' births end in gifts: a goblin's loot, a piglin's gold, a bunny's
//             extra baby, a kitten's nine lives...
// The player's own crossbred births come the same way, without the death: she gets the kind's
// traits for a while instead.
import { EntityDamageCause, ItemStack, system } from '@minecraft/server';
import { kindParticles } from './crossbreed.js';

/** @typedef {import('@minecraft/server').Entity} Entity */
/** @typedef {import('@minecraft/server').Player} Player */

/** The kinds whose litter kills its mother, and makes a version of her of its kind. */
export const TRANSFORMING = ['creeper', 'zombie', 'skeleton', 'slime', 'ender', 'spider', 'dragon'];
export const transforms = (/** @type {string | undefined} */ kind) => !!kind && TRANSFORMING.includes(kind);
const HOSTILE = ['monster'];

function sound(/** @type {Entity} */ e, /** @type {string} */ id, volume = 1, pitch = 0.8 + Math.random() * 0.4) {
  try {
    e.dimension.playSound(id, e.location, { volume, pitch });
  } catch {
    // unloaded
  }
}
function burst(/** @type {Entity} */ e, /** @type {string} */ particle, count = 1, spread = 1, height = 1) {
  const { x, y, z } = e.location;
  for (let i = 0; i < count; i++) {
    try {
      e.dimension.spawnParticle(particle, { x: x + (Math.random() - 0.5) * spread, y: y + height * Math.random() + 0.3, z: z + (Math.random() - 0.5) * spread });
    } catch {
      return;
    }
  }
}
/** Drops `count` of an item at her; returns the item entities. */
function drop(/** @type {Entity} */ e, /** @type {string} */ item, count = 1) {
  const { x, y, z } = e.location;
  /** @type {Entity[]} */
  const out = [];
  for (let i = 0; i < count; i++) {
    try {
      out.push(e.dimension.spawnItem(new ItemStack(item, 1), { x: x + (Math.random() - 0.5), y: y + 0.6, z: z + (Math.random() - 0.5) }));
    } catch {
      // an item this version lacks
    }
  }
  return out;
}
function effect(/** @type {Entity} */ e, /** @type {string} */ id, /** @type {number} */ ticks, amplifier = 0) {
  try {
    e.addEffect(id, ticks, { amplifier, showParticles: false });
  } catch {
    // dead or unloaded
  }
}
function heal(/** @type {Entity} */ e) {
  try {
    e.getComponent('minecraft:health')?.resetToMaxValue();
  } catch {
    // gone
  }
}
/** The entities around her, without the item drops (her babies) and herself. */
function around(/** @type {Entity} */ e, /** @type {number} */ radius, /** @type {string[] | undefined} */ families = undefined) {
  try {
    return e.dimension.getEntities({ location: e.location, maxDistance: radius, excludeTypes: ['minecraft:item', 'minecraft:xp_orb'], ...(families ? { families } : {}) }).filter((o) => o.id !== e.id);
  } catch {
    return [];
  }
}
/** A blast around her: hurts and throws back everything near (the `spare`d only thrown back). Items (her babies) are left alone. */
function blast(/** @type {Entity} */ e, /** @type {string[]} */ spare, radius = 5, power = 10) {
  burst(e, 'minecraft:huge_explosion_emitter', 1, 0, 0.5);
  sound(e, 'random.explode', 1.5, 0.9);
  for (const o of around(e, radius)) {
    const dx = o.location.x - e.location.x;
    const dz = o.location.z - e.location.z;
    const d = Math.max(0.5, Math.hypot(dx, dz));
    const near = Math.max(0, 1 - d / (radius + 0.5));
    try {
      if (!spare.includes(o.id)) o.applyDamage(Math.max(1, Math.round(power * near)), { cause: EntityDamageCause.entityExplosion });
      o.applyKnockback({ x: (dx / d) * 2.2 * near, z: (dz / d) * 2.2 * near }, 0.5 * near);
    } catch {
      // creative, invulnerable, gone
    }
  }
}
function setFire(/** @type {Entity} */ e, seconds = 4) {
  try {
    e.setOnFire(seconds, true);
  } catch {
    // fireproof
  }
}
/** Cobwebs in the air around her for a while (`ticks`), then gone again. */
function webs(/** @type {Entity} */ e, count = 6, ticks = 600) {
  const { dimension } = e;
  const base = { x: Math.floor(e.location.x), y: Math.floor(e.location.y), z: Math.floor(e.location.z) };
  /** @type {import('@minecraft/server').Vector3[]} */
  const placed = [];
  for (let i = 0; i < count * 3 && placed.length < count; i++) {
    const at = { x: base.x + Math.floor(Math.random() * 5) - 2, y: base.y + Math.floor(Math.random() * 3), z: base.z + Math.floor(Math.random() * 5) - 2 };
    if (at.x === base.x && at.z === base.z) continue;
    try {
      const block = dimension.getBlock(at);
      if (!block?.isAir) continue;
      block.setType('minecraft:web');
      placed.push(at);
    } catch {
      // unloaded
    }
  }
  system.runTimeout(() => {
    for (const at of placed) {
      try {
        const block = dimension.getBlock(at);
        if (block?.typeId === 'minecraft:web') block.setType('minecraft:air');
      } catch {
        // unloaded: the web stays
      }
    }
  }, ticks);
}
function teleportNear(/** @type {Entity} */ e, min = 2, max = 5) {
  for (let i = 0; i < 6; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = min + Math.random() * (max - min);
    const to = { x: e.location.x + Math.cos(a) * r, y: e.location.y, z: e.location.z + Math.sin(a) * r };
    burst(e, 'minecraft:portal_reverse_particle', 6, 1, 1.6);
    try {
      if (e.tryTeleport(to, { checkForBlocks: true })) {
        sound(e, 'mob.endermen.portal', 0.8);
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}
/** Pushes a baby out with a bounce (an item entity). */
function bounce(/** @type {Entity | undefined} */ item, up = 0.35, forward = 0.15) {
  if (!item) return;
  try {
    item.applyImpulse({ x: (Math.random() - 0.5) * forward * 2, y: up, z: (Math.random() - 0.5) * forward * 2 });
  } catch {
    // gone
  }
}

/**
 * @typedef {object} CrossBirth
 * @property {(e: Entity) => void} labor each update of her labor (pre-birth and birth)
 * @property {(e: Entity, item: Entity | undefined) => void} baby each baby (item: the baby dropped, if it was not caught)
 * @property {(e: Entity, spare: string[]) => void} end the end of the birth: for a TRANSFORMING kind her death (then `rise`), else its gifts
 * @property {(e: Entity) => void} [rise] a TRANSFORMING kind's version of her taking her place
 * @property {number} [dead] ticks from her death to her rising
 * @property {[string, number][]} traits a version of her's effects for good (the player's for a while)
 * @property {(e: Entity) => void} [ambient] now and then, on a version of her
 */
const chance = (/** @type {number} */ p) => Math.random() < p;

/** @type {Record<string, CrossBirth>} */
export const CROSS_BIRTHS = {
  baby: {
    labor: (e) => chance(0.3) && burst(e, 'minecraft:heart_particle', 1),
    baby: (e) => (burst(e, 'minecraft:totem_particle', 8, 1.2, 1.5), sound(e, 'random.orb', 0.6)),
    end: (e) => (heal(e), effect(e, 'regeneration', 400, 1), burst(e, 'minecraft:totem_particle', 30, 2, 2), sound(e, 'random.levelup', 0.8)),
    traits: [],
  },
  zombie: {
    labor: (e) => chance(0.35) && (sound(e, 'mob.zombie.say', 0.8), burst(e, 'minecraft:villager_angry', 1)),
    baby: (e) => (sound(e, 'mob.zombie.infect', 0.7), burst(e, 'minecraft:villager_angry', 3)),
    end: (e) => (sound(e, 'mob.zombie.death', 1, 0.7), burst(e, 'minecraft:death_explosion_emitter', 1, 0, 0.5), burst(e, 'minecraft:redstone_ore_dust_particle', 20, 1.2, 0.6)),
    dead: 120,
    rise: (e) => (sound(e, 'mob.zombie.unfect', 1, 0.7), sound(e, 'mob.zombie.say', 1, 0.6), burst(e, 'minecraft:villager_angry', 8, 1.2, 1.8)),
    traits: [['strength', 0]],
    ambient: (e) => chance(0.15) && sound(e, 'mob.zombie.say', 0.6, 0.9),
  },
  creeper: {
    labor: (e) => chance(0.4) && (sound(e, 'random.fuse', 0.6), burst(e, 'minecraft:white_smoke_particle', 3, 0.6, 1.2)),
    baby: (e) => (sound(e, 'random.fuse', 0.5, 1.4), burst(e, 'minecraft:white_smoke_particle', 6, 0.8, 1.2), drop(e, 'minecraft:gunpowder')),
    end: (e, spare) => (blast(e, spare, 5, 12), burst(e, 'minecraft:death_explosion_emitter', 1, 0, 0.5), drop(e, 'minecraft:gunpowder', 3)),
    dead: 70,
    rise: (e) => (sound(e, 'random.fuse', 1, 0.6), burst(e, 'minecraft:white_smoke_particle', 16, 1.4, 1.8), burst(e, 'minecraft:villager_happy', 6, 1.2, 1.8)),
    traits: [['resistance', 1]],
    ambient: (e) => chance(0.12) && (sound(e, 'random.fuse', 0.3, 1.6), burst(e, 'minecraft:white_smoke_particle', 2, 0.6, 1.4)),
  },
  slime: {
    labor: (e) => chance(0.4) && sound(e, 'mob.slime.small', 0.7),
    baby: (e, item) => (sound(e, 'mob.slime.big', 0.8, 1.3), bounce(item, 0.55, 0.3), drop(e, 'minecraft:slime_ball')),
    end: (e) => (sound(e, 'mob.slime.big', 1.2, 0.6), sound(e, 'mob.slime.death', 1, 0.7), burst(e, 'minecraft:death_explosion_emitter', 1, 0, 0.5), drop(e, 'minecraft:slime_ball', 4).forEach((i) => bounce(i, 0.4, 0.5))),
    dead: 80,
    rise: (e) => (sound(e, 'mob.slime.big', 1, 0.9), burst(e, 'minecraft:crop_growth_emitter', 6, 1.2, 1.6)),
    traits: [['jump_boost', 1]],
    ambient: (e) => chance(0.15) && sound(e, 'mob.slime.small', 0.4),
  },
  ender: {
    labor: (e) => (burst(e, 'minecraft:portal_reverse_particle', 4, 1, 1.8), chance(0.12) && teleportNear(e, 2, 4)),
    baby: (e) => (burst(e, 'minecraft:portal_reverse_particle', 12, 1, 1.8), sound(e, 'mob.endermen.portal', 0.8)),
    end: (e) => (sound(e, 'mob.endermen.death', 1, 0.8), burst(e, 'minecraft:portal_reverse_particle', 40, 1.4, 2)),
    dead: 90,
    rise: (e) => (teleportNear(e, 4, 8), sound(e, 'mob.endermen.stare', 0.6), burst(e, 'minecraft:portal_reverse_particle', 30, 1.4, 2)),
    traits: [['slow_falling', 0]],
    ambient: (e) => chance(0.3) && burst(e, 'minecraft:portal_reverse_particle', 2, 0.8, 1.8),
  },
  skeleton: {
    labor: (e) => chance(0.35) && sound(e, 'mob.skeleton.say', 0.7),
    baby: (e) => (sound(e, 'mob.skeleton.hurt', 0.6, 1.3), drop(e, 'minecraft:bone')),
    end: (e) => (sound(e, 'mob.skeleton.death', 1, 0.8), burst(e, 'minecraft:death_explosion_emitter', 1, 0, 0.5), drop(e, 'minecraft:bone', 5).forEach((i) => bounce(i, 0.3, 0.5))),
    dead: 70,
    rise: (e) => (sound(e, 'mob.skeleton.say', 1, 0.7), burst(e, 'minecraft:white_smoke_particle', 10, 1.2, 1.8)),
    traits: [['speed', 0]],
    ambient: (e) => chance(0.12) && sound(e, 'mob.skeleton.say', 0.4, 1.1),
  },
  goblin: {
    labor: (e) => chance(0.3) && sound(e, 'mob.villager.haggle', 0.6, 1.4),
    baby: (e) => (sound(e, 'random.orb', 0.6, 0.8), drop(e, ['minecraft:emerald', 'minecraft:gold_nugget', 'minecraft:iron_nugget'][Math.floor(Math.random() * 3)], 2)),
    end: (e) => (sound(e, 'mob.villager.yes', 0.8, 1.4), drop(e, 'minecraft:emerald', 2), drop(e, 'minecraft:gold_ingot'), burst(e, 'minecraft:villager_happy', 12, 1.4, 1.6)),
    traits: [],
  },
  bunny: {
    labor: (e) => chance(0.35) && sound(e, 'mob.rabbit.hop', 0.7),
    baby: (e, item) => (sound(e, 'mob.rabbit.idle', 0.7), bounce(item, 0.4, 0.4), drop(e, 'minecraft:carrot')),
    // (her extra baby: the systems deliver one more)
    end: (e) => (sound(e, 'mob.rabbit.idle', 1, 1.2), burst(e, 'minecraft:heart_particle', 12, 1.4, 1.6), effect(e, 'jump_boost', 1200, 0)),
    traits: [],
  },
  spider: {
    labor: (e) => (chance(0.3) && sound(e, 'mob.spider.say', 0.6), chance(0.15) && webs(e, 1, 600)),
    baby: (e) => (sound(e, 'mob.spider.step', 0.7), drop(e, 'minecraft:string', 2)),
    end: (e) => (sound(e, 'mob.spider.death', 1, 0.8), webs(e, 10, 800), burst(e, 'minecraft:basic_smoke_particle', 20, 1.6, 2)),
    dead: 100,
    rise: (e) => (sound(e, 'mob.spider.say', 1, 0.7), burst(e, 'minecraft:basic_smoke_particle', 12, 1.4, 1.6)),
    traits: [['speed', 1]],
    ambient: (e) => chance(0.1) && sound(e, 'mob.spider.say', 0.4, 1.2),
  },
  piglet: {
    labor: (e) => chance(0.3) && sound(e, 'mob.piglin.ambient', 0.7),
    baby: (e) => (sound(e, 'mob.piglin.celebrate', 0.6), drop(e, 'minecraft:gold_nugget', 2 + Math.floor(Math.random() * 3))),
    end: (e) => (sound(e, 'mob.piglin.celebrate', 1), drop(e, 'minecraft:gold_ingot', 2).forEach((i) => bounce(i, 0.4, 0.5)), burst(e, 'minecraft:lava_particle', 8, 1.2, 1.2)),
    traits: [],
  },
  frog: {
    labor: (e) => chance(0.35) && sound(e, 'mob.frog.ambient', 0.7),
    baby: (e, item) => (sound(e, 'mob.frog.step', 0.6), bounce(item, 0.5, 0.6), burst(e, 'minecraft:water_splash_particle', 6, 1, 0.6)),
    end: (e) => (sound(e, 'mob.frog.ambient', 1, 1.2), drop(e, 'minecraft:waterlily', 2), effect(e, 'jump_boost', 1200, 1)),
    traits: [],
  },
  puppy: {
    labor: (e) => chance(0.35) && sound(e, 'mob.wolf.whine', 0.7),
    baby: (e) => (sound(e, 'mob.wolf.bark', 0.7, 1.4), burst(e, 'minecraft:heart_particle', 3)),
    end: (e, spare) => {
      sound(e, 'mob.wolf.bark', 1, 0.9);
      drop(e, 'minecraft:bone');
      // her pack: the ones who stood by her are rewarded
      for (const o of around(e, 8)) if (spare.includes(o.id)) effect(o, 'regeneration', 400, 1);
    },
    traits: [],
  },
  kitten: {
    labor: (e) => chance(0.35) && sound(e, 'mob.cat.purr', 0.7),
    baby: (e) => (sound(e, 'mob.cat.meow', 0.7, 1.4), drop(e, 'minecraft:string')),
    // nine lives
    end: (e) => (heal(e), effect(e, 'absorption', 2400, 2), sound(e, 'mob.cat.purr', 1), burst(e, 'minecraft:heart_particle', 9, 1.4, 1.6)),
    traits: [],
  },
  lamb: {
    labor: (e) => chance(0.35) && sound(e, 'mob.sheep.say', 0.7),
    baby: (e) => (sound(e, 'mob.sheep.say', 0.6, 1.5), drop(e, 'minecraft:white_wool')),
    end: (e) => (sound(e, 'mob.sheep.shear', 1), drop(e, 'minecraft:white_wool', 3), effect(e, 'regeneration', 600, 0), burst(e, 'minecraft:totem_particle', 12, 1.4, 1.6)),
    traits: [],
  },
  dragon: {
    labor: (e) => (burst(e, 'minecraft:dragon_breath_trail', 3, 1, 1.6), chance(0.1) && sound(e, 'mob.enderdragon.growl', 0.5)),
    baby: (e) => {
      // the fire breath of each dragon baby: the monsters near catch fire
      sound(e, 'mob.enderdragon.flap', 0.8);
      burst(e, 'minecraft:basic_flame_particle', 12, 1.6, 1.4);
      for (const o of around(e, 6, HOSTILE)) setFire(o, 4);
    },
    end: (e) => {
      sound(e, 'mob.enderdragon.growl', 1.2, 0.8);
      burst(e, 'minecraft:basic_flame_particle', 40, 1.6, 2);
      burst(e, 'minecraft:dragon_breath_trail', 20, 1.6, 2);
      for (const o of around(e, 8, HOSTILE)) setFire(o, 8);
    },
    dead: 100,
    rise: (e) => (sound(e, 'mob.enderdragon.growl', 1, 1.2), burst(e, 'minecraft:basic_flame_particle', 30, 1.4, 2)),
    traits: [['fire_resistance', 0]],
    ambient: (e) => chance(0.3) && burst(e, 'minecraft:dragon_breath_trail', 1, 0.6, 1.8),
  },
  chick: {
    labor: (e) => chance(0.35) && sound(e, 'mob.chicken.say', 0.7),
    baby: (e) => (sound(e, 'mob.chicken.plop', 0.8), drop(e, 'minecraft:egg'), drop(e, 'minecraft:feather')),
    end: (e) => (drop(e, 'minecraft:feather', 3), effect(e, 'slow_falling', 1200, 0), burst(e, 'minecraft:villager_happy', 8, 1.4, 1.6)),
    traits: [],
  },
  foal: {
    labor: (e) => (chance(0.35) && sound(e, 'mob.horse.breathe', 0.7), chance(0.3) && burst(e, 'minecraft:totem_particle', 2, 1, 1.6)),
    baby: (e) => (sound(e, 'mob.horse.idle', 0.7, 1.7), drop(e, 'minecraft:apple')),
    // the magic of the foals' first whinny: she floats a moment, then runs like the wind a while
    end: (e) => (sound(e, 'random.levelup', 0.8, 1.4), effect(e, 'levitation', 30, 0), effect(e, 'slow_falling', 200, 0), effect(e, 'speed', 2400, 1), effect(e, 'jump_boost', 2400, 1), burst(e, 'minecraft:totem_particle', 16, 1.4, 1.8), burst(e, 'minecraft:heart_particle', 6, 1.4, 1.8)),
    traits: [],
  },
};

/** Her labor, for a crossbred litter (each update). */
export const crossLabor = (/** @type {Entity} */ e, /** @type {string} */ sire) => CROSS_BIRTHS[sire]?.labor(e);
/** A crossbred baby has come (item: the baby dropped, if it was not caught). */
export const crossBaby = (/** @type {Entity} */ e, /** @type {string} */ sire, /** @type {Entity | undefined} */ item) => CROSS_BIRTHS[sire]?.baby(e, item);
/** A bunny's litter has one more baby than she carried. */
export const extraBaby = (/** @type {string | undefined} */ sire) => sire === 'bunny';
/** The ender litter's babies teleport into the arms of the nearest player this far away. */
export const catchRange = (/** @type {string | undefined} */ sire) => (sire === 'ender' ? 32 : 8);

/**
 * The end of a crossbred birth. A TRANSFORMING kind kills her (`spare`: the players who stood by her,
 * only thrown back by a creeper's blast), and `rise` brings a version of her back `dead` ticks later
 * (she is unseen meanwhile); the other kinds give their gifts.
 * @param {Entity} e @param {string} sire @param {{ spare?: string[], die?: boolean, rise?: (e: Entity) => void }} o
 */
export function crossFinale(e, sire, { spare = [], die = true, rise } = {}) {
  const birth = CROSS_BIRTHS[sire];
  if (!birth) return;
  birth.end(e, spare);
  if (!birth.rise) return;
  if (!die) {
    // the player: she lives through it, with the kind's traits for a while
    for (const [id, amp] of birth.traits) effect(e, id, 6000, amp);
    return;
  }
  const dead = birth.dead ?? 80;
  effect(e, 'invisibility', dead + 4);
  effect(e, 'resistance', dead + 20, 4);
  effect(e, 'slowness', dead, 6);
  system.runTimeout(() => {
    if (!e.isValid) return;
    try {
      e.removeEffect('invisibility');
    } catch {
      // gone
    }
    heal(e);
    birth.rise?.(e);
    rise?.(e);
  }, dead);
}

/** A version of her: her kind's traits, kept on (each update), and its ambience. */
export function mutationTraits(/** @type {Entity} */ e, /** @type {string} */ kind) {
  const birth = CROSS_BIRTHS[kind];
  if (!birth) return;
  for (const [id, amp] of birth.traits) effect(e, id, 60, amp);
  birth.ambient?.(e);
  if (Math.random() < 0.25) kindParticles(e, kind, 1);
}

/** A version of her is hurt: an ender one teleports away. */
export function mutationHurt(/** @type {Entity} */ e, /** @type {string} */ kind) {
  if (kind === 'ender' && Math.random() < 0.7) teleportNear(e, 4, 8);
}
