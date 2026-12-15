// Unit tests for reading a registration sheet (Registrations → Bulk upload).
// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EXAMPLE_REGISTRATION, REGISTRATION_COLUMNS, REGISTRATION_TYPES, readRegistrationSheet,
} from '../../src/lib/registration-register.ts';

const HEAD = ['Registration Name', 'Company', 'Type', 'Registration Date', 'Expiry Date', 'Status', 'Assigned To'];
const PEOPLE = [{ id: 'u1', name: 'Mohamed Adnan' }, { id: 'e2', name: 'Riyadul Aslam' }];
const TODAY = '2026-12-15';
const read = (rows, existing = [], people = PEOPLE) => readRegistrationSheet(rows, { people, existing, today: TODAY });

test('the columns and types are fixed', () => {
  assert.deepEqual(REGISTRATION_COLUMNS, HEAD);
  assert.ok(REGISTRATION_TYPES.includes('Trade License'));
  assert.ok(!REGISTRATION_TYPES.includes('Others'));
});

test('reads registrations below a title, with Excel dates and D/M/YYYY text', () => {
  const result = read([
    ['Registrations'],
    HEAD,
    ['Dubai trade licence', 'Grow Plus', 'trade license', new Date(Date.UTC(2026, 0, 10)), '9/1/2027', 'Active', 'mohamed  adnan'],
    ['Chamber membership', 'Grow Plus', 'Chamber of Commerce', '2025-03-01', 46000, '', ''],
  ]);
  assert.equal(result.error, undefined);
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.ready.map(r => r.row), [3, 4]);
  assert.deepEqual(result.ready[0].registration, {
    name: 'Dubai trade licence', company: 'Grow Plus', type: 'Trade License',
    registrationDate: '2026-01-10', expiryDate: '2027-01-09', status: 'active',
    assignedTo: 'u1', assignedToName: 'Mohamed Adnan',
  });
  // An unknown type is kept as "Others: …"; a blank status follows the expiry date.
  const second = result.ready[1].registration;
  assert.equal(second.type, 'Others: Chamber of Commerce');
  assert.equal(second.expiryDate, '2025-12-09');
  assert.equal(second.status, 'expired');
  assert.equal(second.assignedTo, '');
});

test('a blank status is Active when the expiry date is today or later', () => {
  const result = read([HEAD, ['VAT', 'Blue Co', 'VAT Registration', '2024-01-01', TODAY, '', '']]);
  assert.equal(result.ready[0].registration.status, 'active');
});

test('flags missing and wrong values, and keeps going', () => {
  const result = read([
    HEAD,
    ['', '', '', '', '', '', ''],
    ['', 'Blue Co', 'ISO 9001', '2026-01-01', '2027-01-01', '', ''],
    ['ISO', '', '', 'soon', '31/02/2027', 'Renewed', 'Nobody'],
    ['Long', 'Blue Co', 'ISO 9001', '2026-06-01', '2026-01-01', '', ''],
  ]);
  assert.deepEqual(result.ready, []);
  assert.deepEqual(result.problems.map(p => p.row), [3, 4, 5]);
  assert.deepEqual(result.problems[0].problems, ['Registration Name is missing']);
  assert.deepEqual(result.problems[1].problems, [
    'Company is missing', 'Type is missing', '"soon" is not a date (Registration Date)',
    '"31/02/2027" is not a date (Expiry Date)', 'Unknown Status "Renewed"', 'No one called "Nobody" on the Employees page',
  ]);
  assert.deepEqual(result.problems[2].problems, ['Expiry Date is before Registration Date']);
});

test('both dates are required, since the form needs them to save an edit', () => {
  const result = read([HEAD, ['Licence', 'Blue Co', 'Trade License', '', '', '', '']]);
  assert.deepEqual(result.problems[0].problems, ['Registration Date is missing', 'Expiry Date is missing']);
});

test('skips registrations already in the CRM and repeats, by name and company', () => {
  const result = read([
    HEAD,
    ['Trade License', 'Grow Plus', 'Trade License', '2026-01-01', '2027-01-01', '', ''],
    ['ISO 9001 cert', 'Blue Co', 'ISO 9001', '2026-01-01', '2027-01-01', '', ''],
    ['iso 9001  CERT', 'blue co', 'ISO 9001', '2026-01-01', '2027-01-01', '', ''],
  ], [{ name: 'trade license', company: 'GROW PLUS' }]);
  assert.deepEqual(result.ready.map(r => r.row), [3]);
  assert.deepEqual(result.skipped, [
    { row: 2, name: 'Trade License', reason: 'Already in the CRM' },
    { row: 4, name: 'iso 9001  CERT', reason: 'Same as row 3' },
  ]);
});

test('a row with problems does not block a later correct copy', () => {
  const result = read([
    HEAD,
    ['ISO', 'Blue Co', 'ISO 9001', 'soon', '2027-01-01', '', ''],
    ['ISO', 'Blue Co', 'ISO 9001', '2026-01-01', '2027-01-01', '', ''],
  ]);
  assert.deepEqual(result.problems.map(p => p.row), [2]);
  assert.deepEqual(result.ready.map(r => r.row), [3]);
});

test('two people with the same name are flagged', () => {
  const result = read([HEAD, ['ISO', 'Blue Co', 'ISO 9001', '2026-01-01', '2027-01-01', '', 'Sam']],
    [], [{ id: 'a', name: 'Sam' }, { id: 'b', name: 'sam' }]);
  assert.match(result.problems[0].problems[0], /^Two people are called "Sam"/);
});

test('the example row is skipped silently, and over-long text is flagged', () => {
  const long = 'x'.repeat(101);
  const result = read([
    HEAD,
    [EXAMPLE_REGISTRATION, 'Example LLC', 'Trade License', '2026-01-01', '2027-01-01', 'Active', ''],
    [long, long, long, '2026-01-01', '2027-01-01', '', ''],
  ]);
  assert.equal(result.skipped.length, 0);
  assert.deepEqual(result.problems[0].problems, [
    'Registration Name is longer than 100 characters', 'Company is longer than 100 characters', 'Type is longer than 100 characters',
  ]);
});

test('a sheet without the column names says so', () => {
  const result = read([['Name', 'Something']]);
  assert.match(result.error, /"Registration Name" and "Company"/);
});

test('cells reading constructor or toString are plain text', () => {
  const result = read([HEAD, ['constructor', 'toString', 'constructor', '2026-01-01', '2027-01-01', 'toString', '']]);
  assert.deepEqual(result.problems[0].problems, ['Unknown Status "toString"']);
});
