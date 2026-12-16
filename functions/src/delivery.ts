import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { defineSecret } from 'firebase-functions/params';
import { safeName, type Mail } from './mail-logic.js';

/** The company mailbox address and its Google app password (set with `firebase functions:secrets:set`). */
export const SMTP_USER = defineSecret('SMTP_USER');
export const SMTP_PASSWORD = defineSecret('SMTP_PASSWORD');
export const SECRETS = [SMTP_USER, SMTP_PASSWORD];

export const isEmulator = () => process.env.FUNCTIONS_EMULATOR === 'true';

/** Where links in emails point. */
export const appUrl = () => (isEmulator() ? 'http://localhost:8080' : 'https://crm-gpt-2026.web.app');

let transport: Transporter | null = null;

export type Deliver = (to: string, fromName: string, mail: Mail) => Promise<void>;

/**
 * Sends through the company mailbox (Gmail SMTP). In the emulator nothing is
 * sent: the email is written to the devMailbox collection to be checked.
 */
export function deliverer(db: Firestore): Deliver {
  return async (to, fromName, mail) => {
    if (isEmulator()) {
      await db.collection('devMailbox').add({ to, fromName, ...mail, at: FieldValue.serverTimestamp() });
      return;
    }
    transport ??= nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      // Reuse one connection for a run of emails instead of logging in each time.
      pool: true,
      auth: { user: SMTP_USER.value(), pass: SMTP_PASSWORD.value() },
    });
    await transport.sendMail({
      from: { name: fromName, address: SMTP_USER.value() },
      to,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    });
  };
}

const ALREADY_EXISTS = 6;

/** Claim a mailLog id; false when it was already claimed (the email went out before). */
export function claim(db: Firestore): (id: string) => Promise<boolean> {
  return async (id) => {
    try {
      await db.doc(`mailLog/${id}`).create({ at: FieldValue.serverTimestamp() });
      return true;
    } catch (err) {
      if ((err as { code?: number }).code === ALREADY_EXISTS) return false;
      throw err;
    }
  };
}

/** Undo a claim after a failed send, so a retry can send. */
export function release(db: Firestore): (id: string) => Promise<void> {
  return async (id) => {
    await db.doc(`mailLog/${id}`).delete();
  };
}

/** "{Workspace name} CRM", the sender name on every email. */
export async function senderName(db: Firestore, ws: string): Promise<string> {
  const snap = await db.doc(`workspaces/${ws}`).get();
  const name = safeName(String(snap.get('name') || ''));
  return name ? `${name} CRM` : 'CRM';
}
