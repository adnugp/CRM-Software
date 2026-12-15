// Unit tests for the Partners list: service/license filters and sorting.
// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasItem, itemOptions, sortPartners } from '../../src/lib/partner-list.ts';

const partners = [
  { name: 'karim', company: 'Zeta', status: 'inactive', since: '2024-05-01', services: ['CCTV', 'BMS'], licenses: ['Civil Defence'] },
  { name: 'Alia', company: 'alpha', status: 'active', since: '', services: ['cctv '], licenses: [] },
  { name: 'Bilal', company: '', status: 'active', since: '2025-02-01' },
];

test('service and license options: each once, ignoring capitals and spaces, A to Z', () => {
  assert.deepEqual(itemOptions(partners, 'services'), ['BMS', 'CCTV']);
  assert.deepEqual(itemOptions(partners, 'licenses'), ['Civil Defence']);
});

test('a partner matches a service whatever its capitals or spaces', () => {
  assert.equal(hasItem(partners[1].services, 'CCTV'), true);
  assert.equal(hasItem(partners[0].services, 'cctv'), true);
  assert.equal(hasItem(partners[2].services, 'CCTV'), false);
  assert.equal(hasItem(partners[0].licenses, 'BMS'), false);
});

test('sorts by name and company A to Z ignoring capitals, blanks last both ways', () => {
  assert.deepEqual(sortPartners(partners, 'name', 'asc').map(p => p.name), ['Alia', 'Bilal', 'karim']);
  assert.deepEqual(sortPartners(partners, 'name', 'desc').map(p => p.name), ['karim', 'Bilal', 'Alia']);
  assert.deepEqual(sortPartners(partners, 'company', 'asc').map(p => p.company), ['alpha', 'Zeta', '']);
  assert.deepEqual(sortPartners(partners, 'company', 'desc').map(p => p.company), ['Zeta', 'alpha', '']);
});

test('sorts by partner-since date, status, and number of services', () => {
  assert.deepEqual(sortPartners(partners, 'since', 'asc').map(p => p.name), ['karim', 'Bilal', 'Alia']);
  assert.deepEqual(sortPartners(partners, 'since', 'desc').map(p => p.name), ['Bilal', 'karim', 'Alia']);
  assert.deepEqual(sortPartners(partners, 'status', 'asc').map(p => p.status), ['active', 'active', 'inactive']);
  assert.deepEqual(sortPartners(partners, 'services', 'desc').map(p => p.name), ['karim', 'Alia', 'Bilal']);
});

test('an option keeps a capitalised spelling even when a lowercase one comes first', () => {
  const list = [{ services: ['cctv '] }, { services: ['CCTV'] }, { services: ['bms'] }];
  assert.deepEqual(itemOptions(list, 'services'), ['bms', 'CCTV']);
});
