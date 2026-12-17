import { logger } from 'firebase-functions/v2';
import type { Firestore } from 'firebase-admin/firestore';
import { isDocId, reminderMail, reminderStage, sendOnce, todayInDubai, type TenderData } from './mail-logic.js';
import { appUrl, claim, deliverer, release, senderName } from './delivery.js';
import { recipient } from './recipients.js';

/**
 * Email each assignee of every Running tender that is exactly 7, 3 or 1
 * days from closing (Dubai calendar). Safe to run more than once a day.
 */
export async function runReminders(db: Firestore, now: Date): Promise<{ sent: number; skipped: number; failed: number }> {
  const today = todayInDubai(now);
  const deliver = deliverer(db);
  const counts = { sent: 0, skipped: 0, failed: 0 };
  const workspaces = await db.collection('workspaces').get();
  for (const ws of workspaces.docs) {
    const tenders = await db.collection(`workspaces/${ws.id}/tenders`).where('status', '==', 'running').get();
    let from: string | null = null;
    for (const doc of tenders.docs) {
      const tender = doc.data() as TenderData;
      const stage = reminderStage(tender, today);
      // The closing date goes into the log id, so it must be a plain date.
      if (!stage || !/^\d{4}-\d{2}-\d{2}$/.test(tender.deadline ?? '')) continue;
      from ??= await senderName(db, ws.id);
      const people = [...new Set([tender.assignedTo, tender.assignedTo2].filter(isDocId))];
      for (const personId of people) {
        const person = await recipient(db, ws.id, personId);
        if (!person) {
          logger.info('No email for tender assignee', { ws: ws.id, tender: doc.id, personId });
          continue;
        }
        const logId = `${ws.id}_${doc.id}_remind-${stage}-${tender.deadline}_${personId}`;
        try {
          const result = await sendOnce(
            claim(db),
            () => deliver(person.email, from as string, reminderMail({ ...tender, id: doc.id }, person.name, stage, appUrl())),
            logId,
            release(db),
          );
          counts[result === 'sent' ? 'sent' : 'skipped'] += 1;
        } catch (err) {
          counts.failed += 1;
          logger.error('Tender reminder failed', { logId, err });
        }
      }
    }
  }
  return counts;
}

/** Upload-summary requests older than this are deleted by the daily job. */
const MAIL_REQUEST_DAYS = 7;

/**
 * Deletes leftover upload-summary requests: ones from before requests were
 * deleted after sending, and any whose emails never went out after all
 * retries. Their "send once" records stay, so nothing is resent.
 */
export async function sweepMailRequests(db: Firestore, now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - MAIL_REQUEST_DAYS * 24 * 60 * 60 * 1000);
  let deleted = 0;
  const workspaces = await db.collection('workspaces').get();
  for (const ws of workspaces.docs) {
    const old = await db.collection(`workspaces/${ws.id}/mailRequests`).where('createdAt', '<', cutoff).limit(500).get();
    if (old.empty) continue;
    const batch = db.batch();
    old.docs.forEach(doc => batch.delete(doc.ref));
    await batch.commit();
    deleted += old.size;
  }
  return deleted;
}
