import React, { useState, useEffect, useRef } from 'react';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import { User, Users, Bell, Shield, Palette, Info, Sun, Moon, Monitor, Trash2, Mail, Lock, AlertCircle, Camera } from 'lucide-react';
import MainLayout from '@/components/layout/MainLayout';
import PageHeader from '@/components/ui/PageHeader';
import { useAuth } from '@/contexts/AuthContext';
import CompanySettings from '@/components/settings/CompanySettings';
import TeamInvites from '@/components/settings/TeamInvites';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { User as AppUser, UserRole } from '@/types';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ROLE_LABELS } from '@/config/roles';
import { useData } from '@/contexts/DataContext';

// Helper Component for User Rows
// onRemove is left out for the signed-in person's own row: nobody can remove
// themselves (firestore.rules), so a company always keeps an admin.
// onRoleChange is given only to admins, and not for their own row.
const STAFF_ROLE_CHOICES: UserRole[] = ['admin', 'manager', 'user'];
const StaffRow: React.FC<{
    user: AppUser;
    onRemove?: () => void;
    onRoleChange?: (role: UserRole) => void;
}> = ({ user, onRemove, onRoleChange }) => (
    <TableRow className="hover:bg-muted/20 transition-colors">
        <TableCell className="font-medium">
            <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary text-xs font-bold">
                    {user.name.charAt(0).toUpperCase()}
                </div>
                <div>
                    <p className="font-semibold">{user.name}</p>
                    <p className="text-[10px] text-muted-foreground md:hidden">{user.email}</p>
                </div>
            </div>
        </TableCell>
        <TableCell>
            {onRoleChange ? (
                <Select value={user.role} onValueChange={value => onRoleChange(value as UserRole)}>
                    <SelectTrigger className="h-8 w-[130px] text-xs" aria-label={`Role for ${user.name}`}>
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {STAFF_ROLE_CHOICES.map(r => <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>)}
                    </SelectContent>
                </Select>
            ) : (
            <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase font-bold ${user.role === 'admin' ? 'bg-red-100 text-red-700 dark:bg-red-900/30' :
                    user.role === 'manager' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30' :
                        user.role === 'user' ? 'bg-green-100 text-green-700 dark:bg-green-900/30' :
                            'bg-amber-100 text-amber-700 dark:bg-amber-900/30'
                }`}>
                {user.role === 'admin' ? 'Admin' :
                    user.role === 'manager' ? 'Manager' :
                        user.role === 'user' ? 'Employee' :
                            'Client'}
            </span>
            )}
        </TableCell>
        <TableCell className="text-muted-foreground text-sm hidden md:table-cell">{user.email}</TableCell>
        <TableCell className="text-right">
            {onRemove ? (
                <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:bg-destructive/10"
                    onClick={(e) => {
                        e.stopPropagation();
                        onRemove();
                    }}
                >
                    <Trash2 className="h-4 w-4 mr-2" />
                    <span className="hidden sm:inline">Revoke Access</span>
                    <span className="sm:hidden text-xs">Del</span>
                </Button>
            ) : (
                <span className="text-xs text-muted-foreground">You</span>
            )}
        </TableCell>
    </TableRow>
);

// Settings Page Component
const Settings: React.FC = () => {
    const { user, allUsers, removeUser, changeRole, updateProfile, updateAvatar, updatePassword } = useAuth();
    const { employees, deleteEmployee, updateEmployee } = useData();
    const { toast } = useToast();
    const { reloadWorkspace } = useWorkspace();
    const avatarInputRef = useRef<HTMLInputElement>(null);
    const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(() => {
        return (localStorage.getItem('crm-theme') as 'light' | 'dark' | 'system') || 'system';
    });

    // Profile & Password States
    const [profileName, setProfileName] = useState(user?.name || '');
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmNewPassword, setConfirmNewPassword] = useState('');
    const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);
    const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
    const [isChangingPassword, setIsChangingPassword] = useState(false);

    useEffect(() => {
        if (user) setProfileName(user.name);
    }, [user]);

    useEffect(() => {
        const root = window.document.documentElement;
        root.classList.remove('light', 'dark');

        if (theme === 'system') {
            const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
            root.classList.add(systemTheme);
        } else {
            root.classList.add(theme);
        }
        localStorage.setItem('crm-theme', theme);
    }, [theme]);

    const handleUpdateProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsUpdatingProfile(true);
        const success = await updateProfile(profileName, user?.email || '');
        if (success) {
            toast({
                title: "Profile Updated",
                description: "Your changes have been saved successfully.",
            });
        } else {
            toast({
                title: "Not saved",
                description: "Your profile could not be saved. Check your connection and try again.",
                variant: "destructive",
            });
        }
        setIsUpdatingProfile(false);
    };

    const handleChangePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        if (newPassword.length < 8) {
            toast({ title: "Password too short", description: "Use at least 8 characters for your new password.", variant: "destructive" });
            return;
        }
        if (newPassword !== confirmNewPassword) {
            toast({
                title: "Error",
                description: "New passwords do not match.",
                variant: "destructive"
            });
            return;
        }
        setIsChangingPassword(true);
        const problem = await updatePassword(currentPassword, newPassword);
        if (!problem) {
            toast({
                title: "Password Changed",
                description: "Your security credentials have been updated.",
            });
            setCurrentPassword('');
            setNewPassword('');
            setConfirmNewPassword('');
        } else {
            toast({
                title: "Change Failed",
                description: problem,
                variant: "destructive"
            });
        }
        setIsChangingPassword(false);
    };

    const handleRoleChange = async (target: AppUser, role: UserRole) => {
        if (role === target.role) return;
        try {
            await changeRole(target.id, role);
            toast({ title: "Role changed", description: `${target.name} is now ${ROLE_LABELS[role]}.` });
        } catch (err) {
            console.error('Changing role failed', err);
            toast({ title: "Role not changed", description: "Something went wrong. Try again.", variant: "destructive" });
        }
    };

    // Removing access or wiping an employee record asks first, in the app's own dialog.
    const [pendingAction, setPendingAction] = useState<{ kind: 'revoke' | 'wipe'; id: string; name: string } | null>(null);
    const handleRemoveUser = (id: string, name: string) => setPendingAction({ kind: 'revoke', id, name });
    const handleDeleteEmployeeRecord = (id: string, name: string) => setPendingAction({ kind: 'wipe', id, name });

    const revokeAccess = async (id: string, name: string) => {
        try {
            const success = await removeUser(id);
            if (success) {
                // Their employee record stays (history), marked inactive.
                if (employees.some(e => e.id === id)) {
                    await updateEmployee(id, { status: 'inactive' }).catch(err =>
                        console.error('Could not mark the employee record inactive:', err));
                }
                // Staff count on the plan may have changed.
                await reloadWorkspace();
                toast({ title: "User Removed", description: `${name} has been removed from the company.` });
            } else {
                toast({
                    title: "Action Restricted",
                    description: `Cannot remove ${name}. This account is protected or doesn't exist.`,
                    variant: "destructive"
                });
            }
        } catch (err) {
            console.error('Removing access failed', err);
            toast({ title: "Not removed", description: "Something went wrong while removing access. Try again.", variant: "destructive" });
        }
    };

    const wipeEmployeeRecord = async (id: string) => {
        try {
            await deleteEmployee(id);
            toast({ title: "Employee record deleted", description: "The employee's record has been deleted." });
        } catch (err) {
            console.error('Deleting the employee record failed', err);
            toast({ title: "Not deleted", description: "The employee record could not be deleted. Try again.", variant: "destructive" });
        }
    };

    const runPendingAction = async () => {
        if (!pendingAction) return;
        const { kind, id, name } = pendingAction;
        setPendingAction(null);
        if (kind === 'revoke') await revokeAccess(id, name);
        else await wipeEmployeeRecord(id);
    };

    const isAdmin = user?.role === 'admin';

    return (
        <MainLayout>
            <div className="flex flex-col gap-6 animate-fade-in pb-10">
                <PageHeader
                    title="Settings"
                    description="Manage your account preferences and application settings."
                />

                <div className="grid gap-8 mt-4 grid-cols-1 xl:grid-cols-3">
                    {/* Main Settings Column */}
                    <div className="xl:col-span-2 space-y-8">

                        {/* Company name, logo, colour, divisions (managers: read-only) */}
                        {(isAdmin || user?.role === 'manager') && <CompanySettings />}

                        {/* Admin-only Panel */}
                        {isAdmin && (
                            <Card className="overflow-hidden border-2 border-primary/20 shadow-lg animate-slide-up">
                                <CardHeader className="bg-primary/5 border-b">
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <CardTitle className="flex items-center gap-2 text-primary">
                                                <Shield className="h-5 w-5" />
                                                Administrative Controls
                                            </CardTitle>
                                            <CardDescription className="text-muted-foreground font-medium">
                                                Manage system users, access roles, and platform portals.
                                            </CardDescription>
                                        </div>
                                    </div>
                                </CardHeader>
                                <CardContent className="p-0">
                                    <Tabs defaultValue="access" className="w-full">
                                        <div className="bg-muted/30 px-6 py-2 border-b">
                                            <TabsList className="bg-transparent gap-6">
                                                <TabsTrigger
                                                    value="access"
                                                    className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none px-0 h-10 transition-all"
                                                >
                                                    Team
                                                </TabsTrigger>
                                                <TabsTrigger
                                                    value="staff"
                                                    className="data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none px-0 h-10 transition-all"
                                                >
                                                    Staff Offboarding
                                                </TabsTrigger>
                                            </TabsList>
                                        </div>

                                        <TabsContent value="access" className="p-6 space-y-10 m-0">
                                            {/* Invite staff and clients by link */}
                                            <TeamInvites />

                                            {/* Access Tables Split by System/Client */}
                                            <div className="space-y-12 pb-4">
                                                {/* Staff Table */}
                                                <div className="space-y-4">
                                                    <div className="flex items-center justify-between">
                                                        <h4 className="text-lg font-bold flex items-center gap-2">
                                                            <Shield className="h-5 w-5 text-primary" />
                                                            System Access (Staff)
                                                        </h4>
                                                        <span className="text-xs bg-primary/10 text-primary px-3 py-1 rounded-full font-bold uppercase">
                                                            {allUsers.filter(u => u.role !== 'client').length} Active Staff
                                                        </span>
                                                    </div>
                                                    <div className="border rounded-xl bg-card overflow-hidden">
                                                        <Table>
                                                            <TableHeader>
                                                                <TableRow className="bg-muted/50">
                                                                    <TableHead>System User</TableHead>
                                                                    <TableHead>Role</TableHead>
                                                                    <TableHead className="hidden md:table-cell">Login Email</TableHead>
                                                                    <TableHead className="text-right">Actions</TableHead>
                                                                </TableRow>
                                                            </TableHeader>
                                                            <TableBody>
                                                                {allUsers.filter(u => u.role !== 'client').map((u) => (
                                                                    <StaffRow
                                                                        key={u.id}
                                                                        user={u}
                                                                        onRemove={u.id === user?.id ? undefined : () => handleRemoveUser(u.id, u.name)}
                                                                        onRoleChange={isAdmin && u.id !== user?.id ? role => handleRoleChange(u, role) : undefined}
                                                                    />
                                                                ))}
                                                            </TableBody>
                                                        </Table>
                                                    </div>
                                                </div>

                                                {/* Client Table */}
                                                <div className="space-y-4">
                                                    <div className="flex items-center justify-between">
                                                        <h4 className="text-lg font-bold flex items-center gap-2">
                                                            <Lock className="h-5 w-5 text-amber-500" />
                                                            External Access (Clients)
                                                        </h4>
                                                        <span className="text-xs bg-amber-500/10 text-amber-600 px-3 py-1 rounded-full font-bold uppercase">
                                                            {allUsers.filter(u => u.role === 'client').length} Client Gateways
                                                        </span>
                                                    </div>
                                                    <div className="border rounded-xl bg-card overflow-hidden">
                                                        <Table>
                                                            <TableHeader>
                                                                <TableRow className="bg-muted/50">
                                                                    <TableHead>Client User</TableHead>
                                                                    <TableHead>Role</TableHead>
                                                                    <TableHead className="hidden md:table-cell">Login Email</TableHead>
                                                                    <TableHead className="text-right">Actions</TableHead>
                                                                </TableRow>
                                                            </TableHeader>
                                                            <TableBody>
                                                                {allUsers.filter(u => u.role === 'client').length === 0 ? (
                                                                    <TableRow>
                                                                        <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">No external client accounts registered.</TableCell>
                                                                    </TableRow>
                                                                ) : (
                                                                    allUsers.filter(u => u.role === 'client').map((u) => (
                                                                        <StaffRow key={u.id} user={u} onRemove={u.id === user?.id ? undefined : () => handleRemoveUser(u.id, u.name)} />
                                                                    ))
                                                                )}
                                                            </TableBody>
                                                        </Table>
                                                    </div>
                                                </div>
                                            </div>
                                        </TabsContent>

                                        <TabsContent value="staff" className="p-6 m-0">
                                            <div className="space-y-6">
                                                <div className="p-4 bg-destructive/5 border border-destructive/20 rounded-xl">
                                                    <p className="text-sm font-semibold text-destructive flex items-center gap-2">
                                                        <AlertCircle className="h-4 w-4" />
                                                        Resigned Staff Data Management
                                                    </p>
                                                    <p className="text-xs text-muted-foreground mt-1">
                                                        Use this section to permanently wipe employee records when they resign. This is separate from revoking their login access.
                                                    </p>
                                                </div>
                                                <div className="border rounded-xl overflow-hidden shadow-sm">
                                                    <Table>
                                                        <TableHeader>
                                                            <TableRow className="bg-muted/50">
                                                                <TableHead>Full Name</TableHead>
                                                                <TableHead>Position</TableHead>
                                                                <TableHead>Join Date</TableHead>
                                                                <TableHead className="text-right">Wipe Record</TableHead>
                                                            </TableRow>
                                                        </TableHeader>
                                                        <TableBody>
                                                            {employees.length === 0 ? (
                                                                <TableRow><TableCell colSpan={4} className="text-center py-10">No employee records found.</TableCell></TableRow>
                                                            ) : (
                                                                employees.map((emp) => (
                                                                    <TableRow key={emp.id} className="hover:bg-muted/20">
                                                                        <TableCell className="font-bold">{emp.name}</TableCell>
                                                                        <TableCell className="text-sm">{emp.position}</TableCell>
                                                                        <TableCell className="text-xs text-muted-foreground">{emp.joinDate}</TableCell>
                                                                        <TableCell className="text-right">
                                                                            {/* A current login's record is recreated from the login, so remove the person in Team first. */}
                                                                            {allUsers.some(u => u.id === emp.id) ? (
                                                                                <span className="text-xs text-muted-foreground">Has a login: remove them in Team first</span>
                                                                            ) : (
                                                                                <Button
                                                                                    variant="outline"
                                                                                    size="sm"
                                                                                    className="text-destructive hover:bg-destructive hover:text-white border-destructive/30"
                                                                                    onClick={() => handleDeleteEmployeeRecord(emp.id, emp.name)}
                                                                                >
                                                                                    <Trash2 className="h-4 w-4 md:mr-2" />
                                                                                    <span className="hidden md:inline">Wipe Employee Data</span>
                                                                                </Button>
                                                                            )}
                                                                        </TableCell>
                                                                    </TableRow>
                                                                ))
                                                            )}
                                                        </TableBody>
                                                    </Table>
                                                </div>
                                            </div>
                                        </TabsContent>

                                    </Tabs>
                                </CardContent>
                            </Card>
                        )}

                        {/* Profile Section */}
                        <Card className="overflow-hidden border-2 transition-all hover:border-primary/20">
                            <CardHeader className="bg-muted/30">
                                <CardTitle className="flex items-center gap-2">
                                    <User className="h-5 w-5 text-primary" />
                                    Profile Information
                                </CardTitle>
                                <CardDescription>
                                    Your account details and personal appearance settings.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="pt-6 space-y-6">
                                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6 pb-6 border-b border-border">
                                    <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/10 text-primary text-3xl font-bold overflow-hidden">
                                        {user?.avatar ? (
                                            <img src={user.avatar} alt={profileName} className="h-full w-full object-cover" />
                                        ) : (
                                            profileName.charAt(0).toUpperCase()
                                        )}
                                    </div>
                                    <div className="space-y-1">
                                        <h3 className="text-xl font-bold">{profileName}</h3>
                                        <p className="text-sm text-muted-foreground">{user?.email}</p>
                                        <div className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary capitalize mt-1">
                                            {user ? ROLE_LABELS[user.role] : ''}
                                        </div>
                                    </div>
                                    <input
                                      ref={avatarInputRef}
                                      type="file"
                                      className="hidden"
                                      accept=".jpg,.jpeg,.png,.gif,.webp"
                                      onChange={async (e) => {
                                        const file = e.target.files?.[0];
                                        if (file) {
                                          setIsUploadingAvatar(true);
                                          const url = await updateAvatar(file);
                                          if (url) {
                                            toast({
                                              title: 'Avatar updated',
                                              description: 'Your profile picture has been changed.',
                                            });
                                          } else {
                                            toast({
                                              title: 'Upload failed',
                                              description: 'Failed to upload avatar. Please try again.',
                                              variant: 'destructive',
                                            });
                                          }
                                          setIsUploadingAvatar(false);
                                        }
                                        if (avatarInputRef.current) avatarInputRef.current.value = '';
                                      }}
                                    />
                                    <Button variant="outline" className="sm:ml-auto" onClick={() => avatarInputRef.current?.click()} disabled={isUploadingAvatar}>
                                      <Camera className="h-4 w-4 mr-2" />
                                      {isUploadingAvatar ? 'Uploading...' : 'Change Avatar'}
                                    </Button>
                                </div>

                                <form onSubmit={handleUpdateProfile} className="space-y-6">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <div className="space-y-2">
                                            <Label htmlFor="full-name">Full Name</Label>
                                            <Input
                                                id="full-name"
                                                value={profileName}
                                                onChange={e => setProfileName(e.target.value)}
                                                placeholder="Your Name"
                                                required
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="email-display">Email Address</Label>
                                            <Input id="email-display" defaultValue={user?.email || ''} disabled className="bg-muted cursor-not-allowed" />
                                            <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                                                <Info className="h-3 w-3" />
                                                Email changes require administrative approval.
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex justify-end pt-4">
                                        <Button type="submit" className="gradient-primary text-primary-foreground" disabled={isUpdatingProfile}>
                                            {isUpdatingProfile ? 'Saving...' : 'Update Profile'}
                                        </Button>
                                    </div>
                                </form>
                            </CardContent>
                        </Card>

                        {/* Notifications Section (tender emails: staff only) */}
                        {user?.role !== 'client' && (
                        <Card className="overflow-hidden border-2 transition-all hover:border-primary/20">
                            <CardHeader className="bg-muted/30">
                                <CardTitle className="flex items-center gap-2">
                                    <Bell className="h-5 w-5 text-primary" />
                                    Notification Preferences
                                </CardTitle>
                                <CardDescription>
                                    Control how and when you receive alerts from the system.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="pt-6 space-y-6">
                                <div className="flex items-center justify-between p-4 rounded-xl bg-muted/20 border border-border">
                                    <div className="space-y-1">
                                        <p className="font-semibold text-base flex items-center gap-2">
                                            Email Alerts System
                                        </p>
                                        <p className="text-sm text-muted-foreground pr-4">
                                            The CRM emails the people assigned to a tender when it is given to them, and again 7, 3 and 1 days before it closes (at 8 am UAE time) while it is still running. Make sure everyone has an email on the Employees page.
                                        </p>
                                    </div>
                                </div>

                            </CardContent>
                        </Card>
                        )}
                    </div>

                    {/* Right Column: Security & Appearance */}
                    <div className="space-y-6">
                        {/* Appearance Section */}
                        <Card className="overflow-hidden border-2 transition-all hover:border-primary/20">
                            <CardContent className="p-4 space-y-4">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2 text-sm font-bold">
                                        <Palette className="h-4 w-4 text-primary" />
                                        App Theme
                                    </div>
                                    <Select value={theme} onValueChange={(value) => setTheme(value as typeof theme)}>
                                        <SelectTrigger className="w-[120px] h-8 text-xs">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="light">Light Mode</SelectItem>
                                            <SelectItem value="dark">Dark Mode</SelectItem>
                                            <SelectItem value="system">System</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Security Section */}
                        <Card className="overflow-hidden border-2 transition-all hover:border-primary/20">
                            <CardHeader className="bg-muted/30 pb-4">
                                <CardTitle className="flex items-center gap-2 text-base">
                                    <Shield className="h-5 w-5 text-primary" />
                                    Security & Access
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="pt-6 space-y-4">
                                <div className="space-y-4">

                                    <Dialog>
                                        <DialogTrigger asChild>
                                            <Button variant="outline" className="w-full justify-start text-sm gap-2">
                                                <Lock className="h-4 w-4" />
                                                Change Security Password
                                            </Button>
                                        </DialogTrigger>
                                        <DialogContent className="sm:max-w-[425px]">
                                            <form onSubmit={handleChangePassword}>
                                                <DialogHeader>
                                                    <DialogTitle>Update Password</DialogTitle>
                                                    <DialogDescription>
                                                        Ensure your account is protected with a strong, unique password.
                                                    </DialogDescription>
                                                </DialogHeader>
                                                <div className="grid gap-4 py-6">
                                                    <div className="space-y-2">
                                                        <Label htmlFor="current">Current Password</Label>
                                                        <Input
                                                            id="current"
                                                            type="password"
                                                            value={currentPassword}
                                                            onChange={e => setCurrentPassword(e.target.value)}
                                                            required
                                                        />
                                                    </div>
                                                    <Separator className="my-2" />
                                                    <div className="space-y-2">
                                                        <Label htmlFor="new">New Password</Label>
                                                        <Input
                                                            id="new"
                                                            type="password"
                                                            value={newPassword}
                                                            onChange={e => setNewPassword(e.target.value)}
                                                            required
                                                        />
                                                    </div>
                                                    <div className="space-y-2">
                                                        <Label htmlFor="confirm">Confirm New Password</Label>
                                                        <Input
                                                            id="confirm"
                                                            type="password"
                                                            value={confirmNewPassword}
                                                            onChange={e => setConfirmNewPassword(e.target.value)}
                                                            required
                                                        />
                                                    </div>
                                                </div>
                                                <DialogFooter>
                                                    <Button type="submit" className="gradient-primary text-primary-foreground w-full" disabled={isChangingPassword}>
                                                        {isChangingPassword ? "Updating..." : "Update Security Credentials"}
                                                    </Button>
                                                </DialogFooter>
                                            </form>
                                        </DialogContent>
                                    </Dialog>

                                </div>

                            </CardContent>
                        </Card>
                    </div>
                </div>
            </div>
            <DeleteConfirmDialog
                open={!!pendingAction}
                onOpenChange={(open) => { if (!open) setPendingAction(null); }}
                title={pendingAction?.kind === 'revoke' ? `Remove ${pendingAction?.name ?? ''}?` : `Delete ${pendingAction?.name ?? ''}'s record?`}
                description={pendingAction?.kind === 'revoke'
                    ? 'They lose access to the company straight away. Their employee record stays, marked inactive.'
                    : 'Their employee record is deleted for good. This is for people who have left. It cannot be undone.'}
                onConfirm={runPendingAction}
            />
        </MainLayout>
    );
};

export default Settings;


