// Crossbred births (packs/behavior/scripts/pregnancy/cross_births.js): every father kind's birth is
// its own, a monster's kills the mother and a version of her of its kind takes her place.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Mob, Player, startup, system, world } from './mock-server.mjs';
import '../../packs/behavior/scripts/main.js';
import { enterBirth, getRecord, setPhase, startPregnancy, deliverNext, tickMob } from '../../packs/behavior/scripts/mobs/system.js';
import { CROSS_BIRTHS, TRANSFORMING } from '../../packs/behavior/scripts/pregnancy/cross_births.js';
import { KIND_LIST, MUTATION_OVERLAY, MUTATION_TINTS, kindIndex } from '../lib/crossbreed.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
const overworld = world.getDimension('minecraft:overworld');
const text = (/** @type {unknown} */ m) => JSON.stringify(m);
startup();

test('every kind has a birth of its own; the monsters transform her, with a tint and their messages', () => {
  const lang = readFileSync(join(ROOT, 'tools/lang/en_US.lang'), 'utf8');
  for (const kind of KIND_LIST) {
    const b = CROSS_BIRTHS[kind];
    assert.ok(b && b.labor && b.baby && b.end, `${kind}: its labor, babies and end`);
    assert.equal(!!b.rise, TRANSFORMING.includes(kind), `${kind}: only a monster's litter kills her`);
    assert.equal(!!MUTATION_TINTS[kind], TRANSFORMING.includes(kind), `${kind}: a version of her has its tint`);
    for (const key of [`minepreggo.cross.birth.${kind}`, `minepreggo.cross.birth.player.${kind}`, ...(b.rise ? [`minepreggo.cross.rise.${kind}`] : [])]) assert.match(lang, new RegExp(`^${key.replaceAll('.', '\\.')}=.+`, 'm'), key);
    if (b.rise) assert.ok(b.traits.length > 0, `${kind}: a version of her keeps its traits`);
  }
  const ends = KIND_LIST.map((k) => CROSS_BIRTHS[k].end.toString());
  assert.equal(new Set(ends).size, KIND_LIST.length, 'no two kinds end the same way');
});

test('every mother can become a version of her kind: the property, her tint lines and her render controllers', () => {
  const be = JSON.parse(readFileSync(join(ROOT, 'packs/behavior/entities/zombie_girl.json'), 'utf8'))['minecraft:entity'];
  assert.deepEqual(be.description.properties['minepreggo:mutation'].range, [0, KIND_LIST.length]);
  const player = join(ROOT, 'packs/behavior/entities/player.json');
  if (existsSync(player)) assert.equal(JSON.parse(readFileSync(player, 'utf8'))['minecraft:entity'].description.properties['minepreggo:mutation'], undefined, 'not the player');
  const ce = JSON.parse(readFileSync(join(ROOT, 'packs/resource/entity/zombie_girl.entity.json'), 'utf8'))['minecraft:client_entity'].description;
  assert.ok(ce.scripts.pre_animation.includes("v.mutation = q.property('minepreggo:mutation');"));
  assert.ok(ce.scripts.pre_animation.some((/** @type {string} */ l) => l.startsWith('v.mut_a = ') && l.includes(`v.mutation == ${kindIndex('creeper')}`)));
  const rc = JSON.parse(readFileSync(join(ROOT, 'packs/resource/render_controllers/zombie_girl.render_controllers.json'), 'utf8')).render_controllers;
  assert.ok(Object.values(rc).every((r) => JSON.stringify(r.overlay_color) === JSON.stringify(MUTATION_OVERLAY) || r.overlay_color), 'every one of hers is tinted');
});

/** A tamed zombie girl in labor with `babies` babies by a `sire` father, her owner by her. */
function inLabor(/** @type {string} */ sire, babies = 2, name = 'Luna') {
  const owner = new Player('Owner');
  owner.location = { x: 500, y: 64, z: 500 };
  if (!world.players.includes(owner)) world.players.push(owner);
  const mob = new Mob('minepreggo:zombie_girl', { tamed: true });
  mob.location = { x: 501, y: 64, z: 500 };
  mob.nameTag = name;
  overworld.entities.push(mob);
  const record = getRecord(/** @type {any} */ (mob));
  record.data.owner = owner.id;
  assert.ok(startPregnancy(record, babies, sire));
  const p = /** @type {any} */ (record.data.pregnancy);
  p.womb = Array(babies).fill(p.womb[0]);
  assert.ok(setPhase(record, p.lastPhase));
  enterBirth(record);
  return { owner, mob, record };
}

test("a creeper's litter: her belly explodes at the last baby, killing her, and a Creeper version of her takes her place", () => {
  const { owner, mob, record } = inLabor('creeper', 2);
  const bystander = new Mob('minecraft:cow', { families: ['cow'] });
  bystander.location = { x: 502, y: 64, z: 500 };
  overworld.entities.push(bystander);
  const hp = bystander.components['minecraft:health'].currentValue;
  try {
    assert.equal(deliverNext(record), false);
    assert.equal(mob.dropped.filter((id) => id === 'minecraft:gunpowder').length, 1, 'each creeper baby brings gunpowder');
    assert.equal(record.data.mutation, undefined, 'still herself before the last');
    assert.equal(deliverNext(record), true);
    assert.ok(mob.dropped.filter((id) => id.startsWith('minepreggo:baby_')).length === 2, 'both babies born first');
    assert.ok(bystander.components['minecraft:health'].currentValue < hp, 'the blast hurts what stands near');
    assert.ok(mob.effects.has('invisibility'), 'she is gone');
    assert.equal(record.data.mutation, 'creeper');
    assert.ok(owner.messages.some((m) => text(m).includes('minepreggo.cross.birth.creeper')));
    system.tick(80);
    assert.equal(mob.nameTag, 'Creeper Luna');
    assert.ok(owner.messages.some((m) => text(m).includes('minepreggo.cross.rise.creeper')));
    tickMob(/** @type {any} */ (mob));
    assert.equal(mob.getProperty('minepreggo:mutation'), kindIndex('creeper'), 'the client tints her');
    assert.ok(mob.effects.has('resistance'), 'its traits stay on her');
  } finally {
    overworld.entities.splice(overworld.entities.indexOf(bystander), 1);
    overworld.entities.splice(overworld.entities.indexOf(mob), 1);
  }
});

test("the other kinds' births end in their gifts, and she lives: a bunny's one more baby, a piglin's gold", () => {
  for (const [sire, gift] of /** @type {const} */ ([['bunny', 'minecraft:carrot'], ['piglet', 'minecraft:gold_ingot'], ['goblin', 'minecraft:emerald']])) {
    const { mob, record } = inLabor(sire, 2, '');
    try {
      deliverNext(record);
      deliverNext(record);
      assert.equal(record.data.mutation, undefined, `${sire}: she is herself`);
      assert.ok(!mob.effects.has('invisibility'));
      assert.ok(mob.dropped.includes(gift), `${sire}: ${gift}`);
      assert.equal(mob.dropped.filter((id) => id.startsWith('minepreggo:baby_')).length, sire === 'bunny' ? 3 : 2);
    } finally {
      overworld.entities.splice(overworld.entities.indexOf(mob), 1);
    }
  }
});

test('her own kind (no crossbreeding) gives birth as before', () => {
  const { mob, record } = inLabor('zombie', 1);
  try {
    deliverNext(record);
    assert.equal(record.data.mutation, undefined);
    assert.deepEqual(mob.dropped.filter((id) => !id.startsWith('minepreggo:baby_')), []);
  } finally {
    overworld.entities.splice(overworld.entities.indexOf(mob), 1);
  }
});
