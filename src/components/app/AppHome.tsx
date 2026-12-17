import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { FollowUpsCard } from '@/components/dashboard/FollowUpsCard';
import { closingNext, daysLabel, expiringNext, projectProgress } from '@/lib/app-home';
import { todayIso } from '@/lib/tender-register';
import { showDate } from '@/lib/dates';
import { cn } from '@/lib/utils';

// Colour carries one meaning in the app: how soon something is due.
// Red: closes within 3 days (licences: 7). Amber: within 7 (licences: 30). Green: later.
const TONE: Record<string, { bar: string; text: string }> = {
  soon: { bar: 'bg-destructive', text: 'text-destructive' },
  week: { bar: 'bg-warning', text: 'text-warning' },
  month: { bar: 'bg-warning', text: 'text-warning' },
  later: { bar: 'bg-success', text: 'text-success' },
};
const tone = (urgency: string) => TONE[urgency] ?? { bar: 'bg-muted-foreground', text: 'text-muted-foreground' };

const count = (n: number, one: string, many: string) => (
  <span><b className="font-semibold text-foreground">{n}</b> {n === 1 ? one : many}</span>
);

function greeting(hour: number) {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/** Running tenders closing next, as big day counts: the centre of the phone app. */
const ClosingBoard: React.FC = () => {
  const { tenders, loading } = useData();
  const today = todayIso();
  const rows = closingNext(tenders, today);

  return (
    <section className="overflow-hidden rounded-xl border bg-card" aria-labelledby="closing-next">
      <div className="flex items-baseline justify-between border-b px-4 py-3">
        <h2 id="closing-next" className="text-2xl font-semibold leading-tight">Closing next</h2>
        <Link to="/tenders" className="text-sm font-medium text-primary underline-offset-4 hover:underline">All tenders</Link>
      </div>
      {loading.tenders ? (
        <p className="px-4 py-6 text-muted-foreground">Loading tenders…</p>
      ) : rows.length === 0 ? (
        <p className="px-4 py-6 text-muted-foreground">
          No running tender has a closing date ahead. Add the closing date on a tender to see it here.
        </p>
      ) : (
        <ul>
          {rows.map(({ item: t, days, urgency }) => {
            const c = tone(urgency);
            const who = [t.assignedToName, t.assignedTo2Name].filter(Boolean).join(' and ');
            return (
              <li key={t.id} className="border-b last:border-b-0">
                <Link to={`/tenders?tender=${t.id}`} className="grid min-h-[4.5rem] grid-cols-[6px_4.75rem_1fr] items-center gap-x-3 active:bg-muted/60">
                  <span className={cn('self-stretch', c.bar)} aria-hidden="true" />
                  <span className={cn('app-cond text-[2rem] font-bold leading-none tabular-nums', c.text)}>
                    {days === 0 ? 'Today' : days}
                    {days > 0 && <span className="mt-0.5 block text-xs font-semibold">{days === 1 ? 'day' : 'days'}</span>}
                  </span>
                  <span className="min-w-0 py-2.5 pr-4">
                    <span className="block font-semibold leading-snug">{t.name}</span>
                    <span className="block text-sm text-muted-foreground">{t.company}</span>
                    <span className="block text-sm text-muted-foreground">
                      {showDate(t.deadline)}{who && `, ${who}`}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

/** The phone app's Home (staff): what closes and expires next, and work in progress. */
const AppHome: React.FC = () => {
  const { user } = useAuth();
  const { tenders, projects, registrations, payments } = useData();
  const today = todayIso();

  const running = tenders.filter(t => t.status === 'running').length;
  const inProgress = projects.filter(p => ['running', 'in-progress'].includes(p.status));
  const paymentsDue = payments.filter(p => p.status !== 'paid').length;
  const licences = expiringNext(registrations, today);
  const firstName = user?.name?.split(' ')[0];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold leading-tight">
          {greeting(new Date().getHours())}{firstName ? `, ${firstName}` : ''}
        </h1>
        <p className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-muted-foreground">
          {count(running, 'tender running', 'tenders running')}
          {count(inProgress.length, 'project in progress', 'projects in progress')}
          {count(paymentsDue, 'payment due', 'payments due')}
        </p>
      </div>

      <ClosingBoard />

      <section aria-labelledby="licences">
        <div className="mb-1 flex items-baseline justify-between">
          <h2 id="licences" className="text-xl font-semibold">Licences expiring</h2>
          <Link to="/registrations" className="text-sm font-medium text-primary">All registrations</Link>
        </div>
        {licences.length === 0 ? (
          <p className="border-t py-3 text-muted-foreground">No registration has an expiry date ahead.</p>
        ) : (
          <ul className="border-t">
            {licences.map(({ item: r, days, urgency }) => (
              <li key={r.id} className="flex items-center justify-between gap-4 border-b py-3">
                <span className="min-w-0">
                  <span className="block font-medium">{r.name}</span>
                  <span className="block text-sm text-muted-foreground">{r.company}</span>
                </span>
                <span className={cn('app-cond shrink-0 text-base font-semibold', tone(urgency).text)}>
                  {days === 0 ? 'Today' : `in ${daysLabel(days)}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="in-progress">
        <div className="mb-1 flex items-baseline justify-between">
          <h2 id="in-progress" className="text-xl font-semibold">Projects in progress</h2>
          <Link to="/projects" className="text-sm font-medium text-primary">All projects</Link>
        </div>
        {inProgress.length === 0 ? (
          <p className="border-t py-3 text-muted-foreground">No project is in progress.</p>
        ) : (
          <ul className="border-t">
            {inProgress.slice(0, 5).map(p => {
              const progress = projectProgress(p);
              return (
                <li key={p.id} className="border-b">
                  <Link to={`/projects/${p.id}`} className="flex items-center justify-between gap-4 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{p.name}</span>
                      <span className="block text-sm text-muted-foreground">
                        {p.deadline ? `Due ${showDate(p.deadline)}` : p.company}
                      </span>
                      {progress !== null && (
                        <span className="mt-1.5 block h-1 w-full max-w-[12rem] rounded-full bg-border" aria-hidden="true">
                          <span className="block h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
                        </span>
                      )}
                    </span>
                    {progress !== null && <span className="shrink-0 text-sm text-muted-foreground">{progress}%</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <FollowUpsCard />
    </div>
  );
};

export default AppHome;
