// Reading a partner sheet (Partners → Bulk upload): which columns mean what,
// how Services and Licenses lists are written, and which rows can be saved.
// rows[i] is sheet row i + 1. Cell helpers are shared with the tender register.

import { headerKey, lookup, nameKey, text, type Cell } from './tender-register.ts';

/** The template's columns, in order. */
export const PARTNER_COLUMNS = ['Name', 'Company', 'Email', 'Phone Number', 'Services', 'Licenses'];

/** The template's example row has this name; uploads skip it. */
export const EXAMPLE_PARTNER = 'Example partner';

/** Longest values the partner form accepts; uploads check the same. */
export const PARTNER_LIMITS = { name: 100, company: 100, email: 255, phone: 30, item: 100, items: 50 } as const;

export type ImportedPartner = {
  name: string; company: string; email: string; phone: string;
  services: string[]; licenses: string[];
};

export type PartnerSheetResult = {
  error?: string;
  ready: { row: number; partner: ImportedPartner }[];
  /** Not saved because the partner exists: "Already in the CRM" or "Same as row N". */
  skipped: { row: number; name: string; reason: string }[];
  problems: { row: number; name: string; problems: string[] }[];
};

type Field = keyof ImportedPartner;

const COLUMN_FIELDS: Record<string, Field> = {
  name: 'name', contactname: 'name', partnername: 'name', contactperson: 'name',
  company: 'company', companyname: 'company', organization: 'company', organisation: 'company',
  email: 'email', emailaddress: 'email', emailid: 'email', mail: 'email',
  phone: 'phone', phonenumber: 'phone', phoneno: 'phone', mobile: 'phone', mobilenumber: 'phone',
  contactnumber: 'phone', telephone: 'phone', tel: 'phone',
  services: 'services', service: 'services',
  licenses: 'licenses', license: 'licenses', licences: 'licenses', licence: 'licenses',
};

const HEADER_SEARCH_ROWS = 10;
const MAX_ROWS = 2000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NONE = /^(n\.?\s*\/?\s*a\.?|none|nil|not applicable|-+)$/i;

/**
 * A Services or Licenses cell as a list: entries separated by commas,
 * semicolons or new lines. "NA", "N/A", "None" or "-" mean none; repeats
 * (ignoring case) are dropped.
 */
export function parseList(cell: Cell): string[] {
  const seen = new Set<string>();
  const items: string[] = [];
  for (const part of text(cell).split(/[,;\r\n]+/)) {
    const item = part.trim().replace(/\s+/g, ' ');
    if (!item || NONE.test(item) || seen.has(item.toLowerCase())) continue;
    seen.add(item.toLowerCase());
    items.push(item);
  }
  return items;
}

/** A list as the form shows it: "CCTV, BMS". */
export function listText(items: string[] | undefined): string {
  return (items ?? []).join(', ');
}

const emailKey = (email: string) => email.trim().toLowerCase();
const nameCompanyKey = (name: string, company: string) => `${nameKey(name)}|${nameKey(company)}`;

/**
 * Turn a sheet into partners to save, rows to skip (already in the CRM or
 * repeated: same email, or same name and company when there is no email) and
 * rows with problems.
 */
export function readPartnerSheet(
  rows: Cell[][],
  ctx: { existing: { name: string; company?: string; email?: string }[] },
): PartnerSheetResult {
  const result: PartnerSheetResult = { ready: [], skipped: [], problems: [] };

  const headerIndex = rows.slice(0, HEADER_SEARCH_ROWS).findIndex(row => {
    const fields = (row ?? []).map(cell => lookup(COLUMN_FIELDS, headerKey(cell)));
    return fields.includes('name') && fields.includes('company');
  });
  if (headerIndex < 0) {
    return { ...result, error: 'Could not find the column names. The sheet needs "Name" and "Company" columns in its first 10 rows.' };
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
    return { ...result, error: `This sheet has more than ${MAX_ROWS.toLocaleString('en-US')} partners. Split it into smaller files.` };
  }

  // Key → 0 for a partner already in the CRM, or the sheet row it was first seen on.
  const seenEmails = new Map<string, number>(
    ctx.existing.map(p => [emailKey(p.email ?? ''), 0] as const).filter(([key]) => key),
  );
  const seenNames = new Map<string, number>(ctx.existing.map(p => [nameCompanyKey(p.name ?? '', p.company ?? ''), 0] as const));

  for (const { row, cells } of dataRows) {
    const raw = (field: Field): Cell => {
      const index = columns.get(field);
      return index === undefined ? undefined : cells[index];
    };
    const name = text(raw('name'));
    if (name.toLowerCase() === EXAMPLE_PARTNER.toLowerCase()) continue;
    const company = text(raw('company'));
    const email = emailKey(text(raw('email')));
    const phone = text(raw('phone'));

    const key = email ? { map: seenEmails, value: email } : { map: seenNames, value: nameCompanyKey(name, company) };
    const firstSeen = key.map.get(key.value);
    if (firstSeen !== undefined) {
      result.skipped.push({ row, name, reason: firstSeen === 0 ? 'Already in the CRM' : `Same as row ${firstSeen}` });
      continue;
    }

    const problems: string[] = [];
    if (!name) problems.push('Name is missing');
    else if (name.length > PARTNER_LIMITS.name) problems.push(`Name is longer than ${PARTNER_LIMITS.name} characters`);
    if (!company) problems.push('Company is missing');
    else if (company.length > PARTNER_LIMITS.company) problems.push(`Company is longer than ${PARTNER_LIMITS.company} characters`);
    if (email.length > PARTNER_LIMITS.email) problems.push(`Email is longer than ${PARTNER_LIMITS.email} characters`);
    else if (email && !EMAIL.test(email)) problems.push(`"${text(raw('email'))}" is not an email address`);
    if (phone.length > PARTNER_LIMITS.phone) problems.push(`Phone is longer than ${PARTNER_LIMITS.phone} characters`);

    const services = parseList(raw('services'));
    const licenses = parseList(raw('licenses'));
    for (const [items, one, many] of [[services, 'service', 'services'], [licenses, 'license', 'licenses']] as const) {
      if (items.some(item => item.length > PARTNER_LIMITS.item)) problems.push(`A ${one} is longer than ${PARTNER_LIMITS.item} characters`);
      if (items.length > PARTNER_LIMITS.items) problems.push(`More than ${PARTNER_LIMITS.items} ${many}`);
    }

    if (problems.length) {
      result.problems.push({ row, name, problems });
      continue;
    }
    result.ready.push({ row, partner: { name, company, email, phone, services, licenses } });
    // Only rows that will be saved count as "first seen", so a later good
    // copy of a row with problems is not skipped.
    key.map.set(key.value, row);
  }
  return result;
}
