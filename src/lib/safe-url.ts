/**
 * A stored file link that is safe to put in a link or open: web links
 * (https, or http for the local test setup) and stored file data for documents
 * and images. Anything else, such as a script link, gives null.
 */
export function safeFileUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = value.trim();
  if (/^data:(application|image)\//i.test(text)) return text;
  try {
    const url = new URL(text);
    return url.protocol === 'https:' || url.protocol === 'http:' ? text : null;
  } catch {
    return null;
  }
}
