import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Grid, Layers3, Marker, Pencil, Eraser, Plus, Scan, X, Redo2 as Redo, Trash2 as Trash, Undo2 as Undo } from './icons.jsx';
import { COLOURS, MAX_PAGES, PAGE, addLayoutPage, addPage, drawLayout, addPoint, commit, deletePage, drawStroke, emptyBook, emptyHistory, inkedPages, inputAction, loadBook, newStroke, pressureOf, redo, saveBook, toPage, undo } from './sketch.js';

const SIZES = [['S', 1.6], ['M', 2.6], ['L', 4.2]];
const TOOL_ICON = { pen: Pencil, marker: Marker, eraser: Eraser };
const TOOL_NAME = { pen: 'Pen', marker: 'Marker', eraser: 'Eraser' };

/**
 * A drawing pad for Apple Pencil. The Pencil draws the moment it touches; pressure sets the pen's width. Once a Pencil is
 * used, a resting palm leaves no marks. Pages are saved per customer on this device.
 */
export function SketchPad({ customerId, onInked = () => {}, roomLayout = null, pendingLayout = null, onLayoutUsed = () => {} }) {
  const [book, setBook] = useState(emptyBook);
  const [history, setHistory] = useState(emptyHistory);
  const [loaded, setLoaded] = useState(false);
  const [tool, setTool] = useState('pen');
  const [color, setColor] = useState(COLOURS[1][0]);
  const [size, setSize] = useState(SIZES[1][1]);
  const [fingerDraw, setFingerDraw] = useState('auto');
  const [pencilSeen, setPencilSeen] = useState(false);
  const pencilRef = useRef(false); // read during a gesture, before React has re-rendered
  const [confirmClear, setConfirmClear] = useState(false);
  const [full, setFull] = useState(false);
  // Full screen: the page fills the iPad, the rest of the app is hidden, and Escape or Done returns.
  useEffect(() => {
    if (!full) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event) => { if (event.key === 'Escape') setFull(false); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', onKey); };
  }, [full]);
  const frame = useRef(null);
  const baseRef = useRef(null);
  const roomRef = useRef(null);
  const liveRef = useRef(null);
  const live = useRef(null); // { id, stroke }
  const raf = useRef(0);
  const bookRef = useRef(book);
  bookRef.current = book;
  const historyRef = useRef(history);
  historyRef.current = history;
  const inkedRef = useRef(onInked);
  inkedRef.current = onInked;

  useEffect(() => {
    let cancelled = false;
    setLoaded(false);
    loadBook(customerId).then((saved) => { if (!cancelled) { setBook(saved); setHistory(emptyHistory()); setLoaded(true); } });
    return () => { cancelled = true; };
  }, [customerId]);

  useEffect(() => {
    if (!loaded) return undefined;
    const timer = setTimeout(() => { saveBook(customerId, book); inkedRef.current(inkedPages(book)); }, 500);
    return () => clearTimeout(timer);
  }, [book, customerId, loaded]);

  const scale = () => (baseRef.current ? baseRef.current.width / PAGE.width : 1);

  const redrawBase = useCallback(() => {
    const canvas = baseRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const page = bookRef.current.pages[bookRef.current.page];
    page.strokes.forEach((stroke) => drawStroke(ctx, stroke, scale()));
    // The room sits on its own layer under the ink, so the eraser never cuts it.
    const room = roomRef.current;
    if (room) { const roomCtx = room.getContext('2d'); roomCtx.clearRect(0, 0, room.width, room.height); if (page.layout) drawLayout(roomCtx, page.layout, scale()); }
  }, []);

  // Size the canvases to the frame at the screen's pixel density, and redraw when the frame changes size.
  useEffect(() => {
    const element = frame.current;
    if (!element) return undefined;
    const fit = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 3);
      const width = Math.round(element.clientWidth * ratio);
      const height = Math.round((width * PAGE.height) / PAGE.width);
      for (const canvas of [roomRef.current, baseRef.current, liveRef.current]) if (canvas && (canvas.width !== width || canvas.height !== height)) { canvas.width = width; canvas.height = height; }
      redrawBase();
    };
    fit();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    observer?.observe(element);
    window.addEventListener('resize', fit);
    return () => { observer?.disconnect(); window.removeEventListener('resize', fit); };
  }, [redrawBase, loaded]);

  useEffect(() => { redrawBase(); }, [book, redrawBase]);

  // A room sent from Room Builder arrives as a new page once this customer's sketches have loaded.
  useEffect(() => {
    if (!loaded || !pendingLayout) return;
    setBook((current) => addLayoutPage(current, pendingLayout));
    onLayoutUsed();
  }, [loaded, pendingLayout]); // eslint-disable-line react-hooks/exhaustive-deps

  const paintLive = () => {
    raf.current = 0;
    const current = live.current;
    if (!current) return;
    if (current.stroke.tool === 'eraser') { drawStroke(baseRef.current.getContext('2d'), current.stroke, scale()); return; }
    const canvas = liveRef.current;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawStroke(ctx, current.stroke, scale());
  };
  const schedule = () => { if (!raf.current) raf.current = requestAnimationFrame(paintLive); };

  const onDown = (event) => {
    if (event.pointerType === 'pen' && !pencilRef.current) { pencilRef.current = true; setPencilSeen(true); }
    if (live.current) return; // one stroke at a time: a second finger or a palm never joins in
    if (inputAction(event.pointerType, { pencilSeen: pencilRef.current, fingerDraw }) !== 'draw') return;
    event.preventDefault();
    try { event.currentTarget.setPointerCapture?.(event.pointerId); } catch { /* the pointer already lifted */ }
    const rect = event.currentTarget.getBoundingClientRect();
    const stroke = newStroke({ tool, color, size });
    const [x, y] = toPage(event.clientX, event.clientY, rect);
    addPoint(stroke, x, y, pressureOf(event.pointerType, event.pressure));
    live.current = { id: event.pointerId, stroke, rect };
    setConfirmClear(false);
    schedule();
  };
  const onMove = (event) => {
    const current = live.current;
    if (!current || current.id !== event.pointerId) return;
    const coalesced = event.nativeEvent.getCoalescedEvents?.();
    const events = coalesced?.length ? coalesced : [event.nativeEvent];
    for (const item of events) { const [x, y] = toPage(item.clientX, item.clientY, current.rect); addPoint(current.stroke, x, y, pressureOf(item.pointerType || event.pointerType, item.pressure)); }
    schedule();
  };
  const onUp = (event) => {
    const current = live.current;
    if (!current || current.id !== event.pointerId) return;
    live.current = null;
    if (raf.current) { cancelAnimationFrame(raf.current); raf.current = 0; }
    const canvas = liveRef.current;
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    if (!current.stroke.points.length) return;
    const page = bookRef.current.pages[bookRef.current.page];
    const result = commit(bookRef.current, historyRef.current, [...page.strokes, current.stroke]);
    bookRef.current = result.book; historyRef.current = result.history;
    setBook(result.book); setHistory(result.history);
  };

  const apply = (fn) => { const result = fn(book, history); setBook(result.book); setHistory(result.history); };
  useEffect(() => {
    const onKey = (event) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z' || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) return;
      event.preventDefault();
      apply(event.shiftKey ? redo : undo);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const page = book.pages[book.page];
  const clearPage = () => { apply((b, h) => commit(b, h, [])); setConfirmClear(false); };
  const fingerOn = fingerDraw === 'on' || (fingerDraw === 'auto' && !pencilSeen);

  return <section className={`sketch ${full ? 'is-full' : ''}`} aria-label="Sketch pad" role={full ? 'dialog' : undefined} aria-modal={full || undefined}>
    <div className="sketch-tools" role="toolbar" aria-label="Drawing tools">
      <div className="sketch-group" role="group" aria-label="Tool">{['pen', 'marker', 'eraser'].map((name) => { const Icon = TOOL_ICON[name]; return <button key={name} type="button" className={`sketch-btn ${tool === name ? 'on' : ''}`} aria-pressed={tool === name} onClick={() => setTool(name)}><Icon size={20} /><span>{TOOL_NAME[name]}</span></button>; })}</div>
      <div className="sketch-group" role="group" aria-label="Colour">{COLOURS.map(([value, name]) => <button key={value} type="button" className={`sketch-swatch ${color === value ? 'on' : ''}`} aria-pressed={color === value} aria-label={name} disabled={tool === 'eraser'} onClick={() => setColor(value)}><i style={{ background: value }} /></button>)}</div>
      <div className="sketch-group" role="group" aria-label="Line size">{SIZES.map(([label, value]) => <button key={label} type="button" className={`sketch-btn sketch-size ${size === value ? 'on' : ''}`} aria-pressed={size === value} aria-label={`Size ${label}`} onClick={() => setSize(value)}><i style={{ width: 4 + value * 2, height: 4 + value * 2 }} /></button>)}</div>
      <div className="sketch-group sketch-end" role="group" aria-label="History">
        <button type="button" className="sketch-btn" onClick={() => apply(undo)} disabled={!history.past.length} aria-label="Undo"><Undo size={20} /></button>
        <button type="button" className="sketch-btn" onClick={() => apply(redo)} disabled={!history.future.length} aria-label="Redo"><Redo size={20} /></button>
        <button type="button" className={`sketch-btn ${book.grid ? 'on' : ''}`} aria-pressed={book.grid} onClick={() => setBook({ ...book, grid: !book.grid })}><Grid size={20} /><span>Grid</span></button>
        <button type="button" className="sketch-btn sketch-full-btn" onClick={() => setFull(!full)}>{full ? <><X size={20} /><span>Done</span></> : <><Scan size={20} /><span>Full screen</span></>}</button>
      </div>
    </div>

    <div ref={frame} className={`sketch-frame ${book.grid && !page.layout ? 'grid' : ''}`}>
      <canvas ref={roomRef} className="sketch-canvas" aria-hidden="true" />
      <canvas ref={baseRef} className="sketch-canvas" role="img" aria-label={`Sketch, page ${book.page + 1} of ${book.pages.length}`} />
      <canvas ref={liveRef} className="sketch-canvas sketch-live" aria-hidden="true" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={(event) => event.preventDefault()} />
      {loaded && !page.strokes.length && !page.layout && <p className="sketch-hint" aria-hidden="true">{pencilSeen ? 'Draw with Apple Pencil. Your palm is ignored.' : 'Draw with Apple Pencil or your finger.'}</p>}
    </div>

    <div className="sketch-foot">
      <div className="sketch-pages" role="tablist" aria-label="Pages">
        {book.pages.map((item, index) => <button key={index} type="button" role="tab" aria-selected={index === book.page} className={`sketch-page ${index === book.page ? 'on' : ''}`} onClick={() => setBook({ ...book, page: index })}>{item.layout ? `Room ${index + 1}` : `Page ${index + 1}`}</button>)}
        {book.pages.length < MAX_PAGES && <button type="button" className="sketch-page sketch-add" onClick={() => setBook(addPage(book))} aria-label="Add a blank page"><Plus size={18} /></button>}
        {roomLayout && book.pages.length < MAX_PAGES && <button type="button" className="sketch-page" onClick={() => setBook(addLayoutPage(book, roomLayout))}><Layers3 size={18} /> Add room</button>}
      </div>
      <label className="sketch-toggle"><input type="checkbox" checked={fingerOn} onChange={(event) => setFingerDraw(event.target.checked ? 'on' : 'off')} /><span>Draw with finger</span></label>
      {confirmClear
        ? <span className="sketch-confirm"><span>Clear this page?</span><button type="button" className="back-button" onClick={() => setConfirmClear(false)}>Cancel</button><button type="button" className="primary-button" onClick={clearPage}>Clear</button>{book.pages.length > 1 && <button type="button" className="back-button" onClick={() => { setBook(deletePage(book)); setHistory(emptyHistory()); setConfirmClear(false); }}>Delete page</button>}</span>
        : <button type="button" className="back-button" disabled={!page.strokes.length && book.pages.length < 2} onClick={() => setConfirmClear(true)}><Trash size={18} /> Clear</button>}
    </div>
  </section>;
}
