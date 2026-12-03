// Crossbreeding (tools/lib/crossbreed.mjs, tools/gen/crossbreed.mjs, pregnancy/crossbreed.js).
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { CLASH_ID, CROSS_PHASES, crossMoveAnimations, crossMovesId, miscarriageMovesId } from '../lib/birth-moves.mjs';
import { KIND_LIST, KIND_NAMES, crossAnimationKeys, crossController, crossPose, pairRhythm } from '../lib/crossbreed.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
const json = (/** @type {string} */ p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

test('every pair has its own rhythm, paces and split of the kicks, A x B unlike B x A', () => {
  const seen = new Set();
  for (const a of KIND_LIST) for (const b of KIND_LIST) if (a !== b) seen.add(JSON.stringify(pairRhythm(a, b)));
  assert.equal(seen.size, KIND_LIST.length * (KIND_LIST.length - 1));
  for (const k of KIND_LIST) assert.ok(KIND_NAMES[k], `${k} has a name`);
});

// Every pair's movements, played as the game plays them (its lines, its controller state, every
// layer by weight) and sampled over a quarter of a minute: no two pairs may move alike, nor any
// pair like a mother of her own litter.
const ROOM = Object.fromEntries(['front_kick', 'left_kick', 'right_kick', 'top_kick', 'bottom_kick'].map((b, i) => [b, { x: 0.2 + 0.1 * i, y: 0.3, z: 1.2 + 0.2 * i }]));
const TIMES = Array.from({ length: 30 }, (_, i) => 0.37 + i * 0.5);
const signature = (/** @type {Parameters<typeof crossPose>[0]} */ o, /** @type {number[]} */ times = TIMES) =>
  times.map((t) => Object.entries(crossPose({ ...o, t, misc_t: o.pose === 'miscarriage' ? t : 0 })).sort(([x], [y]) => x.localeCompare(y)).map(([, p]) => [...p.position, ...p.rotation].map((n) => n.toFixed(2)).join(' ')).join('|')).join('/');

for (const [label, pose, navel] of /** @type {const} */ ([['everyday', 'fetal_movement', false], ['labor', 'birth', false], ['a navel labor', 'birth', true], ['a miscarriage', 'miscarriage', false]])) {
  test(`every one of the 240 pairs moves its own way in ${label}`, () => {
    /** @type {Map<string, string>} */
    const seen = new Map();
    for (const mother of KIND_LIST) {
      if (pose !== 'fetal_movement') seen.set(signature({ mother, pose, navel, room: ROOM }), `${mother} (her own)`);
      for (const sire of KIND_LIST) {
        if (sire === mother) continue;
        const sig = signature({ mother, sire, pose, navel, room: ROOM });
        assert.ok(/[1-9]/.test(sig), `${mother} x ${sire}: moves`);
        assert.ok(!seen.has(sig), `${mother} x ${sire} moves like ${seen.get(sig)}`);
        seen.set(sig, `${mother} x ${sire}`);
      }
    }
  });
}

test('every kind has movements of its own as either nature and in a miscarriage, and the clash moves every kick', () => {
  const all = /** @type {Record<string, any>} */ (crossMoveAnimations());
  const texts = new Set();
  for (const k of KIND_LIST) {
    for (const id of [miscarriageMovesId(k), ...CROSS_PHASES.flatMap((ph) => [crossMovesId(k, 'self', ph), crossMovesId(k, 'sire', ph)])]) {
      assert.ok(all[id]?.bones?.left_kick, id);
      texts.add(JSON.stringify(all[id].bones));
    }
    assert.match(JSON.stringify(all[miscarriageMovesId(k)]), /\* 0\.40\)/, `${k}: slowed in a miscarriage`);
    assert.ok(!all[crossMovesId(k, 'sire', 'birth_navel')].bones.front_kick, `${k}: a navel birth leaves the front kick to the navel`);
  }
  assert.equal(texts.size, KIND_LIST.length * (1 + CROSS_PHASES.length * 2), 'no two alike');
  for (const bone of ['front_kick', 'left_kick', 'right_kick', 'top_kick', 'bottom_kick']) assert.match(JSON.stringify(all[CLASH_ID].bones[bone]), /v\.clash/);
});

test('the crossbred controller plays both natures for every father kind', () => {
  const c = /** @type {any} */ (crossController());
  const keys = crossAnimationKeys('kitten');
  for (const k of KIND_LIST) {
    const names = c.states[k].animations.map((/** @type {object} */ a) => Object.keys(a)[0]);
    assert.deepEqual(names, ['cross_self_fetal', `cross_fetal_${k}`, 'cross_self_birth', `cross_birth_${k}`, 'cross_self_birth_navel', `cross_birth_navel_${k}`, 'cross_self_misc', `cross_misc_${k}`, 'cross_clash']);
    for (const n of names) assert.ok(keys[n], `${n} is mapped`);
  }
  assert.equal(keys.cross_self_fetal, crossMovesId('kitten', 'self', 'fetal'));
  assert.equal(keys.cross_fetal_zombie, crossMovesId('zombie', 'sire', 'fetal'));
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
