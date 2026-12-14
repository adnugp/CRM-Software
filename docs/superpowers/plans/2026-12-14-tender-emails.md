# Tender Emails Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Email assigned people when a tender is assigned to them (one summary per person for bulk uploads), and remind them 7, 3 and 1 days before a Running tender closes.

**Architecture:** A new `functions/` package (Firebase Functions v2, region `me-central1`, same as Firestore). Pure rules and email text live in `functions/src/mail-logic.ts` (no imports, unit-tested from the root suite). Three functions: a tender write trigger, an upload-summary trigger on `workspaces/{ws}/mailRequests/{id}`, and a daily 08:00 Asia/Dubai schedule. Every send first claims a `mailLog/{id}` document with `create()`, so retries never repeat. In the emulator, mail is written to a `devMailbox` collection instead of being sent.

**Tech Stack:** firebase-functions v6 (v2 API), firebase-admin v13, nodemailer (Gmail SMTP 465), TypeScript, node:test.

**Spec:** docs/superpowers/specs/2026-12-14-tender-emails-design.md

## Global Constraints

- Region `me-central1` for every function (Firestore location).
- Functions runtime Node 22 (`"engines": { "node": "22" }`).
- Secrets `SMTP_USER`, `SMTP_PASSWORD` via `defineSecret`; never in the repo or Firestore.
- Reminders only for `status === 'running'` with a `deadline`; stages exactly 7, 3, 1 days, counted in Asia/Dubai calendar days.
- Schedule `0 8 * * *`, timeZone `Asia/Dubai`.
- From: `"{Workspace name} CRM" <SMTP_USER>`. Link base `https://crm-gpt-2026.web.app` (emulator: `http://localhost:8080`); tender link `/tenders?tender={id}`.
- Subjects: `Tender assigned to you: {name}`, `{N} tenders assigned to you`, `Tender closes in 7 days: {name}`, `Tender closes in 3 days: {name}`, `Tender closes tomorrow: {name}`.
- Files CRLF. Test on emulators first. Deploy/push only when the user asks. The user creates Blaze, the mailbox app password and runs `functions:secrets:set` themselves.

## Review Focus

1. The trigger retries after the email went out: no second email (log id uses the event id).
2. Closing date moved after a 7-day reminder: the new date gets its own 7/3/1, the old date's stages don't repeat.
3. A login that now belongs to another workspace, or an inactive hand-added employee: no email.
4. Same person in both slots, or swapped between slots: one email, or none for a swap.
5. Upload where one assignee has no email: everyone else still gets their summary; the missing one is logged, not an error.

---

### Task 1: Email rules and text (pure, tested)

**Files:**
- Create: `functions/package.json`, `functions/tsconfig.json`, `functions/.gitignore` (`lib/`, `node_modules/`), `functions/src/mail-logic.ts`
- Test: `tests/unit/tender-mail.test.mjs`; Modify: `package.json` (add the test file to `test:unit`)

**Interfaces:**
- Produces (all exported from `functions/src/mail-logic.ts`, no imports in that file):
  - `type TenderData = { name?: string; rfqCode?: string; company?: string; portal?: string; deadline?: string; status?: string; assignedTo?: string; assignedTo2?: string; assignedToName?: string; assignedTo2Name?: string; fromUpload?: boolean; mergedFrom?: string }`
  - `newAssignees(before: TenderData | null, after: TenderData | null): string[]`
  - `todayInDubai(now: Date): string` (YYYY-MM-DD)
  - `reminderStage(tender: TenderData, today: string): 7 | 3 | 1 | null`
  - `type Mail = { subject: string; text: string; html: string }`
  - `assignedMail(t: TenderData & { id: string }, person: string, appUrl: string): Mail`
  - `reminderMail(t: TenderData & { id: string }, person: string, stage: 7 | 3 | 1, appUrl: string): Mail`
  - `uploadSummaryMail(tenders: (TenderData & { id: string })[], person: string, appUrl: string): Mail`
  - `sendOnce(claim: (id: string) => Promise<boolean>, deliver: () => Promise<void>, logId: string): Promise<'sent' | 'skipped'>`
  - `formatClosingDate(iso: string): string` (e.g. `Thu 24 Dec 2026`, `—` when blank)

- [ ] **Step 1: Write the failing tests** in `tests/unit/tender-mail.test.mjs` importing `../../functions/src/mail-logic.ts`:
  - `newAssignees`: created `{assignedTo:'a',assignedTo2:'b'}` → `['a','b']`; created with `fromUpload:true` → `[]`; before `{assignedTo:'a'}` after `{assignedTo:'a'}` → `[]`; slot swap before `{a,b}` after `{assignedTo:'b',assignedTo2:'a'}` → `[]`; both slots `'a'` → `['a']`; change `a→c` → `['c']`; merge before `{assignedTo:'e1'}` after `{assignedTo:'u1', mergedFrom:'e1'}` → `[]`; later change with stale `mergedFrom:'e1'`, before `u1` after `c` → `['c']`; deleted (`after` null) → `[]`; edit of an uploaded tender `a→c` with `fromUpload:true` → `['c']`.
  - `todayInDubai(new Date('2026-12-14T21:30:00Z'))` → `'2026-12-15'`.
  - `reminderStage` with today `2026-12-14`: deadline `2026-12-21` running → 7; `2026-12-17` → 3; `2026-12-15` → 1; `2026-12-16` → null; `2026-12-14` → null; status `submitted` with `2026-12-21` → null; no deadline → null.
  - Subjects exactly as Global Constraints; `assignedMail` text contains the rfq code, entity, `Thu 24 Dec 2026` for `2026-12-24`, and `https://crm-gpt-2026.web.app/tenders?tender=t1`; html escapes `<b>` in a tender name to `&lt;b&gt;`; `uploadSummaryMail` with 1 tender uses the single subject, with 3 lists them closest closing date first, blanks last.
  - `sendOnce`: claim true → deliver called, `'sent'`; claim false → deliver not called, `'skipped'`; deliver throws → the error propagates (so Functions retries).
- [ ] **Step 2: Run** `npm run test:unit` — Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `functions/src/mail-logic.ts` (strip-only TS: no enums, no parameter properties). `functions/package.json`: `"type": "module"`, `"main": "lib/index.js"`, scripts `build: tsc`, engines node 22, deps `firebase-admin`, `firebase-functions`, `nodemailer`; dev `typescript`, `@types/nodemailer`. `tsconfig`: module/moduleResolution `NodeNext`, target ES2022, outDir `lib`, rootDir `src`, strict, `allowImportingTsExtensions` off — imports inside `functions/src` use `.js` extensions. Run `npm --prefix functions install`.
- [ ] **Step 4: Run** `npm run test:unit` — Expected: all pass.
- [ ] **Step 5: Commit** `feat: tender email rules and text`.

### Task 2: Website side — link, upload summary request, merge marker, rules

**Files:**
- Modify: `src/types/index.ts` (Tender: `fromUpload?: boolean; mergedFrom?: string`), `src/lib/team.ts` (`tenderReassignment`), `src/lib/tender-register.ts` (`saveImported`), `src/components/tenders/TenderUploadDialog.tsx`, `src/services/firestore.ts` (or the tender service file holding `addTender`), `src/pages/Tenders.tsx`, `firestore.rules`
- Test: `tests/unit/team.test.mjs`, `tests/unit/tender-register.test.mjs`, `tests/security-rules.test.mjs`

**Interfaces:**
- Produces: `tenderReassignment(...)` returns `{ assignedTo?, assignedTo2?, mergedFrom: fromId } | null`; `saveImported` result gains `ids: string[]` (ids returned by `add`, in save order); `requestUploadSummary(workspaceId: string, tenderIds: string[]): Promise<void>` writes `workspaces/{ws}/mailRequests/{auto}` = `{ kind: 'upload-summary', tenderIds, createdAt: serverTimestamp() }`.

- [ ] **Step 1: Failing tests:** team — reassignment change includes `mergedFrom: 'e1'`; register — `saveImported` returns `ids` from `add`'s return values (`['id-C','id-B','id-A']` for the bottom-up order); rules — staff can `add` to `mailRequests` with `{kind:'upload-summary', tenderIds:['t1'], createdAt}`; cannot read it back, cannot update it, cannot create with `kind:'other'`, a client role cannot create, another workspace's staff cannot create.
- [ ] **Step 2: Run** `npm run test:unit` and `npm run test:rules` — Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** Rules: explicit `match /mailRequests/{id}` inside `workspaces/{ws}`: `allow create: if canWrite(ws) && isStaff() && request.resource.data.keys().hasOnly(['kind','tenderIds','createdAt']) && request.resource.data.kind == 'upload-summary' && request.resource.data.tenderIds is list && request.resource.data.tenderIds.size() > 0 && request.resource.data.tenderIds.size() <= 2000`; nothing else. Upload dialog: save each tender with `fromUpload: true`; after saving (also after a part-way stop) call `requestUploadSummary` with the saved ids; if that call fails, the toast adds "Assignment emails were not sent for this upload." Tenders page: read `tender` from the URL search params; once tenders have loaded, open that tender's details and remove the param.
- [ ] **Step 4: Run** both suites, `npx tsc --noEmit -p tsconfig.app.json`, `npm run lint` — Expected: pass, 0 lint errors.
- [ ] **Step 5: Commit** `feat: upload summary request, merge marker and tender links`.

### Task 3: The functions

**Files:**
- Create: `functions/src/index.ts`, `functions/src/recipients.ts`, `functions/src/delivery.ts`, `functions/src/reminders.ts`
- Modify: `firebase.json` (`"functions": [{ "source": "functions", "codebase": "default", "predeploy": ["npm --prefix functions run build"] }]`, emulator `"functions": { "port": 5001 }`), `scripts/emulators.mjs` (build functions first, add `functions` to `--only`)

**Interfaces:**
- Consumes: Task 1's `mail-logic` exports.
- Produces:
  - `recipient(db, ws: string, personId: string): Promise<{ name: string; email: string } | null>` — loads `workspaces/{ws}/employees/{id}` and `users/{id}`; null if the login's `workspaceId !== ws`, the employee is `inactive`, or no email.
  - `deliverer(db): (to: string, fromName: string, mail: Mail) => Promise<void>` — emulator (`process.env.FUNCTIONS_EMULATOR === 'true'`): adds `{to, fromName, ...mail, at}` to `devMailbox`; otherwise nodemailer `smtp.gmail.com:465` with the secrets.
  - `claim(db): (id: string) => Promise<boolean>` — `db.doc('mailLog/'+id).create({at})`; returns false on ALREADY_EXISTS (code 6), rethrows others.
  - `runReminders(db, now: Date): Promise<{ sent: number; skipped: number }>` — every workspace, `tenders` where `status == 'running'`, stage from `reminderStage`; log id `{ws}_{tenderId}_remind-{stage}-{deadline}_{personId}`.
  - Exports `onTenderWritten` (onDocumentWritten `workspaces/{ws}/tenders/{tenderId}`, `retry: true`; log id `{ws}_{tenderId}_assigned_{personId}_{event.id}`), `onMailRequestCreated` (onDocumentCreated `workspaces/{ws}/mailRequests/{requestId}`; loads the listed tenders, groups by both slots; log id `{ws}_upload_{requestId}_{personId}`), `dailyTenderReminders` (onSchedule).
- [ ] **Step 1: Build check as the failing test:** `npm --prefix functions run build` — Expected: FAIL (index.ts missing).
- [ ] **Step 2: Implement** the files above; a person with no email is logged with `logger.info` and skipped.
- [ ] **Step 3: Run** `npm --prefix functions run build` — Expected: success; `npm run test:unit` still green.
- [ ] **Step 4: Commit** `feat: tender email functions`.

### Task 4: End-to-end on the emulators

**Files:**
- Create: `scripts/run-reminders-local.mjs` (imports `functions/lib/reminders.js`, sets `FIRESTORE_EMULATOR_HOST=127.0.0.1:8085`, `FUNCTIONS_EMULATOR=true`, runs `runReminders` for a given date).

- [ ] **Step 1:** Start emulators (with functions), `npm run seed`, add the four register people with emails.
- [ ] **Step 2:** New tender assigned to two people in the browser → Expected: two `devMailbox` docs with the assigned subject. Save it again unchanged → no new docs. Change slot 2 → one new doc.
- [ ] **Step 3:** Upload the user's Tender.xlsx → Expected: one summary per assigned person, no per-tender assignment docs.
- [ ] **Step 4:** `node scripts/run-reminders-local.mjs 2026-12-14` → Expected: docs only for Running tenders exactly 7/3/1 days out; running it again adds none.
- [ ] **Step 5:** Clean up (stop servers, clear emulator data, delete the sheet copy); commit the script `chore: local reminder runner`.

### Final

Whole-branch review by a fresh reviewer, one fix pass, then the user decides on Blaze, mailbox, secrets and deploy.
