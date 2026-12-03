// "9 Months With Ellie" (vendor/ellie/*.zip, an RPG Maker MV game) in Minepreggo's gameplay: its story's
// text, read from the game's maps, for Ellie's storyline (scripts/story/ellie.js): her intro, the
// doctor's exam (a cleric villager), a chapter for each month of her pregnancy (her mirror line and her
// month's scene), Ed's phone calls, the fertility goblins her nine Goblin Coins bring, and her two
// endings; and three of its tracks (the story's music). Written into git-ignored ellie_port folders;
// tools/build.mjs puts the text in place of the story's placeholder (scripts/story/ellie_text.js).
// Nothing of the game is committed. Run: node tools/import-ellie.mjs (part of npm run import).
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strFromU8, unzipSync } from 'fflate';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const VENDOR = join(ROOT, 'vendor/ellie');
const BP = join(ROOT, 'packs/behavior');
const RP = join(ROOT, 'packs/resource');
const PORT = 'ellie_port';
const TRACKS = /** @type {const} */ ([['Event', 'minepreggo.ellie.story'], ['Home3', 'minepreggo.ellie.home'], ['Goblins', 'minepreggo.ellie.goblins']]);

rmSync(join(BP, 'scripts', PORT), { recursive: true, force: true });
rmSync(join(RP, 'sounds', PORT), { recursive: true, force: true });
const archive = existsSync(VENDOR) ? readdirSync(VENDOR).find((f) => f.endsWith('.zip')) : undefined;
if (!archive) {
  console.warn('warning: no 9 Months With Ellie in vendor/ellie/; Ellie keeps her placeholder story');
  process.exit(0);
}
const files = unzipSync(new Uint8Array(readFileSync(join(VENDOR, archive))), {
  filter: (f) => /\/www\/data\/(Map\d+|MapInfos)\.json$/.test(f.name) || TRACKS.some(([t]) => f.name.endsWith(`/www/audio/bgm/${t}.ogg`)),
});
const find = (/** @type {string} */ tail) => Object.entries(files).find(([name]) => name.endsWith(tail))?.[1];
const json = (/** @type {string} */ tail) => JSON.parse(strFromU8(/** @type {Uint8Array} */ (find(tail))).replace(/^﻿/, ''));

/** @typedef {{ text?: string, pic?: string, choice?: boolean }} Beat */
/** A page's beats: its messages (speaker and text, its lines joined), its pictures, its choices. */
function beats(/** @type {any[]} */ list) {
  /** @type {Beat[]} */
  const out = [];
  let face = '', index = 0, lines = /** @type {string[]} */ ([]);
  const flush = () => {
    if (!lines.length) return;
    const who = face === 'Monster' || (face === 'Actor3' && index === 2) ? 'Goblin' : face === 'Actor3' ? 'Ed' : face ? 'Ellie' : '';
    const text = lines.join(' ').replace(/\s+/g, ' ').replace(/\\[A-Za-z]+\[\d+\]|\\[.|!><^]/g, '').trim();
    if (text) out.push({ text: who ? `${who}: ${text}` : text });
    lines = [];
  };
  for (const c of list) {
    if (c.code === 401) { lines.push(c.parameters[0]); continue; }
    flush();
    if (c.code === 101) { face = c.parameters[0]; index = c.parameters[1]; }
    else if (c.code === 231) out.push({ pic: c.parameters[1] });
    else if (c.code === 102 || c.code === 201) out.push({ choice: true });
  }
  flush();
  return out;
}
/** Every page of the story's maps (not the test map or the gallery), with its map. */
const pages = /** @type {{ map: number, beats: Beat[] }[]} */ ([]);
for (let map = 2; map <= 17; map++) {
  const doc = find(`/www/data/Map${String(map).padStart(3, '0')}.json`);
  if (!doc) continue;
  for (const event of JSON.parse(strFromU8(doc).replace(/^﻿/, '')).events ?? []) for (const page of event?.pages ?? []) pages.push({ map, beats: beats(page.list ?? []) });
}
const texts = (/** @type {Beat[]} */ b) => b.filter((x) => x.text).map((x) => /** @type {string} */ (x.text));
const pageWith = (/** @type {(b: Beat) => boolean} */ test, maps = /** @type {number[] | undefined} */ (undefined)) => pages.find((p) => (!maps || maps.includes(p.map)) && p.beats.some(test));
/** What follows a picture on its page, up to the next picture or choice. */
function after(/** @type {string} */ pic) {
  const page = pageWith((b) => b.pic === pic, [6, 9, 12, 16]);
  if (!page) return [];
  const at = page.beats.findIndex((b) => b.pic === pic);
  const end = page.beats.findIndex((b, i) => i > at && (b.pic || b.choice));
  return texts(page.beats.slice(at + 1, end < 0 ? undefined : end));
}
/** The page of a scene's picture, all of it. */
const scene = (/** @type {string} */ pic) => texts(pageWith((b) => b.pic === pic)?.beats ?? []);

// her intro, up to the doctor's; the doctor's exam
const intro = pageWith((b) => b.pic === 'Doctors Office', [5])?.beats ?? [];
const doctor = intro.findIndex((b) => b.pic === 'Doctors Office');
// a month's scene, by its picture
const SCENES = ['M1Cooking', 'M2 Shower', 'M3Work', 'M4Bath', 'M5Game', 'M6Couch', 'M7Walk', 'M8Checkup', 'M9Bed'];
// her endings: the hospital (from the morning after), and the goblins' (her labor, from its first pain)
const endA = texts(pageWith((b) => !!b.text?.includes('The next morning'), [15])?.beats ?? []);
const goblins = pageWith((b) => b.text?.startsWith('Goblin:') ?? false, [17]);
const endB = texts(pageWith((b) => b.pic === 'M10Goblins', [17])?.beats ?? []);
const story = {
  intro: texts(intro.slice(0, doctor)),
  exam: texts(intro.slice(doctor + 1)),
  months: SCENES.map((pic, i) => [...after(`Mirror${i + 2}`), ...scene(pic)]),
  calls: pages.filter((p) => p.beats.some((b) => b.text?.startsWith('Ed:')) && p.map !== 5).map((p) => texts(p.beats)).filter((t, i, all) => all.findIndex((u) => u.join() === t.join()) === i),
  goblins: texts(goblins?.beats ?? []),
  endA: endA.slice(endA.findIndex((t) => t.includes('The next morning'))).filter((t) => !/another ending|How'd you miss|That's not it/i.test(t)),
  endB: endB.filter((t) => !/Gallery|maniac|save\?/i.test(t)),
};
mkdirSync(join(BP, 'scripts', PORT), { recursive: true });
writeFileSync(join(BP, 'scripts', PORT, 'text.js'), `// 9 Months With Ellie's story (tools/import-ellie.mjs), in place of scripts/story/ellie_text.js in the build\nexport const ELLIE = ${JSON.stringify(story, null, 1)};\n`);

// its music: the story's, home, the goblins'
mkdirSync(join(RP, 'sounds', PORT), { recursive: true });
/** @type {Record<string, any>} */
const definitions = {};
for (const [track, event] of TRACKS) {
  const data = find(`/www/audio/bgm/${track}.ogg`);
  if (!data) continue;
  writeFileSync(join(RP, 'sounds', PORT, `${track.toLowerCase()}.ogg`), data);
  definitions[event] = { category: 'player', sounds: [{ name: `sounds/${PORT}/${track.toLowerCase()}`, stream: true, volume: 0.6 }] };
}
writeFileSync(join(RP, 'sounds', PORT, 'sound_definitions.json'), JSON.stringify({ format_version: '1.14.0', sound_definitions: definitions }, null, 2) + '\n');
const count = (/** @type {string[][]} */ a) => a.reduce((n, x) => n + x.length, 0);
console.log(`9 Months With Ellie: intro ${story.intro.length}, exam ${story.exam.length}, months ${count(story.months)} (${story.months.map((m) => m.length).join('/')}), ${story.calls.length} calls, goblins ${story.goblins.length}, endings ${story.endA.length}/${story.endB.length}; ${Object.keys(definitions).length} tracks`);
