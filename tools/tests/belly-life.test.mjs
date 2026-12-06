// A belly's life and nursing (packs/behavior/scripts/pregnancy/belly_life.js, nursing.js), and the
// pony mothers (tools/lib/furry.mjs) whose foals kick as little hooves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ItemStack, Mob, Player, startup, system, world } from './mock-server.mjs';
import '../../packs/behavior/scripts/main.js';
import { getRecord, setPhase, startPregnancy, tickMob } from '../../packs/behavior/scripts/mobs/system.js';
import { eat, measure, scan } from '../../packs/behavior/scripts/pregnancy/belly_life.js';
import { nurseMob } from '../../packs/behavior/scripts/pregnancy/nursing.js';
import { shownBelly, stuffedLevel } from '../../packs/behavior/scripts/pregnancy/belly_state.js';
import { MOTHER_KINDS } from '../../packs/behavior/scripts/generated/kinds.js';
import { KIND_LIST, kindIndex } from '../lib/crossbreed.mjs';
import { KINDS } from '../lib/kick-marks.mjs';
import { FURRY } from '../lib/furry.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
const overworld = world.getDimension('minecraft:overworld');
const text = (/** @type {unknown} */ m) => JSON.stringify(m);
startup();

const PONIES = ['pinkie_pie', 'twilight_sparkle', 'rainbow_dash', 'rarity', 'princess_cadance', 'cup_cake', 'queen_chrysalis', 'bat_pony'];

test('the pony mothers: grown mares, their foals kicking as hooves and foals\' heads, a baby of their own', () => {
  assert.ok(KIND_LIST.includes('foal') && KINDS.foal.print === 'ponyHoof' && KINDS.foal.head === 'foalHead');
  const ponies = FURRY.filter((g) => g.marks === 'foal');
  assert.deepEqual(ponies.map((g) => g.key), PONIES);
  for (const g of ponies) {
    const [made] = g.made();
    const bones = new Set(made.geometry.bones.map((/** @type {any} */ b) => b.name));
    assert.ok(bones.has('tail') && bones.has('ear_r') && bones.has('head'), `${g.key}: a pony's head and tail`);
    assert.ok(MOTHER_KINDS[`minepreggo:${g.key}`] === 'foal', `${g.key}: her foals`);
  }
  const lines = readFileSync(join(ROOT, 'packs/behavior/scripts/items/lines.js'), 'utf8');
  for (const key of PONIES) assert.match(lines, new RegExp(`item: '${key}'`), `${key}: her baby item`);
});

test('every mother and the player have the glow and nursing properties; the nursing animation cradles by every arm name', () => {
  for (const file of ['packs/behavior/entities/zombie_girl.json', 'packs/behavior/entities/player.json']) {
    const props = JSON.parse(readFileSync(join(ROOT, file), 'utf8'))['minecraft:entity'].description.properties;
    assert.deepEqual(props['minepreggo:glow'].range, [0, KIND_LIST.length], file);
    assert.equal(props['minepreggo:nursing'].type, 'bool', file);
  }
  const anim = JSON.parse(readFileSync(join(ROOT, 'packs/resource/animations/nursing.animation.json'), 'utf8')).animations['animation.minepreggo.nursing'];
  for (const bone of ['armR', 'armL', 'rightArm', 'leftArm', 'right_arm', 'rightarm', 'head']) assert.ok(anim.bones[bone], bone);
  const client = JSON.parse(readFileSync(join(ROOT, 'packs/resource/entity/player.entity.json'), 'utf8'))['minecraft:client_entity'].description;
  assert.ok(client.scripts.animate.some((/** @type {any} */ a) => a.mp_nursing === 'v.nursing'));
  assert.ok(client.scripts.pre_animation.includes("v.nursing = q.property('minepreggo:nursing');"));
  const rcs = JSON.parse(readFileSync(join(ROOT, 'packs/resource/render_controllers/player.render_controllers.json'), 'utf8')).render_controllers;
  assert.ok(String(rcs['controller.render.minepreggo.player_belly_custom_p5'].overlay_color.a).includes('v.glow_a'), 'her belly glows');
});

/** A tamed zombie girl, her owner by her (pregnant with `babies` at `phase`, unless none). */
function mother(/** @type {number} */ babies, phase = 6, name = 'Mira') {
  const owner = new Player(`Owner-${name}`);
  owner.location = { x: 300, y: 64, z: 300 };
  world.players.push(owner);
  const mob = new Mob('minepreggo:zombie_girl', { tamed: true });
  mob.location = { x: 301, y: 64, z: 300 };
  mob.nameTag = name;
  overworld.entities.push(mob);
  const record = getRecord(/** @type {any} */ (mob));
  record.data.owner = owner.id;
  if (babies) {
    assert.ok(startPregnancy(record, babies));
    const p = /** @type {any} */ (record.data.pregnancy);
    p.womb = Array(babies).fill(p.womb[0]);
    assert.ok(setPhase(record, Math.min(phase, p.lastPhase)));
  }
  const done = () => {
    overworld.entities.splice(overworld.entities.indexOf(mob), 1);
    world.players.splice(world.players.indexOf(owner), 1);
  };
  return { owner, mob, record, done };
}

test('the measuring tape and the womb scanner: her girth, her months, her babies; their heartbeats, her belly lit up, a printout', () => {
  const { owner, mob, done } = mother(3, 7);
  try {
    measure(owner, /** @type {any} */ (mob));
    const said = text(owner.messages.at(-1));
    assert.ok(said.includes('minepreggo.tape.mob') && said.includes('minepreggo.tape.along'), said);
    assert.ok(said.includes('"3"'), 'three babies');
    owner.inventory.push('minecraft:paper');
    scan(owner, /** @type {any} */ (mob));
    assert.ok(owner.messages.some((m) => text(m).includes('minepreggo.scan.count')));
    assert.ok(owner.messages.some((m) => text(m).includes('minepreggo.scan.monster')), 'zombie babies are little monsters');
    assert.ok(owner.inventory.includes('minepreggo:scan_printout') && !owner.inventory.includes('minecraft:paper'), 'the paper printed');
    tickMob(/** @type {any} */ (mob));
    assert.equal(mob.getProperty('minepreggo:glow'), kindIndex('zombie'), 'her belly glows in their colour');
  } finally {
    done();
  }
});

test('stuffing: food fills her belly past her needs, it shows bigger, and digests', () => {
  assert.equal(shownBelly(-1, 0), -1);
  assert.equal(shownBelly(-1, 2), 4);
  assert.equal(shownBelly(5, 2), 7);
  assert.equal(shownBelly(8, 3), 9);
  const { owner, mob, done } = mother(0, 0, 'Pia');
  try {
    assert.equal(eat(/** @type {any} */ (mob), 30), 2);
    assert.ok(owner.messages.some((m) => text(m).includes('minepreggo.stuffed.mob.2')));
    tickMob(/** @type {any} */ (mob));
    assert.equal(mob.getProperty('minepreggo:belly'), 'p4', 'her belly bulges');
    system.tick(20 * 150);
    assert.equal(stuffedLevel(mob.id), 0, 'digested');
  } finally {
    done();
  }
});

test('nursing: a mother with milk takes the baby, cradles it at her breast, and hands it back fed', () => {
  const { owner, mob, record, done } = mother(0, 0, 'Nell');
  try {
    owner.held = new ItemStack('minepreggo:baby_zombie_girl', 1);
    nurseMob(owner, record);
    assert.ok(owner.messages.some((m) => text(m).includes('minepreggo.nurse.mob.no_milk')), 'no milk without a birth');
    record.data.lactation = { level: 10, timer: 0, elapsed: 0 };
    nurseMob(owner, record);
    assert.equal(owner.held, undefined, 'she took the baby');
    assert.equal(record.data.nursing?.typeId, 'minepreggo:baby_zombie_girl');
    tickMob(/** @type {any} */ (mob));
    assert.equal(mob.getProperty('minepreggo:nursing'), true, 'her arms cradle it');
    system.tick(20 * 11);
    assert.equal(record.data.nursing, undefined);
    assert.ok(owner.inventory.includes('minepreggo:baby_zombie_girl'), 'back to you');
    assert.equal(record.data.lactation?.level, 8, 'her milk went down');
    assert.ok(owner.messages.some((m) => text(m).includes('minepreggo.nurse.mob.done')));
    tickMob(/** @type {any} */ (mob));
    assert.equal(mob.getProperty('minepreggo:nursing'), false);
  } finally {
    done();
  }
});
