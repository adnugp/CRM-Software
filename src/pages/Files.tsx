import React, { useState } from 'react';
import AppRows from '@/components/app/AppRows';
import { AppActionSheet, AppFilterSheet, AppSearchBar } from '@/components/app/AppListParts';
import { useAppMode } from '@/hooks/use-app-mode';
import { safeFileUrl } from '@/lib/safe-url';
import LoadError from '@/components/ui/LoadError';
import MainLayout from '@/components/layout/MainLayout';
import PageHeader from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import SearchInput from '@/components/ui/SearchInput';
import FilterDropdown from '@/components/ui/FilterDropdown';
import DeleteConfirmDialog from '@/components/ui/DeleteConfirmDialog';
import MultiDocumentUpload from '@/components/ui/MultiDocumentUpload';
import { addDocuments, removeDocument } from '@/lib/project-lists';
import { DocumentFile, FileRecord } from '@/types';
import { Plus, FileDown, Trash2, File, FolderOpen, Eye } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from '@/hooks/use-toast';
import { useData } from '@/contexts/DataContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { DivisionBadge } from '@/components/divisions/DivisionBadge';

const Files: React.FC = () => {
  const { user } = useAuth();
  const { files: filesList, loading, addFile, updateFile, deleteFile: deleteFileFromContext, changeRecordList, loadErrors } = useData();
  const [searchQuery, setSearchQuery] = useState('');
  const appMode = useAppMode();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [openFile, setOpenFile] = useState<FileRecord | null>(null);
  const [divisionFilter, setDivisionFilter] = useState('');
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [deleteFile, setDeleteFile] = useState<FileRecord | null>(null);
  const [documentDialogOpen, setDocumentDialogOpen] = useState(false);
  const [selectedFileForDoc, setSelectedFileForDoc] = useState<FileRecord | null>(null);

  // Upload form state
  const [uploadName, setUploadName] = useState('');
  const [uploadDivision, setUploadDivision] = useState('');
  const { divisions } = useWorkspace();
  const [uploadDocuments, setUploadDocuments] = useState<DocumentFile[]>([]);

  const canEdit = user?.role === 'admin' || user?.role === 'user' || user?.role === 'manager';
  const isManager = user?.role === 'manager';

  const divisionOptions = divisions.map(d => ({ value: d.id, label: d.name }));

  const filteredFiles = React.useMemo(() => {
    return filesList.filter(file => {
      const query = searchQuery.toLowerCase();
      const matchesSearch = (file.name || '').toLowerCase().includes(query) ||
        (file.documents ?? (file.document ? [file.document] : [])).some(doc => (doc.name || '').toLowerCase().includes(query));
      const matchesDivision = !divisionFilter || divisionFilter === 'all' || file.divisionId === divisionFilter;
      return matchesSearch && matchesDivision;
    });
  }, [filesList, searchQuery, divisionFilter]);

  const allowedExtensions = ['.pdf', '.docx', '.xlsx', '.jpg', '.jpeg', '.png', '.mp4'];
  const blockedExtensions = ['.exe', '.bat', '.sh'];

  const handleUpload = async () => {
    if (!uploadName || (divisions.length > 0 && !uploadDivision) || uploadDocuments.length === 0) {
      toast({
        title: 'Missing information',
        description: 'Please fill in all fields and upload at least one file.',
        variant: 'destructive',
      });
      return;
    }

    try {
      const fileData = {
        name: uploadName,
        divisionId: uploadDivision || undefined,
        uploadedAt: new Date().toISOString().split('T')[0],
        uploadedBy: user?.name || 'Unknown',
        document: uploadDocuments[0],
        documents: uploadDocuments,
      };

      await addFile(fileData);
      toast({
        title: 'File uploaded',
        description: `"${uploadName}" has been uploaded successfully.`,
      });
      resetUploadForm();
      setIsUploadDialogOpen(false);
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to upload file.',
        variant: 'destructive',
      });
    }
  };

  const resetUploadForm = () => {
    setUploadName('');
    setUploadDivision('');
    setUploadDocuments([]);
  };

  const handleDownload = (file: FileRecord, doc?: DocumentFile) => {
    const target = doc || file.documents?.[0] || file.document;
    const url = safeFileUrl(target?.data);
    if (!target || !url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = target.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadAll = (file: FileRecord) => {
    const docs = file.documents?.length ? file.documents : file.document ? [file.document] : [];
    docs.forEach((doc) => {
      const url = safeFileUrl(doc.data);
      if (!url) return;
      const link = document.createElement('a');
      link.href = url;
      link.download = doc.name;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    });
  };

  const handleOpenDocumentDialog = (file: FileRecord) => {
    setSelectedFileForDoc(file);
    setDocumentDialogOpen(true);
  };

  // The open record, kept live, so the dialog shows other people's changes too.
  const docFile = selectedFileForDoc ? (filesList.find(r => r.id === selectedFileForDoc.id) ?? selectedFileForDoc) : null;
  const docsOfFile = (r: NonNullable<typeof docFile>) => r.documents?.length ? r.documents : (r.document ? [r.document] : []);
  // Documents are added and removed one change at a time on the newest copy
  // (changeRecordList), so two people adding files at once both keep theirs.
  const handleAddDocuments = async (docs: DocumentFile[]) => {
    const r = docFile;
    if (!r) return;
    await changeRecordList<DocumentFile>('files', r.id, 'documents', current => addDocuments(current.length ? current : docsOfFile(r), docs));
  };
  const handleRemoveDocument = async (doc: DocumentFile) => {
    const r = docFile;
    if (!r) return;
    await changeRecordList<DocumentFile>('files', r.id, 'documents', current => removeDocument(current.length ? current : docsOfFile(r), doc.data));
  };

  const confirmDelete = async () => {
    if (deleteFile) {
      try {
        await deleteFileFromContext(deleteFile.id);
        toast({
          title: 'File deleted',
          description: `"${deleteFile.name}" has been deleted.`,
        });
        setDeleteFile(null);
      } catch (error) {
        toast({
          title: 'Error',
          description: 'Failed to delete file.',
          variant: 'destructive',
        });
      }
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const docsOf = (file: FileRecord) => (file.documents?.length ? file.documents : file.document ? [file.document] : []);

  return (
    <MainLayout>
      <PageHeader
        title="Files"
        description="Upload and manage your documents"
        action={
          canEdit && (
            <Button onClick={() => setIsUploadDialogOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />
              Upload File
            </Button>
          )
        }
      />

      {appMode ? (
        <>
          <AppSearchBar
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search files..."
            filterCount={divisionFilter && divisionFilter !== 'all' ? 1 : 0}
            onOpenFilters={divisions.length > 0 ? () => setFiltersOpen(true) : undefined}
          />
          <AppRows
            empty={loadErrors.files ? <LoadError what="files" /> : 'No files found.'}
            items={filteredFiles.map(file => {
              const docs = docsOf(file);
              return {
                key: file.id,
                title: file.name,
                lines: [
                  `${docs.length} file${docs.length === 1 ? '' : 's'}, ${formatFileSize(docs.reduce((sum, d) => sum + d.size, 0))}`,
                  [file.uploadedAt, file.uploadedBy].filter(Boolean).join(', '),
                ],
                onClick: () => setOpenFile(file),
              };
            })}
          />
          {divisions.length > 0 && (
            <AppFilterSheet
              open={filtersOpen}
              onOpenChange={setFiltersOpen}
              dropdowns={<FilterDropdown label="Division" value={divisionFilter} onChange={setDivisionFilter} options={divisionOptions} placeholder="All Divisions" />}
              canClear={!!divisionFilter && divisionFilter !== 'all'}
              onClear={() => setDivisionFilter('')}
              showLabel={`Show ${filteredFiles.length} file${filteredFiles.length === 1 ? '' : 's'}`}
            />
          )}
          <AppActionSheet
            open={!!openFile}
            onOpenChange={open => !open && setOpenFile(null)}
            title={openFile?.name ?? ''}
            subtitle={openFile ? [openFile.uploadedAt, openFile.uploadedBy].filter(Boolean).join(', ') : undefined}
            actions={openFile ? [
              { label: 'View documents', onSelect: () => handleOpenDocumentDialog(openFile) },
              ...(docsOf(openFile).length > 0 ? [{ label: 'Download all', onSelect: () => handleDownloadAll(openFile) }] : []),
              ...(canEdit ? [{ label: 'Delete', onSelect: () => setDeleteFile(openFile), destructive: true }] : []),
            ] : []}
          />
        </>
      ) : (
        <>
      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search files..."
          className="sm:w-64"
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
      </div>

      {/* Files Table */}
      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>File Name</TableHead>
              {divisions.length > 0 && <TableHead>Division</TableHead>}
              <TableHead>Size</TableHead>
              <TableHead>Uploaded</TableHead>
              <TableHead>Uploaded By</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredFiles.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-12">
                  <FolderOpen className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">{loadErrors.files ? <LoadError what="files" /> : 'No files found'}</p>
                  {canEdit && (
                    <Button
                      variant="outline"
                      className="mt-4"
                      onClick={() => setIsUploadDialogOpen(true)}
                    >
                      <Plus className="mr-2 h-4 w-4" />
                      Upload your first file
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ) : (
              filteredFiles.map((file) => (
                <TableRow key={file.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                        <File className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium">{file.name}</p>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {(file.documents?.length
                            ? file.documents
                            : file.document ? [file.document] : []
                          ).map((doc, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-muted text-[10px] text-muted-foreground cursor-pointer hover:bg-primary/10 hover:text-primary transition-colors"
                              onClick={(e) => { e.stopPropagation(); handleDownload(file, doc); }}
                            >
                              <FileDown className="h-3 w-3" />
                              {doc.name}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  {divisions.length > 0 && (
                    <TableCell><DivisionBadge divisionId={file.divisionId} /></TableCell>
                  )}
                  <TableCell>
                    {(() => {
                      const docs = file.documents?.length ? file.documents : file.document ? [file.document] : [];
                      const total = docs.reduce((sum, d) => sum + d.size, 0);
                      return formatFileSize(total);
                    })()}
                  </TableCell>
                  <TableCell>{file.uploadedAt}</TableCell>
                  <TableCell>{file.uploadedBy}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="sm" onClick={() => handleOpenDocumentDialog(file)}>
                        <Eye className="h-4 w-4" />
                      </Button>
                      {canEdit && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeleteFile(file)}
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
        </>
      )}

      {/* Upload Dialog */}
      <Dialog open={isUploadDialogOpen} onOpenChange={setIsUploadDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Upload File</DialogTitle>
            <DialogDescription>
              Add a file name and choose the files before saving the record.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="fileName">File Name</Label>
              <Input
                id="fileName"
                value={uploadName}
                onChange={(e) => setUploadName(e.target.value)}
                placeholder="Enter a name for this file"
              />
            </div>
            {divisions.length > 0 && (
              <div className="space-y-2">
                <Label>Division</Label>
                <Select value={uploadDivision} onValueChange={setUploadDivision}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select division" />
                  </SelectTrigger>
                  <SelectContent>
                    {divisions.map(d => (
                      <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2">
              <Label>Documents</Label>
              <MultiDocumentUpload
                documents={uploadDocuments}
                onAdd={docs => setUploadDocuments(prev => addDocuments(prev, docs))}
                onRemove={doc => setUploadDocuments(prev => removeDocument(prev, doc.data))}
              />
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => {
                resetUploadForm();
                setIsUploadDialogOpen(false);
              }}>
                Cancel
              </Button>
              <Button onClick={handleUpload}>
                Upload
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Document Dialog */}
      <Dialog open={documentDialogOpen} onOpenChange={setDocumentDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manage Documents - {selectedFileForDoc?.name}</DialogTitle>
            <DialogDescription>
              View and manage documents for this file.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 max-h-[400px] overflow-y-auto">
            <MultiDocumentUpload
              documents={docFile ? docsOfFile(docFile) : []}
              onAdd={handleAddDocuments}
              onRemove={handleRemoveDocument}
              readOnly={!canEdit}
            />
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <DeleteConfirmDialog
        open={!!deleteFile}
        onOpenChange={(open) => !open && setDeleteFile(null)}
        onConfirm={confirmDelete}
        title="Delete File"
        description={`Are you sure you want to delete "${deleteFile?.name}"? This action cannot be undone.`}
      />
    </MainLayout>
  );
};

export default Files;
