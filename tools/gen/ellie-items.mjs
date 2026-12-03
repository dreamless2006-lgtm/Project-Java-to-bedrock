// The items of Ellie's storyline (scripts/story/ellie.js): her phone and the Goblin Coins, their icons
// (drawn here pixel by pixel, our own) and names. Run: node tools/gen/ellie-items.mjs
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { blank, encodePng } from '../lib/png.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
const BP = join(ROOT, 'packs/behavior');
const RP = join(ROOT, 'packs/resource');
const icon = (/** @type {(x: number, y: number) => number[] | undefined} */ paint) => {
  const img = blank(16, 16);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const c = paint(x, y);
    if (c) img.data.set([c[0], c[1], c[2], 255], (y * 16 + x) * 4);
  }
  return encodePng(img);
};
// her phone: a dark case, a pink screen with a heart, a button
const phone = icon((x, y) => {
  if (x < 4 || x > 11 || y < 1 || y > 14) return undefined;
  if (x === 4 || x === 11 || y === 1 || y === 14) return [40, 40, 48];
  if (y === 13) return x === 7 || x === 8 ? [120, 120, 130] : [60, 60, 70];
  const heart = (y === 5 && (x === 6 || x === 9)) || (y === 6 && x >= 6 && x <= 9) || (y === 7 && (x === 7 || x === 8));
  return heart ? [236, 60, 110] : [250, 186, 206];
});
// a Goblin Coin: gold, its rim darker, a little green goblin's face on it
const coin = icon((x, y) => {
  const d = Math.hypot(x - 7.5, y - 7.5);
  if (d > 7) return undefined;
  if (d > 6) return [176, 126, 30];
  const face = (y === 6 && (x === 5 || x === 10)) || (y >= 5 && y <= 10 && x >= 6 && x <= 9);
  if (face) return (y === 7 && (x === 6 || x === 9)) ? [30, 20, 10] : y === 9 && x >= 7 && x <= 8 ? [40, 70, 30] : [96, 178, 72];
  return (x + y) % 5 === 0 ? [255, 226, 120] : [244, 196, 60];
});
// the Chronicle of Peoples (scripts/story/peoples.js): a brown book, a little green-and-blue globe on it
const chronicle = icon((x, y) => {
  if (x < 3 || x > 12 || y < 2 || y > 13) return undefined;
  if (x === 3 || y === 2 || y === 13) return [70, 40, 24];
  if (x === 12) return [236, 226, 200];
  const d = Math.hypot(x - 7.5, y - 7.5);
  if (d < 3) return (x * 3 + y * 5) % 4 === 0 ? [80, 160, 70] : [70, 120, 200];
  return [140, 88, 50];
});
const ITEMS = [['ellie_phone', "Ellie's Phone", phone, 1], ['goblin_coin', 'Goblin Coin', coin, 16], ['chronicle', 'Chronicle of Peoples', chronicle, 1]];
const textures = JSON.parse(readFileSync(join(RP, 'textures/item_texture.json'), 'utf8'));
for (const [id, , png, stack] of /** @type {[string, string, Uint8Array, number][]} */ (ITEMS)) {
  mkdirSync(join(RP, 'textures/port/story'), { recursive: true });
  writeFileSync(join(RP, `textures/port/story/${id}.png`), png);
  textures.texture_data[`minepreggo_${id}`] = { textures: `textures/port/story/${id}` };
  mkdirSync(join(BP, 'items/story'), { recursive: true });
  writeFileSync(join(BP, `items/story/${id}.json`), JSON.stringify({
    format_version: '1.26.30',
    'minecraft:item': {
      description: { identifier: `minepreggo:${id}`, menu_category: { category: 'items' } },
      components: { 'minecraft:icon': `minepreggo_${id}`, 'minecraft:display_name': { value: `item.minepreggo.${id}` }, 'minecraft:max_stack_size': stack, ...(id === 'goblin_coin' ? {} : { 'minecraft:use_modifiers': { use_duration: 0.1, movement_modifier: 1.0 } }) },
    },
  }, null, 2) + '\n');
}
writeFileSync(join(RP, 'textures/item_texture.json'), JSON.stringify(textures, null, 2) + '\n');

// their names and the story's lines, in every language (tools/lang carries them into the next import)
const LANG = [
  ...ITEMS.map(([id, name]) => `item.minepreggo.${id}=${name}`),
  'minepreggo.ellie.to_doctor=Ellie wants a baby. Take her to a doctor: any cleric villager. Use her phone to see how she is doing.',
  'minepreggo.ellie.coin=Goblin Coins: %s of %s',
  "minepreggo.ellie.gallery=Ellie's story is complete! Her phone's gallery is open.",
];
const HEADER = "## Ellie's storyline (tools/gen/ellie-items.mjs)";
function withLines(/** @type {string} */ text) {
  const cut = text.indexOf(HEADER);
  const base = cut >= 0 ? text.slice(0, cut).replace(/\n*$/, '\n') : text.replace(/\n*$/, '\n');
  const rest = cut >= 0 ? text.slice(cut).split('\n').slice(1) : [];
  const after = rest.findIndex((l) => l.startsWith('## '));
  return base + [HEADER, ...LANG].join('\n') + '\n' + (after >= 0 ? rest.slice(after).join('\n') : '');
}
writeFileSync(join(ROOT, 'tools/lang/en_US.lang'), withLines(readFileSync(join(ROOT, 'tools/lang/en_US.lang'), 'utf8')));
for (const file of readdirSync(join(RP, 'texts')).filter((f) => f.endsWith('.lang'))) writeFileSync(join(RP, 'texts', file), withLines(readFileSync(join(RP, 'texts', file), 'utf8')));
console.log(`Ellie's storyline: ${ITEMS.length} items`);
