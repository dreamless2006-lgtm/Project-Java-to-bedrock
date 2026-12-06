// A belly's life, for every mother and the player:
//   - the Measuring Tape: use it on yourself or on a mother for her belly's girth, how far along she
//     is and how many babies she carries ("N months?!" when a belly is far bigger than its months)
//   - the Womb Scanner: their heartbeats, one by one, how many, of what kind (crossbred, a little
//     monster), her belly glowing in their colour a while; with paper it prints the picture
//   - her belly is noisy from P4: gurgles, squirms and thumps her babies make
//   - twins and more fight in there from P5: hard kicks until a belly rub calms them
//   - the babies talk from P6: babbling, then words, then whole sentences, their kind's own
//   - stuffing: food fills her belly past her needs and it bulges, digested a while later
//   - a belly grown too big bursts her chestplate off
//   - a bath holds her belly up: back pain eases, the weight lifts
// The state of all this lives in pregnancy/belly_state.js; the client shows it through the belly,
// minepreggo:glow (tools/gen/belly-life.mjs) and the systems' syncs.
import { EquipmentSlot, ItemStack, system, world } from '@minecraft/server';
import { CONFIG } from './data.js';
import { bathing, calmFight, digest, fighting, glow, glowKind, startFight, stuff, stuffedLevel, shownBelly } from './belly_state.js';
import { isKind, motherKind, playerSire } from './crossbreed.js';
import { TRANSFORMING } from './cross_births.js';
import { actionbar, getRecord as playerRecord, induceFetalMovement as kickPlayer, message, playSound as playerSound } from './system.js';
import { induceFetalMovement as kickMob, nameOf, ownerOf, particles, playSound as mobSound, records as mobRecords } from '../mobs/system.js';
import { armorOf, takeOffArmor } from '../mobs/armor.js';

export const TAPE = 'minepreggo:measuring_tape';
export const SCANNER = 'minepreggo:womb_scanner';
export const PRINTOUT = 'minepreggo:scan_printout';
const STEP = 20;
const GLOW_TICKS = 600;
const chance = (/** @type {number} */ p) => Math.random() < p;
const pick = (/** @type {number} */ n) => 1 + Math.floor(Math.random() * n);

/** @typedef {import('@minecraft/server').Entity} Entity */
/** @typedef {import('@minecraft/server').Player} Player */
/** @typedef {{ phase: number, lastPhase: number, daysByPhase: number[], daysPassed: number, timer: number, womb: string[], pain?: { type: string } | null, sire?: string, father: string }} Pregnancy */

/** The babies' kind, from what the womb says (the player's species names), else hers. */
const SPECIES = /** @type {Record<string, string>} */ ({ HUMAN: 'baby', ZOMBIE: 'zombie', CREEPER: 'creeper', SLIME: 'slime', ENDER: 'ender', SKELETON: 'skeleton' });
const MONSTERS = new Set([...TRANSFORMING, 'goblin']);

/**
 * What a mother carries: her pregnancy's numbers, her babies' kind (and a crossbred litter's father's).
 * @param {Entity} entity
 * @returns {{ phase: number, babies: number, months: number, kind: string, sire?: string } | undefined}
 */
function carrying(entity) {
  if (entity.typeId === 'minecraft:player') {
    const p = /** @type {Pregnancy | null} */ (playerRecord(/** @type {Player} */ (entity)).pregnancy);
    if (!p) return undefined;
    const sire = playerSire(p);
    return { phase: p.phase, babies: p.womb.length || 1, months: monthsOf(p), kind: SPECIES[p.womb[0]] ?? 'baby', ...(sire && sire !== 'baby' ? { sire } : {}) };
  }
  const record = mobRecords.get(entity.id);
  if (!record) return undefined;
  const { data } = record;
  const p = /** @type {Pregnancy | null} */ (data.pregnancy);
  const kind = motherKind(entity.typeId);
  const sire = isKind(data.sire) && data.sire !== kind ? data.sire : undefined;
  if (p) return { phase: p.phase, babies: p.womb?.length || 1, months: monthsOf(p), kind, ...(sire ? { sire } : {}) };
  if (data.wild) {
    const phase = data.wild.phase ?? 0;
    return { phase, babies: data.wild.babies || 1, months: Math.max(1, Math.round((phase + 1) * 0.9)), kind, ...(sire ? { sire } : {}) };
  }
  return undefined;
}
/** How many months along (1-9), from the days she has carried out of all of them. */
function monthsOf(/** @type {Pregnancy} */ p) {
  const days = p.daysByPhase.slice(0, p.lastPhase + 1);
  const total = days.reduce((a, b) => a + b, 0) || 1;
  const done = days.slice(0, p.phase).reduce((a, b) => a + b, 0) + p.daysPassed + p.timer / CONFIG.ticksPerPregnancyDay;
  return Math.max(1, Math.min(9, Math.round((9 * done) / total)));
}
/** A belly's girth in cm: her phase, her babies, her last meal. */
const girth = (/** @type {number} */ phase, /** @type {number} */ babies, /** @type {number} */ stuffed) => Math.round(70 + Math.max(0, phase + 1) * 9 + Math.max(0, babies - 1) * 5 * Math.max(0, phase) / 9 + stuffed * 7 + Math.random() * 2);

/** Who hears about a mother: herself (the player), or her owner near her. */
function listener(/** @type {Entity} */ entity, range = 12) {
  if (entity.typeId === 'minecraft:player') return /** @type {Player} */ (entity);
  const record = mobRecords.get(entity.id);
  const owner = record ? ownerOf(record) : undefined;
  if (!owner || owner.dimension.id !== entity.dimension.id) return undefined;
  const a = owner.location, b = entity.location;
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 <= range * range ? owner : undefined;
}
/** The mother as the words of a message (`you` for the player, her name for a mob). */
const whose = (/** @type {Entity} */ entity) => (entity.typeId === 'minecraft:player' ? undefined : nameOf(entity));
function sound(/** @type {Entity} */ entity, /** @type {string} */ id, volume = 1, pitch = 1) {
  try {
    entity.dimension.playSound(id, entity.location, { volume, pitch });
  } catch {
    // unloaded
  }
}
function burst(/** @type {Entity} */ entity, /** @type {string} */ particle, count = 1) {
  const { x, y, z } = entity.location;
  for (let i = 0; i < count; i++) {
    try {
      entity.dimension.spawnParticle(particle, { x: x + (Math.random() - 0.5) * 0.7, y: y + 0.8 + Math.random() * 0.5, z: z + (Math.random() - 0.5) * 0.7 });
    } catch {
      // unloaded
    }
  }
}

// ---- the measuring tape ------------------------------------------------------------------------------------
/** Measures a mother's belly (or the player's own) and tells `player`. */
export function measure(/** @type {Player} */ player, /** @type {Entity} */ mother) {
  const c = carrying(mother);
  const stuffed = stuffedLevel(mother.id);
  const cm = girth(c?.phase ?? -1, c?.babies ?? 0, stuffed);
  const name = whose(mother);
  const head = name ? { translate: 'minepreggo.tape.mob', with: { rawtext: [name, { text: `${cm}` }] } } : { translate: 'minepreggo.tape.self', with: [`${cm}`] };
  const rest = !c
    ? [{ translate: 'minepreggo.tape.flat' }]
    : [{ translate: c.babies === 1 ? 'minepreggo.tape.along.one' : 'minepreggo.tape.along', with: [`${c.months}`, `${c.babies}`] },
      ...(cm >= 130 && c.months <= 6 ? [{ text: ' ' }, { translate: 'minepreggo.tape.wow', with: [`${c.months}`] }] : [])];
  player.sendMessage({ rawtext: [head, { text: ' ' }, ...rest, ...(stuffed ? [{ text: ' ' }, { translate: 'minepreggo.tape.stuffed' }] : [])] });
  sound(player, 'random.click', 0.6, 1.6);
}

// ---- the womb scanner --------------------------------------------------------------------------------------
/** Scans a mother's womb (or the player's own): heartbeats, the babies, her belly lit up; a printout. */
export function scan(/** @type {Player} */ player, /** @type {Entity} */ mother) {
  const c = carrying(mother);
  sound(player, 'random.orb', 0.5, 1.8);
  if (!c) {
    player.sendMessage({ translate: 'minepreggo.scan.none' });
    return;
  }
  const kind = c.sire ?? c.kind;
  // their heartbeats, one after another, quick and light
  for (let i = 0; i < Math.min(c.babies, 8); i++) system.runTimeout(() => mother.isValid && sound(mother, 'note.bd', 0.9, 1.5 + Math.random() * 0.3), 8 + i * 9);
  glow(mother.id, kind, system.currentTick + GLOW_TICKS);
  const lines = [
    { translate: 'minepreggo.scan.count', with: [`${c.babies}`] },
    { text: ' ' }, { translate: 'minepreggo.scan.kind', with: { rawtext: [{ translate: `minepreggo.kind.${kind}` }] } },
    ...(c.sire ? [{ text: ' ' }, { translate: 'minepreggo.scan.cross', with: { rawtext: [{ translate: `minepreggo.kind.${c.kind}` }, { translate: `minepreggo.kind.${c.sire}` }] } }] : []),
    ...(MONSTERS.has(kind) ? [{ text: ' ' }, { translate: 'minepreggo.scan.monster' }] : []),
  ];
  player.sendMessage({ rawtext: lines });
  // with paper, the scanner prints the picture
  const inventory = player.getComponent('minecraft:inventory')?.container;
  if (!inventory) return;
  for (let slot = 0; slot < inventory.size; slot++) {
    const stack = inventory.getItem(slot);
    if (stack?.typeId !== 'minecraft:paper') continue;
    if (stack.amount > 1) {
      stack.amount--;
      inventory.setItem(slot, stack);
    } else inventory.setItem(slot);
    const print = new ItemStack(PRINTOUT, 1);
    const kindName = kind.charAt(0).toUpperCase() + kind.slice(1);
    print.setLore([`§7Mother: ${mother.typeId === 'minecraft:player' ? player.name : mother.nameTag || mother.typeId.split(':')[1].replace(/_/g, ' ')}`, `§7Babies: ${c.babies}`, `§7Kind: ${kindName}${c.sire ? ' (crossbred)' : ''}`, `§7About ${c.months} months along`]);
    if (inventory.addItem(print)) player.dimension.spawnItem(print, player.location);
    player.sendMessage({ translate: 'minepreggo.scan.printout' });
    return;
  }
  player.sendMessage({ translate: 'minepreggo.scan.no_paper' });
}

/** Tick of a player's last use of a tool on a mob, so the same tap does not also use it on themself. */
const usedOnMob = new Map();
/** The tape or the scanner on a mother (mobs/interact.js chooseAction); undefined for anything else. */
export function toolAction(/** @type {Player} */ player, /** @type {Entity} */ target, /** @type {string | undefined} */ id) {
  if (id !== TAPE && id !== SCANNER) return undefined;
  usedOnMob.set(player.id, system.currentTick);
  return () => (target.isValid ? (id === TAPE ? measure(player, target) : scan(player, target)) : undefined);
}
world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
  if (source?.typeId !== 'minecraft:player' || (itemStack?.typeId !== TAPE && itemStack?.typeId !== SCANNER)) return;
  if (system.currentTick - (usedOnMob.get(source.id) ?? -10) < 5) return;
  if (itemStack.typeId === TAPE) measure(source, source);
  else scan(source, source);
});

// ---- stuffing ------------------------------------------------------------------------------------------------
/** She ate `nutrition` points: her belly fills past her needs (returns her stuffed level, and tells of a new one). */
export function eat(/** @type {Entity} */ entity, /** @type {number} */ nutrition) {
  const before = stuffedLevel(entity.id);
  const level = stuff(entity.id, nutrition);
  if (level > before) {
    const name = whose(entity);
    const to = listener(entity);
    if (to) to.sendMessage(name ? { translate: `minepreggo.stuffed.mob.${level}`, with: { rawtext: [name] } } : { translate: `minepreggo.stuffed.${level}` });
    sound(entity, 'random.burp', 0.6, 0.9 + Math.random() * 0.2);
  }
  return level;
}

// ---- every second: the noises, the fights, the voices, digesting, armour, the bath ------------------------------
/** What one second of her belly does (`c`: what she carries, undefined when nothing). */
function tickBelly(/** @type {Entity} */ entity, /** @type {ReturnType<typeof carrying>} */ c, /** @type {{ kick: (severity: number) => void, rubbed: () => boolean, inPain: boolean }} */ her) {
  const now = system.currentTick;
  const id = entity.id;
  const name = whose(entity);
  const to = listener(entity);
  // (a mob's message: the same key with .mob after its first word, her name as %s)
  const say = (/** @type {string} */ key) => to?.sendMessage(name ? { translate: key.replace(/^(minepreggo\.[a-z]+)\./, '$1.mob.'), with: { rawtext: [name] } } : { translate: key });
  const bar = (/** @type {string} */ key) => to?.onScreenDisplay.setActionBar(name ? { translate: 'minepreggo.noise.mob', with: { rawtext: [name, { translate: key }] } } : { translate: key });
  // digesting
  if (stuffedLevel(id) > 0) {
    const before = stuffedLevel(id);
    if (digest(id, 0.2) < before && to && !name) to.onScreenDisplay.setActionBar({ translate: 'minepreggo.stuffed.digested' });
    if (stuffedLevel(id) >= 3) {
      try {
        entity.addEffect('slowness', 40, { amplifier: 0, showParticles: false });
      } catch {
        // gone
      }
    }
    if (chance(0.04)) (sound(entity, 'minepreggo.stomach_growls', 0.35, 0.8), bar('minepreggo.noise.full'));
  }
  if (!c || c.phase < 0) return;
  // a scan's glow beats with their hearts
  if (glowKind(id, now) && now % 40 < STEP) burst(entity, 'minecraft:villager_happy', 1);
  // Queen Chrysalis: her belly of eggs glows green all along
  if (entity.typeId === 'minepreggo:queen_chrysalis' && c.phase >= 3 && !glowKind(id, now)) glow(id, 'slime', now + 200);
  if (her.inPain) return;
  // the noisy belly: gurgles, squirms and thumps (more with more babies)
  if (c.phase >= 4 && chance(0.012 * (1 + c.babies * 0.5) * (1 + (c.phase - 4) * 0.25))) {
    const noise = /** @type {const} */ (['gurgle', 'squirm', 'thump'])[Math.floor(Math.random() * 3)];
    sound(entity, noise === 'thump' ? 'note.bd' : 'minepreggo.stomach_growls', noise === 'thump' ? 0.6 : 0.45, noise === 'thump' ? 0.6 : 0.9 + Math.random() * 0.3);
    bar(`minepreggo.noise.${noise}`);
    if (noise !== 'gurgle') her.kick(noise === 'thump' ? 2 : 1);
  }
  // the babies fight (twins and more): hard kicks until a belly rub calms them
  if (fighting(id, now)) {
    if (her.rubbed()) {
      calmFight(id);
      say('minepreggo.rivalry.calm');
      burst(entity, 'minecraft:heart_particle', 3);
    } else {
      if (now % 60 < STEP) her.kick(3);
      if (chance(0.12)) to?.sendMessage(name ? { translate: 'minepreggo.voice.mob', with: { rawtext: [name, { translate: `minepreggo.rivalry.voice.${pick(6)}` }] } } : { translate: 'minepreggo.voice.player', with: { rawtext: [{ translate: `minepreggo.rivalry.voice.${pick(6)}` }] } });
    }
  } else if (c.babies >= 2 && c.phase >= 5 && chance(0.0015 * c.babies)) {
    startFight(id, now + 240);
    say('minepreggo.rivalry.start');
    her.kick(3);
  }
  // the babies talk: babbling at P6, words at P7, whole sentences at P8 and P9, their kind's own now and then
  if (c.phase >= 6 && !fighting(id, now) && chance(0.004 * (c.phase - 5))) {
    const kind = c.sire ?? c.kind;
    const line = chance(0.3) ? `minepreggo.voice.kind.${kind}` : c.phase === 6 ? `minepreggo.voice.babble.${pick(4)}` : c.phase === 7 ? `minepreggo.voice.word.${pick(5)}` : `minepreggo.voice.sentence.${pick(8)}`;
    to?.sendMessage(name ? { translate: 'minepreggo.voice.mob', with: { rawtext: [name, { translate: line }] } } : { translate: 'minepreggo.voice.player', with: { rawtext: [{ translate: line }] } });
  }
}

/** The player's own belly, each second. */
function tickPlayerBelly(/** @type {Player} */ player) {
  const record = playerRecord(player);
  const p = record.pregnancy;
  const c = carrying(player);
  tickBelly(player, c, {
    kick: (severity) => {
      if (record.pregnancy) kickPlayer(record, severity);
    },
    rubbed: () => (record.bellyRubTicks ?? 0) > 0,
    inPain: !!p?.pain,
  });
  // her chestplate bursts off a belly grown too big
  const shown = shownBelly(c?.phase ?? -1, stuffedLevel(player.id));
  if (shown >= 8 && record.gender === 'female') {
    const slot = player.getComponent('minecraft:equippable')?.getEquipmentSlot(EquipmentSlot.Chest);
    const plate = slot?.getItem();
    if (slot && plate && /_chestplate$/.test(plate.typeId)) {
      slot.setItem();
      const left = player.getComponent('minecraft:inventory')?.container?.addItem(plate);
      if (left) player.dimension.spawnItem(left, player.location);
      sound(player, 'random.break', 1, 0.8);
      burst(player, 'minecraft:critical_hit_emitter', 4);
      message(player, 'minepreggo.burst.player');
    }
  }
  // a bath: the water holds her belly up, her back pain melts away
  if (p && p.phase >= 3 && player.isInWater) {
    if (!bathing.has(player.id)) {
      bathing.add(player.id);
      actionbar(player, 'minepreggo.bath.player');
      playerSound(player, 'random.splash', 0.4);
    }
    if (p.pain?.type === 'BACK_PAIN') p.pain = null;
  } else bathing.delete(player.id);
}

/** A mob mother's belly, each second. */
function tickMobBelly(/** @type {import('../mobs/state.js').MobRecord} */ record) {
  const { entity, data } = record;
  const c = carrying(entity);
  tickBelly(entity, c, {
    kick: (severity) => {
      if (data.pregnancy) kickMob(record, severity);
    },
    rubbed: () => (record.rubbedAt ?? -100) > system.currentTick - 40,
    inPain: !!data.pregnancy?.pain,
  });
  // her armour bursts off a belly grown too big
  if (armorOf(entity) > 0 && shownBelly(c?.phase ?? -1, stuffedLevel(entity.id)) >= 7) {
    takeOffArmor(entity);
    mobSound(entity, 'random.break', 1);
    particles(entity, 'minecraft:critical_hit_emitter', 4);
    const owner = listener(entity, 24);
    owner?.sendMessage({ translate: 'minepreggo.burst.mob', with: { rawtext: [nameOf(entity)] } });
  }
  // a bath eases her back too
  if (entity.isInWater && data.pregnancy?.pain?.type === 'BACK_PAIN') data.pregnancy.pain = null;
}

system.runInterval(() => {
  for (const player of world.getPlayers()) {
    try {
      tickPlayerBelly(player);
    } catch (error) {
      console.warn(`[minepreggo] belly life (player): ${error}`);
    }
  }
  for (const record of mobRecords.values()) {
    if (!record.entity.isValid) continue;
    try {
      tickMobBelly(record);
    } catch (error) {
      console.warn(`[minepreggo] belly life (mob): ${error}`);
    }
  }
}, STEP);

