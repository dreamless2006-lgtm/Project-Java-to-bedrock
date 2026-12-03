// Ellie's storyline, after "9 Months With Ellie" (its story: story/ellie_text.js). Ellie (the
// minepreggo:nine_months_ellie girl) lives on her own and wants a baby: meet her and she tells you so; help
// her and she is yours, and you get her phone. Take her to a doctor (any cleric villager): her exam, and
// her pregnancy starts. Each month of it (each phase from P1) brings her month's chapter (spend the day
// with her: her belly eased, hearts). Goblin Coins drop now and then from monsters you kill: give her all
// nine and the fertility goblins come (a crowd of babies). After the birth, her ending (the goblins' one
// if they came), and her phone's gallery opens. Her phone: Ed's calls, her story so far, her coins.
import { EquipmentSlot, GameMode, ItemStack, system, world } from '@minecraft/server';
import { ActionFormData } from '@minecraft/server-ui';
import { ELLIE } from './ellie_text.js';
import { duplicateBabies, getRecord, ownerOf, particles, rubBelly, startPregnancy } from '../mobs/system.js';

/** @typedef {import('@minecraft/server').Entity} Entity @typedef {import('@minecraft/server').Player} Player */
export const ELLIE_ID = 'minepreggo:nine_months_ellie';
const PHONE = 'minepreggo:ellie_phone';
const COIN = 'minepreggo:goblin_coin';
const COINS = 9;
const GOBLIN_BABIES = 8;
const DIMENSIONS = ['overworld', 'nether', 'the_end'];
/** Her story's progress, on her. */
const KEY = { met: 'ellie:met', doctor: 'ellie:doctor', month: 'ellie:month', coins: 'ellie:coins', goblins: 'ellie:goblins', ended: 'ellie:ended' };
const GALLERY = 'ellie:gallery';

const get = (/** @type {Entity} */ e, /** @type {string} */ key, /** @type {any} */ fallback) => {
  try {
    return e.getDynamicProperty(key) ?? fallback;
  } catch {
    return fallback;
  }
};
const put = (/** @type {Entity} */ e, /** @type {string} */ key, /** @type {any} */ value) => {
  try {
    e.setDynamicProperty(key, value);
  } catch {
    // gone
  }
};
/** One of the story's tracks to a player (when the build has the game's music). */
const music = (/** @type {Player} */ player, /** @type {'story' | 'home' | 'goblins'} */ track) => {
  try {
    player.playSound(`minepreggo.ellie.${track}`, { volume: 0.6 });
  } catch {
    // none
  }
};
/** Ellies in a story's scene now (one form at a time each). */
const busy = new Set();

/**
 * Shows the story's lines to a player, a few at a time; the last page's buttons are `buttons`.
 * @returns {Promise<number | undefined>} the button chosen on the last page
 */
async function tell(/** @type {Player} */ player, /** @type {string} */ title, /** @type {string[]} */ lines, /** @type {string[]} */ buttons = ['Close']) {
  const PAGE = 6;
  for (let at = 0; at < Math.max(1, lines.length); at += PAGE) {
    const last = at + PAGE >= lines.length;
    const form = new ActionFormData().title(title).body(lines.slice(at, at + PAGE).join('\n\n'));
    for (const button of last ? buttons : ['Next']) form.button(button);
    const answer = await form.show(/** @type {any} */ (player));
    if (answer.canceled) return undefined;
    if (last) return answer.selection;
  }
  return undefined;
}
/** Takes one of what the player holds (not in creative). */
function takeOne(/** @type {Player} */ player) {
  if (player.getGameMode() === GameMode.Creative) return;
  const slot = player.getComponent('minecraft:equippable')?.getEquipmentSlot(EquipmentSlot.Mainhand);
  const stack = slot?.getItem();
  if (!slot || !stack) return;
  if (stack.amount > 1) {
    stack.amount -= 1;
    slot.setItem(stack);
  } else slot.setItem(undefined);
}

// ---- meeting her ---------------------------------------------------------------------------------------------
/** Her own interactions before the rest (mobs/interact.js): meeting her, her Goblin Coins. */
export function ellieAction(/** @type {Player} */ player, /** @type {Entity} */ target, /** @type {string | undefined} */ item) {
  if (target.typeId !== ELLIE_ID || busy.has(target.id)) return undefined;
  if (!get(target, KEY.met, false)) return () => void meet(player, target).catch((error) => console.warn(`[minepreggo] ellie: ${error}`));
  if (item === COIN && ownerOf(getRecord(target))?.id === player.id) return () => void giveCoin(player, target).catch((error) => console.warn(`[minepreggo] ellie: ${error}`));
  return undefined;
}
async function meet(/** @type {Player} */ player, /** @type {Entity} */ ellie) {
  busy.add(ellie.id);
  try {
    music(player, 'story');
    const choice = await tell(player, 'Ellie', ELLIE.intro, ['Help her', 'Not now']);
    if (choice !== 0 || !ellie.isValid) return;
    put(ellie, KEY.met, true);
    try {
      ellie.getComponent('minecraft:tameable')?.tame(player);
    } catch {
      // already
    }
    const record = getRecord(ellie);
    record.data.owner = player.id;
    record.save();
    player.getComponent('minecraft:inventory')?.container?.addItem(new ItemStack(PHONE, 1));
    player.sendMessage({ translate: 'minepreggo.ellie.to_doctor' });
  } finally {
    busy.delete(ellie.id);
  }
}

// ---- the doctor, her months, her ending -------------------------------------------------------------------------
/** A cleric villager (her doctor) within a few blocks. */
const nearCleric = (/** @type {Entity} */ ellie) =>
  ellie.dimension.getEntities({ type: 'minecraft:villager_v2', location: ellie.location, maxDistance: 6 }).some((v) => {
    try {
      return /** @type {any} */ (v.getComponent('minecraft:variant'))?.value === 7;
    } catch {
      return false;
    }
  });
async function exam(/** @type {Player} */ owner, /** @type {Entity} */ ellie) {
  busy.add(ellie.id);
  try {
    put(ellie, KEY.doctor, true);
    music(owner, 'story');
    await tell(owner, 'Ellie: the doctor', ELLIE.exam);
    if (!ellie.isValid) return;
    const record = getRecord(ellie);
    if (!record.data.pregnancy) startPregnancy(record, get(ellie, KEY.goblins, false) ? GOBLIN_BABIES : 1);
    particles(ellie, 'minecraft:heart_particle', 6);
  } finally {
    busy.delete(ellie.id);
  }
}
async function chapter(/** @type {Player} */ owner, /** @type {Entity} */ ellie, /** @type {number} */ month) {
  busy.add(ellie.id);
  try {
    put(ellie, KEY.month, month);
    const record = getRecord(ellie);
    const lines = [...(ELLIE.months[month - 1] ?? [])];
    // (her checkup: how many she carries)
    const babies = 1 + (record.data.pregnancy?.womb?.length ?? 0);
    if (month === 8) lines.push(`(At her checkup she learns she is carrying ${babies === 1 ? 'one baby' : `${babies} babies`}.)`);
    const choice = await tell(owner, `Ellie: month ${month}`, lines, ['Spend the day with her', 'Later']);
    if (choice === 0 && ellie.isValid) {
      rubBelly(getRecord(ellie), 8);
      particles(ellie, 'minecraft:heart_particle', 8);
    }
  } finally {
    busy.delete(ellie.id);
  }
}
async function ending(/** @type {Player} */ owner, /** @type {Entity} */ ellie) {
  busy.add(ellie.id);
  try {
    put(ellie, KEY.ended, true);
    const goblins = get(ellie, KEY.goblins, false);
    music(owner, 'home');
    await tell(owner, goblins ? "Ellie: the goblins' ending" : 'Ellie: the end', goblins ? ELLIE.endB : ELLIE.endA);
    put(owner, GALLERY, true);
    owner.sendMessage({ translate: 'minepreggo.ellie.gallery' });
  } finally {
    busy.delete(ellie.id);
  }
}

// ---- the Goblin Coins ----------------------------------------------------------------------------------------
async function giveCoin(/** @type {Player} */ player, /** @type {Entity} */ ellie) {
  const coins = Math.min(COINS, get(ellie, KEY.coins, 0) + 1);
  takeOne(player);
  put(ellie, KEY.coins, coins);
  particles(ellie, 'minecraft:villager_happy', 4);
  player.onScreenDisplay.setActionBar({ translate: 'minepreggo.ellie.coin', with: [String(coins), String(COINS)] });
  if (coins < COINS || get(ellie, KEY.goblins, false)) return;
  // the fertility goblins of Goblintopia
  busy.add(ellie.id);
  try {
    put(ellie, KEY.goblins, true);
    music(player, 'goblins');
    const { x, y, z } = ellie.location;
    for (let i = 0; i < 4; i++) {
      try {
        ellie.dimension.spawnEntity('expandable_goblins:goblin_girl', { x: x + Math.cos(i * 1.6) * 2.5, y, z: z + Math.sin(i * 1.6) * 2.5 });
      } catch {
        // (no goblins in this build: the story tells of them all the same)
      }
    }
    particles(ellie, 'minecraft:totem_particle', 20);
    await tell(player, 'Ellie: the fertility goblins', ELLIE.goblins);
    const record = getRecord(ellie);
    if (record.data.pregnancy) for (let i = 0; i < GOBLIN_BABIES && 1 + (record.data.pregnancy?.womb?.length ?? 0) < GOBLIN_BABIES; i++) if (!duplicateBabies(record, 0)) break;
  } finally {
    busy.delete(ellie.id);
  }
}
// (a monster a player kills now and then drops one)
world.afterEvents.entityDie.subscribe(({ deadEntity, damageSource }) => {
  if (damageSource.damagingEntity?.typeId !== 'minecraft:player' || Math.random() >= 0.04) return;
  try {
    if (!deadEntity.getComponent('minecraft:type_family')?.hasTypeFamily('monster')) return;
    deadEntity.dimension.spawnItem(new ItemStack(COIN, 1), deadEntity.location);
  } catch {
    // gone
  }
});

// ---- her phone -------------------------------------------------------------------------------------------------
/** The player's Ellie (the nearest of those whose story is theirs). */
function ellieOf(/** @type {Player} */ player) {
  const mine = player.dimension.getEntities({ type: ELLIE_ID }).filter((e) => ownerOf(getRecord(e))?.id === player.id);
  return mine.sort((a, b) => dist(a, player) - dist(b, player))[0];
}
const dist = (/** @type {Entity} */ a, /** @type {Entity} */ b) => Math.hypot(a.location.x - b.location.x, a.location.y - b.location.y, a.location.z - b.location.z);
async function phone(/** @type {Player} */ player) {
  const ellie = ellieOf(player);
  const month = ellie ? get(ellie, KEY.month, 0) : 0;
  const gallery = !!player.getDynamicProperty(GALLERY);
  const coins = ellie ? get(ellie, KEY.coins, 0) : 0;
  const options = ['Call Ed', 'Her story so far', `Goblin Coins: ${coins} of ${COINS}`, ...(gallery ? ['Gallery: her endings'] : []), 'Close'];
  const form = new ActionFormData().title("Ellie's Phone").body(ellie ? (month ? `Month ${month} of her pregnancy.` : get(ellie, KEY.doctor, false) ? 'Waiting to see if it worked...' : 'Take her to a doctor: any cleric villager.') : 'Ellie is not nearby.');
  for (const o of options) form.button(o);
  const answer = await form.show(/** @type {any} */ (player));
  if (answer.canceled || answer.selection === undefined) return;
  const chosen = options[answer.selection];
  if (chosen === 'Call Ed') await tell(player, "Ellie's Phone: Ed", ELLIE.calls[Math.min(ELLIE.calls.length - 1, Math.floor(month / 3))] ?? ['No answer.']);
  else if (chosen === 'Her story so far') await tell(player, 'Ellie: her story', [...ELLIE.intro, ...(ellie && get(ellie, KEY.doctor, false) ? ELLIE.exam : []), ...ELLIE.months.slice(0, month).flat()]);
  else if (chosen.startsWith('Goblin')) await tell(player, 'Goblin Coins', [`${coins} of ${COINS}. Monsters drop them now and then; give them to Ellie.`]);
  else if (chosen.startsWith('Gallery')) await tell(player, 'Ellie: her endings', [...ELLIE.endA, '...', ...ELLIE.endB]);
}
world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
  if (itemStack?.typeId === PHONE && source?.typeId === 'minecraft:player') void phone(source).catch((error) => console.warn(`[minepreggo] ellie phone: ${error}`));
});

// ---- her story, as it comes ------------------------------------------------------------------------------------
system.runInterval(() => {
  for (const id of DIMENSIONS) {
    for (const ellie of world.getDimension(id).getEntities({ type: ELLIE_ID })) {
      if (busy.has(ellie.id) || !get(ellie, KEY.met, false)) continue;
      const record = getRecord(ellie);
      const owner = ownerOf(record);
      if (!owner || owner.dimension.id !== ellie.dimension.id || dist(owner, ellie) > 24) continue;
      const p = record.data.pregnancy;
      if (!p && !get(ellie, KEY.doctor, false) && nearCleric(ellie)) {
        void exam(owner, ellie).catch((error) => console.warn(`[minepreggo] ellie: ${error}`));
      } else if (p && p.pain?.type === 'POSTBIRTH' && get(ellie, KEY.month, 0) >= 1 && !get(ellie, KEY.ended, false)) {
        void ending(owner, ellie).catch((error) => console.warn(`[minepreggo] ellie: ${error}`));
      } else if (p && Math.min(9, p.phase) > get(ellie, KEY.month, 0)) {
        void chapter(owner, ellie, Math.min(9, get(ellie, KEY.month, 0) + 1)).catch((error) => console.warn(`[minepreggo] ellie: ${error}`));
      }
    }
  }
}, 60);
