import React from 'react';
import { useForm, type Control } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tender } from '@/types';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { DivisionField } from '@/components/divisions/DivisionField';
import { toast } from '@/hooks/use-toast';
import { useData } from '@/contexts/DataContext';
import { useAuth } from '@/contexts/AuthContext';
import { assignablePeople } from '@/lib/team';
import { DEFAULT_PLATFORMS, PAYMENT_LABELS, PRIORITY_LABELS, STATUS_LABELS, TEXT_LIMITS, type TenderStatus } from '@/lib/tender-register';

// Optional choices use 'none' in the form (a Select item cannot be ''), and
// are saved as '' or null.
const NONE = 'none';

const parseAmount = (value: string) => Number(value.replace(/[,\s]/g, ''));

const tenderSchema = z.object({
  name: z.string().min(1, 'Tender name is required').max(TEXT_LIMITS.name, `Name must be at most ${TEXT_LIMITS.name} characters`),
  company: z.string().max(TEXT_LIMITS.company, `Entity must be at most ${TEXT_LIMITS.company} characters`).optional(),
  clientId: z.string().optional(),
  divisionId: z.string().optional(),
  status: z.enum(['running', 'submitted', 'cancelled', 'to-be-evaluated', 'winner', 'awarded', 'closed']),
  assignedTo: z.string().min(1, 'Assignee is required'),
  assignedTo2: z.string(),
  deadline: z.string().optional(),
  openingDate: z.string().optional(),
  rfqCode: z.string().optional(),
  portal: z.string().optional(),
  paymentStatus: z.enum([NONE, 'paid', 'unpaid']),
  priority: z.enum([NONE, 'high', 'medium', 'low']),
  estimatedValue: z.string().refine(
    v => v.trim() === '' || (Number.isFinite(parseAmount(v)) && parseAmount(v) >= 0),
    'Enter an amount, or leave it blank',
  ),
  bidBondRequired: z.enum([NONE, 'yes', 'no']),
  submissionDate: z.string().optional(),
  followUpDate: z.string().optional(),
  contactPerson: z.string().optional(),
  description: z.string().optional(),
});

export type TenderFormData = z.infer<typeof tenderSchema>;

/** What the form hands to onSubmit: ready to save on a tender. */
export type TenderFormValues = Omit<TenderFormData, 'paymentStatus' | 'priority' | 'estimatedValue' | 'bidBondRequired'> & {
  paymentStatus: '' | 'paid' | 'unpaid';
  priority: '' | 'high' | 'medium' | 'low';
  estimatedValue: number | null;
  bidBondRequired: boolean | null;
  assignedToName: string;
  assignedTo2Name: string;
};

interface TenderFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tender?: Tender | null;
  onSubmit: (data: TenderFormValues) => void | Promise<void>;
  /** Starting values for a new tender (e.g. converted from a deal). */
  prefill?: Partial<TenderFormData>;
}

function formValuesFor(tender: Tender | null | undefined, divisionId: string, prefill?: Partial<TenderFormData>): TenderFormData {
  if (!tender) {
    return {
      name: '', company: '', clientId: '', divisionId, status: 'running', assignedTo: '', assignedTo2: NONE,
      deadline: '', openingDate: '', rfqCode: '', portal: '', paymentStatus: NONE, priority: NONE,
      estimatedValue: '', bidBondRequired: NONE, submissionDate: '', followUpDate: '', contactPerson: '', description: '',
      ...prefill,
    };
  }
  return {
    name: tender.name,
    company: tender.company || '',
    clientId: tender.clientId || '',
    divisionId: tender.divisionId || '',
    status: tender.status,
    assignedTo: tender.assignedTo || '',
    assignedTo2: tender.assignedTo2 || NONE,
    deadline: tender.deadline || '',
    openingDate: tender.openingDate || '',
    rfqCode: tender.rfqCode || '',
    portal: tender.portal || '',
    paymentStatus: tender.paymentStatus || NONE,
    priority: tender.priority || NONE,
    estimatedValue: tender.estimatedValue === null || tender.estimatedValue === undefined ? '' : String(tender.estimatedValue),
    bidBondRequired: tender.bidBondRequired === true ? 'yes' : tender.bidBondRequired === false ? 'no' : NONE,
    submissionDate: tender.submissionDate || '',
    followUpDate: tender.followUpDate || '',
    contactPerson: tender.contactPerson || '',
    description: tender.description || '',
  };
}

type Choice = { value: string; label: string };

/** A Select with a "None" choice, for optional fields. */
const OptionalSelect: React.FC<{
  control: Control<TenderFormData>;
  name: 'assignedTo2' | 'paymentStatus' | 'priority' | 'bidBondRequired';
  label: string;
  choices: Choice[];
}> = ({ control, name, label, choices }) => (
  <FormField
    control={control}
    name={name}
    render={({ field }) => (
      <FormItem>
        <FormLabel>{label}</FormLabel>
        <Select onValueChange={field.onChange} value={field.value || NONE}>
          <FormControl>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
          </FormControl>
          <SelectContent>
            <SelectItem value={NONE}>None</SelectItem>
            {choices.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <FormMessage />
      </FormItem>
    )}
  />
);

/** A plain text or date input. */
const TextField: React.FC<{
  control: Control<TenderFormData>;
  name: 'rfqCode' | 'openingDate' | 'deadline' | 'submissionDate' | 'followUpDate' | 'contactPerson' | 'estimatedValue';
  label: string;
  type?: string;
  placeholder?: string;
  list?: string;
}> = ({ control, name, label, type = 'text', placeholder, list }) => (
  <FormField
    control={control}
    name={name}
    render={({ field }) => (
      <FormItem>
        <FormLabel>{label}</FormLabel>
        <FormControl>
          <Input type={type} placeholder={placeholder} list={list} autoComplete="off" {...field} value={field.value ?? ''} />
        </FormControl>
        <FormMessage />
      </FormItem>
    )}
  />
);

const unique = (values: (string | undefined)[]) => {
  const seen = new Set<string>();
  return values
    .map(v => v?.trim())
    .filter((v): v is string => !!v)
    .filter(v => {
      const key = v.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
};

const TenderForm: React.FC<TenderFormProps> = ({
  open,
  onOpenChange,
  tender,
  onSubmit,
  prefill,
}) => {
  const { employees, tenders } = useData();
  const { allUsers } = useAuth();
  const { divisions } = useWorkspace();
  const defaultDivisionId = divisions[0]?.id ?? '';
  const isEditing = !!tender;

  const people = React.useMemo(() => assignablePeople(allUsers, employees), [allUsers, employees]);

  // Entity and platform suggestions from existing tenders (case-insensitive, trimmed).
  const uniqueEntities = React.useMemo(() => unique(tenders.map(t => t.company)).sort(), [tenders]);
  const platforms = React.useMemo(() => unique([...DEFAULT_PLATFORMS, ...tenders.map(t => t.portal)]), [tenders]);

  // Get client users from allUsers
  const clientUsers = React.useMemo(() => {
    return allUsers.filter(u => u.role === 'client');
  }, [allUsers]);

  const form = useForm<TenderFormData>({
    resolver: zodResolver(tenderSchema),
    defaultValues: formValuesFor(tender, defaultDivisionId, prefill),
  });

  React.useEffect(() => {
    form.reset(formValuesFor(tender, defaultDivisionId, prefill));
  }, [tender, form, defaultDivisionId, prefill, open]);

  const firstAssignee = form.watch('assignedTo');
  const nameOf = (id: string) => people.find(p => p.id === id)?.name
    ?? employees.find(e => e.id === id)?.name ?? allUsers.find(u => u.id === id)?.name ?? '';

  // Report success only once the save has gone through; on failure keep the
  // form open so nothing typed is lost (e.g. a read-only company).
  const handleSubmit = async (data: TenderFormData) => {
    const assignedTo2 = data.assignedTo2 === NONE || data.assignedTo2 === data.assignedTo ? '' : data.assignedTo2;
    const values: TenderFormValues = {
      ...data,
      company: data.company?.trim() ?? '',
      assignedTo2,
      assignedToName: nameOf(data.assignedTo),
      assignedTo2Name: assignedTo2 ? nameOf(assignedTo2) : '',
      paymentStatus: data.paymentStatus === NONE ? '' : data.paymentStatus,
      priority: data.priority === NONE ? '' : data.priority,
      estimatedValue: data.estimatedValue.trim() === '' ? null : parseAmount(data.estimatedValue),
      bidBondRequired: data.bidBondRequired === NONE ? null : data.bidBondRequired === 'yes',
    };
    try {
      await onSubmit(values);
    } catch (error) {
      toast({
        title: 'Not saved',
        description: error instanceof Error ? error.message : 'Something went wrong. Please try again.',
        variant: 'destructive',
      });
      return;
    }
    toast({
      title: isEditing ? 'Tender Updated' : 'Tender Created',
      description: `${data.name} has been ${isEditing ? 'updated' : 'created'} successfully.`,
    });
    onOpenChange(false);
    form.reset();
  };

  const toChoices = (labels: Record<string, string>): Choice[] => Object.entries(labels).map(([value, label]) => ({ value, label }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="p-6 pb-2">
          <DialogTitle>{isEditing ? 'Edit Tender' : 'Create New Tender'}</DialogTitle>
          <DialogDescription>
            Only the tender name and the assigned person are required. Everything else can be filled in later.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="flex flex-col h-full overflow-hidden">
            <ScrollArea className="flex-1 h-[55vh] px-6 pb-6 overflow-y-auto">
              <div className="space-y-4 py-2">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tender Name</FormLabel>
                      <FormControl>
                        <Input placeholder="Enter tender name" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="company"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Entity</FormLabel>
                      <FormDescription>
                        The buyer organization this tender is for. Suggestions are from existing tenders.
                      </FormDescription>
                      <FormControl>
                        <div className="relative">
                          <Input
                            placeholder="Enter entity name"
                            {...field}
                            value={field.value ?? ''}
                            autoComplete="off"
                            list="entities-datalist"
                          />
                          <datalist id="entities-datalist">
                            {uniqueEntities.map((entity) => (
                              <option key={entity} value={entity} />
                            ))}
                          </datalist>
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="clientId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Client (Optional)</FormLabel>
                      <FormDescription>
                        The client contact person associated with this tender (different from the entity above).
                      </FormDescription>
                      <Select onValueChange={field.onChange} value={field.value || 'none'}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select client" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="none">No Client</SelectItem>
                          {clientUsers.map((client) => (
                            <SelectItem key={client.id} value={client.id}>
                              {client.name} {client.company ? `(${client.company})` : ''}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <TextField control={form.control} name="rfqCode" label="Rfq/Rfp Code" placeholder="Enter code" />
                  <FormField
                    control={form.control}
                    name="portal"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Tender Platform</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. eSupply" list="platforms-datalist" autoComplete="off" {...field} value={field.value ?? ''} />
                        </FormControl>
                        <datalist id="platforms-datalist">
                          {platforms.map(p => <option key={p} value={p} />)}
                        </datalist>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <DivisionField control={form.control} name="divisionId" />

                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value || 'running'}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {(Object.keys(STATUS_LABELS) as TenderStatus[]).map(s => (
                            <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="assignedTo"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Assigned To</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value || ''}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select assignee" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {people.map((person) => (
                              <SelectItem key={person.id} value={person.id}>
                                {person.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <OptionalSelect
                    control={form.control}
                    name="assignedTo2"
                    label="Assigned Person 2"
                    choices={people.filter(p => p.id !== firstAssignee).map(p => ({ value: p.id, label: p.name }))}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <TextField control={form.control} name="openingDate" label="Opening Date" type="date" />
                  <TextField control={form.control} name="deadline" label="Closing Date" type="date" />
                </div>

                <div className="pt-2 border-t">
                  <h4 className="text-sm font-semibold text-foreground">Register details</h4>
                  <p className="text-xs text-muted-foreground">Optional. These match the columns of the tender register.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <OptionalSelect control={form.control} name="paymentStatus" label="Payment Status" choices={toChoices(PAYMENT_LABELS)} />
                  <OptionalSelect control={form.control} name="priority" label="Priority" choices={toChoices(PRIORITY_LABELS)} />
                  <TextField control={form.control} name="estimatedValue" label="Estimated Value (AED)" placeholder="e.g. 250000" />
                  <OptionalSelect control={form.control} name="bidBondRequired" label="Bid Bond Required" choices={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]} />
                  <TextField control={form.control} name="submissionDate" label="Submission Date" type="date" />
                  <TextField control={form.control} name="followUpDate" label="Follow-up Date" type="date" />
                </div>

                <TextField control={form.control} name="contactPerson" label="Contact Person" placeholder="Name, email, phone" />

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Notes</FormLabel>
                      <FormControl>
                        <Textarea rows={3} placeholder="Anything worth knowing about this tender" {...field} value={field.value ?? ''} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </ScrollArea>

            <DialogFooter className="p-6 pt-2 border-t mt-auto">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" className="gradient-primary text-primary-foreground min-w-[120px]" disabled={form.formState.isSubmitting}>
                {isEditing ? 'Update Tender' : 'Create Tender'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

export default TenderForm;
