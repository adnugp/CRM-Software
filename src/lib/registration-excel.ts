// The downloadable registration template (Registrations → Bulk upload).
// Uploaded sheets are read with readSheetRows (tender-excel.ts) and checked
// by registration-register.ts.

import { loadExcel } from './tender-excel.ts';
import {
  EXAMPLE_REGISTRATION, REGISTRATION_COLUMNS, REGISTRATION_STATUS_LABELS, REGISTRATION_TYPES,
} from './registration-register.ts';

const LAST_ROW = 1000;
const WIDTHS: Record<string, number> = {
  'Registration Name': 32, Company: 30, Type: 24, 'Registration Date': 18, 'Expiry Date': 16, Status: 12, 'Assigned To': 24,
};

/**
 * A "Registrations" sheet with the columns, one example row, and drop-down
 * lists for type, status and people (kept on a hidden "Lists" sheet).
 */
export async function buildRegistrationTemplate(opts: { people: string[] }): Promise<ArrayBuffer> {
  const ExcelJS = await loadExcel();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ProjectDesk';
  const ws = wb.addWorksheet('Registrations', { views: [{ state: 'frozen', ySplit: 1 }] });
  const lists = wb.addWorksheet('Lists', { state: 'hidden' });

  ws.columns = REGISTRATION_COLUMNS.map(header => ({ header, width: WIDTHS[header] ?? 18 }));
  ws.getRow(1).font = { bold: true };
  for (const col of ['D', 'E']) ws.getColumn(col).numFmt = 'dd/mm/yyyy';

  const example = ws.addRow([
    EXAMPLE_REGISTRATION, 'Example Contracting LLC', REGISTRATION_TYPES[0],
    new Date(Date.UTC(2026, 0, 1)), new Date(Date.UTC(2026, 11, 31)), REGISTRATION_STATUS_LABELS.active, opts.people[0] ?? '',
  ]);
  example.font = { italic: true, color: { argb: 'FF808080' } };
  ws.getCell('C1').note = 'Pick a type, or type your own.';
  ws.getCell('F1').note = 'Leave blank for Active (or Expired once the expiry date has passed).';

  const listColumns: Record<string, string[]> = {
    A: REGISTRATION_TYPES,
    B: Object.values(REGISTRATION_STATUS_LABELS),
    C: opts.people,
  };
  const listRange: Record<string, string> = {};
  for (const [col, values] of Object.entries(listColumns)) {
    values.forEach((value, i) => { lists.getCell(`${col}${i + 1}`).value = value; });
    listRange[col] = `Lists!$${col}$1:$${col}$${Math.max(values.length, 1)}`;
  }

  const pick = (range: string, strict: boolean) => ({
    type: 'list' as const,
    allowBlank: true,
    formulae: [range],
    showErrorMessage: strict,
    errorStyle: 'stop' as const,
    errorTitle: 'Pick from the list',
    error: 'Choose one of the values in the drop-down list.',
  });
  const date = {
    type: 'date' as const, operator: 'greaterThan' as const, allowBlank: true, formulae: [new Date(Date.UTC(1990, 0, 1))],
    showErrorMessage: true, errorTitle: 'Date', error: 'Enter a date, such as 31/12/2026.',
  };
  const rules: Record<string, object> = {
    C: pick(listRange.A, false), // type: another one becomes "Others: …"
    D: date,
    E: date,
    F: pick(listRange.B, true),
    G: pick(listRange.C, true),
  };
  for (const [col, rule] of Object.entries(rules)) {
    for (let row = 2; row <= LAST_ROW; row++) ws.getCell(`${col}${row}`).dataValidation = rule as never;
  }
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}
