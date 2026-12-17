import React, { useState, useMemo, useEffect } from 'react';
import { ReadOnlyError } from '@/hooks/use-write-guard';
import { useSearchParams } from 'react-router-dom';
import LoadError from '@/components/ui/LoadError';
import { Calendar, User, Building, Pencil, Trash2, Upload, ChevronLeft, ChevronRight, Eye, Files, X } from 'lucide-react';
import TenderDetailsDialog from '@/components/tenders/TenderDetailsDialog';
import TenderUploadDialog from '@/components/tenders/TenderUploadDialog';
import { assignablePeople } from '@/lib/team';
import { DEFAULT_PLATFORMS, PAYMENT_LABELS, PRIORITY_LABELS, STATUS_LABELS, daysText, formatTenderDate, todayIso, type TenderStatus } from '@/lib/tender-register';
import { URGENCY_LABELS, closingUrgency, inDateRange, nextSort, openFirst, sortTenders, type ClosingUrgency, type SortState, type TenderSortKey } from '@/lib/tender-list';
import SortHeader from '@/components/ui/SortHeader';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import MainLayout from '@/components/layout/MainLayout';
import PageHeader from '@/components/ui/PageHeader';
import StatusBadge from '@/components/ui/StatusBadge';
import FilterDropdown from '@/components/ui/FilterDropdown';
import AppTenderList from '@/components/app/AppTenderList';
import { useAppMode } from '@/hooks/use-app-mode';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import SearchInput from '@/components/ui/SearchInput';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import MultiDocumentUpload from '@/components/ui/MultiDocumentUpload';
import { addDocuments, removeDocument } from '@/lib/project-lists';
import { DocumentFile } from '@/types';
import TenderForm, { type TenderFormValues } from '@/components/forms/TenderForm';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useData } from '@/contexts/DataContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { useAuth } from '@/contexts/AuthContext';
import { Tender } from '@/types';
import { toast } from '@/hooks/use-toast';



const statusOptions = (Object.keys(STATUS_LABELS) as TenderStatus[]).map(value => ({ value, label: STATUS_LABELS[value] }));

const PRIORITY_STYLES: Record<string, string> = {
  high: 'bg-destructive/10 text-destructive border-destructive/20',
  medium: 'bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-400',
  low: 'bg-muted text-muted-foreground border-border',
};

const priorityOptions = Object.entries(PRIORITY_LABELS).map(([value, label]) => ({ value, label }));
const paymentOptions = Object.entries(PAYMENT_LABELS).map(([value, label]) => ({ value, label }));
const closingOptions = Object.entries(URGENCY_LABELS).map(([value, label]) => ({ value, label }));

/** Closing Date colours: red within 3 days, amber 4–7 days, green later, grey once closed. */
const URGENCY_TEXT: Record<Exclude<ClosingUrgency, ''>, string> = {
  soon: 'text-destructive',
  week: 'text-warning',
  later: 'text-success',
  closed: 'text-muted-foreground',
};
const URGENCY_DOT: Record<Exclude<ClosingUrgency, ''>, string> = {
  soon: 'bg-destructive',
  week: 'bg-warning',
  later: 'bg-success',
  closed: 'bg-muted-foreground/50',
};

/** null: the default order (open tenders closing soonest first, then closed ones). */
type Sort = SortState<TenderSortKey>;

const Tenders: React.FC = () => {
  const { tenders, employees, addTender, updateTender, deleteTender, changeRecordList, loadErrors, loading } = useData();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, allUsers } = useAuth();
  const [companyFilter, setCompanyFilter] = useState('all');
  const [divisionFilter, setDivisionFilter] = useState('all');
  const { divisions, divisionById } = useWorkspace();
  const divisionOptions = divisions.map(d => ({ value: d.id, label: d.name }));
  const [statusFilter, setStatusFilter] = useState('all');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [platformFilter, setPlatformFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [closingFilter, setClosingFilter] = useState('all');
  const [dateField, setDateField] = useState<'deadline' | 'openingDate'>('deadline');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sort, setSort] = useState<Sort>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingTender, setEditingTender] = useState<Tender | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [tenderToDelete, setTenderToDelete] = useState<Tender | null>(null);
  const [documentDialogOpen, setDocumentDialogOpen] = useState(false);
  const [selectedTenderForDoc, setSelectedTenderForDoc] = useState<Tender | null>(null);
  const [detailTender, setDetailTender] = useState<Tender | null>(null);
  const appMode = useAppMode();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);

  // Links in tender emails open /tenders?tender={id}: show that tender's details.
  const linkedTenderId = searchParams.get('tender');
  useEffect(() => {
    if (!linkedTenderId || loading.tenders) return;
    const linked = tenders.find(t => t.id === linkedTenderId);
    if (linked) setDetailTender(linked);
    const next = new URLSearchParams(searchParams);
    next.delete('tender');
    setSearchParams(next, { replace: true });
  }, [linkedTenderId, loading.tenders, tenders, searchParams, setSearchParams]);
  const today = todayIso();

  const canEdit = user?.role === 'admin' || user?.role === 'user' || user?.role === 'manager';

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  useEffect(() => {
    setCurrentPage(1);
  }, [companyFilter, divisionFilter, statusFilter, assigneeFilter, priorityFilter, platformFilter, paymentFilter,
    closingFilter, dateField, dateFrom, dateTo, sort, searchQuery]);

  const onSort = (key: TenderSortKey) => setSort(current => nextSort(current, key));

  const filtersSet = companyFilter !== 'all' || divisionFilter !== 'all' || statusFilter !== 'all' || assigneeFilter !== 'all'
    || priorityFilter !== 'all' || platformFilter !== 'all' || paymentFilter !== 'all' || closingFilter !== 'all'
    || dateField !== 'deadline' || !!dateFrom || !!dateTo || !!searchQuery;
  const clearFilters = () => {
    setCompanyFilter('all');
    setDivisionFilter('all');
    setStatusFilter('all');
    setAssigneeFilter('all');
    setPriorityFilter('all');
    setPlatformFilter('all');
    setPaymentFilter('all');
    setClosingFilter('all');
    setDateField('deadline');
    setDateFrom('');
    setDateTo('');
    setSearchQuery('');
  };

  const platformOptions = useMemo(() => {
    const used = tenders.map(t => (t.portal || '').trim()).filter(Boolean);
    const seen = new Map<string, string>();
    for (const p of [...DEFAULT_PLATFORMS, ...used]) if (!seen.has(p.toLowerCase())) seen.set(p.toLowerCase(), p);
    return [...seen.values()].map(p => ({ value: p, label: p }));
  }, [tenders]);

  const tenderCompanies = [...new Set(tenders.map(t => (t.company || '').trim()).filter(Boolean))].sort();

  const filteredTenders = useMemo(() => {
    let result = tenders;
    if (companyFilter !== 'all') {
      result = result.filter(t => t.company === companyFilter);
    }
    if (divisionFilter !== 'all') {
      result = result.filter(t => t.divisionId === divisionFilter);
    }
    if (statusFilter !== 'all') {
      result = result.filter(t => t.status === statusFilter);
    }
    if (assigneeFilter !== 'all') {
      result = result.filter(t => t.assignedTo === assigneeFilter || t.assignedTo2 === assigneeFilter);
    }
    if (priorityFilter !== 'all') {
      result = result.filter(t => t.priority === priorityFilter);
    }
    if (platformFilter !== 'all') {
      const platform = platformFilter.toLowerCase();
      result = result.filter(t => (t.portal || '').trim().toLowerCase() === platform);
    }
    if (paymentFilter !== 'all') {
      result = result.filter(t => t.paymentStatus === paymentFilter);
    }
    if (closingFilter !== 'all') {
      result = result.filter(t => closingUrgency(t.deadline, today) === closingFilter);
    }
    if (dateFrom || dateTo) {
      // Typed out of order (to before from) still means the range between them.
      const [from, to] = dateFrom && dateTo && dateTo < dateFrom ? [dateTo, dateFrom] : [dateFrom, dateTo];
      result = result.filter(t => inDateRange(t[dateField], from, to));
    }
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(t =>
        (t.name || '').toLowerCase().includes(query) ||
        (t.company || '').toLowerCase().includes(query) ||
        (t.assignedToName || '').toLowerCase().includes(query) ||
        (t.assignedTo2Name || '').toLowerCase().includes(query) ||
        (divisionById(t.divisionId)?.name || '').toLowerCase().includes(query) ||
        (t.rfqCode || '').toLowerCase().includes(query) ||
        (t.portal || '').toLowerCase().includes(query)
      );
    }
    return sort ? sortTenders(result, sort.key, sort.direction) : openFirst(result, today);
  }, [companyFilter, divisionFilter, statusFilter, assigneeFilter, priorityFilter, platformFilter, paymentFilter, closingFilter,
    dateField, dateFrom, dateTo, sort, today, searchQuery, tenders, divisionById]);

  const totalPages = Math.ceil(filteredTenders.length / itemsPerPage);
  const safeCurrentPage = Math.min(currentPage, Math.max(1, totalPages));
  const paginatedTenders = filteredTenders.slice(
    (safeCurrentPage - 1) * itemsPerPage,
    safeCurrentPage * itemsPerPage
  );

  const companyOptions = tenderCompanies.map(c => ({ value: c, label: c }));
  const staffAssigneeOptions = useMemo(
    () => assignablePeople(allUsers, employees).map(p => ({ value: p.id, label: p.name })),
    [allUsers, employees],
  );

  const handleEdit = (tender: Tender) => {
    setEditingTender(tender);
    setFormOpen(true);
  };

  const handleDelete = (tender: Tender) => {
    setTenderToDelete(tender);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (tenderToDelete) {
      try {
        await deleteTender(tenderToDelete.id);
        toast({
          title: 'Tender deleted',
          description: `"${tenderToDelete.name}" has been deleted successfully.`,
        });
        setTenderToDelete(null);
      } catch (error) {
        // A read-only company has already been told why.
        if (error instanceof ReadOnlyError) return;
        console.error('Delete failed', error);
        toast({
          title: 'Not deleted',
          description: `"${tenderToDelete.name}" could not be deleted. Check your connection and try again.`,
          variant: 'destructive',
        });
      }
    }
  };

  const handleFormSubmit = async (data: TenderFormValues) => {
    // Resolve client name from allUsers
    const clientId = data.clientId && data.clientId !== 'none' ? data.clientId : '';
    const clientUser = allUsers.find(u => u.id === clientId);
    const clientName = clientUser?.name || '';
    if (editingTender) {
      await updateTender(editingTender.id, { ...data, clientId, clientName });
    } else {
      await addTender({ ...data, clientId, clientName } as Omit<Tender, 'id'>);
    }
    setEditingTender(null);
  };

  const handleOpenForm = () => {
    setEditingTender(null);
    setFormOpen(true);
  };

  const handleOpenDocumentDialog = (tender: Tender) => {
    setSelectedTenderForDoc(tender);
    setDocumentDialogOpen(true);
  };

  // The open record, kept live, so the dialog shows other people's changes too.
  const docTender = selectedTenderForDoc ? (tenders.find(r => r.id === selectedTenderForDoc.id) ?? selectedTenderForDoc) : null;
  const docsOfTender = (r: NonNullable<typeof docTender>) => r.documents?.length ? r.documents : (r.documentFile ? [r.documentFile] : []);
  // Documents are added and removed one change at a time on the newest copy
  // (changeRecordList), so two people adding files at once both keep theirs.
  const handleAddDocuments = async (docs: DocumentFile[]) => {
    const r = docTender;
    if (!r) return;
    await changeRecordList<DocumentFile>('tenders', r.id, 'documents', current => addDocuments(current.length ? current : docsOfTender(r), docs));
  };
  const handleRemoveDocument = async (doc: DocumentFile) => {
    const r = docTender;
    if (!r) return;
    await changeRecordList<DocumentFile>('tenders', r.id, 'documents', current => removeDocument(current.length ? current : docsOfTender(r), doc.data));
  };

  // Shared by both layouts: the website shows them in rows, the phone app in its Filters panel.
  const filterDropdowns = (
    <>
          <FilterDropdown
            label="Entity"
            value={companyFilter}
            onChange={setCompanyFilter}
            options={companyOptions}
            placeholder="All Entities"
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
            label="Status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={statusOptions}
            placeholder="All Statuses"
          />
          <FilterDropdown
            label="Assignee"
            value={assigneeFilter}
            onChange={setAssigneeFilter}
            options={staffAssigneeOptions}
            placeholder="All Assignees"
          />
          <FilterDropdown
            label="Priority"
            value={priorityFilter}
            onChange={setPriorityFilter}
            options={priorityOptions}
            placeholder="All Priorities"
          />
          <FilterDropdown
            label="Platform"
            value={platformFilter}
            onChange={setPlatformFilter}
            options={platformOptions}
            placeholder="All Platforms"
          />
          <FilterDropdown
            label="Payment"
            value={paymentFilter}
            onChange={setPaymentFilter}
            options={paymentOptions}
            placeholder="All Payments"
          />
          <FilterDropdown
            label="Closing"
            value={closingFilter}
            onChange={setClosingFilter}
            options={closingOptions}
            placeholder="Any Closing"
            className="w-[200px]"
          />
    </>
  );
  const dateRange = (
    <>
          <Select value={dateField} onValueChange={v => setDateField(v as 'deadline' | 'openingDate')}>
            <SelectTrigger className="h-10 w-[160px] bg-card" aria-label="Date to filter by"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="deadline">Closing date</SelectItem>
              <SelectItem value="openingDate">Opening date</SelectItem>
            </SelectContent>
          </Select>
          <span className="text-sm text-muted-foreground">from</span>
          <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="h-10 w-[160px] bg-card" aria-label="From date" />
          <span className="text-sm text-muted-foreground">to</span>
          <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="h-10 w-[160px] bg-card" aria-label="To date" />
    </>
  );
  // How many filters are set, shown on the phone app's Filters button (search not counted).
  const filterCount = [companyFilter, divisionFilter, statusFilter, assigneeFilter, priorityFilter, platformFilter, paymentFilter, closingFilter]
    .filter(v => v !== 'all').length + (dateFrom || dateTo ? 1 : 0);

  return (
    <MainLayout>
      <PageHeader
        title="Tenders"
        description="Track and manage tender submissions"
        action={canEdit && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setUploadOpen(true)}>
              <Upload className="mr-2 h-4 w-4" /> Bulk upload
            </Button>
            <Button className="gradient-primary text-primary-foreground" onClick={handleOpenForm}>
              + New Tender
            </Button>
          </div>
        )}
      />

      {appMode ? (
        <>
          {/* Phone app: search, then every filter folded into one panel. */}
          <div className="mb-3 flex gap-2">
            <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Search tenders..." className="min-w-0 flex-1" />
            <Button variant="outline" className="h-10 shrink-0" onClick={() => setFiltersOpen(true)} aria-haspopup="dialog">
              Filters{filterCount > 0 && <span className="ml-1.5 rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{filterCount}</span>}
            </Button>
          </div>
          <p className="mb-3 text-sm text-muted-foreground">
            {filteredTenders.length} of {tenders.length} tender{tenders.length === 1 ? '' : 's'}
          </p>
          {filteredTenders.length === 0 ? (
            <div className="rounded-xl border bg-card p-8 text-center text-muted-foreground">
              {loadErrors.tenders ? <LoadError what="tenders" /> : 'No tenders match your search and filters.'}
            </div>
          ) : (
            <AppTenderList tenders={filteredTenders} today={today} onOpen={setDetailTender} />
          )}
          <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
            <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-2xl pb-[calc(1rem+env(safe-area-inset-bottom))]">
              <SheetHeader className="text-left">
                <SheetTitle>Filters</SheetTitle>
              </SheetHeader>
              <div className="mt-4 grid gap-3 [&>*]:!w-full">
                {filterDropdowns}
              </div>
              <div className="mt-4 grid grid-cols-[2.5rem_1fr] items-center gap-2 [&_button[role=combobox]]:col-span-2 [&_button[role=combobox]]:!w-full [&_input]:!w-full">
                {dateRange}
              </div>
              <div className="mt-6 flex gap-2">
                <Button variant="outline" className="h-12 flex-1" onClick={clearFilters} disabled={!filtersSet}>Clear filters</Button>
                <Button className="h-12 flex-1" onClick={() => setFiltersOpen(false)}>
                  Show {filteredTenders.length} tender{filteredTenders.length === 1 ? '' : 's'}
                </Button>
              </div>
            </SheetContent>
          </Sheet>
        </>
      ) : (
        <>
      {/* Search and Filters - Aligned in same row */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap items-start sm:items-center gap-3 mb-6 animate-fade-in">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search tenders..."
          className="w-full sm:w-64"
        />
        {filterDropdowns}
      </div>

      {/* Date range */}
      <div className="flex flex-wrap items-center gap-2 -mt-3 mb-6 animate-fade-in">
        {dateRange}
        {filtersSet && (
          <Button variant="ghost" size="sm" onClick={clearFilters} className="h-10">
            <X className="mr-1 h-4 w-4" />
            Clear filters
          </Button>
        )}
        <span className="ml-auto text-sm text-muted-foreground">
          {filteredTenders.length} of {tenders.length} tender{tenders.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Tenders Table */}
      <div className="rounded-xl border bg-card shadow-card overflow-hidden animate-slide-up">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="hidden lg:table-cell">Rfq/Rfp Code</TableHead>
                <SortHeader label="Tender Name" sortKey="name" sort={sort} onSort={onSort} />
                <SortHeader label="Entity" sortKey="company" sort={sort} onSort={onSort} className="hidden md:table-cell" />
                <SortHeader label="Status" sortKey="status" sort={sort} onSort={onSort} />
                <SortHeader label="Priority" sortKey="priority" sort={sort} onSort={onSort} className="hidden lg:table-cell" />
                <TableHead className="hidden lg:table-cell">Assigned To</TableHead>
                <SortHeader label="Closing Date" sortKey="deadline" sort={sort} onSort={onSort} className="hidden md:table-cell" />
                <TableHead className="hidden sm:table-cell">Document</TableHead>
                {canEdit && <TableHead>Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedTenders.map((tender) => {
                const urgency = closingUrgency(tender.deadline, today);
                return (
                <TableRow key={tender.id} className="hover:bg-muted/30 transition-colors cursor-pointer" onClick={() => setDetailTender(tender)}>
                  <TableCell className="hidden lg:table-cell">
                    <span className="text-sm font-medium">{tender.rfqCode || '-'}</span>
                  </TableCell>
                  <TableCell>
                    <div>
                      {/* A real button, so the details can be opened from the keyboard too. */}
                      <button
                        type="button"
                        className="text-left font-medium text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                        onClick={(e) => { e.stopPropagation(); setDetailTender(tender); }}
                      >
                        {urgency && (
                          <span
                            className={`mr-1.5 inline-block h-2 w-2 rounded-full align-middle md:hidden ${URGENCY_DOT[urgency]}`}
                            title={URGENCY_LABELS[urgency]}
                            aria-label={URGENCY_LABELS[urgency]}
                          />
                        )}
                        {tender.name}
                      </button>
                      {tender.company && <p className="text-sm text-muted-foreground md:hidden">{tender.company}</p>}
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {tender.company ? (
                      <div className="flex items-center gap-2">
                        <Building className="h-4 w-4 shrink-0 text-muted-foreground" />
                        {tender.company}
                      </div>
                    ) : (
                      <span className="text-muted-foreground text-sm">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={tender.status} variant="tender" />
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    {tender.priority ? (
                      <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${PRIORITY_STYLES[tender.priority]}`}>
                        {PRIORITY_LABELS[tender.priority]}
                      </span>
                    ) : (
                      <span className="text-muted-foreground text-sm">—</span>
                    )}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <div className="flex items-start gap-2">
                      <User className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                      <div>
                        <p>{tender.assignedToName}</p>
                        {tender.assignedTo2Name && <p className="text-xs text-muted-foreground">{tender.assignedTo2Name}</p>}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {tender.deadline ? (
                      <div className={`flex items-start gap-2 ${urgency ? URGENCY_TEXT[urgency] : ''}`} title={urgency ? URGENCY_LABELS[urgency] : undefined}>
                        <Calendar className="mt-0.5 h-4 w-4 shrink-0" />
                        <div>
                          <p className="whitespace-nowrap font-medium">{formatTenderDate(tender.deadline)}</p>
                          <p className="text-xs">{urgency === 'closed' ? 'closed' : daysText(tender.deadline, today)}</p>
                        </div>
                      </div>
                    ) : (
                      <span className="text-muted-foreground text-sm">—</span>
                    )}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell" onClick={e => e.stopPropagation()}>
                    {(() => {
                      const docs = tender.documents?.length ? tender.documents : (tender.documentFile ? [tender.documentFile] : []);
                      if (docs.length > 0) {
                        return (
                          <div className="flex flex-col gap-1">
                            <span className="text-xs text-muted-foreground">{docs.length} file{docs.length > 1 ? 's' : ''}</span>
                            <div className="flex gap-1">
                              <Button variant="ghost" size="sm" className="h-7" onClick={() => handleOpenDocumentDialog(tender)}>
                                <Eye className="h-3 w-3 mr-1" />
                                View
                              </Button>
                            </div>
                          </div>
                        );
                      }
                      return canEdit ? (
                        <Button variant="ghost" size="sm" onClick={() => handleOpenDocumentDialog(tender)}>
                          <Upload className="h-4 w-4 mr-1" />
                          Upload
                        </Button>
                      ) : (
                        <span className="text-muted-foreground text-sm">No document</span>
                      );
                    })()}
                  </TableCell>
                  {canEdit && (
                    <TableCell onClick={e => e.stopPropagation()}>
                      <div className="flex items-center gap-1">
                        <Button variant="outline" size="sm" onClick={() => handleEdit(tender)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => handleDelete(tender)} className="text-destructive hover:text-destructive">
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

        {filteredTenders.length === 0 && (
          <div className="p-8 text-center text-muted-foreground">
            {loadErrors.tenders ? <LoadError what="tenders" /> : 'No tenders found matching your filters.'}
          </div>
        )}

        {filteredTenders.length > 0 && (
          <div className="flex items-center justify-between px-6 py-3 border-t">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span>Rows per page:</span>
              <select
                className="bg-transparent border rounded px-2 py-1 text-sm"
                value={itemsPerPage}
                onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
              <span>
                {(safeCurrentPage - 1) * itemsPerPage + 1}-
                {Math.min(safeCurrentPage * itemsPerPage, filteredTenders.length)} of {filteredTenders.length}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={safeCurrentPage === 1}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                const start = Math.max(1, safeCurrentPage - 2);
                const page = start + i;
                if (page > totalPages) return null;
                return (
                  <Button
                    key={page}
                    variant={safeCurrentPage === page ? "outline" : "ghost"}
                    size="sm"
                    onClick={() => setCurrentPage(page)}
                    className="min-w-[32px]"
                  >
                    {page}
                  </Button>
                );
              })}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={safeCurrentPage === totalPages}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
        </>
      )}

      <TenderForm
        open={formOpen}
        onOpenChange={setFormOpen}
        tender={editingTender}
        onSubmit={handleFormSubmit}
      />

      <TenderUploadDialog open={uploadOpen} onOpenChange={setUploadOpen} />

      <TenderDetailsDialog
        tender={detailTender}
        onOpenChange={open => !open && setDetailTender(null)}
        onEdit={canEdit ? t => { setDetailTender(null); handleEdit(t); } : undefined}
        onDocuments={appMode && detailTender && (canEdit || docsOfTender(detailTender).length > 0) ? t => { setDetailTender(null); handleOpenDocumentDialog(t); } : undefined}
        onDelete={appMode && canEdit ? t => { setDetailTender(null); handleDelete(t); } : undefined}
      />

      <DeleteConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Delete Tender"
        description={`Are you sure you want to delete "${tenderToDelete?.name}"? This action cannot be undone.`}
        onConfirm={confirmDelete}
      />

      <Dialog open={documentDialogOpen} onOpenChange={setDocumentDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manage Documents - {selectedTenderForDoc?.name}</DialogTitle>
            <DialogDescription>
              Upload and manage multiple documents for this tender.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 max-h-[400px] overflow-y-auto">
            <MultiDocumentUpload
              documents={docTender ? docsOfTender(docTender) : []}
              onAdd={handleAddDocuments}
              onRemove={handleRemoveDocument}
            />
          </div>
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
};

export default Tenders;
