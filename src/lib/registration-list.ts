// The Registrations list: expiry-date colours, sorting and the default order.
// The date range filter is shared with Tenders (inDateRange in tender-list.ts).

import { daysUntil } from './tender-register.ts';
import { sortBy, type SortDirection } from './tender-list.ts';

/** How soon a registration expires, for the Expiry Date colour and the Expiry filter. */
export type ExpiryUrgency = '' | 'soon' | 'month' | 'later' | 'expired';

export const EXPIRY_LABELS: Record<Exclude<ExpiryUrgency, ''>, string> = {
  soon: 'Expires within 7 days',
  month: 'Expires in 8–30 days',
  later: 'Expires after 30 days',
  expired: 'Expired',
};

/** The YYYY-MM-DD part of a stored date, which may carry a time. */
export function dayOf(date: string | undefined): string {
  return (date ?? '').slice(0, 10);
}

/**
 * The status to show: an Active registration whose expiry date has passed is
 * Expired, without anyone editing it. Pending and Expired stay as saved, and
 * renewing (a later expiry date) makes it Active again by itself.
 */
export function withLiveStatus<T extends { status: string; expiryDate?: string }>(registration: T, today: string): T {
  if (registration.status !== 'active') return registration;
  const days = daysUntil(dayOf(registration.expiryDate), today);
  return days !== null && days < 0 ? { ...registration, status: 'expired' } : registration;
}

/** Red: today to 7 days. Amber: 8 to 30 days. Green: later. Grey: expired. '' without a date. */
export function expiryUrgency(expiryDate: string | undefined, today: string): ExpiryUrgency {
  const days = daysUntil(dayOf(expiryDate), today);
  if (days === null) return '';
  if (days < 0) return 'expired';
  if (days <= 7) return 'soon';
  if (days <= 30) return 'month';
  return 'later';
}

export type RegistrationSortKey = 'name' | 'company' | 'type' | 'registrationDate' | 'expiryDate' | 'status';

type Sortable = {
  name: string; company?: string; type?: string; status: string;
  registrationDate?: string; expiryDate?: string;
};

const STATUS_RANK: Record<string, number> = { active: 0, pending: 1, expired: 2 };

function sortValue(registration: Sortable, key: RegistrationSortKey): string | number | null {
  switch (key) {
    case 'name': return registration.name?.trim() || null;
    case 'company': return registration.company?.trim() || null;
    case 'type': return registration.type?.trim() || null;
    case 'registrationDate': return dayOf(registration.registrationDate) || null;
    case 'expiryDate': return dayOf(registration.expiryDate) || null;
    case 'status': return Object.prototype.hasOwnProperty.call(STATUS_RANK, registration.status) ? STATUS_RANK[registration.status] : null;
  }
}

/**
 * A sorted copy. Ascending is A→Z, earliest date first, and status in
 * Active, Pending, Expired order. Blanks go last both ways; ties keep their order.
 */
export function sortRegistrations<T extends Sortable>(list: T[], key: RegistrationSortKey, direction: SortDirection): T[] {
  return sortBy(list, registration => sortValue(registration, key), direction);
}

/**
 * The list's default order: registrations still valid, expiring soonest
 * first; then expired ones, most recently expired first; then those without
 * an expiry date.
 */
export function validFirst<T extends Sortable>(list: T[], today: string): T[] {
  const valid = list.filter(r => dayOf(r.expiryDate) && dayOf(r.expiryDate) >= today);
  const expired = list.filter(r => dayOf(r.expiryDate) && dayOf(r.expiryDate) < today);
  const none = list.filter(r => !dayOf(r.expiryDate));
  return [
    ...sortRegistrations(valid, 'expiryDate', 'asc'),
    ...sortRegistrations(expired, 'expiryDate', 'desc'),
    ...none,
  ];
}
