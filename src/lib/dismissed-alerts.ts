// Alerts in the bell that a person has dismissed. They are remembered in this
// browser, per person, so they stay gone when moving between pages or after
// a reload. The key includes the alert's date, so if the date changes (a new
// deadline, a later expiry) the alert comes back.

type KeyStore = Pick<Storage, 'getItem' | 'setItem'>;

const MAX_KEPT = 500;
const storageKey = (userId: string) => `dismissedAlerts:${userId}`;

const dayOf = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** The key an alert is remembered by: its id and the date it is about. */
export const alertKey = (id: string, date: Date): string =>
  `${id}@${Number.isNaN(date.getTime()) ? 'none' : dayOf(date)}`;

export function loadDismissed(store: KeyStore | null | undefined, userId: string): Set<string> {
  if (!store) return new Set();
  try {
    const saved = JSON.parse(store.getItem(storageKey(userId)) || '[]');
    return new Set(Array.isArray(saved) ? saved.filter((k): k is string => typeof k === 'string') : []);
  } catch {
    return new Set();
  }
}

/** Saves the newest keys only, so the list never grows without limit. */
export function saveDismissed(store: KeyStore | null | undefined, userId: string, keys: Set<string>): void {
  if (!store) return;
  try {
    store.setItem(storageKey(userId), JSON.stringify([...keys].slice(-MAX_KEPT)));
  } catch {
    // Storage full or blocked: dismissing still works until the page changes.
  }
}

export type AlertCategory = 'payment' | 'registration' | 'tender' | 'project' | 'subscription';

/** The page an alert is about. */
export function alertLink(category: AlertCategory, recordId: string): string {
  switch (category) {
    case 'tender':
      return `/tenders?tender=${encodeURIComponent(recordId)}`;
    case 'project':
      return `/projects/${encodeURIComponent(recordId)}`;
    case 'registration':
      return '/registrations';
    default:
      return '/payments';
  }
}
