// Crossbreeding (tools/lib/crossbreed.mjs, tools/gen/crossbreed.mjs, pregnancy/crossbreed.js).
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { CLASH_ID, crossMoveAnimations, fetalMovesId, miscarriageMovesId } from '../lib/birth-moves.mjs';
import { KIND_LIST, KIND_NAMES, crossAnimationKeys, crossController, pairRhythm } from '../lib/crossbreed.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
const json = (/** @type {string} */ p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

test('every pair of kinds sways and clashes at its own rhythm, A x B unlike B x A', () => {
  const seen = new Set();
  for (const a of KIND_LIST) for (const b of KIND_LIST) if (a !== b) seen.add(JSON.stringify(pairRhythm(a, b)));
  assert.equal(seen.size, KIND_LIST.length * (KIND_LIST.length - 1));
  for (const k of KIND_LIST) assert.ok(KIND_NAMES[k], `${k} has a name`);
});

test('every kind has everyday and miscarriage movements of its own, and the clash moves every kick', () => {
  const all = /** @type {Record<string, any>} */ (crossMoveAnimations());
  const texts = new Set();
  for (const k of KIND_LIST) {
    for (const id of [fetalMovesId(k), miscarriageMovesId(k)]) {
      assert.ok(all[id]?.bones?.front_kick, id);
      texts.add(JSON.stringify(all[id].bones));
    }
    assert.match(JSON.stringify(all[miscarriageMovesId(k)]), /\* 0\.35\)/, `${k}: slowed in a miscarriage`);
  }
  assert.equal(texts.size, KIND_LIST.length * 2, 'no two alike');
  for (const bone of ['front_kick', 'left_kick', 'right_kick', 'top_kick', 'bottom_kick']) assert.match(JSON.stringify(all[CLASH_ID].bones[bone]), /v\.clash/);
});

test('the crossbred controller plays both natures for every father kind', () => {
  const c = /** @type {any} */ (crossController());
  const keys = crossAnimationKeys('kitten');
  for (const k of KIND_LIST) {
    const names = c.states[k].animations.map((/** @type {object} */ a) => Object.keys(a)[0]);
    assert.deepEqual(names, ['cross_fetal_self', `cross_fetal_${k}`, `cross_birth_${k}`, `cross_birth_navel_${k}`, `cross_misc_${k}`, 'cross_clash']);
    for (const n of names) assert.ok(keys[n], `${n} is mapped`);
  }
  assert.equal(keys.cross_fetal_self, fetalMovesId('kitten'));
  assert.equal(keys.misc_moves, miscarriageMovesId('kitten'));
});

test('every mother is wired: the sire property, the crossbred lines, the controller; the potions exist', () => {
  const kinds = readFileSync(join(ROOT, 'packs/behavior/scripts/generated/kinds.js'), 'utf8');
  assert.match(kinds, /"minepreggo:zombie_girl": "zombie"/);
  const zombie = json('packs/resource/entity/zombie_girl.entity.json')['minecraft:client_entity'].description;
  assert.ok(zombie.scripts.animate.includes('cross_controller'));
  assert.ok(zombie.scripts.pre_animation.includes("v.sire = q.property('minepreggo:sire');"));
  assert.ok(zombie.scripts.pre_animation.includes('v.kind_self = 2;'));
  assert.equal(zombie.animations.misc_moves, miscarriageMovesId('zombie'));
  const bp = json('packs/behavior/entities/zombie_girl.json')['minecraft:entity'];
  assert.deepEqual(bp.description.properties['minepreggo:sire'].range, [0, KIND_LIST.length]);
  assert.ok(json('packs/behavior/entities/player.json')['minecraft:entity'].description.properties['minepreggo:sire']);
  for (const k of KIND_LIST) {
    const item = json(`packs/behavior/items/potions/crossbreeding_potion_${k}.json`)['minecraft:item'];
    assert.deepEqual(item.components['minepreggo:crossbreeding_potion'], { sire: k });
    assert.ok(existsSync(join(ROOT, `packs/resource/textures/port/crossbreeding_potion_${k}.png`)));
  }
  assert.ok(readdirSync(join(ROOT, 'packs/resource/animation_controllers')).includes('crossbreed.animation_controllers.json'));
});
