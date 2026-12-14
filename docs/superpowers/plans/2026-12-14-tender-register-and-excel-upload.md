# Tender Register Fields and Excel Upload Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Store every column of Grow Plus's tender register on a tender, rename Company to Entity, show a details box, and add a template download and Excel bulk upload with a check screen.

**Architecture:** All rules (labels, date maths, header matching, row checking, duplicates) live in one pure file, `src/lib/tender-register.ts`, with no imports, so node:test loads it. ExcelJS glue lives in `src/lib/tender-excel.ts` and is loaded with a dynamic `import('exceljs')`, so it gets its own chunk. The React parts (form, list, details box, upload dialog) only call those two files.

**Tech Stack:** React 18, TypeScript, Vite, shadcn/Radix, react-hook-form + zod, Firebase JS SDK 12, ExcelJS 4.4 (new), node:test.

**Spec:** `docs/superpowers/specs/2026-12-14-tender-register-and-excel-upload-design.md`

## Global Constraints

- The CRM's six statuses are unchanged: `running`, `submitted`, `to-be-evaluated`, `winner`, `awarded`, `cancelled`.
- The stored field stays `company`. Only labels say "Entity".
- No Firestore or Storage rule changes. Deploy is hosting only.
- ExcelJS is reached only through `await import('exceljs')`. Nothing imports it statically.
- Only Tender Name and Assigned Person are required, in both the form and the upload.
- Dates are stored as `YYYY-MM-DD` strings, or `''` for none.
- Optional fields cleared in the form are saved as `''` (strings) or `null` (number or boolean). `undefined` is stripped by `addDocument`/`updateDocument`, so it can't clear a field.
- Files use CRLF line endings. Convert new files after writing them.
- Commit after each task, with a message ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Test on local emulators only. Never run `npm run dev:live`.

## Review Focus

1. **The user's real register:** title rows 1–3, headers on row 4, `=DATE()` formula dates, and "None" in Assigned Person 2. It should upload with dates intact. Pinned by `reads a register laid out like Grow Plus's` (Task 4).
2. **Uploading the same sheet twice, or after a part-way failure:** nothing is duplicated, whether the row has a Tender Number or only name + entity. Pinned by `skips tenders already in the CRM or repeated in the sheet` (Task 2).
3. **A tender with no closing date:** the list and details show "—", the alert is blank, and the bell stays quiet. Pinned by `closingAlert is blank without a date` (Task 1), with a UI check in Task 6.
4. **Names typed with odd case or spacing match. A name shared by two people is a problem, not a guess.** Pinned by `matches assignees by name, ignoring case and spaces` (Task 2).
5. **Old tenders without the new fields, and tenders made from a deal, still open, edit and save without errors or lost data.** Checked by hand in Task 6.

---

### Task 1: Register rules (labels, dates, who can be assigned)

**Files:**
- Create: `src/lib/tender-register.ts`
- Modify: `src/lib/team.ts` (add two functions)
- Test: `tests/unit/tender-register.test.mjs` (new), `tests/unit/team.test.mjs`
- Modify: `package.json` (add `tests/unit/tender-register.test.mjs` and `tests/unit/tender-excel.test.mjs` to `test:unit`)

**Interfaces:**
- Produces (tender-register.ts):
  - `type TenderStatus = 'running'|'submitted'|'to-be-evaluated'|'winner'|'awarded'|'cancelled'`
  - `STATUS_LABELS: Record<TenderStatus,string>`, which is `{running:'Running', submitted:'Submitted', 'to-be-evaluated':'To be evaluated', winner:'Winner', awarded:'Awarded', cancelled:'Cancelled'}`
  - `PAYMENT_LABELS = {paid:'Paid', unpaid:'Unpaid'}`
  - `PRIORITY_LABELS = {high:'High', medium:'Medium', low:'Low'}`
  - `DEFAULT_PLATFORMS = ['eSupply','iSupplier','MOF','Ajman Tenders']`
  - `toIsoDate(value: unknown): string | null`. Returns `''` for blank and `null` for unreadable. Accepts a `Date` (UTC parts), an Excel serial number (days since 1899-12-30), `YYYY-MM-DD`, or `D/M/YYYY`.
  - `daysUntil(date: string, today: string): number | null`
  - `closingAlert(deadline: string, today: string): '' | 'Closed' | 'Closes today' | 'Within 7 days' | 'Within 30 days' | 'Upcoming'`
  - `todayIso(): string` (local date)
- Produces (team.ts):
  - `assignablePeople(users: Person[], employees: EmployeeLike[]): { id: string; name: string }[]`
  - `tenderReassignment(tender: { assignedTo?: string; assignedTo2?: string }, fromId: string, toId: string): { assignedTo?: string; assignedTo2?: string } | null`

- [ ] **Step 1: Write the failing tests** in `tests/unit/tender-register.test.mjs`:

```js
test('toIsoDate reads Excel serials, dates and typed dates', () => {
  assert.equal(toIsoDate(46363), '2026-12-07');
  assert.equal(toIsoDate(new Date(Date.UTC(2026, 10, 11))), '2026-11-11');
  assert.equal(toIsoDate('2026-12-07'), '2026-12-07');
  assert.equal(toIsoDate('7/12/2026'), '2026-12-07');
  assert.equal(toIsoDate(''), '');
  assert.equal(toIsoDate(null), '');
  assert.equal(toIsoDate('soon'), null);
  assert.equal(toIsoDate('31/02/2026'), null);
});
test('daysUntil counts whole days, negative when past', () => {
  assert.equal(daysUntil('2026-12-20', '2026-12-14'), 6);
  assert.equal(daysUntil('2026-12-10', '2026-12-14'), -4);
  assert.equal(daysUntil('', '2026-12-14'), null);
});
test('closingAlert follows the register rule', () => {
  const t = '2026-12-14';
  assert.equal(closingAlert('2026-12-13', t), 'Closed');
  assert.equal(closingAlert('2026-12-14', t), 'Closes today');
  assert.equal(closingAlert('2026-12-21', t), 'Within 7 days');
  assert.equal(closingAlert('2027-01-13', t), 'Within 30 days');
  assert.equal(closingAlert('2027-01-14', t), 'Upcoming');
});
test('closingAlert is blank without a date', () => {
  assert.equal(closingAlert('', '2026-12-14'), '');
});
```

In `tests/unit/team.test.mjs`:

```js
test('assignablePeople: staff logins plus active hand-added employees not yet linked', () => {
  const employees = [
    { id: 'u1', name: 'Aisha', email: 'aisha@a.test', userId: 'u1', status: 'active' },
    { id: 'e1', name: 'Daniel', email: 'daniel@a.test', status: 'active' },
    { id: 'e2', name: 'Old Hand', email: '', status: 'inactive' },
    { id: 'e3', name: 'Priya copy', email: 'PRIYA@a.test ', status: 'active' },
    { id: 'e4', name: 'Site Worker', email: '', status: 'active' },
  ];
  assert.deepEqual(assignablePeople(people, employees).map(p => p.id).sort(), ['e1', 'e4', 'u1', 'u2']);
});
test('tenderReassignment moves either assignee and nothing else', () => {
  assert.deepEqual(tenderReassignment({ assignedTo: 'e1', assignedTo2: 'x' }, 'e1', 'u9'), { assignedTo: 'u9' });
  assert.deepEqual(tenderReassignment({ assignedTo: 'x', assignedTo2: 'e1' }, 'e1', 'u9'), { assignedTo2: 'u9' });
  assert.equal(tenderReassignment({ assignedTo: 'x' }, 'e1', 'u9'), null);
});
```

- [ ] **Step 2: Run** `npm run test:unit`. Expected: FAIL (module or exports missing).
- [ ] **Step 3: Implement** both files. `assignablePeople` returns:
  - every `users` entry with a staff role;
  - plus employees that have no `userId`, have `status !== 'inactive'`, and whose trimmed, lowercased email is empty or not the email of a staff login;
  - deduplicated by id and sorted by name.

  `tender-register.ts` keeps "No imports, so the unit tests load it" as its header comment.
- [ ] **Step 4: Run** `npm run test:unit`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: tender register rules (labels, dates, assignable people)`

### Task 2: Reading register rows

**Files:**
- Modify: `src/lib/tender-register.ts`
- Test: `tests/unit/tender-register.test.mjs`

**Interfaces:**
- Consumes: Task 1 exports.
- Produces:
  - `type Cell = string | number | boolean | Date | null | undefined`
  - `TEMPLATE_COLUMNS: string[]`, which is exactly `['Tender Number','Tender Name','Buyer Organization (Entity)','Tender Platform','Opening Date','Closing Date','Payment Status','Assigned Person','Assigned Person 2','Submission Status','Priority','Estimated Value (AED)','Bid Bond Required','Submission Date','Contact Person','Follow-up Date','Notes']`
  - `EXAMPLE_NAME = 'Example tender'`
  - `type ImportedTender = { rfqCode: string; name: string; company: string; portal: string; openingDate: string; deadline: string; paymentStatus: ''|'paid'|'unpaid'; assignedTo: string; assignedToName: string; assignedTo2: string; assignedTo2Name: string; status: TenderStatus; priority: ''|'high'|'medium'|'low'; estimatedValue: number|null; bidBondRequired: boolean|null; submissionDate: string; contactPerson: string; followUpDate: string; description: string }`
  - `type RegisterResult = { error?: string; ready: { row: number; tender: ImportedTender }[]; skipped: { row: number; name: string }[]; problems: { row: number; name: string; problems: string[] }[]; awarded: number }`
  - `readRegister(rows: Cell[][], ctx: { people: { id: string; name: string }[]; existing: { rfqCode?: string; name: string; company?: string }[] }): RegisterResult`. `rows[i]` is sheet row `i + 1`.

The rules are fixed by the spec's Fields, Status translation and The upload sections. Header names match after lowercasing, dropping `(...)` and dropping anything that isn't a letter or digit. These aliases are also accepted:
- `entity` → company
- `platform` / `portal` → portal
- `deadline` → closing date
- `status` → submission status
- `rfqrfpcode` → tender number

Unknown headers, and Closing Alert, Days to Opening and Days to Closing, are ignored. Problem texts are exact:
- `Tender Name is missing`
- `Assigned Person is missing`
- `No one called "X" on the Employees page`
- `Two people are called "X"`
- `"<value>" is not a date (<Column>)`
- `Unknown <Column> "<value>"`
- `Estimated Value is not a number`

Errors:
- no header row: `Could not find the column names. The sheet needs "Tender Number" and "Tender Name" columns in its first 10 rows.`
- over 2,000 data rows: `This sheet has more than 2,000 tenders. Split it into smaller files.`

- [ ] **Step 1: Write the failing tests:**

```js
const people = [{ id: 'u1', name: 'Mohamed Adnan' }, { id: 'e1', name: 'Riyadul Aslam' }];
const header = ['Tender Number','Tender Name','Buyer Organization(Entity)','Tender Platform','Opening Date','Closing Date','Payment Status','Assigned Person','Assigned Person 2','Submission Status','Closing Alert','Days to Opening','Days to Closing','Priority'];
const sheet = (...data) => [['Tender Management Register'], ['note'], [], header, ...data];

test('finds headers below title rows and reads a full row', () => {
  const r = readRegister(sheet(['rfq_1','Portal build','DHA','eSupply',46337,46363,'Paid','mohamed adnan ','None','In Preparation','Closed',-3,-7,'High']), { people, existing: [] });
  assert.equal(r.ready.length, 1);
  assert.equal(r.ready[0].row, 5);
  assert.deepEqual(r.ready[0].tender, { rfqCode:'rfq_1', name:'Portal build', company:'DHA', portal:'eSupply', openingDate:'2026-11-11', deadline:'2026-12-07', paymentStatus:'paid', assignedTo:'u1', assignedToName:'Mohamed Adnan', assignedTo2:'', assignedTo2Name:'', status:'running', priority:'high', estimatedValue:null, bidBondRequired:null, submissionDate:'', contactPerson:'', followUpDate:'', description:'' });
});
test('translates every Submission Status the register uses', () => {
  const statuses = ['Draft','In Preparation','','Submitted','To be evaluated','Won','Winner','Awarded','Lost','Cancelled'];
  const r = readRegister(sheet(...statuses.map((s, i) => [`n${i}`,'T','E','','', '', '', 'Riyadul Aslam','',s])), { people, existing: [] });
  assert.deepEqual(r.ready.map(x => x.tender.status), ['running','running','running','submitted','to-be-evaluated','winner','winner','awarded','cancelled','cancelled']);
  assert.equal(r.awarded, 1);
});
test('matches assignees by name, ignoring case and spaces', () => {
  const twins = [...people, { id: 'x2', name: 'Riyadul  Aslam' }];
  const r = readRegister(sheet(['a','T','E','','','','','RIYADUL ASLAM'], ['b','T','E','','','','','Nobody'], ['c','T','E','','','','','Mohamed Adnan','Riyadul Aslam']), { people: twins, existing: [] });
  assert.deepEqual(r.problems.map(p => p.problems), [['Two people are called "RIYADUL ASLAM"'], ['No one called "Nobody" on the Employees page'], ['Two people are called "Riyadul Aslam"']]);
});
test('reports every problem on a row', () => {
  const r = readRegister(sheet(['z','','','','soon','', 'Maybe','', '', 'Pending']), { people, existing: [] });
  assert.deepEqual(r.problems[0], { row: 5, name: '', problems: ['Tender Name is missing','Assigned Person is missing','"soon" is not a date (Opening Date)','Unknown Payment Status "Maybe"','Unknown Submission Status "Pending"'] });
});
test('skips tenders already in the CRM or repeated in the sheet', () => {
  const existing = [{ rfqCode: 'RFQ_1', name: 'Old', company: 'X' }, { name: 'No Number', company: 'DHA' }];
  const r = readRegister(sheet([' rfq_1 ','A','E','','','','','Mohamed Adnan'], ['','no number',' dha ','','','','','Mohamed Adnan'], ['n2','B','E','','','','','Mohamed Adnan'], ['N2','B again','E','','','','','Mohamed Adnan']), { people, existing });
  assert.deepEqual(r.skipped.map(s => s.row), [5, 6, 8]);
  assert.deepEqual(r.ready.map(s => s.row), [7]);
});
test('ignores blank rows and the template example row', () => {
  const r = readRegister(sheet([], ['', 'Example tender', 'Ministry', '', '', '', '', 'Nobody'], ['', '', '']), { people, existing: [] });
  assert.deepEqual([r.ready.length, r.problems.length, r.skipped.length], [0, 0, 0]);
});
test('explains a sheet without the column names', () => {
  assert.match(readRegister([['Name', 'When']], { people, existing: [] }).error, /Tender Number/);
});
```

- [ ] **Step 2: Run** `npm run test:unit`. Expected: FAIL.
- [ ] **Step 3: Implement `readRegister`** per the rules above. List the problems in this order: Tender Name, then Assigned Person, then the other columns in sheet order. Names match after trimming, lowercasing and collapsing inner spaces. A row is blank when every cell is blank after trimming. "None" in either assignee column counts as blank. Bid Bond accepts yes/no/y/n/true/false, ignoring case. Estimated Value accepts a number or a numeric string with commas.
- [ ] **Step 4: Run** `npm run test:unit`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: read tender register rows with checks and duplicates`

### Task 3: Tender fields, Entity label, form, list and details box

**Files:**
- Modify: `src/types/index.ts` (`Tender`)
- Modify: `src/components/forms/TenderForm.tsx`
- Modify: `src/pages/Tenders.tsx`
- Modify: `src/pages/DealDetail.tsx` (`submitTender` uses the names the form now returns)
- Modify: `src/contexts/DataContext.tsx` (merge uses `tenderReassignment`)
- Create: `src/components/tenders/TenderDetailsDialog.tsx`

**Interfaces:**
- Consumes: `STATUS_LABELS`, `PAYMENT_LABELS`, `PRIORITY_LABELS`, `DEFAULT_PLATFORMS`, `closingAlert`, `daysUntil`, `todayIso`, `assignablePeople`, `tenderReassignment`.
- Produces:
  - `Tender` gains these optional fields: `openingDate?: string; paymentStatus?: '' | 'paid' | 'unpaid'; assignedTo2?: string; assignedTo2Name?: string; priority?: '' | 'high' | 'medium' | 'low'; estimatedValue?: number | null; bidBondRequired?: boolean | null; submissionDate?: string; contactPerson?: string; followUpDate?: string`.
  - `TenderForm`'s `onSubmit` now receives `TenderFormData & { assignedToName: string; assignedTo2Name: string; estimatedValue: number | null; bidBondRequired: boolean | null }`, exported as `TenderFormValues`.
  - `TenderDetailsDialog` props are `{ tender: Tender | null; onOpenChange(open: boolean): void; onEdit?: (t: Tender) => void }`.

- [ ] **Step 1: Types and form.**
  - Schema: `company` and `deadline` become optional strings (max 100 for company).
  - Add `openingDate`, `submissionDate`, `followUpDate`, `paymentStatus`, `priority`, `assignedTo2`, `estimatedValue` (string input, must be blank or a number ≥ 0), `bidBondRequired` (`''|'yes'|'no'`), `contactPerson`, and `description` (Notes, a textarea).
  - Radix Select can't take `''`, so optional selects use the `'none'` sentinel and convert back to `''` on submit.
  - Labels:
    - "Entity", with the description "The buyer organization this tender is for. Suggestions are from existing tenders." and the placeholder "Enter entity name"
    - "Tender Platform", with a datalist of `DEFAULT_PLATFORMS` plus portals already used
    - "Closing Date"
  - Below the existing fields, add a heading "Register details" with the new fields.
  - Both assignee pickers use `assignablePeople(allUsers, employees)`. Picker 2 has "None" and leaves out whoever is picked as the first assignee.
  - `handleSubmit` adds both names and converts the number and Yes/No values.
  - The reset effect fills every new field from `tender` (blank for old records).
- [ ] **Step 2: Callers.**
  - `Tenders.tsx` `handleFormSubmit` and `DealDetail.tsx` `submitTender` take the names from the submitted data instead of looking them up.
  - In `DataContext`'s merge effect, replace the `tenders.filter(t => t.assignedTo === fromId)` line with one `updateTender` per tender where `tenderReassignment(...)` is not null.
- [ ] **Step 3: List.**
  - Columns, in order:
    - Rfq/Rfp Code (`lg`)
    - Tender Name, with Entity underneath only below `md`
    - Entity (`md`, Building icon)
    - Status
    - Priority (`lg`, a small badge, "—" when blank)
    - Assigned To (`lg`, with the second name under it in muted text when set)
    - Closing Date (`md`)
    - Document (`sm`)
    - Actions
  - Client, Division and Portal columns go. The Division filter stays.
  - The Closing Date cell shows the formatted date plus a muted line:
    - "closed" when `daysUntil < 0`
    - "today" when 0
    - "in N days" otherwise
    - "—" when blank
  - Filter: label "Entity", placeholder "All Entities".
  - The assignee filter uses `assignablePeople`, and a tender matches when either assignee matches.
  - `statusOptions` come from `STATUS_LABELS`.
- [ ] **Step 4: Details box.**
  - Rows get `cursor-pointer` and `onClick={() => setDetailTender(tender)}`. The Document and Actions cells get `onClick={e => e.stopPropagation()}`.
  - `TenderDetailsDialog` shows these fields, in a two-column grid like Employee Details, with "—" for blanks:
    - Tender Number, Entity, Tender Platform, Status, Priority
    - Assigned Person, Assigned Person 2
    - Opening Date (with days to opening), Closing Date (with days to closing and the closing alert)
    - Payment Status, Estimated Value (AED, formatted with thousands separators), Bid Bond Required
    - Submission Date, Follow-up Date, Contact Person, Client, Division
    - Notes, full width
  - The footer has Close, plus Edit when `onEdit` is given (staff who can edit).
- [ ] **Step 5: Check** `npx tsc --noEmit -p tsconfig.app.json`, `npm run lint` (0 errors) and `npm run test:unit`. Expected: all clean.
- [ ] **Step 6: Commit** `feat: tender register fields, Entity label and tender details box`

### Task 4: Excel template and sheet reading (ExcelJS)

**Files:**
- Modify: `package.json` / `package-lock.json` (`npm install exceljs@^4.4.0`)
- Create: `src/lib/tender-excel.ts`
- Test: `tests/unit/tender-excel.test.mjs`

**Interfaces:**
- Consumes: `TEMPLATE_COLUMNS`, `EXAMPLE_NAME`, `STATUS_LABELS`, `PAYMENT_LABELS`, `PRIORITY_LABELS`, `Cell`, `readRegister`.
- Produces:
  - `buildTemplate(opts: { people: string[]; platforms: string[] }): Promise<ArrayBuffer>`
  - `readSheetRows(data: ArrayBuffer): Promise<Cell[][]>`

- [ ] **Step 1: Write the failing tests:**

```js
test('template round-trips: headers, example row, drop-downs', async () => {
  const buf = await buildTemplate({ people: ['Mohamed Adnan', 'Riyadul Aslam'], platforms: ['eSupply', 'MOF'] });
  const rows = await readSheetRows(buf);
  assert.deepEqual(rows[0], TEMPLATE_COLUMNS);
  assert.equal(rows[1][1], 'Example tender');
  const r = readRegister(rows, { people: [], existing: [] });
  assert.deepEqual([r.ready.length, r.problems.length], [0, 0]);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf);
  const ws = wb.getWorksheet('Tenders');
  for (const col of ['D', 'G', 'H', 'I', 'J', 'K', 'M']) assert.equal(ws.getCell(`${col}3`).dataValidation?.type, 'list', col);
});
test('reads a register laid out like Grow Plus\'s', async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Dashboard'); ws.getCell('A1').value = 'x';
  const t = wb.addWorksheet('Tenders');
  t.getCell('A1').value = 'Tender Management Register';
  t.getRow(4).values = ['Tender Number', 'Tender Name', 'Buyer Organization(Entity)', 'Tender Platform', 'Opening Date', 'Closing Date', 'Payment Status', 'Assigned Person', 'Assigned Person 2'];
  t.getRow(5).values = ['rfq_1', { richText: [{ text: 'Green ' }, { text: 'Dubai' }] }, 'DHA', 'eSupply', { formula: 'DATE(2026,11,11)', result: new Date(Date.UTC(2026, 10, 11)) }, new Date(Date.UTC(2026, 11, 7)), 'Unpaid', 'Mohamed Adnan', 'None'];
  const rows = await readSheetRows(await wb.xlsx.writeBuffer());
  const r = readRegister(rows, { people: [{ id: 'u1', name: 'Mohamed Adnan' }], existing: [] });
  assert.equal(r.ready[0].tender.name, 'Green Dubai');
  assert.equal(r.ready[0].tender.openingDate, '2026-11-11');
  assert.equal(r.ready[0].tender.deadline, '2026-12-07');
});
```

- [ ] **Step 2: Run** `npm run test:unit`. Expected: FAIL.
- [ ] **Step 3: Implement.** Both functions start with `const ExcelJS = (await import('exceljs')).default;`. `tender-excel.ts` imports `./tender-register.ts`, extension included, so Node can run it. The test file may import `exceljs` statically.

  `buildTemplate`:
  - A "Tenders" sheet with bold headers, widths about 18 (40 for Tender Name and Notes), and the header row frozen.
  - Row 2 is the example row (grey italic), using `EXAMPLE_NAME`, "Ministry of Example", the first platform, the first person and Running.
  - Date columns (E, F, N, P) formatted `dd/mm/yyyy`.
  - A hidden "Lists" sheet holding the status labels, payment labels, priority labels, Yes/No, platforms and people, one list per column.
  - List validations on rows 2–1000:
    - D Platform: list, with typed values also allowed (`showErrorMessage: false`)
    - G Payment, H Assigned Person, I Assigned Person 2, J Status, K Priority, M Bid Bond: list
    - E, F, N, P: date validation
    - L Estimated Value: decimal ≥ 0

  `readSheetRows`:
  - Pick the sheet named "Tenders" (case ignored), else the first sheet.
  - Return one array per sheet row from 1 to `rowCount`, keeping blank rows, with cells by column position.
  - Cell values are converted like this: formula → `result`; rich text → joined text; hyperlink → `text`; error → `null`; `Date` stays a `Date`.
- [ ] **Step 4: Run** `npm run test:unit`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: Excel tender template and sheet reader (ExcelJS)`

### Task 5: Upload dialog, page button and guide

**Files:**
- Create: `src/components/tenders/TenderUploadDialog.tsx`
- Modify: `src/pages/Tenders.tsx`
- Modify: `src/config/page-help.ts` (Tenders entry)

**Interfaces:**
- Consumes: `buildTemplate`, `readSheetRows`, `readRegister`, `DEFAULT_PLATFORMS`, `assignablePeople`, and `addTender` from `useData`.
- Produces: `TenderUploadDialog` with props `{ open: boolean; onOpenChange(open: boolean): void }`.

- [ ] **Step 1: Dialog** "Bulk upload tenders".
  - **Step 1 of the dialog: "Download template"** (Download icon). It saves `tender-template.xlsx`, with people from `assignablePeople` (names) and platforms from `DEFAULT_PLATFORMS` plus portals already used.
  - **Division picker**, only when the workspace has divisions. It defaults to `divisions[0]?.id`, like the form.
  - **Step 2 of the dialog: "Choose Excel file"**, which accepts `.xlsx`.
    - Over 5 MB: "This file is over 5 MB."
    - A read failure: "Could not read this file. Save it as .xlsx and try again."
  - **Check screen:**
    - The line "N ready · N skipped (already in the CRM) · N with problems".
    - When `awarded > 0`: "N awarded tenders will also create projects."
    - A table of problem rows (Row, Tender, What's wrong).
    - A hint under it when any problem starts "No one called": "Add them on the Employees page first, then upload again."
  - **"Import N tenders"** is disabled at 0. It saves the ready tenders one at a time with `addTender({ ...tender, divisionId, clientId: '', clientName: '' })` and shows "Saving 12 of 78…".
    - On success: toast "78 tenders added" and close.
    - On a failure: stop, then toast "Stopped after 12 of 78" with the error message. Re-uploading skips the saved ones.
  - Closing the dialog resets it.
- [ ] **Step 2: Page.** Next to "+ New Tender", for `canEdit`, add an outline button "Bulk upload" (Upload icon) that opens the dialog.
- [ ] **Step 3: Guide.** Replace the Tenders steps in `page-help.ts` with:
  - 'Click "New Tender" and fill in the entity, the Rfq/Rfp code, the platform and the closing date.'
  - 'To add many at once, click "Bulk upload": download the template, fill it in Excel, then upload it. You can also upload your existing tender register.'
  - 'Click a tender to see all its details, including days to opening and closing.'
  - 'Keep the status up to date: running, submitted, to be evaluated, then winner, awarded or cancelled.'
  - 'Tenders with a close closing date show up in the alerts bell.'

  Run `npm run test:unit` (`page-help.test.mjs` checks the guides).
- [ ] **Step 4: Check** `npx tsc --noEmit -p tsconfig.app.json`, `npm run lint` and `npm run build`. Expected: clean, and the build output lists a separate `exceljs`/`tender-excel` chunk that is not part of `index-*.js`.
- [ ] **Step 5: Commit** `feat: bulk upload tenders from Excel with a template`

### Task 6: Emulator check

- [ ] Start the `firebase-emulators` and `crm-dev` previews, then run `npm run seed`. Sign in as the seeded admin (password: `TEST_PASSWORD` in `scripts/emulator-rest.mjs`).
- [ ] On Employees, add hand-added "Mohamed Adnan", "Riyadul Aslam", "Mohamed Ajumal" and "Mohamed Ismayil".
- [ ] Download the template and confirm the file saves.
- [ ] Upload the user's `C:\Users\Hi\Downloads\Tender.xlsx`:
  - Copy it to the scratchpad and serve it with a one-line Node static server that sends CORS headers.
  - In the page, fetch it and set it on the file input with `DataTransfer`.
  - Expected: 82 ready, 0 problems, 0 awarded.
- [ ] Import, and expect "82 tenders added".
- [ ] Upload the same file again. Expected: 82 skipped, 0 ready.
- [ ] Check the list: the Entity column, days left, blank closing dates showing "—", and no errors in the console.
- [ ] Open a tender's details and confirm every field. Edit a seeded old tender and save, then confirm nothing is lost.
- [ ] Convert a deal to a tender. Expected: it still works.
- [ ] Check the alerts bell has no entries for tenders without a closing date.
- [ ] Check light and dark mode, and a phone-width screen.
- [ ] Clean up: clear emulator data, stop the previews, and delete the scratchpad copy of the file.
