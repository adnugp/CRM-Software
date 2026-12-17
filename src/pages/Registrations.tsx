import React, { useState, useMemo } from 'react';
import { ReadOnlyError } from '@/hooks/use-write-guard';
import { showDate } from '@/lib/dates';
import LoadError from '@/components/ui/LoadError';
import { Calendar, Building, FileCheck, Pencil, Trash2, Upload, User, X } from 'lucide-react';
import SortHeader from '@/components/ui/SortHeader';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { inDateRange, nextSort, type SortState } from '@/lib/tender-list';
import { daysText, todayIso } from '@/lib/tender-register';
import { EXPIRY_LABELS, dayOf, expiryUrgency, sortRegistrations, validFirst, type ExpiryUrgency, type RegistrationSortKey } from '@/lib/registration-list';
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
import { useAppMode } from '@/hooks/use-app-mode';
import AppRegistrationList from '@/components/app/AppRegistrationList';
import { AppActionSheet, AppCount, AppEmpty, AppFilterSheet, AppSearchBar } from '@/components/app/AppListParts';

const EXPIRY_TEXT: Record<Exclude<ExpiryUrgency, ''>, string> = {
  soon: 'text-destructive',
  month: 'text-warning',
  later: 'text-success',
  expired: 'text-muted-foreground',
};
const EXPIRY_DOT: Record<Exclude<ExpiryUrgency, ''>, string> = {
  soon: 'bg-destructive',
  month: 'bg-warning',
  later: 'bg-success',
  expired: 'bg-muted-foreground/50',
};
const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'pending', label: 'Pending' },
  { value: 'expired', label: 'Expired' },
];
const EXPIRY_OPTIONS = (Object.keys(EXPIRY_LABELS) as Array<keyof typeof EXPIRY_LABELS>)
  .map(value => ({ value, label: EXPIRY_LABELS[value] }));

type DateField = 'expiryDate' | 'registrationDate';

const Registrations: React.FC = () => {
  const { user, allUsers } = useAuth();
  const { registrations, employees, addRegistration, updateRegistration, deleteRegistration, loadErrors } = useData();
  const [searchQuery, setSearchQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState('all');
  const [divisionFilter, setDivisionFilter] = useState('all');
  const { divisions, divisionById } = useWorkspace();
  const divisionOptions = divisions.map(d => ({ value: d.id, label: d.name }));
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [expiryFilter, setExpiryFilter] = useState('all');
  const [dateField, setDateField] = useState<DateField>('expiryDate');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  /** null: the default order (still valid, expiring soonest first, then expired). */
  const [sort, setSort] = useState<SortState<RegistrationSortKey>>(null);
  const today = todayIso();
  const [formOpen, setFormOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editingRegistration, setEditingRegistration] = useState<Registration | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [registrationToDelete, setRegistrationToDelete] = useState<Registration | null>(null);
  const appMode = useAppMode();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [openRegistration, setOpenRegistration] = useState<Registration | null>(null);


  const canEdit = user?.role === 'admin' || user?.role === 'user' || user?.role === 'manager';
  const isManager = user?.role === 'manager';
  const isEmployee = user?.role === 'user';

  const registrationCompanies = [...new Set(registrations.map(r => r.company))];
  const companyOptions = registrationCompanies.map(c => ({ value: c, label: c }));
  const assigneeOptions = employees.map(a => ({ value: a.id, label: a.name }));
  const typeOptions = [...new Set(registrations.map(r => r.type).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b))
    .map(t => ({ value: t, label: t }));

  const onSort = (key: RegistrationSortKey) => setSort(current => nextSort(current, key));
  const filtersSet = companyFilter !== 'all' || divisionFilter !== 'all' || assigneeFilter !== 'all' || typeFilter !== 'all'
    || statusFilter !== 'all' || expiryFilter !== 'all' || dateField !== 'expiryDate' || !!dateFrom || !!dateTo || !!searchQuery;
  const clearFilters = () => {
    setCompanyFilter('all');
    setDivisionFilter('all');
    setAssigneeFilter('all');
    setTypeFilter('all');
    setStatusFilter('all');
    setExpiryFilter('all');
    setDateField('expiryDate');
    setDateFrom('');
    setDateTo('');
    setSearchQuery('');
  };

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

    if (typeFilter !== 'all') {
      result = result.filter(r => r.type === typeFilter);
    }

    if (statusFilter !== 'all') {
      result = result.filter(r => r.status === statusFilter);
    }

    if (expiryFilter !== 'all') {
      result = result.filter(r => expiryUrgency(r.expiryDate, today) === expiryFilter);
    }

    if (dateFrom || dateTo) {
      // Typed out of order (to before from) still means the range between them.
      const [from, to] = dateFrom && dateTo && dateTo < dateFrom ? [dateTo, dateFrom] : [dateFrom, dateTo];
      result = result.filter(r => inDateRange(dayOf(r[dateField]), from, to));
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

    return sort ? sortRegistrations(result, sort.key, sort.direction) : validFirst(result, today);
  }, [searchQuery, companyFilter, divisionFilter, assigneeFilter, typeFilter, statusFilter, expiryFilter,
    dateField, dateFrom, dateTo, sort, today, registrations]);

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
      try {
        await deleteRegistration(registrationToDelete.id);
        toast({
          title: 'Registration deleted',
          description: `"${registrationToDelete.name}" has been deleted successfully.`,
        });
        setRegistrationToDelete(null);
      } catch (error) {
        // A read-only company has already been told why.
        if (error instanceof ReadOnlyError) return;
        console.error('Delete failed', error);
        toast({
          title: 'Not deleted',
          description: `"${registrationToDelete.name}" could not be deleted. Check your connection and try again.`,
          variant: 'destructive',
        });
      }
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



  // Shared by both layouts: the website shows them in rows, the phone app in its Filters panel.
  const filterDropdowns = (
    <>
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
          <FilterDropdown
            label="Type"
            value={typeFilter}
            onChange={setTypeFilter}
            options={typeOptions}
            placeholder="All Types"
          />
          <FilterDropdown
            label="Status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={STATUS_OPTIONS}
            placeholder="All Statuses"
          />
          <FilterDropdown
            label="Expiry"
            value={expiryFilter}
            onChange={setExpiryFilter}
            options={EXPIRY_OPTIONS}
            placeholder="Any Expiry"
          />
    </>
  );
  const dateRange = (
    <>
          <Select value={dateField} onValueChange={v => setDateField(v as DateField)}>
            <SelectTrigger className="h-10 w-[180px] bg-card" aria-label="Date to filter by"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="expiryDate">Expiry date</SelectItem>
              <SelectItem value="registrationDate">Registration date</SelectItem>
            </SelectContent>
          </Select>
          <span className="text-sm text-muted-foreground">from</span>
          <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="h-10 w-[160px] bg-card" aria-label="From date" />
          <span className="text-sm text-muted-foreground">to</span>
          <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="h-10 w-[160px] bg-card" aria-label="To date" />
    </>
  );
  // How many filters are set, for the phone app's Filters button (search not counted).
  const filterCount = [companyFilter, divisionFilter, assigneeFilter, typeFilter, statusFilter, expiryFilter]
    .filter(v => v !== 'all').length + (dateFrom || dateTo ? 1 : 0);
  const countOf = (status: string) => registrations.filter(r => r.status === status).length;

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

      {appMode ? (
        <>
          <p className="mb-4 flex flex-wrap gap-x-4 text-muted-foreground">
            <span><b className="font-semibold text-foreground">{countOf('active')}</b> active</span>
            <span><b className="font-semibold text-foreground">{countOf('pending')}</b> pending</span>
            <span><b className="font-semibold text-foreground">{countOf('expired')}</b> expired</span>
          </p>
          <AppSearchBar value={searchQuery} onChange={setSearchQuery} placeholder="Search registrations..." filterCount={filterCount} onOpenFilters={() => setFiltersOpen(true)} />
          <AppCount shown={filteredRegistrations.length} total={registrations.length} one="registration" many="registrations" />
          {filteredRegistrations.length === 0 ? (
            <AppEmpty>{loadErrors.registrations ? <LoadError what="registrations" /> : 'No registrations match your search and filters.'}</AppEmpty>
          ) : (
            <AppRegistrationList registrations={filteredRegistrations} today={today} onOpen={setOpenRegistration} />
          )}
          <AppFilterSheet
            open={filtersOpen}
            onOpenChange={setFiltersOpen}
            dropdowns={filterDropdowns}
            dateRange={dateRange}
            canClear={filtersSet}
            onClear={clearFilters}
            showLabel={`Show ${filteredRegistrations.length} registration${filteredRegistrations.length === 1 ? '' : 's'}`}
          />
          <AppActionSheet
            open={!!openRegistration}
            onOpenChange={open => !open && setOpenRegistration(null)}
            title={openRegistration?.name ?? ''}
            subtitle={openRegistration?.company}
            details={openRegistration ? [
              { label: 'Type', value: openRegistration.type || '—' },
              { label: 'Status', value: <StatusBadge status={openRegistration.status} variant="registration" /> },
              { label: 'Registered', value: showDate(openRegistration.registrationDate) || '—' },
              { label: 'Expires', value: showDate(openRegistration.expiryDate) || '—' },
              { label: 'Assigned to', value: openRegistration.assignedToName || '—' },
            ] : []}
            actions={openRegistration && canEdit ? [
              { label: 'Edit', onSelect: () => handleEdit(openRegistration) },
              { label: 'Delete', onSelect: () => handleDelete(openRegistration), destructive: true },
            ] : []}
          />
        </>
      ) : (
        <>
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
      <div className="flex flex-col sm:flex-row sm:flex-wrap items-start sm:items-center gap-3 mb-6">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search registrations..."
          className="w-full sm:w-64"
        />
        {filterDropdowns}
      </div>

      {/* Date range */}
      <div className="flex flex-wrap items-center gap-2 -mt-3 mb-6">
        {dateRange}
        {filtersSet && (
          <Button variant="ghost" size="sm" onClick={clearFilters} className="h-10">
            <X className="mr-1 h-4 w-4" />
            Clear filters
          </Button>
        )}
        <span className="ml-auto text-sm text-muted-foreground">
          {filteredRegistrations.length} of {registrations.length} registration{registrations.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Registrations Table */}
      <div className="rounded-xl border bg-card shadow-card overflow-hidden animate-slide-up">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <SortHeader label="Registration Name" sortKey="name" sort={sort} onSort={onSort} />
                <SortHeader label="Company" sortKey="company" sort={sort} onSort={onSort} className="hidden md:table-cell" />
                {divisions.length > 0 && <TableHead className="hidden md:table-cell">Division</TableHead>}
                <SortHeader label="Type" sortKey="type" sort={sort} onSort={onSort} className="hidden lg:table-cell" />
                <SortHeader label="Registration Date" sortKey="registrationDate" sort={sort} onSort={onSort} className="hidden lg:table-cell" />
                <SortHeader label="Expiry Date" sortKey="expiryDate" sort={sort} onSort={onSort} className="hidden md:table-cell" />
                <TableHead className="hidden lg:table-cell">Assigned To</TableHead>
                <SortHeader label="Status" sortKey="status" sort={sort} onSort={onSort} />
                {/* <TableHead className="hidden sm:table-cell">Document</TableHead> */}
                {canEdit && <TableHead>Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRegistrations.map((registration) => {
                const urgency = expiryUrgency(registration.expiryDate, today);
                return (
                <TableRow key={registration.id} className="hover:bg-muted/30 transition-colors">
                  <TableCell>
                    <div>
                      <p className="font-medium text-foreground">
                        {urgency && (
                          <span
                            className={`mr-1.5 inline-block h-2 w-2 rounded-full align-middle md:hidden ${EXPIRY_DOT[urgency]}`}
                            title={EXPIRY_LABELS[urgency]}
                            aria-label={EXPIRY_LABELS[urgency]}
                          />
                        )}
                        {registration.name}
                      </p>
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
                      {showDate(registration.registrationDate)}
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <div className={`flex items-center gap-2 ${urgency ? EXPIRY_TEXT[urgency] : ''}`} title={urgency ? EXPIRY_LABELS[urgency] : undefined}>
                      <Calendar className="h-4 w-4 shrink-0" />
                      <div>
                        <p>{showDate(registration.expiryDate)}</p>
                        {urgency && (
                          <p className="text-xs">{urgency === 'expired' ? 'expired' : daysText(dayOf(registration.expiryDate), today)}</p>
                        )}
                      </div>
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
                );
              })}
            </TableBody>
          </Table>
        </div>

        {filteredRegistrations.length === 0 && (
          <div className="p-8 text-center text-muted-foreground">
            {loadErrors.registrations ? <LoadError what="registrations" /> : 'No registrations match these filters.'}
          </div>
        )}
      </div>
        </>
      )}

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