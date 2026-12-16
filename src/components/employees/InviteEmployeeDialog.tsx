import React, { useEffect, useState } from 'react';
import { Copy, Link2, Loader2, UserPlus } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { createInvite, inviteLink, listInvites } from '@/services/invites';
import { inviteState, isStaffRole, staffSeatsLeft } from '@/lib/subscription';
import { ROLE_LABELS } from '@/config/roles';
import type { Employee, UserRole } from '@/types';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';

const STAFF_ROLES: UserRole[] = ['user', 'manager', 'admin'];

interface Props {
  /** The hand-added employee to invite; the dialog is open while this is set. */
  employee: Employee | null;
  onOpenChange: (open: boolean) => void;
}

/**
 * Employees → "Invite to sign in" (admins): makes an invite link for someone
 * added by hand, with their name and email. When they join, their two
 * records become one (see employeeMerges in src/lib/team.ts).
 */
const InviteEmployeeDialog: React.FC<Props> = ({ employee, onOpenChange }) => {
  const { user } = useAuth();
  const { workspace, reloadWorkspace } = useWorkspace();
  const { toast } = useToast();
  const [role, setRole] = useState<UserRole>('user');
  const [link, setLink] = useState('');
  const [existing, setExisting] = useState(false);
  const [pendingStaff, setPendingStaff] = useState(0);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const email = (employee?.email ?? '').trim().toLowerCase();
  const workspaceId = workspace?.id ?? '';

  // Each time it opens: is there already a pending invite, and is there a staff place left?
  useEffect(() => {
    if (!employee || !workspaceId) return;
    let cancelled = false;
    setRole('user');
    setLink('');
    setExisting(false);
    setError('');
    setChecking(true);
    Promise.all([listInvites(workspaceId), reloadWorkspace()])
      .then(([invites]) => {
        if (cancelled) return;
        const now = new Date();
        const pending = invites.filter(i => inviteState(i, now) === 'pending');
        const mine = pending.find(i => i.email === email);
        if (mine) {
          setLink(inviteLink(mine.id));
          setExisting(true);
        }
        setPendingStaff(pending.filter(i => isStaffRole(i.role)).length);
      })
      .catch(err => {
        console.error('Error checking invites:', err);
        if (!cancelled) setError('Could not check existing invites. Please try again.');
      })
      .finally(() => !cancelled && setChecking(false));
    return () => { cancelled = true; };
    // Only when a different person is opened (reloadWorkspace changes the workspace).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employee?.id, workspaceId]);

  const create = async () => {
    if (!employee || !workspace || !user) return;
    setSaving(true);
    setError('');
    try {
      const invite = await createInvite({
        workspaceId: workspace.id,
        workspaceName: workspace.name,
        email,
        name: employee.name,
        role,
        invitedBy: user.id,
      });
      setLink(inviteLink(invite.id));
    } catch (err) {
      console.error('Create invite error:', err);
      setError('Could not create the invite. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast({ title: 'Link copied', description: 'You can also send it to them by chat.' });
    } catch {
      toast({ title: 'Copy this link', description: link });
    }
  };

  // From the freshly reloaded workspace (staff may have joined since sign-in).
  const planFull = staffSeatsLeft(workspace, pendingStaff) === 0;

  return (
    <Dialog open={!!employee} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite {employee?.name} to sign in</DialogTitle>
          <DialogDescription>
            We email {email} a link to set their password. When they join, this record and their login become one.
          </DialogDescription>
        </DialogHeader>

        {checking ? (
          <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : link ? (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              {existing
                ? 'They already have an invite waiting; it was emailed when it was made. You can also copy the link:'
                : 'Invite emailed. It can take a minute to arrive; ask them to check spam. You can also copy the link:'}
            </p>
            <div className="flex flex-col gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3 sm:flex-row sm:items-center">
              <Link2 className="h-4 w-4 shrink-0 text-primary" />
              <code className="min-w-0 flex-1 truncate text-xs">{link}</code>
              <Button type="button" size="sm" variant="outline" onClick={copy}>
                <Copy className="mr-2 h-4 w-4" /> Copy link
              </Button>
            </div>
          </div>
        ) : planFull ? (
          <p className="text-sm text-destructive">Your plan has no staff places left.</p>
        ) : (
          <div className="space-y-2">
            <Label>Role</Label>
            <Select value={role} onValueChange={v => setRole(v as UserRole)}>
              <SelectTrigger aria-label="Role"><SelectValue /></SelectTrigger>
              <SelectContent>
                {STAFF_ROLES.map(r => <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}

        <DialogFooter>
          {!checking && !link && !planFull ? (
            <Button onClick={create} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserPlus className="mr-2 h-4 w-4" />}
              Send invite
            </Button>
          ) : (
            <Button variant="outline" onClick={() => onOpenChange(false)}>Done</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default InviteEmployeeDialog;
