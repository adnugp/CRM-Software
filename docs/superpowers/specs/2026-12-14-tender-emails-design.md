# Tender emails: assignment and closing reminders

Date: 2026-12-14. Status: draft for approval.

## Why

Tenders are assigned to one or two people (Assigned Person, Assigned Person 2).
Today nobody is told when they are given a tender, and the only reminder is the
alerts bell, which a person sees only if they open the CRM. The user wants
assigned people to hear by email, and to be reminded by email as the closing
date approaches, so no tender is missed.

## What the user asked for (their words, settled)

- When a tender is assigned to someone, one email goes to their email saying the
  tender is assigned to them.
- Reminder emails 7 days, 3 days and 1 day before the closing date.
- Sent through the **Firebase Blaze plan** (Cloud Functions), from a **company
  mailbox** (Google Workspace, SMTP with an app password).
- **Every company on the CRM** gets these emails, not only Grow Plus. All are
  sent from the one company mailbox, with the sender name
  `"{Workspace name} CRM"`. (User's answer, knowing partners' staff will see
  emails from that mailbox and all share Google's ~2,000/day limit.)
- **Bulk uploads send one summary email per person**, listing the tenders
  assigned to them in that upload, instead of one email per tender.

## Goals

1. Assignment email, within seconds of the tender being saved.
2. Reminders on the mornings when a tender is exactly 7, 3 and 1 days from its
   closing date.
3. Each email is sent once: no repeats when a tender is saved again, when the
   function retries, or when the daily job runs twice.

## Non-goals

- Emails for anything other than tenders (projects, deals, invites).
- Letting each person turn emails off (can come later).
- Changing the alerts bell.
- Email templates the user can edit in the app.

## Anti-goals (would make this a failure even if it "works")

- People getting the same email two or more times.
- Emails sent to the wrong company's staff, or about another company's tenders.
- The mailbox password ending up in the website code, the repo or Firestore.
- A bulk upload of 80 tenders sending 80 emails to one person in one burst
  with no way to tell them apart (see "Bulk uploads" below).

## Approaches considered

1. **Blaze + Cloud Functions + company mailbox (chosen by the user).** A
   Firestore trigger sends assignment emails at once; a daily scheduled
   function sends reminders. Pay-as-you-go, expected ~$0 at this volume. Also
   unlocks Stripe and invite emails later.
2. Free daily GitHub Actions job (rejected by the user): stays on the free
   plan, but assignment emails are up to an hour late and secrets live in GitHub.
3. Sending from the browser (EmailJS): ruled out; reminders must go out when
   nobody has the CRM open.

For the sender, the user chose a company mailbox over an email service
(Resend/SendGrid), which would need a new account and DNS records.

## How it works

### Where the code lives

A new `functions/` folder (Node 20+, TypeScript, Firebase Functions v2,
`nodemailer` for SMTP), added to `firebase.json`. Deploy becomes
`firebase deploy --only functions` in addition to hosting. Website code is
unchanged apart from the small items listed under "Website changes".

### Who an email goes to

A tender's `assignedTo` / `assignedTo2` is either a login id (`users/{id}`) or
a hand-added employee id (`workspaces/{ws}/employees/{id}`). The email address
is found in this order: the employee record's `email`, then the login's
`email`. No address → no email for that person (logged, not an error).
Inactive hand-added employees get no email.

### 1. Assignment email

- Trigger: any write to `workspaces/{ws}/tenders/{tenderId}`.
- For each of the two assignee slots, send when the person in that slot is new:
  the tender was created with them, or the slot changed to them. Saving
  without changing the assignee sends nothing. Moving someone from slot 1 to
  slot 2 (still assigned) sends nothing.
- **Tenders created by a bulk upload** (`fromUpload: true`, set by the upload)
  send nothing from this trigger; the upload summary covers them. Later edits
  to such a tender follow the normal rules.
- **Employee merges send nothing** (Claude's call: it is the same person, just
  moving from a hand-added record to their login). The website's merge adds
  `mergedFrom: {old employee id}` to the tender change; when a slot's old
  value equals `mergedFrom`, that slot is skipped. A later genuine
  re-assignment has a different old value, so it sends.
- **Assigning a tender to yourself still sends** (Claude's call: simpler and
  harmless; it needs no record of who saved the tender).
- If the same person is in both slots, one email.
- Deleted tenders send nothing.
- Any status, including Awarded or Cancelled, still sends (they were assigned).

### 2. Closing reminders

- A scheduled function runs every day at **08:00 Asia/Dubai**.
- It looks at every workspace's tenders with status **Running** and a closing
  date (`deadline`, `YYYY-MM-DD`). Days left are counted in the Dubai
  calendar, the same way the app counts them (`daysUntil`).
- Days left = 7, 3 or 1 → one reminder to each assigned person with an email.
- Tenders with no closing date, or not Running, get no reminder.
- A tender added after 08:00 that is, say, 3 days from closing gets its
  3-day reminder the next morning only if it is then exactly 3 days away —
  i.e. it is not sent; the next one (1 day) is. Missed stages are not sent late.

### No repeats

Before sending, the function creates a record in a top-level `mailLog`
collection, id = `{ws}_{tenderId}_{kind}_{personId}` where kind is
`assigned`, `remind-7-{deadline}`, `remind-3-{deadline}` or
`remind-1-{deadline}` (`assigned` also carries a counter or timestamp so that
being re-assigned later sends again — see the builder note). Creation uses
"create only if missing", so a retry or a second run finds the record and
skips. Including the closing date in reminder ids means that if the closing
date is moved, the new date gets its own reminders. `mailLog` is not readable
or writable from the website (no rule matches it, so it is denied).

### What the emails say

Subject:
- `Tender assigned to you: {Tender Name}`
- `Tender closes in 7 days: {Tender Name}` (3 days, tomorrow)

Body (plain, with a simple HTML version): greeting by name, tender number,
name, entity, platform, closing date (e.g. "Thu 24 Dec 2026"), status,
who else is assigned, and a link `https://crm-gpt-2026.web.app/tenders?tender={id}`.
From: `"{Workspace name} CRM" <company mailbox>`.

### Bulk uploads: one summary per person

- The upload saves tenders with `fromUpload: true`, then writes one request
  document `workspaces/{ws}/mailRequests/{id}` = `{ kind: 'upload-summary',
  tenderIds: [...], createdAt }`.
- A function on that document's creation groups the tenders by assigned
  person (both slots) and sends each person one email: subject
  `{N} tenders assigned to you` (or the single-tender subject when N = 1),
  listing number, name, entity and closing date for each, closest closing
  date first, with one link to the Tenders page.
- mailLog id `{ws}_upload_{requestId}_{personId}` keeps it to one send.
- If writing the request fails, the tenders are still saved; nobody is
  emailed for that upload, and the upload message says so.
- Firestore rules must let members create `mailRequests` but not read or
  change them afterwards.

### Secrets

`SMTP_USER` (the mailbox address) and `SMTP_PASSWORD` (the app password) are
stored with `firebase functions:secrets:set`, never in the repo. The user
enters the password themselves; Claude never handles it.

### Website changes

- `/tenders?tender={id}` opens that tender's details box (for the email link).
- Upload dialog: save with `fromUpload: true` and write the summary request.
- Employee merge (`tenderReassignment`): add `mergedFrom`.
- Firestore rules: `mailRequests` create-only for members (rules deploy needed).
- Employees page: no change needed; the email field already exists. The upload
  check screen and the form keep working as now.

### Testing

- Pure logic (who to email, which reminders are due, email text) lives in
  small functions with unit tests run by `npm run test:unit`.
- Functions emulator with a fake mail transport that records emails instead
  of sending, so the full flow is tested locally against the seeded data
  without sending real mail.
- First real send: a test tender assigned to the user, after they confirm.

## Constraints

- Blaze plan must be enabled by the user (needs a card); Claude cannot do it.
- The company mailbox needs 2-step verification and an app password, created
  by the user.
- Google Workspace limit is about 2,000 emails/day; expected volume is tens.
- Function region should match the Firestore database's location.
- Files use CRLF; tests via node:test; test locally on emulators before deploy;
  deploy and push only when the user asks.

## Left to the builder

- Function region (match Firestore's location).
- The exact `assigned` mailLog id scheme so that a later re-assignment sends
  again while retries don't.
- HTML styling of the email (simple, readable on phones).
- Logging and how failures are retried (Functions v2 retry on the trigger).

## Settled after the builder check

- Every company gets emails (user).
- Uploads send one summary per person (user).
- Merges send nothing; self-assignment sends (Claude's calls, above).
- Before emailing a login, check it still belongs to that workspace (builder).
