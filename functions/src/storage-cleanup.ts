/**
 * Deleted documents leave Storage: when a record stops holding an uploaded
 * file (the document was removed, or the whole record deleted), the file is
 * deleted too, so its old link stops working. Files are never shared between
 * records, so a file a record no longer holds is no longer used.
 */

/** Uploaded files live here (see storage.rules); anything else is left alone. */
const OWN_FOLDERS = ['documents', 'task-attachments'];

/** The Storage path inside a download link ("/o/<encoded path>?..."), or null. */
function pathFromUrl(value: string): string | null {
  const match = /\/v0\/b\/[^/]+\/o\/([^?#]+)/.exec(value);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

/** Whether the path is one of this company's uploads (and nothing sneaky like '..'). */
function isOwnUpload(path: string, ws: string): boolean {
  const parts = path.split('/');
  return parts.length === 4 && parts[0] === 'workspaces' && parts[1] === ws
    && OWN_FOLDERS.includes(parts[2]) && !!parts[3] && parts[3] !== '..' && parts[3] !== '.';
}

/** Every uploaded file of this company that a record holds, wherever in the record. */
export function storagePaths(value: unknown, ws: string, found: Set<string> = new Set()): Set<string> {
  if (typeof value === 'string') {
    const path = pathFromUrl(value);
    if (path && isOwnUpload(path, ws)) found.add(path);
  } else if (Array.isArray(value)) {
    for (const item of value) storagePaths(item, ws, found);
  } else if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    // Plain objects only: references and timestamps are never file links.
    for (const item of Object.values(value)) storagePaths(item, ws, found);
  }
  return found;
}

/** Files the record held before this write and no longer holds after it. */
export function removedFiles(before: unknown, after: unknown, ws: string): string[] {
  if (!before) return [];
  const kept = after ? storagePaths(after, ws) : new Set<string>();
  return [...storagePaths(before, ws)].filter(path => !kept.has(path));
}
