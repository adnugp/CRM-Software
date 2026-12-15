// The Partners list: service/license filters and sorting.
// The date range filter is shared with Tenders (inDateRange in tender-list.ts).

import { sortBy, type SortDirection } from './tender-list.ts';

const itemKey = (item: string) => item.trim().toLowerCase();

/**
 * Every service (or license) in use, once each ignoring capitals and spaces,
 * A to Z. A capitalised spelling is shown when the list has one.
 */
export function itemOptions(partners: Array<{ services?: string[]; licenses?: string[] }>, field: 'services' | 'licenses'): string[] {
  const seen = new Map<string, string>();
  for (const partner of partners) {
    for (const item of partner[field] ?? []) {
      const key = itemKey(item);
      if (!key) continue;
      const kept = seen.get(key);
      // Prefer a spelling with capitals ("CCTV") over an all-lowercase one ("cctv").
      if (kept === undefined || (kept === kept.toLowerCase() && item.trim() !== item.trim().toLowerCase())) {
        seen.set(key, item.trim());
      }
    }
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
}

/** Whether a list of services (or licenses) holds this one, ignoring capitals and spaces. */
export function hasItem(items: string[] | undefined, wanted: string): boolean {
  const key = itemKey(wanted);
  return (items ?? []).some(item => itemKey(item) === key);
}

export type PartnerSortKey = 'name' | 'company' | 'since' | 'status' | 'services';

export const PARTNER_SORT_LABELS: Record<PartnerSortKey, string> = {
  name: 'Name',
  company: 'Company',
  since: 'Partner since',
  status: 'Status',
  services: 'Number of services',
};

type Sortable = { name: string; company?: string; status: string; since?: string; services?: string[] };

const STATUS_RANK: Record<string, number> = { active: 0, inactive: 1 };

function sortValue(partner: Sortable, key: PartnerSortKey): string | number | null {
  switch (key) {
    case 'name': return partner.name?.trim() || null;
    case 'company': return partner.company?.trim() || null;
    case 'since': return (partner.since ?? '').slice(0, 10) || null;
    case 'status': return Object.prototype.hasOwnProperty.call(STATUS_RANK, partner.status) ? STATUS_RANK[partner.status] : null;
    case 'services': return partner.services?.length ?? 0;
  }
}

/**
 * A sorted copy. Ascending is A→Z, earliest date first, Active before
 * Inactive, fewest services first. Blanks go last both ways; ties keep their order.
 */
export function sortPartners<T extends Sortable>(list: T[], key: PartnerSortKey, direction: SortDirection): T[] {
  return sortBy(list, partner => sortValue(partner, key), direction);
}
