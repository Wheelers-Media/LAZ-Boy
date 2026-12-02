import React, { useEffect, useMemo, useRef, useState } from 'react';
import { readSaved, writeSaved } from './persist.js';
import { layoutSnapshot } from './plan.js';
import { CoverPicker } from './CoverPicker.jsx';
import { lineFromSectional, lineFromSku, lineFromLead } from './plan.js';
import { ChairArt, ReachArt, freeTransform } from './ChairArt.jsx';
import { PieceConfigurator } from './PieceConfigurator.jsx';
import { GuidedAdd } from './GuidedAdd.jsx';
import { configureStyle } from './pieceConfig.js';
import { Armchair, Check, ChevronDown, ChevronLeft, ClipboardCheck, X, Copy, Plus, Minus, Info, Layers3, Printer, Redo2, RotateCw, Scan, Sofa, Trash2, Undo2, Pencil } from './icons.jsx';
import { selectCoverMatcher, buildSectionalStudioRmsLine, formatWallProximity, getWallClearance, getModelCoverSwatches, getSectionalPieceOptions, sectionalPiecesForFamily, validateSectionalStudioLayout } from './logic.js';
import { insideRoom, overlaps, createFreeItem, createItem, applyPlacement, findFreeSpot, formatInches, placementCandidates, rankPlacements, layoutSummary, normalizeRotation, parsePieceDimensions, turnItemTo, presetItems, PRESET_LAYOUTS, ROOM_SIZES, clampRoomFeet, savedRoomSize, reachConflicts, describeReachConflict, backClearancePolygon, reachRect, resolveMove, rotateItem } from './floorplan.js';

const narrowScreen = () => typeof window !== 'undefined' && window.matchMedia?.('(max-width: 800px)').matches;
const WALL = 4;
const MARGIN = 18;

/** Top-down drawing of one piece, in real inches. At rotation 0 the back is at the top and the seat faces down. */
export function PieceArt({ item }) {
  if (item.free && item.kind !== 'ottoman') return <ChairArt item={item} />;
  const w = item.baseWidth;
  const d = item.baseHeight;
  const kind = item.kind;
  const back = Math.min(9, d * 0.22);
  const arm = Math.min(8, w * 0.18);
  // Left/right is the sitter's. Seen from above with the seat facing down, the sitter's left is the drawing's right.
  const sitterLeftArm = ['seat', 'arm-left', 'chaise-left'].includes(kind);
  const sitterRightArm = ['seat', 'arm-right', 'chaise-right'].includes(kind);
  const leftArm = sitterRightArm; // arm drawn at the drawing's left edge
  const rightArm = sitterLeftArm; // arm drawn at the drawing's right edge
  // A storage arm (Tahoe 6AL/6AR) is all arm: no seat.
  if (item.storageArm) return <g><rect className="fp-body" width={w} height={d} rx="2.5" /><rect className="fp-arm" width={w} height={d} rx="2.5" /></g>;
  // A sofa with an attached corner: the back wraps around its corner end, and the corner seat is its own square cushion.
  const cornerSeat = item.attachedCorner ? d - back : 0;
  const from = leftArm ? arm : item.attachedCorner === 'left' ? back + cornerSeat : 0;
  const to = w - (rightArm ? arm : item.attachedCorner === 'right' ? back + cornerSeat : 0);
  // Seat count from the catalog (seat_cushions); the 24" estimate is only a fallback for pieces without one.
  const seatCount = item.seatCushions || Math.max(1, Math.round((to - from) / 24));
  const seatWidth = (to - from) / seatCount;
  const cushion = (index) => <rect key={index} className="fp-cushion" x={from + index * seatWidth + 0.8} y={back + 0.8} width={seatWidth - 1.6} height={d - back - 1.6} rx="2.5" />;
  const cornerCushion = item.attachedCorner && <rect className="fp-cushion" x={(item.attachedCorner === 'left' ? back : w - back - cornerSeat) + 0.8} y={back + 0.8} width={cornerSeat - 1.6} height={d - back - 1.6} rx="2.5" />;
  const recliner = Boolean(item.reachIn) && !/sleep/i.test(item.key); // a sleeper's reach is the bed, not a recline
  if (kind === 'console') {
    return <g><rect className="fp-body" width={w} height={d} rx="2.5" /><rect className="fp-back" x="1.5" y="1.5" width={w - 3} height={d * 0.34} rx="1.5" />
      <circle className="fp-detail" cx={w / 2 - 3.6} cy={d * 0.66} r="2.2" /><circle className="fp-detail" cx={w / 2 + 3.6} cy={d * 0.66} r="2.2" /></g>;
  }
  if (kind === 'ottoman') {
    return <g><rect className="fp-body" width={w} height={d} rx="4" /><rect className="fp-cushion" x="1.5" y="1.5" width={w - 3} height={d - 3} rx="3" /><path className="fp-stitch" d={`M${w / 2} 4V${d - 4}M4 ${d / 2}H${w - 4}`} /></g>;
  }
  if (kind === 'corner') {
    // Corner: the back runs along the two walls (top and left) and the seat faces the inner corner, where the
    // neighbours attach on the right and bottom faces (`attach` long, published D). The footprint is L x L.
    // Tear pads (2026-12-02 check): a "Rounded Corner" (44C, 60C, 8C0) has a quarter-circle BACK centred on the inner
    // corner, with a small chamfer at the seat front; a square corner (6CC) has a square back. Both show one seat cushion.
    const attach = Math.min(item.attachIn || w * 0.6, w);
    const t = back;
    const rounded = item.cornerShape === 'rounded';
    const r = w - t;
    const outline = rounded ? `M0 ${w}A${w} ${w} 0 0 1 ${w} 0V${attach}L${attach} ${w}Z` : `M0 0H${w}V${attach}L${attach} ${w}H0Z`;
    const seat = rounded ? `M${t} ${w}A${r} ${r} 0 0 1 ${w} ${t}V${attach}L${attach} ${w}Z` : `M${t} ${t}H${w}V${attach}L${attach} ${w}H${t}Z`;
    return <g><path className="fp-body fp-corner" d={outline} /><path className="fp-back" d={outline} />
      <path className="fp-cushion fp-corner" d={seat} /></g>;
  }
  return <g><rect className="fp-body" width={w} height={d} rx="3" /><rect className="fp-back" width={w} height={back} rx="2" />
    {item.attachedCorner && <rect className="fp-back" x={item.attachedCorner === 'left' ? 0 : w - back} width={back} height={d} rx="2" />}
    {leftArm && <rect className="fp-arm" width={arm} height={d} rx="2" />}{rightArm && <rect className="fp-arm" x={w - arm} width={arm} height={d} rx="2" />}
    {cornerCushion}{Array.from({ length: seatCount }, (_, index) => cushion(index))}
    {recliner && <path className="fp-stitch" d={`M${(from + to) / 2 - 5} ${d - 7}l5 4l5 -4`} />}</g>;
}

/** Published size: a corner's footprint is W along each wall, but its catalog label is W x D (D = the attach edge). */
const publishedSize = (item) => ({ width: item.publishedWidth || item.baseWidth, depth: item.attachIn || item.baseHeight });

const pieceTransform = (item) => {
  if (item.free) return freeTransform(item);
  const { x, y, baseWidth: w, baseHeight: d } = item;
  const flip = item.mirror ? ` translate(${w} 0) scale(-1 1)` : '';
  return `${rotationTransform(normalizeRotation(item.rotation), x, y, w, d)}${flip}`;
};
const rotationTransform = (rotation, x, y, w, d) => {
  switch (rotation) {
    case 90: return `translate(${x} ${y}) translate(${d} 0) rotate(90)`;
    case 180: return `translate(${x} ${y}) translate(${w} ${d}) rotate(180)`;
    case 270: return `translate(${x} ${y}) translate(0 ${w}) rotate(270)`;
    default: return `translate(${x} ${y})`;
  }
};

/** Where a piece's label sits on the plan. A corner's box centre is the empty void in front of the wedge, so use its seat. */
const labelPoint = (item) => {
  if (item.free) return { x: item.x + item.width / 2, y: item.y + item.height / 2 };
  const { x, y, baseWidth: w, baseHeight: d } = item;
  let lx = w / 2; let ly = d / 2;
  if (item.kind === 'corner') { const at = item.cornerShape === 'rounded' ? 0.62 : 0.42; lx = w * at; ly = w * at; }
  if (item.mirror) lx = w - lx;
  switch (normalizeRotation(item.rotation)) {
    case 90: return { x: x + d - ly, y: y + lx };
    case 180: return { x: x + w - lx, y: y + d - ly };
    case 270: return { x: x + ly, y: y + w - lx };
    default: return { x: x + lx, y: y + ly };
  }
};

const extent = (items) => {
  const x0 = Math.min(...items.map((item) => item.x)); const y0 = Math.min(...items.map((item) => item.y));
  const x1 = Math.max(...items.map((item) => item.x + item.width)); const y1 = Math.max(...items.map((item) => item.y + item.height));
  return { x0, y0, width: x1 - x0, height: y1 - y0 };
};
/** Feet typed by hand: kept as typed until the field is left or Enter is pressed, so "16" never passes through 8. */
function FeetInput({ value, onCommit, label }) {
  const [draft, setDraft] = useState(null);
  const done = () => { if (draft !== null && draft.trim() !== '') onCommit(draft); setDraft(null); };
  return <input type="number" inputMode="numeric" min="8" max="40" value={draft ?? value} aria-label={label}
    onChange={(event) => setDraft(event.target.value)} onBlur={done} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />;
}

/** A layout drawn small for the layout picker. Every tile shares one scale (`span`), so a loveseat looks smaller than a U-shape. */
function MiniLayout({ items, span }) {
  const box = extent(items);
  const w = Math.max(span?.width || 0, box.width) + 8; const h = Math.max(span?.height || 0, box.height) + 8;
  return <svg className="setup-mini" viewBox={`${box.x0 + box.width / 2 - w / 2} ${box.y0 + box.height / 2 - h / 2} ${w} ${h}`} aria-hidden="true" focusable="false">
    {items.map((item) => <g key={item.id} transform={pieceTransform(item)}><PieceArt item={item} /></g>)}
  </svg>;
}

export function SectionalDesignStudio({ catalog, onCopy, onAddToPlan = () => {}, initialModelCode = '724', initialStyle = null, onStyleUsed, onBuild, onReport, onLayout, onModelChange, onExit, onSketch }) {
  const profiles = (catalog.product_profiles || []).filter((profile) => profile.pieces?.length);
  // The room you were building is kept across tab changes and reloads.
  const saved = useRef(null);
  if (saved.current === null) {
    const raw = readSaved('room', null);
    saved.current = raw && Array.isArray(raw.items) && raw.items.every((item) => item && item.id && Number.isFinite(item.x) && Number.isFinite(item.y)) ? raw : {};
  }
  const keep = saved.current;
  const [modelCode, setModelCode] = useState(String(keep.items?.length && profiles.some((entry) => String(entry.model_code) === String(keep.modelCode)) ? keep.modelCode : initialModelCode));
  const profile = profiles.find((item) => String(item.model_code) === modelCode) || profiles[0];
  const [selectedKey, setSelectedKey] = useState('');
  const [variantByKey, setVariantByKey] = useState(keep.variantByKey || {});
  const [focus, setFocus] = useState(false);
  const [panel, setPanel] = useState(() => (narrowScreen() ? '' : 'pieces'));
  const [alt, setAlt] = useState(null); // other connection spots for the piece that was just placed
  // Saved pieces pick up today's recline data (reach, the reclining seat of a loveseat, space behind), so old plans follow the same rules.
  const [items, setItems] = useState(() => (keep.items || []).map((item) => {
    if (item.free) { const clearance = item.reachIn ? getWallClearance(catalog, item.prefix, item.modelCode) : null; return { ...item, wallClearanceIn: clearance?.inches || item.wallClearanceIn || null, wallClearanceRange: clearance?.range || null }; }
    const owner = profiles.find((entry) => String(entry.model_code) === String(item.modelCode));
    const piece = owner && sectionalPiecesForFamily(catalog, owner.sectional_family, String(owner.model_code)).find((entry) => entry.key === item.key);
    const fresh = piece && createItem(piece, owner, item.x, item.y, item.rotation, item.code, { mirror: item.mirror });
    return fresh ? { ...item, reachIn: fresh.reachIn, reachSpan: fresh.reachSpan, wallClearanceIn: fresh.wallClearanceIn, wallClearanceRange: fresh.wallClearanceRange } : item;
  }));
  const [selectedId, setSelectedId] = useState('');
  const [roomWidth, setRoomWidth] = useState(() => savedRoomSize(keep).width);
  const [roomDepth, setRoomDepth] = useState(() => savedRoomSize(keep).depth);
  const [snapEdges, setSnapEdges] = useState(keep.snapEdges !== false);
  const [showReach, setShowReach] = useState(keep.showReach !== false);
  const [clean, setClean] = useState(false); // customer view: hides grid, sizes and reach
  const [confirmClear, setConfirmClear] = useState(false);
  const [showSizes, setShowSizes] = useState(keep.showSizes !== false);
  const [coverEditId, setCoverEditId] = useState('');
  const [notice, setNotice] = useState('');
  // Notices are a brief heads-up, not a panel: they clear themselves so the plan stays in view.
  useEffect(() => { if (!notice) return undefined; const timer = setTimeout(() => setNotice(''), notice.length > 80 ? 6000 : 3500); return () => clearTimeout(timer); }, [notice]);
  const [history, setHistory] = useState({ past: [], future: [] });
  const svgRef = useRef(null);
  const dragRef = useRef(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const pieces = useMemo(() => profile ? sectionalPiecesForFamily(catalog, profile.sectional_family, String(profile.model_code)) : [], [catalog, profile]);
  const selectedPiece = pieces.find((piece) => piece.key === selectedKey) || pieces[0];
  const variants = selectedPiece?.variants?.length ? selectedPiece.variants : (selectedPiece?.prefix || '').split('/').map((code) => ({ code: code.trim(), label: '' }));
  const selectedCode = variants.find((entry) => entry.code === variantByKey[selectedPiece?.key])?.code || variants[0]?.code || selectedPiece?.prefix?.split('/')[0]?.trim() || '';
  const selectedSource = profile?.pieces.find((entry) => entry.key === selectedPiece?.key);
  const selectedSize = parsePieceDimensions(selectedSource?.dimensions_text);
  const room = useMemo(() => ({ width: roomWidth * 12, height: roomDepth * 12 }), [roomWidth, roomDepth]);
  const sectionalItems = useMemo(() => items.filter((item) => !item.free), [items]);
  const freeItems = useMemo(() => items.filter((item) => item.free), [items]);
  const validation = useMemo(() => {
    const base = sectionalItems.length ? validateSectionalStudioLayout(sectionalItems, room, catalog) : { valid: freeItems.length > 0, errors: freeItems.length ? [] : ['Add a piece to the floor plan.'], warnings: [] };
    const errors = [...base.errors];
    freeItems.forEach((item, index) => {
      if (!insideRoom(item, room)) errors.push(`${item.code} is outside the room.`);
      items.forEach((other, at) => { if (other.id !== item.id && (other.free ? items.indexOf(item) < at : true) && overlaps(item, other)) errors.push(`${item.code} overlaps ${other.code}.`); });
    });
    reachConflicts(items, room).forEach((entry) => errors.push(describeReachConflict(entry)));
    return { ...base, errors, valid: errors.length === 0 && (sectionalItems.length ? base.valid : freeItems.length > 0) };
  }, [sectionalItems, freeItems, items, room, catalog]);
  // Offer only layouts this collection can really build: every piece exists and the finished plan passes the same checks as a hand-built one.
  const availablePresets = useMemo(() => {
    if (!profile) return [];
    const big = { width: 1200, height: 1200 };
    return PRESET_LAYOUTS.map(([key, text]) => ({ key, text, items: presetItems(key, profile, pieces, big) }))
      .filter((preset) => preset.items && validateSectionalStudioLayout(preset.items, big, catalog).valid);
  }, [catalog, profile, pieces]);
  const reach = reachConflicts(items, room);
  const summary = layoutSummary(items, room);
  // Every piece carries its own cover. Modular pieces keep it on `cover`; chairs keep it in their configuration.
  const swatchesFor = (item) => getModelCoverSwatches(catalog, item.modelCode, item.free ? item.prefix : item.code);
  const coverOf = (item) => (item.free ? item.config?.cover : item.cover) || '';
  const allShared = useMemo(() => {
    const lists = items.map((item) => getModelCoverSwatches(catalog, item.modelCode, item.free ? item.prefix : item.code));
    return lists.length ? lists[0].filter((cover) => lists.every((list) => list.some((entry) => entry.code === cover.code))) : [];
  }, [catalog, items]);
  // A cover is Select for the whole plan only when it is Select on every piece (otherwise some piece would carry an upcharge).
  const sharedSelect = useMemo(() => {
    const matchers = items.map((item) => selectCoverMatcher(catalog, item.modelCode, item.free ? item.prefix : item.code));
    return matchers.length && matchers.every(Boolean) ? (swatch) => matchers.every((match) => match(swatch)) : null;
  }, [catalog, items]);
  const setCoverFor = (ids, code) => {
    const next = itemsRef.current.map((item) => {
      if (!ids.includes(item.id)) return item;
      const swatch = swatchesFor(item).find((entry) => entry.code === code);
      if (!swatch) return item;
      return item.free ? { ...item, config: { ...item.config, cover: code, coverName: swatch.name || '', coverMaterial: swatch.material || '' } } : { ...item, cover: code, coverName: swatch.name || '' };
    });
    commit(next);
  };
  const modularReady = sectionalItems.every((item) => coverOf(item) && swatchesFor(item).some((entry) => entry.code === coverOf(item)));
  const coverReady = sectionalItems.length > 0 && modularReady;
  const freeResults = freeItems.map((item) => ({ item, ...configureStyle(catalog, item.modelCode, item.prefix, item.config || {}) }));
  const canCopy = items.length > 0 && validation.valid && modularReady && freeResults.every((entry) => entry.complete);
  const lineFor = (piece) => { const match = coverOf(piece).match(/^([A-Z]{1,3})(\d{4})(\d{2})$/); return match ? buildSectionalStudioRmsLine(piece, match[1], match[2], match[3]) : `${piece.code}-${piece.modelCode}`; };
  const rmsRows = sectionalItems.map(lineFor);
  const rmsText = [...rmsRows, ...freeResults.map((entry) => entry.sku).filter(Boolean)].join('\n');
  const coverNameOf = (item) => { const code = coverOf(item); if (!code) return ''; const swatch = swatchesFor(item).find((entry) => entry.code === code); return `${code}${swatch?.name ? ` · ${swatch.name}` : ''}`; };
  const selectedItem = items.find((item) => item.id === selectedId);

  const commit = (next) => {
    setHistory((current) => ({ past: [...current.past.slice(-59), itemsRef.current], future: [] }));
    setItems(next);
  };
  const undo = () => setHistory((current) => {
    setAlt(null);
    if (!current.past.length) return current;
    const previous = current.past[current.past.length - 1];
    setItems(previous);
    return { past: current.past.slice(0, -1), future: [itemsRef.current, ...current.future] };
  });
  const redo = () => setHistory((current) => {
    setAlt(null);
    if (!current.future.length) return current;
    const [next, ...rest] = current.future;
    setItems(next);
    return { past: [...current.past, itemsRef.current], future: rest };
  });
  const setProfile = (code) => {
    setAlt(null);
    setModelCode(code);
    setItems(itemsRef.current.filter((item) => item.free)); setHistory({ past: [], future: [] }); setSelectedId(''); setSelectedKey(''); setVariantByKey({}); setNotice('');
    onModelChange?.(code);
  };
  const validateTrial = (list) => validateSectionalStudioLayout(list, room, catalog);
  const spotsFor = (draft, list = sectionalItems) => (list.length ? rankPlacements(draft, placementCandidates(draft, list, room), list, room, { validate: (trial) => validateTrial(trial.filter((entry) => !entry.free)), selectedId, others: freeItems }).filter((spot) => spot.clearanceOk && !freeItems.some((other) => overlaps({ ...draft, x: spot.x, y: spot.y, width: spot.width, height: spot.height }, other))) : []);
  const addPiece = (piece) => {
    if (!profile || !piece) return;
    const code = variants.length && selectedPiece?.key === piece.key ? selectedCode : (variantByKey[piece.key] || '');
    const draft = createItem(piece, profile, 0, 0, 0, code || undefined);
    if (!draft) { setNotice('This piece has no width and depth in the catalog, so it cannot be drawn to scale.'); return; }
    setSelectedKey(piece.key);
    const spots = spotsFor(draft);
    if (spots.length) {
      const best = spots[0];
      const anchor = items.find((entry) => entry.id === best.anchorId);
      commit([...applyPlacement(sectionalItems, draft, best), ...freeItems]);
      setSelectedId(draft.id);
      setAlt(spots.length > 1 ? { id: draft.id, draft, base: sectionalItems, spots, index: 0 } : null);
      setNotice(`${best.shift ? 'Slotted in at' : 'Joined to'} the ${best.anchorSide} side of ${anchor?.code || 'the last piece'}.${best.shift ? ' The pieces beyond it slid along to make room.' : ''}${spots.length > 1 ? ` ${spots.length - 1} other spot${spots.length > 2 ? 's' : ''} fit.` : ''}${best.errors.length ? ` ${best.errors[0]}` : ''}`);
    } else {
      const spot = findFreeSpot(draft, items, room);
      if (!spot) { setNotice('There is no free space left in this room for that piece. Make the room larger or remove a piece.'); return; }
      commit([...items, { ...draft, ...spot }]); setSelectedId(draft.id); setAlt(null);
      setNotice(sectionalItems.length ? 'No connection leaves every seat room to recline, so it was placed loose. Try a console or armless chair beside the corner, or move a neighbour.' : '');
    }
    if (narrowScreen()) setFocus(true);
  };
  const [modelQuery, setModelQuery] = useState('');
  const [searchAll, setSearchAll] = useState(false);
  const guideRows = useMemo(() => (catalog.style_index_2026?.styles || []).filter((row) => row.kind === 'style' && row.dims?.width > 0 && row.dims?.depth > 0), [catalog]);
  const modelHits = useMemo(() => {
    const q = modelQuery.trim().toLowerCase();
    if (!q) return [];
    return guideRows.filter((row) => `${row.name} ${row.prefix}${row.model} ${row.model} ${row.category || ''}`.toLowerCase().includes(q)).slice(0, 24);
  }, [guideRows, modelQuery]);
  const addFree = (row) => {
    const made = createFreeItem(row, 0, 0, 0);
    // Space needed behind the piece to recline: the style's own la-z-boy.com figure (wall recliner 4" or 7", rocking 12"),
    // else the product guide's minimum wall proximity for its mechanism. Checked behind the piece on the plan.
    const clearance = made?.reachIn ? getWallClearance(catalog, row.prefix, row.model) : null;
    const draft = made && (clearance ? { ...made, wallClearanceIn: clearance.inches, wallClearanceRange: clearance.range } : made);
    if (!draft) { setNotice('The guide gives no width and depth for that style, so it cannot be drawn to scale.'); return; }
    const spot = findFreeSpot(draft, items, room);
    if (!spot) { setNotice('There is no free space left in this room for that piece. Make the room larger or remove a piece.'); return; }
    commit([...items, { ...draft, ...spot }]); setSelectedId(draft.id); setAlt(null);
    setNotice(`${row.name} ${row.prefix}${row.model} placed to scale. Drag it, turn it in 45° steps, then customize it.`);
    if (narrowScreen()) { setPanel(''); setFocus(true); }
  };
  const usedStyle = useRef(null);
  React.useEffect(() => {
    if (!initialStyle) { usedStyle.current = null; return; }
    if (usedStyle.current === `${initialStyle.prefix}${initialStyle.model}`) return;
    const row = guideRows.find((entry) => String(entry.model) === String(initialStyle.model) && entry.prefix === String(initialStyle.prefix));
    usedStyle.current = `${initialStyle.prefix}${initialStyle.model}`;
    if (row) addFree(row);
    onStyleUsed?.();
  }, [initialStyle, guideRows]);
  const useSpot = (index) => {
    if (!alt) return;
    const spot = alt.spots[index];
    if (!spot) return;
    commit([...applyPlacement(alt.base, alt.draft, spot), ...itemsRef.current.filter((item) => item.free)]);
    setAlt({ ...alt, index });
    const anchor = items.find((entry) => entry.id === spot.anchorId);
    setNotice(`${spot.shift ? 'Slotted in at' : 'Joined to'} the ${spot.anchorSide} side of ${anchor?.code || 'a piece'}.${spot.errors.length ? ` ${spot.errors[0]}` : ''}`);
  };
  const applyPreset = (kind) => {
    const next = presetItems(kind, profile, pieces, room);
    if (!next) {
      const fitsBigRoom = presetItems(kind, profile, pieces, { width: 1200, height: 1200 });
      setNotice(fitsBigRoom ? 'That layout is bigger than this room. Make the room larger to use it.' : 'This collection does not list every piece that layout needs. Choose another layout or collection.');
      return;
    }
    const replaced = sectionalItems.length > 0;
    commit([...next, ...freeItems.filter((item) => !next.some((placed) => overlaps(item, placed)))]); setAlt(null); setSelectedId('');
    setPanel('');
    if (narrowScreen()) setFocus(true);
    setNotice(`Layout loaded to scale.${replaced ? ' Undo brings back your last one.' : ''} Check every connection against the tear pad before ordering.`);
  };
  const toPoint = (event) => {
    const svg = svgRef.current;
    const point = svg.createSVGPoint();
    point.x = event.clientX; point.y = event.clientY;
    return point.matrixTransform(svg.getScreenCTM().inverse());
  };
  const startDrag = (event, piece) => {
    if (alt && alt.id !== piece.id) setAlt(null);
    event.preventDefault();
    event.stopPropagation();
    svgRef.current.focus({ preventScroll: true });
    svgRef.current.setPointerCapture?.(event.pointerId);
    const point = toPoint(event);
    dragRef.current = { id: piece.id, dx: point.x - piece.x, dy: point.y - piece.y, snapshot: itemsRef.current, moved: false };
    setSelectedId(piece.id);
  };
  const moveDrag = (event) => {
    const drag = dragRef.current;
    if (!drag) return;
    const point = toPoint(event);
    if (drag.rotate) {
      const piece = itemsRef.current.find((entry) => entry.id === drag.id);
      if (!piece) return;
      const angle = (Math.atan2(point.y - (piece.y + piece.height / 2), point.x - (piece.x + piece.width / 2)) * 180) / Math.PI + 90;
      let snapped = Math.round(angle / 15) * 15;
      const nearest45 = Math.round(angle / 45) * 45;
      if (Math.abs(angle - nearest45) < 6) snapped = nearest45; // sticks to 45 degree steps
      const turned = turnItemTo(itemsRef.current, drag.id, room, snapped);
      if (!drag.moved) { drag.moved = true; setHistory((current) => ({ past: [...current.past.slice(-59), drag.snapshot], future: [] })); }
      setItems(turned);
      return;
    }
    const next = resolveMove(itemsRef.current, drag.id, { x: point.x - drag.dx, y: point.y - drag.dy }, room, { snap: snapEdges });
    if (!drag.moved) {
      drag.moved = true;
      setHistory((current) => ({ past: [...current.past.slice(-59), drag.snapshot], future: [] }));
    }
    setItems(next);
  };
  const endDrag = () => { dragRef.current = null; };
  const startRotate = (event, piece) => {
    event.preventDefault(); event.stopPropagation();
    svgRef.current.setPointerCapture?.(event.pointerId);
    dragRef.current = { id: piece.id, rotate: true, snapshot: itemsRef.current, moved: false };
  };
  const rotateSelected = (turn) => {
    if (!selectedItem) return;
    const next = rotateItem(items, selectedId, room, selectedItem.free ? (turn || 45) : 90);
    if (!next) { setNotice('There is no free space to turn that piece here.'); return; }
    commit(next); setNotice(''); setAlt(null);
  };
  const removeSelected = () => { if (!selectedItem) return; setAlt(null); commit(items.filter((item) => item.id !== selectedId)); setSelectedId(''); };
  const duplicateSelected = () => {
    if (!selectedItem?.free) return;
    const draft = { ...selectedItem, id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, x: 0, y: 0 };
    const spot = findFreeSpot(draft, items, room);
    if (!spot) { setNotice('There is no free space left in this room for another one. Make the room larger or remove a piece.'); return; }
    commit([...items, { ...draft, ...spot }]); setSelectedId(draft.id); setAlt(null);
    setNotice(`${selectedItem.name} ${selectedItem.code} added again. Drag it where you want it.`);
  };
  const clearRoom = () => { setAlt(null); commit([]); setSelectedId(''); setConfirmClear(false); setNotice('Room cleared. Undo brings it back.'); };
  const wallNote = selectedItem?.wallClearanceIn ? (selectedItem.wallClearanceRange ? `${formatWallProximity(selectedItem.wallClearanceRange).replace('"', '″')} behind to recline (planned at ${selectedItem.wallClearanceIn}″)` : `${selectedItem.wallClearanceIn}″ behind to recline`) : '';
  const nudge = (dx, dy) => {
    if (!selectedItem) return;
    commit(resolveMove(items, selectedId, { x: selectedItem.x + dx, y: selectedItem.y + dy }, room, { snap: false }));
  };
  const onKeyDown = (event) => {
    const step = event.shiftKey ? 6 : 1;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); if (event.shiftKey) redo(); else undo(); return; }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'y') { event.preventDefault(); redo(); return; }
    if (!selectedItem) return;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[event.key]) { event.preventDefault(); nudge(...moves[event.key]); }
    else if (event.key.toLowerCase() === 'r') { event.preventDefault(); rotateSelected(event.shiftKey ? -45 : 45); }
    else if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); removeSelected(); }
  };
  const planSignature = JSON.stringify(items.map((item) => [item.id, item.code, item.x, item.y, item.rotation, item.config]));
  const [addedSignature, setAddedSignature] = useState('');
  useEffect(() => { writeSaved('room', { roomVersion: 2, modelCode, items, roomWidth, roomDepth, snapEdges, showReach, showSizes, variantByKey }); }, [modelCode, items, roomWidth, roomDepth, snapEdges, showReach, showSizes, variantByKey]);
  const addToPlanAll = () => {
    if (!items.length) return;
    onLayout?.(layoutSnapshot(items, room));
    if (addedSignature === planSignature) { setNotice('Already in selections. Open the full report to see it.'); return; }
    setAddedSignature(planSignature);
    if (sectionalItems.length) onAddToPlan(lineFromSectional({ swatchIndex: catalog.swatch_index, modelCode: profile.model_code, modelName: profile.model_name, family: profile.sectional_family, detail: `${sectionalItems.length} ${sectionalItems.length === 1 ? 'piece' : 'pieces'}${summary ? `, ${formatInches(summary.width)} × ${formatInches(summary.depth)}` : ''}`, pieces: sectionalItems.map((item) => item.code), pieceDetails: sectionalItems.map((item) => ({ name: item.name, code: item.code, size: item.dimensionsLabel || (item.publishedWidth ? `${item.publishedWidth} in wide` : '') })), rms: rmsRows, coverCode: [...new Set(sectionalItems.map(coverOf))].length === 1 ? coverOf(sectionalItems[0]) : '' }), `${profile.model_name} sectional`);
    freeResults.forEach((entry) => {
      const { item } = entry;
      if (entry.complete) onAddToPlan(lineFromSku({ swatchIndex: catalog.swatch_index, modelCode: item.modelCode, modelName: item.modelName, styleCode: item.prefix, category: item.category, sku: entry.sku, coverCode: item.config?.cover || '', details: entry.details }), item.code);
      else onAddToPlan(lineFromLead({ source: 'room', modelCode: item.modelCode, modelName: item.modelName, category: item.category, styleCode: item.prefix }), item.code);
    });
  };
  const openReport = () => { addToPlanAll(); onReport?.(); };
  const copy = () => { if (canCopy) { onCopy(rmsText); setNotice('RMS entry preview copied. Verify the style, cover, color, and orderability before entry.'); } };

  const bounds = items.length ? { x0: Math.min(...items.map((i) => i.x)), y0: Math.min(...items.map((i) => i.y)), x1: Math.max(...items.map((i) => i.x + i.width)), y1: Math.max(...items.map((i) => i.y + i.height)) } : null;
  const full = { x: -MARGIN, y: -MARGIN, w: room.width + MARGIN * 2, h: room.height + MARGIN * 2 };
  const view = (() => {
    if (!focus || !bounds) return full;
    const aspect = full.w / full.h;
    let w = bounds.x1 - bounds.x0 + 64; let h = bounds.y1 - bounds.y0 + 64;
    if (w / h < aspect) w = h * aspect; else h = w / aspect;
    w = Math.min(Math.max(w, 150), full.w); h = w / aspect;
    const cx = (bounds.x0 + bounds.x1) / 2; const cy = (bounds.y0 + bounds.y1) / 2;
    return { x: Math.min(Math.max(cx - w / 2, full.x), full.x + full.w - w), y: Math.min(Math.max(cy - h / 2, full.y), full.y + full.h - h), w, h };
  })();
  const viewBox = `${view.x} ${view.y} ${view.w} ${view.h}`;
  const unit = view.w / full.w; // 1 at full room; smaller when zoomed in, so text stays proportionate
  const gridLines = (length, step) => Array.from({ length: Math.floor(length / step) - 1 }, (_, index) => (index + 1) * step);
  const dimTop = bounds && bounds.y0 >= 16;
  const dimLeft = bounds && bounds.x0 >= 16;
  const dimY = bounds ? (dimTop ? bounds.y0 - 7 : bounds.y1 + 7) : 0;
  const dimX = bounds ? (dimLeft ? bounds.x0 - 7 : bounds.x1 + 7) : 0;
  const tick = 2.5;
  const label = Math.max(4, 6.5 * Math.max(unit, 0.55));
  const fitsNow = useMemo(() => Object.fromEntries(sectionalItems.length ? pieces.map((piece) => { const draft = createItem(piece, profile, 0, 0, 0, variantByKey[piece.key]); return [piece.key, draft ? placementCandidates(draft, sectionalItems, room).length > 0 : false]; }) : []), [sectionalItems, pieces, profile, room, variantByKey]);
  const trayDraft = (piece) => createItem(piece, profile, 0, 0, 0, variantByKey[piece.key]);
  const variantsOfSelected = variants.length > 1 ? variants : [];

  const setRoom = (width, depth) => { setRoomWidth(clampRoomFeet(width, roomWidth)); setRoomDepth(clampRoomFeet(depth, roomDepth)); };
  const roomPreset = ROOM_SIZES.find((size) => size.width === roomWidth && size.depth === roomDepth);
  const selectedFacts = selectedItem ? [
    `${formatInches(publishedSize(selectedItem).width)} W × ${formatInches(publishedSize(selectedItem).depth)} D${selectedItem.heightIn ? ` × ${formatInches(selectedItem.heightIn)} H` : ''}`,
    selectedItem.reachIn ? `${formatInches(selectedItem.reachIn)} reclined` : '',
    wallNote,
    selectedItem.kind === 'corner' ? `${formatInches(selectedItem.baseWidth)} along each wall${selectedItem.reachSource === 'estimated' ? ' (estimated)' : ''}` : '',
    selectedItem.free && selectedItem.rotation ? `turned ${Math.round(selectedItem.rotation)}°` : '',
  ].filter(Boolean) : [];
  const togglePanel = (name) => setPanel((current) => (current === name ? '' : name));
  const closePanel = () => setPanel('');
  const drawerHead = (title) => <div className="studio-drawer-head"><h2>{title}</h2><button type="button" className="studio-icon-btn" onClick={closePanel} aria-label="Close"><X size={18} /></button></div>;
  return <section className="design-studio studio-full" aria-label="Room Builder">
    <header className="studio-topbar">
      <button type="button" className="studio-icon-btn" onClick={() => onExit?.()} aria-label="Leave Room Builder"><ChevronLeft size={20} /></button>
      <button type="button" className="studio-title" onClick={() => togglePanel('setup')} aria-expanded={panel === 'setup'} aria-label={`Room Builder: ${profile?.model_name || 'Sectional'} ${profile?.model_code || ''}, ${roomWidth} by ${roomDepth} foot room. Change collection, room size or layout.`}><strong>{profile?.model_name || 'Sectional'} <span>{profile?.model_code}</span></strong><small>{roomWidth} × {roomDepth} ft room</small><ChevronDown size={15} /></button>
      <div className="studio-top-actions">
        <button type="button" className="studio-icon-btn" onClick={undo} disabled={!history.past.length} aria-label="Undo"><Undo2 size={18} /></button>
        <button type="button" className="studio-icon-btn" onClick={redo} disabled={!history.future.length} aria-label="Redo"><Redo2 size={18} /></button>
        <button type="button" className={`studio-icon-btn ${focus ? 'on' : ''}`} aria-pressed={focus} onClick={() => setFocus(!focus)} disabled={!items.length} aria-label="Zoom to fit"><Scan size={18} /></button>
        <button type="button" className={`studio-icon-btn ${clean ? 'on' : ''}`} aria-pressed={clean} onClick={() => setClean(!clean)} aria-label="Clean view for the customer: hide grid, sizes and reach"><Info size={18} /></button>
        <button type="button" className={`studio-icon-btn ${panel === 'view' ? 'on' : ''}`} onClick={() => togglePanel('view')} aria-expanded={panel === 'view'} aria-label="View options"><Layers3 size={18} /></button>
      </div>
    </header>
    <div className={`studio-stage${panel ? (["customize", "review"].includes(panel) ? " panel-right" : " panel-left") : ""}`}>
        <div className="studio-board-wrap">
          <svg ref={svgRef} className={`studio-svg${clean ? ' is-clean' : ''}`} viewBox={viewBox} tabIndex={0} role="application" aria-label={`${roomWidth} by ${roomDepth} foot floor plan. Arrow keys move the selected piece, R turns it, Delete removes it.`}
            onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onKeyDown={onKeyDown} onPointerDown={(event) => { if (event.target === event.currentTarget || event.target.classList?.contains('fp-floor')) setSelectedId(''); }}>
            <rect className="fp-wall" x={-WALL} y={-WALL} width={room.width + WALL * 2} height={room.height + WALL * 2} />
            <rect className="fp-floor" x="0" y="0" width={room.width} height={room.height} />
            {gridLines(room.width, 12).map((x) => <line key={`gx${x}`} className={x % 60 ? 'fp-grid' : 'fp-grid fp-grid-major'} x1={x} y1="0" x2={x} y2={room.height} />)}
            {gridLines(room.height, 12).map((y) => <line key={`gy${y}`} className={y % 60 ? 'fp-grid' : 'fp-grid fp-grid-major'} x1="0" y1={y} x2={room.width} y2={y} />)}
            {!focus && <><text className="fp-dim" x={room.width / 2} y={-8} textAnchor="middle">{roomWidth}′</text>
            <text className="fp-dim" x={-9} y={room.height / 2} textAnchor="middle" transform={`rotate(-90 -9 ${room.height / 2})`}>{roomDepth}′</text></>}
            {showReach && items.map((item) => { if (item.free) return item.reachIn || item.wallClearanceIn ? <g key={`r${item.id}`} transform={freeTransform(item)}><ReachArt item={item} blocked={reach.some((entry) => entry.id === item.id && entry.reason !== 'back')} backBlocked={reach.some((entry) => entry.id === item.id && entry.reason === 'back')} /></g> : null; const zone = reachRect(item); const behind = backClearancePolygon(item); return zone || behind ? <g key={`r${item.id}`}>{zone && <rect className={`fp-reach ${reach.some((entry) => entry.id === item.id && entry.reason !== 'back') ? 'blocked' : ''}`} x={zone.x} y={zone.y} width={zone.width} height={zone.height} />}{behind && <polygon className={`fp-reach ${reach.some((entry) => entry.id === item.id && entry.reason === 'back') ? 'blocked' : ''}`} points={behind.map((point) => point.join(',')).join(' ')} />}</g> : null; })}
            {alt && alt.spots.slice(0, 8).map((spot, index) => index === alt.index ? null : <g key={`ghost${index}`} className="fp-ghost" role="button" tabIndex={0} aria-label={`Move to spot ${index + 1}: ${spot.anchorSide} side of a neighbour`} onPointerDown={(event) => { event.stopPropagation(); useSpot(index); }} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); useSpot(index); } }}>
              <rect x={spot.x} y={spot.y} width={spot.width} height={spot.height} rx="3" /><text x={spot.x + spot.width / 2} y={spot.y + spot.height / 2} textAnchor="middle" dominantBaseline="central" fontSize="9">+</text>
            </g>)}
            {items.map((item) => <g key={item.id} className={`fp-piece ${selectedId === item.id ? 'selected' : ''}`} onPointerDown={(event) => startDrag(event, item)} role="button" tabIndex={0} aria-label={`${item.name}, ${item.code}, ${formatInches(publishedSize(item).width)} wide by ${formatInches(publishedSize(item).depth)} deep. Select or drag.`} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelectedId(item.id); } }}>
              <g transform={pieceTransform(item)}><PieceArt item={item} /></g>
              {item.free ? <g transform={freeTransform(item)}><rect className="fp-outline" width={item.baseWidth} height={item.baseHeight} rx="4" />{selectedId === item.id && <g className="fp-rotate" onPointerDown={(event) => startRotate(event, item)}><line x1={item.baseWidth / 2} y1="0" x2={item.baseWidth / 2} y2="-12" /><circle cx={item.baseWidth / 2} cy="-16" r="6" /><path d={`M${item.baseWidth / 2 - 2.6} -16.6a2.8 2.8 0 1 1 1 2.2`} /></g>}</g> : <rect className="fp-outline" x={item.x} y={item.y} width={item.width} height={item.height} />}
            </g>)}
            {items.map((item) => { const at = labelPoint(item); const size = Math.max(4.5, Math.min(9, Math.min(item.width, item.height) * 0.22)); return <g key={`t${item.id}`} className="fp-labels" pointerEvents="none">
              <text className="fp-code" x={at.x} y={at.y} textAnchor="middle" dominantBaseline="central" fontSize={size}>{item.code}</text>
              {showSizes && item.width >= 44 && item.height >= 30 && <text className="fp-size" x={at.x} y={at.y + size * 1.2} textAnchor="middle" dominantBaseline="central" fontSize={Math.max(3.8, size * 0.62)}>{formatInches(publishedSize(item).width)} × {formatInches(publishedSize(item).depth)}</text>}
            </g>; })}
            {bounds && <g className="fp-measure" pointerEvents="none">
              <path d={`M${bounds.x0} ${dimY}H${bounds.x1}M${bounds.x0} ${dimY - tick}V${dimY + tick}M${bounds.x1} ${dimY - tick}V${dimY + tick}`} />
              <text x={(bounds.x0 + bounds.x1) / 2} y={dimTop ? dimY - 2.5 : dimY + label + 1.5} textAnchor="middle" fontSize={label}>{formatInches(bounds.x1 - bounds.x0)}</text>
              <path d={`M${dimX} ${bounds.y0}V${bounds.y1}M${dimX - tick} ${bounds.y0}H${dimX + tick}M${dimX - tick} ${bounds.y1}H${dimX + tick}`} />
              <text x={dimLeft ? dimX - 2.5 : dimX + label} y={(bounds.y0 + bounds.y1) / 2} textAnchor="middle" fontSize={label} transform={`rotate(-90 ${dimLeft ? dimX - 2.5 : dimX + label} ${(bounds.y0 + bounds.y1) / 2})`}>{formatInches(bounds.y1 - bounds.y0)}</text>
            </g>}
            {!focus && <g className="fp-scale" pointerEvents="none"><rect x="0" y={room.height + 6} width="60" height="2.5" /><text x="0" y={room.height + 14} fontSize="5.5">5′ scale</text></g>}
          </svg>
          {!items.length && <div className="studio-board-empty"><Sofa size={34} /><strong>An empty {roomWidth} × {roomDepth} ft room</strong><span>Start from a layout, or add pieces one at a time.</span><div><button type="button" className="primary-button" onClick={() => setPanel('setup')}>Choose a layout</button><button type="button" className="back-button" onClick={() => setPanel('pieces')}>Add pieces</button></div></div>}
        </div>
      <div className="studio-float">
        {notice && <p className="studio-notice" role="status">{notice}</p>}
        {addedSignature && addedSignature === planSignature && <div className="studio-added" role="status"><strong>Added to selections</strong><span>Pieces, fabrics and RMS lines are saved.</span><button type="button" className="primary-button" onClick={onReport}>Open full report</button><button type="button" className="back-button" onClick={() => setAddedSignature('')}>Keep building</button></div>}
      </div>
      {panel && <button type="button" className="studio-scrim" aria-label="Close panel" onClick={closePanel} />}
      <aside className={`studio-drawer studio-drawer-left ${panel === 'pieces' ? 'open' : ''}`} aria-hidden={panel !== 'pieces'} aria-label="Add a piece">
        {drawerHead('Add a piece')}
        <div className="studio-tray" role="group" aria-label={`${profile?.model_name || 'Collection'} pieces. Tap one to add it.`}>
          {pieces.map((piece) => { const draft = trayDraft(piece); return <button key={piece.key} type="button" className={`studio-tile ${selectedKey === piece.key ? 'on' : ''} ${items.length && fitsNow[piece.key] === false ? 'nofit' : ''}`} disabled={!draft} onClick={() => addPiece(piece)}>
            <svg viewBox={draft ? `-3 -3 ${draft.baseWidth + 6} ${draft.baseHeight + 6}` : '0 0 10 10'} aria-hidden="true" focusable="false">{draft && <PieceArt item={draft} />}</svg>
            <strong>{piece.name}</strong><small>{!draft ? 'No size listed' : items.length && fitsNow[piece.key] === false ? 'No open spot' : `${formatInches(publishedSize(draft).width)} × ${formatInches(publishedSize(draft).depth)}`}</small>
          </button>; })}
        </div>
        {variantsOfSelected.length > 0 && <div className="studio-variants" role="group" aria-label={`${selectedPiece?.name} version`}><span>{selectedPiece?.name}</span>{variantsOfSelected.map((entry) => <button key={entry.code} type="button" className={`chip ${selectedCode === entry.code ? 'on' : ''}`} aria-pressed={selectedCode === entry.code} onClick={() => setVariantByKey((current) => ({ ...current, [selectedPiece.key]: entry.code }))}>{entry.code}{entry.label ? ` · ${entry.label}` : ''}</button>)}</div>}
      </aside>
      <aside className={`studio-drawer studio-drawer-left ${panel === 'models' ? 'open' : ''}`} aria-hidden={panel !== 'models'} aria-label="Add a chair, recliner or sofa">
        {drawerHead('Add a chair, recliner or sofa')}
        {!searchAll ? <>
          <GuidedAdd styles={guideRows} onAdd={addFree} />
          <button type="button" className="sf-link" onClick={() => setSearchAll(true)}>Search every style instead</button>
        </> : <>
          <button type="button" className="sf-link" onClick={() => { setSearchAll(false); setModelQuery(''); }}>‹ Answer a few questions instead</button>
          <label className="sf-search"><input type="search" value={modelQuery} onChange={(event) => setModelQuery(event.target.value)} placeholder="Name, model number or style code" aria-label="Search every style in the guide" /></label>
          <div className="studio-tray" role="group" aria-label="Styles. Tap one to place it in the room.">
            {modelHits.map((row) => { const draft = createFreeItem(row); return <button key={`${row.prefix}${row.model}`} type="button" className="studio-tile" onClick={() => addFree(row)}>
              <svg viewBox={`-3 -3 ${draft.baseWidth + 6} ${draft.baseHeight + 6}`} aria-hidden="true" focusable="false"><PieceArt item={draft} /></svg>
              <strong>{row.name} · {row.prefix}{row.model}</strong><small>{row.category} · {formatInches(draft.baseWidth)} × {formatInches(draft.baseHeight)}{draft.reachIn ? ` · ${formatInches(draft.reachIn)} reclined` : ''}</small>
            </button>; })}
            {!modelQuery.trim() && <p className="studio-hint">Type a name, model number or code.</p>}
            {modelQuery.trim() && !modelHits.length && <p className="studio-hint">No style with a listed size matches.</p>}
          </div>
        </>}
      </aside>
      <aside className={`studio-drawer studio-drawer-right ${panel === 'customize' ? 'open' : ''}`} aria-hidden={panel !== 'customize'} aria-label="Customize piece">
        {drawerHead(selectedItem?.free ? `Customize ${selectedItem.code}` : 'Customize')}
        {selectedItem?.free ? <>
          <PieceConfigurator catalog={catalog} item={selectedItem} onChange={(config) => setItems((list) => list.map((entry) => (entry.id === selectedItem.id ? { ...entry, config } : entry)))} />
          {onBuild && <button type="button" className="back-button" onClick={() => onBuild(selectedItem.modelCode)}>Open this model in the SKU Builder</button>}
        </> : <p className="studio-hint">Select a chair, recliner or sofa you added from Add any model to choose its cover, finish and options. Modular pieces share one cover in Review.</p>}
      </aside>
      <aside className={`studio-drawer studio-drawer-left studio-setup ${panel === 'setup' ? 'open' : ''}`} aria-hidden={panel !== 'setup'} aria-label="Collection and room">
        {drawerHead('Room')}
        <section className="setup-group">
          <h3>Collection</h3>
          <label className="setup-collection"><span className="sr-only">Collection</span><select value={profile?.model_code || ''} onChange={(event) => setProfile(event.target.value)}>{[...new Set(profiles.map((entry) => entry.sectional_family))].map((family) => <optgroup key={family} label={family}>{profiles.filter((entry) => entry.sectional_family === family).map((entry) => <option key={entry.model_code} value={entry.model_code}>{entry.model_name} · {entry.model_code}</option>)}</optgroup>)}</select><ChevronDown size={18} /></label>
        </section>
        <section className="setup-group">
          <h3>Room size</h3>
          <div className="setup-rooms" role="radiogroup" aria-label="Room size">{ROOM_SIZES.map((size) => { const on = roomPreset?.key === size.key; const scale = 2.4; return <button key={size.key} type="button" role="radio" aria-checked={on} className={`setup-tile${on ? ' on' : ''}`} onClick={() => setRoom(size.width, size.depth)}>
            <svg viewBox="0 0 80 46" preserveAspectRatio="xMinYMax meet" aria-hidden="true" focusable="false"><rect className="setup-room-shape" x="1" y={45 - size.depth * scale} width={size.width * scale} height={size.depth * scale} rx="2" /></svg>
            <strong>{size.label}</strong><small>{size.width} × {size.depth} ft</small>{on && <Check size={18} className="setup-check" />}
          </button>; })}</div>
          <div className="setup-steppers">{[['Width', roomWidth, (value) => setRoom(value, roomDepth)], ['Depth', roomDepth, (value) => setRoom(roomWidth, value)]].map(([name, value, set]) => <div key={name} className="setup-stepper" role="group" aria-label={`Room ${name.toLowerCase()} in feet`}>
            <span>{name}</span>
            <button type="button" onClick={() => set(value - 1)} disabled={value <= 8} aria-label={`${name} one foot less`}><Minus size={18} /></button>
            <label><FeetInput value={value} onCommit={set} label={`${name} in feet`} /><span aria-hidden="true">ft</span></label>
            <button type="button" onClick={() => set(value + 1)} disabled={value >= 40} aria-label={`${name} one foot more`}><Plus size={18} /></button>
          </div>)}</div>
        </section>
        {availablePresets.length > 0 && <section className="setup-group">
          <h3>Start from a layout</h3>
          <div className="setup-layouts">{availablePresets.map((preset, _, all) => { const span = all.reduce((most, entry) => { const box = extent(entry.items); return { width: Math.max(most.width, box.width), height: Math.max(most.height, box.height) }; }, { width: 0, height: 0 }); const size = layoutSummary(preset.items, { width: 1200, height: 1200 }); return <button key={preset.key} type="button" className="setup-tile setup-layout" onClick={() => applyPreset(preset.key)}>
            <MiniLayout items={preset.items} span={span} />
            <strong>{preset.text}</strong>{size && <small>{formatInches(size.width)} × {formatInches(size.depth)}</small>}
          </button>; })}</div>
        </section>}
        {items.length > 0 && <div className="studio-clear">{confirmClear ? <><span>Remove everything from the room?</span><button type="button" className="back-button" onClick={() => setConfirmClear(false)}>Keep it</button><button type="button" className="primary-button danger" onClick={clearRoom}>Clear room</button></> : <button type="button" className="setup-clear" onClick={() => setConfirmClear(true)}><Trash2 size={17} /> Clear room</button>}</div>}
      </aside>
      <aside className={`studio-drawer studio-drawer-left ${panel === 'view' ? 'open' : ''}`} aria-hidden={panel !== 'view'} aria-label="View options">
        {drawerHead('View')}
        <div className="studio-switches">
          <label><input type="checkbox" checked={snapEdges} onChange={() => setSnapEdges(!snapEdges)} /><span>Snap to edges</span></label>
          <label><input type="checkbox" checked={showReach} onChange={() => setShowReach(!showReach)} /><span>Show recline reach</span></label>
          <label><input type="checkbox" checked={showSizes} onChange={() => setShowSizes(!showSizes)} /><span>Show piece sizes</span></label>
          <label><input type="checkbox" checked={clean} onChange={() => setClean(!clean)} /><span>Clean view for the customer</span></label>
        </div>
        <button type="button" className="back-button" onClick={() => window.print()}><Printer size={16} /> Print plan</button>
        {summary && <details className="studio-summary"><summary><strong>{formatInches(summary.width)} × {formatInches(summary.depth)}</strong> overall · gaps to walls</summary><span>Left {formatInches(summary.gaps.left)} · right {formatInches(summary.gaps.right)} · top {formatInches(summary.gaps.top)} · bottom {formatInches(summary.gaps.bottom)}</span></details>}
      </aside>
      <aside className={`studio-drawer studio-drawer-right ${panel === 'review' ? 'open' : ''}`} aria-hidden={panel !== 'review'} aria-label="Review and order">
        {drawerHead('Review and order')}
        {items.length > 0 && <div className={`studio-check ${validation.valid && items.length ? 'valid' : validation.errors.length ? 'invalid' : ''}`} role="status"><strong>{validation.valid ? 'Layout checks passed' : 'Review the layout'}</strong>{validation.errors.map((error) => <small key={error}>{error}</small>)}{validation.warnings.map((warning) => <small key={warning}>{warning}</small>)}</div>}
        <div className="studio-cover">{items.length ? <>
          <h3>One fabric for everything</h3>
          {allShared.length ? <CoverPicker key={`all-${allShared.length}`} isSelect={sharedSelect} swatches={allShared} value={items.every((item) => coverOf(item) === coverOf(items[0])) ? coverOf(items[0]) : ''} onChange={(code) => setCoverFor(items.map((item) => item.id), code)} /> : <p className="studio-hint">No single cover is listed for every piece here. Choose a cover for each piece below.</p>}
        </> : <p className="studio-hint">Add pieces, then choose one fabric for all of them or a different fabric for each.</p>}</div>
        <div className="studio-dock-body">{items.length ? <><div className="studio-order-list">{items.map((item) => { const free = item.free ? freeResults.find((entry) => entry.item.id === item.id) : null; const supported = item.free ? [] : getSectionalPieceOptions(catalog, item.family, item.modelCode, item.code); const row = item.free ? free?.sku : rmsRows[sectionalItems.indexOf(item)]; return <article key={item.id}>
          <span><strong>{item.name}</strong><small>{item.code}{item.free ? '' : `-${item.modelCode}`} · {coverNameOf(item) || 'cover not chosen'}{free?.missing?.filter((entry) => entry !== 'Cover').length ? ` · still needed: ${free.missing.filter((entry) => entry !== 'Cover').join(', ')}` : ''}</small></span>
          {row && <code>{row}</code>}
          {supported.length > 0 && <small className="studio-order-options">Options: {supported.join(', ')}</small>}
          <div className="studio-piece-actions"><button type="button" className="back-button" onClick={() => setCoverEditId(coverEditId === item.id ? '' : item.id)}>{coverEditId === item.id ? 'Done' : coverOf(item) ? 'Change fabric' : 'Choose fabric'}</button>{item.free && <button type="button" className="back-button" onClick={() => { setSelectedId(item.id); setPanel('customize'); }}>Finish, options</button>}</div>
          {coverEditId === item.id && <CoverPicker key={`own-${item.id}`} isSelect={selectCoverMatcher(catalog, item.modelCode, item.free ? item.prefix : item.code)} swatches={swatchesFor(item)} value={coverOf(item)} onChange={(code) => setCoverFor([item.id], code)} />}
        </article>; })}</div>
        <p className="studio-order-disclaimer"><Info size={14} /> Entry preview only. Confirm style, cover, options and availability in RMS before promising it.</p><div className="studio-review-foot"><button type="button" className="primary-button" onClick={openReport}>Full report</button><button type="button" className="back-button" onClick={addToPlanAll}>Add to selections</button></div></> : <p className="studio-order-empty">Add a piece to see its RMS entry here.</p>}</div>
      </aside>
    </div>
    {selectedItem ? <nav className="studio-dockbar studio-selbar" aria-label={`Selected: ${selectedItem.name}`} aria-live="polite">
      <button type="button" className="studio-sel-done" onClick={() => { setSelectedId(''); setAlt(null); }} aria-label="Done with this piece"><Check size={20} /><span>Done</span></button>
      <div className="studio-sel-info"><strong><b>{selectedItem.code}</b> {selectedItem.name}</strong><small>{selectedFacts.join(' · ')}</small></div>
      <div className="studio-sel-actions">
        {alt && alt.id === selectedId && alt.spots.length > 1 && <button type="button" onClick={() => useSpot((alt.index + 1) % alt.spots.length)} aria-label="Try the next connection spot"><Scan size={20} /><span>Next spot {alt.index + 1}/{Math.min(alt.spots.length, 99)}</span></button>}
        {selectedItem.free && <button type="button" onClick={() => setPanel('customize')} aria-label="Customize selected piece"><Pencil size={20} /><span>Customize</span></button>}
        {selectedItem.free && <button type="button" onClick={() => rotateSelected(-45)} aria-label="Turn selected piece back 45 degrees"><RotateCw size={20} style={{ transform: 'scaleX(-1)' }} /><span>−45°</span></button>}
        <button type="button" onClick={() => rotateSelected(selectedItem.free ? 45 : 90)} aria-label={selectedItem.free ? 'Turn selected piece 45 degrees' : 'Rotate selected piece 90 degrees'}><RotateCw size={20} /><span>{selectedItem.free ? '+45°' : 'Rotate'}</span></button>
        {selectedItem.free && <button type="button" onClick={duplicateSelected} aria-label="Add another one like the selected piece"><Copy size={20} /><span>Duplicate</span></button>}
        <button type="button" className="danger" onClick={removeSelected} aria-label="Remove selected piece"><Trash2 size={20} /><span>Remove</span></button>
      </div>
    </nav> : <nav className="studio-dockbar" aria-label="Studio actions">
      <button type="button" className={`studio-dock-btn ${panel === 'pieces' ? 'on' : ''}`} onClick={() => togglePanel('pieces')} aria-expanded={panel === 'pieces'}><Plus size={18} /><span>Pieces</span></button>
      <button type="button" className={`studio-dock-btn ${panel === 'models' ? 'on' : ''}`} onClick={() => togglePanel('models')} aria-expanded={panel === 'models'}><Armchair size={18} /><span>Models</span></button>
      <button type="button" className={`studio-dock-btn ${panel === 'review' ? 'on' : ''}`} onClick={() => togglePanel('review')} aria-expanded={panel === 'review'}><Layers3 size={18} /><span>Review{items.length ? ` · ${items.length}` : ''}</span>{items.length > 0 && !validation.valid && <i className="studio-dot" aria-label="Needs review" />}</button>
      {onSketch && <button type="button" className="studio-dock-btn" onClick={() => onSketch(layoutSnapshot(items, room))}><Pencil size={18} /><span>Sketch on room</span></button>}
      <button type="button" className="studio-dock-btn" disabled={!items.length} onClick={addToPlanAll}><ClipboardCheck size={18} /><span>Add to selections</span></button>
      <button type="button" className="studio-dock-btn primary" disabled={!canCopy} onClick={copy}><Copy size={18} /><span>Copy for RMS</span></button>
    </nav>}
  </section>;
}
