// The scenes of 0.5.0 against the mocked game API: kicks and contractions through the Jenny Bed's
// intercourse scene and the Jenny port girls' own scenes, the belly scenes (rub, feel, an assisted
// birth with the babies caught by the helper), cuddling a baby, and the pose math they rest on.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InputButton, InputPermissionCategory, ItemStack, Mob, Player, emit, startup, system, world } from './mock-server.mjs';
import '../../packs/behavior/scripts/main.js';
import { STEP, endPregnancy, getRecord, setPhase, startPregnancy } from '../../packs/behavior/scripts/mobs/system.js';
import { BELLY_SCENE_TICKS, PUSH_TICKS, bellySceneOf, onSceneButton, openPregnancyMenu, pregnancyMenuBlock, startBellyScene } from '../../packs/behavior/scripts/jenny/belly_scenes.js';
import { femaleBusy, playerBusy, releaseStale } from '../../packs/behavior/scripts/jenny/occupancy.js';
import { heatOf, requestScene, sceneOf } from '../../packs/behavior/scripts/jenny/scenes.js';
import { inPortScene, portRhythmOf, startPortRhythm } from '../../packs/behavior/scripts/jenny/port.js';
import { CONTRACTIONS_FROM, KICKS_FROM, Rhythm, announce, nextBeat } from '../../packs/behavior/scripts/jenny/rhythm.js';
import { BABY, cuddle } from '../../packs/behavior/scripts/items/babies.js';
import { rotateBedrock, anglesForFront, eulerFromMat, matFromEuler } from '../lib/bedrock-math.mjs';
import { rigOf, solveAt, worldOf, pivotOf } from '../lib/pose-solve.mjs';
import { AUTHORED, NEUTRAL_RIG, LEGS, jennyRig } from '../lib/scene-poses.mjs';
import { poseAt } from '../lib/geo-render.mjs';

startup();
const overworld = world.getDimension('minecraft:overworld');
const flush = () => new Promise((resolve) => setImmediate(resolve));
const text = (/** @type {unknown} */ message) => JSON.stringify(message);
const near = (/** @type {number[]} */ a, /** @type {number[]} */ b, eps = 0.02) => a.every((v, k) => Math.abs(v - b[k]) < eps);

/** Moves a pregnancy to `phase` (the pregnancy's own phase and the one the client shows). */
function atPhase(/** @type {any} */ record, /** @type {number} */ phase) {
  record.data.pregnancy.lastPhase = Math.max(record.data.pregnancy.lastPhase, phase);
  assert.ok(setPhase(record, phase));
}

/** A pregnant female of `owner`'s, standing next to them, at `phase`. */
function pregnantFemale(/** @type {string} */ type, /** @type {Player} */ owner, /** @type {number} */ phase, babies = 2) {
  const mob = new Mob(type, { tamed: true });
  mob.location = { x: owner.location.x + 1, y: 64, z: owner.location.z };
  overworld.entities.push(mob);
  const record = getRecord(/** @type {any} */ (mob));
  record.data.owner = owner.id;
  startPregnancy(record, babies);
  atPhase(record, phase);
  return { mob, record };
}

test('the game turns bones the way the vanilla animations say: sneaking leans forward, riding splays the legs out, bob swings the arms out', () => {
  assert.ok(near(rotateBedrock([0, 1, 0], [30, 0, 0]), [0, 0.866, -0.5]), '+X tilts the top forward (-z)');
  assert.ok(near(rotateBedrock([0, 0, -1], [0, 30, 0]), [-0.5, 0, -0.866]), '+Y turns the front toward -x');
  assert.ok(near(rotateBedrock([0, 1, 0], [0, 0, 30]), [0.5, 0.866, 0]), '+Z tilts the top toward +x');
  // animation.player.riding.legs: rightleg [-81, 18, 0] about [-1.9, 12, 0] puts the foot forward and outward
  const foot = rotateBedrock([0, -12, 0], [-81, 18, 0]).map((v, k) => v + [-1.9, 12, 0][k]);
  assert.ok(near(foot, [-5.56, 10.12, -11.27], 0.05), `right foot ${foot}`);
  for (let i = 0; i < 200; i++) {
    const e = [(i * 37) % 360 - 180, ((i * 53) % 170) - 85, (i * 71) % 360 - 180];
    const back = matFromEuler(eulerFromMat(matFromEuler(e)));
    assert.ok(matFromEuler(e).every((row, r) => row.every((v, c) => Math.abs(v - back[r][c]) < 1e-9)), `euler round trip ${e}`);
  }
  for (const n of [[0.6, 0, -0.8], [-0.36, 0.48, -0.8], [0, -0.6, -0.8]]) assert.ok(near(rotateBedrock([0, 0, -1], anglesForFront(n)), n), `slab faces ${n}`);
});

test('a pose solved onto a Jenny-mod rig keeps its pelvis where the source puts it, and limbs where the source points them', () => {
  // a small hierarchical rig like the port's girls: a root, a trunk with a head and arms, legs on the root
  // (her forearm is modelled folded and turned straight by a cube rotation that cancels its bone's)
  const geometry = {
    bones: [
      { name: 'body', pivot: [0, 0, 0] },
      { name: 'upperBody', parent: 'body', pivot: [0, 11, 0] },
      { name: 'torso', parent: 'upperBody', pivot: [0, 16, 0] },
      { name: 'hip', parent: 'upperBody', pivot: [0, 16, 0] },
      { name: 'head', parent: 'torso', pivot: [0, 23, 0] },
      { name: 'armR', parent: 'torso', pivot: [-4, 23, 0], rotation: [0, 0, 20], cubes: [{ origin: [-5, 17, -1], size: [2, 6, 2] }] },
      { name: 'lowerArmR', parent: 'armR', pivot: [-4, 17, 0], rotation: [-140, 0, 0], cubes: [{ origin: [-5, 11, -1], size: [2, 6, 2], pivot: [-4, 17, 0], rotation: [140, 0, 0] }] },
      { name: 'armL', parent: 'torso', pivot: [4, 23, 0], rotation: [0, 0, -20] },
      { name: 'legR', parent: 'body', pivot: [-2, 11, 0] },
      { name: 'shinR', parent: 'legR', pivot: [-2, 6, 0] },
      { name: 'legL', parent: 'body', pivot: [2, 11, 0] },
      { name: 'shinL', parent: 'legL', pivot: [2, 6, 0] },
    ],
  };
  const rig = rigOf(geometry);
  const parts = jennyRig(geometry);
  assert.ok(parts);
  assert.equal(parts.mover, 'body');
  assert.deepEqual(parts.pelvis, ['legR', 'legL']);
  const source = { rig: NEUTRAL_RIG, poseAt: (/** @type {number} */ t) => poseAt(AUTHORED.scene_sit, t), pelvis: LEGS, trunk: 'body' };
  const pose = solveAt(source, { rig, neutral: {}, map: parts.map, pelvis: parts.pelvis, mover: parts.mover, scale: parts.scale, absolute: true, straighten: parts.straighten, limbs: parts.limbs }, 0);
  const world0 = worldOf(rig, pose);
  // sitting: the hips drop by the source's 9.8, scaled to her leg length (11 / 12)
  const hip = pivotOf(rig, world0, 'legR');
  assert.ok(Math.abs(hip[1] - (11 - 9.8 * (11 / 12))) < 0.01, `hip at ${hip[1]}`);
  // the right leg points forward: its foot is in front of the hip (-z) and at the hip's height
  const foot = world0.get('legR');
  const footAt = foot ? foot.R.map((row) => row[0] * -2 + row[1] * 0 + row[2] * 0).map((v, k) => v + foot.t[k]) : [];
  assert.ok(footAt.length === 3);
  const R = /** @type {any} */ (world0.get('legR')).R;
  const down = [R[0][1] * -1, R[1][1] * -1, R[2][1] * -1];
  assert.ok(down[2] < -0.95 && Math.abs(down[1]) < 0.1, `the thigh points forward ${down}`);
  // the forearm as it is seen (its cube, folded back by the cube rotation) is straight in line with
  // the upper arm: here that is the rest pose, so no rotation
  const seen = (/** @type {string} */ name) => {
    const w = /** @type {any} */ (world0.get(name)).R, d = /** @type {number[]} */ (parts.limbs[name]), n = Math.hypot(...d);
    return w.map((/** @type {number[]} */ row) => (row[0] * d[0] + row[1] * d[1] + row[2] * d[2]) / n);
  };
  assert.ok(near(seen('lowerArmR'), seen('armR')), `forearm ${seen('lowerArmR')} along the arm ${seen('armR')}`);
  const turn = matFromEuler(/** @type {number[]} */ (pose.lowerArmR.rotation));
  assert.ok(turn.every((row, r) => row.every((v, c) => Math.abs(v - (r === c ? 1 : 0)) < 1e-6)), `forearm channel ${pose.lowerArmR.rotation}`);
  // a forearm with no cubes to go by is held at no rotation at all (its rest bend cancelled)
  const bare = solveAt(source, { rig, neutral: {}, map: parts.map, pelvis: parts.pelvis, mover: parts.mover, scale: parts.scale, absolute: true, straighten: parts.straighten }, 0);
  assert.ok(near(/** @type {number[]} */ (bare.lowerArmR.rotation), [140, 0, 0]), `bare forearm ${bare.lowerArmR.rotation}`);
});

test('the scene rhythm: kicks from P3, contractions from P6, more often the hotter the scene, each lasting a few seconds', () => {
  assert.equal(nextBeat(KICKS_FROM - 1, 1, 0, () => 0).state, 'calm', 'nothing to feel yet');
  assert.equal(nextBeat(5, 0.3, 0, () => 0.05).state, 'kicking', 'no contractions before P6');
  assert.equal(nextBeat(CONTRACTIONS_FROM, 0.3, 0, () => 0.05).state, 'contraction');
  const beat = nextBeat(9, 1, 100, () => 0.5);
  assert.equal(beat.state, 'kicking');
  assert.equal(beat.kick, 2);
  assert.ok(beat.until >= 160 && beat.until <= 210);
  const rhythm = new Rhythm();
  assert.ok(rhythm.step(7, 0.5, 0, () => 0.9));
  assert.equal(rhythm.step(7, 0.5, 10, () => 0.9), undefined, 'a beat lasts');
  assert.ok(heatOf(0) < heatOf(600) && heatOf(600) < heatOf(900));
});

test('the Jenny Bed with a pregnant female: on all fours, her babies kick and her belly tightens through the scene, and all of it is hers again after', async () => {
  const owner = new Player('Lover');
  owner.location = { x: 30, y: 64, z: 30 };
  world.players.push(owner);
  const { mob, record } = pregnantFemale('minepreggo:humanoid_creeper_girl', owner, 7);
  const random = Math.random;
  Math.random = () => 0.05; // every beat is a contraction at P7 (then kicks once it is hot)
  try {
    requestScene(record, /** @type {any} */ (owner), { location: { x: 31, y: 64, z: 30 }, facing: 2 });
    assert.ok(sceneOf(/** @type {any} */ (mob)));
    system.tick(STEP * 2);
    assert.equal(mob.getProperty('minepreggo:pose'), 'scene');
    const seen = new Set();
    for (let t = 0; t < 1000; t += STEP) {
      system.tick(STEP);
      seen.add(mob.getProperty('minepreggo:scene'));
    }
    assert.ok(seen.has('contraction'), `scene states seen: ${[...seen]}`);
    assert.ok(owner.messages.some((m) => text(m).includes('minepreggo.scene.contraction')));
    system.tick(STEP * 3);
    assert.ok(!sceneOf(/** @type {any} */ (mob)));
    assert.equal(mob.getProperty('minepreggo:scene'), 'none');
    assert.notEqual(mob.getProperty('minepreggo:pose'), 'scene');
    assert.equal(record.data.pregnancy?.phase, 7, 'still the same pregnancy');
  } finally {
    Math.random = random;
    world.players.splice(world.players.indexOf(owner), 1);
    mob.isValid = false;
    emit(world.afterEvents.entityRemove, { removedEntityId: mob.id });
  }
});

test("a Jenny port girl's own scene: while it plays, her pregnant belly kicks on her and on the stage that plays it for her", () => {
  const watcher = new Player('Watcher');
  watcher.location = { x: 50, y: 64, z: 50 };
  world.players.push(watcher);
  const jenny = new Mob('fapcraft:jenny', { families: ['minepreggo_preggo_mob', 'jenny'] });
  jenny.location = { x: 51, y: 64, z: 50 };
  overworld.entities.push(jenny);
  const record = getRecord(/** @type {any} */ (jenny));
  startPregnancy(record, 1);
  atPhase(record, 5);
  const stage = new Mob('jhjenjava:jenny_stage', { families: ['jenny_stage'] });
  stage.location = { x: 52, y: 64, z: 50 };
  overworld.entities.push(stage);
  const random = Math.random;
  Math.random = () => 0.1; // kicks at P5
  try {
    emit(world.afterEvents.dataDrivenEntityTrigger, { entity: jenny, eventId: 'jhjenjava:start_doggy_action' });
    assert.ok(portRhythmOf(/** @type {any} */ (jenny)), 'her belly joins her scene');
    system.tick(STEP * 2);
    assert.equal(jenny.getProperty('minepreggo:scene'), 'kicking');
    assert.equal(stage.getProperty('minepreggo:scene'), 'kicking', 'the stage shows the kicks');
    assert.equal(stage.getProperty('minepreggo:belly'), 'p5');
    assert.ok(watcher.messages.some((m) => text(m).includes('minepreggo.scene.kick')));
    emit(world.afterEvents.dataDrivenEntityTrigger, { entity: jenny, eventId: 'jhjenjava:finish_stage' });
    assert.ok(!portRhythmOf(/** @type {any} */ (jenny)));
    assert.equal(stage.getProperty('minepreggo:scene'), 'none');
    system.tick(STEP * 2);
    assert.equal(jenny.getProperty('minepreggo:scene'), 'none');
    // a girl too early in her pregnancy feels nothing during a scene
    atPhase(record, 1);
    emit(world.afterEvents.dataDrivenEntityTrigger, { entity: jenny, eventId: 'jhjenjava:start_blowjob' });
    assert.ok(!portRhythmOf(/** @type {any} */ (jenny)));
  } finally {
    Math.random = random;
    world.players.splice(world.players.indexOf(watcher), 1);
    for (const e of [jenny, stage]) {
      e.isValid = false;
      emit(world.afterEvents.entityRemove, { removedEntityId: e.id });
    }
  }
});

test('feel the baby: both hands on her belly, the babies kick into them, and you count their heartbeats', () => {
  const owner = new Player('Feeler');
  owner.location = { x: 70, y: 64, z: 70 };
  world.players.push(owner);
  const { mob, record } = pregnantFemale('minepreggo:zombie_girl', owner, 6, 3);
  try {
    startBellyScene(record, /** @type {any} */ (owner), 'feel');
    assert.equal(owner.animations.at(-1)?.name, 'animation.minepreggo.scene.player_feel');
    assert.equal(owner.cameras.at(-1)?.preset, 'minecraft:free');
    assert.equal(owner.permissions.get(InputPermissionCategory.LateralMovement), false);
    system.tick(STEP * 2);
    assert.equal(mob.getProperty('minepreggo:pose'), 'scene_sit', 'she sits back on her hands');
    assert.equal(mob.getProperty('minepreggo:scene'), 'kicking');
    assert.ok(owner.messages.some((m) => text(m).includes('minepreggo.belly.feel_kick')));
    system.tick(BELLY_SCENE_TICKS.feel);
    assert.ok(!bellySceneOf(/** @type {any} */ (mob)));
    assert.ok(owner.messages.some((m) => text(m).includes('minepreggo.belly.heartbeats') && text(m).includes('"3"')), 'three heartbeats');
    assert.equal(owner.permissions.get(InputPermissionCategory.LateralMovement), true);
    assert.equal(owner.cameras.at(-1), 'clear');
    system.tick(STEP);
    assert.equal(mob.getProperty('minepreggo:scene'), 'none');
  } finally {
    world.players.splice(world.players.indexOf(owner), 1);
    mob.isValid = false;
    emit(world.afterEvents.entityRemove, { removedEntityId: mob.id });
  }
});

test("helping her give birth: every sneak press pushes with her, the babies are born into the helper's arms, jump stops", async () => {
  const owner = new Player('Midwife');
  owner.location = { x: 90, y: 64, z: 90 };
  world.players.push(owner);
  const { mob, record } = pregnantFemale('minepreggo:zombie_girl', owner, 7, 2);
  try {
    const p = /** @type {any} */ (record.data.pregnancy);
    p.pain = { type: 'PREBIRTH', duration: 600, severity: 0, elapsed: 0 };
    // the menu offers the birth only in labor
    owner.isSneaking = true;
    owner.formSelections = [0];
    emit(world.beforeEvents.playerInteractWithEntity, { player: owner, target: mob, itemStack: undefined, cancel: false });
    await flush();
    assert.equal(owner.forms.at(-1).buttons.length, 2, 'in labor: help with the birth, OK');
    owner.isSneaking = false;
    const scene = bellySceneOf(/** @type {any} */ (mob));
    assert.equal(scene?.kind, 'birth');
    assert.equal(owner.animations.at(-1)?.name, 'animation.minepreggo.scene.player_catch');
    assert.equal(owner.permissions.get(InputPermissionCategory.Sneak), undefined, 'sneak stays free to push');
    // pushes move the labor on
    for (let i = 0; i < 20; i++) {
      system.tick(5);
      onSceneButton(/** @type {any} */ (owner), InputButton.Sneak);
    }
    assert.ok(p.pain.type === 'BIRTH' || p.pain.elapsed >= 20 * PUSH_TICKS - PUSH_TICKS, `labor moved on (${p.pain.type} ${p.pain.elapsed})`);
    for (let i = 0; i < 400 && record.data.pregnancy; i++) {
      system.tick(5);
      onSceneButton(/** @type {any} */ (owner), InputButton.Sneak);
    }
    const babies = owner.inventory.filter((id) => id === 'minepreggo:baby_zombie');
    assert.equal(babies.length, 2, `both babies caught (${owner.inventory})`);
    assert.ok(owner.messages.some((m) => text(m).includes('minepreggo.birth.caught')));
    system.tick(STEP * 30);
    assert.ok(!bellySceneOf(/** @type {any} */ (mob)), 'over once the babies are born');
    assert.equal(record.birthHelper, undefined);
    assert.ok(owner.messages.some((m) => text(m).includes('minepreggo.belly.birth_done')), 'all born');
    assert.ok(!femaleBusy(mob.id) && !playerBusy(owner.id), 'both free again');
  } finally {
    world.players.splice(world.players.indexOf(owner), 1);
    mob.isValid = false;
    emit(world.afterEvents.entityRemove, { removedEntityId: mob.id });
  }
});

test('a stranger cannot open the pregnancy menu of your tamed female, a Jenny girl lets anyone, and jump ends a rub', async () => {
  const owner = new Player('Owner2');
  owner.location = { x: 110, y: 64, z: 110 };
  const stranger = new Player('Stranger2');
  stranger.location = { x: 110, y: 64, z: 111 };
  world.players.push(owner, stranger);
  const { mob, record } = pregnantFemale('minepreggo:ender_woman', owner, 4);
  try {
    stranger.isSneaking = true;
    emit(world.beforeEvents.playerInteractWithEntity, { player: stranger, target: mob, itemStack: undefined, cancel: false });
    await flush();
    assert.ok(stranger.messages.some((m) => text(m).includes('minepreggo.bed.not_yours')));
    startBellyScene(record, /** @type {any} */ (owner), 'rub');
    assert.equal(record.data.pregnancy?.phase, 4);
    onSceneButton(/** @type {any} */ (owner), InputButton.Jump);
    assert.ok(!bellySceneOf(/** @type {any} */ (mob)), 'jump stops it');
    assert.equal(owner.permissions.get(InputPermissionCategory.LateralMovement), true);
  } finally {
    world.players.splice(world.players.indexOf(owner), 1);
    world.players.splice(world.players.indexOf(stranger), 1);
    mob.isValid = false;
    emit(world.afterEvents.entityRemove, { removedEntityId: mob.id });
  }
});

test('babies are cuddled when used, and every baby item is one (not the duplication potion)', () => {
  const player = new Player('Parent');
  assert.ok(BABY.test('minepreggo:baby_human') && BABY.test('minepreggo:baby_jenny') && !BABY.test('minepreggo:baby_duplication_potion_1'));
  system.tick(40);
  emit(world.afterEvents.itemUse, { source: player, itemStack: new ItemStack('minepreggo:baby_zombie') });
  assert.ok(player.messages.some((m) => text(m).includes('minepreggo.baby.cuddle') && text(m).includes('item.minepreggo.baby_zombie')));
  assert.equal(cuddle(/** @type {any} */ (player), 'minepreggo:baby_zombie'), false, 'one cuddle a second');
});

test('every generated pose: each Jenny girl has her labor and scene poses and a baby, every family her scene poses (the monsters one of their own)', async () => {
  const { existsSync, readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const RP = new URL('../../packs/resource/', import.meta.url).pathname;
  const BP = new URL('../../packs/behavior/', import.meta.url).pathname;
  const json = (/** @type {string} */ f) => JSON.parse(readFileSync(f, 'utf8'));
  // our families: the pain controller enters the scene poses, each humanoid family has them solved onto her rig
  const pain = json(join(RP, 'animation_controllers/preggo_mob.animation_controllers.json')).animation_controllers['controller.animation.minepreggo.preggo_mob.pain'];
  for (const pose of ['scene', 'scene_sit']) {
    // the pose solved onto her body at her phase (each phase's belly sits on a body of its own)
    const played = pain.states[pose].animations;
    assert.deepEqual(played[0], { [`${pose}_pose`]: 'v.bp < 0' });
    for (let n = 0; n < played.length - 1; n++) assert.deepEqual(played[n + 1], { [`${pose}_pose_p${n}`]: `v.bp == ${n}` });
    assert.ok(pain.states.default.transitions.some((/** @type {any} */ t) => t[pose] === `v.pose == '${pose}'`));
  }
  const scenePoses = existsSync(join(RP, 'animations/minepreggo/scene_poses.animation.json')) ? json(join(RP, 'animations/minepreggo/scene_poses.animation.json')).animations : undefined;
  for (const family of ['zombie_girl', 'humanoid_creeper_girl', 'ender_woman', 'humanoid_slime_girl', 'monster_creeper_girl', 'monster_slime_girl']) {
    const d = json(join(RP, 'entity', `${family}.entity.json`))['minecraft:client_entity'].description;
    if (family.startsWith('monster_')) {
      // a monster body has one pose of her own for every belly size (relative to her rest, like the mod's)
      for (const pose of ['scene', 'scene_sit']) {
        for (const suffix of ['', ...Array.from({ length: 10 }, (_, p) => `_p${p}`)]) assert.equal(d.animations[`${pose}_pose${suffix}`], `animation.minepreggo.${family}.${pose}`, `${family} ${pose}${suffix}`);
        if (!scenePoses) continue;
        const animation = scenePoses[`animation.minepreggo.${family}.${pose}`];
        assert.ok(animation?.override_previous_animation && animation.bones.body && animation.bones.head, `${family} ${pose} replaces her idle on her body and head`);
        if (pose === 'scene') assert.equal(animation.animation_length, 0.52, 'rocking to the beat of the player animation');
      }
      continue;
    }
    assert.equal(d.animations.scene_pose, `animation.minepreggo.${family}.scene`);
    const phased = Object.keys(d.animations).filter((n) => /^scene_pose_p\d+$/.test(n));
    assert.ok(phased.length > 0, `${family} has her scene pose per phase body`);
    if (scenePoses) {
      for (const suffix of ['', ...phased.map((n) => n.slice('scene_pose'.length))]) {
        assert.equal(d.animations[`scene_pose${suffix}`], `animation.minepreggo.${family}.scene${suffix}`);
        const scene = scenePoses[`animation.minepreggo.${family}.scene${suffix}`];
        assert.ok(scene?.override_previous_animation && scene.bones.body && scene.bones.right_leg, `${family}${suffix}`);
        assert.equal(scene.animation_length, 0.52, 'rocking to the beat of the player animation');
      }
    }
  }
  const BIRTH_BONES = ['upperBody', 'head', 'armR', 'armL'];
  const girls = { jenny: 'jenny', bia: 'bia', slime: 'slime_girl', luna: 'luna', galath: 'galath', allie: 'allie', manglelie: 'manglelie', bee: 'bee', kobold: 'kobold', ellie: 'ellie' };
  for (const [file, slug] of Object.entries(girls)) {
    const client = join(RP, 'entity/jenny_port', `${file}.json`);
    if (!existsSync(client)) return; // the Jenny add-ons are not imported
    const d = json(client)['minecraft:client_entity'].description;
    const poses = json(join(RP, `animations/jenny_port/minepreggo/${slug}_poses.animation.json`)).animations;
    for (const pose of ['contraction', 'prebirth', 'birth', 'postbirth', 'scene', 'scene_sit', 'fetal_movement', 'belly_rubs']) {
      const animation = poses[`animation.minepreggo.jp_${slug}.${pose}`];
      assert.ok(animation, `${slug} ${pose}`);
      assert.equal(d.animations[`mp_pose_${pose}`], `animation.minepreggo.jp_${slug}.${pose}`);
      if (pose === 'birth') assert.ok(BIRTH_BONES.filter((b) => animation.bones[b]).length >= 2, `${slug} birth moves her`);
    }
    assert.ok(d.scripts.animate.includes('mp_pose_controller') && d.scripts.pre_animation.some((/** @type {string} */ l) => l.startsWith('v.jp_normal = ')));
    assert.ok(existsSync(join(BP, `items/jenny_port/minepreggo/baby_${slug}.json`)), `${slug}'s baby`);
    assert.ok(existsSync(join(RP, `textures/jenny_port/minepreggo/baby_${slug}.png`)), `${slug}'s baby icon`);
  }
  // the slime girl's dress and hat follow her body (a second chain of bones beside it)
  const slime = json(join(RP, 'animations/jenny_port/minepreggo/slime_girl_poses.animation.json')).animations['animation.minepreggo.jp_slime_girl.birth'];
  assert.deepEqual(slime.bones.dress, slime.bones.upperBody);
  assert.deepEqual(slime.bones.hat, slime.bones.head);
});

test('scenes never overlap: a second player choosing late, a female walking to the bed, a belly scene on a player already in one', async () => {
  const a = new Player('FirstA');
  a.location = { x: 130, y: 64, z: 130 };
  const b = new Player('SecondB');
  b.location = { x: 130, y: 64, z: 131 };
  world.players.push(a, b);
  const jenny = new Mob('fapcraft:jenny', { families: ['minepreggo_preggo_mob', 'jenny'] });
  jenny.location = { x: 131, y: 64, z: 130 };
  overworld.entities.push(jenny);
  const record = getRecord(/** @type {any} */ (jenny));
  startPregnancy(record, 1);
  atPhase(record, 4);
  try {
    // both open her menu before either chooses; the second choice finds her taken
    a.formSelections = [0];
    b.formSelections = [1];
    const first = openPregnancyMenu(/** @type {any} */ (a), record);
    const second = openPregnancyMenu(/** @type {any} */ (b), record);
    await Promise.all([first, second]);
    assert.equal(bellySceneOf(/** @type {any} */ (jenny))?.playerId, a.id);
    assert.ok(b.messages.some((m) => text(m).includes('minepreggo.bed.busy')), 'the late chooser is told she is busy');
    assert.equal(b.permissions.get(InputPermissionCategory.LateralMovement), undefined, 'and is never locked');
    assert.equal(startBellyScene(record, /** @type {any} */ (b), 'feel'), false);
    onSceneButton(/** @type {any} */ (a), InputButton.Jump);
    assert.ok(!femaleBusy(jenny.id));
    // a hold every second whatever tick the scene started on
    system.tick(3);
    startBellyScene(record, /** @type {any} */ (a), 'rub');
    jenny.teleports.length = 0;
    system.tick(65);
    assert.ok(jenny.teleports.length >= 2, `held in place (${jenny.teleports.length})`);
    onSceneButton(/** @type {any} */ (a), InputButton.Jump);
    // a female walking to the bed is taken: no belly scene for her or her player meanwhile
    const owner = new Player('Walker');
    owner.location = { x: 140, y: 64, z: 140 };
    world.players.push(owner);
    const { mob, record: ours } = pregnantFemale('minepreggo:zombie_girl', owner, 4);
    assert.equal(requestScene(ours, /** @type {any} */ (owner), { location: { x: 150, y: 64, z: 140 }, facing: 2 }), 'walking');
    assert.equal(startBellyScene(ours, /** @type {any} */ (owner), 'rub'), false, 'she is on her way to the bed');
    owner.isSneaking = true;
    emit(world.beforeEvents.playerInteractWithEntity, { player: owner, target: mob, itemStack: undefined, cancel: false });
    await flush();
    assert.ok(owner.messages.some((m) => text(m).includes('minepreggo.bed.player_busy')));
    world.players.splice(world.players.indexOf(owner), 1);
    emit(world.afterEvents.playerLeave, { playerId: owner.id });
    assert.ok(!femaleBusy(mob.id), 'the walk is given back when the player leaves');
    mob.isValid = false;
    emit(world.afterEvents.entityRemove, { removedEntityId: mob.id });
  } finally {
    world.players.splice(world.players.indexOf(a), 1);
    world.players.splice(world.players.indexOf(b), 1);
    jenny.isValid = false;
    emit(world.afterEvents.entityRemove, { removedEntityId: jenny.id });
  }
});

test('a player who leaves in the middle of a scene gets their input and camera back when they return', () => {
  const owner = new Player('Leaver');
  owner.location = { x: 160, y: 64, z: 160 };
  world.players.push(owner);
  const { mob, record } = pregnantFemale('minepreggo:zombie_girl', owner, 5);
  try {
    startBellyScene(record, /** @type {any} */ (owner), 'feel');
    assert.equal(owner.permissions.get(InputPermissionCategory.LateralMovement), false);
    world.players.splice(world.players.indexOf(owner), 1);
    emit(world.afterEvents.playerLeave, { playerId: owner.id });
    assert.ok(!bellySceneOf(/** @type {any} */ (mob)));
    // still locked (the game keeps it with the player), until they spawn again
    assert.equal(owner.permissions.get(InputPermissionCategory.LateralMovement), false);
    world.players.push(owner);
    emit(world.afterEvents.playerSpawn, { player: owner, initialSpawn: true });
    assert.equal(owner.permissions.get(InputPermissionCategory.LateralMovement), true);
    assert.equal(owner.cameras.at(-1), 'clear');
    assert.equal(releaseStale(/** @type {any} */ (owner)), false, 'only once');
  } finally {
    world.players.splice(world.players.indexOf(owner), 1);
    mob.isValid = false;
    emit(world.afterEvents.entityRemove, { removedEntityId: mob.id });
  }
});

test("a Jenny girl's belly joins only her intimate scenes, not a fight, a walk or a chat", () => {
  const jenny = new Mob('fapcraft:jenny', { families: ['minepreggo_preggo_mob', 'jenny'] });
  jenny.location = { x: 170, y: 64, z: 170 };
  overworld.entities.push(jenny);
  const record = getRecord(/** @type {any} */ (jenny));
  startPregnancy(record, 1);
  atPhase(record, 6);
  try {
    for (const event of ['jhjenjava:start_combat', 'jhjenjava:start_strip', 'jhjenjava:start_payment', 'jhjenjava:start_doggy_stage']) {
      emit(world.afterEvents.dataDrivenEntityTrigger, { entity: jenny, eventId: event });
      assert.ok(!portRhythmOf(/** @type {any} */ (jenny)), event);
    }
    emit(world.afterEvents.dataDrivenEntityTrigger, { entity: jenny, eventId: 'jhjenjava:start_boobjob' });
    assert.ok(portRhythmOf(/** @type {any} */ (jenny)), 'an intimate scene');
    emit(world.afterEvents.dataDrivenEntityTrigger, { entity: jenny, eventId: 'jhjenjava:finish_stage' });
    assert.ok(!portRhythmOf(/** @type {any} */ (jenny)));
  } finally {
    jenny.isValid = false;
    emit(world.afterEvents.entityRemove, { removedEntityId: jenny.id });
  }
});

test('her own scenes and the belly scenes never share her: none starts during the other, and hers ends ours', async () => {
  const player = new Player('Sharer');
  player.location = { x: 180, y: 64, z: 180 };
  world.players.push(player);
  const jenny = new Mob('fapcraft:jenny', { families: ['minepreggo_preggo_mob', 'jenny'] });
  jenny.location = { x: 181, y: 64, z: 180 };
  overworld.entities.push(jenny);
  const record = getRecord(/** @type {any} */ (jenny));
  startPregnancy(record, 1);
  atPhase(record, 5);
  const scene = (/** @type {string} */ eventId) => emit(world.afterEvents.dataDrivenEntityTrigger, { entity: jenny, eventId });
  try {
    scene('jhjenjava:start_doggy_action');
    assert.ok(inPortScene(/** @type {any} */ (jenny)));
    assert.equal(pregnancyMenuBlock(record, /** @type {any} */ (player)), 'minepreggo.bed.busy');
    assert.equal(startBellyScene(record, /** @type {any} */ (player), 'rub'), false);
    scene('jhjenjava:finish_stage');
    assert.ok(startBellyScene(record, /** @type {any} */ (player), 'rub'));
    // while we rub her, nobody opens anything else on her (her own menu included)
    const use = { player, target: jenny, itemStack: undefined, cancel: false };
    emit(world.beforeEvents.playerInteractWithEntity, use);
    assert.equal(use.cancel, true);
    // one of her scenes starts anyway (from her own script): ours gives way
    scene('jhjenjava:start_blowjob');
    system.tick(10);
    assert.ok(!bellySceneOf(/** @type {any} */ (jenny)), 'her scene ends ours');
    assert.equal(player.permissions.get(InputPermissionCategory.LateralMovement), true);
    scene('jhjenjava:finish_stage');
  } finally {
    world.players.splice(world.players.indexOf(player), 1);
    jenny.isValid = false;
    emit(world.afterEvents.entityRemove, { removedEntityId: jenny.id });
  }
});

test('a player who dies in a scene respawns free, a walk to the bed is called off through a portal, and one bed holds one scene', () => {
  const owner = new Player('Mortal');
  owner.location = { x: 200, y: 64, z: 200 };
  const other = new Player('Neighbour');
  other.location = { x: 200, y: 64, z: 205 };
  world.players.push(owner, other);
  const mine = new Mob('minepreggo:zombie_girl', { tamed: true });
  mine.location = { x: 201, y: 64, z: 200 };
  const theirs = new Mob('minepreggo:zombie_girl', { tamed: true });
  theirs.location = { x: 201, y: 64, z: 205 };
  overworld.entities.push(mine, theirs);
  const record = getRecord(/** @type {any} */ (mine));
  record.data.owner = owner.id;
  getRecord(/** @type {any} */ (theirs)).data.owner = other.id;
  const far = { location: { x: 215, y: 64, z: 200 }, facing: 2 };
  try {
    assert.equal(requestScene(record, /** @type {any} */ (owner), far), 'walking');
    assert.equal(requestScene(getRecord(/** @type {any} */ (theirs)), /** @type {any} */ (other), far), 'bed_taken', 'the bed is spoken for');
    // the player goes through a portal while she walks: the walk is off
    owner.dimension.id = 'minecraft:nether';
    system.tick(10);
    assert.ok(!femaleBusy(mine.id) && !playerBusy(owner.id), 'both free');
    assert.ok(mine.events.includes('minepreggo:leave_bed'));
    owner.dimension.id = 'minecraft:overworld';
    // a scene at the bed beside her; the player dies in it
    assert.equal(requestScene(record, /** @type {any} */ (owner), { location: { x: 201, y: 64, z: 201 }, facing: 2 }), 'now');
    assert.ok(sceneOf(/** @type {any} */ (mine)));
    emit(world.afterEvents.entityDie, { deadEntity: owner, damageSource: {} });
    assert.ok(!sceneOf(/** @type {any} */ (mine)), 'the scene is over');
    assert.equal(owner.cameras.at(-1), 'clear');
    assert.ok(!femaleBusy(mine.id) && !playerBusy(owner.id));
    // and the same in a belly scene
    startPregnancy(record, 1);
    atPhase(record, 4);
    assert.ok(startBellyScene(record, /** @type {any} */ (owner), 'rub'));
    emit(world.afterEvents.entityDie, { deadEntity: owner, damageSource: {} });
    assert.ok(!bellySceneOf(/** @type {any} */ (mine)));
    assert.equal(owner.permissions.get(InputPermissionCategory.LateralMovement), true);
  } finally {
    for (const p of [owner, other]) world.players.splice(world.players.indexOf(p), 1);
    for (const e of [mine, theirs]) {
      e.isValid = false;
      emit(world.afterEvents.entityRemove, { removedEntityId: e.id });
    }
  }
});

test('labor and after: the waters can be pushed through, one baby is spoken of as one, after the last baby she rests, and there must be room to kneel', () => {
  const owner = new Player('Doula');
  owner.location = { x: 220, y: 64, z: 220 };
  world.players.push(owner);
  const { mob, record } = pregnantFemale('minepreggo:zombie_girl', owner, 7, 1);
  const getBlock = overworld.getBlock;
  try {
    const p = /** @type {any} */ (record.data.pregnancy);
    p.pain = { type: 'WATER_BREAKING', duration: 1200, severity: 0, elapsed: 0 };
    assert.ok(startBellyScene(record, /** @type {any} */ (owner), 'birth'));
    system.tick(PUSH_TICKS);
    assert.ok(onSceneButton(/** @type {any} */ (owner), InputButton.Sneak), 'a push counts while the waters break');
    assert.ok(p.pain.elapsed >= PUSH_TICKS);
    // the last baby is out: one baby, so "her baby is born"
    endPregnancy(record, null);
    system.tick(10);
    assert.ok(!bellySceneOf(/** @type {any} */ (mob)));
    assert.ok(owner.messages.some((m) => text(m).includes('minepreggo.belly.birth_done_one')));
    assert.equal(announce({ state: 'kicking', until: 0, kick: 2 }, 1)?.key, 'minepreggo.scene.kick_hard_one');
    assert.equal(announce({ state: 'kicking', until: 0, kick: 2 }, 3)?.key, 'minepreggo.scene.kick_hard');
    // resting after the birth: nothing to rub or feel, and her scenes bring no kicks
    assert.ok(startPregnancy(record, 1));
    atPhase(record, 7);
    const q = /** @type {any} */ (record.data.pregnancy);
    q.womb = [];
    q.birth = null;
    q.pain = { type: 'POSTBIRTH', duration: 300, severity: 0, elapsed: 0 };
    assert.equal(pregnancyMenuBlock(record, /** @type {any} */ (owner)), 'minepreggo.belly.not_pregnant');
    assert.equal(startPortRhythm(/** @type {any} */ (mob)), false);
    // walled in: no room to kneel on either side
    endPregnancy(record, null);
    assert.ok(startPregnancy(record, 2));
    atPhase(record, 4);
    overworld.getBlock = ({ x, y, z }) => ({ x, y, z, isAir: false, isLiquid: false, typeId: 'minecraft:stone' });
    assert.equal(startBellyScene(record, /** @type {any} */ (owner), 'rub'), false);
    assert.ok(owner.messages.some((m) => text(m).includes('minepreggo.belly.no_room')));
    assert.ok(!femaleBusy(mob.id) && !playerBusy(owner.id), 'nothing taken');
  } finally {
    overworld.getBlock = getBlock;
    world.players.splice(world.players.indexOf(owner), 1);
    mob.isValid = false;
    emit(world.afterEvents.entityRemove, { removedEntityId: mob.id });
  }
});

test('crowning: the baby being born reaches the player model, and every mother has her crowning wired to her birth', async () => {
  const { playerVisuals } = await import('../../packs/behavior/scripts/player/body.js');
  const { existsSync, readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { BABY_PROPERTY, FAMILY_CROWNING, PLAYER_BABIES, crowningGeometry, simpleBaby } = await import('../lib/crowning.mjs');
  // the species of the baby being born, only during the birth itself
  const p = { phase: 7, pain: { type: 'BIRTH', severity: 0 }, birth: { baby: 'ZOMBIE', pushLevel: 1, pushesPerLevel: 28 }, symptoms: {}, daysByPhase: [1, 1, 1, 1, 1, 1, 1, 1], daysPassed: 0, timer: 0, womb: ['ZOMBIE'], father: 'ZOMBIE' };
  const record = /** @type {any} */ ({ pregnancy: p, gender: 'female', skin: 'custom', bellyRubTicks: 0, pushes: { count: 14 } });
  assert.equal(playerVisuals(record).baby, 'zombie');
  assert.equal(playerVisuals(record).pose, 'birth');
  p.pain = { type: 'PREBIRTH', severity: 0 };
  assert.equal(playerVisuals(record).baby, 'none');
  assert.ok(BABY_PROPERTY.values.length <= 16 && BABY_PROPERTY.values[0] === 'none');
  assert.deepEqual(BABY_PROPERTY.values.slice(1), PLAYER_BABIES.map(([species]) => species));
  // the geometry: her chain without cubes, the mount at the opening, the baby head first with its crown on the opening
  const doc = crowningGeometry({ id: 'geometry.test', chain: [{ name: 'body', pivot: [0, 24, 0] }], opening: [0, 12, -0.5], baby: simpleBaby({ uv: [0, 0], uv_size: [4, 4] }) })['minecraft:geometry'][0];
  const bone = (/** @type {string} */ name) => doc.bones.find((/** @type {any} */ b) => b.name === name);
  assert.ok(!bone('body').cubes);
  assert.deepEqual([bone('crowning').parent, bone('crowning_slide').parent, bone('crowning_baby').parent], ['body', 'crowning', 'crowning_slide']);
  assert.deepEqual(bone('crowning_baby').rotation, [180, 0, 0]);
  const head = bone('fetus_head').cubes[0];
  assert.equal(head.origin[1] + head.size[1], 12, 'the crown sits on the opening (before the turn about it)');
  // the generated wiring (when the mod is imported)
  const RP = new URL('../../packs/resource/', import.meta.url).pathname;
  const json = (/** @type {string} */ f) => JSON.parse(readFileSync(join(RP, f), 'utf8'));
  const pain = json('animation_controllers/preggo_mob.animation_controllers.json').animation_controllers['controller.animation.minepreggo.preggo_mob.pain'];
  // her birth pose (one per belly size: each phase model's rest pose is cancelled), then her own
  // crowning and her species' touch, all starting together so the pushes line up with the slide
  const phased = ['birth', ...[4, 5, 6, 7, 8, 9].map((p) => `birth_p${p}`)];
  assert.deepEqual(pain.states.birth.animations.slice(0, 7).map((/** @type {any} */ a) => Object.keys(a)[0]), phased);
  assert.deepEqual(pain.states.birth.animations.slice(7), ['crowning', 'birth_flair'], 'the crowning starts with her birth pose');
  const animations = json('animations/preggo_mob.animation.json').animations;
  // the player's crowning keeps the mod's rhythm (its legs-closed gate at 1.65 s)
  assert.ok(animations['animation.minepreggo.crowning'].bones.crowning_slide.position['1.65'], 'drawn back while her legs close');
  const births = json('animations/births.animation.json').animations;
  for (const [family, spec] of Object.entries(FAMILY_CROWNING)) {
    const d = json(`entity/${family}.entity.json`)['minecraft:client_entity'].description;
    // each mother crowns in her own rhythm, as long as her own birth loop
    assert.equal(d.animations.crowning, `animation.minepreggo.crowning.${family}`, family);
    assert.ok(births[d.animations.crowning]?.animation_length > 0, `${family}: her crowning has her birth's length`);
    assert.ok(births[`animation.minepreggo.${family}.birth_flair`], `${family}: her birth flair`);
    assert.ok(d.scripts.pre_animation.includes("v.crowning = (v.pose == 'birth') && v.push > 0.0;"), family);
    const rcs = d.render_controllers.filter((/** @type {any} */ rc) => typeof rc === 'object' && Object.keys(rc)[0].includes('_crowning'));
    assert.equal(rcs.length, spec.opening === 'navel' ? 6 : 1, family);
    if (existsSync(join(RP, 'models/entity/minepreggo/crowning'))) {
      for (const rc of rcs) {
        const key = Object.keys(rc)[0].replace(`controller.render.minepreggo.${family}_`, '');
        assert.ok(existsSync(join(RP, `models/entity/minepreggo/crowning/${family}_${key}.geo.json`)), `${family} ${key}`);
      }
    }
  }
  const player = json('entity/player.entity.json')['minecraft:client_entity'].description;
  const animate = player.scripts.animate.map((/** @type {any} */ a) => (typeof a === 'string' ? a : Object.keys(a)[0]));
  assert.equal(animate.indexOf('minepreggo_crowning'), animate.indexOf('minepreggo_labor_birth') + 1, 'next to her birth pose, on the same condition');
  assert.ok(player.render_controllers.some((/** @type {any} */ rc) => typeof rc === 'object' && 'controller.render.minepreggo.player_crowning_humanoid' in rc));
  const bp = JSON.parse(readFileSync(new URL('../../packs/behavior/entities/player.json', import.meta.url), 'utf8'))['minecraft:entity'].description.properties;
  assert.deepEqual(bp['minepreggo:baby'], BABY_PROPERTY);
  assert.ok(Object.keys(bp).length <= 32);
});

test("her babies' kicks give her one of several looks: sitting she holds her pose, ignores them or lies back; on her feet she may startle (never the Jenny Mod girls)", async () => {
  const { KICK_LOOKS, kickLookState, kickPickLines } = await import('../lib/scene-poses.mjs');
  const state = kickLookState({ animations: ['own', { sized: 'v.bp == 3' }], transitions: [] }, [['ignore'], undefined, [{ lie_p3: 'v.bp == 3' }]]);
  assert.deepEqual(state.on_entry, ['v.kick_pose = math.random_integer(0, 2);'], 'picked afresh each time she goes into it, from her own and the looks she has');
  assert.deepEqual(state.animations, [{ own: 'v.kick_pose == 0' }, { sized: '(v.bp == 3) && v.kick_pose == 0' }, { ignore: 'v.kick_pose == 1' }, { lie_p3: '(v.bp == 3) && v.kick_pose == 2' }]);
  assert.equal(kickLookState({ animations: ['own'] }, [undefined]).on_entry, undefined, 'without looks her state stays as it was');
  const lines = kickPickLines({ kicking_sit: 2 });
  assert.ok(lines.some((l) => l.includes('math.random_integer(0, ')) && lines.at(-1) === 'v.kick_was = v.kick_now;', 'an animate list picks as she goes into the pose');
  assert.deepEqual(KICK_LOOKS, { kicking_sit: ['kick_ignore', 'kick_lie'], fetal_movement: ['kick_startle'] });
  // our own females: in the shared pain controller
  const { readFileSync, existsSync, readdirSync } = await import('node:fs');
  const RP = new URL('../../packs/resource/', import.meta.url).pathname;
  const pain = JSON.parse(readFileSync(RP + 'animation_controllers/preggo_mob.animation_controllers.json', 'utf8')).animation_controllers['controller.animation.minepreggo.preggo_mob.pain'];
  assert.ok(pain.states.kicking_sit.on_entry && pain.states.kicking_sit.animations.some((/** @type {any} */ a) => 'kick_ignore_pose_p8' in a) && pain.states.kicking_sit.animations.some((/** @type {any} */ a) => 'kick_lie_pose_p8' in a));
  assert.ok(pain.states.fetal_movement.animations.some((/** @type {any} */ a) => 'kick_startle_pose_p8' in a));
  // the Jenny Mod girls keep their poses exactly as they were
  const jenny = RP + 'animation_controllers/jenny_port';
  if (existsSync(jenny)) for (const f of readdirSync(jenny)) assert.ok(!readFileSync(`${jenny}/${f}`, 'utf8').includes('kick_pose'), f);
});
