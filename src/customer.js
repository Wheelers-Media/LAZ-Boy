// The customer record that mirrors the Digital Comfort Guide (DCG): contact details, discovery ("needs") in DCG's own
// order, deal details typed by the rep, notes, a next step and a status. Pure functions only; storage lives in plan.js
// and main.jsx. Everything customer-related is saved on this device only, so it is kept short-lived (RETENTION_DAYS)
// and lists show a first name and last initial. When La-Z-Boy connects a backend, this file and plan.js's saved list
// are the pieces that change.

export const RETENTION_DAYS = 14;
const DAY = 24 * 60 * 60 * 1000;

export const PROVINCES = [
  ['AB', 'Alberta'], ['BC', 'British Columbia'], ['MB', 'Manitoba'], ['NB', 'New Brunswick'], ['NL', 'Newfoundland and Labrador'],
  ['NS', 'Nova Scotia'], ['NT', 'Northwest Territories'], ['NU', 'Nunavut'], ['ON', 'Ontario'], ['PE', 'Prince Edward Island'],
  ['QC', 'Quebec'], ['SK', 'Saskatchewan'], ['YT', 'Yukon'],
];

export const STATUSES = ['Open', 'Sold', 'Closed'];

export const emptyProfile = () => ({ first: '', last: '', phone: '', altPhone: '', email: '', promo: '', address1: '', address2: '', city: '', province: 'AB', postal: '' });
export const emptyDeal = () => ({ servicePlan: false, servicePlanName: '', delivery: '', promotion: '', promotionEnds: '' });
export const emptyNotes = () => ({ self: '', customer: '' });
export const emptyNextStep = () => ({ date: '', time: '', what: '', note: '' });

const text = (value) => String(value ?? '').trim();

/** Digits only, without a leading North American 1. */
export const phoneDigits = (value) => { const digits = String(value || '').replace(/\D/g, ''); return digits.length === 11 && digits[0] === '1' ? digits.slice(1) : digits; };

/** (403) 555-0101 once there are ten digits; otherwise what was typed. */
export function formatPhone(value) {
  const digits = phoneDigits(value);
  return digits.length === 10 ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}` : String(value || '');
}

/** Canadian postal code as A1A 1A1. Letters D, F, I, O, Q and U are never used; W and Z never start a code. */
const POSTAL = /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z] ?\d[ABCEGHJ-NPRSTV-Z]\d$/;
export function formatPostal(value) {
  const compact = String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  return compact.length > 3 ? `${compact.slice(0, 3)} ${compact.slice(3)}` : compact;
}
export const validPostal = (value) => POSTAL.test(formatPostal(value));

/** What is wrong with each filled-in field, in plain words. Empty fields are not errors: nothing is required. */
export function profileIssues(profile = {}) {
  const issues = {};
  for (const key of ['phone', 'altPhone']) if (text(profile[key]) && phoneDigits(profile[key]).length !== 10) issues[key] = 'Enter a 10-digit phone number';
  if (text(profile.email) && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text(profile.email))) issues.email = 'Check the email address';
  if (text(profile.postal) && !validPostal(profile.postal)) issues.postal = 'Postal codes look like T3A 1B2';
  return issues;
}

/** The name shown in lists and on the customer chip: first name and last initial only, so a list on screen exposes no one. */
export function listName(profile = {}, fallback = '') {
  const first = text(profile.first) || text(fallback);
  const last = text(profile.last);
  if (!first && !last) return '';
  return [first, last ? `${last[0].toUpperCase()}.` : ''].filter(Boolean).join(' ');
}

/** Saved customers older than the retention window are removed. Returns what is kept and how many went. */
export function purgeExpired(list = [], now = Date.now(), days = RETENTION_DAYS) {
  const cutoff = now - days * DAY;
  const kept = list.filter((entry) => !entry?.savedAt || entry.sample || entry.savedAt >= cutoff);
  return { list: kept, removed: list.length - kept.length };
}

/** Whole days left before a saved customer is deleted (0 means today). */
export const daysLeft = (entry, now = Date.now(), days = RETENTION_DAYS) => Math.max(0, Math.ceil(((entry?.savedAt || now) + days * DAY - now) / DAY));

/** The product words in a saved customer's selections: model name and number, group, cover and VSN. */
const productText = (entry) => (entry.lines || []).map((line) => [line.modelName, line.modelCode, line.styleCode, line.coverCode, line.coverName, ...(line.rms || [])].filter(Boolean).join(' ')).join(' ').toLowerCase();

/**
 * Search saved customers the way DCG's Recent Comfort Guides does. mode 'customer': name or phone digits.
 * mode 'product': model name or number, group, cover or VSN in their selections. Status and a date range (YYYY-MM-DD,
 * inclusive, by last change) narrow either search.
 */
export function searchCustomers(list = [], query = '', status = 'All', { mode = 'customer', from = '', to = '' } = {}) {
  const words = text(query).toLowerCase().split(/\s+/).filter(Boolean);
  const digits = phoneDigits(query);
  const start = /^\d{4}-\d{2}-\d{2}$/.test(from) ? new Date(`${from}T00:00:00`).getTime() : -Infinity;
  const end = /^\d{4}-\d{2}-\d{2}$/.test(to) ? new Date(`${to}T23:59:59.999`).getTime() : Infinity;
  return list.filter((entry) => {
    if (status !== 'All' && (entry.status || 'Open') !== status) return false;
    if (entry.savedAt && (entry.savedAt < start || entry.savedAt > end)) return false;
    if (!words.length) return true;
    if (mode === 'product') { const haystack = productText(entry); return words.every((word) => haystack.includes(word)); }
    const profile = entry.profile || {};
    const haystack = `${profile.first || entry.customer || ''} ${profile.last || ''}`.toLowerCase();
    if (digits.length >= 3 && [profile.phone, profile.altPhone].some((phone) => phoneDigits(phone).includes(digits))) return true;
    return words.every((word) => haystack.includes(word));
  });
}

/** A mailto link with the customer's note and selections, so the rep can email a recap from the iPad's Mail app. */
export function recapEmail(plan = {}, customerNote = '') {
  const email = text(plan.profile?.email);
  if (!email) return '';
  const first = text(plan.profile?.first) || text(plan.customer);
  const lines = (plan.lines || []).map((line) => `• ${line.modelName || line.title}${line.coverName ? `, in ${line.coverName}` : ''}${line.qty > 1 ? ` x${line.qty}` : ''}`);
  const body = [text(customerNote) || `${first ? `Hi ${first}, t` : 'T'}hanks for coming in. Here is what we looked at.`, ...(lines.length && !text(customerNote) ? ['', ...lines] : [])].join('\n');
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Your La-Z-Boy visit')}&body=${encodeURIComponent(body)}`;
}

// ---------------------------------------------------------------- needs, in DCG's order

/**
 * Every DCG "Discovering My Guest's Needs" question, in DCG's order, grouped into four cards so the page stays short.
 * kind: 'multi' (any number), 'one' (single choice), 'text'. `other: true` adds an "Other" with its own text.
 */
export const NEEDS_CARDS = [
  { key: 'want', title: 'What they want', questions: [
    { key: 'addReplace', label: 'What are you looking to add or replace?', kind: 'multi', other: true, options: ['Recliner', 'Chair', 'Sofa', 'Loveseat', 'Sectional', 'Dining', 'Home Office', 'Bedroom'] },
    { key: 'important', label: "What's most important to you?", kind: 'multi', other: true, options: ['Comfort: Firm', 'Comfort: Plush', 'Back Pain Relief', 'Availability/In-stock'] },
    { key: 'seenLiked', label: 'What have you seen that you liked while shopping?', kind: 'text', photos: true },
    { key: 'style', label: 'What are your style preferences?', kind: 'multi', other: true, options: ['Clean Lines', 'Overstuffed'] },
    { key: 'keeping', label: 'What are you keeping in your room that you love?', kind: 'text', photos: true },
    { key: 'reclining', label: 'Reclining or Non-Reclining?', kind: 'one', options: ['Reclining', 'Non-Reclining'] },
    { key: 'material', label: 'Leather or Fabric?', kind: 'one', options: ['Leather', 'Fabric'] },
    { key: 'colours', label: 'What color(s) would you like for your new piece?', kind: 'multi', other: true, options: ['Rust/Orange', 'Red', 'Cream/Ivory', 'Yellow/Gold', 'Black', 'Grey', 'Tan/Taupe', 'Brown', 'Blue/Teal', 'Purple', 'Green'] },
  ] },
  { key: 'who', title: 'Who and when', questions: [
    { key: 'share', label: 'Who do you share your space with?', kind: 'multi', other: true, options: ['Self', 'Spouse/Partner', 'Parents', 'Children'] },
    { key: 'height', label: 'Any height considerations?', kind: 'text' },
    { key: 'pets', label: 'Pets', kind: 'one', options: ['Yes', 'No'] },
    { key: 'occasion', label: 'What is the occasion or reason you are shopping?', kind: 'text' },
    { key: 'timeframe', label: 'Timeframe', kind: 'one', other: true, options: ['This week', 'This month', '1–3 months', 'Just looking'] },
    { key: 'needsNotes', label: "Notes about your needs (confirmation of what's most important)", kind: 'text', long: true },
  ] },
  { key: 'room', title: 'Their room', questions: [
    { key: 'woodTones', label: 'What wood tones are in your room? Tell me about your tables.', kind: 'text' },
    { key: 'floor', label: 'Floor type & color', kind: 'text' },
    { key: 'rug', label: 'Tell me about your area rug.', kind: 'text' },
    { key: 'wall', label: 'Wall Color', kind: 'multi', other: true, options: ['Beige', 'Tan', 'Grey', 'White'] },
    { key: 'lighting', label: 'Tell me about your lighting.', kind: 'text' },
    { key: 'customNotes', label: 'Customization & Options Notes', kind: 'text', long: true },
  ] },
  { key: 'tables', title: 'Tables and rugs', questions: [
    { key: 'tables', label: 'What tables are you thinking about adding or replacing?', kind: 'multi', other: true, options: ['Cocktail', 'End Table', 'Chairside', 'Accent', 'Entertainment', 'Bookcase', 'Home Office', 'Bedroom', 'Kitchen/Dining'] },
    { key: 'tableFinish', label: 'What finishes do you prefer for your tables?', kind: 'multi', other: true, options: ['Light Wood', 'Medium Wood', 'Darker Wood', 'Grey Wood'] },
    { key: 'tableMaterials', label: 'What materials do you prefer?', kind: 'multi', other: true, options: ['Wood', 'Stone', 'Metal', 'Glass'] },
    { key: 'tableFeatures', label: 'What specific features would you like to have?', kind: 'multi', other: true, options: ['Casters', 'Lift-Top', 'Charging/Power', 'Storage', 'Shelving'] },
    { key: 'rugColours', label: 'What colors would you consider for your area rug?', kind: 'multi', other: true, options: ['Neutral/Grey', 'Blue/Green', 'Red', 'Rust/Orange'] },
    { key: 'rugPattern', label: 'For area rugs, what patterns/textures do you prefer?', kind: 'text' },
  ] },
];
export const NEEDS_QUESTIONS = NEEDS_CARDS.flatMap((card) => card.questions);

/** A stored answer: multi → { picks: [], other: '' }, one → { pick: '', other: '' }, text → string. */
export function answerText(question, value) {
  if (value == null) return '';
  if (question.kind === 'text') return text(value);
  const picks = question.kind === 'multi' ? (value.picks || []) : value.pick ? [value.pick] : [];
  const other = text(value.other);
  return [...picks, ...(other ? [`Other: ${other}`] : [])].join(', ');
}
export const isAnswered = (question, value) => answerText(question, value) !== '';

export function needsProgress(needs = {}) {
  const answered = NEEDS_QUESTIONS.filter((question) => isAnswered(question, needs[question.key])).length;
  return { answered, total: NEEDS_QUESTIONS.length };
}

/** Toggle one choice in a multi question, or set a single choice (tapping it again clears it). */
export function toggleChoice(question, value, option) {
  if (question.kind === 'multi') {
    const picks = value?.picks || [];
    return { picks: picks.includes(option) ? picks.filter((item) => item !== option) : [...picks, option], other: value?.other || '' };
  }
  return { pick: value?.pick === option ? '' : option, other: value?.other || '' };
}

// ---------------------------------------------------------------- Fit ⇄ Needs

const FIT_CATEGORY_TO_ADD = { Recliners: 'Recliner', 'High-leg designer': 'Chair', 'Motion sofas / loveseats': 'Sofa', 'Modular sectionals': 'Sectional', 'Stationary suites': 'Sofa', Sleepers: 'Sofa', 'Lift chairs': 'Recliner' };
const has = (value, option) => (value?.picks || []).includes(option);

/**
 * What the quick Fit answers already say about DCG's questions. Only fills questions the rep has not answered,
 * so nothing typed in Needs is overwritten. Returns the merged needs and which keys came from Fit.
 */
export function needsWithFit(needs = {}, fit = null) {
  if (!fit || !fit.height) return { needs, fromFit: [] }; // Fit has not been started: its defaults say nothing about this customer
  const next = { ...needs };
  const fromFit = [];
  const fill = (key, value) => { const question = NEEDS_QUESTIONS.find((item) => item.key === key); if (!isAnswered(question, next[key]) && isAnswered(question, value)) { next[key] = value; fromFit.push(key); } };
  const add = FIT_CATEGORY_TO_ADD[fit.category];
  if (add && fit.height) fill('addReplace', { picks: [add], other: '' });
  if (fit.mechanism) fill('reclining', { pick: fit.mechanism === 'No reclining mechanism' ? 'Non-Reclining' : 'Reclining', other: '' });
  if (fit.material_preference === 'Leather' || fit.material_preference === 'Fabric') fill('material', { pick: fit.material_preference, other: '' });
  const household = fit.household || [];
  if (household.includes('Kids')) fill('share', { picks: ['Children'], other: '' });
  if (household.includes('Pets')) fill('pets', { pick: 'Yes', other: '' });
  if (fit.height) fill('height', `${fit.height}${Number(fit.weight) > 0 ? `, ${Number(fit.weight)} lb` : ''}`);
  if (fit.need === 'back') fill('important', { picks: ['Back Pain Relief'], other: '' });
  return { needs: next, fromFit };
}

/** The Fit answers a Needs change implies, so the short list reflects what the customer said. Empty when nothing maps. */
export function fitPatchFromNeeds(key, value, fit = {}) {
  const household = fit.household || [];
  const withHousehold = (item, on) => ({ household: on ? [...new Set([...household, item])] : household.filter((entry) => entry !== item) });
  if (key === 'material') return { material_preference: value?.pick || 'No preference yet' };
  if (key === 'pets') return withHousehold('Pets', value?.pick === 'Yes');
  if (key === 'share') return withHousehold('Kids', has(value, 'Children'));
  if (key === 'reclining' && value?.pick === 'Non-Reclining') return { mechanism: 'No reclining mechanism' };
  if (key === 'reclining' && value?.pick === 'Reclining' && fit.mechanism === 'No reclining mechanism') return { mechanism: 'Power recline' };
  if (key === 'important' && has(value, 'Back Pain Relief') && !fit.need) return { need: 'back', category: 'Recliners', mechanism: 'Power + lumbar' };
  return {};
}

// ---------------------------------------------------------------- the DCG transcript

const dealRows = (deal = {}) => [
  ['Service plan', deal.servicePlan ? (text(deal.servicePlanName) || 'Yes') : ''],
  ['Delivery', text(deal.delivery)],
  ['Promotion', text(deal.promotion)],
  ['Promotion end date', text(deal.promotionEnds)],
];

/**
 * Everything to type into DCG, section by section in DCG's field order. Rows with no answer are kept (blank) so the rep
 * can follow DCG top to bottom without losing their place.
 */
export function dcgTranscript(plan = {}, fit = null) {
  const profile = { ...emptyProfile(), ...(plan.profile || {}) };
  const { needs } = needsWithFit(plan.needs || {}, fit);
  const province = PROVINCES.find(([code]) => code === profile.province)?.[1] || profile.province;
  return [
    { key: 'customer', title: 'Customer Information', rows: [
      ['First Name', text(profile.first) || text(plan.customer)], ['Last Name', text(profile.last)], ['Phone Number', formatPhone(profile.phone)], ['Alternate Phone Number', formatPhone(profile.altPhone)],
      ['Email', text(profile.email)], ['Opts in to promotional email', profile.promo], ['Street Address Line 1', text(profile.address1)], ['Street Address Line 2', text(profile.address2)],
      ['City', text(profile.city)], ['Province (DCG: State)', profile.address1 || profile.city ? province : ''], ['Postal Code (DCG: Zip Code)', formatPostal(profile.postal)],
    ] },
    ...NEEDS_CARDS.map((card) => ({ key: card.key, title: card.title, rows: card.questions.map((question) => { const photos = question.photos ? Number(plan.photoCounts?.[question.key]) || 0 : 0; const answer = answerText(question, needs[question.key]); return [question.label, [answer, photos ? `${photos} photo${photos === 1 ? '' : 's'} on the iPad` : ''].filter(Boolean).join(' · ')]; }) })),
    { key: 'selections', title: 'Customer Selections', rows: [
      ...(plan.lines || []).map((line, index) => [`${index + 1}. ${line.modelName || line.title}`, [
        line.styleCode && `Group ${line.styleCode}`, line.modelCode && `Style ${line.modelCode}`, line.coverCode && `Cover ${line.coverCode}`, line.rms?.[0] && `VSN ${line.rms[0]}`,
        text(line.price) && `Price ${text(line.price)}`, text(line.salePrice) && `Sale ${text(line.salePrice)}`, line.qty > 1 && `x${line.qty}`,
      ].filter(Boolean).join(' · ')]),
      ...dealRows(plan.deal),
    ] },
    { key: 'notes', title: 'Notes', rows: [['Notes to Self (associate only)', text(plan.notes?.self)], ['Notes', text(plan.notes?.customer)]] },
  ];
}

export function transcriptText(sections) {
  return sections.map((section) => [section.title.toUpperCase(), ...section.rows.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`)].join('\n')).join('\n\n');
}

// ---------------------------------------------------------------- next step → Calendar

const pad = (number) => String(number).padStart(2, '0');
const icsDate = (date) => `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(date.getHours())}${pad(date.getMinutes())}00`;
const icsText = (value) => String(value || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (match) => `\\${match}`);

/** A calendar file for the follow-up, in local time. Opening it on the iPad offers to add it to Calendar. */
export function buildIcs({ date, time = '10:00', minutes = 30, title, notes = '', now = new Date() }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return '';
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = (/^\d{1,2}:\d{2}$/.test(time) ? time : '10:00').split(':').map(Number);
  const start = new Date(year, month - 1, day, hour, minute);
  const end = new Date(start.getTime() + minutes * 60000);
  const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}00Z`;
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Floor Assistant//EN', 'BEGIN:VEVENT', `UID:${stamp}-${Math.random().toString(36).slice(2, 8)}@floor-assistant`, `DTSTAMP:${stamp}`,
    `DTSTART:${icsDate(start)}`, `DTEND:${icsDate(end)}`, `SUMMARY:${icsText(title)}`, ...(notes ? [`DESCRIPTION:${icsText(notes)}`] : []),
    'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(title)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}

// ---------------------------------------------------------------- sample customers for demos

/**
 * Made-up customers for showing the app to head office, so no real customer's details are ever on screen in a pitch.
 * Phone numbers use 555-01xx, which is reserved for fiction. Marked `sample` so they never expire.
 */
export function sampleCustomers(now = Date.now()) {
  const line = (id, modelCode, modelName, type) => ({ id, kind: 'lead', source: 'sample', type, modelCode, modelName, styleCode: '', title: modelName, detail: '', cover: '', coverCode: '', coverName: '', rms: [], pieces: [], pieceDetails: [], details: null, qty: 1, note: '', warnings: [], addedAt: now });
  return [
    { id: 'sample-avery', sample: true, status: 'Open', savedAt: now, customer: 'Avery', layout: null,
      profile: { ...emptyProfile(), first: 'Avery', last: 'Sample', phone: '(403) 555-0142', email: 'avery@example.com', promo: 'Yes', city: 'Calgary', province: 'AB' },
      needs: { addReplace: { picks: ['Recliner', 'Sofa'], other: '' }, important: { picks: ['Comfort: Plush', 'Back Pain Relief'], other: '' }, reclining: { pick: 'Reclining', other: '' }, material: { pick: 'Fabric', other: '' }, colours: { picks: ['Grey', 'Blue/Teal'], other: '' }, share: { picks: ['Spouse/Partner', 'Children'], other: '' }, pets: { pick: 'Yes', other: '' }, occasion: 'Moving into a new house', timeframe: { pick: '1–3 months', other: '' } },
      deal: { ...emptyDeal(), delivery: 'Wants delivery before the holidays' }, notes: emptyNotes(), nextStep: emptyNextStep(),
      fit: { height: '5′7″', weight: '', category: 'Recliners', mechanism: 'Power + lumbar', household: ['Kids', 'Pets'], material_preference: 'Fabric', need: 'back' },
      lines: [line('sample-l1', '724', 'Trouper', 'Recliner'), line('sample-l2', '759', 'Maddox', 'Recliner')] },
    { id: 'sample-jordan', sample: true, status: 'Sold', savedAt: now - 3 * DAY, customer: 'Jordan', layout: null,
      profile: { ...emptyProfile(), first: 'Jordan', last: 'Example', phone: '(587) 555-0177', city: 'Airdrie', province: 'AB' },
      needs: { addReplace: { picks: ['Sectional'], other: '' }, reclining: { pick: 'Reclining', other: '' }, material: { pick: 'Leather', other: '' }, share: { picks: ['Self'], other: '' }, pets: { pick: 'No', other: '' }, timeframe: { pick: 'This month', other: '' } },
      deal: emptyDeal(), notes: emptyNotes(), nextStep: emptyNextStep(), fit: null,
      lines: [line('sample-l3', '663', 'Paxton', 'Sectional piece')] },
  ];
}
