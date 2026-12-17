import React, { useState, useMemo } from 'react';
import { ReadOnlyError } from '@/hooks/use-write-guard';
import { showDate } from '@/lib/dates';
import LoadError from '@/components/ui/LoadError';
import { Calendar, User, Building, Pencil, Trash2, Upload, Eye, Files } from 'lucide-react';
import { Link } from 'react-router-dom';
import MainLayout from '@/components/layout/MainLayout';
import PageHeader from '@/components/ui/PageHeader';
import StatusBadge from '@/components/ui/StatusBadge';
import FilterDropdown from '@/components/ui/FilterDropdown';
import SearchInput from '@/components/ui/SearchInput';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import MultiDocumentUpload from '@/components/ui/MultiDocumentUpload';
import { addDocuments, removeDocument } from '@/lib/project-lists';
import { DocumentFile } from '@/types';
import ProjectForm, { type ProjectFormData } from '@/components/forms/ProjectForm';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

import { useAuth } from '@/contexts/AuthContext';
import { useData } from '@/contexts/DataContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { DivisionBadge } from '@/components/divisions/DivisionBadge';
import { Project } from '@/types';
import { toast } from '@/hooks/use-toast';
import { canViewProject } from '@/lib/project-visibility';
import { useAppMode } from '@/hooks/use-app-mode';
import AppProjectList from '@/components/app/AppProjectList';
import { AppActionSheet, AppCount, AppEmpty, AppFilterSheet, AppSearchBar } from '@/components/app/AppListParts';

const statusOptions = [
  { value: 'running', label: 'Running' },
  { value: 'in-progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'handed-over', label: 'Handed-Over' },
];

const Projects: React.FC = () => {
  const { user, allUsers } = useAuth();
  const { projects, employees, addProject, updateProject, deleteProject, changeRecordList, loadErrors } = useData();
  const [companyFilter, setCompanyFilter] = useState('all');
  const [divisionFilter, setDivisionFilter] = useState('all');
  const { divisions, divisionById } = useWorkspace();
  const divisionOptions = divisions.map(d => ({ value: d.id, label: d.name }));
  const [statusFilter, setStatusFilter] = useState('all');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const [documentDialogOpen, setDocumentDialogOpen] = useState(false);
  const [selectedProjectForDoc, setSelectedProjectForDoc] = useState<Project | null>(null);
  const [showCountId, setShowCountId] = useState<string | null>(null);
  const appMode = useAppMode();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [actionsFor, setActionsFor] = useState<Project | null>(null);

  const projectCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    projects.forEach(p => {
      if (p.assignedToName) {
        counts[p.assignedToName] = (counts[p.assignedToName] || 0) + 1;
      }
    });
    return counts;
  }, [projects]);

  const isClient = user?.role === 'client';

  const filteredProjects = useMemo(() => {
    let result = projects;

    if (isClient) {
      result = result.filter(p => canViewProject(user, p));
    }

    if (companyFilter !== 'all') {
      result = result.filter(p => p.company === companyFilter);
    }
    if (divisionFilter !== 'all') {
      result = result.filter(p => p.divisionId === divisionFilter);
    }
    if (statusFilter !== 'all') {
      result = result.filter(p => p.status === statusFilter);
    }
    if (assigneeFilter !== 'all') {
      result = result.filter(p => p.assignedTo === assigneeFilter);
    }
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(p =>
        (p.name || '').toLowerCase().includes(query) ||
        (p.company || '').toLowerCase().includes(query) ||
        (p.assignedToName || '').toLowerCase().includes(query)
      );
    }
    return result;
  }, [companyFilter, divisionFilter, statusFilter, assigneeFilter, searchQuery, isClient, user, projects]);

  const projectCompanies = [...new Set(projects.map(p => p.company))];
  const companyOptions = projectCompanies.map(c => ({ value: c, label: c }));
  const staffAssigneeOptions = useMemo(() => {
    const staff = allUsers.filter(u => u.role !== 'client').map(u => ({ value: u.id, label: u.name }));
    return staff.length > 0 ? staff : employees.map(a => ({ value: a.id, label: a.name }));
  }, [allUsers, employees]);

  const handleEdit = (project: Project) => {
    setEditingProject(project);
    setFormOpen(true);
  };

  const handleDelete = (project: Project) => {
    setProjectToDelete(project);
    setDeleteDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (projectToDelete) {
      try {
        await deleteProject(projectToDelete.id);
        toast({
          title: 'Project deleted',
          description: `"${projectToDelete.name}" has been deleted successfully.`,
        });
        setProjectToDelete(null);
      } catch (error) {
        // A read-only company has already been told why.
        if (error instanceof ReadOnlyError) return;
        console.error('Delete failed', error);
        toast({
          title: 'Not deleted',
          description: `"${projectToDelete.name}" could not be deleted. Check your connection and try again.`,
          variant: 'destructive',
        });
      }
    }
  };

  const handleFormSubmit = async (data: ProjectFormData) => {
    const assignee = employees.find(a => a.id === data.assignedTo) || allUsers.find(u => u.id === data.assignedTo);
    // Resolve client name from allUsers
    const clientId = data.clientId && data.clientId !== 'none' ? data.clientId : '';
    const clientUser = allUsers.find(u => u.id === clientId);
    const clientName = clientUser?.name || '';
    const organizationId = clientUser?.organizationId || '';
    
    const projectData = { 
      ...data, 
      assignedToName: assignee?.name || '', 
      clientId, 
      clientName,
      organizationId 
    };

    if (editingProject) {
      // Form fields only (name, company, client, division, status, lead,
      // deadline, budget): tasks, documents and team are changed one item at
      // a time through changeRecordList, so an edit here never overwrites them.
      await updateProject(editingProject.id, projectData);
    } else {
      await addProject(projectData as Omit<Project, 'id'>);
    }
    setEditingProject(null);
  };

  const handleOpenForm = () => {
    setEditingProject(null);
    setFormOpen(true);
  };

  const handleOpenDocumentDialog = (project: Project) => {
    setSelectedProjectForDoc(project);
    setDocumentDialogOpen(true);
  };

  // The open record, kept live, so the dialog shows other people's changes too.
  const docProject = selectedProjectForDoc ? (projects.find(r => r.id === selectedProjectForDoc.id) ?? selectedProjectForDoc) : null;
  const docsOfProject = (r: NonNullable<typeof docProject>) => r.documents?.length ? r.documents : (r.documentFile ? [r.documentFile] : []);
  // Documents are added and removed one change at a time on the newest copy
  // (changeRecordList), so two people adding files at once both keep theirs.
  const handleAddDocuments = async (docs: DocumentFile[]) => {
    const r = docProject;
    if (!r) return;
    await changeRecordList<DocumentFile>('projects', r.id, 'documents', current => addDocuments(current.length ? current : docsOfProject(r), docs));
  };
  const handleRemoveDocument = async (doc: DocumentFile) => {
    const r = docProject;
    if (!r) return;
    await changeRecordList<DocumentFile>('projects', r.id, 'documents', current => removeDocument(current.length ? current : docsOfProject(r), doc.data));
  };

  // Shared by both layouts: the website shows them in a row, the phone app in its Filters panel.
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
    </>
  );
  const filterCount = [companyFilter, divisionFilter, statusFilter, assigneeFilter].filter(v => v !== 'all').length;
  const clearFilters = () => {
    setCompanyFilter('all');
    setDivisionFilter('all');
    setStatusFilter('all');
    setAssigneeFilter('all');
    setSearchQuery('');
  };
  const projectDocs = (p: Project) => p.documents?.length ? p.documents : (p.documentFile ? [p.documentFile] : []);

  return (
    <MainLayout>
      <PageHeader
        title="Projects"
        description={isClient ? `Projects for ${user?.company}` : "Manage and track all your projects"}
        action={!isClient && (
          <Button className="gradient-primary text-primary-foreground" onClick={handleOpenForm}>
            + New Project
          </Button>
        )}
      />

      {appMode ? (
        <>
          {!isClient && (
            <AppSearchBar value={searchQuery} onChange={setSearchQuery} placeholder="Search projects..." filterCount={filterCount} onOpenFilters={() => setFiltersOpen(true)} />
          )}
          {!isClient && <AppCount shown={filteredProjects.length} total={projects.length} one="project" many="projects" />}
          {filteredProjects.length === 0 ? (
            <AppEmpty>{loadErrors.projects ? <LoadError what="projects" /> : isClient ? 'No projects yet.' : 'No projects match your search and filters.'}</AppEmpty>
          ) : (
            <AppProjectList projects={filteredProjects} onActions={isClient ? undefined : setActionsFor} />
          )}
          {!isClient && (
            <AppFilterSheet
              open={filtersOpen}
              onOpenChange={setFiltersOpen}
              dropdowns={filterDropdowns}
              canClear={filterCount > 0 || !!searchQuery}
              onClear={clearFilters}
              showLabel={`Show ${filteredProjects.length} project${filteredProjects.length === 1 ? '' : 's'}`}
            />
          )}
          <AppActionSheet
            open={!!actionsFor}
            onOpenChange={open => !open && setActionsFor(null)}
            title={actionsFor?.name ?? ''}
            subtitle={actionsFor ? [actionsFor.projectId, actionsFor.company].filter(Boolean).join(', ') : undefined}
            actions={actionsFor ? [
              { label: 'Edit', onSelect: () => handleEdit(actionsFor) },
              { label: projectDocs(actionsFor).length ? `Documents (${projectDocs(actionsFor).length})` : 'Documents', onSelect: () => handleOpenDocumentDialog(actionsFor) },
              { label: 'Delete', onSelect: () => handleDelete(actionsFor), destructive: true },
            ] : []}
          />
        </>
      ) : (
        <>
      {/* Search and Filters - Aligned in same row */}
      {!isClient && (
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mb-6 animate-fade-in">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search projects..."
            className="w-full sm:w-64"
          />
          {filterDropdowns}
        </div>
      )}

      {/* Projects Table */}
      <div className="rounded-xl border bg-card shadow-card overflow-hidden animate-slide-up">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>Project ID</TableHead>
                <TableHead>Project Name</TableHead>
                <TableHead className="hidden md:table-cell">Company</TableHead>
                <TableHead className="hidden lg:table-cell">Client</TableHead>
                {divisions.length > 0 && <TableHead className="hidden md:table-cell">Division</TableHead>}
                <TableHead>Status</TableHead>
                <TableHead className="hidden lg:table-cell">Assigned To</TableHead>
                <TableHead>Completion</TableHead>
                <TableHead className="hidden md:table-cell">Deadline</TableHead>
                <TableHead className="hidden sm:table-cell">Document</TableHead>
                {!isClient && <TableHead>Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredProjects.map((project) => (
                <TableRow key={project.id} className="hover:bg-muted/30 transition-colors">
                  <TableCell>
                    <Badge variant="outline" className="font-mono text-xs">
                      {project.projectId || project.id}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div>
                      {/* The name opens the project for everyone, clients included. */}
                      <Link to={`/projects/${project.id}`} className="font-medium text-foreground hover:text-primary hover:underline">
                        {project.name}
                      </Link>
                      <p className="text-sm text-muted-foreground">{project.company}</p>
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <div className="flex items-center gap-2">
                      <Building className="h-4 w-4 text-muted-foreground" />
                      {project.company}
                    </div>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    {project.clientName ? (
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm">{project.clientName}</span>
                      </div>
                    ) : (
                      <span className="text-muted-foreground text-sm">—</span>
                    )}
                  </TableCell>
                  {divisions.length > 0 && (
                    <TableCell className="hidden md:table-cell">
                      <DivisionBadge divisionId={project.divisionId} />
                    </TableCell>
                  )}
                  <TableCell>
                    <StatusBadge status={project.status} variant="project" />
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <div
                      className="flex items-center gap-2 cursor-pointer hover:text-primary transition-colors group"
                      onClick={() => setShowCountId(showCountId === project.id ? null : project.id)}
                    >
                      {project.assignedToName}
                      {showCountId === project.id && (
                        <Badge variant="secondary" className="px-1.5 py-0 h-4 text-[10px] bg-primary/10 text-primary border-none animate-in fade-in zoom-in duration-200">
                          {projectCounts[project.assignedToName] || 0}
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1 w-24">
                      <div className="flex justify-between text-[10px] font-medium">
                        <span>{(() => {
                          const tasks = project.tasks || [];
                          const completed = tasks.filter(t => t.status === 'completed').length;
                          return tasks.length > 0 ? Math.round((completed / tasks.length) * 100) : 0;
                        })()}%</span>
                      </div>
                      <Progress
                        value={(() => {
                          const tasks = project.tasks || [];
                          const completed = tasks.filter(t => t.status === 'completed').length;
                          return tasks.length > 0 ? (completed / tasks.length) * 100 : 0;
                        })()}
                        className="h-1.5"
                      />
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      {showDate(project.deadline)}
                    </div>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    {(() => {
                      const docs = project.documents?.length ? project.documents : (project.documentFile ? [project.documentFile] : []);
                      if (docs.length > 0) {
                        return (
                          <div className="flex flex-col gap-1">
                            <span className="text-xs text-muted-foreground">{docs.length} file{docs.length > 1 ? 's' : ''}</span>
                            <div className="flex gap-1">
                              <Button variant="ghost" size="sm" className="h-7" onClick={() => handleOpenDocumentDialog(project)}>
                                <Eye className="h-3 w-3 mr-1" />
                                View
                              </Button>
                            </div>
                          </div>
                        );
                      }
                      return !isClient ? (
                        <Button variant="ghost" size="sm" onClick={() => handleOpenDocumentDialog(project)}>
                          <Upload className="h-4 w-4 mr-1" />
                          Upload
                        </Button>
                      ) : (
                        <span className="text-muted-foreground text-sm">No document</span>
                      );
                    })()}
                  </TableCell>
                  {!isClient && (
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Button variant="outline" size="sm" asChild>
                          <Link to={`/projects/${project.id}`} aria-label={`Open ${project.name}`}>
                            <Eye className="h-4 w-4" />
                          </Link>
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => handleEdit(project)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => handleDelete(project)} className="text-destructive hover:text-destructive">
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

        {filteredProjects.length === 0 && (
          <div className="p-8 text-center text-muted-foreground">
            {loadErrors.projects ? <LoadError what="projects" /> : 'No projects found matching your filters.'}
          </div>
        )}
      </div>
        </>
      )}

      <ProjectForm
        open={formOpen}
        onOpenChange={setFormOpen}
        project={editingProject}
        onSubmit={handleFormSubmit}
      />

      <DeleteConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Delete Project"
        description={`Are you sure you want to delete "${projectToDelete?.name}"? This action cannot be undone.`}
        onConfirm={confirmDelete}
      />

      <Dialog open={documentDialogOpen} onOpenChange={setDocumentDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manage Documents - {selectedProjectForDoc?.name}</DialogTitle>
            <DialogDescription>
              Upload and manage multiple documents for this project.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 max-h-[400px] overflow-y-auto">
            <MultiDocumentUpload
              documents={docProject ? docsOfProject(docProject) : []}
              onAdd={handleAddDocuments}
              onRemove={handleRemoveDocument}
              readOnly={isClient}
            />
          </div>
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
};

export default Projects;
