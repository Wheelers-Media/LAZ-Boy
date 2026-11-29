import assert from 'node:assert/strict';
import test from 'node:test';
import { NEEDS_CARDS, NEEDS_QUESTIONS, RETENTION_DAYS, answerText, recapEmail, buildIcs, daysLeft, dcgTranscript, fitPatchFromNeeds, formatPhone, formatPostal, listName, needsProgress, needsWithFit, profileIssues, purgeExpired, sampleCustomers, searchCustomers, toggleChoice, transcriptText, validPostal } from '../src/customer.js';
import { emptyPlan, normalizePlan, openCustomer, planHasContent, saveCustomer } from '../src/plan.js';

const DAY = 86400000;

test('needs follow DCG order: 26 questions in four cards, starting with add/replace and ending with rug patterns', () => {
  assert.equal(NEEDS_CARDS.length, 4);
  assert.equal(NEEDS_QUESTIONS.length, 26);
  assert.equal(NEEDS_QUESTIONS[0].key, 'addReplace');
  assert.equal(NEEDS_QUESTIONS.at(-1).key, 'rugPattern');
  assert.deepEqual(NEEDS_QUESTIONS.slice(5, 11).map((q) => q.key), ['reclining', 'material', 'colours', 'share', 'height', 'pets']);
});

test('phone numbers format to (403) 555-0101 and a leading 1 is dropped', () => {
  assert.equal(formatPhone('4035550101'), '(403) 555-0101');
  assert.equal(formatPhone('1-403-555-0101'), '(403) 555-0101');
  assert.equal(formatPhone('555'), '555');
});

test('postal codes format and validate the Canadian way', () => {
  assert.equal(formatPostal('t3a1b2'), 'T3A 1B2');
  assert.ok(validPostal('T3A 1B2'));
  assert.ok(!validPostal('D3A 1B2'), 'D never starts a postal code');
  assert.ok(!validPostal('T3A 1O2'), 'O is never used');
  assert.ok(!validPostal('12345'), 'US zip codes are not postal codes');
});

test('only filled-in fields can have issues, and the wording says how to fix them', () => {
  assert.deepEqual(profileIssues({}), {});
  const issues = profileIssues({ phone: '403555', email: 'nope', postal: '90210' });
  assert.match(issues.phone, /10-digit/);
  assert.match(issues.email, /email/);
  assert.match(issues.postal, /T3A 1B2/);
  assert.deepEqual(profileIssues({ phone: '(403) 555-0101', email: 'a@b.ca', postal: 't3a 1b2' }), {});
});

test('lists show first name and last initial only', () => {
  assert.equal(listName({ first: 'Levi', last: 'keith' }), 'Levi K.');
  assert.equal(listName({ first: '', last: '' }, 'Dana'), 'Dana');
  assert.equal(listName({}), '');
});

test(`saved customers are deleted after ${RETENTION_DAYS} days; samples never expire`, () => {
  const now = 100 * DAY;
  const list = [{ id: 'new', savedAt: now - DAY }, { id: 'old', savedAt: now - (RETENTION_DAYS + 1) * DAY }, { id: 'demo', sample: true, savedAt: 0 }];
  const result = purgeExpired(list, now);
  assert.deepEqual(result.list.map((e) => e.id), ['new', 'demo']);
  assert.equal(result.removed, 1);
  assert.equal(daysLeft({ savedAt: now - DAY }, now), RETENTION_DAYS - 1);
});

test('search finds by first or last name, by phone digits, and filters by status', () => {
  const list = [
    { id: 'a', status: 'Open', profile: { first: 'Levi', last: 'Keith', phone: '(587) 201-0701' } },
    { id: 'b', status: 'Sold', profile: { first: 'Lois', last: 'Tomlinson', phone: '403 282 3531' } },
  ];
  assert.deepEqual(searchCustomers(list, 'keith').map((e) => e.id), ['a']);
  assert.deepEqual(searchCustomers(list, '2823').map((e) => e.id), ['b']);
  assert.deepEqual(searchCustomers(list, '', 'Sold').map((e) => e.id), ['b']);
  assert.deepEqual(searchCustomers(list, 'l').map((e) => e.id), ['a', 'b']);
});

test('choices toggle; a single choice clears when tapped again', () => {
  const multi = NEEDS_QUESTIONS.find((q) => q.key === 'colours');
  const one = NEEDS_QUESTIONS.find((q) => q.key === 'pets');
  let value = toggleChoice(multi, undefined, 'Grey');
  value = toggleChoice(multi, value, 'Red');
  assert.deepEqual(value.picks, ['Grey', 'Red']);
  assert.deepEqual(toggleChoice(multi, value, 'Grey').picks, ['Red']);
  assert.equal(toggleChoice(one, { pick: 'Yes' }, 'Yes').pick, '');
  assert.equal(answerText(multi, { picks: ['Grey'], other: 'Sage' }), 'Grey, Other: Sage');
});

test('progress counts answered questions only', () => {
  assert.deepEqual(needsProgress({}), { answered: 0, total: 26 });
  assert.equal(needsProgress({ occasion: 'New house', colours: { picks: [], other: '' }, pets: { pick: 'No' } }).answered, 2);
});

test('Fit answers fill blank DCG questions and never overwrite what the rep typed', () => {
  const fit = { height: '5′8″', weight: '240', category: 'Recliners', mechanism: 'Power recline', household: ['Kids', 'Pets'], material_preference: 'Leather', need: 'back' };
  const { needs, fromFit } = needsWithFit({ material: { pick: 'Fabric', other: '' } }, fit);
  assert.equal(needs.material.pick, 'Fabric', 'rep answer kept');
  assert.ok(!fromFit.includes('material'));
  assert.deepEqual(needs.addReplace.picks, ['Recliner']);
  assert.equal(needs.reclining.pick, 'Reclining');
  assert.deepEqual(needs.share.picks, ['Children']);
  assert.equal(needs.pets.pick, 'Yes');
  assert.equal(needs.height, '5′8″, 240 lb');
  assert.deepEqual(needs.important.picks, ['Back Pain Relief']);
});

test('Needs answers that matter for fit flow back into Fit', () => {
  assert.deepEqual(fitPatchFromNeeds('material', { pick: 'Leather' }), { material_preference: 'Leather' });
  assert.deepEqual(fitPatchFromNeeds('pets', { pick: 'Yes' }, { household: ['Kids'] }), { household: ['Kids', 'Pets'] });
  assert.deepEqual(fitPatchFromNeeds('pets', { pick: 'No' }, { household: ['Kids', 'Pets'] }), { household: ['Kids'] });
  assert.deepEqual(fitPatchFromNeeds('reclining', { pick: 'Non-Reclining' }), { mechanism: 'No reclining mechanism' });
  assert.deepEqual(fitPatchFromNeeds('occasion', 'New house'), {});
});

test('the DCG transcript follows DCG order and keeps blank rows so the rep never loses their place', () => {
  const plan = { ...emptyPlan(), profile: { first: 'Levi', last: 'Keith', phone: '5872010701', province: 'AB', postal: 't3a1b2', address1: '1 Main St' }, deal: { delivery: 'Friday', servicePlan: true } };
  const sections = dcgTranscript(plan);
  assert.deepEqual(sections.map((s) => s.title), ['Customer Information', 'What they want', 'Who and when', 'Their room', 'Tables and rugs', 'Customer Selections', 'Notes']);
  const customer = Object.fromEntries(sections[0].rows);
  assert.equal(customer['Phone Number'], '(587) 201-0701');
  assert.equal(customer['Postal Code (DCG: Zip Code)'], 'T3A 1B2');
  assert.equal(customer['Province (DCG: State)'], 'Alberta');
  assert.equal(sections[1].rows.length, 8);
  const textOut = transcriptText(sections);
  assert.match(textOut, /Service plan: Yes/);
  assert.match(textOut, /Delivery: Friday/);
  assert.doesNotMatch(textOut, /Email:/, 'blank rows are left out of the copied text');
});

test('the calendar file is a valid single event in local time with a reminder', () => {
  const ics = buildIcs({ date: '2026-12-04', time: '14:30', title: 'Call Levi, sectional cover', notes: 'Bring swatches; check delivery', now: new Date(Date.UTC(2026, 10, 29, 18, 0)) });
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /DTSTART:20261204T143000/);
  assert.match(ics, /DTEND:20261204T150000/);
  assert.match(ics, /SUMMARY:Call Levi\\, sectional cover/);
  assert.ok(ics.includes('DESCRIPTION:Bring swatches\\; check delivery'));
  assert.match(ics, /TRIGGER:-PT30M/);
  assert.equal(buildIcs({ date: 'soon', title: 'x' }), '');
});

test('sample customers use reserved 555-01xx numbers and example.com, and survive the round trip', () => {
  const samples = sampleCustomers(0);
  for (const entry of samples) {
    assert.ok(entry.sample);
    assert.match(entry.profile.phone, /555-01\d\d/);
    if (entry.profile.email) assert.match(entry.profile.email, /@example\.com$/);
    const reopened = openCustomer([entry], entry.id);
    assert.equal(reopened.profile.first, entry.profile.first);
    assert.equal(reopened.lines.length, entry.lines.length);
  }
});

test('saving and reopening keeps contact details, needs, deal, notes, next step, status and fit', () => {
  const plan = { ...emptyPlan(), profile: { ...emptyPlan().profile, first: 'Dana', phone: '4035550123' }, needs: { occasion: 'New house' }, deal: { ...emptyPlan().deal, delivery: 'Tue' }, notes: { self: 'call back', customer: '' }, nextStep: { date: '2026-12-01', time: '10:00', what: 'Call' }, status: 'Sold', fit: { height: '6′0″' } };
  const { list, plan: savedPlan } = saveCustomer([], plan, 5);
  const back = openCustomer(list, savedPlan.id);
  assert.equal(back.profile.phone, '4035550123');
  assert.equal(back.needs.occasion, 'New house');
  assert.equal(back.deal.delivery, 'Tue');
  assert.equal(back.notes.self, 'call back');
  assert.equal(back.nextStep.what, 'Call');
  assert.equal(back.status, 'Sold');
  assert.equal(back.fit.height, '6′0″');
});

test('older saves with only a first name still open, and the name moves into the profile', () => {
  const old = normalizePlan({ id: 'x', customer: 'Sam', lines: [], layout: null });
  assert.equal(old.profile.first, 'Sam');
  assert.equal(old.status, 'Open');
  assert.ok(planHasContent(old));
  assert.ok(!planHasContent(emptyPlan()));
});

test('product search finds customers by model, group, cover or VSN; date range narrows by last change', () => {
  const day = (d) => new Date(`2026-11-${d}T12:00:00`).getTime();
  const list = [
    { id: 'a', savedAt: day(10), profile: { first: 'Ann' }, lines: [{ modelName: 'Trouper', modelCode: '724', styleCode: '10X', coverCode: 'D185553', rms: ['10X724 D185553'] }] },
    { id: 'b', savedAt: day(26), profile: { first: 'Bo' }, lines: [{ modelName: 'Paxton', modelCode: '663', styleCode: '', coverCode: '', rms: [] }] },
  ];
  assert.deepEqual(searchCustomers(list, 'trouper', 'All', { mode: 'product' }).map((e) => e.id), ['a']);
  assert.deepEqual(searchCustomers(list, 'D185553', 'All', { mode: 'product' }).map((e) => e.id), ['a']);
  assert.deepEqual(searchCustomers(list, 'ann', 'All', { mode: 'product' }).map((e) => e.id), [], 'product search does not match names');
  assert.deepEqual(searchCustomers(list, '', 'All', { from: '2026-11-20' }).map((e) => e.id), ['b']);
  assert.deepEqual(searchCustomers(list, '', 'All', { to: '2026-11-10' }).map((e) => e.id), ['a']);
});

test('the recap email goes to the customer with their note, or a plain list when there is no note', () => {
  assert.equal(recapEmail({ profile: {} }), '');
  const link = recapEmail({ profile: { first: 'Levi', email: 'levi@example.com' }, lines: [{ modelName: 'Trouper', qty: 1 }] });
  assert.match(link, /^mailto:levi%40example\.com\?subject=/);
  assert.match(decodeURIComponent(link), /Hi Levi, thanks for coming in[\s\S]*• Trouper/);
  assert.match(decodeURIComponent(recapEmail({ profile: { email: 'a@b.ca' } }, 'See you Friday')), /body=See you Friday$/);
});

test('photos shrink to 1600 px on the long side and keep their shape; small photos are not enlarged', async () => {
  const { fitSize } = await import('../src/photos.js');
  assert.deepEqual(fitSize(4032, 3024), { width: 1600, height: 1200 });
  assert.deepEqual(fitSize(3024, 4032), { width: 1200, height: 1600 });
  assert.deepEqual(fitSize(800, 600), { width: 800, height: 600 });
});
