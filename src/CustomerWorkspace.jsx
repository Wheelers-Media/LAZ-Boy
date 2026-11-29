import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Armchair, ArrowRight, Calendar, Check, ChevronDown, ClipboardCheck, Copy, FileText, Marker, MessageSquareText, Plus, Search, Trash2 as Trash, User, Users, X } from './icons.jsx';
import { MAX_PHOTOS, loadPhotos, savePhotos, sharePhotos, shrinkPhoto } from './photos.js';
import { Sheet } from './Sheet.jsx';
import { SelectionsSection } from './PlanWorkspace.jsx';
import { SketchPad } from './SketchPad.jsx';
import { BuildReport } from './BuildReport.jsx';
import { NOTE_LIMIT, buildPlanNotes, customerLabel } from './plan.js';
import {
  NEEDS_CARDS, PROVINCES, RETENTION_DAYS, STATUSES, buildIcs, daysLeft, dcgTranscript, fitPatchFromNeeds, formatPhone, formatPostal,
  isAnswered, listName, needsProgress, needsWithFit, profileIssues, recapEmail, searchCustomers, toggleChoice, transcriptText,
} from './customer.js';

export const CUSTOMER_SECTIONS = [
  ['customer', 'Customer', User],
  ['needs', 'Needs', MessageSquareText],
  ['selections', 'Selections', ClipboardCheck],
  ['sketch', 'Sketch pad', Marker],
  ['notes', 'Notes', FileText],
  ['next', 'Next steps', Calendar],
  ['dcg', 'Type into DCG', Copy],
];
const CUSTOMER_VIEW_SECTIONS = ['needs', 'selections', 'sketch'];

// ---------------------------------------------------------------- Customer (DCG "Customer Information")

function Field({ label, error, wide = false, children }) {
  return <label className={`form-field ${wide ? 'cw-wide' : ''} ${error ? 'has-error' : ''}`}><span>{label}</span>{children}{error && <small className="cw-error" role="alert">{error}</small>}</label>;
}

function CustomerSection({ plan, setPlan }) {
  const profile = plan.profile;
  const [touched, setTouched] = useState({});
  const issues = profileIssues(profile);
  const set = (patch) => setPlan((current) => { const next = { ...current.profile, ...patch }; return { ...current, profile: next, customer: next.first }; });
  const blur = (key, format) => () => { setTouched((current) => ({ ...current, [key]: true })); if (format) set({ [key]: format(profile[key]) }); };
  const err = (key) => (touched[key] ? issues[key] : '');
  // Autofill is off on purpose: the iPad's saved contact card belongs to the rep, not the customer.
  const input = (key, extra = {}) => <input value={profile[key] || ''} autoComplete="off" onChange={(event) => set({ [key]: event.target.value })} onBlur={blur(key, extra.format)} {...extra.attrs} />;
  return <div className="cw-section">
    <div className="cw-head"><h2>Customer</h2></div>
    <section className="card cw-card">
      <h3>Primary contact</h3>
      <div className="cw-grid">
        <Field label="First name">{input('first', { attrs: { autoCapitalize: 'words', maxLength: 40 } })}</Field>
        <Field label="Last name">{input('last', { attrs: { autoCapitalize: 'words', maxLength: 40 } })}</Field>
        <Field label="Phone number" error={err('phone')}>{input('phone', { format: formatPhone, attrs: { type: 'tel', inputMode: 'tel', placeholder: '(403) 555-0101', maxLength: 20 } })}</Field>
        <Field label="Alternate phone" error={err('altPhone')}>{input('altPhone', { format: formatPhone, attrs: { type: 'tel', inputMode: 'tel', maxLength: 20 } })}</Field>
        <Field label="Email" error={err('email')}>{input('email', { attrs: { type: 'email', inputMode: 'email', autoCapitalize: 'none', spellCheck: false, maxLength: 80 } })}</Field>
        <div className="form-field"><span>Promotional offers by email</span><div className="cw-seg" role="radiogroup" aria-label="Promotional offers by email">{['Yes', 'No'].map((value) => <button key={value} type="button" role="radio" aria-checked={profile.promo === value} className={profile.promo === value ? 'on' : ''} onClick={() => set({ promo: profile.promo === value ? '' : value })}>{value}</button>)}</div></div>
      </div>
    </section>
    <section className="card cw-card">
      <h3>Address</h3>
      <div className="cw-grid">
        <Field label="Street address" wide>{input('address1', { attrs: { autoCapitalize: 'words', maxLength: 80 } })}</Field>
        <Field label="Unit or suite" wide>{input('address2', { attrs: { maxLength: 40 } })}</Field>
        <Field label="City">{input('city', { attrs: { autoCapitalize: 'words', maxLength: 40 } })}</Field>
        <div className="cw-grid cw-pair">
          <label className="form-field"><span>Province</span><select value={profile.province} onChange={(event) => set({ province: event.target.value })}>{PROVINCES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>
          <Field label="Postal code" error={err('postal')}>{input('postal', { format: formatPostal, attrs: { autoCapitalize: 'characters', maxLength: 7, placeholder: 'T3A 1B2' } })}</Field>
        </div>
      </div>
    </section>
    <p className="cw-privacy">Saved on this iPad only. Deleted automatically {RETENTION_DAYS} days after the last change.</p>
  </div>;
}

// ---------------------------------------------------------------- Needs (DCG "Discovering My Guest's Needs")

/** Photos for a DCG photo question: take one with the camera or pick from the library, view, remove, or share to add to DCG. */
function PhotoStrip({ customerId, question, onCount }) {
  const [photos, setPhotos] = useState([]);
  const [viewing, setViewing] = useState(-1);
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const countRef = useRef(onCount);
  countRef.current = onCount;
  useEffect(() => { let cancelled = false; loadPhotos(customerId, question.key).then((list) => { if (!cancelled) setPhotos(list); }); return () => { cancelled = true; }; }, [customerId, question.key]);
  const store = (next) => { setPhotos(next); savePhotos(customerId, question.key, next); countRef.current(next.length); };
  const add = async (files) => {
    setBusy(true);
    const room = MAX_PHOTOS - photos.length;
    const shrunk = [];
    for (const file of [...files].slice(0, room)) { try { shrunk.push(await shrinkPhoto(file)); } catch { /* skip anything that is not an image */ } }
    if (shrunk.length) store([...photos, ...shrunk]);
    setBusy(false);
  };
  return <div className="cw-photos">
    {photos.map((src, index) => <button key={index} type="button" className="cw-photo" onClick={() => setViewing(index)} aria-label={`Photo ${index + 1}, open`}><img src={src} alt="" /></button>)}
    {photos.length < MAX_PHOTOS && <button type="button" className="cw-photo cw-photo-add" disabled={busy} onClick={() => input.current?.click()}><Plus size={22} /><span>{busy ? 'Adding…' : 'Photo'}</span></button>}
    <input ref={input} type="file" accept="image/*" multiple hidden onChange={(event) => { add(event.target.files || []); event.target.value = ''; }} />
    <Sheet open={viewing >= 0} onClose={() => setViewing(-1)} title={`Photo ${viewing + 1} of ${photos.length}`} wide footer={<>
      <button type="button" className="back-button" onClick={() => { store(photos.filter((_, index) => index !== viewing)); setViewing(-1); }}><Trash size={18} /> Remove</button>
      {typeof navigator !== 'undefined' && navigator.share && <button type="button" className="primary-button" onClick={() => sharePhotos([photos[viewing]], question.label).catch(() => {})}>Share or save</button>}
    </>}>{viewing >= 0 && <img className="cw-photo-large" src={photos[viewing]} alt={`Photo ${viewing + 1}`} />}</Sheet>
  </div>;
}

function Question({ question, value, fromFit, onChange, customerId, onPhotoCount }) {
  const answered = isAnswered(question, value);
  if (question.kind === 'text') {
    const Tag = question.long ? 'textarea' : 'input';
    return <div className={`cw-q ${answered ? 'done' : ''}`}><label className="cw-q-text"><span className="cw-q-label">{question.label}{fromFit && <em className="cw-from">From Fit</em>}</span><Tag value={value || ''} rows={question.long ? 3 : undefined} maxLength={question.long ? 600 : 160} onChange={(event) => onChange(event.target.value)} /></label>{question.photos && <PhotoStrip customerId={customerId} question={question} onCount={onPhotoCount} />}</div>;
  }
  const picked = (option) => (question.kind === 'multi' ? (value?.picks || []).includes(option) : value?.pick === option);
  const otherText = value?.other || '';
  return <div className={`cw-q ${answered ? 'done' : ''}`} role="group" aria-label={question.label}>
    <span className="cw-q-label">{question.label}{fromFit && <em className="cw-from">From Fit</em>}{question.kind === 'multi' && <small>Pick any</small>}</span>
    <div className="cw-chips">{question.options.map((option) => <button key={option} type="button" className={`cw-chip ${picked(option) ? 'on' : ''}`} aria-pressed={picked(option)} onClick={() => onChange(toggleChoice(question, value, option))}>{picked(option) && <Check size={15} />}{option}</button>)}
      {question.other && <input className="cw-other" aria-label={`${question.label} other`} placeholder="Other…" value={otherText} maxLength={60} onChange={(event) => onChange(question.kind === 'multi' ? { picks: value?.picks || [], other: event.target.value } : { pick: value?.pick || '', other: event.target.value })} />}
    </div>
  </div>;
}

function NeedsSection({ plan, setPlan, fit, onFitPatch, onOpenTab }) {
  const { needs, fromFit } = useMemo(() => needsWithFit(plan.needs || {}, fit), [plan.needs, fit]);
  const progress = needsProgress(needs);
  const [open, setOpen] = useState(() => ({ want: true }));
  const change = (key, value) => {
    setPlan((current) => ({ ...current, needs: { ...current.needs, [key]: value } }));
    const patch = fitPatchFromNeeds(key, value, fit || {});
    if (Object.keys(patch).length) onFitPatch(patch);
  };
  return <div className="cw-section">
    <div className="cw-head"><h2>Needs</h2><button type="button" className="primary-button" onClick={() => onOpenTab('Fit')}><Armchair size={16} /> Three to sit in <ArrowRight size={15} /></button></div>
    <div className="cw-progress" aria-label={`${progress.answered} of ${progress.total} DCG questions answered`}><div><strong>{progress.answered}</strong> of {progress.total} answered for DCG</div><span><i style={{ width: `${(progress.answered / progress.total) * 100}%` }} /></span></div>
    <p className="cw-tip">Fill these in while they sit and browse. Answers from Fit are already here, and what matters for fit flows back into Fit.</p>
    {NEEDS_CARDS.map((card) => { const done = card.questions.filter((question) => isAnswered(question, needs[question.key])).length; const isOpen = Boolean(open[card.key]); return <section key={card.key} className={`card cw-needs ${isOpen ? 'open' : ''}`}>
      <button type="button" className="cw-needs-head" aria-expanded={isOpen} onClick={() => setOpen((current) => ({ ...current, [card.key]: !isOpen }))}><strong>{card.title}</strong><span>{done} of {card.questions.length}</span><ChevronDown size={20} /></button>
      {isOpen && <div className="cw-needs-body">{card.questions.map((question) => <Question key={question.key} question={question} value={needs[question.key]} fromFit={fromFit.includes(question.key)} onChange={(value) => change(question.key, value)} customerId={plan.id} onPhotoCount={(count) => setPlan((current) => ({ ...current, photoCounts: { ...(current.photoCounts || {}), [question.key]: count } }))} />)}</div>}
    </section>; })}
  </div>;
}

// ---------------------------------------------------------------- Notes (DCG "Notes to Self" and "Notes")

function NoteEditor({ title, where, value, suggestion, onChange, onCopy }) {
  return <section className="card cw-note">
    <div className="cw-note-head"><div><h3>{title}</h3><small>{where}</small></div>{!value && suggestion && <button type="button" className="back-button" onClick={() => onChange(suggestion.slice(0, NOTE_LIMIT))}><Plus size={15} /> Start from selections</button>}</div>
    <textarea value={value} maxLength={NOTE_LIMIT} rows={8} onChange={(event) => onChange(event.target.value)} aria-label={title} />
    <div className="cw-note-foot"><small className={value.length > NOTE_LIMIT - 40 ? 'near' : ''}>{value.length} of {NOTE_LIMIT} characters</small><button type="button" className="primary-button" disabled={!value} onClick={() => onCopy(value, title)}><Copy size={15} /> Copy</button></div>
  </section>;
}

function NotesSection({ plan, setPlan, fit, onCopy }) {
  const generated = useMemo(() => buildPlanNotes({ customer: plan.profile.first || plan.customer, lines: plan.lines, fit }), [plan.profile.first, plan.customer, plan.lines, fit]);
  const setNote = (key, value) => setPlan((current) => ({ ...current, notes: { ...current.notes, [key]: value } }));
  return <div className="cw-section">
    <div className="cw-head"><h2>Notes</h2></div>
    <NoteEditor title="Notes to self" where="Associate use only · DCG Hidden Notes" value={plan.notes.self} suggestion={generated.internal} onChange={(value) => setNote('self', value)} onCopy={onCopy} />
    <NoteEditor title="Notes" where="The customer sees these · DCG Notes" value={plan.notes.customer} suggestion={generated.customer} onChange={(value) => setNote('customer', value)} onCopy={onCopy} />
  </div>;
}

// ---------------------------------------------------------------- Next steps (DCG "Schedule Next Steps")

const NEXT_KINDS = ['Call', 'Text', 'Email', 'Store visit', 'Home visit', 'Delivery check-in'];

function NextSection({ plan, setPlan }) {
  const step = plan.nextStep;
  const set = (patch) => setPlan((current) => ({ ...current, nextStep: { ...current.nextStep, ...patch } }));
  const name = listName(plan.profile, plan.customer) || 'customer';
  const title = `${step.what || 'Follow up'}: ${name}`;
  const ics = buildIcs({ date: step.date, time: step.time || '10:00', title, notes: [step.note, plan.profile.phone && `Phone ${formatPhone(plan.profile.phone)}`].filter(Boolean).join('\n') });
  const href = ics ? `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}` : undefined;
  return <div className="cw-section">
    <div className="cw-head"><h2>Next steps</h2></div>
    <section className="card cw-card">
      <div className="form-field"><span>What happens next</span><div className="cw-chips">{NEXT_KINDS.map((kind) => <button key={kind} type="button" className={`cw-chip ${step.what === kind ? 'on' : ''}`} aria-pressed={step.what === kind} onClick={() => set({ what: step.what === kind ? '' : kind })}>{step.what === kind && <Check size={15} />}{kind}</button>)}</div></div>
      <div className="cw-grid">
        <label className="form-field"><span>Date</span><input type="date" value={step.date} onChange={(event) => set({ date: event.target.value })} /></label>
        <label className="form-field"><span>Time</span><input type="time" value={step.time} onChange={(event) => set({ time: event.target.value })} /></label>
        <label className="form-field cw-wide"><span>Note</span><input value={step.note || ''} maxLength={120} placeholder="e.g. Bring the two leather swatches" onChange={(event) => set({ note: event.target.value })} /></label>
      </div>
      <div className="cw-actions"><a className={`primary-button ${href ? '' : 'is-disabled'}`} href={href} download={href ? 'follow-up.ics' : undefined} aria-disabled={!href} onClick={(event) => { if (!href) event.preventDefault(); }}><Calendar size={16} /> Add to Calendar</a>{!step.date && <small>Pick a date first.</small>}</div>
    </section>
    <section className="card cw-card">
      <h3>Status</h3>
      <div className="cw-seg" role="radiogroup" aria-label="Customer status">{STATUSES.map((status) => <button key={status} type="button" role="radio" aria-checked={plan.status === status} className={plan.status === status ? 'on' : ''} onClick={() => setPlan((current) => ({ ...current, status }))}>{status}</button>)}</div>
    </section>
  </div>;
}

// ---------------------------------------------------------------- Type into DCG

function DcgSection({ plan, fit, onCopy }) {
  const sections = useMemo(() => dcgTranscript(plan, fit), [plan, fit]);
  const [open, setOpen] = useState('customer');
  return <div className="cw-section">
    <div className="cw-head"><h2>Type into DCG</h2><button type="button" className="primary-button" onClick={() => onCopy(transcriptText(sections), 'Everything for DCG')}><Copy size={16} /> Copy all</button></div>
    <p className="cw-tip">Same order as DCG, top to bottom. Tap a value to copy it, then paste it into the matching DCG field.</p>
    {sections.map((section) => { const filled = section.rows.filter(([, value]) => value).length; const isOpen = open === section.key; return <section key={section.key} className={`card cw-needs ${isOpen ? 'open' : ''}`}>
      <button type="button" className="cw-needs-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? '' : section.key)}><strong>{section.title}</strong><span>{filled} of {section.rows.length}</span><ChevronDown size={20} /></button>
      {isOpen && <dl className="cw-dcg">{section.rows.map(([label, value], index) => <div key={`${label}-${index}`} className={value ? '' : 'blank'}><dt>{label}</dt><dd>{value ? <button type="button" onClick={() => onCopy(value, label)}><span>{value}</span><Copy size={16} /></button> : <span>Not answered</span>}</dd></div>)}</dl>}
    </section>; })}
  </div>;
}

// ---------------------------------------------------------------- Recent customers (DCG "Recent Comfort Guides")

export function RecentCustomers({ open, onClose, saved, currentId, onOpen, onDelete, onSamples, hasSamples }) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('All');
  const [mode, setMode] = useState('customer');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [confirm, setConfirm] = useState('');
  const results = useMemo(() => searchCustomers(saved, query, status, { mode, from, to }), [saved, query, status, mode, from, to]);
  return <Sheet open={open} onClose={onClose} title="Recent customers" wide footer={<div className="cw-recent-foot"><small>Saved on this iPad for {RETENTION_DAYS} days after the last change.</small><button type="button" className="back-button" onClick={onSamples}>{hasSamples ? 'Remove demo customers' : 'Add demo customers'}</button></div>}>
    <div className="cw-seg cw-mode" role="radiogroup" aria-label="Search by">{[['customer', 'Customer search'], ['product', 'Product search']].map(([value, label]) => <button key={value} type="button" role="radio" aria-checked={mode === value} className={mode === value ? 'on' : ''} onClick={() => setMode(value)}>{label}</button>)}</div>
    <div className="cw-recent-search"><Search size={19} /><input type="search" placeholder={mode === 'product' ? 'Model, group, cover or VSN' : 'Name or phone'} value={query} autoComplete="off" onChange={(event) => setQuery(event.target.value)} aria-label={mode === 'product' ? 'Search by model, group, cover or VSN' : 'Search customers by name or phone'} /></div>
    <div className="cw-recent-filters"><label className="form-field"><span>From</span><input type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} /></label><label className="form-field"><span>To</span><input type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} /></label>{(from || to) && <button type="button" className="back-button" onClick={() => { setFrom(''); setTo(''); }}>Any date</button>}</div>
    <div className="cw-seg" role="radiogroup" aria-label="Status">{['All', ...STATUSES].map((value) => <button key={value} type="button" role="radio" aria-checked={status === value} className={status === value ? 'on' : ''} onClick={() => setStatus(value)}>{value}</button>)}</div>
    {!results.length ? <p className="empty-state">{saved.length ? 'No customer matches.' : 'No saved customers yet. Customers save on their own as soon as you type a name or add a selection.'}</p>
      : <ul className="cw-recent">{results.map((entry) => { const info = customerLabel(entry); const current = entry.id === currentId; return <li key={entry.id} className={current ? 'current' : ''}>
        <button type="button" className="cw-recent-open" disabled={current} onClick={() => onOpen(entry.id)}>
          <span className={`cw-dot s-${(entry.status || 'Open').toLowerCase()}`} aria-hidden="true" />
          <span className="cw-recent-name"><strong>{info.name}</strong><small>{info.count} {info.count === 1 ? 'selection' : 'selections'} · {new Date(entry.savedAt).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}{entry.sample ? ' · demo' : ` · ${daysLeft(entry)} days left`}</small></span>
          <span className="cw-recent-status">{current ? 'Open now' : entry.status || 'Open'}</span>
        </button>
        {confirm === entry.id
          ? <span className="cw-recent-confirm"><button type="button" className="back-button" onClick={() => setConfirm('')}>Keep</button><button type="button" className="danger-button" onClick={() => { onDelete(entry); setConfirm(''); }}>Delete</button></span>
          : <button type="button" className="plan-remove" aria-label={`Delete ${info.name}`} onClick={() => setConfirm(entry.id)}><Trash size={20} /></button>}
      </li>; })}</ul>}
  </Sheet>;
}

// ---------------------------------------------------------------- the workspace

export function CustomerWorkspace({ catalog, plan, setPlan, fit, fitAnswers, onFitPatch, section, setSection, onEdit, onAddLead, onOpenTab, onCopy, reportOpen, setReportOpen, onNewCustomer, onRecent, customerView, onSketchInked }) {
  const sections = customerView ? CUSTOMER_SECTIONS.filter(([key]) => CUSTOMER_VIEW_SECTIONS.includes(key)) : CUSTOMER_SECTIONS;
  const active = sections.some(([key]) => key === section) ? section : sections[0][0];
  const name = listName(plan.profile, plan.customer);
  const progress = needsProgress(needsWithFit(plan.needs || {}, fitAnswers).needs);
  const counts = { needs: `${progress.answered}/${progress.total}`, selections: plan.lines.reduce((sum, line) => sum + line.qty, 0) || '', sketch: plan.sketchPages || '' };

  if (reportOpen && plan.lines.length) return <BuildReport catalog={catalog} plan={plan} fit={fit} onClose={() => setReportOpen(false)} onCopy={onCopy} />;
  return <section className="customer-page">
    <header className="cw-top">
      <div className="cw-id"><span className="cw-avatar" aria-hidden="true">{name ? name[0].toUpperCase() : <User size={22} />}</span><div><h1>{name || 'New customer'}</h1><p><span className={`cw-dot s-${plan.status.toLowerCase()}`} aria-hidden="true" />{plan.status}{plan.nextStep?.date ? ` · Next: ${plan.nextStep.what || 'follow up'} ${new Date(`${plan.nextStep.date}T12:00`).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}` : ''}</p></div></div>
      {!customerView && <div className="cw-top-actions">{recapEmail(plan, plan.notes?.customer) && <a className="back-button" href={recapEmail(plan, plan.notes?.customer)}>Email recap</a>}<button type="button" className="back-button" onClick={onRecent}><Users size={18} /> Recent</button><button type="button" className="primary-button" onClick={onNewCustomer}><Plus size={18} /> New customer</button></div>}
    </header>
    <div className={`cw-layout ${active === 'sketch' ? 'cw-compact' : ''}`}>
      <nav className="cw-nav" aria-label="Customer sections">{sections.map(([key, label, Icon]) => <button key={key} type="button" className={`cw-nav-item ${active === key ? 'on' : ''}`} aria-current={active === key ? 'page' : undefined} onClick={() => setSection(key)}><Icon size={20} /><span>{label}</span>{counts[key] ? <b>{counts[key]}</b> : null}</button>)}</nav>
      <div className="cw-body">
        {active === 'customer' && <CustomerSection plan={plan} setPlan={setPlan} />}
        {active === 'needs' && <NeedsSection plan={plan} setPlan={setPlan} fit={fitAnswers} onFitPatch={onFitPatch} onOpenTab={onOpenTab} />}
        {active === 'selections' && <SelectionsSection catalog={catalog} plan={plan} setPlan={setPlan} onEdit={onEdit} onAddLead={onAddLead} onOpenTab={onOpenTab} onCopy={onCopy} onReport={() => setReportOpen(true)} customerView={customerView} />}
        {active === 'sketch' && <div className="cw-section"><div className="cw-head"><h2>Sketch pad</h2></div><SketchPad customerId={plan.id} onInked={onSketchInked} /></div>}
        {active === 'notes' && <NotesSection plan={plan} setPlan={setPlan} fit={fit} onCopy={onCopy} />}
        {active === 'next' && <NextSection plan={plan} setPlan={setPlan} />}
        {active === 'dcg' && <DcgSection plan={plan} fit={fitAnswers} onCopy={onCopy} />}
      </div>
    </div>
  </section>;
}
