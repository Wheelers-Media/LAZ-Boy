import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_PAGES, PAGE, addPage, addPoint, commit, deletePage, emptyBook, emptyHistory, inkedPages, inputAction, newStroke, normalizeBook, pressureOf, redo, toPage, undo, widthAt } from '../src/sketch.js';

test('Apple Pencil always draws; a palm is ignored once a Pencil has been used', () => {
  assert.equal(inputAction('pen'), 'draw');
  assert.equal(inputAction('touch', { pencilSeen: false }), 'draw', 'no Pencil yet: fingers draw');
  assert.equal(inputAction('touch', { pencilSeen: true }), 'ignore', 'palm rejection after the Pencil is used');
  assert.equal(inputAction('touch', { pencilSeen: true, fingerDraw: 'on' }), 'draw', 'the rep can turn finger drawing back on');
  assert.equal(inputAction('touch', { fingerDraw: 'off' }), 'ignore');
  assert.equal(inputAction('mouse'), 'draw');
});

test('pressure varies pen width; mouse gets a steady middle pressure', () => {
  assert.equal(pressureOf('mouse', 0), 0.5);
  assert.equal(pressureOf('pen', 0.9), 0.9);
  assert.ok(widthAt('pen', 2, 1) > widthAt('pen', 2, 0.1));
  assert.equal(widthAt('marker', 2, 0.1), widthAt('marker', 2, 1));
});

test('screen points map to page units at any screen size', () => {
  assert.deepEqual(toPage(150, 100, { left: 50, top: 0, width: 600, height: 400 }), [200, 200]);
  assert.deepEqual(toPage(650, 400, { left: 50, top: 0, width: 600, height: 400 }), [PAGE.width, PAGE.height]);
});

test('a resting Pencil does not pile up identical points', () => {
  const stroke = newStroke();
  addPoint(stroke, 10, 10, 0.5); addPoint(stroke, 10.2, 10.1, 0.5); addPoint(stroke, 20, 10, 0.5);
  assert.equal(stroke.points.length, 6);
});

test('undo and redo restore pages, including after Clear page', () => {
  let book = emptyBook(); let history = emptyHistory();
  const line = { ...newStroke(), points: [0, 0, 0.5, 10, 10, 0.5] };
  ({ book, history } = commit(book, history, [line]));
  ({ book, history } = commit(book, history, []));
  assert.equal(book.pages[0].strokes.length, 0);
  ({ book, history } = undo(book, history));
  assert.equal(book.pages[0].strokes.length, 1);
  ({ book, history } = redo(book, history));
  assert.equal(book.pages[0].strokes.length, 0);
  ({ book, history } = undo(book, history));
  ({ book, history } = undo(book, history));
  assert.equal(book.pages[0].strokes.length, 0);
  assert.equal(history.past.length, 0);
});

test('pages: add up to the limit, delete the last one leaves a blank page, count only inked pages', () => {
  let book = emptyBook();
  for (let i = 0; i < 10; i += 1) book = addPage(book);
  assert.equal(book.pages.length, MAX_PAGES);
  assert.equal(inkedPages(book), 0);
  book.pages[1] = { strokes: [{ ...newStroke(), points: [1, 1, 0.5] }] };
  book.pages[2] = { strokes: [{ ...newStroke({ tool: 'eraser' }), points: [1, 1, 0.5] }] };
  assert.equal(inkedPages(book), 1);
  assert.deepEqual(deletePage(emptyBook()), emptyBook());
});

test('a corrupt saved sketch opens as a blank book', () => {
  assert.deepEqual(normalizeBook(null), emptyBook());
  assert.deepEqual(normalizeBook({ pages: 'x' }), emptyBook());
  const book = normalizeBook({ pages: [{ strokes: [{ tool: 'laser', points: [] }, { tool: 'pen', color: '#000', size: 2, points: [1, 2, 0.5] }] }], page: 9 });
  assert.equal(book.pages[0].strokes.length, 1);
  assert.equal(book.page, 0);
});

test('a Room Builder room becomes a sketch page; ink on it undoes without losing the room', async () => {
  const { addLayoutPage, layoutFrame } = await import('../src/sketch.js');
  const layout = { room: { width: 240, height: 168 }, items: [{ code: '44A', name: 'Chaise', free: false, x: 0, y: 0, width: 35, height: 68, baseWidth: 35, baseHeight: 68, rotation: 0 }] };
  let book = addLayoutPage(emptyBook(), layout);
  assert.equal(book.pages.length, 1, 'a blank first page is reused');
  assert.ok(book.pages[0].layout);
  let history = emptyHistory();
  ({ book, history } = commit(book, history, [{ ...newStroke(), points: [1, 1, 0.5] }]));
  ({ book, history } = undo(book, history));
  assert.ok(book.pages[0].layout, 'undo keeps the room');
  book = addLayoutPage(book, layout);
  assert.equal(book.pages.length, 2);
  assert.equal(inkedPages(book), 2, 'a room page counts even before any ink');
  assert.equal(addLayoutPage(emptyBook(), { room: {} }).pages[0].layout, undefined, 'a broken layout adds nothing');
  const frame = layoutFrame(layout);
  assert.ok(frame.left >= 70 && frame.top >= 70, 'the room keeps a margin for its measurements');
  assert.ok(Math.abs(frame.unit - Math.min(1060 / 240, 660 / 168)) < 1e-9);
  assert.deepEqual(normalizeBook({ pages: [{ strokes: [], layout }] }).pages[0].layout, layout);
});
