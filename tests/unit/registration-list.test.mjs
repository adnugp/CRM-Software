// Unit tests for the Registrations list: expiry colours, sorting and default order.
// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXPIRY_LABELS, expiryUrgency, sortRegistrations, validFirst } from '../../src/lib/registration-list.ts';

const TODAY = '2026-12-15';
const at = days => new Date(Date.UTC(2026, 11, 15 + days)).toISOString().slice(0, 10);

test('expiry colour bands: 7 days or less, 8 to 30 days, more than 30, expired', () => {
  assert.equal(expiryUrgency(at(0), TODAY), 'soon');
  assert.equal(expiryUrgency(at(7), TODAY), 'soon');
  assert.equal(expiryUrgency(at(8), TODAY), 'month');
  assert.equal(expiryUrgency(at(30), TODAY), 'month');
  assert.equal(expiryUrgency(at(31), TODAY), 'later');
  assert.equal(expiryUrgency(at(-1), TODAY), 'expired');
  assert.equal(expiryUrgency('', TODAY), '');
  assert.equal(expiryUrgency(undefined, TODAY), '');
});

test('expiry dates stored with a time still get the right band', () => {
  assert.equal(expiryUrgency(`${at(7)}T00:00:00.000Z`, TODAY), 'soon');
});

test('every band has a filter label', () => {
  assert.deepEqual(Object.keys(EXPIRY_LABELS).sort(), ['expired', 'later', 'month', 'soon']);
});

const list = [
  { name: 'b licence', company: 'Zeta', type: 'Trade License', status: 'expired', registrationDate: '2024-01-01', expiryDate: at(-10) },
  { name: 'A permit', company: 'alpha', type: 'ISO', status: 'active', registrationDate: '2025-06-01', expiryDate: at(40) },
  { name: 'C card', company: '', type: 'Chamber', status: 'pending', registrationDate: '', expiryDate: at(5) },
];

test('sorts by name and company A to Z, ignoring capitals, blanks last both ways', () => {
  assert.deepEqual(sortRegistrations(list, 'name', 'asc').map(r => r.name), ['A permit', 'b licence', 'C card']);
  assert.deepEqual(sortRegistrations(list, 'company', 'asc').map(r => r.company), ['alpha', 'Zeta', '']);
  assert.deepEqual(sortRegistrations(list, 'company', 'desc').map(r => r.company), ['Zeta', 'alpha', '']);
});

test('sorts by dates and by status in active, pending, expired order', () => {
  assert.deepEqual(sortRegistrations(list, 'expiryDate', 'asc').map(r => r.name), ['b licence', 'C card', 'A permit']);
  assert.deepEqual(sortRegistrations(list, 'registrationDate', 'desc').map(r => r.name), ['A permit', 'b licence', 'C card']);
  assert.deepEqual(sortRegistrations(list, 'status', 'asc').map(r => r.status), ['active', 'pending', 'expired']);
  assert.deepEqual(sortRegistrations(list, 'type', 'asc').map(r => r.type), ['Chamber', 'ISO', 'Trade License']);
});

test('default order: still valid soonest first, then expired newest first', () => {
  const more = [...list, { name: 'old', company: 'x', type: 't', status: 'expired', registrationDate: '', expiryDate: at(-400) }];
  assert.deepEqual(validFirst(more, TODAY).map(r => r.name), ['C card', 'A permit', 'b licence', 'old']);
});

test('an Active registration past its expiry date shows as Expired; others keep their status', async () => {
  const { withLiveStatus } = await import('../../src/lib/registration-list.ts');
  const r = (status, expiryDate) => ({ id: 'x', status, expiryDate });
  assert.equal(withLiveStatus(r('active', at(-1)), TODAY).status, 'expired');
  assert.equal(withLiveStatus(r('active', at(0)), TODAY).status, 'active');
  assert.equal(withLiveStatus(r('active', `${at(-3)}T10:00:00.000Z`), TODAY).status, 'expired');
  assert.equal(withLiveStatus(r('pending', at(-1)), TODAY).status, 'pending');
  assert.equal(withLiveStatus(r('expired', at(30)), TODAY).status, 'expired');
  assert.equal(withLiveStatus(r('active', ''), TODAY).status, 'active');
  const same = r('active', at(5));
  assert.equal(withLiveStatus(same, TODAY), same, 'unchanged records are returned as they are');
});
