/**
 * Tender email rules and text. No imports, so the root unit tests can load
 * this file directly (npm run test:unit → tests/unit/tender-mail.test.mjs).
 * Design: docs/superpowers/specs/2026-12-14-tender-emails-design.md
 */

export type TenderData = {
  name?: string;
  rfqCode?: string;
  company?: string;
  portal?: string;
  deadline?: string;
  status?: string;
  assignedTo?: string;
  assignedTo2?: string;
  assignedToName?: string;
  assignedTo2Name?: string;
  /** Set by the bulk upload: its summary email covers the tender. */
  fromUpload?: boolean;
  /** Set by an employee merge: the old employee id that was replaced. */
  mergedFrom?: string;
};

export type Mail = { subject: string; text: string; html: string };

/**
 * A plain Firestore record id (letters, digits, - and _), safe to put in a
 * document path. Tender fields are typed by people, so anything else (a "/",
 * "..", spaces) is treated as no one rather than breaking a path.
 */
export function isDocId(id: unknown): id is string {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id) && !/^__.*__$/.test(id);
}

type Slot = 'assignedTo' | 'assignedTo2';
const SLOTS: Slot[] = ['assignedTo', 'assignedTo2'];

/**
 * People who have just been given the tender: on creation (unless it came
 * from a bulk upload), or when a slot changes to someone not already
 * assigned. Slot swaps and employee merges send nothing.
 */
export function newAssignees(before: TenderData | null, after: TenderData | null): string[] {
  if (!after) return [];
  if (!before && after.fromUpload) return [];
  const already = new Set(before ? SLOTS.map(s => before[s]).filter(Boolean) : []);
  const result: string[] = [];
  for (const slot of SLOTS) {
    const id = after[slot];
    if (!isDocId(id) || already.has(id) || result.includes(id)) continue;
    if (before && after.mergedFrom && before[slot] === after.mergedFrom) continue;
    result.push(id);
  }
  return result;
}

/** Today's date (YYYY-MM-DD) in the Dubai calendar. */
export function todayInDubai(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

function daysUntil(iso: string, today: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  return Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/** 7, 3 or 1 when a Running tender is exactly that many days from closing. */
export function reminderStage(tender: TenderData, today: string): 7 | 3 | 1 | null {
  if (tender.status !== 'running' || !tender.deadline) return null;
  const days = daysUntil(tender.deadline, today);
  return days === 7 || days === 3 || days === 1 ? days : null;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Thu 24 Dec 2026", or "—" when there is no date. */
export function formatClosingDate(iso: string | undefined): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—';
  const d = new Date(`${iso}T00:00:00Z`);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

const escape = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const tenderLink = (appUrl: string, id: string) => `${appUrl}/tenders?tender=${encodeURIComponent(id)}`;

// Same words as STATUS_LABELS in src/lib/tender-register.ts (this file has no imports).
const STATUS_WORDS: Record<string, string> = {
  running: 'Running',
  submitted: 'Submitted',
  'to-be-evaluated': 'To be evaluated',
  winner: 'Winner',
  awarded: 'Awarded',
  cancelled: 'Cancelled',
  closed: 'Closed',
};

/** With today given, a running tender past its closing date shows as Closed (as in the app). */
function details(t: TenderData, today?: string): [string, string][] {
  const team = [t.assignedToName, t.assignedTo2Name].filter(Boolean).join(', ');
  const pastClosing = today !== undefined && typeof t.deadline === 'string' && (daysUntil(t.deadline, today) ?? 0) < 0;
  const status = t.status === 'running' && pastClosing ? 'closed' : t.status;
  return [
    ['Tender number', t.rfqCode || '—'],
    ['Tender name', t.name || '—'],
    ['Entity', t.company || '—'],
    ['Platform', t.portal || '—'],
    ['Closing date', formatClosingDate(t.deadline)],
    // Own keys only: a typed status like "constructor" must not reach Object's built-ins.
    ['Status', typeof status === 'string' && Object.hasOwn(STATUS_WORDS, status) ? STATUS_WORDS[status] : '—'],
    ['Assigned', team || '—'],
  ];
}

function build(subject: string, person: string, intro: string, rows: [string, string][], link: string, linkText: string): Mail {
  const text = [
    `Hello ${person},`, '', intro, '',
    ...rows.map(([k, v]) => `${k}: ${v}`), '',
    `${linkText}: ${link}`,
  ].join('\n');
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111">
<p>Hello ${escape(person)},</p>
<p>${escape(intro)}</p>
<table style="border-collapse:collapse">${rows.map(([k, v]) =>
    `<tr><td style="padding:4px 12px 4px 0;color:#555">${escape(k)}</td><td style="padding:4px 0">${escape(v)}</td></tr>`).join('')}</table>
<p><a href="${escape(link)}">${escape(linkText)}</a></p>
</div>`;
  return { subject, text, html };
}

export function assignedMail(t: TenderData & { id: string }, person: string, appUrl: string, today = todayInDubai(new Date())): Mail {
  return build(`Tender assigned to you: ${t.name ?? ''}`, person,
    'A tender has been assigned to you.', details(t, today), tenderLink(appUrl, t.id), 'Open the tender');
}

export function reminderMail(t: TenderData & { id: string }, person: string, stage: 7 | 3 | 1, appUrl: string): Mail {
  const when = stage === 1 ? 'tomorrow' : `in ${stage} days`;
  return build(`Tender closes ${when}: ${t.name ?? ''}`, person,
    `This tender closes ${when}.`, details(t), tenderLink(appUrl, t.id), 'Open the tender');
}

/** One email for all the tenders a bulk upload assigned to this person. */
export function uploadSummaryMail(tenders: (TenderData & { id: string })[], person: string, appUrl: string): Mail {
  if (tenders.length === 1) return assignedMail(tenders[0], person, appUrl);
  const sorted = [...tenders].sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'));
  const rows: [string, string][] = sorted.map(t => [
    formatClosingDate(t.deadline),
    [t.rfqCode, t.name, t.company].filter(Boolean).join(' · '),
  ]);
  return build(`${tenders.length} tenders assigned to you`, person,
    `${tenders.length} tenders have been assigned to you, closest closing date first.`,
    rows, `${appUrl}/tenders`, 'Open Tenders');
}

export type InviteData = {
  id: string;
  email?: string;
  name?: string;
  role?: string;
  workspaceName?: string;
  expiresAt?: Date;
};

/**
 * A person or company name safe to put in an email that goes to a stranger.
 * An allowlist, not a link filter: after Unicode normalisation only letters,
 * digits, spaces and ' & - ( ) are kept, so no dot, slash or colon survives
 * and no web address can be spelled out. Kept to 60 characters.
 */
export function safeName(value: string | undefined): string {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/[^\p{L}\p{M}\p{N} '&()-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
    .trim();
}

const ROLE_WORDS: Record<string, string> = { admin: 'an admin', manager: 'a manager', staff: 'a team member', client: 'a client' };

/** The email that carries an invite link. */
export function inviteMail(invite: InviteData, appUrl: string): Mail {
  const company = safeName(invite.workspaceName) || 'your company';
  const role = ROLE_WORDS[invite.role ?? ''] ?? 'a team member';
  const link = `${appUrl}/join/${encodeURIComponent(invite.id)}`;
  const person = safeName(invite.name);
  const greeting = person ? `Hello ${person},` : 'Hello,';
  const until = invite.expiresAt && !Number.isNaN(invite.expiresAt.getTime())
    ? `The link works until ${formatClosingDate(invite.expiresAt.toISOString().slice(0, 10))}.`
    : '';
  const intro = `You've been invited to join ${company} on ProjectDesk as ${role}. Open the link below to set your password and sign in.`;
  const text = [greeting, '', intro, ...(until ? ['', until] : []), '', `Accept the invite: ${link}`, '',
    "If you weren't expecting this, you can ignore this email."].join('\n');
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#111">
<p>${escape(greeting)}</p>
<p>${escape(intro)}</p>
${until ? `<p>${escape(until)}</p>` : ''}
<p><a href="${escape(link)}">Accept the invite</a></p>
<p style="color:#555">If you weren't expecting this, you can ignore this email.</p>
</div>`;
  return { subject: `You're invited to ${company} on ProjectDesk`, text, html };
}

/**
 * Send once: claim the log id first (fails if already claimed), then deliver.
 * If delivery fails, the claim is released and the error propagates, so a
 * retry can still send.
 */
export async function sendOnce(
  claim: (id: string) => Promise<boolean>,
  deliver: () => Promise<void>,
  logId: string,
  release?: (id: string) => Promise<void>,
): Promise<'sent' | 'skipped'> {
  if (!(await claim(logId))) return 'skipped';
  try {
    await deliver();
  } catch (err) {
    await release?.(logId);
    throw err;
  }
  return 'sent';
}

/**
 * Whether a tender assignee may be emailed for this workspace. A login that
 * was removed or moved to another company keeps an employee record (same id,
 * userId set), so that record alone is not enough.
 */
export function canEmail(
  employee: { status?: string; userId?: string } | undefined,
  user: { workspaceId?: string } | undefined,
  ws: string,
): boolean {
  if (!employee && !user) return false;
  if (user && user.workspaceId !== ws) return false;
  if (employee?.userId && !user) return false;
  if (employee?.status === 'inactive') return false;
  return true;
}

/**
 * Run send for every item, even after one fails (a mistyped address must not
 * block everyone else), then throw the first error so the function retries.
 * Already-sent emails are skipped on retry by their mailLog claims.
 */
export async function sendToEach<T>(items: T[], send: (item: T) => Promise<void>): Promise<void> {
  const errors: unknown[] = [];
  for (const item of items) {
    try {
      await send(item);
    } catch (err) {
      errors.push(err);
    }
  }
  if (errors.length) throw errors[0];
}
