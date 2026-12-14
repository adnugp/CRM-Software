// Unit tests for the tender register rules: labels, dates and reading register rows.
// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closingAlert, daysUntil, toIsoDate } from '../../src/lib/tender-register.ts';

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

test('closingAlert is blank without a date', () => {
  assert.equal(closingAlert('', '2026-12-14'), '');
});
