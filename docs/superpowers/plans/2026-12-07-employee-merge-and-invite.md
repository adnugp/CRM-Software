# Employee merge and "Invite to sign in" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One employee record per person once a hand-added employee joins, and an admin button on the Employees page that creates their invite link.

**Architecture:** Pure merge planning in `src/lib/team.ts` (unit tested). The existing admin/manager employee sync effect in `src/contexts/DataContext.tsx` applies it: move references, fill blanks, delete the old record. A new dialog component reuses `createInvite`/`listInvites`/`inviteLink` from `src/services/invites.ts`.

**Tech Stack:** React 18 + TypeScript, Firebase JS SDK 12, node:test for unit tests.

**Spec:** `docs/superpowers/specs/2026-12-07-employee-merge-and-invite-design.md`

## Global Constraints

- No firestore.rules changes (admins/managers may already update/delete employees; staff may update projects, tenders, registrations; only admins create invites).
- Emails compare trimmed and lower-cased.
- Hand-added = no `userId`. Login record = `userId === id`.
- References move before the old record is deleted.
- Files use CRLF; commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Test on local emulators only; no deploy or push.

## Review Focus

1. The sync effect re-runs as each write lands: the same merge must not start twice (in-flight guard by old id).
2. Two hand-added records with the login's email: merge one per run, the next run takes the other.
3. A hand-added record with an empty email never merges (and gets no invite button).
4. The login record already has department/position/phone: those are kept; only blanks fill.
5. A pending invite already exists for the email: the dialog shows that link, never a second invite.

---

### Task 1: Merge planning (pure)

**Files:**
- Modify: `src/lib/team.ts`
- Test: `tests/unit/team.test.mjs`

**Interfaces:**
- Produces:
  - `type HrRecord = EmployeeLike & { department?: string; position?: string; phone?: string; joinDate?: string }`
  - `type EmployeeMerge = { fromId: string; toId: string; fill: { department?: string; position?: string; phone?: string; joinDate?: string } }`
  - `employeeMerges(employees: HrRecord[]): EmployeeMerge[]` — at most one merge per login record per call (the hand-added record with the smallest id).
  - `swapId(list: string[] | undefined, fromId: string, toId: string): string[]` — replaces, no duplicates.
  - `reassignTasks<T extends { assignedTo?: string }>(tasks: T[], fromId: string, toId: string): T[]`

- [ ] **Step 1: Tests** in `tests/unit/team.test.mjs`:
  - `merges a hand-added record into the login with the same email` — login `{id:'u2', userId:'u2', email:'Priya@A.test ', department:'', position:'Lead', phone:'', joinDate:'2026-12-01'}` and hand `{id:'e5', email:'priya@a.test', department:'Civil', position:'Engineer', phone:'050', joinDate:'2024-03-01'}` → `[{fromId:'e5', toId:'u2', fill:{department:'Civil', phone:'050', joinDate:'2024-03-01'}}]` (position kept).
  - `never merges records with no email or no matching login` → `[]` for hand `{email:''}` and for an unmatched email.
  - `one merge per login per run` — two hand records `e7`, `e3` with the same email → only `fromId:'e3'`.
  - `no fill when nothing would change` — `fill` is `{}` when the login already has every field and the same joinDate.
  - `swapId replaces without duplicates` — `swapId(['a','e5','u2'],'e5','u2')` → `['a','u2']`; `swapId(undefined,'e5','u2')` → `[]`.
  - `reassignTasks moves only the old id` — tasks assigned to `e5` and `x` → `u2` and `x`; same array contents otherwise.
- [ ] **Step 2:** `npm run test:unit` → the new tests FAIL (not exported).
- [ ] **Step 3:** Implement the three functions in `src/lib/team.ts` (no imports).
- [ ] **Step 4:** `npm run test:unit` → all pass.
- [ ] **Step 5:** Commit `feat: plan merging hand-added employees into their login record`.

### Task 2: Apply merges in the employee sync

**Files:**
- Modify: `src/contexts/DataContext.tsx` (sync effect, around line 226)

**Interfaces:**
- Consumes: `employeeMerges`, `swapId`, `reassignTasks` (Task 1); `updateProject`, `updateTender`, `updateRegistration`, `updateEmployee`, `deleteEmployee`, `changeRecordList` from `src/services/firestore.ts`.

- [ ] **Step 1:** In the same effect, after create/update, for each merge whose `fromId` is not in a `useRef<Set<string>>` in-flight set: add it, then run `mergeEmployee(merge)`; remove from the set when it settles (log errors like the existing ones).
- [ ] **Step 2:** `mergeEmployee`: for every project with `assignedTo === fromId` → `updateProject(..., { assignedTo: toId })`; with `teamMembers` containing it → `changeListOnRecord(wsId,'projects',id,'teamMembers', l => swapId(l, fromId, toId))`; with a task assigned to it → `changeListOnRecord(..., 'tasks', l => reassignTasks(l, fromId, toId))`; tenders and registrations with `assignedTo === fromId` → update. `await Promise.all`, then `updateEmployee(toId, fill)` if `fill` has keys, then `deleteEmployee(fromId)`.
- [ ] **Step 3:** `npx tsc --noEmit -p tsconfig.app.json` and `npm run lint` → 0 errors.
- [ ] **Step 4:** Commit `feat: hand-added employees merge into their login when they join`.

### Task 3: "Invite to sign in" dialog and button

**Files:**
- Create: `src/components/employees/InviteEmployeeDialog.tsx`
- Modify: `src/pages/Employees.tsx` (actions cell, around line 229)
- Modify: `src/config/page-help.ts` (Employees steps)

**Interfaces:**
- Produces: `InviteEmployeeDialog({ employee: Employee | null, onOpenChange(open: boolean): void })` — open when `employee` is set.
- Consumes: `createInvite`, `listInvites`, `inviteLink` (`src/services/invites.ts`); `inviteState`, `isStaffRole`, `staffSeatsLeft` (`src/lib/subscription.ts`); `ROLE_LABELS` (`src/config/roles.ts`).

- [ ] **Step 1:** Dialog: shows name and email; role select with `user`, `manager`, `admin` (default `user`); on open, loads invites and, if one is pending for the email, shows its link with "Copy link" instead of the form; if `staffSeatsLeft(...) === 0` shows "Your plan has no staff places left." and no create button; "Create invite link" calls `createInvite` and then shows the link and copy button (same toast copy as Settings → Team).
- [ ] **Step 2:** Employees page: for admins with `access.canWrite`, on rows with no `userId`, a non-empty email and no login with that email, an outline button with a `UserPlus` icon and `aria-label="Invite {name} to sign in"` opens the dialog.
- [ ] **Step 3:** Guide: replace the "Adding someone here does not give them a login…" step with: `'To let someone added here sign in, click their invite button and send them the link. When they join, their two records become one.'`
- [ ] **Step 4:** `npm run test:unit` (page-help tests), tsc, lint, `npm run build` → pass.
- [ ] **Step 5:** Commit `feat: invite hand-added employees from the Employees page`.

### Task 4: Check on local emulators

- [ ] Seed; as admin add an employee by hand with an email, put them on a project's Team & HR, invite them from the new button, copy the link, sign out, join through the link, sign back in as admin.
- [ ] Expect: one record for them, marked "Login", with the hand-entered department/position/phone and join date; the project's Team & HR lists them once; no console errors.
