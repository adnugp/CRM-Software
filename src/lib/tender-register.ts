// The tender register: labels, date maths, and reading register rows from a
// spreadsheet (see docs/superpowers/specs/2026-12-14-tender-register-and-excel-upload-design.md).
// No imports, so the unit tests load it directly.

export type TenderStatus = 'running' | 'submitted' | 'to-be-evaluated' | 'winner' | 'awarded' | 'cancelled';

export const STATUS_LABELS: Record<TenderStatus, string> = {
  running: 'Running',
  submitted: 'Submitted',
  'to-be-evaluated': 'To be evaluated',
  winner: 'Winner',
  awarded: 'Awarded',
  cancelled: 'Cancelled',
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

/** Today's date on this device, as YYYY-MM-DD. */
export function todayIso(): string {
  const now = new Date();
  return isoOf(now.getFullYear(), now.getMonth() + 1, now.getDate());
}
