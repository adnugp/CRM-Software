import React from 'react';
import SearchInput from '@/components/ui/SearchInput';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

// The phone app's list pages share these: a search bar with a Filters button,
// the Filters panel, and a panel of details and actions for one row.

/** Search box plus a Filters button that shows how many filters are set. */
export const AppSearchBar: React.FC<{
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  filterCount?: number;
  onOpenFilters?: () => void;
}> = ({ value, onChange, placeholder, filterCount = 0, onOpenFilters }) => (
  <div className="mb-3 flex gap-2">
    <SearchInput value={value} onChange={onChange} placeholder={placeholder} className="min-w-0 flex-1" />
    {onOpenFilters && (
      <Button variant="outline" className="h-10 shrink-0" onClick={onOpenFilters} aria-haspopup="dialog">
        Filters
        {filterCount > 0 && <span className="ml-1.5 rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{filterCount}</span>}
      </Button>
    )}
  </div>
);

/**
 * Every filter in one panel from the bottom. `dropdowns` and `dateRange` are
 * the same controls the website shows in its rows.
 */
export const AppFilterSheet: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dropdowns: React.ReactNode;
  dateRange?: React.ReactNode;
  canClear: boolean;
  onClear: () => void;
  /** e.g. "Show 4 tenders" */
  showLabel: string;
}> = ({ open, onOpenChange, dropdowns, dateRange, canClear, onClear, showLabel }) => (
  <Sheet open={open} onOpenChange={onOpenChange}>
    <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-2xl pb-[calc(1rem+env(safe-area-inset-bottom))]">
      <SheetHeader className="text-left">
        <SheetTitle>Filters</SheetTitle>
      </SheetHeader>
      <div className="mt-4 grid gap-3 [&>*]:!w-full">{dropdowns}</div>
      {dateRange && (
        <div className="mt-4 grid grid-cols-[2.5rem_1fr] items-center gap-2 [&_button[role=combobox]]:col-span-2 [&_button[role=combobox]]:!w-full [&_input]:!w-full">
          {dateRange}
        </div>
      )}
      <div className="mt-6 flex gap-2">
        <Button variant="outline" className="h-12 flex-1" onClick={onClear} disabled={!canClear}>Clear filters</Button>
        <Button className="h-12 flex-1" onClick={() => onOpenChange(false)}>{showLabel}</Button>
      </div>
    </SheetContent>
  </Sheet>
);

/** "3 of 12 registrations" above a list. */
export const AppCount: React.FC<{ shown: number; total: number; one: string; many: string }> = ({ shown, total, one, many }) => (
  <p className="mb-3 text-sm text-muted-foreground">{shown} of {total} {total === 1 ? one : many}</p>
);

export const AppEmpty: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="rounded-xl border bg-card p-8 text-center text-muted-foreground">{children}</div>
);

export interface AppAction {
  label: string;
  onSelect: () => void;
  destructive?: boolean;
}

/** One row's details and what can be done with it, from the bottom of the screen. */
export const AppActionSheet: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  details?: { label: string; value: React.ReactNode }[];
  actions: AppAction[];
}> = ({ open, onOpenChange, title, subtitle, details, actions }) => (
  <Sheet open={open} onOpenChange={onOpenChange}>
    <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-2xl pb-[calc(1rem+env(safe-area-inset-bottom))]">
      <SheetHeader className="pr-8 text-left">
        <SheetTitle className="leading-snug">{title}</SheetTitle>
        {subtitle && <SheetDescription>{subtitle}</SheetDescription>}
      </SheetHeader>
      {details && details.length > 0 && (
        <dl className="mt-4 divide-y border-y">
          {details.map(d => (
            <div key={d.label} className="flex justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">{d.label}</dt>
              <dd className="text-right font-medium">{d.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {actions.length > 0 && (
        <div className="mt-5 grid gap-2">
          {actions.map(a => (
            <Button
              key={a.label}
              variant="outline"
              className={cn('h-12 text-base', a.destructive && 'text-destructive hover:text-destructive')}
              onClick={() => { onOpenChange(false); a.onSelect(); }}
            >
              {a.label}
            </Button>
          ))}
        </div>
      )}
    </SheetContent>
  </Sheet>
);
