import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import MainLayout from '@/components/layout/MainLayout';
import PageHeader from '@/components/ui/PageHeader';
import LoadError from '@/components/ui/LoadError';
import AppRows from '@/components/app/AppRows';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { useAppMode } from '@/hooks/use-app-mode';
import { assignablePeople } from '@/lib/team';
import { tenderCountsByPerson, type TeamTenderRow } from '@/lib/team-tenders';

/** Tenders filtered to one person (and status): the numbers below link here. */
const tendersLink = (id: string, status?: string) =>
  `/tenders?assignee=${encodeURIComponent(id)}${status ? `&status=${status}` : ''}`;

const COLUMNS: { key: 'running' | 'submitted' | 'closed' | 'total'; label: string; status?: string }[] = [
  { key: 'running', label: 'Working on', status: 'running' },
  { key: 'submitted', label: 'Submitted', status: 'submitted' },
  { key: 'closed', label: 'Closed', status: 'closed' },
  { key: 'total', label: 'All tenders' },
];

/** A count that opens those tenders; a plain dash when there are none, or nobody to filter by. */
const Count: React.FC<{ row: TeamTenderRow; value: number; status?: string; strong?: boolean }> = ({ row, value, status, strong }) => {
  if (value === 0) return <span className="text-muted-foreground">0</span>;
  if (!row.id) return <span className={strong ? 'font-semibold' : undefined}>{value}</span>;
  return (
    <Link to={tendersLink(row.id, status)} className={`text-primary hover:underline ${strong ? 'font-semibold' : ''}`}>
      {value}
    </Link>
  );
};

/**
 * The manager's view of the team's tenders: for each person, how many they are
 * working on, have submitted and have had close. Admins and managers only.
 */
const TeamDashboard: React.FC = () => {
  const { allUsers } = useAuth();
  const { tenders, employees, loadErrors } = useData();
  const appMode = useAppMode();

  const rows = useMemo(
    () => tenderCountsByPerson(tenders, assignablePeople(allUsers, employees)),
    [tenders, allUsers, employees],
  );
  const totals = useMemo(() => ({
    running: tenders.filter(t => t.status === 'running').length,
    submitted: tenders.filter(t => t.status === 'submitted').length,
    closed: tenders.filter(t => t.status === 'closed').length,
  }), [tenders]);

  const summary = `${tenders.length} tenders: ${totals.running} running, ${totals.submitted} submitted, ${totals.closed} closed.`;
  const empty = loadErrors.tenders ? <LoadError what="tenders" /> : 'No staff or tenders yet.';

  return (
    <MainLayout>
      <PageHeader title="Team" description="Each person's tenders: what they are working on, have submitted and have closed." />
      <p className="mb-4 text-sm text-muted-foreground">{summary}</p>

      {appMode ? (
        <AppRows
          empty={empty}
          items={rows.map(r => ({
            key: r.id || 'not-assigned',
            title: r.name,
            lines: [`${r.running} working on, ${r.submitted} submitted, ${r.closed} closed`],
            trailing: <span className="text-sm text-muted-foreground">{r.total}</span>,
            to: r.id ? tendersLink(r.id) : undefined,
          }))}
        />
      ) : (
        <div className="rounded-xl border bg-card shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                {COLUMNS.map(c => <TableHead key={c.key} className="text-right">{c.label}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">{empty}</TableCell></TableRow>
              ) : rows.map(r => (
                <TableRow key={r.id || 'not-assigned'}>
                  <TableCell className={r.id ? 'font-medium' : 'text-muted-foreground'}>{r.name}</TableCell>
                  {COLUMNS.map(c => (
                    <TableCell key={c.key} className="text-right tabular-nums">
                      <Count row={r} value={r[c.key]} status={c.status} strong={c.key === 'total'} />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </MainLayout>
  );
};

export default TeamDashboard;
