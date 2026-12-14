import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Loader2 } from 'lucide-react';
import type { Tender } from '@/types';
import { useData } from '@/contexts/DataContext';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { assignablePeople } from '@/lib/team';
import { DEFAULT_PLATFORMS, readRegister, saveImported, type Cell, type RegisterResult } from '@/lib/tender-register';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/hooks/use-toast';
import { requestUploadSummary } from '@/services/firestore';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const MAX_BYTES = 5 * 1024 * 1024;
const NO_DIVISION = 'none';

type Phase = 'pick' | 'reading' | 'review' | 'saving';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Read the sheet in a background worker, so a large file can't freeze the page. */
function readRowsInBackground(data: ArrayBuffer): Promise<Cell[][]> {
  if (typeof Worker === 'undefined') return import('@/lib/tender-excel').then(m => m.readSheetRows(data));
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../../lib/tender-excel.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent<{ rows?: Cell[][]; error?: string }>) => {
      worker.terminate();
      if (event.data.rows) resolve(event.data.rows);
      else reject(new Error(event.data.error ?? 'Could not read the file'));
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || 'Could not read the file'));
    };
    worker.postMessage(data, [data]);
  });
}

/**
 * Tenders → "Bulk upload": download the template, upload a filled sheet (or
 * the existing tender register), check every row, then save the good ones.
 * Rules for reading rows live in src/lib/tender-register.ts.
 */
const TenderUploadDialog: React.FC<Props> = ({ open, onOpenChange }) => {
  const { tenders, employees, addTender, loading, loadErrors } = useData();
  const { allUsers } = useAuth();
  const { divisions, workspaceId } = useWorkspace();
  const fileInput = useRef<HTMLInputElement>(null);

  const [phase, setPhase] = useState<Phase>('pick');
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState<RegisterResult | null>(null);
  const [error, setError] = useState('');
  const [divisionId, setDivisionId] = useState(divisions[0]?.id ?? NO_DIVISION);
  const [saved, setSaved] = useState(0);
  const [makingTemplate, setMakingTemplate] = useState(false);

  // Duplicates are checked against the tenders on screen, so wait until they
  // (and the people to match names against) have loaded.
  const notReady = loadErrors.tenders || loadErrors.employees
    ? 'Tenders or employees could not be loaded, so duplicates cannot be checked. Reload the page and try again.'
    : loading.tenders || loading.employees ? 'Loading tenders…' : '';

  const people = useMemo(() => assignablePeople(allUsers, employees), [allUsers, employees]);
  const platforms = useMemo(() => {
    const seen = new Set<string>();
    return [...DEFAULT_PLATFORMS, ...tenders.map(t => t.portal ?? '')]
      .map(p => p.trim())
      .filter(p => p && !seen.has(p.toLowerCase()) && seen.add(p.toLowerCase()));
  }, [tenders]);

  // Start fresh each time it opens.
  useEffect(() => {
    if (!open) return;
    setPhase('pick');
    setFileName('');
    setResult(null);
    setError('');
    setSaved(0);
    setDivisionId(divisions[0]?.id ?? NO_DIVISION);
  }, [open, divisions]);

  const downloadTemplate = async () => {
    setMakingTemplate(true);
    try {
      const { buildTemplate } = await import('@/lib/tender-excel');
      const data = await buildTemplate({ people: people.map(p => p.name), platforms });
      const url = URL.createObjectURL(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'tender-template.xlsx';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      console.error('Template error:', err);
      toast({ title: 'Could not make the template', description: 'Please try again.', variant: 'destructive' });
    } finally {
      setMakingTemplate(false);
    }
  };

  const readFile = async (file: File) => {
    setError('');
    setResult(null);
    setFileName(file.name);
    if (file.size > MAX_BYTES) {
      setError('This file is over 5 MB.');
      return;
    }
    setPhase('reading');
    try {
      const rows = await readRowsInBackground(await file.arrayBuffer());
      const read = readRegister(rows, { people, existing: tenders });
      if (read.error) {
        setError(read.error);
        setPhase('pick');
        return;
      }
      setResult(read);
      setPhase('review');
    } catch (err) {
      console.error('Read sheet error:', err);
      setError('Could not read this file. Save it as .xlsx and try again.');
      setPhase('pick');
    }
  };

  const importTenders = async () => {
    if (!result) return;
    const total = result.ready.length;
    setPhase('saving');
    const division = divisionId === NO_DIVISION ? '' : divisionId;
    const outcome = await saveImported(
      result.ready.map(r => r.tender),
      tender => addTender({ ...tender, fromUpload: true, divisionId: division, clientId: '', clientName: '' } as Omit<Tender, 'id'>),
      setSaved,
    );
    // One "tenders assigned to you" email per person, sent by a Cloud Function.
    let emailNote = '';
    if (outcome.ids.length) {
      try {
        await requestUploadSummary(workspaceId, outcome.ids);
      } catch (err) {
        console.error('Upload summary request failed:', err);
        emailNote = ' Assignment emails were not sent for this upload.';
      }
    }
    const noProject = outcome.noProject.length
      ? ` ${plural(outcome.noProject.length, 'awarded tender')} saved without a project: ${outcome.noProject.join(', ')}. Open each one and press Update to create it.`
      : '';
    if (outcome.error) {
      console.error('Bulk upload error:', outcome.error);
      toast({
        title: `Stopped after ${outcome.saved} of ${total}`,
        description: `${outcome.error} Upload the same file again to add the rest; saved tenders are skipped.${noProject}${emailNote}`,
        variant: 'destructive',
      });
    } else {
      toast({
        title: `${plural(outcome.saved, 'tender')} added`,
        description: (noProject + emailNote).trim() || undefined,
        variant: noProject || emailNote ? 'destructive' : 'default',
      });
    }
    onOpenChange(false);
  };

  const saving = phase === 'saving';
  const missingPeople = result?.problems.some(p => p.problems.some(text => text.startsWith('No one called'))) ?? false;
  const listed = result ? [
    ...result.problems.map(p => ({ row: p.row, name: p.name, what: p.problems.join('. '), problem: true })),
    ...result.skipped.map(s => ({ row: s.row, name: s.name, what: `Skipped: ${s.reason.charAt(0).toLowerCase()}${s.reason.slice(1)}`, problem: false })),
  ].sort((a, b) => a.row - b.row) : [];

  return (
    <Dialog open={open} onOpenChange={next => !saving && onOpenChange(next)}>
      <DialogContent className="sm:max-w-[640px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Bulk upload tenders</DialogTitle>
          <DialogDescription>
            Add many tenders at once from an Excel sheet. You can also upload your existing tender register.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <section className="space-y-2">
            <p className="text-sm font-medium">1. Get the template</p>
            <p className="text-sm text-muted-foreground">It has the register's columns and drop-down lists for status, payment, priority, platform and people.</p>
            <Button type="button" variant="outline" onClick={downloadTemplate} disabled={makingTemplate || saving}>
              {makingTemplate ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
              Download template
            </Button>
          </section>

          <section className="space-y-3">
            <p className="text-sm font-medium">2. Upload the filled sheet</p>
            {divisions.length > 0 && (
              <div className="space-y-1.5">
                <Label>Division for these tenders</Label>
                <Select value={divisionId} onValueChange={setDivisionId} disabled={saving}>
                  <SelectTrigger aria-label="Division for these tenders" className="sm:w-72"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_DIVISION}>No division</SelectItem>
                    {divisions.map(d => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            <input
              ref={fileInput}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              aria-label="Excel file"
              onChange={e => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void readFile(file);
              }}
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="outline" onClick={() => fileInput.current?.click()} disabled={phase === 'reading' || saving || !!notReady}>
                {phase === 'reading' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileSpreadsheet className="mr-2 h-4 w-4" />}
                {fileName ? 'Choose another file' : 'Choose Excel file'}
              </Button>
              {fileName && <span className="text-sm text-muted-foreground truncate max-w-[16rem]">{fileName}</span>}
            </div>
            {notReady && <p className="text-sm text-muted-foreground">{notReady}</p>}
            {error && <p className="text-sm text-destructive">{error}</p>}
          </section>

          {result && (
            <section className="space-y-3 rounded-lg border p-3">
              <p className="flex items-center gap-2 text-sm font-medium">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                {result.ready.length} ready · {result.skipped.length} skipped · {result.problems.length} with problems
              </p>
              {result.awarded > 0 && (
                <p className="text-sm text-muted-foreground">
                  {plural(result.awarded, 'awarded tender')} will also create {result.awarded === 1 ? 'a project' : 'projects'}.
                </p>
              )}
              {listed.length > 0 && (
                <div className="max-h-64 overflow-y-auto rounded border">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-muted text-left">
                      <tr>
                        <th className="px-2 py-1.5 font-medium">Row</th>
                        <th className="px-2 py-1.5 font-medium">Tender</th>
                        <th className="px-2 py-1.5 font-medium">What's wrong</th>
                      </tr>
                    </thead>
                    <tbody>
                      {listed.map(item => (
                        <tr key={`${item.row}-${item.problem}`} className="border-t align-top">
                          <td className="px-2 py-1.5 tabular-nums">{item.row}</td>
                          <td className="px-2 py-1.5">{item.name || <span className="text-muted-foreground">(no name)</span>}</td>
                          <td className={`px-2 py-1.5 ${item.problem ? 'text-destructive' : 'text-muted-foreground'}`}>
                            {item.problem && <AlertTriangle className="mr-1 inline h-3.5 w-3.5" />}
                            {item.what}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {missingPeople && (
                <p className="text-sm text-muted-foreground">Add them on the Employees page first, then upload again.</p>
              )}
              {result.problems.length > 0 && (
                <p className="text-sm text-muted-foreground">Rows with problems are not saved. Fix them in the sheet and upload it again; tenders already saved are skipped.</p>
              )}
            </section>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button
            onClick={importTenders}
            disabled={!result || result.ready.length === 0 || phase !== 'review' || !!notReady}
            className="gradient-primary text-primary-foreground"
          >
            {saving ? (
              <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving {saved} of {result?.ready.length}…</>
            ) : (
              `Import ${plural(result?.ready.length ?? 0, 'tender')}`
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default TenderUploadDialog;
