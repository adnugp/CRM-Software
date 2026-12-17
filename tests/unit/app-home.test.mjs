// Unit tests for the phone app's Home lists (src/lib/app-home.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closingNext, daysLabel, expiringNext, projectProgress } from '../../src/lib/app-home.ts';

const TODAY = '2026-12-17';
const at = d => new Date(Date.UTC(2026, 11, 17 + d)).toISOString().slice(0, 10);

test('closing next: running tenders from today on, soonest first, at most the limit', () => {
  const tenders = [
    { id: 'a', status: 'running', deadline: at(5) },
    { id: 'b', status: 'running', deadline: at(0) },
    { id: 'c', status: 'submitted', deadline: at(1) },
    { id: 'd', status: 'running', deadline: at(-1) },
    { id: 'e', status: 'running', deadline: '' },
    { id: 'f', status: 'running', deadline: at(12) },
  ];
  const rows = closingNext(tenders, TODAY, 2);
  assert.deepEqual(rows.map(r => [r.item.id, r.days, r.urgency]), [['b', 0, 'soon'], ['a', 5, 'week']]);
  assert.deepEqual(closingNext(tenders, TODAY).map(r => r.item.id), ['b', 'a', 'f']);
});

test('expiring next: not yet expired, soonest first, with expiry colour bands', () => {
  const regs = [
    { id: 'x', status: 'active', expiryDate: at(40) },
    { id: 'y', status: 'active', expiryDate: at(3) },
    { id: 'z', status: 'expired', expiryDate: at(-2) },
    { id: 'w', status: 'active', expiryDate: at(20) },
  ];
  assert.deepEqual(expiringNext(regs, TODAY).map(r => [r.item.id, r.urgency]), [['y', 'soon'], ['w', 'month'], ['x', 'later']]);
});

test('project progress is the share of finished tasks', () => {
  assert.equal(projectProgress({ tasks: [{ status: 'completed' }, { status: 'pending' }, { status: 'completed' }, { status: 'in-progress' }] }), 50);
  assert.equal(projectProgress({ tasks: [] }), null);
  assert.equal(projectProgress({}), null);
});

test('day labels read naturally', () => {
  assert.equal(daysLabel(0), 'Today');
  assert.equal(daysLabel(1), '1 day');
  assert.equal(daysLabel(9), '9 days');
});
