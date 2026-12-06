// A belly's life and breastfeeding (packs/behavior/scripts/pregnancy/belly_life.js, nursing.js), wired
// into every mother and the player: the last step of the import, after tools/gen/crossbreed.mjs.
//   - minepreggo:glow (a womb scan lights her belly in her babies' kind's colour, beating with their
//     hearts) and minepreggo:nursing (she cradles a baby at her breast) on every mother and the player
//   - her pre_animation lines, the nursing animation (her arms cradling, her head bent to the baby: by
//     the names arms and heads go by in all the models), the glow on her belly's render controllers
//   - the Measuring Tape, the Womb Scanner and the scan's printout: items, icons, recipes
//   - every message's lines
// Run: node tools/gen/belly-life.mjs
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { KIND_COLOURS, KIND_LIST, KIND_NAMES } from '../lib/crossbreed.mjs';
import { initializers } from '../lib/belly-render.mjs';
import { writeEntityJson } from '../lib/entity-json.mjs';
import { blank, encodePng } from '../lib/png.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
const RP = join(ROOT, 'packs/resource');
const BP = join(ROOT, 'packs/behavior');
const MOD = 'minepreggo';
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

export const GLOW_PROPERTY = { type: 'int', range: [0, KIND_LIST.length], default: 0, client_sync: true };
export const NURSING_PROPERTY = { type: 'bool', default: false, client_sync: true };
/** Her lines: the glow's colour (her babies' kind's), its heartbeat (a double beat), whether she nurses. */
export function bellyLifeLines(/** @type {boolean} */ has) {
  const chain = (/** @type {number} */ c) => KIND_LIST.map((k, i) => `v.glow == ${i + 1} ? ${(KIND_COLOURS[k][c] / 255).toFixed(3)} : `).join('') + '0.0';
  return [
    `v.glow = ${has ? `q.property('${MOD}:glow')` : '0'};`,
    'v.glow_a = v.glow > 0 ? 0.22 + 0.4 * math.max(math.pow(math.max(0.0, math.sin(q.life_time * 450.0)), 8.0), 0.6 * math.pow(math.max(0.0, math.sin(q.life_time * 450.0 - 70.0)), 8.0)) : 0.0;',
    `v.glow_r = ${chain(0)};`,
    `v.glow_g = ${chain(1)};`,
    `v.glow_b = ${chain(2)};`,
    `v.nursing = ${has ? `q.property('${MOD}:nursing')` : '0'};`,
  ];
}
const OURS = /^v\.(glow(_[rgba])?|nursing) = /;
export const NURSING_ANIMATION = `animation.${MOD}.nursing`;
/** Cradling: the arms by every name they go by (the bones a model lacks are left be), rocking gently. */
function nursingAnimation() {
  const right = ['armR', 'rightarm', 'right_arm', 'rightArm', 'RightArm', 'arm_right', 'rightArm_up'];
  const left = ['armL', 'leftarm', 'left_arm', 'leftArm', 'LeftArm', 'arm_left', 'leftArm_up'];
  const lower = ['lowerArmR', 'lowerArmL', 'rightArm_down', 'leftArm_down'];
  const rock = 'math.sin(q.life_time * 90.0)';
  return {
    loop: true,
    bones: Object.fromEntries([
      ...right.map((b) => [b, { rotation: [`-52.0 + ${rock} * 3.0`, -30.0, `8.0 + ${rock} * 4.0`] }]),
      ...left.map((b) => [b, { rotation: [`-38.0 + ${rock} * 3.0`, 36.0, `-6.0 + ${rock} * 4.0`] }]),
      ...lower.map((b) => [b, { rotation: [-34.0, 0.0, 0.0] }]),
      ...['head', 'Head'].map((b) => [b, { rotation: [`16.0 + ${rock} * 2.0`, -10.0, 0.0] }]),
    ]),
  };
}

writeFileSync(join(RP, 'animations/nursing.animation.json'), json({ format_version: '1.8.0', animations: { [NURSING_ANIMATION]: nursingAnimation() } }));

// The properties, on every behavior entity that has the kick (the mothers, the player).
/** @type {Set<string>} */
const has = new Set();
let added = 0;
for (const file of [BP, ...compat.map((c) => join(c, 'behavior'))].flatMap((p) => files(join(p, 'entities')))) {
  const text = readFileSync(file, 'utf8');
  if (!text.includes(`"${MOD}:kick"`)) continue;
  const doc = parse(file);
  const props = doc?.['minecraft:entity']?.description?.properties;
  if (!props?.[`${MOD}:kick`]) continue;
  has.add(doc['minecraft:entity'].description.identifier);
  if (JSON.stringify(props[`${MOD}:glow`]) === JSON.stringify(GLOW_PROPERTY) && JSON.stringify(props[`${MOD}:nursing`]) === JSON.stringify(NURSING_PROPERTY)) continue;
  props[`${MOD}:glow`] = GLOW_PROPERTY;
  props[`${MOD}:nursing`] = NURSING_PROPERTY;
  if (Object.keys(props).length > 32) throw new Error(`${relative(ROOT, file)}: more than 32 properties`);
  writeEntityJson(file, doc);
  added++;
}

// Every mother the belly controller animates, and the player: her lines, the nursing animation, her belly's controllers.
/** @type {Set<string>} */
const bellies = new Set();
let wired = 0;
for (const file of [RP, ...compat.map((c) => join(c, 'resource'))].flatMap((p) => files(join(p, 'entity')))) {
  const text = readFileSync(file, 'utf8');
  const player = text.includes('"minecraft:player"');
  if (!player && !text.includes(`controller.animation.${MOD}.belly`)) continue;
  const doc = parse(file);
  const d = doc?.['minecraft:client_entity']?.description;
  if (!d?.animations || !d.scripts?.pre_animation) continue;
  const before = JSON.stringify(d);
  d.scripts.pre_animation = [...d.scripts.pre_animation.filter((/** @type {string} */ l) => !OURS.test(l)), ...bellyLifeLines(has.has(d.identifier))];
  d.scripts.initialize = initializers(d.scripts.pre_animation, d.scripts.initialize ?? []);
  d.animations.mp_nursing = NURSING_ANIMATION;
  const animate = (d.scripts.animate ??= []);
  if (!animate.some((/** @type {any} */ a) => typeof a === 'object' && 'mp_nursing' in a)) animate.push({ mp_nursing: 'v.nursing' });
  for (const r of d.render_controllers ?? []) {
    const id = typeof r === 'string' ? r : Object.keys(r)[0];
    if (/belly/.test(id)) bellies.add(id);
  }
  if (JSON.stringify(d) === before) continue;
  writeFileSync(file, json(doc));
  wired++;
}

// The glow, on her belly's render controllers (over a colour of their own, a version of her's tint).
let glowing = 0;
for (const file of [RP, ...compat.map((c) => join(c, 'resource'))].flatMap((p) => files(join(p, 'render_controllers')))) {
  const doc = parse(file);
  const controllers = doc?.render_controllers;
  if (!controllers) continue;
  let changed = false;
  for (const [id, rc] of Object.entries(controllers)) {
    if (!bellies.has(id) || JSON.stringify(rc.overlay_color ?? '').includes('v.glow_')) continue;
    rc.overlay_color = Object.fromEntries(['r', 'g', 'b', 'a'].map((c) => [c, `(v.glow_a ?? 0.0) > 0.0 ? v.glow_${c} : (${rc.overlay_color?.[c] ?? '0.0'})`]));
    glowing++;
    changed = true;
  }
  if (changed) writeFileSync(file, json(doc));
}

// ---- the items -------------------------------------------------------------------------------------------------
/** A 16 x 16 icon painted by `paint(x, y)` (undefined: clear). */
function icon(/** @type {(x: number, y: number) => number[] | undefined} */ paint) {
  const img = blank(16, 16);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const c = paint(x, y);
    if (c) img.data.set([...c, 255], (y * 16 + x) * 4);
  }
  return encodePng(img);
}
const r2 = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ cx, /** @type {number} */ cy) => (x - cx) ** 2 + (y - cy) ** 2;
const ICONS = {
  // a yellow roll of tape, its end pulled out with the marks along it
  measuring_tape: icon((x, y) => {
    const d = r2(x, y, 6.5, 6.5);
    if (d < 4) return [90, 70, 40];
    if (d < 30) return d > 22 ? [196, 150, 30] : [246, 204, 60];
    if (y >= 10 && y <= 12 && x >= 6 && x <= 15) return y === 10 && x % 2 === 0 ? [40, 34, 30] : [250, 214, 80];
    return undefined;
  }),
  // a grey scanner: its screen green with a baby curled up in it, a probe below
  womb_scanner: icon((x, y) => {
    if (x >= 2 && x <= 13 && y >= 1 && y <= 10) {
      if (x === 2 || x === 13 || y === 1 || y === 10) return [110, 116, 124];
      const baby = r2(x, y, 9, 4.5) < 3.2 || r2(x, y, 7, 6.6) < 4.5;
      return baby ? [190, 250, 190] : [24, 70, 40];
    }
    if (x >= 6 && x <= 9 && y >= 11 && y <= 14) return y === 14 ? [80, 84, 92] : [150, 156, 164];
    return undefined;
  }),
  // a printed ultrasound: paper, a dark fan, the baby pale in it
  scan_printout: icon((x, y) => {
    if (x < 2 || x > 13 || y < 1 || y > 14) return undefined;
    const fan = y >= 3 && y <= 12 && Math.abs(x - 7.5) <= (y - 2) * 0.6;
    if (fan) return r2(x, y, 8, 8) < 4 || r2(x, y, 6.5, 9.6) < 2.5 ? [230, 230, 220] : [30, 30, 34];
    return y === 13 && x >= 4 && x <= 11 && x % 2 === 0 ? [120, 120, 120] : [244, 242, 232];
  }),
};
const ITEMS = /** @type {Record<string, Record<string, unknown>>} */ ({
  measuring_tape: { 'minecraft:max_stack_size': 1, 'minecraft:use_modifiers': { use_duration: 0.1, movement_modifier: 1 } },
  womb_scanner: { 'minecraft:max_stack_size': 1, 'minecraft:use_modifiers': { use_duration: 0.1, movement_modifier: 1 } },
  scan_printout: { 'minecraft:max_stack_size': 1 },
});
const RECIPES = {
  measuring_tape: ['minecraft:string', 'minecraft:yellow_dye', 'minecraft:iron_nugget'],
  womb_scanner: ['minecraft:iron_ingot', 'minecraft:glass_pane', 'minecraft:redstone', 'minecraft:copper_ingot'],
};
const textures = JSON.parse(readFileSync(join(RP, 'textures/item_texture.json'), 'utf8'));
mkdirSync(join(BP, 'items/belly_life'), { recursive: true });
for (const [id, png] of Object.entries(ICONS)) {
  writeFileSync(join(RP, `textures/port/${id}.png`), png);
  textures.texture_data[`${MOD}_${id}`] = { textures: `textures/port/${id}` };
  writeFileSync(join(BP, `items/belly_life/${id}.json`), json({
    format_version: '1.26.30',
    'minecraft:item': {
      description: { identifier: `${MOD}:${id}`, menu_category: { category: 'items' } },
      components: { 'minecraft:icon': `${MOD}_${id}`, 'minecraft:display_name': { value: `item.${MOD}.${id}` }, ...ITEMS[id] },
    },
  }));
}
textures.texture_data = Object.fromEntries(Object.entries(textures.texture_data).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(join(RP, 'textures/item_texture.json'), json(textures));
for (const [id, ingredients] of Object.entries(RECIPES)) {
  writeFileSync(join(BP, `recipes/${id}.json`), json({
    format_version: '1.20.10',
    'minecraft:recipe_shapeless': {
      description: { identifier: `${MOD}:${id}` }, tags: ['crafting_table'],
      ingredients: ingredients.map((item) => ({ item })), unlock: [{ item: ingredients[0] }], result: { item: `${MOD}:${id}` },
    },
  }));
}

// ---- the words ----------------------------------------------------------------------------------------------------
/** What each kind of baby says from inside (its own words, now and then). */
const KIND_VOICES = /** @type {Record<string, string>} */ ({
  baby: 'Mama... I love you!', zombie: 'Braaains... I mean, milk!', creeper: 'Ssss... boom? Hehe!', slime: '*squish squish* It\'s bouncy in here!',
  ender: 'Can I teleport out now?', skeleton: '*rattle rattle* I need calcium!', goblin: 'Shiny! Want shiny!', bunny: 'Hop hop hop hop!',
  spider: 'Eight little feet say hi!', piglet: 'Gold! Want gold!', frog: 'Ribbit! Ribbit!', puppy: 'Arf! Arf!', kitten: 'Mew~ mew~',
  lamb: 'Baa~', dragon: 'Rawr! I\'m a big scary dragon!', chick: 'Peep peep peep!', foal: 'Neigh~ Can we gallop, Mama?',
});
if (KIND_LIST.some((k) => !KIND_VOICES[k] || !KIND_NAMES[k])) throw new Error('a kind without its voice');
const LANG = [
  `item.${MOD}.measuring_tape=Measuring Tape`,
  `item.${MOD}.womb_scanner=Womb Scanner`,
  `item.${MOD}.scan_printout=Ultrasound Printout`,
  // the tape
  `${MOD}.tape.self=§eYour belly:§r %s cm around.`,
  `${MOD}.tape.mob=§e%s's belly:§r %s cm around.`,
  `${MOD}.tape.flat=Not expecting.`,
  `${MOD}.tape.along.one=About %s months along, one baby in there.`,
  `${MOD}.tape.along=About %s months along, %s babies in there!`,
  `${MOD}.tape.wow=§d%s months?!§r That belly is huge for it!`,
  `${MOD}.tape.stuffed=(Stuffed full of food, too.)`,
  // the scanner
  `${MOD}.scan.none=§bWomb scan:§r the womb is empty, no heartbeats.`,
  `${MOD}.scan.count=§bWomb scan:§r %s little heartbeats.`,
  `${MOD}.scan.kind=Kind: %s.`,
  `${MOD}.scan.cross=Crossbred: %s and %s!`,
  `${MOD}.scan.monster=§cIt's a little monster in there!§r`,
  `${MOD}.scan.printout=The scanner prints the picture out.`,
  `${MOD}.scan.no_paper=§7(Carry paper and the scanner prints the picture.)§r`,
  // the noisy belly
  `${MOD}.noise.gurgle=§7*gurgle*... your belly rumbles§r`,
  `${MOD}.noise.squirm=§7*squirm squirm*§r`,
  `${MOD}.noise.thump=§7*thump!*§r`,
  `${MOD}.noise.full=§7*blorp*... a full belly at work§r`,
  `${MOD}.noise.mob=§7%s's belly: %s§r`,
  // sibling rivalry
  `${MOD}.rivalry.start=§cYour babies are fighting in there!§r Rub your belly to calm them.`,
  `${MOD}.rivalry.calm=Your babies settle down, cuddled up together.`,
  `${MOD}.rivalry.mob.start=§c%s's babies are fighting inside her!§r Rub her belly to calm them.`,
  `${MOD}.rivalry.mob.calm=%s's babies settle down, cuddled up together.`,
  `${MOD}.rivalry.voice.1=Hey, quit kicking me!`,
  `${MOD}.rivalry.voice.2=You started it!`,
  `${MOD}.rivalry.voice.3=Move over, there's no room!`,
  `${MOD}.rivalry.voice.4=That's MY spot!`,
  `${MOD}.rivalry.voice.5=Mama, they pulled my ear!`,
  `${MOD}.rivalry.voice.6=Ow! Elbow!`,
  // talking babies
  `${MOD}.voice.player=§d<Baby>§r %s`,
  `${MOD}.voice.mob=§d<%s's baby>§r %s`,
  `${MOD}.voice.babble.1=*goo goo... gah*`,
  `${MOD}.voice.babble.2=*babbles happily*`,
  `${MOD}.voice.babble.3=*hic!*`,
  `${MOD}.voice.babble.4=*bwaa... bwah*`,
  `${MOD}.voice.word.1=Ma... ma?`,
  `${MOD}.voice.word.2=Hun... gry...`,
  `${MOD}.voice.word.3=Warm...`,
  `${MOD}.voice.word.4=Snug...`,
  `${MOD}.voice.word.5=Out... soon?`,
  `${MOD}.voice.sentence.1=Mama, is it time to come out yet?`,
  `${MOD}.voice.sentence.2=It's getting really cramped in here!`,
  `${MOD}.voice.sentence.3=I can hear you, Mama! Sing again!`,
  `${MOD}.voice.sentence.4=More cake, please!`,
  `${MOD}.voice.sentence.5=I'm going to kick now. Ready? Kick!`,
  `${MOD}.voice.sentence.6=Your heartbeat is my favourite song.`,
  `${MOD}.voice.sentence.7=Is it dark out there too?`,
  `${MOD}.voice.sentence.8=I'm practising my stretches!`,
  ...KIND_LIST.map((k) => `${MOD}.voice.kind.${k}=${KIND_VOICES[k]}`),
  // stuffing
  `${MOD}.stuffed.1=You're full... your belly bulges a little.`,
  `${MOD}.stuffed.2=So stuffed! Your belly is round and tight.`,
  `${MOD}.stuffed.3=You can't eat another bite! Your belly is huge and gurgling.`,
  `${MOD}.stuffed.mob.1=%s pats her full belly.`,
  `${MOD}.stuffed.mob.2=%s's belly bulges, stuffed full.`,
  `${MOD}.stuffed.mob.3=%s is so stuffed she can barely move!`,
  `${MOD}.stuffed.mob.refuse=%s can't eat another bite.`,
  `${MOD}.stuffed.digested=§7Your belly settles as you digest.§r`,
  // a chestplate bursting, a bath
  `${MOD}.burst.player=§cYour belly has grown too big: your chestplate pops off!§r`,
  `${MOD}.burst.mob=§c%s's belly has grown too big: her armour bursts off!§r`,
  `${MOD}.bath.player=§bThe water holds up your belly: the ache melts away.§r`,
  // nursing
  `${MOD}.nurse.start=You hold %s to your breast and nurse.`,
  `${MOD}.nurse.done=%s drinks its fill and drifts off to sleep.`,
  `${MOD}.nurse.no_milk=You have no milk yet: it comes in late in a pregnancy, and after a birth.`,
  `${MOD}.nurse.full=%s isn't hungry: it was fed not long ago.`,
  `${MOD}.nurse.moved=You stop nursing.`,
  `${MOD}.nurse.mob.start=%s takes %s in her arms and nurses.`,
  `${MOD}.nurse.mob.done=%s hands %s back to you, fed and fast asleep.`,
  `${MOD}.nurse.mob.no_milk=%s has no milk yet.`,
  `${MOD}.nurse.mob.busy=%s is already nursing a baby.`,
];
const HEADER = "## A belly's life and nursing (tools/gen/belly-life.mjs)";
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

console.log(`Belly life: glow and nursing on ${has.size} entities (${added} more), ${wired} clients rewired, the glow on ${glowing} more belly controllers, ${Object.keys(ICONS).length} items`);
