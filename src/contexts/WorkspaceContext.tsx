import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Building2, LogOut, MailCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { getWorkspace, subscribeWorkspace, updateWorkspace as saveWorkspace } from '@/services/firestore';
import { brandThemeCss } from '@/lib/workspace';
import { msUntilAccessChange, workspaceAccess, type WorkspaceAccess } from '@/lib/subscription';
import { Button } from '@/components/ui/button';
import { FullPageLoader } from '@/components/ProtectedRoute';
import type { Division, Workspace } from '@/types';

type WorkspaceUpdate = Partial<Pick<Workspace, 'name' | 'logoUrl' | 'brandColor' | 'divisions'>>;

interface WorkspaceContextType {
  /** The signed-in user's company. Null while signed out or loading. */
  workspace: Workspace | null;
  /** Shortcut for workspace.id; '' while signed out. */
  workspaceId: string;
  divisions: Division[];
  divisionById: (id?: string) => Division | undefined;
  /** Saves settings (admins only, see firestore.rules) and updates the UI. */
  updateWorkspace: (data: WorkspaceUpdate) => Promise<void>;
  /** Plan state: trial days left, and whether writes are allowed (read-only otherwise). */
  access: WorkspaceAccess;
  /** Re-reads the workspace (e.g. after staffCount changed). */
  reloadWorkspace: () => Promise<void>;
  loading: boolean;
}

const WorkspaceContext = createContext<WorkspaceContextType | undefined>(undefined);

// Re-theme the app to the company's brand colour. The rules go in their own
// <style> tag (not inline styles) so light and dark mode each get their own
// values; being unlayered, they override the @layer base defaults in index.css.
const BRAND_STYLE_ID = 'workspace-brand-theme';
const applyBrandColor = (hex?: string) => {
  const css = brandThemeCss(hex);
  let tag = document.getElementById(BRAND_STYLE_ID);
  if (!css) {
    tag?.remove();
    return;
  }
  if (!tag) {
    tag = document.createElement('style');
    tag.id = BRAND_STYLE_ID;
    document.head.appendChild(tag);
  }
  tag.textContent = css;
};

// Shown to a signed-in account that isn't linked to any company, instead of
// an empty CRM that would fail on every request. If the account signed up a
// company or accepted an invite and has since confirmed its email, this
// finishes that first (the person just signs in after clicking the link).
type FinishState = 'checking' | 'none' | 'unconfirmed' | 'sent' | { error: string };

const NoWorkspace: React.FC<{ email?: string; onLogout: () => void }> = ({ email, onLogout }) => {
  const { finishPendingSignup } = useAuth();
  const [state, setState] = useState<FinishState>('checking');

  const attempt = useCallback(async (sendAgain = false) => {
    setState('checking');
    const result = await finishPendingSignup(sendAgain);
    if (result === true) return; // the session reloads with the new company
    if (result === 'unconfirmed') setState(sendAgain ? 'sent' : 'unconfirmed');
    else if (result === 'none') setState('none');
    else setState({ error: result });
  }, [finishPendingSignup]);

  useEffect(() => {
    attempt();
  }, [attempt]);

  if (state === 'checking') return <FullPageLoader />;

  const who = email ? <span className="font-medium text-foreground">{email}</span> : 'this address';
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="max-w-md space-y-4 rounded-xl border bg-card p-8 text-center shadow-card">
        {state === 'unconfirmed' || state === 'sent' ? (
          <>
            <MailCheck className="mx-auto h-10 w-10 text-primary" />
            <h1 className="text-xl font-semibold text-foreground">Confirm your email to finish</h1>
            <p className="text-sm text-muted-foreground">
              We sent a link to {who}. Click it, then come back and continue. Check your spam folder if it isn't there.
            </p>
            {state === 'sent' && <p className="text-sm text-primary">Sent again.</p>}
            <div className="flex flex-col gap-2">
              <Button onClick={() => attempt()}>I've confirmed, continue</Button>
              <Button variant="ghost" onClick={() => attempt(true)}>Send the email again</Button>
            </div>
          </>
        ) : (
          <>
            <Building2 className="mx-auto h-10 w-10 text-muted-foreground" />
            <h1 className="text-xl font-semibold text-foreground">
              {/* An error here is usually the connection, not a missing company. */}
              {typeof state === 'object' ? "We couldn't load your account" : "Your account isn't linked to a company"}
            </h1>
            <p className="text-sm text-muted-foreground">
              {typeof state === 'object'
                ? state.error
                : <>{email ? <>{who} is signed in, but </> : 'This account '}has no company workspace yet. Ask your company's administrator to invite you from Settings.</>}
            </p>
            {typeof state === 'object' && <Button onClick={() => attempt()}>Try again</Button>}
          </>
        )}
        <Button variant="outline" onClick={onLogout}>
          <LogOut className="mr-2 h-4 w-4" /> Sign out
        </Button>
      </div>
    </div>
  );
};

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading: authLoading, logout } = useAuth();
  const wsId = user?.workspaceId || '';
  // Remember which workspace id the loaded data belongs to, so "loading" is
  // true from the very first render after sign-in (no flash of NoWorkspace).
  const [loaded, setLoaded] = useState<{ forId: string; workspace: Workspace | null }>({ forId: '', workspace: null });
  const loading = authLoading || (!!wsId && loaded.forId !== wsId);
  const workspace = wsId && loaded.forId === wsId ? loaded.workspace : null;

  // Live, so a suspension or a trial extension shows without a reload.
  useEffect(() => {
    if (authLoading || !wsId) return;
    return subscribeWorkspace(
      wsId,
      ws => setLoaded({ forId: wsId, workspace: ws }),
      error => {
        console.error('Error loading workspace:', error);
        // Before the first load this shows the "couldn't load" page; after it,
        // keep what we have rather than throwing the person out mid-task.
        setLoaded(prev => (prev.forId === wsId ? prev : { forId: wsId, workspace: null }));
      },
    );
  }, [authLoading, wsId]);

  // Re-check access as time passes: when the trial ends (the app turns
  // read-only there and then) and when "N days left" ticks down. Timers pause
  // while a computer sleeps, so also re-check when the tab comes back.
  const [now, setNow] = useState(() => new Date());
  const delay = msUntilAccessChange(workspace, now);
  useEffect(() => {
    // setTimeout can't wait longer than about 24.8 days, so cap it at a day.
    const timer = delay === null ? undefined : window.setTimeout(() => setNow(new Date()), Math.min(delay, 24 * 60 * 60 * 1000));
    const recheck = () => { if (document.visibilityState === 'visible') setNow(new Date()); };
    document.addEventListener('visibilitychange', recheck);
    window.addEventListener('focus', recheck);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', recheck);
      window.removeEventListener('focus', recheck);
    };
  }, [delay]);

  useEffect(() => {
    applyBrandColor(workspace?.brandColor);
  }, [workspace?.brandColor]);

  const updateWorkspace = useCallback(async (data: WorkspaceUpdate) => {
    if (!wsId) throw new Error('No workspace');
    await saveWorkspace(wsId, data);
    setLoaded(prev => (prev.forId === wsId && prev.workspace
      ? { ...prev, workspace: { ...prev.workspace, ...data } }
      : prev));
  }, [wsId]);

  const reloadWorkspace = useCallback(async () => {
    if (!wsId) return;
    const ws = await getWorkspace(wsId);
    setLoaded({ forId: wsId, workspace: ws });
  }, [wsId]);

  const value = useMemo<WorkspaceContextType>(() => {
    const divisions = workspace?.divisions ?? [];
    return {
      workspace,
      workspaceId: workspace?.id ?? '',
      divisions,
      divisionById: (id?: string) => (id ? divisions.find(d => d.id === id) : undefined),
      updateWorkspace,
      access: workspaceAccess(workspace, now),
      reloadWorkspace,
      loading,
    };
  }, [workspace, updateWorkspace, reloadWorkspace, loading, now]);

  if (user && !authLoading) {
    if (loading) return <FullPageLoader />;
    if (!workspace) return <NoWorkspace email={user.email} onLogout={logout} />;
  }

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
};

export const useWorkspace = () => {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error('useWorkspace must be used within a WorkspaceProvider');
  }
  return context;
};
