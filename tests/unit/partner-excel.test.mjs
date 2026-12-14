// Unit tests for the partner Excel template (Partners → Bulk upload).
// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPartnerTemplate } from '../../src/lib/partner-excel.ts';
import { readSheetRows } from '../../src/lib/tender-excel.ts';
import { PARTNER_COLUMNS, readPartnerSheet } from '../../src/lib/partner-register.ts';

test('the template has the partner columns and only a skipped example row', async () => {
  const rows = await readSheetRows(await buildPartnerTemplate(), 'partners');
  assert.deepEqual(rows[0], PARTNER_COLUMNS);
  const result = readPartnerSheet(rows, { existing: [] });
  assert.equal(result.error, undefined);
  assert.equal(result.ready.length + result.problems.length + result.skipped.length, 0);
});
