// The Tenders list: closing-date colours, the date range filter and sorting.

import { STATUS_LABELS, daysUntil } from './tender-register.ts';

/** How soon a tender closes, for the Closing Date colour and the Closing filter. */
export type ClosingUrgency = '' | 'soon' | 'week' | 'later' | 'closed';

export const URGENCY_LABELS: Record<Exclude<ClosingUrgency, ''>, string> = {
  soon: 'Closes within 3 days',
  week: 'Closes in 4–7 days',
  later: 'Closes after 7 days',
  closed: 'Closed',
};

/** Red: today to 3 days. Amber: 4 to 7 days. Green: later. Grey: closed. '' without a date. */
export function closingUrgency(deadline: string | undefined, today: string): ClosingUrgency {
  const days = daysUntil(deadline, today);
  if (days === null) return '';
  if (days < 0) return 'closed';
  if (days <= 3) return 'soon';
  if (days <= 7) return 'week';
  return 'later';
}

/**
 * Whether a YYYY-MM-DD date is within from..to (both included). Either end
 * may be ''. With no range everything matches; with one, a missing date does not.
 */
export function inDateRange(date: string | undefined, from: string, to: string): boolean {
  if (!from && !to) return true;
  if (!date) return false;
  if (from && date < from) return false;
  if (to && date > to) return false;
  return true;
}

export type TenderSortKey = 'deadline' | 'openingDate' | 'name' | 'company' | 'priority' | 'status';
export type SortDirection = 'asc' | 'desc';
/** A list's chosen sort; null means its default order. */
export type SortState<K extends string> = { key: K; direction: SortDirection } | null;

/** The next sort after a header click: ascending, then descending, then the default order. */
export function nextSort<K extends string>(current: SortState<K>, key: K): SortState<K> {
  if (current?.key !== key) return { key, direction: 'asc' };
  return current.direction === 'asc' ? { key, direction: 'desc' } : null;
}

type Sortable = {
  name: string; company?: string; status: string;
  deadline?: string; openingDate?: string; priority?: string;
};

const PRIORITY_RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };
const STATUS_RANK: Record<string, number> = Object.fromEntries(Object.keys(STATUS_LABELS).map((s, i) => [s, i]));

/** The value a tender sorts by, or null when it has none (those always go last). */
function sortValue(tender: Sortable, key: TenderSortKey): string | number | null {
  switch (key) {
    case 'deadline': return tender.deadline || null;
    case 'openingDate': return tender.openingDate || null;
    case 'name': return tender.name?.trim() || null;
    case 'company': return tender.company?.trim() || null;
    case 'priority': return Object.prototype.hasOwnProperty.call(PRIORITY_RANK, tender.priority ?? '') ? PRIORITY_RANK[tender.priority!] : null;
    case 'status': return Object.prototype.hasOwnProperty.call(STATUS_RANK, tender.status) ? STATUS_RANK[tender.status] : null;
  }
}

/**
 * A sorted copy by the value `valueOf` gives: dates and text ascending
 * (text A→Z ignoring capitals, numbers in order). Items without a value
 * (null) go last in both directions; ties keep their order.
 */
export function sortBy<T>(list: T[], valueOf: (item: T) => string | number | null, direction: SortDirection): T[] {
  const sign = direction === 'asc' ? 1 : -1;
  return list
    .map((item, index) => ({ item, index, value: valueOf(item) }))
    .sort((a, b) => {
      if (a.value === null || b.value === null) {
        if (a.value === b.value) return a.index - b.index;
        return a.value === null ? 1 : -1;
      }
      const diff = typeof a.value === 'number' && typeof b.value === 'number'
        ? a.value - b.value
        : String(a.value).localeCompare(String(b.value), undefined, { sensitivity: 'base', numeric: true });
      return diff === 0 ? a.index - b.index : diff * sign;
    })
    .map(entry => entry.item);
}

/**
 * A sorted copy. Ascending is soonest date, A→Z, High→Low priority, and
 * status in the tender's progress order. Tenders without the value go last
 * in both directions; ties keep their order.
 */
export function sortTenders<T extends Sortable>(list: T[], key: TenderSortKey, direction: SortDirection): T[] {
  return sortBy(list, tender => sortValue(tender, key), direction);
}

/**
 * The list's default order: tenders still open, closing soonest first; then
 * closed ones, most recently closed first; then those without a closing date.
 */
export function openFirst<T extends Sortable>(list: T[], today: string): T[] {
  const open = list.filter(t => t.deadline && t.deadline >= today);
  const closed = list.filter(t => t.deadline && t.deadline < today);
  const none = list.filter(t => !t.deadline);
  return [...sortTenders(open, 'deadline', 'asc'), ...sortTenders(closed, 'deadline', 'desc'), ...none];
}
