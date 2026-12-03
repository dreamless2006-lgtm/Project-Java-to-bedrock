// The one belly-rendering path proven in game, as data shared by tools/gen-belly-render.mjs (our
// own females and the player) and tools/import-jenny.mjs (the Jenny Mod Java Port's girls): the
// entity properties the scripts write, the enum belly property compared as a string in Molang, the
// pre_animation lines every pregnant body needs, the per-size kick room lines the clamped kick
// animations read, the belly animation controller, and the set_property-only phase events.
import { KICK_BONES, kickRoom } from './kick-clamp.mjs';
import { LABOR, NOT_LABOR, birthMovesId, miscarriageMovesId } from './birth-moves.mjs';

export const MOD = 'minepreggo';
export const FAMILY_TAG = 'minepreggo_preggo_mob';
export const PHASES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
export const BELLY_VALUES = ['none', ...PHASES.map((p) => `p${p}`)];
export const POSES = ['none', 'morning_sickness', 'fetal_movement', 'kicking_sit', 'contraction', 'back_pain', 'water_breaking', 'prebirth', 'birth', 'postbirth', 'miscarriage', 'belly_rubs', 'incapacitated', 'scene', 'scene_sit', 'scene_back'];
/**
 * What her belly does during a scene (the Jenny Bed's, a belly scene, or one of the Jenny port
 * girls' own): nothing special, calm, a burst of kicks, or a contraction tightening it. The scripts
 * drive it in bursts; the client eases each in and out.
 */
export const SCENE_STATES = ['none', 'calm', 'kicking', 'contraction'];
export const SCENE_PROPERTY = { type: 'enum', values: SCENE_STATES, default: 'none', client_sync: true };

/** The belly size the client renders: written by the scripts next to the phase, like the pose. */
export const BELLY_PROPERTY = { type: 'enum', values: BELLY_VALUES, default: 'none', client_sync: true };
/** Every property of a pregnant female (DESIGN.md); write the file with writeEntityJson so 0.0 stays a float literal. */
export const MINEPREGGO_PROPERTIES = {
  [`${MOD}:phase`]: { type: 'int', range: [-1, 9], default: -1, client_sync: true },
  [`${MOD}:pose`]: { type: 'enum', values: POSES, default: 'none', client_sync: true },
  [`${MOD}:kick`]: { type: 'int', range: [0, 2], default: 0, client_sync: true },
  [`${MOD}:growth`]: { type: 'float', range: [0.0, 1.0], default: 0.0, client_sync: true },
  [`${MOD}:savage`]: { type: 'bool', default: false, client_sync: true },
  [`${MOD}:belly`]: BELLY_PROPERTY,
  [`${MOD}:scene`]: SCENE_PROPERTY,
};

/** The belly animations of the mod (BellyAnimation) plus the port's push layers, by the short names the controller plays. */
export const BELLY_ANIMATIONS = {
  belly_low: `animation.${MOD}.belly.low_belly_inflation`,
  belly_medium: `animation.${MOD}.belly.medium_belly_inflation`,
  belly_high: `animation.${MOD}.belly.high_belly_inflation`,
  belly_growth: `animation.${MOD}.belly_growth`,
  ...Object.fromEntries(PHASES.filter((p) => p >= 3).flatMap((p) => ['i', 'ii', 'iii'].map((s) => [`fetal_p${p}_${s}`, `animation.${MOD}.belly.fetal_movement_p${p}_${s}`]))),
  belly_hidden: `animation.${MOD}.belly_hidden`,
  fetal_push: `animation.${MOD}.fetal_push`,
  birth_push: `animation.${MOD}.birth_push`,
  // The port's own kicks: expression-driven pulses of the kick cubes to just beyond the skin (the
  // mod's keyframed kicks are seconds apart inside long loops whose timing a controller cannot
  // restart, so on their own they are rarely seen).
  kick_i: `animation.${MOD}.kick_i`,
  kick_ii: `animation.${MOD}.kick_ii`,
  kick_iii: `animation.${MOD}.kick_iii`,
  // The belly tightening in waves while she has a contraction (or one comes during a scene).
  contraction_wave: `animation.${MOD}.contraction_wave`,
  // Her babies' movements in labor, their kind's own (tools/lib/birth-moves.mjs; a girl's own baby's
  // unless her importer says otherwise).
  birth_moves: birthMovesId('baby'),
  birth_moves_navel: birthMovesId('baby', true),
  // her babies' last movements in a miscarriage (tools/gen/crossbreed.mjs gives every mother her kind's)
  misc_moves: miscarriageMovesId('baby'),
};

/** Molang: the belly size as a number from the enum property, -1 when none. */
export function bellyIndex(/** @type {string} */ property) {
  let expr = '-1';
  for (const p of [...PHASES].reverse()) expr = `(${property} == 'p${p}' ? ${p} : ${expr})`;
  return expr;
}

/** Seconds a frame may count for when easing (a hitch or a long pause must not jump a whole fade). */
const DT = 'math.clamp(q.delta_time, 0.0, 0.1)';

/**
 * The kick and contraction state of a female for the belly controller, with eased weights so a
 * burst of kicks or a contraction fades in and out instead of snapping: v.kicking and v.kick (the
 * strength), v.contracting, and v.kick_w / v.cw going 0..1 over about a second / two seconds.
 * In a scene (v.scene, minepreggo:scene) the scripts choose the bursts; the sitting pose of a
 * hostile incapacitation still kicks on its own.
 */
export function kickStateLines() {
  return [
    `v.scene = q.property('${MOD}:scene');`,
    "v.kicking = v.pose == 'fetal_movement' || v.pose == 'kicking_sit' || (v.pose == 'incapacitated' && v.scene == 'none') || v.pose == 'prebirth' || v.pose == 'birth' || v.scene == 'kicking';",
    "v.kick = (v.pose == 'incapacitated' && v.scene == 'none') ? 1 : v.kick;",
    // the strength last kicked with stays while the kicks fade out (the property drops at once)
    'v.kick_shown = v.kicking ? v.kick : v.kick_shown;',
    "v.contracting = v.pose == 'contraction' || v.pose == 'prebirth' || (v.pose == 'incapacitated' && v.scene == 'none') || v.scene == 'contraction';",
    `v.kick_w = math.clamp(v.kick_w + (v.kicking ? 1.6 : -1.1) * ${DT}, 0.0, 1.0);`,
    `v.cw = math.clamp(v.cw + (v.contracting ? 0.6 : -0.45) * ${DT}, 0.0, 1.0);`,
    'v.kick_grow = 1.0;',
    ...kickShareLines('v'),
  ];
}

/** The player's version (her variables are named variable.mp_*; she has no scenes of her own). */
export function playerKickStateLines() {
  return [
    "variable.kicking = variable.mp_pose == 'fetal_movement' || variable.mp_pose == 'kicking_sit' || variable.mp_pose == 'prebirth' || variable.mp_pose == 'birth';",
    'variable.kick_shown = variable.kicking ? variable.mp_kick : variable.kick_shown;',
    "variable.contracting = variable.mp_pose == 'contraction' || variable.mp_pose == 'prebirth';",
    `variable.kick_w = math.clamp(variable.kick_w + (variable.kicking ? 1.6 : -1.1) * ${DT}, 0.0, 1.0);`,
    `variable.cw = math.clamp(variable.cw + (variable.contracting ? 0.6 : -0.45) * ${DT}, 0.0, 1.0);`,
    'variable.kick_grow = 1.0;',
    ...kickShareLines('variable'),
  ];
}

/**
 * The babies' movements: each kick cube of the strength moves in five ways that take turns on a
 * 30 s cycle of the entity's own clock (each bone at its own point of the cycle, so the belly is
 * rarely doing one thing): a kick (a broad bump out and back), a roll (the baby turning: a soft
 * bulge that slides across the belly), a stretch (a push held for a moment), hiccups (small
 * rhythmic jolts) and a flutter (quick little pokes). Each first crosses the cube's measured room to
 * the skin (v.k_<bone>_z) and then rises at most its bulge beyond it, so every movement shows and
 * none stretches far out of the belly; the roll slides only within the room the cube has sideways.
 * Expression-only: nothing to restart.
 */
const MOVEMENTS = [
  // [name, share of the bulge, Molang 0..1 of the movement over time (phi: the bone's phase)]
  ['kick', 1.0, (/** @type {number} */ f, /** @type {string} */ phi) => `math.pow(math.max(0.0, math.sin(q.life_time * ${f.toFixed(1)} + ${phi})), 3.0)`],
  ['roll', 0.6, (/** @type {number} */ _f, /** @type {string} */ phi) => `(0.5 + 0.5 * math.sin(q.life_time * 72.0 + ${phi}))`],
  ['stretch', 0.85, (/** @type {number} */ _f, /** @type {string} */ phi) => `math.clamp(1.6 * math.sin(q.life_time * 90.0 + ${phi}) - 0.5, 0.0, 1.0)`],
  ['hiccups', 0.35, () => 'math.pow(math.max(0.0, math.sin(q.life_time * 330.0)), 10.0)'],
  ['flutter', 0.45, (/** @type {number} */ _f, /** @type {string} */ phi) => `math.pow(math.max(0.0, math.sin(q.life_time * 260.0 + ${phi} * 2.0)), 4.0)`],
];
/** Seconds each movement lasts in the cycle (with a one-second fade in and out). */
export const MOVEMENT_SECONDS = 6;

/** strength -> [bone, degrees per second of its kick, phase, bulge beyond the skin, growth, drift, offset in the cycle (s)] */
const PULSES = {
  kick_i: [['front_kick', 80, 0, 0.7, 0.18, 0.3, 0], ['right_kick', 80, 200, 0.6, 0.14, 0.25, 13]],
  kick_ii: [['front_kick', 100, 0, 0.8, 0.22, 0.35, 0], ['left_kick', 100, 120, 0.75, 0.2, 0.3, 9], ['right_kick', 100, 240, 0.75, 0.2, 0.3, 19]],
  kick_iii: [['front_kick', 125, 0, 1.0, 0.26, 0.4, 0], ['left_kick', 125, 72, 0.95, 0.24, 0.35, 7], ['right_kick', 125, 144, 0.95, 0.24, 0.35, 14], ['top_kick', 125, 216, 0.9, 0.22, 0.3, 21], ['bottom_kick', 125, 288, 0.9, 0.22, 0.3, 26]],
};
const CYCLE = MOVEMENTS.length * MOVEMENT_SECONDS;

/**
 * A character's own way of moving inside her (the default: none): the order her babies' five
 * movements take turns in (kick, roll, stretch, hiccups, flutter), how fast her babies move, and how
 * far each movement rises beyond the skin.
 * @typedef {{ name: string, order?: number[], rate?: number, emphasis?: number[] }} KickStyle
 */

/**
 * Movement i of a pulsing bone at the moment: its window in the cycle times its motion, 0..1 (the
 * windows take turns, so at most one is above 0).
 * @param {number} f @param {number} phase @param {number} offset @param {KickStyle} [style]
 */
function movementTerms(f, phase, offset, style) {
  const phi = Number(phase).toFixed(1);
  const rate = style?.rate ?? 1;
  const clock = rate === 1 ? 'q.life_time' : `(q.life_time * ${rate.toFixed(2)})`;
  const t = `math.mod(${clock} + ${Number(offset).toFixed(1)}, ${CYCLE.toFixed(1)})`;
  const slot = (/** @type {number} */ i) => (style?.order ? style.order.indexOf(i) : i);
  const weight = (/** @type {number} */ i) => `math.clamp(math.min(${t} - ${(slot(i) * MOVEMENT_SECONDS).toFixed(1)}, ${((slot(i) + 1) * MOVEMENT_SECONDS).toFixed(1)} - ${t}), 0.0, 1.0)`;
  const motion = (/** @type {number} */ i) => MOVEMENTS[i][2](Number(f), phi).replaceAll('q.life_time', clock);
  return { phi, clock, term: (/** @type {number} */ i) => `${weight(i)} * ${motion(i)}` };
}

/**
 * The pre_animation lines giving each kick bone's share of the babies' movements at the moment
 * (v.kp_<bone>, 0..1, for the strength shown), by which the keyframed kicks of the mod give way
 * (tools/lib/kick-clamp.mjs): the two would otherwise add up and carry the cube twice its room, far
 * out of the belly. 0 while she is not kicking. (q.life_time reads the same clock in the pulses: the
 * time since the entity's animations began.)
 * @param {string} [prefix] the variable prefix of the body ('v' or 'variable')
 * @param {KickStyle} [style] her own movements (those of kickPulseAnimations(style))
 */
export function kickShareLines(prefix = 'v', style = undefined) {
  // (whole while she kicks, for a bone that has a pulse at the strength shown: the game refuses a
  // client entity whose Molang runs to thousands of characters, which the pulses' own terms did)
  void style;
  return KICK_BONES.map((bone) => {
    const has = Object.values(PULSES).map((bones) => (bones.some(([name]) => name === bone) ? '1.0' : '0.0'));
    const pick = has.every((h) => h === has[0]) ? has[0] : `(${prefix}.kick_shown == 0 ? ${has[0]} : (${prefix}.kick_shown == 1 ? ${has[1]} : ${has[2]}))`;
    // (in labor her babies' own movements move every kick, and a crossbred litter's always: the
    // keyframed kicks give way wholly)
    const pose = prefix === 'variable' ? 'variable.mp_pose' : `${prefix}.pose`;
    return `${prefix}.kp_${bone} = ${prefix}.kick_w > 0.0 ? ((${pose} == 'prebirth' || ${pose} == 'birth'${prefix === 'v' ? ' || v.cross > 0.0' : ''}) ? 1.0 : ${pick}) : 0.0;`;
  });
}

/**
 * The babies' movements (animation.minepreggo.kick_i/ii/iii), or a character's own (her style:
 * animation.minepreggo.<style name>.kick_i/ii/iii, played under the same short names).
 * @param {KickStyle} [style]
 */
export function kickPulseAnimations(style = undefined) {
  const emphasis = (/** @type {number} */ i) => style?.emphasis?.[i] ?? 1;
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const [name, bones] of Object.entries(PULSES)) {
    /** @type {Record<string, unknown>} */
    const channels = {};
    for (const [bone, f, phase, bulge, grow, drift, offset] of bones) {
      const { phi, clock, term } = movementTerms(Number(f), Number(phase), Number(offset), style);
      const outward = MOVEMENTS.map(([, share], i) => `(v.k_${bone}_z + ${(Number(bulge) * Number(share) * emphasis(i)).toFixed(2)}) * ${term(i)}`).join(' + ');
      // the roll slides across within the cube's own room sideways; the kick drifts a little
      const across = `math.clamp(v.k_${bone}_x + 0.4, 0.15, 1.2) * math.sin(${clock} * 25.0 + ${phi}) * ${term(1)}`;
      const along = `${Number(drift).toFixed(2)} * math.sin(${clock} * ${(Number(f) * 0.31).toFixed(1)} + ${phi}) * ${term(0)}`;
      // (v.kick_grow: how much a kick swells, set by every body that kicks; a smooth shell's patch swells less)
      const swell = `${Number(grow).toFixed(2)} * v.kick_grow * (${(emphasis(0)).toFixed(2)} * ${term(0)} + ${(0.5 * emphasis(2)).toFixed(2)} * ${term(2)} + ${(0.3 * emphasis(4)).toFixed(2)} * ${term(4)})`;
      const lengthen = `${Number(grow).toFixed(2)} * v.kick_grow * (${(emphasis(0)).toFixed(2)} * ${term(0)} + ${(0.9 * emphasis(2)).toFixed(2)} * ${term(2)} + ${(0.3 * emphasis(4)).toFixed(2)} * ${term(4)})`;
      channels[bone] = {
        position: [across, along, `-(${outward})`],
        scale: [`1.0 + ${swell}`, `1.0 + ${lengthen}`, '1.0'],
      };
    }
    out[style ? `animation.${MOD}.${style.name}.${name}` : `animation.${MOD}.${name}`] = { loop: true, bones: channels };
  }
  return out;
}

/**
 * The contraction wave: while v.cw rises (a contraction, labor before the birth, or one during a
 * scene) the belly firms up in slow waves of six seconds: it lifts, rounds forward and narrows a
 * little, then eases off. Expression-only; at v.cw = 0 it changes nothing.
 */
/**
 * No pose at all: the scene pose of a body that keeps its own stance in a scene (the monsters). The
 * game refuses an animation without a bone (and with it every animation of its file), so it turns
 * the body by nothing.
 */
export const NO_POSE = { [`animation.${MOD}.no_pose`]: { loop: true, bones: { body: { rotation: [0, 0, 0] } } } };

export function contractionWaveAnimation() {
  const w = '(v.cw * (0.5 - 0.5 * math.cos(q.life_time * 60.0)))';
  return {
    [`animation.${MOD}.contraction_wave`]: {
      loop: true,
      bones: {
        belly: {
          position: [0, `0.45 * ${w}`, `-0.3 * ${w}`],
          scale: [`1.0 - 0.03 * ${w}`, `1.0 + 0.035 * ${w}`, `1.0 + 0.07 * ${w}`],
        },
      },
    },
  };
}

/**
 * The pre_animation lines a pregnant body needs for the belly controller: the phase and pose from
 * the properties, the belly size (from the enum, else the phase), and the kick state.
 * @param {string} [fallback] Molang for the belly size when neither the enum nor the phase is known
 */
export function bellyPreAnimation(fallback = '-1') {
  return [
    `v.phase = q.property('${MOD}:phase');`,
    `v.pose = q.property('${MOD}:pose');`,
    "v.pregnant_pose = !(v.pose == 'none') && !(v.pose == 'postbirth') && !(v.pose == 'miscarriage');",
    `v.bp = ${bellyIndex(`q.property('${MOD}:belly')`)};`,
    `v.bp = v.bp >= 0 ? v.bp : (v.phase >= 0 ? v.phase : ${fallback});`,
    'v.phase = v.bp;',
    `v.push = v.pose == 'birth' ? q.property('${MOD}:growth') : 0.0;`,
    `v.kick = q.property('${MOD}:kick');`,
    ...kickStateLines(),
    'v.kl = 1.0 + v.kick;',
    `v.belly_growth = (v.phase <= 2 ? 1.0 : (v.phase <= 4 ? 0.9 : (v.phase == 5 ? 0.8 : (v.phase <= 7 ? 0.7 : 0.6)))) * q.property('${MOD}:growth');`,
  ];
}

/**
 * Molang lines giving each kick cube's room inside the belly for the current size (v.k_<bone>_x/_y/_z),
 * which the clamped kick animations read; v.kr_f (the navel crowning's reach) is the front kick's z room.
 * @param {string} sizeVariable
 * @param {(phase: number) => any} geometryOf
 * @param {(phase: number) => any} [altGeometryOf] a second body chosen by `altCondition`
 * @param {string} [altCondition]
 */
export function kickRoomLines(sizeVariable, geometryOf, altGeometryOf, altCondition) {
  const rooms = (/** @type {(phase: number) => any} */ of) => Array.from({ length: 10 }, (_, p) => kickRoom(of(p)));
  const main = rooms(geometryOf);
  const alt = altGeometryOf ? rooms(altGeometryOf) : undefined;
  const pick = (/** @type {Record<string, any>[]} */ set, /** @type {string} */ bone, /** @type {'x'|'y'|'z'} */ axis) => {
    let expr = '0.0';
    for (let p = 9; p >= 3; p--) expr = `(${sizeVariable} == ${p} ? ${(set[p][bone]?.[axis] ?? 0).toFixed(2)} : ${expr})`;
    return expr;
  };
  const lines = [];
  for (const bone of KICK_BONES) for (const axis of /** @type {const} */ (['x', 'y', 'z'])) {
    const value = alt && altCondition ? `${altCondition} ? ${pick(alt, bone, axis)} : ${pick(main, bone, axis)}` : pick(main, bone, axis);
    lines.push(`v.k_${bone}_${axis} = ${value};`);
  }
  lines.push('v.kr_f = v.k_front_kick_z;');
  return lines;
}

/**
 * Initialize lines for every variable the pre_animation assigns (they keep state between frames,
 * so the first frame reads them before any assignment), merged with the existing ones.
 * @param {string[]} preAnimation
 * @param {string[]} existing
 */
export function initializers(preAnimation, existing) {
  const assigned = new Set();
  for (const line of preAnimation) for (const m of line.matchAll(/\b(?:v|variable)\.([a-z_0-9]+)\s*=(?!=)/g)) assigned.add(m[1]);
  const lines = existing.filter((line) => !/^variable\.[a-z_0-9]+ = 0\.0;$/.test(line) || !assigned.has(line.slice(9, line.indexOf(' '))));
  const have = new Set(lines.map((line) => line.match(/^(?:v|variable)\.([a-z_0-9]+)/)?.[1]));
  for (const name of [...assigned].sort()) if (!have.has(name)) lines.push(`variable.${name} = 0.0;`);
  return lines;
}

/** The belly animation controller: one state per belly size, like the pain controller. */
export function bellyController(/** @type {boolean} */ navel) {
  /** @type {Record<string, unknown>} */
  const states = {};
  const transitions = (/** @type {number} */ self) => [
    ...(self >= 0 ? [{ none: 'v.bp < 0' }] : []),
    ...PHASES.filter((p) => p !== self).map((p) => ({ [`p${p}`]: `v.bp == ${p}` })),
  ];
  states.none = { transitions: transitions(-1) };
  for (const p of PHASES) {
    // Every kick layer is weighted by the eased v.kick_w, so kicks fade in and out.
    const animations = [
      'belly_growth',
      { [p <= 2 ? 'belly_low' : p <= 6 ? 'belly_medium' : 'belly_high']: p <= 2 ? 'true' : 'q.is_tamed ? 1.0 : 1.0 - v.kick_w' },
      ...(p >= 3 ? [{ [`fetal_p${p}_i`]: 'v.kick_w * (v.kick_shown == 0)' }, { [`fetal_p${p}_ii`]: 'v.kick_w * (v.kick_shown == 1)' }, { [`fetal_p${p}_iii`]: 'v.kick_w * (v.kick_shown == 2)' }] : []),
      // (the everyday kicks give way in labor to her babies' own movements, and to a crossbred
      // litter's both natures (tools/lib/crossbreed.mjs, the cross controller); in a miscarriage her
      // babies' last movements fade)
      ...(p >= 3 ? [{ kick_i: `v.kick_w * (v.kick_shown == 0) * ${NOT_LABOR} * (1.0 - v.cross)` }, { kick_ii: `v.kick_w * (v.kick_shown == 1) * ${NOT_LABOR} * (1.0 - v.cross)` }, { kick_iii: `v.kick_w * (v.kick_shown == 2) * ${NOT_LABOR} * (1.0 - v.cross)` }, { [navel ? 'birth_moves_navel' : 'birth_moves']: `v.kick_w * ${LABOR} * (1.0 - v.cross)` }, { misc_moves: 'v.misc_w * (1.0 - v.cross)' }] : []),
      ...(p >= 2 ? ['contraction_wave'] : []),
      { fetal_push: 'v.kick_w' },
      { birth_push: "v.pose == 'birth'" },
      ...(navel ? [{ navel_prebirth: "v.pose == 'prebirth'" }, { navel_birth: "v.pose == 'birth'" }] : []),
      { belly_hidden: "v.pose == 'postbirth'" },
    ];
    states[`p${p}`] = { animations, transitions: transitions(p), blend_transition: 0.35 };
  }
  return { initial_state: 'none', states };
}

/**
 * The phase events the scripts fire on a female whose entity file is not ours (the Jenny port's
 * girls): they only set the properties, her own component groups are left alone.
 */
/**
 * A spawn event step: three in ten girls of another add-on's (who never spawn pregnant otherwise)
 * come into the world pregnant, at any size up to P8; the mob system starts her pregnancy from the
 * phase (mobs/system.js initWild), and her belly shows and kicks.
 */
export const SPAWN_PREGNANT = { randomize: [{ weight: 7, set_property: { [`${MOD}:phase`]: -1 } }, { weight: 3, set_property: { [`${MOD}:phase`]: 'math.random_integer(0, 8)' } }] };

export function phaseEvents() {
  /** @type {Record<string, unknown>} */
  const events = {
    [`${MOD}:set_not_pregnant`]: { set_property: { [`${MOD}:phase`]: -1, [`${MOD}:pose`]: 'none', [`${MOD}:growth`]: 0.0, [`${MOD}:belly`]: 'none' } },
    [`${MOD}:become_savage`]: { set_property: { [`${MOD}:savage`]: true } },
    [`${MOD}:calm_down`]: { set_property: { [`${MOD}:savage`]: false } },
    [`${MOD}:hostile_pregnant_init`]: { set_property: { [`${MOD}:savage`]: false } },
  };
  for (const p of PHASES) events[`${MOD}:set_phase_${p}`] = { set_property: { [`${MOD}:phase`]: p, [`${MOD}:belly`]: `p${p}` } };
  return events;
}
