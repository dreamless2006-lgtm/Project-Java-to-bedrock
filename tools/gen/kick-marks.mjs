// Every belly's kicks as its baby's own shapes (tools/lib/kick-marks.mjs): walks the imported and
// compat models (the last step of the import) and marks each belly after the kind of baby it carries,
// by its model's name; then gives every female its kind's movements in labor (tools/lib/birth-moves.mjs:
// the belly controller's birth_moves). Run: node tools/gen/kick-marks.mjs
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { birthMovesId } from '../lib/birth-moves.mjs';
import { kindOf, markKicks } from '../lib/kick-marks.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
const PACKS = [join(ROOT, 'packs/resource'), ...(existsSync(join(ROOT, 'compat')) ? readdirSync(join(ROOT, 'compat')).map((c) => join(ROOT, 'compat', c, 'resource')) : [])];
const DIRS = PACKS.map((p) => join(p, 'models'));
const files = (/** @type {string} */ dir) => (existsSync(dir) ? readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : n.endsWith('.json') ? [join(dir, n)] : [])) : []);

/** @type {Record<string, number>} */
const counts = {};
for (const file of DIRS.flatMap(files)) {
  const text = readFileSync(file, 'utf8');
  if (!text.includes('_kick') || !text.includes('minecraft:geometry')) continue;
  const doc = JSON.parse(text);
  const name = `${relative(ROOT, file)} ${(doc['minecraft:geometry'] ?? []).map((/** @type {any} */ g) => g.description?.identifier ?? '').join(' ')}`;
  const kind = kindOf(name);
  const marked = markKicks(doc, kind);
  if (!marked) continue;
  writeFileSync(file, JSON.stringify(doc, null, 2) + '\n');
  counts[kind] = (counts[kind] ?? 0) + marked;
}
console.log(`Kick marks: ${Object.entries(counts).map(([k, n]) => `${k} ${n}`).join(', ') || 'none new'}`);

// Her babies' movements in labor: every female the belly controller animates, by her kind.
/** @type {Record<string, number>} */
const moves = {};
for (const file of PACKS.flatMap((p) => files(join(p, 'entity')))) {
  const text = readFileSync(file, 'utf8');
  if (!text.includes('controller.animation.minepreggo.belly')) continue;
  let doc;
  try {
    doc = JSON.parse(text);
  } catch {
    console.warn(`(not plain JSON, left alone: ${relative(ROOT, file)})`);
    continue;
  }
  const d = doc['minecraft:client_entity']?.description;
  if (!d?.animations) continue;
  const kind = kindOf(`${relative(ROOT, file)} ${d.identifier} ${Object.values(d.geometry ?? {}).join(' ')}`);
  if (d.animations.birth_moves === birthMovesId(kind) && d.animations.birth_moves_navel === birthMovesId(kind, true)) continue;
  d.animations.birth_moves = birthMovesId(kind);
  d.animations.birth_moves_navel = birthMovesId(kind, true);
  writeFileSync(file, JSON.stringify(doc, null, 2) + '\n');
  moves[kind] = (moves[kind] ?? 0) + 1;
}
console.log(`Labor movements: ${Object.entries(moves).map(([k, n]) => `${k} ${n}`).join(', ') || 'none new'}`);
