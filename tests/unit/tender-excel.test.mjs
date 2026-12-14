// Unit tests for the Excel tender template and reading uploaded sheets (ExcelJS).
// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { buildTemplate, readSheetRows } from '../../src/lib/tender-excel.ts';
import { TEMPLATE_COLUMNS, readRegister } from '../../src/lib/tender-register.ts';

test('template round-trips: headers, example row, drop-downs', async () => {
  const buf = await buildTemplate({ people: ['Mohamed Adnan', 'Riyadul Aslam'], platforms: ['eSupply', 'MOF'] });
  const rows = await readSheetRows(buf);
  assert.deepEqual(rows[0], TEMPLATE_COLUMNS);
  assert.equal(rows[1][1], 'Example tender');
  const r = readRegister(rows, { people: [], existing: [] });
  assert.deepEqual([r.ready.length, r.problems.length], [0, 0]);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const ws = wb.getWorksheet('Tenders');
  for (const col of ['D', 'G', 'H', 'I', 'J', 'K', 'M']) assert.equal(ws.getCell(`${col}3`).dataValidation?.type, 'list', col);
});

test("reads a register laid out like Grow Plus's", async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Dashboard');
  ws.getCell('A1').value = 'x';
  const t = wb.addWorksheet('Tenders');
  t.getCell('A1').value = 'Tender Management Register';
  t.getRow(4).values = ['Tender Number', 'Tender Name', 'Buyer Organization(Entity)', 'Tender Platform', 'Opening Date', 'Closing Date', 'Payment Status', 'Assigned Person', 'Assigned Person 2'];
  t.getRow(5).values = ['rfq_1', { richText: [{ text: 'Green ' }, { text: 'Dubai' }] }, 'DHA', 'eSupply', { formula: 'DATE(2026,11,11)', result: new Date(Date.UTC(2026, 10, 11)) }, new Date(Date.UTC(2026, 11, 7)), 'Unpaid', 'Mohamed Adnan', 'None'];
  const rows = await readSheetRows(await wb.xlsx.writeBuffer());
  const r = readRegister(rows, { people: [{ id: 'u1', name: 'Mohamed Adnan' }], existing: [] });
  assert.equal(r.ready[0].tender.name, 'Green Dubai');
  assert.equal(r.ready[0].tender.openingDate, '2026-11-11');
  assert.equal(r.ready[0].tender.deadline, '2026-12-07');
});
