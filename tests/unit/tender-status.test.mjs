// Unit tests: running tenders past their closing date show as Closed, and the
// manager's per-person tender counts.
// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STATUS_LABELS, liveTenderStatus, statusToSave } from '../../src/lib/tender-register.ts';
import { tenderCountsByPerson } from '../../src/lib/team-tenders.ts';

const today = '2026-12-19';

test('a running tender closes the day after its closing date', () => {
  assert.equal(liveTenderStatus({ status: 'running', deadline: '2026-12-18' }, today).status, 'closed');
  assert.equal(liveTenderStatus({ status: 'running', deadline: '2026-12-19' }, today).status, 'running');
  assert.equal(liveTenderStatus({ status: 'running', deadline: '2027-01-05' }, today).status, 'running');
  assert.equal(liveTenderStatus({ status: 'running', deadline: '' }, today).status, 'running');
  assert.equal(liveTenderStatus({ status: 'running' }, today).status, 'running');
});

test('only running tenders change; every other status stays as saved', () => {
  for (const status of ['submitted', 'to-be-evaluated', 'winner', 'awarded', 'cancelled', 'closed']) {
    assert.equal(liveTenderStatus({ status, deadline: '2026-01-01' }, today).status, status);
  }
  const t = { status: 'running', deadline: '2026-12-01', name: 'Keep me' };
  assert.equal(liveTenderStatus(t, today).name, 'Keep me');
  assert.equal(t.status, 'running', 'the original record is not changed');
});

test('saving a shown Closed keeps the date rule in charge', () => {
  // Past closing date: saved as Running, so moving the date later reopens it.
  assert.equal(statusToSave('closed', '2026-12-18', today), 'running');
  // Chosen by hand for a tender that has not closed yet: saved as Closed.
  assert.equal(statusToSave('closed', '2027-01-05', today), 'closed');
  assert.equal(statusToSave('closed', '', today), 'closed');
  assert.equal(statusToSave('submitted', '2026-12-18', today), 'submitted');
  assert.equal(STATUS_LABELS.closed, 'Closed');
});

test('moving the closing date later reopens a tender that was only shown as Closed', () => {
  const was = { status: 'running', deadline: '2026-12-10' };
  // The edit form sends back the Closed it showed, with the new date.
  assert.equal(statusToSave('closed', '2027-01-15', today, was), 'running');
  assert.equal(statusToSave('closed', '2026-12-12', today, was), 'running');
  // A tender saved as Closed by hand stays Closed.
  assert.equal(statusToSave('closed', '2027-01-15', today, { status: 'closed', deadline: '2027-01-01' }), 'closed');
  // A running tender that had not closed yet, closed by hand, is Closed.
  assert.equal(statusToSave('closed', '2027-01-15', today, { status: 'running', deadline: '2027-01-10' }), 'closed');
});

test('counts each person\'s running, submitted and closed tenders', () => {
  const people = [{ id: 'a', name: 'Adnan' }, { id: 'b', name: 'Bilal' }, { id: 'c', name: 'Chris' }];
  const tenders = [
    { status: 'running', assignedTo: 'a' },
    { status: 'running', assignedTo: 'a', assignedTo2: 'b' },
    { status: 'submitted', assignedTo: 'a' },
    { status: 'closed', assignedTo: 'b' },
    { status: 'awarded', assignedTo: 'b' },
    { status: 'running', assignedTo: 'a', assignedTo2: 'a' },
    { status: 'running', assignedTo: '' },
    { status: 'submitted', assignedTo: 'gone', assignedToName: 'Old Staff' },
  ];
  const rows = tenderCountsByPerson(tenders, people);
  const by = Object.fromEntries(rows.map(r => [r.name, r]));
  assert.deepEqual(by.Adnan, { id: 'a', name: 'Adnan', running: 3, submitted: 1, closed: 0, total: 4 });
  assert.deepEqual(by.Bilal, { id: 'b', name: 'Bilal', running: 1, submitted: 0, closed: 1, total: 3 });
  assert.deepEqual(by.Chris, { id: 'c', name: 'Chris', running: 0, submitted: 0, closed: 0, total: 0 });
  assert.deepEqual(by['Old Staff'], { id: 'gone', name: 'Old Staff', running: 0, submitted: 1, closed: 0, total: 1 });
  assert.deepEqual(by['Not assigned'], { id: '', name: 'Not assigned', running: 1, submitted: 0, closed: 0, total: 1 });
  // Busiest first (most running), then by name; Not assigned last.
  assert.deepEqual(rows.map(r => r.name), ['Adnan', 'Bilal', 'Old Staff', 'Chris', 'Not assigned']);
});
