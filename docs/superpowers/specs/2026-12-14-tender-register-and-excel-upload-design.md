# Tender register fields and Excel upload: design

Date: 2026-12-14. Status: draft for approval.

## Why

Grow Plus tracks its tenders in an Excel register (`Tender.xlsx`, sheet "Tenders", 82 tenders, 20 columns). They want that register inside the CRM:

- every column of the register stored on the tender;
- the Tenders list showing only the main few, with the rest when a tender is opened;
- a downloadable template, and bulk upload from an Excel sheet. Their existing file must also upload as it is.

They also asked for the "Company" column to be called "Entity", which matches the register's "Buyer Organization (Entity)".

## Goals

- Rename Company to Entity wherever the tender's company shows: the list column, the line under the name, the filter, the form, and search placeholder text. Only the label changes. The stored field stays `company`, so existing tenders and deal links are untouched.
- Add the register's fields to the tender. Show them in the form and in a new details box.
- Calculate days to opening, days to closing and the closing alert from the dates. Do not store them.
- Add "Download template" and "Upload from Excel" on the Tenders page, with a check screen before anything is saved.

## Non-goals

- No change to the CRM's six statuses (the user's choice): running, submitted, to-be-evaluated, winner, awarded, cancelled.
- No personal or dashboard sheets. The CRM already filters by assignee and has its own dashboard.
- No updating of existing tenders from a sheet. Rows whose Tender Number already exists are skipped.
- No change to the Firestore rules. Tender writes are not checked field by field, so new fields need no rule change. The deploy is hosting only.

## Anti-goals

- An upload must never save half a sheet silently. The person sees what will be saved, and what will not and why, before clicking Import.
- A register's "Won" must not create projects, so it maps to Winner, not Awarded. Only rows that literally say "Awarded" create a project, the same as adding an awarded tender by hand, and the check screen says so beforehand ("2 awarded tenders will also create projects").
- The rest of the app must not get slower. ExcelJS loads only when the upload or template is used.

## Fields

Columns are matched by header text, ignoring case, spaces and anything in brackets. So "Buyer Organization(Entity)" matches "Buyer Organization".

| Register column | Tender field | Notes |
|---|---|---|
| Tender Number | `rfqCode` (existing) | Used to skip duplicates (trimmed, case ignored). |
| Tender Name | `name` (existing) | **Required.** |
| Buyer Organization | `company` (existing) | Shown as "Entity". Now optional. |
| Tender Platform | `portal` (existing) | Free text. The form suggests eSupply, iSupplier, MOF, Ajman Tenders and any platform already used. |
| Opening Date | `openingDate` (new) | `YYYY-MM-DD`, optional. |
| Closing Date | `deadline` (existing) | `YYYY-MM-DD`. Now optional (4 register rows have none). |
| Payment Status | `paymentStatus` (new) | `'paid' \| 'unpaid'`, optional. |
| Assigned Person | `assignedTo` / `assignedToName` (existing) | **Required.** Matched to an employee. |
| Assigned Person 2 | `assignedTo2` / `assignedTo2Name` (new) | Optional. "None" counts as blank. |
| Submission Status | `status` (existing) | Translated, see below. Blank means running. |
| Closing Alert, Days to Opening, Days to Closing | not stored | Calculated. Ignored on upload. |
| Priority | `priority` (new) | `'high' \| 'medium' \| 'low'`, optional. |
| Estimated Value (AED) | `estimatedValue` (new) | Number, optional. |
| Bid Bond Required | `bidBondRequired` (new) | `boolean`, optional (Yes/No). |
| Submission Date | `submissionDate` (new) | `YYYY-MM-DD`, optional. |
| Contact Person | `contactPerson` (new) | Free text, optional. |
| Follow-up Date | `followUpDate` (new) | `YYYY-MM-DD`, optional. |
| Notes | `description` (existing) | |

The "Client" field (a client login) stays as it is. It is not in the register.

### What the user's file actually contains (read on 2026-12-14)

The design must accept every one of these values:

- **Layout.** Rows 1–3 hold a title and a note, and row 4 holds the headers. The data is in an Excel table (`tblTenders`). Columns A–T are in the order of the table above. Other sheets (Dashboard, one per person, Lists) are ignored.
- **Dates.** These are real Excel date cells; some are `=DATE(2026,11,11)` formulas, where the cached value is read. No text dates.
- **Values seen in the file:**
  - Payment Status: Paid, Unpaid, blank.
  - Priority: blank.
  - Submission Status: Submitted, In Preparation, blank. The Lists sheet also allows Draft, Won, Lost and Cancelled.
  - Assigned Person: Mohamed Adnan, Riyadul Aslam, Mohamed Ismayil, Mohamed Ajumal.
  - Assigned Person 2: Riyadul Aslam, "None", blank.
  - Platform: eSupply, Ajman Tenders, MOF, blank.
  - Bid Bond Required, Estimated Value, Submission Date, Follow-up Date: blank (the Lists sheet allows Yes/No for Bid Bond).
- **Counts.** 82 data rows, all with a Tender Number, all numbers distinct. 4 have no closing date, 2 have no buyer.
- **Test fixture.** The unit tests use a small fixture built in code with these shapes, not the user's file, which stays out of the repo.
- **Bid Bond.** Yes/No, Y/N and True/False are accepted, ignoring case.

### Who can be assigned (my call)

The same list everywhere: the form's two assignee pickers, the assignee filter, the template's drop-downs, and upload matching. It covers staff logins (not clients) plus active hand-added employees whose email doesn't belong to a login. Today the form only falls back to employees when there are no logins. On live, only the owner has a login, so Adnan, Ajumal and Riyadul would otherwise be impossible to assign.

- Inactive employees are not offered and don't match.
- A name that matches two people is a row problem ("Two people are called X").
- A hand-added employee's id is saved as `assignedTo`/`assignedTo2`. The employee merge (`DataContext`) is extended so `assignedTo2` is also moved to the login when that person joins.

### Status translation (upload only)

| Sheet value | CRM status |
|---|---|
| Draft, In Preparation, Running, blank | running |
| Submitted | submitted |
| To be evaluated | to-be-evaluated |
| Won, Winner | winner |
| Awarded | awarded |
| Lost, Cancelled | cancelled |

Matching ignores case. Any other value is a row problem. The template's drop-down offers the CRM's six labels, so new sheets need no translation. An "Awarded" row still creates a project, the same as adding an awarded tender by hand.

### Calculated values

- Days to opening or closing: whole days from today to the date. Negative means the date has passed.
- Closing alert, the register's own rule: blank if there's no closing date. Otherwise "Closed" if the date has passed, "Closes today", "Within 7 days", "Within 30 days", else "Upcoming".

These are pure functions, unit tested.

## The page

**List columns:** Tender Number, Tender Name (Entity under it on small screens), Entity, Status, Priority, Assigned To, Closing Date (with "in N days", "today" or "closed"), Document, Actions. Client, Division and Portal move into the details box. Division stays as a filter.

**Details box:** clicking a row opens it, like the Employees page. It shows every field above, both assigned people, the calculated values and the notes, and has Edit and Close. Row buttons stop the click from also opening the box.

**Form:** the new fields are added in a second section, "Register details". Entity and Closing Date are no longer required.

**Header buttons (staff who can edit):** "New Tender", plus a "Bulk upload" button that opens the upload dialog. The dialog has two parts:

1. "Download template". This makes `tender-template.xlsx` with:
   - one "Tenders" sheet with the columns above, without the three calculated ones;
   - drop-down lists for Submission Status (CRM labels), Payment Status, Priority, Bid Bond Required, Tender Platform, and both Assigned Person columns (current employees' names);
   - date cells formatted as dates;
   - one example row in grey italics, which the upload skips when Tender Name is "Example tender".
2. "Choose Excel file" (`.xlsx`). The file is read in the browser.

## The upload

1. Read the "Tenders" sheet if there is one, otherwise the first sheet.
2. The header row is the first row within the first 10 rows that contains both "Tender Number" and "Tender Name". If none is found, show an error naming the two headers.
3. Read every row below it until the end. Skip fully blank rows and the example row.
4. For each row, produce the tender, or a list of problems:
   - Tender Name missing;
   - Assigned Person missing, or not matching any employee by name (trimmed, case ignored);
   - Assigned Person 2 given and not matching;
   - a date that isn't a real date (Excel date cells, a `DATE()` formula result, `YYYY-MM-DD`, or `DD/MM/YYYY` are accepted);
   - an unknown status, payment, priority or bid-bond value;
   - Estimated Value not a number.
5. Duplicates are "skipped", not a problem (my call). A row is a duplicate of a tender already in the CRM, or of an earlier row in the same sheet, if:
   - it has a Tender Number and that number matches (trimmed, case ignored); or
   - it has no Tender Number and its Tender Name and Entity both match (trimmed, case ignored).
   This keeps re-uploading after a part-way failure safe.
5a. Division (my call): the dialog has a Division picker when the workspace has divisions. It defaults to the same division the New Tender form defaults to, and every imported tender gets it. The register has no division column.
6. The check screen shows counts ("78 ready · 2 skipped · 2 with problems") and a table of rows with problems: the sheet row number, the tender name and what's wrong. Names that didn't match get a hint: "Add them on the Employees page first."
7. "Import 78 tenders" saves the ready rows one after another through the existing add-tender path, showing progress. Rows with problems are not saved, so the person can fix the sheet and upload it again; duplicates are skipped. The result toast says how many were saved. If a save fails part-way, stop, say how many were saved, and leave the rest. Uploading again skips the saved ones by Tender Number.

Limits: files over 5 MB or over 2,000 data rows are refused with a message.

## Approaches considered

- **ExcelJS (chosen by the user).** Reads .xlsx and writes a template with real drop-down lists. It is large, so it is loaded with a dynamic `import()` only when the dialog needs it, as its own chunk.
- **SheetJS.** Smaller and reads just as well, but its free version cannot write drop-down lists, and its npm package is out of date.
- **CSV.** No library, but no drop-downs, Excel mangles dates and Arabic text, and the existing .xlsx could not be uploaded as is.

## Builder's calls

- File layout. Suggested: pure parsing and mapping in `src/lib/tender-import.ts` (no imports from React or Firebase, so unit tests load it), calculated values in `src/lib/tender-dates.ts`, ExcelJS glue (template writing, workbook to rows) in `src/lib/tender-excel.ts`, and the dialog in `src/components/tenders/TenderUploadDialog.tsx`.
- Styling of the details box and check screen, following the Employees details box.
- Keep the Tenders guide in `src/config/page-help.ts` in step: mention Entity, opening a tender for details, and bulk upload.
- Blank closing dates sort last and are skipped by the alerts bell (check `NotificationCenter` and the list's date cell handle a blank `deadline`).
- The AI chat's tender keywords (`src/services/crmChatEngine.ts`) may say "company"; update wording only if it shows the label to people.
