import React, { useState, useMemo } from 'react';
import { AppCount, AppFilterSheet, AppSearchBar } from '@/components/app/AppListParts';
import { useAppMode } from '@/hooks/use-app-mode';
import LoadError from '@/components/ui/LoadError';
import { Mail, Phone, Building, Calendar, Pencil, Trash2, Tags, Upload, Wrench, ArrowUp, ArrowDown, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { inDateRange, type SortDirection } from '@/lib/tender-list';
import { PARTNER_SORT_LABELS, hasItem, itemOptions, sortPartners, type PartnerSortKey } from '@/lib/partner-list';
import MainLayout from '@/components/layout/MainLayout';
import PageHeader from '@/components/ui/PageHeader';
import StatusBadge from '@/components/ui/StatusBadge';
import SearchInput from '@/components/ui/SearchInput';
import FilterDropdown from '@/components/ui/FilterDropdown';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import PartnerForm, { type PartnerFormData } from '@/components/forms/PartnerForm';
import PartnerUploadDialog from '@/components/partners/PartnerUploadDialog';
import PartnerDetailsDialog from '@/components/partners/PartnerDetailsDialog';
import { Button } from '@/components/ui/button';
import { Partner } from '@/types';
import { toast } from '@/hooks/use-toast';
import { useData } from '@/contexts/DataContext';
import { formatTenderDate } from '@/lib/tender-register';

/** "3 services", "1 license", or "No services". */
const countText = (items: string[] | undefined, one: string) => {
  const n = items?.length ?? 0;
  return n ? `${n} ${one}${n === 1 ? '' : 's'}` : `No ${one}s`;
};

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];
const toOptions = (values: string[]) => values.map(v => ({ value: v, label: v }));

const Partners: React.FC = () => {
  const { partners: partnersList, addPartner, updatePartner, deletePartner, loadErrors } = useData();
  const [searchQuery, setSearchQuery] = useState('');
  const appMode = useAppMode();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [serviceFilter, setServiceFilter] = useState('all');
  const [licenseFilter, setLicenseFilter] = useState('all');
  const [sinceFrom, setSinceFrom] = useState('');
  const [sinceTo, setSinceTo] = useState('');
  const [sortKey, setSortKey] = useState<PartnerSortKey>('name');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [formOpen, setFormOpen] = useState(false);
  const [editingPartner, setEditingPartner] = useState<Partner | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [partnerToDelete, setPartnerToDelete] = useState<Partner | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [viewing, setViewing] = useState<Partner | null>(null);

  const partnershipTypes = useMemo(() => {
    const types = [...new Set(partnersList.map(p => p.partnershipType).filter(Boolean))];
    return types.map(t => ({ value: t, label: t }));
  }, [partnersList]);

  const categoryOptions = useMemo(
    () => toOptions([...new Set(partnersList.map(p => p.category || '').filter(Boolean))].sort((a, b) => a.localeCompare(b))),
    [partnersList]);
  const serviceOptions = useMemo(() => toOptions(itemOptions(partnersList, 'services')), [partnersList]);
  const licenseOptions = useMemo(() => toOptions(itemOptions(partnersList, 'licenses')), [partnersList]);

  const filtersSet = typeFilter !== 'all' || statusFilter !== 'all' || categoryFilter !== 'all' || serviceFilter !== 'all'
    || licenseFilter !== 'all' || !!sinceFrom || !!sinceTo || !!searchQuery;
  const clearFilters = () => {
    setTypeFilter('all');
    setStatusFilter('all');
    setCategoryFilter('all');
    setServiceFilter('all');
    setLicenseFilter('all');
    setSinceFrom('');
    setSinceTo('');
    setSearchQuery('');
  };

  const filteredPartners = useMemo(() => {
    const query = searchQuery.toLowerCase();
    // Typed out of order (to before from) still means the range between them.
    const [from, to] = sinceFrom && sinceTo && sinceTo < sinceFrom ? [sinceTo, sinceFrom] : [sinceFrom, sinceTo];
    const result = partnersList.filter(p => {
      const matchesSearch = !searchQuery ||
        (p.name || '').toLowerCase().includes(query) ||
        (p.company || '').toLowerCase().includes(query) ||
        (p.email || '').toLowerCase().includes(query) ||
        (p.partnershipType || '').toLowerCase().includes(query) ||
        [...(p.services ?? []), ...(p.licenses ?? [])].some(item => item.toLowerCase().includes(query));
      const matchesType = typeFilter === 'all' || p.partnershipType === typeFilter;
      const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
      const matchesCategory = categoryFilter === 'all' || p.category === categoryFilter;
      const matchesService = serviceFilter === 'all' || hasItem(p.services, serviceFilter);
      const matchesLicense = licenseFilter === 'all' || hasItem(p.licenses, licenseFilter);
      const matchesSince = inDateRange((p.since || '').slice(0, 10), from, to);
      return matchesSearch && matchesType && matchesStatus && matchesCategory && matchesService && matchesLicense && matchesSince;
    });
    return sortPartners(result, sortKey, sortDirection);
  }, [searchQuery, typeFilter, statusFilter, categoryFilter, serviceFilter, licenseFilter, sinceFrom, sinceTo,
    sortKey, sortDirection, partnersList]);

  const handleEdit = (partner: Partner) => {
    setEditingPartner(partner);
    setFormOpen(true);
  };

  const handleDelete = (partner: Partner) => {
    setPartnerToDelete(partner);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (partnerToDelete) {
      try {
        await deletePartner(partnerToDelete.id);
        toast({
          title: 'Partner deleted',
          description: `"${partnerToDelete.name}" has been removed successfully.`,
        });
        setPartnerToDelete(null);
      } catch (error) {
        toast({
          title: 'Error',
          description: 'Failed to delete partner.',
          variant: 'destructive',
        });
      }
    }
  };

  // PartnerForm shows the success / "Not saved" messages; errors must reach it.
  const handleFormSubmit = async (data: PartnerFormData) => {
    if (editingPartner) {
      await updatePartner(editingPartner.id, data);
    } else {
      await addPartner(data);
    }
    setEditingPartner(null);
  };

  const handleOpenForm = () => {
    setEditingPartner(null);
    setFormOpen(true);
  };

  // Shared by both layouts: the website shows them in a row, the phone app in its Filters panel.
  const filterDropdowns = (
    <>
          <FilterDropdown
            label="Partnership Type"
            value={typeFilter}
            onChange={setTypeFilter}
            options={partnershipTypes}
            placeholder="All Types"
          />
          <FilterDropdown
            label="Status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={STATUS_OPTIONS}
            placeholder="All Statuses"
          />
          {categoryOptions.length > 0 && (
            <FilterDropdown
              label="Category"
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={categoryOptions}
              placeholder="All Categories"
            />
          )}
          <FilterDropdown
            label="Service"
            value={serviceFilter}
            onChange={setServiceFilter}
            options={serviceOptions}
            placeholder="All Services"
          />
          <FilterDropdown
            label="License"
            value={licenseFilter}
            onChange={setLicenseFilter}
            options={licenseOptions}
            placeholder="All Licenses"
          />
    </>
  );
  const filterCount = [typeFilter, statusFilter, categoryFilter, serviceFilter, licenseFilter].filter(v => v !== 'all').length
    + (sinceFrom || sinceTo ? 1 : 0);

  return (
    <MainLayout>
      <PageHeader 
        title="Partners"
        description="Manage your business partnerships"
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setUploadOpen(true)}>
              <Upload className="mr-2 h-4 w-4" />
              Bulk upload
            </Button>
            <Button className="gradient-primary text-primary-foreground" onClick={handleOpenForm}>
              + Add Partner
            </Button>
          </div>
        }
      />

      {appMode ? (
        <>
          <AppSearchBar value={searchQuery} onChange={setSearchQuery} placeholder="Search name, company, service…" filterCount={filterCount} onOpenFilters={() => setFiltersOpen(true)} />
          <AppCount shown={filteredPartners.length} total={partnersList.length} one="partner" many="partners" />
          <AppFilterSheet
            open={filtersOpen}
            onOpenChange={setFiltersOpen}
            dropdowns={filterDropdowns}
            dateRange={
              <>
                <span className="col-span-2 text-sm text-muted-foreground">Partner since</span>
                <span className="text-sm text-muted-foreground">from</span>
                <Input type="date" value={sinceFrom} onChange={e => setSinceFrom(e.target.value)} className="h-10 bg-card" aria-label="Partner since from" />
                <span className="text-sm text-muted-foreground">to</span>
                <Input type="date" value={sinceTo} onChange={e => setSinceTo(e.target.value)} className="h-10 bg-card" aria-label="Partner since to" />
                <span className="col-span-2 mt-2 text-sm text-muted-foreground">Sort by</span>
                <div className="col-span-2 flex gap-2">
                  <Select value={sortKey} onValueChange={v => setSortKey(v as PartnerSortKey)}>
                    <SelectTrigger className="h-10 flex-1 bg-card" aria-label="Sort by"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(Object.keys(PARTNER_SORT_LABELS) as PartnerSortKey[]).map(key => (
                        <SelectItem key={key} value={key}>{PARTNER_SORT_LABELS[key]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    variant="outline"
                    className="h-10 shrink-0"
                    onClick={() => setSortDirection(d => (d === 'asc' ? 'desc' : 'asc'))}
                  >
                    {sortDirection === 'asc' ? <><ArrowUp className="mr-1 h-4 w-4" /> Ascending</> : <><ArrowDown className="mr-1 h-4 w-4" /> Descending</>}
                  </Button>
                </div>
              </>
            }
            canClear={filtersSet}
            onClear={clearFilters}
            showLabel={`Show ${filteredPartners.length} partner${filteredPartners.length === 1 ? '' : 's'}`}
          />
        </>
      ) : (
        <>
      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap items-start sm:items-center gap-3 mb-6">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search name, company, service…"
          className="w-full sm:w-64"
        />
        {filterDropdowns}
      </div>

      {/* Partner-since range and sorting */}
      <div className="flex flex-wrap items-center gap-2 -mt-3 mb-6">
        <span className="text-sm text-muted-foreground">Partner since from</span>
        <Input type="date" value={sinceFrom} onChange={e => setSinceFrom(e.target.value)} className="h-10 w-[160px] bg-card" aria-label="Partner since from" />
        <span className="text-sm text-muted-foreground">to</span>
        <Input type="date" value={sinceTo} onChange={e => setSinceTo(e.target.value)} className="h-10 w-[160px] bg-card" aria-label="Partner since to" />
        <span className="ml-2 text-sm text-muted-foreground">Sort by</span>
        <Select value={sortKey} onValueChange={v => setSortKey(v as PartnerSortKey)}>
          <SelectTrigger className="h-10 w-[190px] bg-card" aria-label="Sort by"><SelectValue /></SelectTrigger>
          <SelectContent>
            {(Object.keys(PARTNER_SORT_LABELS) as PartnerSortKey[]).map(key => (
              <SelectItem key={key} value={key}>{PARTNER_SORT_LABELS[key]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant="outline"
          size="icon"
          className="h-10 w-10"
          onClick={() => setSortDirection(d => (d === 'asc' ? 'desc' : 'asc'))}
          aria-label={sortDirection === 'asc' ? 'Sorted ascending. Click for descending.' : 'Sorted descending. Click for ascending.'}
          title={sortDirection === 'asc' ? 'Ascending. Click for descending.' : 'Descending. Click for ascending.'}
        >
          {sortDirection === 'asc' ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
        </Button>
        {filtersSet && (
          <Button variant="ghost" size="sm" onClick={clearFilters} className="h-10">
            <X className="mr-1 h-4 w-4" />
            Clear filters
          </Button>
        )}
        <span className="ml-auto text-sm text-muted-foreground">
          {filteredPartners.length} of {partnersList.length} partner{partnersList.length === 1 ? '' : 's'}
        </span>
      </div>
        </>
      )}

      {/* Partners Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredPartners.map((partner, index) => (
          <div 
            key={partner.id} 
            className="rounded-xl border bg-card p-6 shadow-card hover:shadow-md transition-all duration-200 animate-fade-in"
            style={{ animationDelay: `${index * 50}ms` }}
          >
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary font-bold text-lg">
                    {partner.name.charAt(0)}
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={() => setViewing(partner)}
                      className="text-left font-semibold text-foreground hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                    >
                      {partner.name}
                    </button>
                    {partner.partnershipType && <p className="text-sm text-muted-foreground">{partner.partnershipType}</p>}
                    {partner.category && (
                      <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded-full mt-0.5">
                        <Tags className="h-3 w-3" />
                        {partner.category}
                      </span>
                    )}
                  </div>
                </div>
                <StatusBadge status={partner.status} variant="partner" />
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm">
                  <Building className="h-4 w-4 text-muted-foreground" />
                  <span className="text-foreground">{partner.company}</span>
                </div>
              {partner.email && (
                <div className="flex items-center gap-2 text-sm">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  <a href={`mailto:${partner.email}`} className="text-primary hover:underline truncate">
                    {partner.email}
                  </a>
                </div>
              )}
              {partner.phone && (
                <div className="flex items-center gap-2 text-sm">
                  <Phone className="h-4 w-4 text-muted-foreground" />
                  <span className="text-foreground">{partner.phone}</span>
                </div>
              )}
              <div className="flex items-center gap-2 text-sm">
                <Wrench className="h-4 w-4 text-muted-foreground" />
                <button type="button" onClick={() => setViewing(partner)} className="text-muted-foreground hover:text-primary hover:underline">
                  {countText(partner.services, 'service')} · {countText(partner.licenses, 'license')}
                </button>
              </div>
              {partner.since && (
                <div className="flex items-center gap-2 text-sm">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span className="text-muted-foreground">
                    Partner since {formatTenderDate(partner.since)}
                  </span>
                </div>
              )}
            </div>

            <div className="mt-4 pt-4 border-t border-border flex gap-2">
              <Button variant="outline" size="sm" className="flex-1" onClick={() => handleEdit(partner)}>
                <Pencil className="h-4 w-4 mr-2" />
                Edit
              </Button>
              <Button variant="outline" size="sm" onClick={() => handleDelete(partner)} className="text-destructive hover:text-destructive">
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}
      </div>

      {filteredPartners.length === 0 && (
        <div className="p-8 text-center text-muted-foreground rounded-xl border bg-card">
          {loadErrors.partners ? <LoadError what="partners" /> : 'No partners match these filters.'}
        </div>
      )}

      <PartnerForm
        open={formOpen}
        onOpenChange={setFormOpen}
        partner={editingPartner}
        onSubmit={handleFormSubmit}
      />

      <PartnerUploadDialog open={uploadOpen} onOpenChange={setUploadOpen} />

      <PartnerDetailsDialog
        partner={viewing}
        onOpenChange={open => !open && setViewing(null)}
        onEdit={p => { setViewing(null); handleEdit(p); }}
      />

      <DeleteConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Delete Partner"
        description={`Are you sure you want to remove "${partnerToDelete?.name}"? This action cannot be undone.`}
        onConfirm={confirmDelete}
      />
    </MainLayout>
  );
};

export default Partners;
