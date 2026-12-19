// The manager's team view: how many tenders each person is working on,
// has submitted and has had close. No imports, so the unit tests load it directly.

export interface TeamTenderRow {
  /** The person's id; '' for tenders nobody is assigned to. */
  id: string;
  name: string;
  running: number;
  submitted: number;
  closed: number;
  /** Every tender assigned to them, whatever its status. */
  total: number;
}

type TenderLike = { status: string; assignedTo?: string; assignedToName?: string; assignedTo2?: string; assignedTo2Name?: string };

/**
 * One row per person. A tender counts once for each different person on it
 * (first and second assignee). People who left still get a row from the name
 * saved on the tender. Busiest first, then by name; "Not assigned" last.
 */
export function tenderCountsByPerson(tenders: TenderLike[], people: { id: string; name: string }[]): TeamTenderRow[] {
  const rows = new Map<string, TeamTenderRow>();
  const row = (id: string, name: string) => {
    let r = rows.get(id);
    if (!r) { r = { id, name, running: 0, submitted: 0, closed: 0, total: 0 }; rows.set(id, r); }
    return r;
  };
  for (const p of people) row(p.id, p.name);

  const add = (r: TeamTenderRow, status: string) => {
    r.total += 1;
    if (status === 'running') r.running += 1;
    else if (status === 'submitted') r.submitted += 1;
    else if (status === 'closed') r.closed += 1;
  };

  for (const t of tenders) {
    const ids = [...new Set([t.assignedTo, t.assignedTo2].filter((id): id is string => !!id))];
    if (ids.length === 0) { add(row('', 'Not assigned'), t.status); continue; }
    for (const id of ids) {
      const saved = id === t.assignedTo ? t.assignedToName : t.assignedTo2Name;
      add(row(id, saved || 'Unknown person'), t.status);
    }
  }

  return [...rows.values()].sort((a, b) => {
    if (!a.id !== !b.id) return a.id ? -1 : 1;
    return b.running - a.running || b.total - a.total || a.name.localeCompare(b.name);
  });
}
