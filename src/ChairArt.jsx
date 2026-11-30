import React from 'react';

/**
 * Top-down drawing of a free-standing chair, recliner or sofa, in real inches. At rotation 0 the back is at the top and the seat faces down.
 * Arm width comes from (overall width - seat width) / 2 and back thickness from (overall depth - seat depth), both from the
 * April 2026 guide. Where the guide lacks a seat figure the drawing falls back to a plain proportion, never to a made-up size.
 */
export function ChairArt({ item }) {
  const w = item.baseWidth;
  // A sofa with a chaise (Piper 51S/61S): the sofa body is the plain sofa's depth and the chaise ottoman sits under one end seat.
  const chaiseD = item.kind === 'sofa' && item.chaiseBodyDepth && item.chaiseBodyDepth < item.baseHeight ? item.chaiseBodyDepth : null;
  const d = chaiseD || item.baseHeight;
  const seatW = Number(item.seatWidth) > 0 && item.seatWidth < w ? item.seatWidth : null;
  const seatD = Number(item.seatDepth) > 0 && item.seatDepth < d ? item.seatDepth : null;
  const clamp = (value, low, high) => Math.min(Math.max(value, low), high);
  const arm = seatW ? clamp((w - seatW) / 2, 3, w * 0.3) : Math.min(8, w * 0.18);
  const back = seatD ? clamp(d - seatD, 3, d * 0.45) : Math.min(9, d * 0.22);
  const inner = w - arm * 2;
  // Seat count from the product data (seats); the 24" estimate is only a fallback. A console loveseat's console sits in the middle.
  const cushions = item.kind === 'sofa' ? (item.seats || Math.max(1, Math.round(inner / 24))) : 1;
  const consoleW = item.kind === 'sofa' && item.consoleWidth && item.consoleWidth < inner / 2 ? item.consoleWidth : 0;
  const cushionW = (inner - consoleW) / (cushions + (chaiseD ? 1 : 0));
  const half = Math.ceil(cushions / 2);
  const seatX = (index) => arm + index * cushionW + (consoleW && index >= half ? consoleW : 0);
  // Reclining sofas and loveseats recline at the two ends; a middle seat stays put.
  const reclines = Boolean(item.reachIn) && !/sleep/i.test(`${item.category || ''} ${item.name || ''}`);
  return <g>
    <rect className="fp-body" width={w} height={d} rx="4" />
    <rect className="fp-back" width={w} height={back} rx="3" />
    <rect className="fp-arm" width={arm} height={d} rx="3" />
    <rect className="fp-arm" x={w - arm} width={arm} height={d} rx="3" />
    {consoleW > 0 && <rect className="fp-arm" x={arm + half * cushionW} y={back} width={consoleW} height={d - back} rx="2" />}
    {Array.from({ length: cushions }, (_, index) => <rect key={index} className="fp-cushion" x={seatX(index) + 0.8} y={back + 0.8} width={cushionW - 1.6} height={d - back - 1.6} rx="3" />)}
    {chaiseD && <><rect className="fp-body" x={arm + cushions * cushionW} y={back} width={cushionW} height={item.baseHeight - back} rx="3" /><rect className="fp-cushion" x={arm + cushions * cushionW + 0.8} y={back + 0.8} width={cushionW - 1.6} height={item.baseHeight - back - 1.6} rx="3" /></>}
    {reclines && Array.from({ length: cushions }, (_, index) => index).filter((index) => index === 0 || index === cushions - 1).map((index) => <path key={`r${index}`} className="fp-stitch" d={`M${seatX(index) + cushionW / 2 - 5} ${d - 7}l5 4l5 -4`} />)}
  </g>;
}

/** The floor a recliner needs when fully extended, drawn in the chair's own turned frame. */
export function ReachArt({ item, blocked, backBlocked }) {
  const front = item.reachIn && item.reachIn > item.baseHeight;
  const back = Number(item.wallClearanceIn) > 0;
  if (!front && !back) return null;
  return <>
    {front && <rect className={`fp-reach ${blocked ? 'blocked' : ''}`} x="0" y={item.baseHeight} width={item.baseWidth} height={item.reachIn - item.baseHeight} />}
    {back && <rect className={`fp-reach ${backBlocked ? 'blocked' : ''}`} x="0" y={-item.wallClearanceIn} width={item.baseWidth} height={item.wallClearanceIn} />}
  </>;
}

/** SVG transform that turns a free item about the centre of its box. */
export const freeTransform = (item) => `translate(${item.x + item.width / 2} ${item.y + item.height / 2}) rotate(${item.rotation || 0}) translate(${-item.baseWidth / 2} ${-item.baseHeight / 2})`;
