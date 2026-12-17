// The phone app's Home lists: what closes next, what expires next, and how
// far each project has got. Kept apart from the page so it can be tested.

import { daysUntil } from './tender-register.ts';
import { closingUrgency, type ClosingUrgency } from './tender-list.ts';
import { dayOf, expiryUrgency, type ExpiryUrgency } from './registration-list.ts';

export interface Upcoming<T, U> {
  item: T;
  days: number;
  urgency: U;
}

/** Running tenders closing today or later, soonest first. */
export function closingNext<T extends { status: string; deadline?: string }>(
  tenders: T[], today: string, limit = 6,
): Upcoming<T, ClosingUrgency>[] {
  return tenders
    .filter(t => t.status === 'running')
    .map(t => ({ item: t, days: daysUntil(t.deadline, today), urgency: closingUrgency(t.deadline, today) }))
    .filter((r): r is Upcoming<T, ClosingUrgency> => r.days !== null && r.days >= 0)
    .sort((a, b) => a.days - b.days)
    .slice(0, limit);
}

/** Registrations expiring today or later, soonest first. */
export function expiringNext<T extends { expiryDate?: string }>(
  registrations: T[], today: string, limit = 3,
): Upcoming<T, ExpiryUrgency>[] {
  return registrations
    .map(r => ({ item: r, days: daysUntil(dayOf(r.expiryDate), today), urgency: expiryUrgency(r.expiryDate, today) }))
    .filter((r): r is Upcoming<T, ExpiryUrgency> => r.days !== null && r.days >= 0)
    .sort((a, b) => a.days - b.days)
    .slice(0, limit);
}

/** Finished tasks as a percentage (0–100), or null for a project without tasks. */
export function projectProgress(project: { tasks?: { status: string }[] }): number | null {
  const tasks = project.tasks ?? [];
  if (tasks.length === 0) return null;
  return Math.round((tasks.filter(t => t.status === 'completed').length / tasks.length) * 100);
}

export function daysLabel(days: number): string {
  if (days === 0) return 'Today';
  return `${days} day${days === 1 ? '' : 's'}`;
}
