// The babies' movements as their own shapes (tools/lib/kick-marks.mjs).
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { KINDS, PARTS, kindOf, markKicks } from '../lib/kick-marks.mjs';
import { birthMoveAnimations, birthMovesId } from '../lib/birth-moves.mjs';

const RP = new URL('../../packs/resource/', import.meta.url).pathname;

test('every kind of baby has its parts, and each model its kind', () => {
  for (const [kind, parts] of Object.entries(KINDS)) for (const part of Object.values(parts)) assert.ok(PARTS[part]?.length >= 2, `${kind}: ${part}`);
  assert.equal(kindOf('geometry.minepreggo.zombie_girl_p8'), 'zombie');
  assert.equal(kindOf('geometry.minepreggo.husky_girl_belly_p8'), 'puppy');
  assert.equal(kindOf('wendering_trader_girl_wide'), 'baby');
  assert.equal(kindOf('girlmob_enderman_girl_burst'), 'ender');
  assert.equal(kindOf('geometry.minepreggo.player_body_predefined_p8'), 'baby');
});

test('a box belly\'s kick becomes its shape at the cube\'s front, once', () => {
  const doc = { 'minecraft:geometry': [{ description: { identifier: 'geometry.test', texture_width: 64, texture_height: 64 }, bones: [
    { name: 'belly', pivot: [0, 12, 0], cubes: [{ origin: [-5, 8, -12], size: [10, 8, 10], uv: [0, 0] }] },
    ...['front', 'left', 'right', 'top', 'bottom'].map((w, i) => ({ name: `${w}_kick`, parent: 'belly', pivot: [i - 2, 12, -9], cubes: [{ origin: [i - 4, 10, -11], size: [4, 4, 4], uv: [5, 32] }] })),
  ] }] };
  assert.equal(markKicks(doc, 'creeper'), 5);
  const bones = doc['minecraft:geometry'][0].bones;
  for (const kick of bones.filter((b) => /kick$/.test(b.name))) {
    assert.ok(kick.cubes.length >= 4, kick.name);
    assert.equal(Math.min(...kick.cubes.map((c) => c.origin[2])), -11, `${kick.name} reaches as far as its cube did`);
    for (const c of kick.cubes) assert.ok(c.origin[0] >= -5 && c.origin[0] + c.size[0] <= 5, `${kick.name} stays on the belly`);
  }
  assert.equal(markKicks(doc, 'creeper'), 0, 'marked once');
});

test('the imported bellies carry their marks', () => {
  for (const [file, bone] of [['models/entity/minepreggo/zombie_girl_p8.geo.json', 'front_kick'], ['models/entity/minepreggo/player_body_predefined_p8.geo.json', 'front_kick']]) {
    if (!existsSync(join(RP, file))) continue;
    const g = JSON.parse(readFileSync(join(RP, file), 'utf8'))['minecraft:geometry'][0];
    assert.ok(g.bones.find((/** @type {any} */ b) => b.name === bone)?.cubes?.length >= 4, `${file}: ${bone}`);
  }
});

test('every kind of baby moves its own way in labor, within its room', () => {
  const all = /** @type {Record<string, any>} */ (birthMoveAnimations());
  const seen = new Set();
  for (const kind of Object.keys(KINDS)) {
    const anim = all[birthMovesId(kind)];
    const navel = all[birthMovesId(kind, true)];
    assert.ok(anim?.loop && Object.keys(anim.bones).length === 5, kind);
    assert.ok(navel && !navel.bones.front_kick && Object.keys(navel.bones).length === 4, `${kind}: a navel birth leaves the front kick to the navel`);
    for (const [bone, ch] of Object.entries(anim.bones)) assert.ok(String(ch.position[2]).startsWith(`-(v.k_${bone}_z + 1.0) * (`), `${kind} ${bone} crosses its room`);
    const text = JSON.stringify(anim.bones);
    assert.ok(!seen.has(text), `${kind} moves like another kind`);
    seen.add(text);
  }
  // the importers' entities play their kind's
  const entity = (/** @type {string} */ f) => JSON.parse(readFileSync(join(RP, 'entity', f), 'utf8'))['minecraft:client_entity'].description.animations;
  if (existsSync(join(RP, 'entity/zombie_girl.entity.json'))) assert.equal(entity('zombie_girl.entity.json').birth_moves, birthMovesId('zombie'));
  if (existsSync(join(RP, 'entity/monster_creeper_girl.entity.json'))) assert.equal(entity('monster_creeper_girl.entity.json').birth_moves_navel, birthMovesId('creeper', true));
});
