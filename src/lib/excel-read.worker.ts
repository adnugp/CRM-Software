/**
 * Reads an uploaded .xlsx in the background, so a large or heavily styled
 * file can't freeze the page. Started by readRowsInBackground (read-sheet.ts).
 */
import { readSheetRows } from './tender-excel';

self.onmessage = async (event: MessageEvent<{ data: ArrayBuffer; sheet: string }>) => {
  try {
    self.postMessage({ rows: await readSheetRows(event.data.data, event.data.sheet) });
  } catch (err) {
    self.postMessage({ error: err instanceof Error ? err.message : String(err) });
  }
};
