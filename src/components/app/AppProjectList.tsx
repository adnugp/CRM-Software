import React from 'react';
import { Link } from 'react-router-dom';
import { MoreHorizontal } from 'lucide-react';
import type { Project } from '@/types';
import StatusBadge from '@/components/ui/StatusBadge';
import { projectProgress } from '@/lib/app-home';
import { showDate } from '@/lib/dates';
import { useShowMore } from './use-show-more';

/**
 * The phone app's project list. A tap opens the project; staff get a ⋯ button
 * for Edit, Documents and Delete. No urgency colour: in the app colour means
 * how soon something closes or expires.
 */
const AppProjectList: React.FC<{
  projects: Project[];
  onActions?: (project: Project) => void;
}> = ({ projects, onActions }) => {
  const { visible, more } = useShowMore(projects);

  return (
    <div>
      <ul className="overflow-hidden rounded-xl border bg-card">
        {visible.map(p => {
          const progress = projectProgress(p);
          return (
            <li key={p.id} className="flex items-stretch border-b last:border-b-0">
              <Link to={`/projects/${p.id}`} className="min-w-0 flex-1 px-4 py-3 active:bg-muted/60">
                <span className="block font-semibold leading-snug">{p.name}</span>
                <span className="block text-sm text-muted-foreground">
                  {[p.projectId, p.company].filter(Boolean).join(', ')}
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                  <StatusBadge status={p.status} variant="project" />
                  {p.deadline && <span>Due {showDate(p.deadline)}</span>}
                </span>
                {progress !== null && (
                  <span className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                    <span className="block h-1 w-full max-w-[12rem] rounded-full bg-border" aria-hidden="true">
                      <span className="block h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
                    </span>
                    {progress}%
                  </span>
                )}
              </Link>
              {onActions && (
                <button
                  type="button"
                  onClick={() => onActions(p)}
                  className="flex w-12 shrink-0 items-center justify-center text-muted-foreground active:bg-muted/60"
                  aria-label={`More for ${p.name}`}
                >
                  <MoreHorizontal className="h-5 w-5" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {more}
    </div>
  );
};

export default AppProjectList;
