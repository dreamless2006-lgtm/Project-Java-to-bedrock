// Crossbreeding: babies whose father is of another kind than their mother (the kinds of
// tools/lib/kick-marks.mjs: a zombie girl's babies are zombies, a kitten girl's kittens, the
// player's human babies). A litter is crossbred by
//   - a monster courting a mother of another kind (a zombie, skeleton, creeper, enderman, slime or
//     piglin next to her for a while: mobs/system.js tickCourting),
//   - a species potion of another kind (a Potion of Creeper Impregnation given to a kitten girl),
//   - a Potion of Crossbreeding (one for every kind): it crosses the babies a mother already carries
//     with its kind (until her labor), or makes her pregnant with crossbred ones,
//   - the player's own babies by a zombie, creeper, ender or slime father,
//   - and now and then a mother found pregnant in the wild.
// Her belly then moves with both natures (tools/lib/crossbreed.mjs: the client reads the father's
// kind from the minepreggo:sire property), now and then the father's kind shows around her (its
// particles), both show at each birth, and her babies are born crossbred: their mother's baby item,
// with both kinds in its lore.
import { KIND_LIST, KIND_NAMES, MOTHER_KINDS } from '../generated/kinds.js';

/** @typedef {import('@minecraft/server').Entity} Entity */
/** @typedef {import('@minecraft/server').ItemStack} ItemStack */

/** The kind of the babies a species fathers (the player's potions and pregnancies). */
export const SPECIES_KIND = /** @type {Record<string, string>} */ ({ HUMAN: 'baby', VILLAGER: 'baby', ZOMBIE: 'zombie', CREEPER: 'creeper', ENDER: 'ender', SLIME: 'slime' });
/** Monsters that court a mother of another kind, and the kind of babies they father (no animals). */
export const MONSTER_SIRES = /** @type {Record<string, string>} */ ({
  'minecraft:zombie': 'zombie', 'minecraft:husk': 'zombie', 'minecraft:drowned': 'zombie', 'minecraft:zombie_villager': 'zombie', 'minecraft:zombie_villager_v2': 'zombie',
  'minecraft:skeleton': 'skeleton', 'minecraft:stray': 'skeleton', 'minecraft:wither_skeleton': 'skeleton', 'minecraft:bogged': 'skeleton',
  'minecraft:creeper': 'creeper', 'minecraft:enderman': 'ender', 'minecraft:slime': 'slime', 'minecraft:magma_cube': 'slime',
  'minecraft:piglin': 'piglet', 'minecraft:piglin_brute': 'piglet', 'minecraft:zombie_pigman': 'piglet',
});
/** Each kind's particles, shown around a crossbred mother and at each crossbred birth. */
const PARTICLES = /** @type {Record<string, string>} */ ({
  baby: 'minecraft:heart_particle', zombie: 'minecraft:villager_angry', creeper: 'minecraft:white_smoke_particle', slime: 'minecraft:crop_growth_emitter',
  ender: 'minecraft:portal_reverse_particle', skeleton: 'minecraft:white_smoke_particle', goblin: 'minecraft:villager_happy', bunny: 'minecraft:heart_particle',
  spider: 'minecraft:basic_smoke_particle', piglet: 'minecraft:lava_particle', frog: 'minecraft:water_drip_particle', puppy: 'minecraft:heart_particle',
  kitten: 'minecraft:heart_particle', lamb: 'minecraft:totem_particle', dragon: 'minecraft:dragon_breath_trail', chick: 'minecraft:villager_happy',
  foal: 'minecraft:totem_particle',
});

/** A mother's own kind, by her entity type (the player's is the human baby). */
export const motherKind = (/** @type {string} */ typeId) => MOTHER_KINDS[typeId] ?? 'baby';
export const isKind = (/** @type {unknown} */ kind) => typeof kind === 'string' && KIND_LIST.includes(kind);
/** Whether a litter of `mother` fathered by `sire` is crossbred. */
export const isCross = (/** @type {string} */ mother, /** @type {string | undefined} */ sire) => isKind(sire) && sire !== mother;
/** The minepreggo:sire property: the father's kind's index + 1, or 0 for her own kind. */
export const sireIndex = (/** @type {string} */ mother, /** @type {string | undefined} */ sire) => (isCross(mother, sire) ? KIND_LIST.indexOf(/** @type {string} */ (sire)) + 1 : 0);
/** The kind of babies a nearby monster fathers, if it courts mothers of another kind. */
export const monsterSire = (/** @type {string} */ typeId) => MONSTER_SIRES[typeId];
/** A random monster kind other than hers (a mother found pregnant in the wild). */
export function randomMonsterKind(/** @type {string} */ mother) {
  const kinds = [...new Set(Object.values(MONSTER_SIRES))].filter((k) => k !== mother);
  return kinds[Math.floor(Math.random() * kinds.length)];
}

/** The lore of a crossbred baby. */
export const crossLore = (/** @type {string} */ mother, /** @type {string} */ sire) => [`§dCrossbred: ${KIND_NAMES[mother] ?? mother} × ${KIND_NAMES[sire] ?? sire}`];

/** A baby (or egg) born of a crossbred litter: both kinds in its lore, the father's kept on it. */
export function stampCross(/** @type {ItemStack} */ stack, /** @type {string} */ mother, /** @type {string | undefined} */ sire) {
  if (!isCross(mother, sire)) return stack;
  try {
    stack.setLore(crossLore(mother, /** @type {string} */ (sire)));
    stack.setDynamicProperty('minepreggo:sire', sire);
  } catch {
    // a stack that keeps no lore
  }
  return stack;
}

/** `count` of a kind's particles around the belly. */
export function kindParticles(/** @type {Entity} */ entity, /** @type {string} */ kind, count = 1, spread = 0.6) {
  const { x, y, z } = entity.location;
  for (let i = 0; i < count; i++) {
    const at = { x: x + (Math.random() - 0.5) * spread, y: y + 0.8 + Math.random() * 0.6, z: z + (Math.random() - 0.5) * spread };
    try {
      entity.dimension.spawnParticle(PARTICLES[kind] ?? PARTICLES.baby, at);
    } catch {
      try {
        entity.dimension.spawnParticle(PARTICLES.baby, at);
      } catch {
        return; // unloaded
      }
    }
  }
}

/** Both natures at once: a crossbreeding, a crossbred birth. */
export function crossFlourish(/** @type {Entity} */ entity, /** @type {string} */ mother, /** @type {string} */ sire, count = 4) {
  kindParticles(entity, mother, count, 1.0);
  kindParticles(entity, sire, count, 1.0);
  try {
    entity.dimension.playSound('mob.zombie.unfect', entity.location, { volume: 0.5, pitch: 1.6 });
  } catch {
    // unloaded
  }
}

/** Now and then (one call in `every`) the father's kind shows around a crossbred mother. */
export function crossAmbient(/** @type {Entity} */ entity, /** @type {string} */ mother, /** @type {string | undefined} */ sire, every = 4) {
  if (isCross(mother, sire) && Math.random() * every < 1) kindParticles(entity, /** @type {string} */ (sire), 1);
}

/** A kind's name, translated. */
export const kindText = (/** @type {string} */ kind) => ({ translate: `minepreggo.kind.${kind}` });

/** The kinds crossbreeding potions name, by item id (minepreggo:crossbreeding_potion_<kind>). */
export const CROSS_POTION = /^minepreggo:crossbreeding_potion_([a-z]+)$/;

/** The father's kind of the player's litter: a Potion of Crossbreeding's, else her babies' father's species'. */
export const playerSire = (/** @type {{ sire?: string, father: string } | null | undefined} */ p) => (p ? p.sire ?? SPECIES_KIND[p.father] : undefined);

/** A kind's index in the properties (minepreggo:sire, minepreggo:mutation): its place in KIND_LIST + 1, 0 for none. */
export const kindIndex = (/** @type {string | undefined} */ kind) => (isKind(kind) ? KIND_LIST.indexOf(/** @type {string} */ (kind)) + 1 : 0);
