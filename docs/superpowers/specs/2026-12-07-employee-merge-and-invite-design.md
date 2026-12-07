# Employee merge and "Invite to sign in" (short design)

Approved by the owner on 2026-12-07.

## Why

An employee added by hand on the Employees page has its own record. When that person later
joins with a login, they get a second record (same id as the login, marked "Login"), so the
Employees page shows them twice and projects still point at the old record. Admins also have to
go to Settings → Team and retype the name and email to invite someone who is already listed.

## Goals

- One record per person: when a login and a hand-added record share an email, they become one.
- Admins can invite a hand-added employee from their row on the Employees page.

## Non-goals

- Matching by name, or merging two hand-added records with each other.
- Clients (they never get employee records).
- Sending invite emails (still a copied link).

## Approaches

1. **Merge in the admin/manager session (chosen).** The existing employee sync in
   `DataContext` already runs when an admin or manager opens the app and fills in missing login
   records. It gains a merge step. The rules already let admins/managers update and delete
   employees and staff update projects, tenders and registrations, so no rule changes.
2. Merge when the person joins. Rejected: a joining person may only create their own employee
   record (firestore.rules), so they can't delete the old one or rewrite projects.
3. Server function. Rejected: needs the Blaze plan.

## Design

**Merge** (`src/lib/team.ts`, pure, unit tested; applied from `DataContext`):
- For each employee record linked to a login (`userId` = its id), find hand-added records
  (no `userId`) whose email matches, ignoring case and spaces.
- Fill blanks on the login's record from the hand-added one: department, position, phone.
  Join date: the hand-added record's date wins (it's the real start date). Status stays the
  login record's. Name and email still follow the login.
- Point every reference to the old id at the login id: project `assignedTo`, `teamMembers`
  and task `assignedTo`; tender `assignedTo`; registration `assignedTo`. Names
  (`assignedToName`) are left as they are.
- Then delete the hand-added record. References are moved before the delete so a failure part
  way leaves the old record, and the next run finishes the job.

**Invite button** (`src/pages/Employees.tsx`):
- Shown to admins, while the company can be changed, on rows with no login and an email.
- Opens a dialog: name and email (from the record, read-only), role (Employee, Manager, Admin),
  then "Create invite link" and a copy button, using the existing `createInvite`/`inviteLink`.
- If the email already has a pending invite, the dialog shows that link instead.
- If the plan has no staff places left, it says so and doesn't create one.
- The Employees page guide in `src/config/page-help.ts` mentions the button and the merge.

## Left to the builder

Exact dialog layout, toast wording, and where the shared invite checks live.
