// Linking logins to employee records, and who is on a project's team.
// No imports, so the unit tests run this file directly.

export type Person = { id: string; name: string; email: string; role: string };
export type EmployeeLike = { id: string; name: string; email: string; userId?: string; status?: string };

const STAFF = ['admin', 'manager', 'user'];

/**
 * What to write so every staff login has an employee record with the same id,
 * and linked records keep the login's name and email (the login is the source
 * of truth for those two). Records added by hand (no userId) are left alone.
 */
export function employeeSync(people: Person[], employees: EmployeeLike[]) {
  const byId = new Map(employees.map(e => [e.id, e]));
  const create: Person[] = [];
  const update: { id: string; name: string; email: string }[] = [];
  for (const person of people) {
    if (!STAFF.includes(person.role)) continue;
    const record = byId.get(person.id);
    if (!record) create.push(person);
    else if (record.userId === person.id && (record.name !== person.name || record.email !== person.email)) {
      update.push({ id: person.id, name: person.name, email: person.email });
    }
  }
  return { create, update };
}

/** The employee record for a login (id = the login's uid). */
export function newEmployeeRecord(person: { id: string; name: string; email: string }, today: string) {
  return {
    userId: person.id, name: person.name, email: person.email,
    department: '', position: '', phone: '', joinDate: today, status: 'active' as const,
  };
}

type HrFields = { department?: string; position?: string; phone?: string; joinDate?: string };
export type HrRecord = EmployeeLike & HrFields;
/** Fold the hand-added record `fromId` into the login's record `toId`, filling `fill` on it. */
export type EmployeeMerge = { fromId: string; toId: string; fill: HrFields };

const sameEmail = (email?: string) => (email ?? '').trim().toLowerCase();

/**
 * Employees added by hand (no userId) who now have a login with the same
 * email. The login's record keeps what it has and takes the hand-added
 * department, position and phone where its own are blank; the hand-added
 * join date wins (it's the real start date, the login's is the day they
 * joined the app). One merge per login per call; the next run takes the next.
 */
export function employeeMerges(employees: HrRecord[]): EmployeeMerge[] {
  const handAdded = employees
    .filter(e => !e.userId && sameEmail(e.email))
    .sort((a, b) => a.id.localeCompare(b.id));
  const merges: EmployeeMerge[] = [];
  for (const target of employees) {
    if (target.userId !== target.id || !sameEmail(target.email)) continue;
    const source = handAdded.find(e => sameEmail(e.email) === sameEmail(target.email));
    if (!source) continue;
    const fill: HrFields = {};
    for (const key of ['department', 'position', 'phone'] as const) {
      if (!target[key]?.trim() && source[key]?.trim()) fill[key] = source[key];
    }
    if (source.joinDate && source.joinDate !== target.joinDate) fill.joinDate = source.joinDate;
    merges.push({ fromId: source.id, toId: target.id, fill });
  }
  return merges;
}

/** A list of ids with `fromId` replaced by `toId`, each id once. */
export function swapId(list: string[] | undefined, fromId: string, toId: string): string[] {
  return [...new Set((list ?? []).map(id => (id === fromId ? toId : id)))];
}

/** Tasks with those assigned to `fromId` moved to `toId`. */
export function reassignTasks<T extends { assignedTo?: string }>(tasks: T[], fromId: string, toId: string): T[] {
  return tasks.map(task => (task.assignedTo === fromId ? { ...task, assignedTo: toId } : task));
}

/**
 * Who a tender (or other record) can be assigned to: every staff login, plus
 * active employees added by hand whose email is not already a login's (those
 * are merged into the login when an admin or manager opens the app).
 */
export function assignablePeople(users: Person[], employees: EmployeeLike[]): { id: string; name: string }[] {
  const staff = users.filter(u => STAFF.includes(u.role));
  const loginEmails = new Set(staff.map(u => sameEmail(u.email)).filter(Boolean));
  const byId = new Map<string, { id: string; name: string }>();
  for (const u of staff) byId.set(u.id, { id: u.id, name: u.name });
  for (const e of employees) {
    if (e.userId || e.status === 'inactive' || byId.has(e.id)) continue;
    const email = sameEmail(e.email);
    if (email && loginEmails.has(email)) continue;
    byId.set(e.id, { id: e.id, name: e.name });
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** What to change on a tender when employee fromId becomes toId; null when neither assignee is fromId. */
export function tenderReassignment(
  tender: { assignedTo?: string; assignedTo2?: string }, fromId: string, toId: string,
): { assignedTo?: string; assignedTo2?: string; mergedFrom?: string } | null {
  const change: { assignedTo?: string; assignedTo2?: string; mergedFrom?: string } = {};
  if (tender.assignedTo === fromId) change.assignedTo = toId;
  if (tender.assignedTo2 === fromId) change.assignedTo2 = toId;
  if (!Object.keys(change).length) return null;
  // Tells the email function this is a merge (same person), so no new assignment email.
  change.mergedFrom = fromId;
  return change;
}

/** The project lead, everyone with a task on it, and members added by hand: each once. */
export function projectTeamIds(project: { assignedTo?: string; tasks?: { assignedTo?: string }[]; teamMembers?: string[] }): string[] {
  const ids = [project.assignedTo, ...(project.tasks ?? []).map(t => t.assignedTo), ...(project.teamMembers ?? [])];
  return [...new Set(ids.filter((id): id is string => !!id))];
}
