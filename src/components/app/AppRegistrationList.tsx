import React from 'react';
import type { Registration } from '@/types';
import StatusBadge from '@/components/ui/StatusBadge';
import { dayOf, expiryUrgency } from '@/lib/registration-list';
import { daysUntil } from '@/lib/tender-register';
import { showDate } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { useShowMore } from './use-show-more';

// Registration bands: red expires within 7 days, amber within 30, green later, grey expired.
const BAR: Record<string, string> = { soon: 'bg-destructive', month: 'bg-warning', later: 'bg-success' };
const TEXT: Record<string, string> = { soon: 'text-destructive', month: 'text-warning', later: 'text-success' };

/** The phone app's registration list: days to expiry first, 20 at a time. */
const AppRegistrationList: React.FC<{
  registrations: Registration[];
  today: string;
  onOpen: (registration: Registration) => void;
}> = ({ registrations, today, onOpen }) => {
  const { visible, more } = useShowMore(registrations);

  return (
    <div>
      <ul className="overflow-hidden rounded-xl border bg-card">
        {visible.map(r => {
          const urgency = expiryUrgency(r.expiryDate, today);
          const days = daysUntil(dayOf(r.expiryDate), today);
          return (
            <li key={r.id} className="border-b last:border-b-0">
              <button
                type="button"
                onClick={() => onOpen(r)}
                className="grid min-h-[4.5rem] w-full grid-cols-[6px_4.25rem_1fr] items-center gap-x-3 text-left active:bg-muted/60"
              >
                <span className={cn('self-stretch', BAR[urgency] ?? 'bg-border')} aria-hidden="true" />
                <span className={cn('app-cond font-bold leading-none tabular-nums', TEXT[urgency] ?? 'text-muted-foreground')}>
                  {days === null ? (
                    <span className="text-sm font-semibold">No date</span>
                  ) : days < 0 ? (
                    <span className="text-sm font-semibold">Expired</span>
                  ) : days === 0 ? (
                    <span className="text-xl">Today</span>
                  ) : (
                    <>
                      <span className="text-[1.75rem]">{days}</span>
                      <span className="block text-xs font-semibold">{days === 1 ? 'day' : 'days'}</span>
                    </>
                  )}
                </span>
                <span className="min-w-0 py-2.5 pr-4">
                  <span className="block font-semibold leading-snug">{r.name}</span>
                  <span className="block text-sm text-muted-foreground">{r.company}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                    <StatusBadge status={r.status} variant="registration" />
                    {r.expiryDate && <span>Expires {showDate(r.expiryDate)}</span>}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {more}
    </div>
  );
};

export default AppRegistrationList;
