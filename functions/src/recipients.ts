import type { Firestore } from 'firebase-admin/firestore';

export type Recipient = { name: string; email: string };

/**
 * The name and email for a tender assignee in this workspace, or null when
 * they should not be emailed: a login that now belongs to another company,
 * an inactive hand-added employee, or nobody with an email address.
 */
export async function recipient(db: Firestore, ws: string, personId: string): Promise<Recipient | null> {
  const [employeeSnap, userSnap] = await Promise.all([
    db.doc(`workspaces/${ws}/employees/${personId}`).get(),
    db.doc(`users/${personId}`).get(),
  ]);
  const employee = employeeSnap.exists ? employeeSnap.data() : undefined;
  const user = userSnap.exists ? userSnap.data() : undefined;
  if (!employee && !user) return null;
  if (user && user.workspaceId !== ws) return null;
  if (employee && employee.status === 'inactive') return null;
  const email = String(employee?.email || user?.email || '').trim();
  if (!email) return null;
  const name = String(user?.name || employee?.name || '').trim();
  return { name: name || email, email };
}
