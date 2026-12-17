import React from 'react';
import { FolderKanban, FileText, CreditCard, TrendingUp, Layers, CheckCircle2, UserCheck, Loader2 } from 'lucide-react';
import MainLayout from '@/components/layout/MainLayout';
import PageHeader from '@/components/ui/PageHeader';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import ProjectStatusChart from '@/components/charts/ProjectStatusChart';
import { FollowUpsCard } from '@/components/dashboard/FollowUpsCard';
import { PipelineCard } from '@/components/dashboard/PipelineCard';
import NotificationCenter from '@/components/notifications/NotificationCenter';
import { useData } from '@/contexts/DataContext';
import { useAuth } from '@/contexts/AuthContext';
import { Badge } from '@/components/ui/badge';
import { canViewProject } from '@/lib/project-visibility';
import { closingUrgency, URGENCY_LABELS } from '@/lib/tender-list';
import { daysUntil, todayIso } from '@/lib/tender-register';
import { showDate } from '@/lib/dates';
import { Link } from 'react-router-dom';
import AppHome from '@/components/app/AppHome';
import { useAppMode } from '@/hooks/use-app-mode';

const LoadingSkeleton = () => (
  <div className="h-28 rounded-xl border bg-card p-6 shadow-card animate-pulse">
    <div className="h-4 bg-muted rounded w-24 mb-4" />
    <div className="h-8 bg-muted rounded w-16" />
  </div>
);

const Dashboard: React.FC = () => {
  const { user } = useAuth();
  const { projects, tenders, payments, stats, loading } = useData();
  const appMode = useAppMode();

  const isClient = user?.role === 'client';
  const isAdmin = user?.role === 'admin';
  const isManager = user?.role === 'manager';
  const isUser = user?.role === 'user';

  const displayProjects = React.useMemo(() => {
    if (isClient) {
      return projects.filter(p => canViewProject(user, p));
    }
    return projects;
  }, [projects, isClient, user]);

  const displayStats = React.useMemo(() => {
    if (isClient) {
      return {
        activeProjects: displayProjects.filter(p => ['running', 'in-progress'].includes(p.status)).length,
        openTenders: 0,
        pendingPayments: 0,
        totalProjectsAndTenders: displayProjects.length,
      };
    }
    return stats;
  }, [displayProjects, isClient, stats]);

  // No month-on-month trends: there is no history to compare against yet, and
  // the old figures compared different things (they showed +100% on empty data).

  const showFinancial = isAdmin || isManager || isUser;
  const showGeneral = true;

  const recentProjects = displayProjects.slice(0, 5);
  // Running tenders closing in the next 7 days, soonest first.
  const today = todayIso();
  const closingSoon = tenders
    .filter(t => t.status === 'running' && t.deadline)
    .map(t => ({ tender: t, days: daysUntil(t.deadline, today) }))
    .filter((x): x is { tender: typeof x.tender; days: number } => x.days !== null && x.days >= 0 && x.days <= 7)
    .sort((a, b) => a.days - b.days)
    .slice(0, 5);
  const isLoading = loading.projects;

  // The installed phone app's Home for staff; the website keeps the dashboard below.
  if (appMode && !isClient) {
    return (
      <MainLayout>
        <AppHome />
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="flex items-center justify-between mb-6">
        <PageHeader
          title={isClient ? `Welcome, ${user?.company} Team` : `Welcome back, ${user?.name?.split(' ')[0] || 'User'}!`}
          description={isClient ? "Real-time overview of your active projects and strategic milestones." : "Here's what's happening with your business today."}
        />
        {/* Phones already show the bell in the top bar. */}
        <div className="hidden lg:flex items-center gap-2">
          <NotificationCenter />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6 mb-8">
        {isLoading ? (
          <>
            <LoadingSkeleton />
            <LoadingSkeleton />
            <LoadingSkeleton />
            <LoadingSkeleton />
          </>
        ) : (
          <>
            {showGeneral && !isClient && (
              <StatCard
                title="Running Projects"
                value={displayStats.activeProjects}
                icon={FolderKanban}
              />
            )}
            {showGeneral && !isClient && (
              <StatCard
                title="Running Tenders"
                value={displayStats.openTenders}
                icon={FileText}
              />
            )}
            {isClient && (
              <>
                <StatCard
                  title="Projects"
                  value={displayProjects.length}
                  icon={FolderKanban}
                />
                <StatCard
                  title="Milestones Met"
                  value={displayProjects.reduce((acc, p) => acc + (p.tasks?.filter(t => t.status === 'completed').length || 0), 0)}
                  icon={CheckCircle2}
                />
                 <StatCard
                  title="Active Resources"
                  value={new Set(displayProjects.flatMap(p => p.tasks?.map(t => t.assignedTo) || [])).size}
                  icon={UserCheck}
                />
              </>
            )}
            {showFinancial && (
              <StatCard
                title="Pending Payments"
                value={displayStats.pendingPayments}
                icon={CreditCard}
              />
            )}
            {showGeneral && !isClient && (
              <StatCard
                title="Total Projects & Tenders"
                value={isClient ? displayProjects.length : displayStats.totalProjectsAndTenders}
                icon={Layers}
              />
            )}
          </>
        )}
      </div>

      {!isLoading && !isClient && (
        <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <FollowUpsCard />
          <PipelineCard />
        </div>
      )}

      {isLoading ? (
        <div className="rounded-xl border bg-card p-6 shadow-card animate-pulse mb-8">
          <div className="h-5 bg-muted rounded w-48 mb-4" />
          <div className="h-[280px] bg-muted rounded" />
        </div>
      ) : (
        showGeneral && (
          <div className="grid grid-cols-1 gap-6 mb-8">
            <ProjectStatusChart />
          </div>
        )
      )}

      {!isLoading && showGeneral && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border bg-card p-6 shadow-card animate-slide-up">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-foreground">Recent Projects</h2>
              <TrendingUp className="h-5 w-5 text-primary" />
            </div>
            <div className="space-y-4">
              {recentProjects.length > 0 ? recentProjects.map((project) => (
                <div key={project.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50 hover:bg-muted transition-colors">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-foreground truncate">{project.name}</p>
                    <p className="text-sm text-muted-foreground">{project.company}</p>
                  </div>
                  <StatusBadge status={project.status} variant="project" />
                </div>
              )) : (
                <div className="text-center py-8 text-muted-foreground italic">
                  No projects yet. Create your first project to get started.
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border bg-card p-6 shadow-card animate-slide-up">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-foreground">{isClient ? "Recently Achieved Milestones" : "Tenders Closing This Week"}</h2>
              {isClient && <CheckCircle2 className="h-5 w-5 text-success" />}
            </div>
            <div className="space-y-4">
              {isClient ? (
                displayProjects.flatMap(p => p.tasks || []).filter(t => t.status === 'completed').slice(0, 5).length > 0 ? (
                  displayProjects.flatMap(p => p.tasks || []).filter(t => t.status === 'completed').slice(0, 5).map((task) => (
                    <div key={task.id} className="flex items-center justify-between p-3 rounded-lg bg-success/5 border border-success/10">
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-foreground truncate">{task.name}</p>
                        <p className="text-xs text-muted-foreground">{projects.find(p => p.id === task.projectId)?.name}</p>
                      </div>
                      <Badge variant="secondary" className="bg-success/10 text-success border-none">Completed</Badge>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-6 text-muted-foreground italic">
                    No milestones achieved yet. Stay tuned for updates!
                  </div>
                )
              ) : (
                closingSoon.length > 0 ? closingSoon.map(({ tender, days }) => {
                  const urgency = closingUrgency(tender.deadline, today);
                  return (
                    <Link key={tender.id} to={`/tenders?tender=${tender.id}`} className="flex items-center justify-between gap-3 p-3 rounded-lg bg-muted/50 hover:bg-muted transition-colors">
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-foreground truncate">{tender.name}</p>
                        <p className="text-sm text-muted-foreground truncate">{tender.company}</p>
                      </div>
                      <div className={`text-right text-sm shrink-0 ${urgency === 'soon' ? 'text-destructive' : 'text-warning'}`} title={urgency ? URGENCY_LABELS[urgency] : undefined}>
                        <p className="font-medium">{showDate(tender.deadline)}</p>
                        <p className="text-xs">{days === 0 ? 'closes today' : `in ${days} day${days === 1 ? '' : 's'}`}</p>
                      </div>
                    </Link>
                  );
                }) : (
                  <div className="text-center py-8 text-muted-foreground italic">
                    No running tenders close in the next 7 days.
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </MainLayout>
  );
};

export default Dashboard;
