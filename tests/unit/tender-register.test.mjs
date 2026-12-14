// Unit tests for the tender register rules: labels, dates and reading register rows.
// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ProjectNotCreatedError, TEXT_LIMITS, closingAlert, saveImported, daysText, daysUntil, readRegister, toIsoDate } from '../../src/lib/tender-register.ts';

test('toIsoDate reads Excel serials, dates and typed dates', () => {
  assert.equal(toIsoDate(46363), '2026-12-07');
  assert.equal(toIsoDate(new Date(Date.UTC(2026, 10, 11))), '2026-11-11');
  assert.equal(toIsoDate('2026-12-07'), '2026-12-07');
  assert.equal(toIsoDate('7/12/2026'), '2026-12-07');
  assert.equal(toIsoDate(''), '');
  assert.equal(toIsoDate(null), '');
  assert.equal(toIsoDate('soon'), null);
  assert.equal(toIsoDate('31/02/2026'), null);
});

test('daysUntil counts whole days, negative when past', () => {
  assert.equal(daysUntil('2026-12-20', '2026-12-14'), 6);
  assert.equal(daysUntil('2026-12-10', '2026-12-14'), -4);
  assert.equal(daysUntil('', '2026-12-14'), null);
});

test('closingAlert follows the register rule', () => {
  const t = '2026-12-14';
  assert.equal(closingAlert('2026-12-13', t), 'Closed');
  assert.equal(closingAlert('2026-12-14', t), 'Closes today');
  assert.equal(closingAlert('2026-12-21', t), 'Within 7 days');
  assert.equal(closingAlert('2027-01-13', t), 'Within 30 days');
  assert.equal(closingAlert('2027-01-14', t), 'Upcoming');
});

test('daysText says when, in words', () => {
  assert.equal(daysText('2026-12-15', '2026-12-14'), 'in 1 day');
  assert.equal(daysText('2026-12-20', '2026-12-14'), 'in 6 days');
  assert.equal(daysText('2026-12-14', '2026-12-14'), 'today');
  assert.equal(daysText('2026-12-12', '2026-12-14'), '2 days ago');
  assert.equal(daysText('', '2026-12-14'), '');
});

test('closingAlert is blank without a date', () => {
  assert.equal(closingAlert('', '2026-12-14'), '');
});

const people = [{ id: 'u1', name: 'Mohamed Adnan' }, { id: 'e1', name: 'Riyadul Aslam' }];
const header = ['Tender Number','Tender Name','Buyer Organization(Entity)','Tender Platform','Opening Date','Closing Date','Payment Status','Assigned Person','Assigned Person 2','Submission Status','Closing Alert','Days to Opening','Days to Closing','Priority'];
const sheet = (...data) => [['Tender Management Register'], ['note'], [], header, ...data];

test('finds headers below title rows and reads a full row', () => {
  const r = readRegister(sheet(['rfq_1','Portal build','DHA','eSupply',46337,46363,'Paid','mohamed adnan ','None','In Preparation','Closed',-3,-7,'High']), { people, existing: [] });
  assert.equal(r.ready.length, 1);
  assert.equal(r.ready[0].row, 5);
  assert.deepEqual(r.ready[0].tender, { rfqCode:'rfq_1', name:'Portal build', company:'DHA', portal:'eSupply', openingDate:'2026-11-11', deadline:'2026-12-07', paymentStatus:'paid', assignedTo:'u1', assignedToName:'Mohamed Adnan', assignedTo2:'', assignedTo2Name:'', status:'running', priority:'high', estimatedValue:null, bidBondRequired:null, submissionDate:'', contactPerson:'', followUpDate:'', description:'' });
});

test('translates every Submission Status the register uses', () => {
  const statuses = ['Draft','In Preparation','','Submitted','To be evaluated','Won','Winner','Awarded','Lost','Cancelled'];
  const r = readRegister(sheet(...statuses.map((s, i) => ['n' + i,'T','E','','', '', '', 'Riyadul Aslam','',s])), { people, existing: [] });
  assert.deepEqual(r.ready.map(x => x.tender.status), ['running','running','running','submitted','to-be-evaluated','winner','winner','awarded','cancelled','cancelled']);
  assert.equal(r.awarded, 1);
});

test('matches assignees by name, ignoring case and spaces', () => {
  const twins = [...people, { id: 'x2', name: 'Riyadul  Aslam' }];
  const r = readRegister(sheet(['a','T','E','','','','','RIYADUL ASLAM'], ['b','T','E','','','','','Nobody'], ['c','T','E','','','','','Mohamed Adnan','Riyadul Aslam']), { people: twins, existing: [] });
  assert.deepEqual(r.problems.map(p => p.problems), [['Two people are called "RIYADUL ASLAM". Rename one, or mark the old one inactive, on the Employees page'], ['No one called "Nobody" on the Employees page'], ['Two people are called "Riyadul Aslam". Rename one, or mark the old one inactive, on the Employees page']]);
});

test('reports every problem on a row', () => {
  const r = readRegister(sheet(['z','','','','soon','', 'Maybe','', '', 'Pending']), { people, existing: [] });
  assert.deepEqual(r.problems[0], { row: 5, name: '', problems: ['Tender Name is missing','Assigned Person is missing','"soon" is not a date (Opening Date)','Unknown Payment Status "Maybe"','Unknown Submission Status "Pending"'] });
});

test('skips tenders already in the CRM or repeated in the sheet', () => {
  const existing = [{ rfqCode: 'RFQ_1', name: 'Old', company: 'X' }, { name: 'No Number', company: 'DHA' }];
  const r = readRegister(sheet([' rfq_1 ','A','E','','','','','Mohamed Adnan'], ['','no number',' dha ','','','','','Mohamed Adnan'], ['n2','B','E','','','','','Mohamed Adnan'], ['N2','B again','E','','','','','Mohamed Adnan']), { people, existing });
  assert.deepEqual(r.skipped, [
    { row: 5, name: 'A', reason: 'Already in the CRM' },
    { row: 6, name: 'no number', reason: 'Already in the CRM' },
    { row: 8, name: 'B again', reason: 'Same as row 7' },
  ]);
  assert.deepEqual(r.ready.map(s => s.row), [7]);
});

test('ignores blank rows and the template example row', () => {
  const r = readRegister(sheet([], ['', 'Example tender', 'Ministry', '', '', '', '', 'Nobody'], ['', '', '']), { people, existing: [] });
  assert.deepEqual([r.ready.length, r.problems.length, r.skipped.length], [0, 0, 0]);
});

test('explains a sheet without the column names', () => {
  assert.match(readRegister([['Name', 'When']], { people, existing: [] }).error, /Tender Number/);
});

test('refuses a sheet with more than 2,000 tenders', () => {
  const rows = Array.from({ length: 2001 }, (_, i) => ['n' + i, 'T', 'E', '', '', '', '', 'Mohamed Adnan']);
  assert.match(readRegister(sheet(...rows), { people, existing: [] }).error, /more than 2,000/);
});

test('long names fit the form limits; longer ones and negative amounts are problems', () => {
  assert.ok(TEXT_LIMITS.name >= 300 && TEXT_LIMITS.company >= 200);
  const longName = 'x'.repeat(108);
  const ok = readRegister(sheet(['a', longName, 'E', '', '', '', '', 'Mohamed Adnan']), { people, existing: [] });
  assert.equal(ok.ready.length, 1);
  const hdr = [...header, 'Estimated Value (AED)'];
  const rows = [['T'], hdr,
    ['b', 'y'.repeat(TEXT_LIMITS.name + 1), 'z'.repeat(TEXT_LIMITS.company + 1), '', '', '', '', 'Mohamed Adnan', '', '', '', '', '', '', -5]];
  const bad = readRegister(rows, { people, existing: [] });
  assert.deepEqual(bad.problems[0].problems, [
    `Tender Name is longer than ${TEXT_LIMITS.name} characters`,
    `Buyer Organization is longer than ${TEXT_LIMITS.company} characters`,
    'Estimated Value cannot be negative',
  ]);
});

test('a row with problems does not block a later good copy of it', () => {
  const r = readRegister(sheet(['n1','','E','','','','','Mohamed Adnan'], ['n1','Good','E','','','','','Mohamed Adnan'], ['','Same','X','','','','',''], ['','Same','X','','','','','Mohamed Adnan']), { people, existing: [] });
  assert.deepEqual(r.ready.map(x => x.row), [6, 8]);
  assert.deepEqual(r.problems.map(x => x.row), [5, 7]);
  assert.deepEqual(r.skipped, []);
});

test('words like "constructor" are treated as unknown, not as built-in names', () => {
  const hdr = [...header.slice(0, 10), 'constructor', 'Bid Bond Required'];
  const r = readRegister([hdr, ['n1','T','E','','','','','Mohamed Adnan','','constructor','x','toString']], { people, existing: [] });
  assert.deepEqual(r.problems[0].problems, ['Unknown Submission Status "constructor"', 'Unknown Bid Bond Required "toString"']);
});

test('saves bottom-up; a tender whose project failed still counts as saved', async () => {
  const items = [{ name: 'A' }, { name: 'B' }, { name: 'C' }];
  const calls = [];
  const r = await saveImported(items, async t => { calls.push(t.name); if (t.name === 'B') throw new ProjectNotCreatedError('B'); });
  assert.deepEqual(calls, ['C', 'B', 'A']);
  assert.deepEqual(r, { saved: 3, ids: [], noProject: ['B'] });
});

test('stops at any other error, saying how many were saved', async () => {
  const progress = [];
  const r = await saveImported([{ name: 'A' }, { name: 'B' }, { name: 'C' }], async t => { if (t.name === 'B') throw new Error('offline'); }, n => progress.push(n));
  assert.deepEqual(r, { saved: 1, ids: [], noProject: [], error: 'offline' });
  assert.deepEqual(progress, [1]);
});

test('saveImported returns the new ids in save order', async () => {
  const r = await saveImported([{ name: 'A' }, { name: 'B' }, { name: 'C' }], async t => 'id-' + t.name);
  assert.deepEqual(r.ids, ['id-C', 'id-B', 'id-A']);
});
