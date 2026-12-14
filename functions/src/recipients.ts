import type { Firestore } from 'firebase-admin/firestore';
import { canEmail, isDocId } from './mail-logic.js';

export type Recipient = { name: string; email: string };

/**
 * The name and email for a tender assignee in this workspace, or null when
 * they should not be emailed: a login that was removed or now belongs to
 * another company, an inactive hand-added employee, or no email address.
 */
export async function recipient(db: Firestore, ws: string, personId: string): Promise<Recipient | null> {
  if (!isDocId(ws) || !isDocId(personId)) return null;
  const [employeeSnap, userSnap] = await Promise.all([
    db.doc(`workspaces/${ws}/employees/${personId}`).get(),
    db.doc(`users/${personId}`).get(),
  ]);
  const employee = employeeSnap.exists ? employeeSnap.data() : undefined;
  const user = userSnap.exists ? userSnap.data() : undefined;
  if (!canEmail(employee, user, ws)) return null;
  const email = String(employee?.email || user?.email || '').trim();
  if (!email) return null;
  const name = String(user?.name || employee?.name || '').trim();
  return { name: name || email, email };
}
