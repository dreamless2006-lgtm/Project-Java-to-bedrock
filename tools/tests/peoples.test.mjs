// The peoples (scripts/story/peoples.js): every woman of the pregnancy system belongs to a species.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECIES, speciesOf } from '../../packs/behavior/scripts/story/peoples.js';

test('the peoples: each kind of woman to her species, others to none; every species has its ways', () => {
  assert.equal(speciesOf('worldbox:elf'), 'elf');
  assert.equal(speciesOf('worldbox:dwarf'), 'dwarf');
  assert.equal(speciesOf('worldbox:human'), 'human');
  assert.equal(speciesOf('expandable_goblins:goblin_girl'), 'orc');
  assert.equal(speciesOf('girlmob:zombie'), 'undead');
  assert.equal(speciesOf('girlmob:cow'), 'monster');
  assert.equal(speciesOf('minepreggo:wolf_girl'), 'beast');
  assert.equal(speciesOf('minepreggo:lopunny'), 'beast');
  assert.equal(speciesOf('minepreggo:skelly'), 'undead');
  assert.equal(speciesOf('minepreggo:zombie_girl'), 'monster');
  assert.equal(speciesOf('minepreggo:nine_months_ellie'), 'human');
  assert.equal(speciesOf('minecraft:cow'), undefined);
  for (const s of Object.values(SPECIES)) assert.ok(s.cap > 0 && s.fertility > 0 && s.fertility <= 1, s.name);
  assert.ok(SPECIES.elf.fertility < SPECIES.human.fertility && SPECIES.elf.pace < 0, 'elves: few and slow');
  assert.ok(SPECIES.orc.litter > 0 && SPECIES.orc.pace > 0, 'orcs: litters, fast');
});
