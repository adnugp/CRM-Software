import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Building,
  ClipboardList,
  Contact,
  CreditCard,
  Files,
  FileText,
  FolderKanban,
  Handshake,
  Building2,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  MoreHorizontal,
  Settings,
  Sparkles,
  Target,
  Users,
  type LucideIcon,
  BarChart3,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import NotificationCenter from '@/components/notifications/NotificationCenter';
import { BrandMark } from '@/components/brand/BrandMark';
import ReadOnlyBanner from '@/components/subscription/ReadOnlyBanner';
import { FEEDBACK_HREF } from '@/config/plans';
import { OPEN_ASSISTANT_EVENT } from '@/lib/app-mode';


type Item = { path: string; icon: LucideIcon; label: string; roles: string[] };

const STAFF = ['admin', 'user', 'manager'];

// The four places people go most, then More for the rest.
const TABS: Item[] = [
  { path: '/', icon: LayoutDashboard, label: 'Home', roles: STAFF },
  { path: '/tenders', icon: FileText, label: 'Tenders', roles: STAFF },
  { path: '/projects', icon: FolderKanban, label: 'Projects', roles: [...STAFF, 'client'] },
  { path: '/registrations', icon: ClipboardList, label: 'Registrations', roles: STAFF },
  { path: '/settings', icon: Settings, label: 'Settings', roles: ['client'] },
];

const MORE: Item[] = [
  { path: '/deals', icon: Target, label: 'Deals', roles: STAFF },
  { path: '/companies', icon: Building, label: 'Companies', roles: STAFF },
  { path: '/contacts', icon: Contact, label: 'Contacts', roles: STAFF },
  { path: '/files', icon: Files, label: 'Files', roles: STAFF },
  { path: '/payments', icon: CreditCard, label: 'Payments', roles: STAFF },
  { path: '/partners', icon: Handshake, label: 'Partners', roles: STAFF },
  { path: '/team', icon: BarChart3, label: 'Team', roles: ['admin', 'manager'] },
  { path: '/employees', icon: Users, label: 'Employees', roles: ['admin', 'manager'] },
  { path: '/settings', icon: Settings, label: 'Settings', roles: STAFF },
];

/**
 * The installed phone app's frame: a top bar, the page, and a bottom tab bar.
 * Used by MainLayout only in app mode; the website keeps its sidebar.
 */
const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout, isOwner } = useAuth();
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const role = user?.role ?? '';
  const isStaff = STAFF.includes(role);

  const tabs = TABS.filter(t => t.roles.includes(role));
  const more = [
    ...MORE.filter(t => t.roles.includes(role)),
    ...(isOwner ? [{ path: '/platform', icon: Building2, label: 'Platform', roles: [] }] : []),
  ];

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname === path || location.pathname.startsWith(path + '/');
  const moreActive = more.some(m => isActive(m.path));

  const openAssistant = () => {
    setMoreOpen(false);
    window.dispatchEvent(new Event(OPEN_ASSISTANT_EVENT));
  };

  const tabClass = (active: boolean) =>
    cn(
      'flex min-h-[3.5rem] flex-1 flex-col items-center justify-center gap-0.5 text-[0.8rem] font-medium',
      active ? 'text-primary' : 'text-muted-foreground',
    );

  return (
    <div className="min-h-[100dvh] bg-background">
      <header
        className="fixed inset-x-0 top-0 z-40 flex items-center justify-between gap-3 bg-sidebar px-4 text-sidebar-foreground"
        style={{ paddingTop: 'env(safe-area-inset-top)', minHeight: 'calc(3.5rem + env(safe-area-inset-top))' }}
      >
        <BrandMark />
        <NotificationCenter />
      </header>

      <main
        style={{
          paddingTop: 'calc(3.5rem + env(safe-area-inset-top))',
          paddingBottom: 'calc(4.5rem + env(safe-area-inset-bottom))',
        }}
      >
        <ReadOnlyBanner />
        <div className="px-4 py-4">{children}</div>
      </main>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-card"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        {tabs.map(({ path, icon: Icon, label }) => (
          <Link key={path} to={path} className={tabClass(isActive(path))} aria-current={isActive(path) ? 'page' : undefined}>
            <Icon className="h-6 w-6" />
            {label}
          </Link>
        ))}
        <button type="button" onClick={() => setMoreOpen(true)} className={tabClass(moreActive)} aria-haspopup="dialog">
          <MoreHorizontal className="h-6 w-6" />
          More
        </button>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-2xl px-2 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <SheetHeader className="px-2 pb-2 text-left">
            <SheetTitle>More</SheetTitle>
          </SheetHeader>
          <div className="grid">
            {more.map(({ path, icon: Icon, label }) => (
              <Link
                key={path}
                to={path}
                onClick={() => setMoreOpen(false)}
                className={cn('flex min-h-[3rem] items-center gap-3 rounded-lg px-3 text-base', isActive(path) ? 'bg-accent font-semibold text-accent-foreground' : 'text-foreground')}
              >
                <Icon className="h-5 w-5 text-muted-foreground" />
                {label}
              </Link>
            ))}
            {isStaff && (
              <button type="button" onClick={openAssistant} className="flex min-h-[3rem] items-center gap-3 rounded-lg px-3 text-left text-base text-foreground">
                <Sparkles className="h-5 w-5 text-muted-foreground" />
                Ask the assistant
              </button>
            )}
            <a href={FEEDBACK_HREF} className="flex min-h-[3rem] items-center gap-3 rounded-lg px-3 text-base text-foreground">
              <MessageSquare className="h-5 w-5 text-muted-foreground" />
              Send feedback
            </a>
            <button type="button" onClick={logout} className="flex min-h-[3rem] items-center gap-3 rounded-lg px-3 text-left text-base text-destructive">
              <LogOut className="h-5 w-5" />
              Log out
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default AppShell;
