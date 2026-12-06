// The scenes' passion minigame (after Kemonarch's Stab Monsters, its sounds by tools/import-stab.py): in any
// scene (jenny/scenes.js: the Wahoo menu's, the Jenny Bed's), the player sets the pace with the hotbar
// (slots 1-3 soft, 4-6 hard, 7-9 pounding) and her heat builds with it, faster the harder; the action bar
// shows both. When it peaks she climaxes and the scene ends: inside, or pulled out if the player holds
// slot 9 then. Her fertility comes and goes (two days in five, her own days): inside on a fertile day
// nearly always makes her pregnant, on another only sometimes; pounding at the end may bring twins.
import { system, world } from '@minecraft/server';
import { nameOf, particles } from '../mobs/system.js';

/** @typedef {import('@minecraft/server').Entity} Entity @typedef {import('@minecraft/server').Player} Player */
/** @typedef {{ heat: number, pace: number, nextBeat: number, pulledOut: boolean, done: boolean, fertile: boolean }} Passion */

const PACES = [
  { name: 'Soft', sound: 'minepreggo.passion.soft', every: 12, heat: 1.6 },
  { name: 'Hard', sound: 'minepreggo.passion.hard', every: 9, heat: 3.2 },
  { name: 'Pounding', sound: 'minepreggo.passion.pound', every: 6, heat: 5.5 },
];
/** The pace of a hotbar slot (0 to 8). */
const paceOf = (/** @type {number | undefined} */ slot) => (slot === undefined || slot <= 2 ? 0 : slot <= 5 ? 1 : 2);
const PULL_OUT_SLOT = 8;
const sound = (/** @type {Entity} */ entity, /** @type {string} */ id, volume = 1) => {
  try {
    entity.dimension.playSound(id, entity.location, { volume });
  } catch {
    // (no such sound in this build)
  }
};

/** Whether she is fertile today: two days in five, her days her own (by who she is). */
export function fertile(/** @type {Entity} */ entity) {
  let h = 0;
  for (const c of entity.id) h = (h * 31 + c.charCodeAt(0)) | 0;
  const day = Math.floor(world.getAbsoluteTime() / 24000);
  return (((day + h) % 5) + 5) % 5 < 2;
}

/** A scene's passion begins: the player is told how to play it. */
export function startPassion(/** @type {Player} */ player, /** @type {Entity} */ entity) {
  const passion = /** @type {Passion} */ ({ heat: 0, pace: paceOf(player.selectedSlotIndex), nextBeat: system.currentTick + 10, pulledOut: false, done: false, fertile: fertile(entity) });
  player.sendMessage({ translate: passion.fertile ? 'minepreggo.passion.start_fertile' : 'minepreggo.passion.start', with: { rawtext: [nameOf(entity)] } });
  return passion;
}

/** One step of the scene (every half second): its beats, her heat, the action bar. Returns whether she has peaked. */
export function stepPassion(/** @type {Passion} */ passion, /** @type {Player} */ player, /** @type {Entity} */ entity) {
  if (passion.done) return true;
  const slot = player.selectedSlotIndex;
  passion.pace = paceOf(slot);
  const pace = PACES[passion.pace];
  passion.heat = Math.min(100, passion.heat + pace.heat);
  // (the beats of the half second to come, at its pace)
  for (let t = system.currentTick; t < system.currentTick + 10; t += pace.every) {
    system.runTimeout(() => entity.isValid && sound(entity, pace.sound, 0.6 + 0.4 * passion.heat / 100), Math.max(0, passion.nextBeat - system.currentTick));
    passion.nextBeat += pace.every;
  }
  if (passion.heat > 60 && Math.random() < 0.15) sound(entity, 'minepreggo.passion.throb', 0.8);
  if (passion.heat > 80 && Math.random() < 0.3) particles(entity, 'minecraft:heart_particle', 1, 0.8);
  const bar = '█'.repeat(Math.round(passion.heat / 10)) + '░'.repeat(10 - Math.round(passion.heat / 10));
  player.onScreenDisplay.setActionBar(`§d${pace.name}§r  §c${bar}§r  ${slot === PULL_OUT_SLOT ? '§ePulling out§r' : '§7slot 9: pull out§r'}`);
  if (passion.heat < 100) return false;
  // she peaks
  passion.done = true;
  passion.pulledOut = slot === PULL_OUT_SLOT;
  if (passion.pulledOut) sound(entity, 'minepreggo.passion.pullout', 1);
  else {
    sound(entity, 'minepreggo.passion.finish', 1);
    system.runTimeout(() => entity.isValid && sound(entity, 'minepreggo.passion.stream', 0.7), 12);
    system.runTimeout(() => entity.isValid && sound(entity, 'minepreggo.passion.throb', 1), 20);
  }
  particles(entity, 'minecraft:heart_particle', 10, 1.2);
  return true;
}

/**
 * How it ends: whether she is made pregnant, with how many (inside on a fertile day 9 in 10, else 3
 * in 10; pounding at the end, 1 in 3 for twins), or why not.
 * @returns {{ pregnant: boolean, babies: number, why: 'pulled_out' | 'not_this_time' | 'pregnant' }}
 */
export function passionOutcome(/** @type {Passion | undefined} */ passion) {
  if (!passion) return { pregnant: true, babies: 1, why: 'pregnant' };
  if (passion.pulledOut) return { pregnant: false, babies: 0, why: 'pulled_out' };
  if (Math.random() >= (passion.fertile ? 0.9 : 0.3)) return { pregnant: false, babies: 0, why: 'not_this_time' };
  return { pregnant: true, babies: passion.pace === 2 && Math.random() < 1 / 3 ? 2 : 1, why: 'pregnant' };
}
