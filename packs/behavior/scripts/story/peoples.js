// The peoples: a simulation of our own of the world's peoples and their settlements, after the kind of
// god-game sandboxes where kingdoms live on their own (nothing taken from any of them). Every woman of the
// pregnancy system (World Alliance's, Girl Mob's, ours) belongs to a species with its own ways: how readily
// its settlements have children, how many at once, how fast. Each settlement (a species in a 64-block
// stretch of land) decides once a day what it needs: to grow (few of them, or many lost), to keep steady,
// or to hold back (crowded), and starts its wild women's pregnancies to suit. A wild mother's baby is
// raised by her settlement: a day later a grown member of her people joins it (or, where it is crowded,
// sets out to found a settlement of its own further away). No baby mobs: the baby is never seen until
// grown. The Chronicle of Peoples (crafted from a book and a map) shows the settlements and their days.
import { system, world } from '@minecraft/server';
import { ActionFormData } from '@minecraft/server-ui';
import { BIRTH_HOOKS, accelerateGradually, delayPregnancy, familyOf, getRecord, isTamed, ownerOf, startPregnancy } from '../mobs/system.js';

/** @typedef {import('@minecraft/server').Entity} Entity @typedef {import('@minecraft/server').Player} Player */
/** @typedef {{ name: string, fertility: number, litter: number, pace: number, cap: number }} Species */

/**
 * The species: fertility (a settlement's chance to start a pregnancy, when it wants one), litter (an
 * extra baby, half the time), pace (faster: acceleration; slower: delay), cap (how many a settlement holds).
 * @type {Record<string, Species>}
 */
export const SPECIES = {
  human: { name: 'Humans', fertility: 0.5, litter: 0, pace: 0, cap: 12 },
  elf: { name: 'Elves', fertility: 0.25, litter: 0, pace: -2, cap: 8 },
  dwarf: { name: 'Dwarves', fertility: 0.4, litter: 0, pace: 0, cap: 10 },
  orc: { name: 'Orcs and goblins', fertility: 0.7, litter: 1, pace: 2, cap: 14 },
  beast: { name: 'Beastfolk', fertility: 0.6, litter: 1, pace: 1, cap: 10 },
  undead: { name: 'Undead', fertility: 0.3, litter: 0, pace: 1, cap: 10 },
  monster: { name: 'Monsterkin', fertility: 0.5, litter: 1, pace: 1, cap: 12 },
};
const BEASTS = /^minepreggo:(gardevoir|lucario|lopunny|lycanroc|wolf_girl|fox_girl|cat_girl|husky_girl|sheep_girl|raccoon_girl|skull_wolf_girl|dragon_girl|harpy_girl|bluebird_girl|pinkie_pie|twilight_sparkle|rainbow_dash|rarity|princess_cadance|cup_cake|queen_chrysalis|bat_pony)$/;
/** A mob's species (undefined: not one of the peoples). */
export function speciesOf(/** @type {string} */ typeId) {
  if (typeId.startsWith('worldbox:')) {
    if (/elf|elven|druid|glade|allay|moon/.test(typeId)) return 'elf';
    if (/dwarf/.test(typeId)) return 'dwarf';
    if (/orc|ogre|grranth|goblin|crablin|gnapkin|brute|berserker|hoglin/.test(typeId)) return 'orc';
    if (/bone|grave|ghoul|necro|death|skelet|drowned|cold_one|pharaoh/.test(typeId)) return 'undead';
    return 'human';
  }
  if (typeId.startsWith('expandable_goblins:')) return 'orc';
  if (typeId.startsWith('girlmob:')) return /zombie|skeleton|husk|stray|drowned|wither|phantom/.test(typeId) ? 'undead' : 'monster';
  if (BEASTS.test(typeId)) return 'beast';
  if (typeId === 'minepreggo:skelly') return 'undead';
  if (/^minepreggo:(zombie_girl|humanoid_|monster_|ender_woman|jenny_)/.test(typeId)) return 'monster';
  if (typeId.startsWith('minepreggo:') || typeId.startsWith('mca:') || typeId.startsWith('insanityv:') || /^(fapcraft|kum|jh)[a-z0-9]*:/.test(typeId)) return 'human';
  return undefined;
}

// ---- the world's record of its peoples -----------------------------------------------------------------------
const STORE = 'minepreggo:peoples';
const CELL = 64;
const DAY = 24000;
/** @typedef {{ species: string, dim: string, x: number, z: number, day: number, decision: string, born: number, lost: number, living: number, expecting: number }} Settlement */
/** @typedef {{ type: string, dim: string, x: number, y: number, z: number, due: number, species: string }} Child */
/** @type {{ settlements: Record<string, Settlement>, children: Child[], events: string[] }} */
let peoples = { settlements: {}, children: [], events: [] };
try {
  const saved = world.getDynamicProperty(STORE);
  if (typeof saved === 'string') peoples = { ...peoples, ...JSON.parse(saved) };
} catch {
  // a new world, or the store unreadable: a fresh record
}
const save = () => {
  // (kept small: the newest settlements, children and events)
  const keys = Object.keys(peoples.settlements).sort((a, b) => peoples.settlements[b].day - peoples.settlements[a].day);
  for (const key of keys.slice(40)) delete peoples.settlements[key];
  peoples.children = peoples.children.slice(-64);
  peoples.events = peoples.events.slice(-20);
  try {
    world.setDynamicProperty(STORE, JSON.stringify(peoples));
  } catch {
    // too big for once: it is trimmed again next time
  }
};
const today = () => Math.floor(world.getAbsoluteTime() / DAY);
const cellOf = (/** @type {string} */ dim, /** @type {{ x: number, z: number }} */ at, /** @type {string} */ species) => `${dim}|${species}|${Math.floor(at.x / CELL)}|${Math.floor(at.z / CELL)}`;
const log = (/** @type {string} */ line) => peoples.events.push(`Day ${today()}: ${line}`);
const near = (/** @type {Settlement} */ s) => `near ${s.x}, ${s.z}`;

/** Her settlement's own: a wild woman (no owner, not tamed) of a species, grown. */
function wildWoman(/** @type {Entity} */ entity) {
  if (!familyOf(entity) || entity.getComponent('minecraft:is_baby')) return false;
  const record = getRecord(entity);
  return !ownerOf(record) && !isTamed(entity);
}

// ---- each settlement's day ---------------------------------------------------------------------------------------
/** The settlements as they are now: their members (all of a species in the land), their wild women. */
function census() {
  /** @type {Map<string, { species: string, dim: string, x: number, z: number, members: Entity[], women: Entity[] }>} */
  const cells = new Map();
  for (const dim of ['overworld', 'nether', 'the_end']) {
    for (const entity of world.getDimension(dim).getEntities()) {
      const species = speciesOf(entity.typeId);
      if (!species) continue;
      const key = cellOf(dim, entity.location, species);
      let cell = cells.get(key);
      if (!cell) cells.set(key, (cell = { species, dim, x: Math.floor(entity.location.x), z: Math.floor(entity.location.z), members: [], women: [] }));
      cell.members.push(entity);
      if (wildWoman(entity)) cell.women.push(entity);
    }
  }
  return cells;
}
/** A settlement decides its day: grow, keep steady, or hold back; and starts pregnancies to suit. */
function decide(/** @type {string} */ key, /** @type {{ species: string, dim: string, x: number, z: number, members: Entity[], women: Entity[] }} */ cell) {
  const species = SPECIES[cell.species];
  const known = peoples.settlements[key];
  const day = today();
  if (known?.day === day) return;
  const expecting = cell.women.filter((w) => getRecord(w).data.pregnancy).length;
  const living = cell.members.length;
  const lost = known?.lost ?? 0;
  const decision = living + expecting >= species.cap ? 'hold back' : lost >= 2 || living < species.cap / 2 ? 'grow' : 'keep steady';
  const wanted = decision === 'grow' ? 2 : decision === 'keep steady' ? 1 : 0;
  let started = 0;
  for (const woman of cell.women.sort(() => Math.random() - 0.5)) {
    if (started >= wanted) break;
    const record = getRecord(woman);
    if (record.data.pregnancy || Math.random() >= species.fertility) continue;
    if (!startPregnancy(record, 1 + (species.litter && Math.random() < 0.5 ? species.litter : 0))) continue;
    if (species.pace > 0) accelerateGradually(record, species.pace - 1);
    else if (species.pace < 0) delayPregnancy(record, -species.pace - 1);
    started++;
  }
  const settlement = { species: cell.species, dim: cell.dim, x: cell.x, z: cell.z, day, decision, born: known?.born ?? 0, lost: 0, living, expecting: expecting + started };
  peoples.settlements[key] = settlement;
  if (!known) log(`${species.name} settled ${near(settlement)}.`);
  if (started) log(`${species.name} ${near(settlement)} decided to ${decision}: ${started === 1 ? 'a woman is' : `${started} women are`} expecting.`);
}

// ---- their children -------------------------------------------------------------------------------------------
// A wild mother's baby is her settlement's: raised out of sight, it comes of age a day later.
BIRTH_HOOKS.push((record, item) => {
  const { entity } = record;
  const species = speciesOf(entity.typeId);
  if (!species || familyOf(entity)?.eggItem === item || ownerOf(record) || isTamed(entity) || record.birthHelper) return false;
  peoples.children.push({ type: entity.typeId, dim: entity.dimension.id, x: entity.location.x, y: entity.location.y, z: entity.location.z, due: world.getAbsoluteTime() + DAY, species });
  const key = cellOf(entity.dimension.id, entity.location, species);
  const settlement = peoples.settlements[key];
  if (settlement) settlement.born++;
  save();
  return true;
});
/** Children whose day has come join their people (or, where it is crowded, found a settlement further on). */
function comeOfAge() {
  const now = world.getAbsoluteTime();
  /** @type {Child[]} */
  const waiting = [];
  for (const child of peoples.children) {
    if (child.due > now) {
      waiting.push(child);
      continue;
    }
    const settlement = peoples.settlements[cellOf(child.dim, child, child.species)];
    const crowded = settlement && settlement.living >= (SPECIES[child.species]?.cap ?? 12);
    const angle = Math.random() * Math.PI * 2;
    const at = crowded ? { x: child.x + Math.cos(angle) * 96, y: child.y, z: child.z + Math.sin(angle) * 96 } : { x: child.x + Math.random() * 4 - 2, y: child.y, z: child.z + Math.random() * 4 - 2 };
    try {
      const dimension = world.getDimension(child.dim);
      const ground = dimension.getTopmostBlock({ x: at.x, z: at.z });
      dimension.spawnEntity(child.type, { x: at.x, y: ground ? ground.location.y + 1 : at.y, z: at.z });
      const name = SPECIES[child.species]?.name ?? 'A people';
      log(crowded ? `A child of the ${name.toLowerCase()} came of age and set out to found a settlement of their own.` : `A child of the ${name.toLowerCase()} came of age and joined their settlement.`);
    } catch {
      // (where they are is not loaded: they wait for it)
      waiting.push(child);
    }
  }
  peoples.children = waiting;
}
// (a settlement's losses make it want to grow)
world.afterEvents.entityDie.subscribe(({ deadEntity }) => {
  try {
    const species = speciesOf(deadEntity.typeId);
    if (!species) return;
    const settlement = peoples.settlements[cellOf(deadEntity.dimension.id, deadEntity.location, species)];
    if (settlement) settlement.lost++;
  } catch {
    // gone
  }
});

// ---- the Chronicle of Peoples ---------------------------------------------------------------------------------
export const CHRONICLE = 'minepreggo:chronicle';
async function chronicle(/** @type {Player} */ player) {
  const mine = Object.values(peoples.settlements).filter((s) => s.dim === player.dimension.id)
    .sort((a, b) => Math.hypot(a.x - player.location.x, a.z - player.location.z) - Math.hypot(b.x - player.location.x, b.z - player.location.z)).slice(0, 8);
  const lines = mine.map((s) => `${SPECIES[s.species]?.name ?? s.species} ${near(s)}: ${s.living} living, ${s.expecting} expecting, ${s.born} born. Decided to ${s.decision}.`);
  const form = new ActionFormData().title('Chronicle of Peoples')
    .body([...(lines.length ? lines : ['No settlements known nearby yet.']), '', ...peoples.events.slice(-8).reverse()].join('\n'));
  form.button('Close');
  await form.show(/** @type {any} */ (player));
}
world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
  if (itemStack?.typeId === CHRONICLE && source?.typeId === 'minecraft:player') void chronicle(source).catch((error) => console.warn(`[minepreggo] chronicle: ${error}`));
});

// (a minute at a time: the settlements' days, their children coming of age)
system.runInterval(() => {
  try {
    for (const [key, cell] of census()) decide(key, cell);
    comeOfAge();
    save();
  } catch (error) {
    console.warn(`[minepreggo] peoples: ${error}`);
  }
}, 1200);
