// The tender register: labels, date maths, and reading register rows from a
// spreadsheet (see docs/superpowers/specs/2026-12-14-tender-register-and-excel-upload-design.md).
// No imports, so the unit tests load it directly.

export type TenderStatus = 'running' | 'submitted' | 'to-be-evaluated' | 'winner' | 'awarded' | 'cancelled' | 'closed';

export const STATUS_LABELS: Record<TenderStatus, string> = {
  running: 'Running',
  submitted: 'Submitted',
  'to-be-evaluated': 'To be evaluated',
  winner: 'Winner',
  awarded: 'Awarded',
  cancelled: 'Cancelled',
  closed: 'Closed',
};

export const PAYMENT_LABELS = { paid: 'Paid', unpaid: 'Unpaid' } as const;
export const PRIORITY_LABELS = { high: 'High', medium: 'Medium', low: 'Low' } as const;
export const DEFAULT_PLATFORMS = ['eSupply', 'iSupplier', 'MOF', 'Ajman Tenders'];

const DAY = 86_400_000;
const EXCEL_EPOCH = Date.UTC(1899, 11, 30);

const pad = (n: number) => String(n).padStart(2, '0');
const isoOf = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** A real calendar date as YYYY-MM-DD, or null (e.g. 31 February). */
function validIso(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return isoOf(y, m, d);
}

/**
 * A cell or form value as YYYY-MM-DD: '' when blank, null when it is not a date.
 * Accepts a Date (read in UTC, as Excel files store them), an Excel serial
 * number, "YYYY-MM-DD", or "D/M/YYYY" (day first, as written in the UAE).
 */
export function toIsoDate(value: unknown): string | null {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return isoOf(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 1) return null;
    return toIsoDate(new Date(EXCEL_EPOCH + Math.floor(value) * DAY));
  }
  const text = String(value).trim();
  if (!text) return '';
  let m = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return validIso(+m[1], +m[2], +m[3]);
  m = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return validIso(+m[3], +m[2], +m[1]);
  return null;
}

const utcDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

/** Whole days from today to the date; negative once it has passed; null without a date. */
export function daysUntil(date: string | undefined, today: string): number | null {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return Math.round((utcDay(date) - utcDay(today)) / DAY);
}

export type ClosingAlert = '' | 'Closed' | 'Closes today' | 'Within 7 days' | 'Within 30 days' | 'Upcoming';

/** The register's own Closing Alert rule. */
export function closingAlert(deadline: string | undefined, today: string): ClosingAlert {
  const days = daysUntil(deadline, today);
  if (days === null) return '';
  if (days < 0) return 'Closed';
  if (days === 0) return 'Closes today';
  if (days <= 7) return 'Within 7 days';
  if (days <= 30) return 'Within 30 days';
  return 'Upcoming';
}

/** "in 3 days", "today", "2 days ago", or '' without a date. */
export function daysText(date: string | undefined, today: string): string {
  const days = daysUntil(date, today);
  if (days === null) return '';
  if (days === 0) return 'today';
  if (days > 0) return `in ${days} day${days === 1 ? '' : 's'}`;
  return `${-days} day${days === -1 ? '' : 's'} ago`;
}

/** A stored YYYY-MM-DD date for people to read ("7 Dec 2026"), or "—". */
export function formatTenderDate(date: string | undefined): string {
  if (!date) return '—';
  const parsed = new Date(`${date}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Today's date on this device, as YYYY-MM-DD. */
/**
 * A running tender whose closing date has passed shows as Closed, without
 * anyone editing it. Every other status stays as saved, and moving the closing
 * date later makes it Running again by itself.
 */
export function liveTenderStatus<T extends { status: string; deadline?: string }>(tender: T, today: string): T {
  if (tender.status !== 'running') return tender;
  const days = daysUntil(tender.deadline, today);
  return days !== null && days < 0 ? { ...tender, status: 'closed' } : tender;
}

/**
 * The status to store when a tender is saved. A Closed that only the date rule
 * gave (the tender is stored as Running) stays stored as Running, so moving the
 * closing date later reopens it; Closed chosen for an open tender is kept.
 * `was` is the tender as stored before this edit, when there is one.
 */
export function statusToSave(
  status: string, deadline: string | undefined, today: string,
  was?: { status: string; deadline?: string },
): string {
  if (status !== 'closed') return status;
  if (was?.status === 'running' && liveTenderStatus(was, today).status === 'closed') return 'running';
  const days = daysUntil(deadline, today);
  return days !== null && days < 0 ? 'running' : 'closed';
}

export function todayIso(): string {
  const now = new Date();
  return isoOf(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

// ---------------------------------------------------------------------------
// Reading a register sheet (the upload). rows[i] is sheet row i + 1.

export type Cell = string | number | boolean | Date | null | undefined;

/** The template's columns, in order. The register's three calculated columns are left out. */
export const TEMPLATE_COLUMNS = [
  'Tender Number', 'Tender Name', 'Buyer Organization (Entity)', 'Tender Platform', 'Opening Date',
  'Closing Date', 'Payment Status', 'Assigned Person', 'Assigned Person 2', 'Submission Status',
  'Priority', 'Estimated Value (AED)', 'Bid Bond Required', 'Submission Date', 'Contact Person',
  'Follow-up Date', 'Notes',
];

/** Longest Tender Name and Entity the form accepts; uploads check the same. */
export const TEXT_LIMITS = { name: 300, company: 200 } as const;

/** The template's example row has this name; uploads skip it. */
export const EXAMPLE_NAME = 'Example tender';

export type ImportedTender = {
  rfqCode: string; name: string; company: string; portal: string;
  openingDate: string; deadline: string; paymentStatus: '' | 'paid' | 'unpaid';
  assignedTo: string; assignedToName: string; assignedTo2: string; assignedTo2Name: string;
  status: TenderStatus; priority: '' | 'high' | 'medium' | 'low';
  estimatedValue: number | null; bidBondRequired: boolean | null;
  submissionDate: string; contactPerson: string; followUpDate: string; description: string;
};

export type RegisterResult = {
  error?: string;
  ready: { row: number; tender: ImportedTender }[];
  /** Not saved because the tender exists: "Already in the CRM" or "Same as row N". */
  skipped: { row: number; name: string; reason: string }[];
  problems: { row: number; name: string; problems: string[] }[];
  /** Ready tenders marked Awarded: each also creates a project when saved. */
  awarded: number;
};

type Field = keyof Omit<ImportedTender, 'assignedToName' | 'assignedTo2Name'>;

const COLUMN_FIELDS: Record<string, Field> = {
  tendernumber: 'rfqCode', rfqrfpcode: 'rfqCode',
  tendername: 'name',
  buyerorganization: 'company', entity: 'company',
  tenderplatform: 'portal', platform: 'portal', portal: 'portal',
  openingdate: 'openingDate',
  closingdate: 'deadline', deadline: 'deadline',
  paymentstatus: 'paymentStatus',
  assignedperson: 'assignedTo',
  assignedperson2: 'assignedTo2',
  submissionstatus: 'status', status: 'status',
  priority: 'priority',
  estimatedvalue: 'estimatedValue',
  bidbondrequired: 'bidBondRequired',
  submissiondate: 'submissionDate',
  contactperson: 'contactPerson',
  followupdate: 'followUpDate',
  notes: 'description',
};

/** How each checked column is named in problem messages. */
const COLUMN_LABELS: Partial<Record<Field, string>> = {
  openingDate: 'Opening Date', deadline: 'Closing Date', submissionDate: 'Submission Date',
  followUpDate: 'Follow-up Date', paymentStatus: 'Payment Status', status: 'Submission Status',
  priority: 'Priority', bidBondRequired: 'Bid Bond Required',
};

const STATUS_WORDS: Record<string, TenderStatus> = {
  '': 'running', draft: 'running', inpreparation: 'running', running: 'running',
  submitted: 'submitted', tobeevaluated: 'to-be-evaluated',
  won: 'winner', winner: 'winner', awarded: 'awarded',
  lost: 'cancelled', cancelled: 'cancelled', canceled: 'cancelled',
  closed: 'closed',
};
const BID_BOND_WORDS: Record<string, boolean> = { yes: true, y: true, true: true, no: false, n: false, false: false };

/** A lookup that ignores built-in object names such as "constructor". */
export function lookup<T>(table: Record<string, T>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;
}

/** Most tenders one upload accepts. */
export const MAX_ROWS = 2000;
const HEADER_SEARCH_ROWS = 10;

/** A column name reduced to letters and digits, ignoring anything in brackets. */
export const headerKey = (cell: Cell) => text(cell).toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]/g, '');
const wordKey = (value: string) => value.toLowerCase().replace(/[^a-z]/g, '');
export const nameKey = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ');

/** A cell as trimmed text (dates as YYYY-MM-DD). */
export function text(cell: Cell): string {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) return toIsoDate(cell) ?? '';
  return String(cell).trim();
}

const numberKey = (rfq: string) => rfq.trim().toLowerCase();
const nameEntityKey = (name: string, company: string) => `${nameKey(name)}|${nameKey(company)}`;

/**
 * Turn a sheet into tenders to save, rows to skip (already in the CRM or
 * repeated) and rows with problems, following the register's columns.
 */
export function readRegister(
  rows: Cell[][],
  ctx: { people: { id: string; name: string }[]; existing: { rfqCode?: string; name: string; company?: string }[] },
): RegisterResult {
  const result: RegisterResult = { ready: [], skipped: [], problems: [], awarded: 0 };

  const headerIndex = rows.slice(0, HEADER_SEARCH_ROWS).findIndex(row => {
    const fields = (row ?? []).map(cell => lookup(COLUMN_FIELDS, headerKey(cell)));
    return fields.includes('rfqCode') && fields.includes('name');
  });
  if (headerIndex < 0) {
    return { ...result, error: 'Could not find the column names. The sheet needs "Tender Number" and "Tender Name" columns in its first 10 rows.' };
  }

  // Column position → field (the first column wins if a header repeats).
  const columns: { index: number; field: Field }[] = [];
  rows[headerIndex].forEach((cell, index) => {
    const field = lookup(COLUMN_FIELDS, headerKey(cell));
    if (field && !columns.some(c => c.field === field)) columns.push({ index, field });
  });

  const dataRows = rows
    .map((row, i) => ({ row: i + 1, cells: row ?? [] }))
    .slice(headerIndex + 1)
    .filter(({ cells }) => cells.some(cell => text(cell) !== ''));
  if (dataRows.length > MAX_ROWS) {
    return { ...result, error: `This sheet has more than ${MAX_ROWS.toLocaleString('en-US')} tenders. Split it into smaller files.` };
  }

  const peopleByName = new Map<string, { id: string; name: string }[]>();
  for (const person of ctx.people) {
    const key = nameKey(person.name);
    peopleByName.set(key, [...(peopleByName.get(key) ?? []), person]);
  }
  // Key → 0 for a tender already in the CRM, or the sheet row it was first seen on.
  const seenNumbers = new Map<string, number>(ctx.existing.map(t => [numberKey(t.rfqCode ?? ''), 0] as const).filter(([key]) => key));
  const seenNames = new Map<string, number>(ctx.existing.map(t => [nameEntityKey(t.name ?? '', t.company ?? ''), 0] as const));

  for (const { row, cells } of dataRows) {
    const raw = (field: Field): Cell => {
      const column = columns.find(c => c.field === field);
      return column ? cells[column.index] : undefined;
    };
    const value = (field: Field) => text(raw(field));

    const name = value('name');
    if (name.toLowerCase() === EXAMPLE_NAME.toLowerCase()) continue;

    const rfqCode = value('rfqCode');
    const company = value('company');
    const numberSeen = numberKey(rfqCode);
    const nameSeen = nameEntityKey(name, company);
    const firstSeen = rfqCode ? seenNumbers.get(numberSeen) : seenNames.get(nameSeen);
    if (firstSeen !== undefined) {
      result.skipped.push({ row, name, reason: firstSeen === 0 ? 'Already in the CRM' : `Same as row ${firstSeen}` });
      continue;
    }

    const problems: string[] = [];
    const findPerson = (typed: string): { id: string; name: string } | null => {
      const matches = peopleByName.get(nameKey(typed)) ?? [];
      if (matches.length === 1) return matches[0];
      problems.push(matches.length
        ? `Two people are called "${typed}". Rename one, or mark the old one inactive, on the Employees page`
        : `No one called "${typed}" on the Employees page`);
      return null;
    };
    const personText = (field: Field) => {
      const typed = value(field);
      return typed.toLowerCase() === 'none' ? '' : typed;
    };

    if (!name) problems.push('Tender Name is missing');
    else if (name.length > TEXT_LIMITS.name) problems.push(`Tender Name is longer than ${TEXT_LIMITS.name} characters`);
    const firstTyped = personText('assignedTo');
    let first: { id: string; name: string } | null = null;
    if (!firstTyped) problems.push('Assigned Person is missing');
    else first = findPerson(firstTyped);

    const tender: ImportedTender = {
      rfqCode, name, company, portal: value('portal'),
      openingDate: '', deadline: '', paymentStatus: '',
      assignedTo: first?.id ?? '', assignedToName: first?.name ?? '', assignedTo2: '', assignedTo2Name: '',
      status: 'running', priority: '', estimatedValue: null, bidBondRequired: null,
      submissionDate: '', contactPerson: value('contactPerson'), followUpDate: '', description: value('description'),
    };

    // The remaining checks, in the sheet's column order.
    for (const { field } of [...columns].sort((a, b) => a.index - b.index)) {
      const typed = value(field);
      const label = COLUMN_LABELS[field] ?? field;
      switch (field) {
        case 'company':
          if (company.length > TEXT_LIMITS.company) problems.push(`Buyer Organization is longer than ${TEXT_LIMITS.company} characters`);
          break;
        case 'openingDate': case 'deadline': case 'submissionDate': case 'followUpDate': {
          const iso = toIsoDate(raw(field));
          if (iso === null) problems.push(`"${typed}" is not a date (${label})`);
          else tender[field] = iso;
          break;
        }
        case 'paymentStatus': case 'priority': {
          const key = wordKey(typed);
          const allowed: readonly string[] = field === 'paymentStatus' ? Object.keys(PAYMENT_LABELS) : Object.keys(PRIORITY_LABELS);
          if (key && !allowed.includes(key)) problems.push(`Unknown ${label} "${typed}"`);
          else (tender as Record<string, unknown>)[field] = key;
          break;
        }
        case 'status': {
          const status = lookup(STATUS_WORDS, wordKey(typed));
          if (!status) problems.push(`Unknown ${label} "${typed}"`);
          else tender.status = status;
          break;
        }
        case 'bidBondRequired': {
          const cell = raw(field);
          if (typeof cell === 'boolean') tender.bidBondRequired = cell;
          else if (typed) {
            const answer = lookup(BID_BOND_WORDS, typed.toLowerCase());
            if (answer === undefined) problems.push(`Unknown ${label} "${typed}"`);
            else tender.bidBondRequired = answer;
          }
          break;
        }
        case 'estimatedValue': {
          const cell = raw(field);
          const amount = typeof cell === 'number' ? cell : typed ? Number(typed.replace(/[,\s]/g, '')) : null;
          if (amount === null) break;
          if (!Number.isFinite(amount)) problems.push('Estimated Value is not a number');
          else if (amount < 0) problems.push('Estimated Value cannot be negative');
          else tender.estimatedValue = amount;
          break;
        }
        case 'assignedTo2': {
          const typed2 = personText('assignedTo2');
          const second = typed2 ? findPerson(typed2) : null;
          if (second) { tender.assignedTo2 = second.id; tender.assignedTo2Name = second.name; }
          break;
        }
        default:
          break;
      }
    }

    if (problems.length) {
      result.problems.push({ row, name, problems });
    } else {
      result.ready.push({ row, tender });
      // Only rows that will be saved count as "first seen", so a later good
      // copy of a row with problems is not skipped.
      if (rfqCode && !seenNumbers.has(numberSeen)) seenNumbers.set(numberSeen, row);
      if (!seenNames.has(nameSeen)) seenNames.set(nameSeen, row);
      if (tender.status === 'awarded') result.awarded += 1;
    }
  }
  return result;
}

/**
 * Thrown by addTender when an Awarded tender was saved but its project could
 * not be created. Saving the tender again (Edit → Update) creates the project.
 */
export class ProjectNotCreatedError extends Error {
  tenderName: string;
  tenderId: string;

  constructor(tenderName: string, tenderId = '') {
    super(`"${tenderName}" was saved, but its project could not be created.`);
    this.name = 'ProjectNotCreatedError';
    this.tenderName = tenderName;
    this.tenderId = tenderId;
  }
}

/**
 * Save uploaded tenders one at a time. The list shows newest first, so they
 * are saved bottom-up to keep the sheet's order. A tender whose project
 * failed still counts as saved; any other error stops the upload.
 */
export async function saveImported<T extends { name: string }>(
  items: T[],
  add: (item: T) => Promise<unknown>,
  onSaved?: (saved: number) => void,
): Promise<{ saved: number; ids: string[]; noProject: string[]; error?: string }> {
  let saved = 0;
  const ids: string[] = [];
  const noProject: string[] = [];
  for (const item of [...items].reverse()) {
    try {
      const id = await add(item);
      if (typeof id === 'string') ids.push(id);
    } catch (err) {
      if (err instanceof ProjectNotCreatedError && err.tenderId) ids.push(err.tenderId);
      if (!(err instanceof ProjectNotCreatedError)) {
        return { saved, ids, noProject, error: err instanceof Error ? err.message : 'Something went wrong.' };
      }
      noProject.push(item.name);
    }
    saved += 1;
    onSaved?.(saved);
  }
  return { saved, ids, noProject };
}
