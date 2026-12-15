// Reading a registration sheet (Registrations → Bulk upload): which columns
// mean what, and which rows can be saved. rows[i] is sheet row i + 1.
// Cell and date helpers are shared with the tender register.

import { headerKey, lookup, nameKey, text, toIsoDate, type Cell } from './tender-register.ts';

/** The template's columns, in order. */
export const REGISTRATION_COLUMNS = [
  'Registration Name', 'Company', 'Type', 'Registration Date', 'Expiry Date', 'Status', 'Assigned To',
];

/** The types the form offers (it adds "Others", saved as "Others: …"). */
export const REGISTRATION_TYPES = [
  'Trade License',
  'Company Formation',
  'VAT Registration',
  'ISO 9001',
  'Municipality License',
  'Commercial License',
  'Import/Export License',
];

export const REGISTRATION_STATUS_LABELS = { active: 'Active', pending: 'Pending', expired: 'Expired' } as const;
export type RegistrationStatus = keyof typeof REGISTRATION_STATUS_LABELS;

/** The template's example row has this name; uploads skip it. */
export const EXAMPLE_REGISTRATION = 'Example registration';

/** Longest values the registration form accepts; uploads check the same. */
export const REGISTRATION_LIMITS = { name: 100, company: 100, type: 100 } as const;

export type ImportedRegistration = {
  name: string; company: string; type: string;
  registrationDate: string; expiryDate: string; status: RegistrationStatus;
  assignedTo: string; assignedToName: string;
};

export type RegistrationSheetResult = {
  error?: string;
  ready: { row: number; registration: ImportedRegistration }[];
  /** Not saved because the registration exists: "Already in the CRM" or "Same as row N". */
  skipped: { row: number; name: string; reason: string }[];
  problems: { row: number; name: string; problems: string[] }[];
};

type Field = 'name' | 'company' | 'type' | 'registrationDate' | 'expiryDate' | 'status' | 'assignedTo';

const COLUMN_FIELDS: Record<string, Field> = {
  registrationname: 'name', registration: 'name', name: 'name', licensename: 'name', licencename: 'name',
  company: 'company', companyname: 'company', entity: 'company', organization: 'company', organisation: 'company',
  type: 'type', registrationtype: 'type',
  registrationdate: 'registrationDate', issuedate: 'registrationDate', dateofissue: 'registrationDate',
  issued: 'registrationDate', startdate: 'registrationDate',
  expirydate: 'expiryDate', expiry: 'expiryDate', expirationdate: 'expiryDate',
  expireson: 'expiryDate', validuntil: 'expiryDate', validtill: 'expiryDate', enddate: 'expiryDate',
  status: 'status',
  assignedto: 'assignedTo', assignedperson: 'assignedTo', assignee: 'assignedTo',
};

const STATUS_WORDS: Record<string, RegistrationStatus> = { active: 'active', pending: 'pending', expired: 'expired' };
const TYPE_WORDS: Record<string, string> = Object.fromEntries(REGISTRATION_TYPES.map(t => [nameKey(t), t]));

const HEADER_SEARCH_ROWS = 10;
const MAX_ROWS = 2000;

const nameCompanyKey = (name: string, company: string) => `${nameKey(name)}|${nameKey(company)}`;

/** A typed type as the form saves it: a listed type, "Others", or "Others: …". */
function typeOf(typed: string): string {
  const listed = lookup(TYPE_WORDS, nameKey(typed));
  if (listed) return listed;
  const other = typed.match(/^others?\s*:?\s*(.*)$/i);
  if (other) return other[1] ? `Others: ${other[1]}` : 'Others';
  return `Others: ${typed}`;
}

/**
 * Turn a sheet into registrations to save, rows to skip (already in the CRM
 * or repeated: same name and company) and rows with problems. A blank status
 * is Active, or Expired once the expiry date has passed.
 */
export function readRegistrationSheet(
  rows: Cell[][],
  ctx: { people: { id: string; name: string }[]; existing: { name: string; company?: string }[]; today: string },
): RegistrationSheetResult {
  const result: RegistrationSheetResult = { ready: [], skipped: [], problems: [] };

  const headerIndex = rows.slice(0, HEADER_SEARCH_ROWS).findIndex(row => {
    const fields = (row ?? []).map(cell => lookup(COLUMN_FIELDS, headerKey(cell)));
    return fields.includes('name') && fields.includes('company');
  });
  if (headerIndex < 0) {
    return { ...result, error: 'Could not find the column names. The sheet needs "Registration Name" and "Company" columns in its first 10 rows.' };
  }

  const columns = new Map<Field, number>();
  rows[headerIndex].forEach((cell, index) => {
    const field = lookup(COLUMN_FIELDS, headerKey(cell));
    if (field && !columns.has(field)) columns.set(field, index);
  });

  const dataRows = rows
    .map((row, i) => ({ row: i + 1, cells: row ?? [] }))
    .slice(headerIndex + 1)
    .filter(({ cells }) => cells.some(cell => text(cell) !== ''));
  if (dataRows.length > MAX_ROWS) {
    return { ...result, error: `This sheet has more than ${MAX_ROWS.toLocaleString('en-US')} registrations. Split it into smaller files.` };
  }

  const peopleByName = new Map<string, { id: string; name: string }[]>();
  for (const person of ctx.people) {
    const key = nameKey(person.name);
    peopleByName.set(key, [...(peopleByName.get(key) ?? []), person]);
  }
  // Key → 0 for a registration already in the CRM, or the sheet row it was first seen on.
  const seen = new Map<string, number>(ctx.existing.map(r => [nameCompanyKey(r.name ?? '', r.company ?? ''), 0] as const));

  for (const { row, cells } of dataRows) {
    const raw = (field: Field): Cell => {
      const index = columns.get(field);
      return index === undefined ? undefined : cells[index];
    };
    const value = (field: Field) => text(raw(field));

    const name = value('name');
    if (name.toLowerCase() === EXAMPLE_REGISTRATION.toLowerCase()) continue;
    const company = value('company');
    const key = nameCompanyKey(name, company);
    const firstSeen = seen.get(key);
    if (firstSeen !== undefined) {
      result.skipped.push({ row, name, reason: firstSeen === 0 ? 'Already in the CRM' : `Same as row ${firstSeen}` });
      continue;
    }

    const problems: string[] = [];
    if (!name) problems.push('Registration Name is missing');
    else if (name.length > REGISTRATION_LIMITS.name) problems.push(`Registration Name is longer than ${REGISTRATION_LIMITS.name} characters`);
    if (!company) problems.push('Company is missing');
    else if (company.length > REGISTRATION_LIMITS.company) problems.push(`Company is longer than ${REGISTRATION_LIMITS.company} characters`);
    const typed = value('type');
    if (!typed) problems.push('Type is missing');
    else if (typed.length > REGISTRATION_LIMITS.type) problems.push(`Type is longer than ${REGISTRATION_LIMITS.type} characters`);

    const date = (field: 'registrationDate' | 'expiryDate', label: string): string => {
      const iso = toIsoDate(raw(field));
      if (iso === null) problems.push(`"${value(field)}" is not a date (${label})`);
      else if (!iso) problems.push(`${label} is missing`);
      return iso ?? '';
    };
    const registrationDate = date('registrationDate', 'Registration Date');
    const expiryDate = date('expiryDate', 'Expiry Date');

    const statusTyped = value('status');
    let status: RegistrationStatus | undefined = expiryDate && expiryDate < ctx.today ? 'expired' : 'active';
    if (statusTyped) {
      status = lookup(STATUS_WORDS, statusTyped.toLowerCase().replace(/[^a-z]/g, ''));
      if (!status) problems.push(`Unknown Status "${statusTyped}"`);
    }

    let person: { id: string; name: string } | null = null;
    const personTyped = value('assignedTo');
    if (personTyped && personTyped.toLowerCase() !== 'none') {
      const matches = peopleByName.get(nameKey(personTyped)) ?? [];
      if (matches.length === 1) person = matches[0];
      else problems.push(matches.length
        ? `Two people are called "${personTyped}". Rename one, or mark the old one inactive, on the Employees page`
        : `No one called "${personTyped}" on the Employees page`);
    }

    if (registrationDate && expiryDate && expiryDate < registrationDate) problems.push('Expiry Date is before Registration Date');

    if (problems.length || !status) {
      result.problems.push({ row, name, problems });
      continue;
    }
    result.ready.push({
      row,
      registration: {
        name, company, type: typeOf(typed), registrationDate, expiryDate, status,
        assignedTo: person?.id ?? '', assignedToName: person?.name ?? '',
      },
    });
    // Only rows that will be saved count as "first seen", so a later good
    // copy of a row with problems is not skipped.
    seen.set(key, row);
  }
  return result;
}
