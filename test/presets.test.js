import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createItem, presetItems, PRESET_LAYOUTS } from '../src/floorplan.js';
import { sectionalPiecesForFamily, validateSectionalStudioLayout } from '../src/logic.js';

const catalog = JSON.parse(fs.readFileSync(new URL('../public/catalog_data-v2.json', import.meta.url), 'utf8'));
const big = { width: 1200, height: 1200 };

test('every preset that builds is valid in every collection, and each collection offers at least one', () => {
  for (const profile of catalog.product_profiles.filter((p) => p.pieces.length)) {
    const pieces = sectionalPiecesForFamily(catalog, profile.sectional_family, String(profile.model_code));
    let offered = 0;
    for (const [key] of PRESET_LAYOUTS) {
      const built = presetItems(key, profile, pieces, big);
      if (!built) continue;
      const check = validateSectionalStudioLayout(built, big, catalog);
      if (check.valid) offered += 1;
      else console.log(`not offered: ${profile.model_name} ${key}: ${check.errors[0]}`);
    }
    assert.ok(offered > 0, `${profile.model_name} offers no layout`);
  }
});

test('corner footprint comes from guide wall space where the guide lists it', () => {
  const trouper = catalog.product_profiles.find((p) => p.model_code === '724');
  assert.equal(trouper.pieces.find((p) => p.key === 'corner_wedge').wall_space_in, 92);
  const wilmette = catalog.product_profiles.find((p) => p.model_code === '603');
  assert.ok(wilmette.pieces.every((p) => p.wall_space_in === undefined));
});

test('corner units keep the guide shape: Rounded Corner Units curve, 90 Degree Corner Units stay square', () => {
  const corner = (model, code) => {
    const profile = catalog.product_profiles.find((p) => String(p.model_code) === model);
    const piece = profile.pieces.find((p) => /^corner/.test(p.key) && (p.code === code || p.variants?.some((v) => v.code === code)));
    return createItem({ ...piece, prefix: code }, profile, 0, 0, 0, code);
  };
  for (const [model, code] of [['724', '44C'], ['811', '8C0'], ['494', '60C'], ['694', '60C']]) assert.equal(corner(model, code).cornerShape, 'rounded', `${model} ${code}`);
  for (const [model, code] of [['494', '6CC'], ['632', '6CC'], ['665', '6CC']]) assert.equal(corner(model, code).cornerShape, 'square', `${model} ${code}`);
  assert.equal(corner('942', '7C0').cornerShape, null, 'Lakewood is not in the April 2026 guide, so its shape stays unknown');
});

test('Wilmette builds both tear-pad L-shapes: the leg starts at the front of the attached corner (109.5" legs)', () => {
  const profile = catalog.product_profiles.find((p) => p.model_code === '603');
  const pieces = sectionalPiecesForFamily(catalog, 'Stationary', '603');
  for (const [kind, codes] of [['l-standard', ['60W', '60Z']], ['l-mirror', ['60X', '60Y']]]) {
    const items = presetItems(kind, profile, pieces, big);
    assert.deepEqual(items.map((item) => item.code), codes, kind);
    const [run, leg] = items;
    assert.equal(run.width, 107);
    assert.equal(leg.y - run.y + leg.height, 109.5, `${kind} leg runs 36" + 73.5"`);
    assert.equal(validateSectionalStudioLayout(items, big, catalog).valid, true, kind);
  }
});

test('seat cushion counts come from the catalog, not a 24" estimate', () => {
  const seats = (model, code) => {
    const profile = catalog.product_profiles.find((p) => String(p.model_code) === model);
    const piece = profile.pieces.find((p) => p.code === code || p.variants?.some((v) => v.code === code));
    return createItem({ ...piece, prefix: code }, profile, 0, 0, 0, code).seatCushions;
  };
  assert.equal(seats('603', '60W'), 2, 'Wilmette 60W: two cushions plus its corner seat');
  assert.equal(seats('603', '60Z'), 2);
  assert.equal(seats('494', '6MM'), 2, 'armless loveseat');
  assert.equal(seats('638', '60D'), 2, 'loveseat');
  assert.equal(seats('663', '60A'), 1, 'wide sitting chair is still one seat');
  assert.equal(seats('811', '8AU'), 1, 'power recliner');
  assert.equal(seats('800', '445'), 1, 'chair and a half');
});

test('reclining sofas and loveseats draw as sofas with their seats and console', async () => {
  const { createFreeItem } = await import('../src/floorplan.js');
  const styles = JSON.parse(fs.readFileSync(new URL('../public/style-index-2026.json', import.meta.url), 'utf8')).styles;
  const item = (style) => createFreeItem(styles.find((row) => row.styleNumber === style));
  const sofa = item('444727');
  assert.equal(sofa.kind, 'sofa'); assert.equal(sofa.seats, 3); assert.ok(sofa.reachIn > sofa.baseHeight);
  const consoleLoveseat = item('U49727');
  assert.equal(consoleLoveseat.seats, 2); assert.equal(consoleLoveseat.consoleWidth, 15); assert.equal(consoleLoveseat.baseWidth, 78);
  assert.equal(item('610603').seats, 2, 'Wilmette sofa matches the floor model');
});

test('a rocking recliner against the wall is flagged: it needs its wall proximity behind it', async () => {
  const { createFreeItem, reachConflicts } = await import('../src/floorplan.js');
  const styles = JSON.parse(fs.readFileSync(new URL('../public/style-index-2026.json', import.meta.url), 'utf8')).styles;
  const chair = { ...createFreeItem(styles.find((row) => row.styleNumber === '010724'), 0, 0, 0), wallClearanceIn: 12 };
  const room = { width: 200, height: 200 };
  assert.ok(reachConflicts([{ ...chair, x: 50, y: 0 }], room).some((entry) => entry.reason === 'back'), 'back against the wall');
  assert.ok(!reachConflicts([{ ...chair, x: 50, y: 20 }], room).some((entry) => entry.reason === 'back'), '20" out from the wall');
});

test('Select covers are recognised per style (no upcharge): Paxton Novan, Shiloh Sutton only in its listed colours', async () => {
  const { selectCoverMatcher } = await import('../src/logic.js');
  const withIndex = { ...catalog, style_index_2026: JSON.parse(fs.readFileSync(new URL('../public/style-index-2026.json', import.meta.url), 'utf8')) };
  const paxton = selectCoverMatcher(withIndex, '663', '610');
  assert.equal(paxton({ code: 'D210162' }), true);
  assert.equal(paxton({ code: 'D180732' }), false, 'Fairfax is Select on Alani, not Paxton');
  const shiloh = selectCoverMatcher(withIndex, '636', '610');
  assert.equal(shiloh({ code: 'LB206032' }), true);
  assert.equal(shiloh({ code: 'LB206099' }), false, 'Sutton is Select only in 32, 54, 77, 87');
  assert.equal(selectCoverMatcher(withIndex, '795', '010'), null, 'no Select list for that style');
});

test('Acadia and Armitage build the straight sofa and middle-seat L their tear pads show (2026-12-02)', () => {
  const room = { width: 1200, height: 1200 };
  const span = (items) => Math.max(...items.map((i) => i.x + i.width)) - Math.min(...items.map((i) => i.x));
  for (const [code, sofa, lMiddle] of [['811', 124, 129.5], ['812', 124, 129]]) {
    const profile = catalog.product_profiles.find((p) => String(p.model_code) === code);
    const pieces = sectionalPiecesForFamily(catalog, profile.sectional_family, code);
    const straight = presetItems('sofa-three', profile, pieces, room);
    assert.ok(straight, `${code} sofa`);
    assert.equal(span(straight), sofa, `${code} 8BU + 8M0 + 8AU`);
    const l = presetItems('l-middle', profile, pieces, room);
    assert.ok(l, `${code} L with middle seat`);
    assert.equal(span(l), lMiddle, `${code} 8C0 + 8M0 + 8AU`);
  }
});
