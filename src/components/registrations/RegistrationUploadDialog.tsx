import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Loader2 } from 'lucide-react';
import type { Registration } from '@/types';
import { useData } from '@/contexts/DataContext';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { assignablePeople } from '@/lib/team';
import { readRegistrationSheet, type RegistrationSheetResult } from '@/lib/registration-register';
import { saveImported, todayIso } from '@/lib/tender-register';
import { readRowsInBackground } from '@/lib/read-sheet';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/hooks/use-toast';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const MAX_BYTES = 5 * 1024 * 1024;
const NO_DIVISION = 'none';

type Phase = 'pick' | 'reading' | 'review' | 'saving';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Registrations → "Bulk upload": download the template, upload a filled sheet,
 * check every row, then save the good ones.
 * Rules for reading rows live in src/lib/registration-register.ts.
 */
const RegistrationUploadDialog: React.FC<Props> = ({ open, onOpenChange }) => {
  const { registrations, employees, addRegistration, loading, loadErrors } = useData();
  const { allUsers } = useAuth();
  const { divisions } = useWorkspace();
  const fileInput = useRef<HTMLInputElement>(null);

  const [phase, setPhase] = useState<Phase>('pick');
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState<RegistrationSheetResult | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(0);
  const [makingTemplate, setMakingTemplate] = useState(false);
  const [divisionId, setDivisionId] = useState(divisions[0]?.id ?? NO_DIVISION);

  // Duplicates are checked against the registrations on screen, and names
  // against the people loaded, so wait until both have loaded.
  const notReady = loadErrors.registrations || loadErrors.employees
    ? 'Registrations or employees could not be loaded, so duplicates cannot be checked. Reload the page and try again.'
    : loading.registrations || loading.employees ? 'Loading registrations…' : '';

  const people = useMemo(() => assignablePeople(allUsers, employees), [allUsers, employees]);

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
      const { buildRegistrationTemplate } = await import('@/lib/registration-excel');
      const data = await buildRegistrationTemplate({ people: people.map(p => p.name) });
      const url = URL.createObjectURL(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'registration-template.xlsx';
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
      const rows = await readRowsInBackground(await file.arrayBuffer(), 'registrations');
      const read = readRegistrationSheet(rows, { people, existing: registrations, today: todayIso() });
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

  const importRegistrations = async () => {
    if (!result) return;
    const total = result.ready.length;
    const division = divisionId === NO_DIVISION ? '' : divisionId;
    setPhase('saving');
    const outcome = await saveImported(
      result.ready.map(r => r.registration),
      registration => addRegistration({ ...registration, divisionId: division } as Omit<Registration, 'id'>),
      setSaved,
    );
    if (outcome.error) {
      console.error('Registration upload error:', outcome.error);
      toast({
        title: `Stopped after ${outcome.saved} of ${total}`,
        description: `${outcome.error} Upload the same file again to add the rest; saved registrations are skipped.`,
        variant: 'destructive',
      });
    } else {
      toast({ title: `${plural(outcome.saved, 'registration')} added` });
    }
    onOpenChange(false);
  };

  const saving = phase === 'saving';
  const listed = result ? [
    ...result.problems.map(p => ({ row: p.row, name: p.name, what: p.problems.join('. '), problem: true })),
    ...result.skipped.map(s => ({ row: s.row, name: s.name, what: `Skipped: ${s.reason.charAt(0).toLowerCase()}${s.reason.slice(1)}`, problem: false })),
  ].sort((a, b) => a.row - b.row) : [];

  return (
    <Dialog open={open} onOpenChange={next => !saving && onOpenChange(next)}>
      <DialogContent className="sm:max-w-[640px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Bulk upload registrations</DialogTitle>
          <DialogDescription>Add many registrations at once from an Excel sheet.</DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <section className="space-y-2">
            <p className="text-sm font-medium">1. Get the template</p>
            <p className="text-sm text-muted-foreground">
              Columns: Registration Name, Company, Type, Registration Date, Expiry Date, Status and Assigned To,
              with drop-down lists for type, status and people. Leave Status blank for Active (or Expired once the
              expiry date has passed).
            </p>
            <Button type="button" variant="outline" onClick={downloadTemplate} disabled={makingTemplate || saving}>
              {makingTemplate ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
              Download template
            </Button>
          </section>

          <section className="space-y-3">
            <p className="text-sm font-medium">2. Upload the filled sheet</p>
            {divisions.length > 0 && (
              <div className="space-y-1.5">
                <Label>Division for these registrations</Label>
                <Select value={divisionId} onValueChange={setDivisionId} disabled={saving}>
                  <SelectTrigger aria-label="Division for these registrations" className="sm:w-72"><SelectValue /></SelectTrigger>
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
              {listed.length > 0 && (
                <div className="max-h-64 overflow-y-auto rounded border">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-muted text-left">
                      <tr>
                        <th className="px-2 py-1.5 font-medium">Row</th>
                        <th className="px-2 py-1.5 font-medium">Registration</th>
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
              {result.problems.length > 0 && (
                <p className="text-sm text-muted-foreground">Rows with problems are not saved. Fix them in the sheet and upload it again; registrations already saved are skipped.</p>
              )}
            </section>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button
            onClick={importRegistrations}
            disabled={!result || result.ready.length === 0 || phase !== 'review' || !!notReady}
            className="gradient-primary text-primary-foreground"
          >
            {saving ? (
              <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving {saved} of {result?.ready.length}…</>
            ) : (
              `Import ${plural(result?.ready.length ?? 0, 'registration')}`
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default RegistrationUploadDialog;
