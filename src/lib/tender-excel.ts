// Excel files for the tender register: the downloadable template, and reading
// an uploaded sheet into plain rows for readRegister (src/lib/tender-register.ts).
// ExcelJS is large, so it is loaded only when one of these runs (its own chunk).

import {
  EXAMPLE_NAME, PAYMENT_LABELS, PRIORITY_LABELS, STATUS_LABELS, TEMPLATE_COLUMNS, type Cell,
} from './tender-register.ts';

type ExcelModule = typeof import('exceljs');

export async function loadExcel(): Promise<ExcelModule> {
  const mod = await import('exceljs');
  // CommonJS default in Node and in the browser bundle; named exports otherwise.
  return (mod as unknown as { default?: ExcelModule }).default ?? mod;
}

const LAST_ROW = 1000;
const DATE_COLUMNS = ['E', 'F', 'N', 'P'];
const WIDE_COLUMNS = new Set(['Tender Name', 'Notes', 'Buyer Organization (Entity)', 'Contact Person']);

/**
 * The template: a "Tenders" sheet with the register's columns, one example
 * row, and drop-down lists (kept on a hidden "Lists" sheet, so long lists of
 * people still work).
 */
export async function buildTemplate(opts: { people: string[]; platforms: string[] }): Promise<ArrayBuffer> {
  const ExcelJS = await loadExcel();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ProjectDesk';
  const ws = wb.addWorksheet('Tenders', { views: [{ state: 'frozen', ySplit: 1 }] });
  const lists = wb.addWorksheet('Lists', { state: 'hidden' });

  ws.columns = TEMPLATE_COLUMNS.map(header => ({ header, width: WIDE_COLUMNS.has(header) ? 40 : 18 }));
  const head = ws.getRow(1);
  head.font = { bold: true };
  head.alignment = { vertical: 'middle', wrapText: true };
  for (const col of DATE_COLUMNS) ws.getColumn(col).numFmt = 'dd/mm/yyyy';

  const example = ws.addRow([
    '', EXAMPLE_NAME, 'Ministry of Example', opts.platforms[0] ?? '', null, null, '', opts.people[0] ?? '', '',
    STATUS_LABELS.running, '', null, '', null, '', null, 'This row is an example and is skipped when you upload. Replace it with your tenders.',
  ]);
  example.font = { italic: true, color: { argb: 'FF808080' } };

  // One list per column of the hidden sheet; a validation points at its range.
  const listColumns: Record<string, string[]> = {
    A: Object.values(STATUS_LABELS),
    B: Object.values(PAYMENT_LABELS),
    C: Object.values(PRIORITY_LABELS),
    D: ['Yes', 'No'],
    E: opts.platforms,
    F: opts.people,
  };
  const listRange: Record<string, string> = {};
  for (const [col, values] of Object.entries(listColumns)) {
    values.forEach((value, i) => { lists.getCell(`${col}${i + 1}`).value = value; });
    listRange[col] = `Lists!$${col}$1:$${col}$${Math.max(values.length, 1)}`;
  }

  const pick = (range: string, strict = true) => ({
    type: 'list' as const,
    allowBlank: true,
    formulae: [range],
    showErrorMessage: strict,
    errorStyle: 'stop' as const,
    errorTitle: 'Pick from the list',
    error: 'Choose one of the values in the drop-down list.',
  });
  const rules: Record<string, object> = {
    D: pick(listRange.E, false), // platform: typing another one is fine
    G: pick(listRange.B),
    H: pick(listRange.F),
    I: pick(listRange.F),
    J: pick(listRange.A),
    K: pick(listRange.C),
    L: {
      type: 'decimal', operator: 'greaterThanOrEqual', allowBlank: true, formulae: [0],
      showErrorMessage: true, errorTitle: 'Amount', error: 'Enter an amount in AED, or leave it blank.',
    },
    M: pick(listRange.D),
  };
  for (const col of DATE_COLUMNS) {
    rules[col] = {
      type: 'date', operator: 'greaterThan', allowBlank: true, formulae: [new Date(Date.UTC(2000, 0, 1))],
      showErrorMessage: true, errorTitle: 'Date', error: 'Enter a date, such as 31/12/2026.',
    };
  }
  for (const [col, rule] of Object.entries(rules)) {
    for (let row = 2; row <= LAST_ROW; row++) {
      ws.getCell(`${col}${row}`).dataValidation = rule as never;
    }
  }

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}

/** A cell's plain value: formulas give their result, rich text its text, errors nothing. */
function plain(value: unknown): Cell {
  if (value === null || value === undefined) return null;
  if (value instanceof Date || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'object') {
    const v = value as Record<string, unknown>;
    if ('formula' in v || 'sharedFormula' in v) return plain(v.result);
    if (Array.isArray(v.richText)) return (v.richText as { text?: string }[]).map(part => part.text ?? '').join('');
    if ('text' in v) return plain(v.text);
    if ('error' in v) return null;
  }
  return null;
}

/**
 * The rows of the sheet with this name ("Tenders" by default, or the first
 * sheet), from row 1, keeping blank rows so row numbers match the sheet.
 * Cells are by column position. Also used for partner sheets.
 */
export async function readSheetRows(data: ArrayBuffer, sheet = 'tenders'): Promise<Cell[][]> {
  const ExcelJS = await loadExcel();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data);
  const ws = wb.worksheets.find(s => s.name.trim().toLowerCase() === sheet.toLowerCase()) ?? wb.worksheets[0];
  if (!ws) return [];
  const rows: Cell[][] = [];
  for (let r = 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const cells: Cell[] = [];
    for (let c = 1; c <= row.cellCount; c++) cells.push(plain(row.getCell(c).value));
    rows.push(cells);
  }
  return rows;
}
