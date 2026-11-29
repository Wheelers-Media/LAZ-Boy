import React, { useContext, useEffect, useMemo, useState } from 'react';
import { Pillow, Armchair, Check, ClipboardCheck, Copy, Layers3, Minus, Plus, Sofa, X } from './icons.jsx';
import { SwatchIndexContext } from './CoverPicker.jsx';
import { NOTE_LIMIT, coverSummary, duplicateLine, finishTheSet, lineIssues, removeLine, restoreLine, rmsEntryText, sortedLines } from './plan.js';
import { swatchImageFor } from './logic.js';

const TYPE_ICON = { Pillow, 'Sectional piece': Layers3, Sofa, Loveseat: Sofa, Recliner: Armchair, Chair: Armchair };

function Thumb({ line }) {
  const swatches = useContext(SwatchIndexContext);
  const image = line.coverCode ? swatchImageFor(swatches, line.coverCode.slice(0, -2), line.coverCode.slice(-2), 'thumb') : null;
  const Icon = TYPE_ICON[line.kind === 'sectional' ? 'Sectional piece' : line.type] || Armchair;
  return <div className="plan-thumb">{image ? <img src={image} alt={line.coverName || line.coverCode} loading="lazy" /> : <Icon size={26} />}</div>;
}

export function NoteBlock({ title, where, text, onCopy }) {
  return <div className="plan-note">
    <div className="plan-note-head"><strong>{title}</strong><small>{where}</small></div>
    <pre>{text}</pre>
    <div className="plan-note-foot"><small className={text.length > NOTE_LIMIT - 40 ? 'near' : ''}>{text.length} / {NOTE_LIMIT}</small><button type="button" className="primary-button" onClick={() => onCopy(text, title)}><Copy size={15} /> Copy</button></div>
  </div>;
}

/** Money as the rep types it: digits and one decimal point, nothing else. The app never suggests a price. */
const money = (value) => String(value || '').replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 9);

/** DCG's "Customer Selections": every piece the customer wants, the deal details the rep types in, and the RMS lines. */
export function SelectionsSection({ catalog, plan, setPlan, onEdit, onAddLead, onOpenTab, onCopy, onReport, customerView = false }) {
  const lines = useMemo(() => sortedLines(plan.lines), [plan.lines]);
  const covers = useMemo(() => coverSummary(plan.lines), [plan.lines]);
  const sets = useMemo(() => finishTheSet(catalog, plan.lines), [catalog, plan.lines]);
  const rms = useMemo(() => rmsEntryText(plan.lines), [plan.lines]);
  const update = (id, patch) => setPlan((current) => ({ ...current, lines: current.lines.map((line) => (line.id === id ? { ...line, ...patch } : line)) }));
  const setDeal = (patch) => setPlan((current) => ({ ...current, deal: { ...current.deal, ...patch } }));
  const [undo, setUndo] = useState(null);
  useEffect(() => { if (!undo) return undefined; const timer = setTimeout(() => setUndo(null), 12000); return () => clearTimeout(timer); }, [undo]);
  const remove = (line) => {
    const { removed } = removeLine(plan, line.id);
    setPlan((current) => removeLine(current, line.id).plan);
    setUndo({ label: `Removed ${line.modelName || line.title}`, apply: () => setPlan((current) => restoreLine(current, removed)) });
  };
  const duplicate = (line) => setPlan((current) => duplicateLine(current, line.id));
  const deal = plan.deal || {};

  return <div className="cw-section">
    <div className="cw-head"><h2>Selections</h2>{plan.lines.length > 0 && <button type="button" className="primary-button" onClick={onReport}>Full report</button>}</div>
    {undo && <div className="plan-undo" role="status"><span>{undo.label}</span>{undo.apply && <button type="button" className="primary-button" onClick={() => { undo.apply(); setUndo(null); }}>Undo</button>}<button type="button" className="plan-undo-x" aria-label="Dismiss" onClick={() => setUndo(null)}><X size={16} /></button></div>}

    {!lines.length ? <div className="plan-empty card">
      <ClipboardCheck size={34} />
      <h3>Nothing selected yet</h3>
      <p>Add every piece the customer likes. A recliner, a sofa, a sectional and the extras all go here.</p>
      <div className="plan-empty-actions">
        <button type="button" className="primary-button" onClick={() => onOpenTab('Fit')}>Find a fit</button>
        <button type="button" className="back-button" onClick={() => onOpenTab('Room Builder')}>Design a sectional</button>
        <button type="button" className="back-button" onClick={() => onOpenTab('Product Index')}>Browse models</button>
      </div>
    </div> : <>
      <div className="plan-lines">
        {lines.map((line) => { const issues = lineIssues(line); return <article key={line.id} className="plan-line card">
          <Thumb line={line} />
          <div className="plan-line-body">
            <p className="plan-type">{line.kind === 'sectional' ? 'Sectional' : line.type}</p>
            <h3>{line.modelName || line.title}{line.modelCode && <small> {line.modelCode}</small>}</h3>
            {line.detail && <p className="plan-detail">{line.detail}</p>}
            {line.kind === 'sectional' && line.pieces.length > 0 && <p className="plan-pieces">{line.pieces.join(' · ')}</p>}
            <p className="plan-cover">{line.coverName || line.coverCode ? <><b>{line.coverName || line.coverCode}</b>{line.coverName && <small> {line.coverCode}</small>}</> : line.kind === 'pillow' ? <small>Covers: DR, UR, DP, NP, PS, VS</small> : line.kind === 'lead' ? <small>Cover and style come next</small> : <small>No cover yet</small>}</p>
            {!customerView && line.rms?.[0] && <p className="plan-vsn"><span>VSN</span><code>{line.rms[0]}</code></p>}
            {issues.length > 0 && <ul className="plan-issues">{issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>}
            {!customerView && <div className="plan-prices">
              <label className="form-field"><span>Price <span className="optional">from RMS</span></span><input inputMode="decimal" autoComplete="off" placeholder="$" value={line.price || ''} onChange={(event) => update(line.id, { price: money(event.target.value) })} /></label>
              <label className="form-field"><span>Sale price</span><input inputMode="decimal" autoComplete="off" placeholder="$" value={line.salePrice || ''} onChange={(event) => update(line.id, { salePrice: money(event.target.value) })} /></label>
            </div>}
            <label className="plan-note-input"><span className="sr-only">Note for {line.modelName}</span><input value={line.note} placeholder="Add a note" maxLength={60} onChange={(event) => update(line.id, { note: event.target.value })} /></label>
          </div>
          <div className="plan-line-side">
            <div className="plan-qty" role="group" aria-label={`Quantity of ${line.modelName}`}>
              <button type="button" aria-label="One fewer" disabled={line.qty <= 1} onClick={() => update(line.id, { qty: line.qty - 1 })}><Minus size={18} /></button>
              <span aria-live="polite">{line.qty}</span>
              <button type="button" aria-label="One more" disabled={line.qty >= 9} onClick={() => update(line.id, { qty: line.qty + 1 })}><Plus size={18} /></button>
            </div>
            <button type="button" className="back-button" onClick={() => onEdit(line)}>{line.kind === 'lead' ? 'Choose style' : line.kind === 'pillow' ? 'Pillows' : 'Edit'}</button>
            <button type="button" className="back-button" aria-label={`Add another ${line.modelName || 'item'} like this`} onClick={() => duplicate(line)}>Duplicate</button>
            <button type="button" className="plan-remove" aria-label={`Remove ${line.modelName}`} onClick={() => remove(line)}><X size={20} /></button>
          </div>
        </article>; })}
      </div>

      <div className="plan-addmore card">
        <strong>Add more</strong>
        <div>
          <button type="button" className="back-button" onClick={() => onOpenTab('Fit')}><Plus size={15} /> Find a fit</button>
          <button type="button" className="back-button" onClick={() => onOpenTab('Product Index')}><Plus size={15} /> Browse models</button>
          <button type="button" className="back-button" onClick={() => onOpenTab('SKU Builder')}><Plus size={15} /> Build a SKU</button>
          <button type="button" className="back-button" onClick={() => onOpenTab('Room Builder')}><Plus size={15} /> Room Builder</button>
        </div>
      </div>

      {covers.mixed && <p className="plan-callout"><Check size={16} /> These selections use {covers.covers.length} different covers ({covers.covers.join(', ')}). Check they belong together before you quote.</p>}

      {sets.length > 0 && <section className="plan-sets card">
        <h3>Finish the set</h3>
        {sets.map((set) => <div key={set.modelCode} className="plan-set">
          <h4>More from {set.modelName}</h4>
          <div className="plan-set-items">{set.items.map((item) => <button type="button" key={item.prefix} className="plan-add" onClick={() => onAddLead({ modelCode: set.modelCode, modelName: set.modelName, category: item.label, styleCode: item.prefix })}>
            <Plus size={15} /><span><strong>{item.label}</strong>{item.dims && <small>{item.dims}</small>}</span>
          </button>)}</div>
        </div>)}
      </section>}
    </>}

    {!customerView && <section className="cw-deal card" aria-label="Delivery and promotion">
      <h3>Service, delivery and promotion</h3>
      <div className="cw-grid">
        <label className="cw-switch"><input type="checkbox" checked={Boolean(deal.servicePlan)} onChange={(event) => setDeal({ servicePlan: event.target.checked })} /><span>Service plan</span></label>
        <label className="form-field"><span>Service plan name</span><input autoComplete="off" value={deal.servicePlanName || ''} disabled={!deal.servicePlan} onChange={(event) => setDeal({ servicePlanName: event.target.value.slice(0, 60) })} /></label>
        <label className="form-field cw-wide"><span>Delivery</span><input autoComplete="off" placeholder="e.g. Delivery to home, before Dec 20" value={deal.delivery || ''} onChange={(event) => setDeal({ delivery: event.target.value.slice(0, 120) })} /></label>
        <label className="form-field"><span>Promotion</span><input autoComplete="off" value={deal.promotion || ''} onChange={(event) => setDeal({ promotion: event.target.value.slice(0, 80) })} /></label>
        <label className="form-field"><span>Promotion end date</span><input type="date" value={deal.promotionEnds || ''} onChange={(event) => setDeal({ promotionEnds: event.target.value })} /></label>
      </div>
      <p className="plan-fine">Prices and promotions are what you type from RMS. The app never suggests one.</p>
    </section>}

    {!customerView && rms.text && <div className="plan-note card">
      <div className="plan-note-head"><strong>RMS entries</strong><small>One per line · confirm each in RMS</small></div>
      <pre>{rms.text}</pre>
      {rms.pending.length > 0 && <small className="plan-pending">Still to configure: {rms.pending.join(', ')}</small>}
      <div className="plan-note-foot"><span /><button type="button" className="primary-button" onClick={() => onCopy(rms.text, 'RMS entries')}><Copy size={15} /> Copy</button></div>
    </div>}
  </div>;
}
