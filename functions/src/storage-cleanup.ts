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

type FileLike = { data?: unknown } | null | undefined;
type RecordLike = {
  documents?: FileLike[];
  documentFile?: FileLike;
  document?: unknown;
  tasks?: { fileAttachment?: FileLike }[];
};

/**
 * The file links a record holds, from its file fields only (documents, the
 * main document, task attachments): a link pasted into any other field is
 * never treated as one of the record's files.
 */
function fileLinks(value: unknown): string[] {
  if (!value || typeof value !== 'object') return [];
  const record = value as RecordLike;
  const files: FileLike[] = [
    ...(Array.isArray(record.documents) ? record.documents : []),
    record.documentFile,
    typeof record.document === 'object' ? (record.document as FileLike) : undefined,
    ...(Array.isArray(record.tasks) ? record.tasks.map(t => t?.fileAttachment) : []),
  ];
  return files.map(f => f?.data).filter((d): d is string => typeof d === 'string');
}

/** Every uploaded file of this company that a record holds in its file fields. */
export function storagePaths(value: unknown, ws: string): Set<string> {
  const found = new Set<string>();
  for (const link of fileLinks(value)) {
    const path = pathFromUrl(link);
    if (path && isOwnUpload(path, ws)) found.add(path);
  }
  return found;
}

/**
 * The paths no other record of the company holds. A file still held
 * elsewhere is never deleted, even if it was copied there.
 */
export function notHeldElsewhere(paths: string[], otherRecords: unknown[], ws: string): string[] {
  const held = new Set<string>();
  for (const record of otherRecords) for (const path of storagePaths(record, ws)) held.add(path);
  return paths.filter(path => !held.has(path));
}

/** Files the record held before this write and no longer holds after it. */
export function removedFiles(before: unknown, after: unknown, ws: string): string[] {
  if (!before) return [];
  const kept = after ? storagePaths(after, ws) : new Set<string>();
  return [...storagePaths(before, ws)].filter(path => !kept.has(path));
}
