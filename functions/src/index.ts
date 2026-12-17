/**
 * Emails: tender assignment, bulk-upload summary, closing reminders and invites.
 * Design: docs/superpowers/specs/2026-12-14-tender-emails-design.md
 */
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { logger, setGlobalOptions } from 'firebase-functions/v2';
import { onDocumentCreated, onDocumentDeleted, onDocumentWritten } from 'firebase-functions/v2/firestore';
import { getAuth } from 'firebase-admin/auth';
import { getStorage } from 'firebase-admin/storage';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { assignedMail, inviteMail, isDocId, todayInDubai, newAssignees, sendOnce, sendToEach, uploadSummaryMail, type TenderData } from './mail-logic.js';
import { SECRETS, appUrl, claim, deliverer, release, senderName } from './delivery.js';
import { recipient } from './recipients.js';
import { runReminders, sweepMailRequests } from './reminders.js';
import { notHeldElsewhere, removedFiles } from './storage-cleanup.js';

initializeApp();
// Same location as the Firestore database.
setGlobalOptions({ region: 'me-central1' });
const db = getFirestore();

/** Assignment email when someone is newly given a tender. */
export const onTenderWritten = onDocumentWritten(
  { document: 'workspaces/{ws}/tenders/{tenderId}', retry: true, timeoutSeconds: 120, secrets: SECRETS },
  async (event) => {
    const before = event.data?.before.exists ? (event.data.before.data() as TenderData) : null;
    const after = event.data?.after.exists ? (event.data.after.data() as TenderData) : null;
    const people = newAssignees(before, after);
    if (!after || !people.length) return;
    const { ws, tenderId } = event.params;
    const from = await senderName(db, ws);
    const deliver = deliverer(db);
    await sendToEach(people, async (personId) => {
      const person = await recipient(db, ws, personId);
      if (!person) {
        logger.info('No email for tender assignee', { ws, tenderId, personId });
        return;
      }
      await sendOnce(
        claim(db),
        () => deliver(person.email, from, assignedMail({ ...after, id: tenderId }, person.name, appUrl())),
        `${ws}_${tenderId}_assigned_${personId}_${event.id}`,
        release(db),
      );
    });
  },
);

/** One "tenders assigned to you" email per person for a bulk upload. */
export const onMailRequestCreated = onDocumentCreated(
  { document: 'workspaces/{ws}/mailRequests/{requestId}', retry: true, timeoutSeconds: 300, secrets: SECRETS },
  async (event) => {
    const request = event.data?.data();
    if (!request || request.kind !== 'upload-summary' || !Array.isArray(request.tenderIds)) return;
    const { ws, requestId } = event.params;
    // Only plain ids: a malformed one would break the path and retry for days.
    const ids = [...new Set((request.tenderIds as unknown[]).filter(isDocId))].slice(0, 2000);
    const snaps = await Promise.all(ids.map(id => db.doc(`workspaces/${ws}/tenders/${id}`).get()));
    const byPerson = new Map<string, (TenderData & { id: string })[]>();
    for (const snap of snaps) {
      if (!snap.exists) continue;
      const tender = { ...(snap.data() as TenderData), id: snap.id };
      for (const personId of new Set([tender.assignedTo, tender.assignedTo2].filter(isDocId))) {
        byPerson.set(personId, [...(byPerson.get(personId) ?? []), tender]);
      }
    }
    const from = await senderName(db, ws);
    const deliver = deliverer(db);
    await sendToEach([...byPerson], async ([personId, tenders]) => {
      const person = await recipient(db, ws, personId);
      if (!person) {
        logger.info('No email for tender assignee', { ws, requestId, personId });
        return;
      }
      await sendOnce(
        claim(db),
        () => deliver(person.email, from, uploadSummaryMail(tenders, person.name, appUrl())),
        `${ws}_upload_${requestId}_${personId}`,
        release(db),
      );
    });
    // Every summary has gone out (sendToEach throws if any failed, so a retry
    // keeps the request): the request has done its job.
    await event.data?.ref.delete();
  },
);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** At most this many invite emails per company per day (Dubai date). */
const INVITE_EMAILS_PER_DAY = 30;

/** Counts one invite email for the company today; false once the day's limit is reached. */
async function takeInviteQuota(ws: string): Promise<boolean> {
  const ref = db.doc(`mailQuota/${ws}_invites_${todayInDubai(new Date())}`);
  return db.runTransaction(async (tx) => {
    const used = Number((await tx.get(ref)).get('count') ?? 0);
    if (used >= INVITE_EMAILS_PER_DAY) return false;
    tx.set(ref, { count: used + 1 }, { merge: true });
    return true;
  });
}

/** Emails the invite link to the person invited (Settings or the Employees page). */
export const onInviteCreated = onDocumentCreated(
  { document: 'invites/{token}', retry: true, timeoutSeconds: 60, secrets: SECRETS },
  async (event) => {
    const invite = event.data?.data();
    const { token } = event.params;
    if (!invite || invite.status !== 'pending') return;
    const email = typeof invite.email === 'string' ? invite.email.trim() : '';
    if (!isDocId(token) || !EMAIL.test(email)) {
      logger.info('Invite not emailed: bad token or address', { token });
      return;
    }
    const expiresAt: Date | undefined = invite.expiresAt?.toDate?.();
    if (expiresAt && expiresAt.getTime() < Date.now()) return;
    if (!isDocId(invite.workspaceId)) return;
    const ws: string = invite.workspaceId;
    // The company name comes from the company record, not from the invite.
    const workspaceName = String((await db.doc(`workspaces/${ws}`).get()).get('name') || '');
    if (!(await takeInviteQuota(ws))) {
      logger.warn('Invite not emailed: daily limit reached', { ws, token });
      return;
    }
    const from = await senderName(db, ws);
    const deliver = deliverer(db);
    await sendOnce(
      claim(db),
      () => deliver(email, from, inviteMail({
        id: token,
        email,
        name: invite.name,
        role: invite.role,
        workspaceName,
        expiresAt,
      }, appUrl())),
      `invite_${token}`,
      release(db),
    );
  },
);

/**
 * Closing reminders, every morning at 08:00 Dubai time. A run that fails or
 * times out is retried; reminders already sent are skipped by their mailLog
 * claims, so nobody gets one twice.
 */
export const dailyTenderReminders = onSchedule(
  { schedule: '0 8 * * *', timeZone: 'Asia/Dubai', timeoutSeconds: 540, retryCount: 2, secrets: SECRETS },
  async () => {
    const counts = await runReminders(db, new Date());
    logger.info('Tender reminders', counts);
    // Housekeeping; a failure here must not stop or retry the reminders.
    try {
      logger.info('Old upload-summary requests deleted', { count: await sweepMailRequests(db, new Date()) });
    } catch (error) {
      logger.warn('Could not delete old upload-summary requests', { error: String(error) });
    }
    if (counts.failed) throw new Error(`${counts.failed} tender reminders failed`);
  },
);

/**
 * Removing someone in Settings deletes their profile; this deletes their
 * login too, so it can't be used again (and the email is free to be invited
 * or to sign up afresh). Profiles are deleted nowhere else.
 */
export const onUserProfileDeleted = onDocumentDeleted(
  { document: 'users/{uid}', retry: true, timeoutSeconds: 60 },
  async (event) => {
    const { uid } = event.params;
    try {
      await getAuth().deleteUser(uid);
      logger.info('Login deleted for removed user', { uid });
    } catch (err) {
      if ((err as { code?: string }).code === 'auth/user-not-found') return;
      throw err;
    }
  },
);

/**
 * A record that stops holding an uploaded file (document removed, or the
 * record deleted) deletes that file from Storage, so its old link stops working.
 */
const FILE_COLLECTIONS = ['projects', 'tenders', 'files'] as const;
const filesCleanup = (collection: typeof FILE_COLLECTIONS[number]) => onDocumentWritten(
  { document: `workspaces/{ws}/${collection}/{id}`, retry: true, timeoutSeconds: 120 },
  async (event) => {
    const { ws, id } = event.params;
    const removed = removedFiles(event.data?.before.data(), event.data?.after.data(), ws);
    if (!removed.length) return;
    // Safety check: never delete a file that another record still holds.
    const others: unknown[] = [];
    for (const name of FILE_COLLECTIONS) {
      const snap = await db.collection(`workspaces/${ws}/${name}`).get();
      for (const doc of snap.docs) if (!(name === collection && doc.id === id)) others.push(doc.data());
    }
    const paths = notHeldElsewhere(removed, others, ws);
    if (!paths.length) return;
    const bucket = getStorage().bucket();
    await Promise.all(paths.map(path => bucket.file(path).delete({ ignoreNotFound: true })));
    logger.info('Removed files deleted from Storage', { ws, collection, count: paths.length });
  },
);

export const onProjectFilesChanged = filesCleanup('projects');
export const onTenderFilesChanged = filesCleanup('tenders');
export const onFileRecordChanged = filesCleanup('files');
