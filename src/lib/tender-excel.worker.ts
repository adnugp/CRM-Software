/**
 * Reads an uploaded .xlsx in the background, so a large or heavily styled
 * file can't freeze the page. Started by TenderUploadDialog.
 */
import { readSheetRows } from './tender-excel';

self.onmessage = async (event: MessageEvent<ArrayBuffer>) => {
  try {
    self.postMessage({ rows: await readSheetRows(event.data) });
  } catch (err) {
    self.postMessage({ error: err instanceof Error ? err.message : String(err) });
  }
};
