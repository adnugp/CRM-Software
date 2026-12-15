// Unit tests for the Tenders list: closing colours, date range and sorting.
// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { URGENCY_LABELS, closingUrgency, inDateRange, openFirst, sortTenders } from '../../src/lib/tender-list.ts';

const TODAY = '2026-12-15';

test('closing colour bands: 3 days or less, 4 to 7 days, more than 7, closed', () => {
  const at = days => {
    const d = new Date(Date.UTC(2026, 11, 15 + days));
    return d.toISOString().slice(0, 10);
  };
  assert.equal(closingUrgency(at(-1), TODAY), 'closed');
  assert.equal(closingUrgency(at(0), TODAY), 'soon');
  assert.equal(closingUrgency(at(3), TODAY), 'soon');
  assert.equal(closingUrgency(at(4), TODAY), 'week');
  assert.equal(closingUrgency(at(7), TODAY), 'week');
  assert.equal(closingUrgency(at(8), TODAY), 'later');
  assert.equal(closingUrgency('', TODAY), '');
  assert.equal(closingUrgency(undefined, TODAY), '');
  assert.equal(closingUrgency('soon', TODAY), '');
  assert.deepEqual(Object.keys(URGENCY_LABELS), ['soon', 'week', 'later', 'closed']);
});

test('date range: either end may be empty; a tender without the date is out once a range is set', () => {
  assert.equal(inDateRange('2026-12-15', '', ''), true);
  assert.equal(inDateRange('', '', ''), true);
  assert.equal(inDateRange(undefined, '', ''), true);
  assert.equal(inDateRange('2026-12-15', '2026-12-15', '2026-12-15'), true);
  assert.equal(inDateRange('2026-12-14', '2026-12-15', ''), false);
  assert.equal(inDateRange('2026-12-16', '', '2026-12-15'), false);
  assert.equal(inDateRange('2027-01-01', '2026-12-01', ''), true);
  assert.equal(inDateRange('', '2026-12-01', ''), false);
  assert.equal(inDateRange(undefined, '', '2026-12-31'), false);
});

const T = (name, extra = {}) => ({ id: name, name, company: '', status: 'running', ...extra });

test('sorting by closing date: soonest first or latest first, no date always last', () => {
  const list = [T('a', { deadline: '2027-01-05' }), T('b'), T('c', { deadline: '2026-12-20' }), T('d', { deadline: '2026-12-31' })];
  assert.deepEqual(sortTenders(list, 'deadline', 'asc').map(t => t.name), ['c', 'd', 'a', 'b']);
  assert.deepEqual(sortTenders(list, 'deadline', 'desc').map(t => t.name), ['a', 'd', 'c', 'b']);
  // The original list is not changed.
  assert.deepEqual(list.map(t => t.name), ['a', 'b', 'c', 'd']);
});

test('sorting by opening date, name, entity, priority and status', () => {
  const list = [
    T('Bravo', { company: 'zeta', priority: 'low', status: 'submitted', openingDate: '2026-12-02' }),
    T('alpha', { company: 'Alpha', priority: 'high', status: 'cancelled' }),
    T('Charlie', { company: '', priority: 'medium', status: 'running', openingDate: '2026-12-01' }),
  ];
  assert.deepEqual(sortTenders(list, 'openingDate', 'asc').map(t => t.name), ['Charlie', 'Bravo', 'alpha']);
  assert.deepEqual(sortTenders(list, 'name', 'asc').map(t => t.name), ['alpha', 'Bravo', 'Charlie']);
  assert.deepEqual(sortTenders(list, 'name', 'desc').map(t => t.name), ['Charlie', 'Bravo', 'alpha']);
  // An empty entity goes last either way.
  assert.deepEqual(sortTenders(list, 'company', 'asc').map(t => t.name), ['alpha', 'Bravo', 'Charlie']);
  assert.deepEqual(sortTenders(list, 'company', 'desc').map(t => t.name), ['Bravo', 'alpha', 'Charlie']);
  // Priority ascending is High → Low; a blank priority goes last.
  assert.deepEqual(sortTenders([...list, T('none')], 'priority', 'asc').map(t => t.name), ['alpha', 'Charlie', 'Bravo', 'none']);
  assert.deepEqual(sortTenders([...list, T('none')], 'priority', 'desc').map(t => t.name), ['Bravo', 'Charlie', 'alpha', 'none']);
  // Status follows the tender's progress: Running, Submitted, … Cancelled.
  assert.deepEqual(sortTenders(list, 'status', 'asc').map(t => t.name), ['Charlie', 'Bravo', 'alpha']);
});

test('ties keep their original order', () => {
  const list = [T('x', { deadline: '2026-12-20' }), T('y', { deadline: '2026-12-20' }), T('z', { deadline: '2026-12-20' })];
  assert.deepEqual(sortTenders(list, 'deadline', 'desc').map(t => t.name), ['x', 'y', 'z']);
});

test('default order: open tenders soonest first, then closed ones newest first, then no date', () => {
  const list = [
    T('closed-old', { deadline: '2026-11-01' }), T('none'), T('later', { deadline: '2027-01-10' }),
    T('today', { deadline: TODAY }), T('closed-new', { deadline: '2026-12-14' }), T('soon', { deadline: '2026-12-17' }),
  ];
  assert.deepEqual(openFirst(list, TODAY).map(t => t.name), ['today', 'soon', 'later', 'closed-new', 'closed-old', 'none']);
});

test('header clicks go ascending, descending, then back to the default order', async () => {
  const { nextSort } = await import('../../src/lib/tender-list.ts');
  const first = nextSort(null, 'name');
  assert.deepEqual(first, { key: 'name', direction: 'asc' });
  const second = nextSort(first, 'name');
  assert.deepEqual(second, { key: 'name', direction: 'desc' });
  assert.equal(nextSort(second, 'name'), null);
  assert.deepEqual(nextSort(second, 'status'), { key: 'status', direction: 'asc' });
});
