import React, { useState, useMemo } from 'react';
import AppRows from '@/components/app/AppRows';
import { AppActionSheet, AppSearchBar } from '@/components/app/AppListParts';
import { useAppMode } from '@/hooks/use-app-mode';
import { showDate } from '@/lib/dates';
import LoadError from '@/components/ui/LoadError';
import { Phone, Calendar, Briefcase, UserCheck, UserPlus, Pencil, Trash2, Eye, Mail, Building } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import MainLayout from '@/components/layout/MainLayout';
import PageHeader from '@/components/ui/PageHeader';
import StatusBadge from '@/components/ui/StatusBadge';
import SearchInput from '@/components/ui/SearchInput';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import EmployeeForm, { type EmployeeFormData } from '@/components/forms/EmployeeForm';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import InviteEmployeeDialog from '@/components/employees/InviteEmployeeDialog';
import { Employee } from '@/types';
import { toast } from '@/hooks/use-toast';

const Employees: React.FC = () => {
  const { user, allUsers } = useAuth();
  const { employees: employeesList, loading, addEmployee, updateEmployee, deleteEmployee, loadErrors } = useData();
  const [searchQuery, setSearchQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [employeeToDelete, setEmployeeToDelete] = useState<Employee | null>(null);
  const [detailEmployee, setDetailEmployee] = useState<Employee | null>(null);
  const [inviting, setInviting] = useState<Employee | null>(null);
  const appMode = useAppMode();
  const [actionsFor, setActionsFor] = useState<Employee | null>(null);
  const { access } = useWorkspace();

  // Hooks must run on every render, so compute before any early return.
  const filteredEmployees = useMemo(() => {
    if (!searchQuery) return employeesList;
    const query = searchQuery.toLowerCase();
    return employeesList.filter(e =>
      (e.name || '').toLowerCase().includes(query) ||
      (e.email || '').toLowerCase().includes(query) ||
      (e.department || '').toLowerCase().includes(query) ||
      (e.position || '').toLowerCase().includes(query)
    );
  }, [searchQuery, employeesList]);

  if (user?.role !== 'admin' && user?.role !== 'manager') {
    return <Navigate to="/" replace />;
  }

  // Admins can invite someone added by hand who has an email and no login yet.
  const canInvite = (employee: Employee) => {
    const email = (employee.email || '').trim().toLowerCase();
    return user?.role === 'admin' && access.canWrite && !employee.userId && !!email
      && !allUsers.some(u => (u.email || '').toLowerCase() === email);
  };

  const activeCount = employeesList.filter(e => e.status === 'active').length;
  const departments = [...new Set(employeesList.map(e => e.department))];

  const handleEdit = (employee: Employee) => {
    setEditingEmployee(employee);
    setFormOpen(true);
  };

  const handleDelete = (employee: Employee) => {
    setEmployeeToDelete(employee);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (employeeToDelete) {
      try {
        await deleteEmployee(employeeToDelete.id);
        toast({
          title: 'Employee deleted',
          description: `"${employeeToDelete.name}" has been removed successfully.`,
        });
        setEmployeeToDelete(null);
      } catch (error) {
        toast({
          title: 'Error',
          description: 'Failed to delete employee.',
          variant: 'destructive',
        });
      }
    }
  };

  const handleFormSubmit = async (data: EmployeeFormData) => {
    try {
      if (editingEmployee) {
        await updateEmployee(editingEmployee.id, data);
        toast({
          title: 'Employee updated',
          description: `"${data.name}" has been updated successfully.`,
        });
      } else {
        await addEmployee(data as Omit<Employee, 'id'>);
        toast({
          title: 'Employee added',
          description: `"${data.name}" has been added successfully.`,
        });
      }
      setEditingEmployee(null);
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to save employee.',
        variant: 'destructive',
      });
    }
  };

  const handleOpenForm = () => {
    setEditingEmployee(null);
    setFormOpen(true);
  };

  return (
    <MainLayout>
      <PageHeader
        title="Employees"
        description="Manage your team members"
        action={
          <Button className="gradient-primary text-primary-foreground" onClick={handleOpenForm}>
            + Add Employee
          </Button>
        }
      />

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="rounded-xl border bg-card p-5 shadow-card animate-fade-in">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
              <UserCheck className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{employeesList.length}</p>
              <p className="text-sm text-muted-foreground">Total Employees</p>
            </div>
          </div>
        </div>
        <div className="rounded-xl border bg-card p-5 shadow-card animate-fade-in">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-success/10">
              <UserCheck className="h-5 w-5 text-success" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{activeCount}</p>
              <p className="text-sm text-muted-foreground">Active</p>
            </div>
          </div>
        </div>
        <div className="rounded-xl border bg-card p-5 shadow-card animate-fade-in">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-info/10">
              <Briefcase className="h-5 w-5 text-info" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{departments.length}</p>
              <p className="text-sm text-muted-foreground">Departments</p>
            </div>
          </div>
        </div>
        <div className="rounded-xl border bg-card p-5 shadow-card animate-fade-in">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted">
              <UserCheck className="h-5 w-5 text-muted-foreground" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{employeesList.length - activeCount}</p>
              <p className="text-sm text-muted-foreground">Inactive</p>
            </div>
          </div>
        </div>
      </div>

      {appMode ? (
        <>
          <AppSearchBar value={searchQuery} onChange={setSearchQuery} placeholder="Search employees..." />
          <AppRows
            empty={loadErrors.employees ? <LoadError what="employees" /> : 'No employees match your search.'}
            items={filteredEmployees.map(employee => ({
              key: employee.id,
              title: employee.name,
              lines: [[employee.position, employee.department].filter(Boolean).join(', '), <StatusBadge status={employee.status} variant="employee" />],
              onClick: () => setActionsFor(employee),
            }))}
          />
          <AppActionSheet
            open={!!actionsFor}
            onOpenChange={open => !open && setActionsFor(null)}
            title={actionsFor?.name ?? ''}
            subtitle={actionsFor?.email}
            actions={actionsFor ? [
              { label: 'Details', onSelect: () => setDetailEmployee(actionsFor) },
              { label: 'Edit', onSelect: () => handleEdit(actionsFor) },
              ...(canInvite(actionsFor) ? [{ label: 'Invite to sign in', onSelect: () => setInviting(actionsFor) }] : []),
              // Someone with a login is removed in Settings → Team instead.
              ...(actionsFor.userId && allUsers.some(u => u.id === actionsFor.id) ? [] : [{ label: 'Delete', onSelect: () => handleDelete(actionsFor), destructive: true }]),
            ] : []}
          />
        </>
      ) : (
        <>
      {/* Search - Single row */}
      <div className="flex items-center gap-3 mb-6">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search employees by name, email, department..."
          className="w-full sm:w-96"
        />
      </div>

      {/* Employees Table */}
      <div className="rounded-xl border bg-card shadow-card overflow-hidden animate-slide-up">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>Employee</TableHead>
                <TableHead className="hidden md:table-cell">Department</TableHead>
                <TableHead className="hidden lg:table-cell">Position</TableHead>
                <TableHead className="hidden lg:table-cell">Contact</TableHead>
                <TableHead className="hidden md:table-cell">Join Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredEmployees.map((employee) => (
                <TableRow key={employee.id} className="hover:bg-muted/30 transition-colors cursor-pointer" onClick={() => setDetailEmployee(employee)}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary font-semibold">
                        {employee.name.charAt(0)}
                      </div>
                      <div>
                        <p className="font-medium text-foreground">{employee.name}</p>
                        <p className="text-sm text-muted-foreground">{employee.email}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <div className="flex items-center gap-2">
                      <Briefcase className="h-4 w-4 text-muted-foreground" />
                      {employee.department}
                    </div>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell text-muted-foreground">{employee.position}</TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <div className="flex items-center gap-2">
                      <Phone className="h-4 w-4 text-muted-foreground" />
                      {employee.phone}
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      {showDate(employee.joinDate)}
                    </div>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={employee.status} variant="employee" />
                  </TableCell>
                  {/* The buttons here open their own dialogs, not the row's details. */}
                  <TableCell onClick={e => e.stopPropagation()}>
                    <div className="flex items-center gap-1">
                      <Button variant="outline" size="sm" onClick={() => handleEdit(employee)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      {canInvite(employee) && (
                        <Button variant="outline" size="sm" onClick={() => setInviting(employee)} aria-label={`Invite ${employee.name} to sign in`} title="Invite to sign in">
                          <UserPlus className="h-4 w-4" />
                        </Button>
                      )}
                      {employee.userId && allUsers.some(u => u.id === employee.id) ? (
                        // Linked to a login: remove the person in Settings → Team instead.
                        <span className="px-2 text-[10px] font-medium uppercase text-muted-foreground" title="Has a login: remove them in Settings → Team">Login</span>
                      ) : (
                        <Button variant="outline" size="sm" onClick={() => handleDelete(employee)} className="text-destructive hover:text-destructive">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {filteredEmployees.length === 0 && (
          <div className="p-8 text-center text-muted-foreground">
            {loadErrors.employees ? <LoadError what="employees" /> : 'No employees found matching your search.'}
          </div>
        )}
      </div>
        </>
      )}

      <InviteEmployeeDialog employee={inviting} onOpenChange={open => !open && setInviting(null)} />

      <EmployeeForm
        open={formOpen}
        onOpenChange={setFormOpen}
        employee={editingEmployee}
        onSubmit={handleFormSubmit}
      />

      {/* Employee Detail Dialog */}
      <Dialog open={!!detailEmployee} onOpenChange={(open) => !open && setDetailEmployee(null)}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Employee Details</DialogTitle>
            <DialogDescription>Full information for the selected employee.</DialogDescription>
          </DialogHeader>
          {detailEmployee && (
            <div className="space-y-4">
              <div className="flex items-center gap-4 pb-4 border-b">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary font-bold text-2xl">
                  {detailEmployee.name.charAt(0)}
                </div>
                <div>
                  <h3 className="text-lg font-bold">{detailEmployee.name}</h3>
                  <div className="flex items-center gap-2 mt-1">
                    <StatusBadge status={detailEmployee.status} variant="employee" />
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3">
                <div className="flex items-center gap-3 text-sm">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  <span>{detailEmployee.email}</span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <Phone className="h-4 w-4 text-muted-foreground" />
                  <span>{detailEmployee.phone}</span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <Building className="h-4 w-4 text-muted-foreground" />
                  <span>{detailEmployee.department} - {detailEmployee.position}</span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span>Joined {showDate(detailEmployee.joinDate)}</span>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <DeleteConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Delete Employee"
        description={`Are you sure you want to remove "${employeeToDelete?.name}"? This action cannot be undone.`}
        onConfirm={confirmDelete}
      />
    </MainLayout>
  );
};

export default Employees;
