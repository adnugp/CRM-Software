import React, { useState, useMemo } from 'react';
import LoadError from '@/components/ui/LoadError';
import { Calendar, Building, FileCheck, Pencil, Trash2, Upload, User } from 'lucide-react';
import MainLayout from '@/components/layout/MainLayout';
import PageHeader from '@/components/ui/PageHeader';
import StatusBadge from '@/components/ui/StatusBadge';
import FilterDropdown from '@/components/ui/FilterDropdown';
import SearchInput from '@/components/ui/SearchInput';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import RegistrationForm, { type RegistrationFormData } from '@/components/forms/RegistrationForm';
import RegistrationUploadDialog from '@/components/registrations/RegistrationUploadDialog';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { DivisionBadge } from '@/components/divisions/DivisionBadge';
import { Registration } from '@/types';
import { toast } from '@/hooks/use-toast';

const Registrations: React.FC = () => {
  const { user, allUsers } = useAuth();
  const { registrations, employees, addRegistration, updateRegistration, deleteRegistration, loadErrors } = useData();
  const [searchQuery, setSearchQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState('all');
  const [divisionFilter, setDivisionFilter] = useState('all');
  const { divisions, divisionById } = useWorkspace();
  const divisionOptions = divisions.map(d => ({ value: d.id, label: d.name }));
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [formOpen, setFormOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editingRegistration, setEditingRegistration] = useState<Registration | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [registrationToDelete, setRegistrationToDelete] = useState<Registration | null>(null);


  const canEdit = user?.role === 'admin' || user?.role === 'user' || user?.role === 'manager';
  const isManager = user?.role === 'manager';
  const isEmployee = user?.role === 'user';

  const registrationCompanies = [...new Set(registrations.map(r => r.company))];
  const companyOptions = registrationCompanies.map(c => ({ value: c, label: c }));
  const assigneeOptions = employees.map(a => ({ value: a.id, label: a.name }));

  const filteredRegistrations = useMemo(() => {
    let result = registrations;

    if (companyFilter !== 'all') {
      result = result.filter(r => r.company === companyFilter);
    }

    if (divisionFilter !== 'all') {
      result = result.filter(r => r.divisionId === divisionFilter);
    }

    if (assigneeFilter !== 'all') {
      result = result.filter(r => r.assignedTo === assigneeFilter);
    }

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(r =>
        (r.name || '').toLowerCase().includes(query) ||
        (r.company || '').toLowerCase().includes(query) ||
        (r.type || '').toLowerCase().includes(query) ||
        r.assignedToName?.toLowerCase().includes(query)
      );
    }

    return result;
  }, [searchQuery, companyFilter, divisionFilter, assigneeFilter, registrations]);

  const handleEdit = (registration: Registration) => {
    setEditingRegistration(registration);
    setFormOpen(true);
  };

  const handleDelete = (registration: Registration) => {
    setRegistrationToDelete(registration);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (registrationToDelete) {
      await deleteRegistration(registrationToDelete.id);
      toast({
        title: 'Registration deleted',
        description: `"${registrationToDelete.name}" has been deleted successfully.`,
      });
      setRegistrationToDelete(null);
    }
  };

  const handleFormSubmit = async (data: RegistrationFormData) => {
    const assignee = employees.find(a => a.id === data.assignedTo) || allUsers.find(u => u.id === data.assignedTo);
    const registrationData = {
      ...data,
      assignedToName: assignee?.name || '',
    };

    if (editingRegistration) {
      await updateRegistration(editingRegistration.id, registrationData);
    } else {
      await addRegistration(registrationData as Omit<Registration, 'id'>);
    }
    setEditingRegistration(null);
  };

  const handleOpenForm = () => {
    setEditingRegistration(null);
    setFormOpen(true);
  };



  return (
    <MainLayout>
      <PageHeader
        title="Registrations"
        description="Track all company registrations and certifications"
        action={canEdit && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setUploadOpen(true)}>
              <Upload className="mr-2 h-4 w-4" />
              Bulk upload
            </Button>
            <Button className="gradient-primary text-primary-foreground" onClick={handleOpenForm}>
              + New Registration
            </Button>
          </div>
        )}
      />

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="rounded-xl border bg-card p-5 shadow-card animate-fade-in">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-success/10">
              <FileCheck className="h-5 w-5 text-success" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">
                {registrations.filter(r => r.status === 'active').length}
              </p>
              <p className="text-sm text-muted-foreground">Active Registrations</p>
            </div>
          </div>
        </div>
        <div className="rounded-xl border bg-card p-5 shadow-card animate-fade-in">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-warning/10">
              <FileCheck className="h-5 w-5 text-warning" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">
                {registrations.filter(r => r.status === 'pending').length}
              </p>
              <p className="text-sm text-muted-foreground">Pending</p>
            </div>
          </div>
        </div>
        <div className="rounded-xl border bg-card p-5 shadow-card animate-fade-in">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-destructive/10">
              <FileCheck className="h-5 w-5 text-destructive" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">
                {registrations.filter(r => r.status === 'expired').length}
              </p>
              <p className="text-sm text-muted-foreground">Expired</p>
            </div>
          </div>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mb-6">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search registrations..."
          className="w-full sm:w-64"
        />
        <FilterDropdown
          label="Company"
          value={companyFilter}
          onChange={setCompanyFilter}
          options={companyOptions}
          placeholder="All Companies"
        />
        {divisions.length > 0 && (
          <FilterDropdown
            label="Division"
            value={divisionFilter}
            onChange={setDivisionFilter}
            options={divisionOptions}
            placeholder="All Divisions"
          />
        )}
        <FilterDropdown
          label="Assignee"
          value={assigneeFilter}
          onChange={setAssigneeFilter}
          options={assigneeOptions}
          placeholder="All Assignees"
        />
      </div>

      {/* Registrations Table */}
      <div className="rounded-xl border bg-card shadow-card overflow-hidden animate-slide-up">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>Registration Name</TableHead>
                <TableHead className="hidden md:table-cell">Company</TableHead>
                {divisions.length > 0 && <TableHead className="hidden md:table-cell">Division</TableHead>}
                <TableHead className="hidden lg:table-cell">Type</TableHead>
                <TableHead className="hidden lg:table-cell">Registration Date</TableHead>
                <TableHead className="hidden md:table-cell">Expiry Date</TableHead>
                <TableHead className="hidden lg:table-cell">Assigned To</TableHead>
                <TableHead>Status</TableHead>
                {/* <TableHead className="hidden sm:table-cell">Document</TableHead> */}
                {canEdit && <TableHead>Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRegistrations.map((registration) => (
                <TableRow key={registration.id} className="hover:bg-muted/30 transition-colors">
                  <TableCell>
                    <div>
                      <p className="font-medium text-foreground">{registration.name}</p>
                      <p className="text-sm text-muted-foreground">{registration.company}</p>
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <div className="flex items-center gap-2">
                      <Building className="h-4 w-4 text-muted-foreground" />
                      {registration.company}
                    </div>
                  </TableCell>
                  {divisions.length > 0 && (
                    <TableCell className="hidden md:table-cell">
                      <DivisionBadge divisionId={registration.divisionId} />
                    </TableCell>
                  )}
                  <TableCell className="hidden lg:table-cell text-muted-foreground">{registration.type}</TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      {new Date(registration.registrationDate).toLocaleDateString()}
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      {new Date(registration.expiryDate).toLocaleDateString()}
                    </div>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    {registration.assignedToName ? (
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm">{registration.assignedToName}</span>
                      </div>
                    ) : (
                      <span className="text-muted-foreground text-sm">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={registration.status} variant="registration" />
                  </TableCell>
                  {/*<TableCell className="hidden sm:table-cell">
                    <span className="text-muted-foreground text-sm">Document feature coming soon</span>
                  </TableCell>*/}
                  {canEdit && (
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Button variant="outline" size="sm" onClick={() => handleEdit(registration)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => handleDelete(registration)} className="text-destructive hover:text-destructive">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {filteredRegistrations.length === 0 && (
          <div className="p-8 text-center text-muted-foreground">
            {loadErrors.registrations ? <LoadError what="registrations" /> : 'No registrations found matching your search.'}
          </div>
        )}
      </div>

      <RegistrationForm
        open={formOpen}
        onOpenChange={setFormOpen}
        registration={editingRegistration}
        onSubmit={handleFormSubmit}
      />

      <RegistrationUploadDialog open={uploadOpen} onOpenChange={setUploadOpen} />

      <DeleteConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Delete Registration"
        description={`Are you sure you want to delete "${registrationToDelete?.name}"? This action cannot be undone.`}
        onConfirm={confirmDelete}
      />


    </MainLayout>
  );
};

export default Registrations;