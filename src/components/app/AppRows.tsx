import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useShowMore } from './use-show-more';

export interface AppRowItem {
  key: string;
  title: React.ReactNode;
  /** Lines under the title; empty ones are left out. */
  lines?: React.ReactNode[];
  /** A short value on the right, e.g. an amount or a count. */
  trailing?: React.ReactNode;
  /** Opens this page… */
  to?: string;
  /** …or does this (e.g. opens an actions panel). */
  onClick?: () => void;
}

/** The phone app's plain list: one tappable row per item, 20 at a time. */
const AppRows: React.FC<{ items: AppRowItem[]; empty: React.ReactNode }> = ({ items, empty }) => {
  const { visible, more } = useShowMore(items);
  if (items.length === 0) {
    return <div className="rounded-xl border bg-card p-8 text-center text-muted-foreground">{empty}</div>;
  }
  return (
    <div>
      <ul className="overflow-hidden rounded-xl border bg-card">
        {visible.map(item => {
          const body = (
            <>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold leading-snug">{item.title}</span>
                {item.lines?.filter(Boolean).map((line, i) => (
                  <span key={i} className="mt-0.5 block text-sm text-muted-foreground">{line}</span>
                ))}
              </span>
              {item.trailing && <span className="shrink-0 text-right text-sm font-medium">{item.trailing}</span>}
              {(item.to || item.onClick) && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
            </>
          );
          const cls = 'flex min-h-[3.75rem] w-full items-center gap-3 px-4 py-3 text-left active:bg-muted/60';
          return (
            <li key={item.key} className="border-b last:border-b-0">
              {item.to ? (
                <Link to={item.to} className={cls}>{body}</Link>
              ) : item.onClick ? (
                <button type="button" onClick={item.onClick} className={cls}>{body}</button>
              ) : (
                <div className={cls}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
      {more}
    </div>
  );
};

export default AppRows;
