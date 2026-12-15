// Unit tests for the registration Excel template (Registrations → Bulk upload).
// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRegistrationTemplate } from '../../src/lib/registration-excel.ts';
import { readSheetRows } from '../../src/lib/tender-excel.ts';
import { REGISTRATION_COLUMNS, readRegistrationSheet } from '../../src/lib/registration-register.ts';

test('the template has the registration columns and only a skipped example row', async () => {
  const rows = await readSheetRows(await buildRegistrationTemplate({ people: ['Mohamed Adnan'] }), 'registrations');
  assert.deepEqual(rows[0], REGISTRATION_COLUMNS);
  const result = readRegistrationSheet(rows, { people: [], existing: [], today: '2026-12-15' });
  assert.equal(result.error, undefined);
  assert.equal(result.ready.length + result.problems.length + result.skipped.length, 0);
});
