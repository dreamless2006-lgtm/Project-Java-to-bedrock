// Breastfeeding. A baby is an item (never a mob), and its mother nurses it:
//   - a woman player with milk (after a birth, or late in a pregnancy) uses a hungry baby she holds:
//     she cradles it at her breast (minepreggo:nursing: her arms cradle it, the baby in her hand at her
//     chest) for ten seconds, its little gulps, until it drinks its fill and falls asleep
//   - a baby given to a mother you tamed who has milk: she takes it in her arms and nurses it (her
//     arms cradle it, the girls made for us hold it swaddled at their breast), then hands it back
// A nursed baby is fed for a quarter of a day, grows up sooner, and its mother's milk goes down (her
// lactation, or her pregnancy's milking need, relieved).
import { EquipmentSlot, ItemStack, system, world } from '@minecraft/server';
import { BABY, BORN } from '../items/babies.js';
import { clampLevel } from './state.js';
import { getRecord as playerRecord, actionbar } from './system.js';
import { dropItem, nameOf, particles, playSound, records as mobRecords } from '../mobs/system.js';

const FED = 'minepreggo:fed';
/** How long a feed lasts, in seconds, and how long a baby stays fed, in ticks. */
const SECONDS = 10;
const FED_TICKS = 6000;
/** A nursed baby grows up this much sooner (items/babies.js GROWING_TICKS). */
const GROWS = 3000;
const MILK = 2;

/** @typedef {import('@minecraft/server').Player} Player */

/** Players nursing now: player id to the slot of the baby and the seconds left. */
const nursing = new Map();
/** Whether a player nurses now (player/body.js: the minepreggo:nursing property). */
export const isNursing = (/** @type {string} */ id) => nursing.has(id);

const isHungry = (/** @type {ItemStack} */ stack) => {
  const fed = stack.getDynamicProperty(FED);
  return typeof fed !== 'number' || world.getAbsoluteTime() - fed >= FED_TICKS || world.getAbsoluteTime() < fed;
};
/** The baby fed: stamped, grown a little nearer to grown up, asleep. */
function fed(/** @type {ItemStack} */ stack) {
  try {
    stack.setDynamicProperty(FED, world.getAbsoluteTime());
    const born = stack.getDynamicProperty(BORN);
    if (typeof born === 'number') stack.setDynamicProperty(BORN, born - GROWS);
    stack.setLore(['§7Fed and fast asleep']);
  } catch {
    // not a stack that keeps properties
  }
  return stack;
}
const babyName = (/** @type {ItemStack} */ stack) => (stack.nameTag ? { text: stack.nameTag } : { translate: `item.${stack.typeId.replace(':', '.')}` });

// ---- the player --------------------------------------------------------------------------------------------
/** Her milk: whether she has it, and taking some. */
function playerMilk(/** @type {ReturnType<typeof playerRecord>} */ record, take = false) {
  const p = record.pregnancy;
  if (p && p.phase >= 2 && p.milking >= MILK) {
    if (take) p.milking = clampLevel(p.milking - MILK * 2);
    return true;
  }
  const lactation = record.female.lactation;
  if (lactation && lactation.level >= MILK) {
    if (take) lactation.level = clampLevel(lactation.level - MILK);
    return true;
  }
  return false;
}
/** The baby a player uses (items/babies.js): she nurses it if she can; returns whether this took the use. */
export function nurse(/** @type {Player} */ player, /** @type {ItemStack} */ stack) {
  const record = playerRecord(player);
  if (record.gender !== 'female' || !BABY.test(stack.typeId) || player.isSneaking) return false;
  if (nursing.has(player.id)) return true;
  if (!isHungry(stack)) return false;
  if (!playerMilk(record)) {
    actionbar(player, 'minepreggo.nurse.no_milk');
    return true;
  }
  nursing.set(player.id, { slot: player.selectedSlotIndex, typeId: stack.typeId, left: SECONDS });
  player.sendMessage({ translate: 'minepreggo.nurse.start', with: { rawtext: [babyName(stack)] } });
  return true;
}
function tickPlayerNursing(/** @type {Player} */ player, /** @type {{ slot: number, typeId: string, left: number }} */ feed) {
  const slot = player.getComponent('minecraft:equippable')?.getEquipmentSlot(EquipmentSlot.Mainhand);
  const stack = slot?.getItem();
  if (!slot || !stack || stack.typeId !== feed.typeId || player.selectedSlotIndex !== feed.slot) {
    nursing.delete(player.id);
    actionbar(player, 'minepreggo.nurse.moved');
    return;
  }
  // its little gulps
  try {
    player.dimension.playSound('random.drink', player.location, { volume: 0.25, pitch: 1.7 + Math.random() * 0.2 });
  } catch {
    // unloaded
  }
  if (--feed.left > 0) return;
  nursing.delete(player.id);
  const record = playerRecord(player);
  playerMilk(record, true);
  slot.setItem(fed(stack));
  player.addEffect('regeneration', 100, { amplifier: 0, showParticles: false });
  player.sendMessage({ translate: 'minepreggo.nurse.done', with: { rawtext: [babyName(stack)] } });
  particlesAt(player, 'minecraft:heart_particle', 3);
}
function particlesAt(/** @type {import('@minecraft/server').Entity} */ e, /** @type {string} */ id, count = 1) {
  const { x, y, z } = e.location;
  for (let i = 0; i < count; i++) {
    try {
      e.dimension.spawnParticle(id, { x: x + (Math.random() - 0.5) * 0.6, y: y + 1.3 + Math.random() * 0.4, z: z + (Math.random() - 0.5) * 0.6 });
    } catch {
      // unloaded
    }
  }
}

// ---- a mob mother -----------------------------------------------------------------------------------------------
/** @param {import('../mobs/state.js').MobRecord} record */
function mobMilk(record, take = false) {
  const { data } = record;
  const p = data.pregnancy;
  if (p && p.phase >= 2 && p.milking >= MILK) {
    if (take) p.milking = clampLevel(p.milking - MILK * 2);
    return true;
  }
  if (data.lactation && data.lactation.level >= MILK) {
    if (take) data.lactation.level = clampLevel(data.lactation.level - MILK);
    return true;
  }
  return false;
}
/** A player gives the baby in their hand to a mother they tamed (mobs/interact.js chooseAction): she nurses it. */
export function nurseMob(/** @type {Player} */ player, /** @type {import('../mobs/state.js').MobRecord} */ record) {
  const { entity, data } = record;
  const name = nameOf(entity);
  if (data.nursing) return player.onScreenDisplay.setActionBar({ translate: 'minepreggo.nurse.mob.busy', with: { rawtext: [name] } });
  if (!mobMilk(record)) return player.onScreenDisplay.setActionBar({ translate: 'minepreggo.nurse.mob.no_milk', with: { rawtext: [name] } });
  const slot = player.getComponent('minecraft:equippable')?.getEquipmentSlot(EquipmentSlot.Mainhand);
  const stack = slot?.getItem();
  if (!slot || !stack || !BABY.test(stack.typeId)) return;
  if (!isHungry(stack)) return player.onScreenDisplay.setActionBar({ translate: 'minepreggo.nurse.full', with: { rawtext: [babyName(stack)] } });
  const born = stack.getDynamicProperty(BORN);
  data.nursing = { typeId: stack.typeId, ...(typeof born === 'number' ? { born } : {}), ...(stack.nameTag ? { name: stack.nameTag } : {}), giver: player.id, left: SECONDS };
  slot.setItem();
  record.save();
  player.sendMessage({ translate: 'minepreggo.nurse.mob.start', with: { rawtext: [name, babyName(stack)] } });
}
/** The baby she nursed, as an item again (fed). */
function babyOf(/** @type {{ typeId: string, born?: number, name?: string }} */ n) {
  const stack = new ItemStack(n.typeId, 1);
  if (n.name) stack.nameTag = n.name;
  try {
    if (n.born !== undefined) stack.setDynamicProperty(BORN, n.born);
  } catch {
    // not a stack that keeps properties
  }
  return stack;
}
/** @param {import('../mobs/state.js').MobRecord} record */
function tickMobNursing(record) {
  const { entity, data } = record;
  const n = /** @type {{ typeId: string, born?: number, name?: string, giver: string, left: number }} */ (data.nursing);
  if (Math.random() < 0.5) playSound(entity, 'random.drink', 0.25);
  if (--n.left > 0) {
    record.dirty = true;
    return;
  }
  data.nursing = undefined;
  mobMilk(record, true);
  const baby = fed(babyOf(n));
  // back to whoever gave it, if they are near; else she lays it down at her feet
  const giver = world.getEntity(n.giver);
  const near = giver && giver.dimension.id === entity.dimension.id && (giver.location.x - entity.location.x) ** 2 + (giver.location.z - entity.location.z) ** 2 < 16 * 16;
  const left = near ? /** @type {Player} */ (giver).getComponent('minecraft:inventory')?.container?.addItem(baby) : baby;
  if (left) dropItem(entity, left, true);
  particles(entity, 'minecraft:heart_particle', 3);
  if (near) /** @type {Player} */ (giver).sendMessage({ translate: 'minepreggo.nurse.mob.done', with: { rawtext: [nameOf(entity), babyName(baby)] } });
  record.save();
}

system.runInterval(() => {
  for (const player of world.getPlayers()) {
    const feed = nursing.get(player.id);
    if (feed) tickPlayerNursing(player, feed);
  }
  for (const record of mobRecords.values()) {
    if (record.data.nursing && record.entity.isValid) tickMobNursing(record);
  }
}, 20);

// (a mother who dies with a baby at her breast: it is laid down where she fell)
world.afterEvents.entityDie.subscribe(({ deadEntity }) => {
  const record = mobRecords.get(deadEntity.id);
  let n = record?.data.nursing;
  try {
    n ??= JSON.parse(String(deadEntity.getDynamicProperty('minepreggo:mob') ?? '{}')).nursing;
  } catch {
    // no record of her
  }
  if (!n) return;
  if (record) record.data.nursing = undefined;
  try {
    deadEntity.dimension.spawnItem(fed(babyOf(n)), deadEntity.location);
  } catch {
    // unloaded
  }
});
world.afterEvents.playerLeave.subscribe(({ playerId }) => void nursing.delete(playerId));

