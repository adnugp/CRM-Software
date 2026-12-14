// Unit tests for reading a partner sheet (Partners → Bulk upload).
// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXAMPLE_PARTNER, listText, parseList, readPartnerSheet } from '../../src/lib/partner-register.ts';

const HEAD = ['Name', 'Company', 'Email', 'Phone Number', 'Services', 'Licenses'];
const read = (rows, existing = []) => readPartnerSheet(rows, { existing });

test('parseList splits on commas, semicolons and new lines; NA means none', () => {
  assert.deepEqual(parseList('CCTV, Access control; BMS\nFire alarm'), ['CCTV', 'Access control', 'BMS', 'Fire alarm']);
  assert.deepEqual(parseList(' cctv , CCTV ,, '), ['cctv']);
  for (const none of ['NA', 'n/a', 'N.A.', 'None', '-', '', null, undefined]) assert.deepEqual(parseList(none), [], String(none));
  assert.deepEqual(parseList('NA, CCTV'), ['CCTV']);
  assert.equal(listText(['CCTV', 'BMS']), 'CCTV, BMS');
  assert.equal(listText(undefined), '');
});

test('reads partners with lists, finding the header below a title', () => {
  const result = read([
    ['Partner list'],
    HEAD,
    ['Ali Hassan', 'Hassan Security', 'ali@hassan.ae', 971501234567, 'CCTV, Access control', 'Civil Defence; SIRA'],
    ['Sara', 'Blue Co', '', '', 'NA', 'N/A'],
  ]);
  assert.equal(result.error, undefined);
  assert.deepEqual(result.ready.map(r => r.row), [3, 4]);
  assert.deepEqual(result.ready[0].partner, {
    name: 'Ali Hassan', company: 'Hassan Security', email: 'ali@hassan.ae', phone: '971501234567',
    services: ['CCTV', 'Access control'], licenses: ['Civil Defence', 'SIRA'],
  });
  assert.deepEqual(result.ready[1].partner.services, []);
  assert.deepEqual(result.ready[1].partner.licenses, []);
});

test('accepts other spellings of the column names', () => {
  const result = read([
    ['Contact Name', 'Company Name', 'Email Address', 'Mobile', 'Service', 'Licences'],
    ['Ali', 'Hassan Security', 'ALI@hassan.ae', '+971 50 123 4567', 'CCTV', 'SIRA'],
  ]);
  assert.deepEqual(result.ready[0].partner, {
    name: 'Ali', company: 'Hassan Security', email: 'ali@hassan.ae', phone: '+971 50 123 4567',
    services: ['CCTV'], licenses: ['SIRA'],
  });
});

test('needs Name and Company columns', () => {
  assert.match(read([['Email', 'Phone'], ['a@b.co', '1']]).error, /Name.*Company/);
});

test('flags missing or bad values', () => {
  const result = read([
    HEAD,
    ['', 'Blue Co', '', '', '', ''],
    ['Sara', '', 'not-an-email', '', '', ''],
    ['Omar', 'Red Co', '', '1'.repeat(31), 'x'.repeat(101), ''],
  ]);
  assert.equal(result.ready.length, 0);
  assert.deepEqual(result.problems.map(p => p.row), [2, 3, 4]);
  assert.deepEqual(result.problems[0].problems, ['Name is missing']);
  assert.deepEqual(result.problems[1].problems, ['Company is missing', '"not-an-email" is not an email address']);
  assert.deepEqual(result.problems[2].problems, ['Phone is longer than 30 characters', 'A service is longer than 100 characters']);
});

test('skips the example row, partners already in the CRM and repeats', () => {
  const result = read([
    HEAD,
    [EXAMPLE_PARTNER, 'Example Co', '', '', '', ''],
    ['Ali', 'Hassan Security', 'Ali@Hassan.ae', '', '', ''],
    ['Sara', 'Blue Co', '', '', '', ''],
    ['Sara ', 'blue co', '', '', '', ''],
    ['New', 'Green Co', 'new@green.ae', '', '', ''],
    ['New again', 'Green Co', 'NEW@green.ae', '', '', ''],
  ], [{ name: 'Ali Hassan', company: 'Hassan Security', email: 'ali@hassan.ae' }]);
  assert.deepEqual(result.ready.map(r => r.row), [4, 6]);
  assert.deepEqual(result.skipped, [
    { row: 3, name: 'Ali', reason: 'Already in the CRM' },
    { row: 5, name: 'Sara', reason: 'Same as row 4' },
    { row: 7, name: 'New again', reason: 'Same as row 6' },
  ]);
});

test('a row with problems does not block a later good copy', () => {
  const result = read([HEAD, ['Ali', 'Red Co', 'bad', '', '', ''], ['Ali', 'Red Co', 'ali@red.ae', '', '', '']]);
  assert.deepEqual(result.problems.map(p => p.row), [2]);
  assert.deepEqual(result.ready.map(r => r.row), [3]);
});

test('ignores built-in object names in headers and cells', () => {
  const result = read([['Name', 'Company', 'constructor', 'toString'], ['constructor', 'toString', 'x', 'y']]);
  assert.deepEqual(result.ready.map(r => r.partner.name), ['constructor']);
});
