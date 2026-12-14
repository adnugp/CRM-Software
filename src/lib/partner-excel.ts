// The downloadable partner template (Partners → Bulk upload). Uploaded sheets
// are read with readSheetRows (tender-excel.ts) and checked by partner-register.ts.

import { loadExcel } from './tender-excel.ts';
import { EXAMPLE_PARTNER, PARTNER_COLUMNS } from './partner-register.ts';

const WIDTHS: Record<string, number> = { Name: 26, Company: 30, Email: 30, 'Phone Number': 18, Services: 45, Licenses: 45 };

/** A "Partners" sheet with the columns, a note on lists, and one example row. */
export async function buildPartnerTemplate(): Promise<ArrayBuffer> {
  const ExcelJS = await loadExcel();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ProjectDesk';
  const ws = wb.addWorksheet('Partners', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = PARTNER_COLUMNS.map(header => ({ header, width: WIDTHS[header] ?? 20 }));
  ws.getRow(1).font = { bold: true };
  // Keep phone numbers as typed (a leading + or 0 would be lost as a number).
  ws.getColumn('D').numFmt = '@';

  const example = ws.addRow([
    EXAMPLE_PARTNER, 'Example Contracting LLC', 'name@example.com', '+971 50 000 0000',
    'CCTV, Access control, BMS', 'Civil Defence; SIRA',
  ]);
  example.font = { italic: true, color: { argb: 'FF808080' } };
  for (const col of ['E', 'F']) {
    ws.getCell(`${col}1`).note = 'Separate several with commas. Write NA if there are none.';
  }
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}
