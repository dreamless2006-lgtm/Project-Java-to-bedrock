// Every belly's kicks as its baby's own shapes (tools/lib/kick-marks.mjs): walks the imported and
// compat models (the last step of the import) and marks each belly after the kind of baby it carries,
// by its model's name. Run: node tools/gen/kick-marks.mjs
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { kindOf, markKicks } from '../lib/kick-marks.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
const DIRS = [join(ROOT, 'packs/resource/models'), ...(existsSync(join(ROOT, 'compat')) ? readdirSync(join(ROOT, 'compat')).map((c) => join(ROOT, 'compat', c, 'resource/models')) : [])];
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
