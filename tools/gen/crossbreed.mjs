// Crossbreeding (tools/lib/crossbreed.mjs), wired into every mother: the last step of the import.
//   - the everyday, miscarriage and clash animations of every kind, and the crossbred controller
//   - every pregnant-capable behavior entity (and the player) gets the minepreggo:sire property
//   - every mother the belly controller animates gets the crossbred lines, her kind's miscarriage
//     movements and the controller (her kind from her model's name, as her kicks' shapes)
//   - the scripts' table of every mother's kind (packs/behavior/scripts/generated/kinds.js)
//   - a Potion of Crossbreeding for every kind: its items, icons and names
// Run: node tools/gen/crossbreed.mjs
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { crossMoveAnimations } from '../lib/birth-moves.mjs';
import { CROSS_CONTROLLER, CROSS_LINE, KIND_COLOURS, KIND_LIST, KIND_NAMES, SIRE_PROPERTY, crossAnimationKeys, crossController, crossLines } from '../lib/crossbreed.mjs';
import { initializers } from '../lib/belly-render.mjs';
import { kindOf } from '../lib/kick-marks.mjs';
import { writeEntityJson } from '../lib/entity-json.mjs';
import { encodePng } from '../lib/png.mjs';
import { potionTemplate, tintedIcon } from './potion-icons.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
const RP = join(ROOT, 'packs/resource');
const BP = join(ROOT, 'packs/behavior');
const MOD = 'minepreggo';
const DT = 'math.clamp(q.delta_time, 0.0, 0.1)';
const compat = existsSync(join(ROOT, 'compat')) ? readdirSync(join(ROOT, 'compat')).map((c) => join(ROOT, 'compat', c)) : [];
const files = (/** @type {string} */ dir) => (existsSync(dir) ? readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : n.endsWith('.json') ? [join(dir, n)] : [])) : []);
const json = (/** @type {unknown} */ doc) => JSON.stringify(doc, null, 2) + '\n';
const parse = (/** @type {string} */ file) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
};

// The animations and the controller (the compat packs' mothers use the main pack's, as their birth moves).
writeFileSync(join(RP, 'animations/crossbreed.animation.json'), json({ format_version: '1.8.0', animations: crossMoveAnimations() }));
writeFileSync(join(RP, 'animation_controllers/crossbreed.animation_controllers.json'), json({ format_version: '1.10.0', animation_controllers: { [CROSS_CONTROLLER]: crossController() } }));

// The sire property, on every behavior entity that has the kick (the females, the player).
/** @type {Set<string>} */
const sired = new Set();
let added = 0;
for (const file of [BP, ...compat.map((c) => join(c, 'behavior'))].flatMap((p) => files(join(p, 'entities')))) {
  const text = readFileSync(file, 'utf8');
  if (!text.includes(`"${MOD}:kick"`)) continue;
  const doc = parse(file);
  const e = doc?.['minecraft:entity'];
  const props = e?.description?.properties;
  if (!props?.[`${MOD}:kick`]) continue;
  sired.add(e.description.identifier);
  if (JSON.stringify(props[`${MOD}:sire`]) === JSON.stringify(SIRE_PROPERTY)) continue;
  props[`${MOD}:sire`] = SIRE_PROPERTY;
  if (Object.keys(props).length > 32) throw new Error(`${relative(ROOT, file)}: more than 32 properties`);
  writeEntityJson(file, doc);
  added++;
}

// Every mother the belly controller animates.
/** @type {Record<string, string>} */
const kinds = {};
let wired = 0;
for (const file of [RP, ...compat.map((c) => join(c, 'resource'))].flatMap((p) => files(join(p, 'entity')))) {
  const text = readFileSync(file, 'utf8');
  if (!text.includes(`controller.animation.${MOD}.belly`)) continue;
  const doc = parse(file);
  const d = doc?.['minecraft:client_entity']?.description;
  if (!d?.animations || !d.scripts?.pre_animation) {
    if (!doc) console.warn(`(not plain JSON, left alone: ${relative(ROOT, file)})`);
    continue;
  }
  const [bellyKey, bellyId] = Object.entries(d.animations).find(([, id]) => String(id).startsWith(`controller.animation.${MOD}.belly`)) ?? [];
  if (!bellyKey) continue;
  const kind = kindOf(`${relative(ROOT, file)} ${d.identifier} ${Object.values(d.geometry ?? {}).join(' ')}`);
  kinds[d.identifier] = kind;
  const before = JSON.stringify(d);
  const navel = String(bellyId).endsWith('_navel');
  const sire = sired.has(d.identifier) ? `q.property('${MOD}:sire')` : '0.0';
  d.scripts.pre_animation = [
    // (a crossbred litter's every kick moves with both natures: the keyframed kicks give way wholly)
    ...d.scripts.pre_animation.filter((/** @type {string} */ line) => !CROSS_LINE.test(line)).map((/** @type {string} */ line) => (/^v\.kp_\w+ = /.test(line) && !line.includes('v.cross') ? line.replace("v.pose == 'birth')", "v.pose == 'birth' || v.cross > 0.0)") : line)),
    ...crossLines({ sire, self: kind, navel: navel ? '1.0' : '0.0', dt: DT }),
  ];
  d.scripts.initialize = initializers(d.scripts.pre_animation, d.scripts.initialize ?? []);
  // (the names an earlier version mapped go first)
  for (const name of Object.keys(d.animations)) if (/^cross_/.test(name) || name === 'misc_moves') delete d.animations[name];
  Object.assign(d.animations, crossAnimationKeys(kind));
  const animate = (d.scripts.animate ??= []);
  if (!animate.includes('cross_controller')) {
    const at = animate.indexOf(bellyKey);
    animate.splice(at < 0 ? animate.length : at + 1, 0, 'cross_controller');
  }
  if (JSON.stringify(d) === before) continue;
  writeFileSync(file, json(doc));
  wired++;
}

// The scripts' table.
const sorted = Object.fromEntries(Object.entries(kinds).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(join(BP, 'scripts/generated/kinds.js'), `// Generated by tools/gen/crossbreed.mjs: the babies' kinds (tools/lib/kick-marks.mjs), their names,\n// and every mother's kind by her entity identifier. Do not edit.\n/** Every kind, in the order of the minepreggo:sire property (index + 1). */\nexport const KIND_LIST = ${JSON.stringify(KIND_LIST)};\n/** @type {Record<string, string>} */\nexport const KIND_NAMES = ${JSON.stringify(KIND_NAMES, null, 2)};\n/** @type {Record<string, string>} */\nexport const MOTHER_KINDS = ${JSON.stringify(sorted, null, 2)};\n`);

// A Potion of Crossbreeding for every kind.
const textures = JSON.parse(readFileSync(join(RP, 'textures/item_texture.json'), 'utf8'));
const template = potionTemplate();
mkdirSync(join(BP, 'items/potions'), { recursive: true });
for (const kind of KIND_LIST) {
  const id = `crossbreeding_potion_${kind}`;
  writeFileSync(join(RP, `textures/port/${id}.png`), encodePng(tintedIcon(template, KIND_COLOURS[kind])));
  textures.texture_data[`${MOD}_${id}`] = { textures: `textures/port/${id}` };
  writeFileSync(join(BP, `items/potions/${id}.json`), json({
    format_version: '1.26.30',
    'minecraft:item': {
      description: { identifier: `${MOD}:${id}`, menu_category: { category: 'items' } },
      components: {
        'minecraft:icon': `${MOD}_${id}`,
        'minecraft:display_name': { value: `item.${MOD}.${id}` },
        'minecraft:max_stack_size': 1,
        'minecraft:food': { nutrition: 0, saturation_modifier: 0, can_always_eat: true, using_converts_to: 'minecraft:glass_bottle' },
        'minecraft:use_modifiers': { use_duration: 1.6, movement_modifier: 0.35 },
        'minecraft:use_animation': 'drink',
        [`${MOD}:crossbreeding_potion`]: { sire: kind },
      },
    },
  }));
}
textures.texture_data = Object.fromEntries(Object.entries(textures.texture_data).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(join(RP, 'textures/item_texture.json'), json(textures));

// Their names, and the kinds' and the messages'.
const LANG = [
  ...KIND_LIST.map((k) => `item.${MOD}.crossbreeding_potion_${k}=Potion of Crossbreeding: ${KIND_NAMES[k]}`),
  ...KIND_LIST.map((k) => `${MOD}.kind.${k}=${KIND_NAMES[k]}`),
  `${MOD}.cross.crossed=Your babies stir: they are crossbred with %s now.`,
  `${MOD}.cross.pending=The pregnancy to come will be crossbred with %s.`,
  `${MOD}.cross.labor=Too late to cross them: the babies are already on their way.`,
  `${MOD}.cross.mob.crossed=%s's babies stir: they are crossbred with %s now.`,
  `${MOD}.cross.mob.conceived=%s is carrying crossbred babies!`,
  `${MOD}.mob.potion.same_kind=%s's babies are of that kind already.`,
];
const HEADER = '## Crossbreeding (tools/gen/crossbreed.mjs)';
function withLines(/** @type {string} */ text) {
  const ours = new Set(LANG.map((l) => l.split('=')[0]));
  const lines = text.split('\n');
  const cut = lines.indexOf(HEADER);
  const end = cut < 0 ? -1 : lines.findIndex((l, i) => i > cut && l.startsWith('## '));
  const rest = cut < 0 ? lines : [...lines.slice(0, cut), ...(end < 0 ? [] : lines.slice(end))];
  return rest.filter((l) => !ours.has(l.split('=')[0])).join('\n').replace(/\n*$/, '\n') + [HEADER, ...LANG].join('\n') + '\n';
}
writeFileSync(join(ROOT, 'tools/lang/en_US.lang'), withLines(readFileSync(join(ROOT, 'tools/lang/en_US.lang'), 'utf8')));
for (const file of readdirSync(join(RP, 'texts')).filter((f) => f.endsWith('.lang'))) writeFileSync(join(RP, 'texts', file), withLines(readFileSync(join(RP, 'texts', file), 'utf8')));

const counts = Object.values(kinds).reduce((/** @type {Record<string, number>} */ c, k) => ((c[k] = (c[k] ?? 0) + 1), c), {});
console.log(`Crossbreeding: ${Object.keys(kinds).length} mothers (${Object.entries(counts).map(([k, n]) => `${k} ${n}`).join(', ')}), ${wired} rewired, sire property on ${added} more entities, ${KIND_LIST.length} potions`);
