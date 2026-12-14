import type { Cell } from './tender-register';

/**
 * The rows of an uploaded .xlsx (preferring the sheet with this name), read
 * in a background worker so a large file can't freeze the page.
 */
export function readRowsInBackground(data: ArrayBuffer, sheet: string): Promise<Cell[][]> {
  if (typeof Worker === 'undefined') return import('./tender-excel').then(m => m.readSheetRows(data, sheet));
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./excel-read.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<{ rows?: Cell[][]; error?: string }>) => {
      worker.terminate();
      if (event.data.rows) resolve(event.data.rows);
      else reject(new Error(event.data.error ?? 'Could not read the file'));
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || 'Could not read the file'));
    };
    worker.postMessage({ data, sheet }, [data]);
  });
}
