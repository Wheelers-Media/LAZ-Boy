// The sketch pad's model: strokes on fixed-size pages, how Apple Pencil, finger and mouse input are treated, and undo.
// Pure functions, plus a small IndexedDB store (sketches are too big for localStorage on a busy day).
// Coordinates are in page units (PAGE.width × PAGE.height), so a sketch looks the same at any screen size.

import { layoutShapes } from './plan.js';

export const PAGE = { width: 1200, height: 800 };
export const MAX_PAGES = 6;
export const COLOURS = [['#1c1c1e', 'Black'], ['#003349', 'Navy'], ['#a33a2b', 'Red'], ['#2f6b4f', 'Green'], ['#1f5fa8', 'Blue']];
export const TOOLS = ['pen', 'marker', 'eraser'];

/**
 * What a pointer should do. Apple Pencil always draws, the moment it touches. Once a Pencil has been used, a resting palm
 * or finger is ignored so it never leaves marks. Before that (an iPad with no Pencil, or a phone) fingers draw unless the
 * rep turned finger drawing off. A mouse or trackpad draws.
 */
export function inputAction(pointerType, { pencilSeen = false, fingerDraw = 'auto' } = {}) {
  if (pointerType === 'pen') return 'draw';
  if (pointerType === 'touch') {
    if (fingerDraw === 'on') return 'draw';
    if (fingerDraw === 'off') return 'ignore';
    return pencilSeen ? 'ignore' : 'draw';
  }
  return 'draw';
}

/** Pressure from 0 to 1. A mouse reports 0 or 0.5 with no variation, so it gets a steady middle value. */
export const pressureOf = (pointerType, pressure) => (pointerType === 'pen' && pressure > 0 ? Math.min(1, pressure) : 0.5);

/** Line width at a point. The pen thins and thickens with pressure; marker and eraser stay even. */
export function widthAt(tool, size, pressure = 0.5) {
  if (tool === 'marker') return size * 3.2;
  if (tool === 'eraser') return size * 7;
  return Math.max(0.6, size * (0.35 + 1.3 * pressure));
}

const round = (value) => Math.round(value * 10) / 10;

/** Screen point → page point, given the drawn box of the page on screen. */
export function toPage(clientX, clientY, rect) {
  return [round(((clientX - rect.left) / rect.width) * PAGE.width), round(((clientY - rect.top) / rect.height) * PAGE.height)];
}

export const newStroke = ({ tool = 'pen', color = COLOURS[0][0], size = 2.4 } = {}) => ({ tool, color, size, points: [] });

/** Adds a point unless it is within half a unit of the last one (a resting Pencil sends many identical points). */
export function addPoint(stroke, x, y, pressure) {
  const p = stroke.points;
  if (p.length >= 3 && Math.abs(p[p.length - 3] - x) < 0.5 && Math.abs(p[p.length - 2] - y) < 0.5) return stroke;
  p.push(x, y, Math.round(pressure * 100) / 100);
  return stroke;
}

// ---------------------------------------------------------------- pages and undo

export const emptyBook = () => ({ pages: [{ strokes: [] }], page: 0, grid: true });

/** Each undo entry is a whole page before the change, so a stroke, an erase and Clear page all undo the same way. */
export const emptyHistory = () => ({ past: [], future: [] });

export function commit(book, history, nextStrokes) {
  const page = book.pages[book.page];
  const pages = book.pages.map((item, index) => (index === book.page ? { ...item, strokes: nextStrokes } : item));
  return { book: { ...book, pages }, history: { past: [...history.past.slice(-79), { page: book.page, strokes: page.strokes }], future: [] } };
}

export function undo(book, history) {
  const last = history.past.at(-1);
  if (!last) return { book, history };
  const current = book.pages[last.page];
  return { book: { ...book, page: last.page, pages: book.pages.map((item, index) => (index === last.page ? { ...item, strokes: last.strokes } : item)) }, history: { past: history.past.slice(0, -1), future: [...history.future, { page: last.page, strokes: current.strokes }] } };
}

export function redo(book, history) {
  const next = history.future.at(-1);
  if (!next) return { book, history };
  const current = book.pages[next.page];
  return { book: { ...book, page: next.page, pages: book.pages.map((item, index) => (index === next.page ? { ...item, strokes: next.strokes } : item)) }, history: { past: [...history.past, { page: next.page, strokes: current.strokes }], future: history.future.slice(0, -1) } };
}

export function addPage(book) {
  if (book.pages.length >= MAX_PAGES) return book;
  return { ...book, pages: [...book.pages, { strokes: [] }], page: book.pages.length };
}

/**
 * A new page with a Room Builder room drawn underneath, to draw doors, windows and notes on with the Pencil.
 * The room is a copy taken now; changing the room later does not move ink already drawn on it.
 */
export function addLayoutPage(book, layout) {
  if (!layoutShapes(layout)) return book;
  const blank = book.pages.length === 1 && !book.pages[0].strokes.length && !book.pages[0].layout;
  if (blank) return { ...book, pages: [{ strokes: [], layout }], page: 0 };
  if (book.pages.length >= MAX_PAGES) return book;
  return { ...book, pages: [...book.pages, { strokes: [], layout }], page: book.pages.length };
}

/** Deleting the only page leaves one blank page. */
export function deletePage(book, index = book.page) {
  const pages = book.pages.filter((_, at) => at !== index);
  return pages.length ? { ...book, pages, page: Math.min(index, pages.length - 1) } : emptyBook();
}

/** How many pages have any ink, which is what the customer record and report count. */
export const inkedPages = (book) => (book?.pages || []).filter((page) => page.layout || page.strokes.some((stroke) => stroke.tool !== 'eraser' && stroke.points.length)).length;

/** A saved book made safe: unknown shapes become an empty book, and the open page is kept in range. */
export function normalizeBook(saved) {
  if (!saved || !Array.isArray(saved.pages) || !saved.pages.length) return emptyBook();
  const pages = saved.pages.slice(0, MAX_PAGES).map((page) => ({ strokes: Array.isArray(page?.strokes) ? page.strokes.filter((stroke) => stroke && TOOLS.includes(stroke.tool) && Array.isArray(stroke.points)) : [], ...(layoutShapes(page?.layout) ? { layout: page.layout } : {}) }));
  return { pages, page: Math.min(Math.max(0, Number(saved.page) || 0), pages.length - 1), grid: saved.grid !== false };
}

// ---------------------------------------------------------------- drawing (canvas 2D, also used for the printed report)

/** Draws one stroke. Points are joined with curves through their midpoints, so lines look smooth rather than jagged. */
export function drawStroke(ctx, stroke, scale = 1) {
  const p = stroke.points;
  if (p.length < 3) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
  ctx.globalAlpha = stroke.tool === 'marker' ? 0.32 : 1;
  ctx.strokeStyle = stroke.tool === 'eraser' ? '#000' : stroke.color;
  if (p.length === 3) {
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.arc(p[0] * scale, p[1] * scale, (widthAt(stroke.tool, stroke.size, p[2]) * scale) / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  if (stroke.tool !== 'pen') {
    // Even width: one path, so a translucent marker does not darken where its segments overlap.
    ctx.lineWidth = widthAt(stroke.tool, stroke.size) * scale;
    ctx.beginPath();
    ctx.moveTo(p[0] * scale, p[1] * scale);
    for (let i = 3; i < p.length - 3; i += 3) ctx.quadraticCurveTo(p[i] * scale, p[i + 1] * scale, ((p[i] + p[i + 3]) / 2) * scale, ((p[i + 1] + p[i + 4]) / 2) * scale);
    ctx.lineTo(p[p.length - 3] * scale, p[p.length - 2] * scale);
    ctx.stroke();
    ctx.restore();
    return;
  }
  // Pen: short segments, each with the width of its pressure.
  let lastX = p[0]; let lastY = p[1];
  for (let i = 3; i < p.length; i += 3) {
    const midX = i + 3 < p.length ? (p[i] + p[i + 3]) / 2 : p[i];
    const midY = i + 3 < p.length ? (p[i + 1] + p[i + 4]) / 2 : p[i + 1];
    ctx.lineWidth = widthAt('pen', stroke.size, p[i + 2]) * scale;
    ctx.beginPath();
    ctx.moveTo(lastX * scale, lastY * scale);
    ctx.quadraticCurveTo(p[i] * scale, p[i + 1] * scale, midX * scale, midY * scale);
    ctx.stroke();
    lastX = midX; lastY = midY;
  }
  ctx.restore();
}

export function drawGrid(ctx, scale = 1, color = 'rgba(0, 51, 73, .1)') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  for (let x = 50; x < PAGE.width; x += 50) { ctx.beginPath(); ctx.moveTo(x * scale, 0); ctx.lineTo(x * scale, PAGE.height * scale); ctx.stroke(); }
  for (let y = 50; y < PAGE.height; y += 50) { ctx.beginPath(); ctx.moveTo(0, y * scale); ctx.lineTo(PAGE.width * scale, y * scale); ctx.stroke(); }
  ctx.restore();
}

const feet = (inches) => { const whole = Math.floor(inches / 12); const rest = Math.round(inches - whole * 12); return rest ? `${whole}′ ${rest}″` : `${whole}′`; };

/** Where the room sits on the page: scaled to fit with room for its measurements, and centred. */
export function layoutFrame(layout, margin = 70) {
  const model = layoutShapes(layout);
  if (!model) return null;
  const unit = Math.min((PAGE.width - margin * 2) / model.width, (PAGE.height - margin * 2) / model.height);
  return { model, unit, left: (PAGE.width - model.width * unit) / 2, top: (PAGE.height - model.height * unit) / 2 };
}

/** Draws a Room Builder room under the ink: the walls, a 1-foot grid, each piece numbered, and the room's size. */
export function drawLayout(ctx, layout, scale = 1) {
  const frame = layoutFrame(layout);
  if (!frame) return;
  const { model, unit, left, top } = frame;
  const k = scale * unit;
  ctx.save();
  ctx.translate(left * scale, top * scale);
  ctx.strokeStyle = 'rgba(0, 51, 73, .12)';
  ctx.lineWidth = 1 * scale;
  for (let x = 12; x < model.width; x += 12) { ctx.beginPath(); ctx.moveTo(x * k, 0); ctx.lineTo(x * k, model.height * k); ctx.stroke(); }
  for (let y = 12; y < model.height; y += 12) { ctx.beginPath(); ctx.moveTo(0, y * k); ctx.lineTo(model.width * k, y * k); ctx.stroke(); }
  for (const shape of model.shapes) {
    ctx.save();
    ctx.translate((shape.x + shape.width / 2) * k, (shape.y + shape.height / 2) * k);
    if (shape.turn) ctx.rotate((shape.turn * Math.PI) / 180);
    ctx.fillStyle = '#E6E2D5';
    ctx.strokeStyle = '#003349';
    ctx.lineWidth = 1.5 * scale;
    ctx.fillRect((-shape.width / 2) * k, (-shape.height / 2) * k, shape.width * k, shape.height * k);
    ctx.strokeRect((-shape.width / 2) * k, (-shape.height / 2) * k, shape.width * k, shape.height * k);
    ctx.rotate(shape.turn ? (-shape.turn * Math.PI) / 180 : 0);
    ctx.fillStyle = '#003349';
    ctx.font = `700 ${18 * scale}px Arial, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(shape.number), 0, 0);
    ctx.restore();
  }
  ctx.strokeStyle = '#003349';
  ctx.lineWidth = 6 * scale;
  ctx.strokeRect(0, 0, model.width * k, model.height * k);
  ctx.fillStyle = '#003349';
  ctx.font = `700 ${22 * scale}px Arial, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
  ctx.fillText(feet(model.width), (model.width * k) / 2, -12 * scale);
  ctx.save();
  ctx.translate(-14 * scale, (model.height * k) / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText(feet(model.height), 0, 0);
  ctx.restore();
  ctx.restore();
}

/** A page as a PNG data URL on white, for the report and printing. Ink is drawn on its own layer so the eraser never cuts the grid. */
export function pageToImage(page, { grid = true, scale = 1 } = {}) {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = PAGE.width * scale; canvas.height = PAGE.height * scale;
  const ink = document.createElement('canvas');
  ink.width = canvas.width; ink.height = canvas.height;
  const inkCtx = ink.getContext('2d');
  page.strokes.forEach((stroke) => drawStroke(inkCtx, stroke, scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (grid && !page.layout) drawGrid(ctx, scale);
  if (page.layout) drawLayout(ctx, page.layout, scale);
  ctx.drawImage(ink, 0, 0);
  return canvas.toDataURL('image/png');
}

// ---------------------------------------------------------------- storage

const DB = 'lzb-sketches';
const STORE = 'books';
const memory = new Map(); // used when IndexedDB is unavailable (private browsing on some devices)

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('no indexedDB')); return; }
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run(mode, action) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = action(tx.objectStore(STORE));
    tx.oncomplete = () => { db.close(); resolve(request?.result); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export async function loadBook(customerId) {
  if (!customerId) return emptyBook();
  try { return normalizeBook(await run('readonly', (store) => store.get(customerId))); } catch { return normalizeBook(memory.get(customerId)); }
}

export async function saveBook(customerId, book) {
  if (!customerId) return;
  try { await run('readwrite', (store) => store.put(book, customerId)); } catch { memory.set(customerId, book); }
}

export async function deleteBooks(customerIds = []) {
  for (const id of customerIds) memory.delete(id);
  try { await run('readwrite', (store) => { customerIds.forEach((id) => store.delete(id)); return null; }); } catch { /* nothing stored */ }
}

