import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { decodeRmsSku } from '../src/logic.js';

const read = (name) => JSON.parse(fs.readFileSync(new URL(`../public/${name}`, import.meta.url), 'utf8'));
const library = read('training-library-2026.json');
const rdc = read('rdc-lineup-a26.json');
const KINDS = new Set(['dealer', 'corporate-us', 'app', 'lzb-training', 'lzb-canada']);

test('every training section names its source and a known provenance', () => {
  assert.ok(library.sections.length >= 10);
  const ids = new Set();
  for (const section of library.sections) {
    assert.ok(!ids.has(section.id), `duplicate id ${section.id}`);
    ids.add(section.id);
    assert.ok(KINDS.has(section.provenance), `${section.id} provenance`);
    assert.ok(section.source && section.title && section.items.length, section.id);
    for (const item of section.items) assert.ok(item.q && item.a, `${section.id}: empty item`);
  }
});

test('the training library quotes no prices (the app is not a pricing system)', () => {
  const text = JSON.stringify(library.sections);
  assert.doesNotMatch(text, /\$\s?\d|\d+\.99\b/);
});

test('every RDC line follows the RMS grammar and the cover segment rule', () => {
  const lines = rdc.groups.flatMap((group) => group.lines);
  assert.ok(lines.length > 500);
  for (const line of lines) {
    assert.match(line.rms, /^[0-9A-Z]{3}\d{3} [A-Z]{1,3}\d{6}( |$)/, line.rms);
    assert.match(line.cover, /^[A-Z]{1,3}\d{6}$/);
    assert.equal(line.rms.slice(0, 6), `${line.prefix}${line.model}`);
  }
  assert.match(rdc._meta.note, /not a Canadian/i);
});

test('a real RDC line decodes field by field', () => {
  const catalog = read('catalog_data-v2.json');
  const line = rdc.groups.find((group) => group.name === 'Wilmette').lines[0].rms;
  assert.equal(line, '610603 C204232 FN 007');
  const decoded = decodeRmsSku(line, catalog);
  assert.equal(decoded.style.code, '610');
  assert.equal(decoded.model.name, 'Wilmette');
  assert.equal(decoded.cover.pattern, '2042');
});
