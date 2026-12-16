import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { showDate } from '../../src/lib/dates.ts';

describe('showDate', () => {
  it('prints a real date', () => {
    assert.equal(showDate('2026-12-20'), new Date('2026-12-20').toLocaleDateString());
    assert.equal(showDate(new Date(2026, 0, 5)), new Date(2026, 0, 5).toLocaleDateString());
  });

  it('shows a dash instead of "Invalid Date" for empty or broken values', () => {
    for (const v of [undefined, null, '', 'not a date']) assert.equal(showDate(v), '—');
  });
});
