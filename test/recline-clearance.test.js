import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createFreeItem, createItem, isFree, presetItems, PRESET_LAYOUTS, reachConflicts, resolveMove } from '../src/floorplan.js';
import { getWallClearance, sectionalPiecesForFamily, validateSectionalStudioLayout, withReclineData } from '../src/logic.js';

const read = (name) => JSON.parse(fs.readFileSync(new URL(`../public/${name}`, import.meta.url), 'utf8'));
const catalog = read('catalog_data-v2.json');
catalog.style_index_2026 = read('style-index-2026.json');
catalog.mechanism_guide_2026 = read('mechanism-guide-2026.json');
catalog.product_profiles = catalog.product_profiles.map((profile) => withReclineData(catalog, profile));
const big = { width: 1200, height: 1200 };
const profileOf = (code) => catalog.product_profiles.find((entry) => entry.model_code === code);
const piecesOf = (profile) => sectionalPiecesForFamily(catalog, profile.sectional_family, profile.model_code);

/** An L from the corner out, the way a tear pad draws it: run along the top wall, leg down the left wall. */
function tearPadL(code, run, leg) {
  const profile = profileOf(code); const pieces = piecesOf(profile);
  const make = (prefix, rotation) => createItem(pieces.find((piece) => piece.prefix.split(' / ').includes(prefix) || piece.variants?.some((variant) => variant.code === prefix)), profile, 0, 0, rotation, prefix);
  const corner = { ...make('44C', 0), x: 100, y: 100 };
  const items = [corner];
  let x = corner.x + corner.width;
  for (const prefix of run) { const item = { ...make(prefix, 0), x, y: corner.y }; items.push(item); x += item.width; }
  let y = corner.y + corner.height;
  for (const prefix of leg) { const item = { ...make(prefix, 270), x: corner.x, y }; items.push(item); y += item.height; }
  return items;
}

test('space behind: the style figure wins, else the top of the mechanism range; stationary needs none', () => {
  assert.deepEqual(getWallClearance(catalog, '1HM', '562'), { inches: 13.5, range: null }); // Clayton gold lift, la-z-boy.com
  assert.deepEqual(getWallClearance(catalog, '44A', '724'), { inches: 12, range: [4, 12] }); // La-Z-Time modulars: 4–12"
  assert.deepEqual(getWallClearance(catalog, '8AU', '811'), { inches: 9, range: null }); // La-Z-Motion: 9"
  assert.equal(getWallClearance(catalog, '240', '603'), null); // stationary: 0"
});

test('recliners missing a reach in the profile get it from the style index; corners and armless chairs stay put', () => {
  const palmer = profileOf('800');
  const recliner = createItem(piecesOf(palmer).find((piece) => piece.key === 'LA_recliner'), palmer, 0, 0);
  assert.equal(recliner.reachIn, 64); assert.equal(recliner.wallClearanceIn, 12);
  const corner = createItem(piecesOf(palmer).find((piece) => piece.key === 'corner_wedge'), palmer, 0, 0);
  assert.equal(corner.reachIn, null); assert.equal(corner.wallClearanceIn, null);
});

test('a reclining loveseat reclines only at its arm seat (Trouper, James, Ava tear pads)', () => {
  const trouper = profileOf('724');
  const loveseat = createItem(piecesOf(trouper).find((piece) => piece.key === 'LA_reclining_loveseat'), trouper, 0, 0);
  assert.deepEqual(loveseat.reachSpan, [28, 56]); // left-arm: arm and reclining seat at the drawing's right
});

test('two recliners straight against the same corner clash; the Trouper tear-pad arrangements do not', () => {
  const clash = reachConflicts(tearPadL('724', ['44A'], ['44B']), big);
  assert.ok(clash.some((entry) => entry.reason === 'recliner'), 'recliners on both sides of 44C');
  for (const [run, leg] of [[['SC4', '44A'], ['SC4', '44B']], [['44D'], ['44E']], [['M44', 'SC4', '44Q'], ['44S', 'SC4', '44V']], [['M44', '44Q'], ['44E']]]) {
    const items = tearPadL('724', run, leg);
    assert.deepEqual(reachConflicts(items, big), [], `44C ${run.join(' ')} / ${leg.join(' ')}`);
    assert.ok(validateSectionalStudioLayout(items, big, catalog).valid, `tear-pad arrangement passes the connection check: ${run.join(' ')} / ${leg.join(' ')}`);
  }
});

test('free recliners facing each other cannot share footrest floor', () => {
  const row = catalog.style_index_2026.styles.find((entry) => entry.prefix === '10X' && entry.model === '724');
  const a = { ...createFreeItem(row, 0, 0, 0), x: 100, y: 40 };
  const b = { ...createFreeItem(row, 0, 0, 180), x: 100, y: a.y + a.height + 30 }; // 30" apart, each needs 28" in front
  assert.equal(isFree(b, [a], { width: 400, height: 400 }), false);
  assert.ok(reachConflicts([a, b], { width: 400, height: 400 }).some((entry) => entry.reason === 'recliner'));
  const far = { ...b, y: a.y + a.height + 2 * (a.reachIn - a.baseHeight) };
  assert.ok(isFree(far, [a], { width: 400, height: 400 }));
});

test('a recliner can never be pushed flush to the wall behind it', () => {
  const row = catalog.style_index_2026.styles.find((entry) => entry.prefix === '1HM' && entry.model === '562');
  const room = { width: 240, height: 200 };
  const chair = { ...createFreeItem(row, 0, 0, 0), wallClearanceIn: 13.5, x: 100, y: 60 };
  const moved = resolveMove([chair], chair.id, { x: 100, y: 0 }, room)[0];
  assert.equal(moved.y, 13.5, 'stops at its clearance line, snapped');
  assert.equal(isFree({ ...chair, y: 0 }, [], room), false);
});

test('starting layouts never put recliners where they cannot fully recline', () => {
  for (const profile of catalog.product_profiles.filter((entry) => entry.pieces?.length)) {
    for (const [kind] of PRESET_LAYOUTS) {
      const items = presetItems(kind, profile, piecesOf(profile), big);
      if (!items) continue;
      assert.deepEqual(reachConflicts(items, big), [], `${profile.model_name} ${kind}`);
    }
  }
  // Trouper still offers its L-shapes, built the tear-pad way with a spacer beside the corner.
  const trouper = profileOf('724');
  const l = presetItems('l-standard', trouper, piecesOf(trouper), big);
  assert.ok(l && l.some((item) => ['M44', 'SC4'].includes(item.code)));
  assert.ok(validateSectionalStudioLayout(l, big, catalog).valid);
});
