import React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { TableHead } from '@/components/ui/table';
import type { SortState } from '@/lib/tender-list';


/** A column header that sorts: first click ascending, then descending, then back to the default order. */
function SortHeader<K extends string>({ label, sortKey, sort, onSort, className }: {
  label: string; sortKey: K; sort: SortState<K>; onSort: (key: K) => void; className?: string;
}) {
  const active = sort?.key === sortKey ? sort.direction : null;
  const Icon = active === 'asc' ? ArrowUp : active === 'desc' ? ArrowDown : ArrowUpDown;
  return (
    <TableHead className={className} aria-sort={active === 'asc' ? 'ascending' : active === 'desc' ? 'descending' : 'none'}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className="-ml-1 inline-flex items-center gap-1 rounded-sm px-1 py-0.5 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        title={active === 'asc' ? 'Sorted ascending. Click for descending.' : active === 'desc' ? 'Sorted descending. Click for the default order.' : 'Click to sort ascending.'}
      >
        {label}
        <Icon className={`h-3.5 w-3.5 ${active ? 'text-foreground' : 'text-muted-foreground/60'}`} />
      </button>
    </TableHead>
  );
}

export default SortHeader;
