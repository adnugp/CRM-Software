import React, { useEffect, useState } from 'react';
import type { Tender } from '@/types';
import StatusBadge from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/button';
import { closingUrgency } from '@/lib/tender-list';
import { daysUntil } from '@/lib/tender-register';
import { showDate } from '@/lib/dates';
import { cn } from '@/lib/utils';

const PAGE = 20;

// Same colour bands as the Home board: red ≤3 days, amber 4–7, green later, grey closed.
const BAR: Record<string, string> = { soon: 'bg-destructive', week: 'bg-warning', later: 'bg-success' };
const TEXT: Record<string, string> = { soon: 'text-destructive', week: 'text-warning', later: 'text-success' };

/** The phone app's tender list: one tappable row per tender, newest page added on request. */
const AppTenderList: React.FC<{
  tenders: Tender[];
  today: string;
  onOpen: (tender: Tender) => void;
}> = ({ tenders, today, onOpen }) => {
  const [shown, setShown] = useState(PAGE);
  // A new search or filter starts from the top again.
  useEffect(() => setShown(PAGE), [tenders]);

  return (
    <div>
      <ul className="overflow-hidden rounded-xl border bg-card">
        {tenders.slice(0, shown).map(t => {
          const urgency = closingUrgency(t.deadline, today);
          const days = daysUntil(t.deadline, today);
          const open = days !== null && days >= 0;
          return (
            <li key={t.id} className="border-b last:border-b-0">
              <button
                type="button"
                onClick={() => onOpen(t)}
                className="grid min-h-[4.5rem] w-full grid-cols-[6px_4.25rem_1fr] items-center gap-x-3 text-left active:bg-muted/60"
              >
                <span className={cn('self-stretch', BAR[urgency] ?? 'bg-border')} aria-hidden="true" />
                <span className={cn('app-cond font-bold leading-none tabular-nums', TEXT[urgency] ?? 'text-muted-foreground')}>
                  {open ? (
                    days === 0 ? <span className="text-xl">Today</span> : (
                      <>
                        <span className="text-[1.75rem]">{days}</span>
                        <span className="block text-xs font-semibold">{days === 1 ? 'day' : 'days'}</span>
                      </>
                    )
                  ) : (
                    <span className="text-sm font-semibold">{days === null ? 'No date' : 'Closed'}</span>
                  )}
                </span>
                <span className="min-w-0 py-2.5 pr-4">
                  <span className="block font-semibold leading-snug">{t.name}</span>
                  <span className="block text-sm text-muted-foreground">{t.company}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                    <StatusBadge status={t.status} variant="tender" />
                    {t.deadline && <span>{showDate(t.deadline)}</span>}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {tenders.length > shown && (
        <Button variant="outline" className="mt-3 h-12 w-full text-base" onClick={() => setShown(n => n + PAGE)}>
          Show {Math.min(PAGE, tenders.length - shown)} more
        </Button>
      )}
    </div>
  );
};

export default AppTenderList;
