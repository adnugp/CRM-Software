/**
 * Remembers the page a signed-out person tried to open (for example a tender
 * link from an email), so sign-in can take them there instead of home.
 */
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const KEY = 'returnTo';

/** Only same-site paths worth returning to: not the home or login page. */
const usable = (path: string) =>
  path.startsWith('/') && !path.startsWith('//') && path !== '/' && !path.startsWith('/login');

export function rememberReturnPath(store: Store, path: string): void {
  if (usable(path)) store.setItem(KEY, path);
}

/** The remembered page (once), or "/" when there is none. */
export function takeReturnPath(store: Store): string {
  const path = store.getItem(KEY) ?? '';
  store.removeItem(KEY);
  return usable(path) ? path : '/';
}
