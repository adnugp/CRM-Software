// Runs the daily tender reminders once against the LOCAL emulators, as if it
// were 09:00 Dubai time on the given date. Emails go to the devMailbox
// collection, never to real inboxes.
// Usage: npm run emulators (other terminal), then
//        npm --prefix functions run build && node scripts/run-reminders-local.mjs 2026-12-14
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const date = process.argv[2];
if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) {
  console.error('Give a date: node scripts/run-reminders-local.mjs YYYY-MM-DD');
  process.exit(1);
}

process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8085';
process.env.FUNCTIONS_EMULATOR = 'true'; // devMailbox, not SMTP

const functionsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'functions');
const require = createRequire(path.join(functionsDir, 'package.json'));
const load = (id) => import(pathToFileURL(require.resolve(id)).href);

const { initializeApp } = await load('firebase-admin/app');
const { getFirestore } = await load('firebase-admin/firestore');
const { runReminders } = await import(pathToFileURL(path.join(functionsDir, 'lib', 'reminders.js')).href);

initializeApp({ projectId: 'demo-crm' });
const counts = await runReminders(getFirestore(), new Date(`${date}T05:00:00Z`));
console.log(`Reminders for ${date}:`, counts);
