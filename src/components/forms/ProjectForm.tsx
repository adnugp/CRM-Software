import React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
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
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Project } from '@/types';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { DivisionField } from '@/components/divisions/DivisionField';
import { toast } from '@/hooks/use-toast';
import { useData } from '@/contexts/DataContext';
import { useAuth } from '@/contexts/AuthContext';

const projectSchema = z.object({
  name: z.string().min(1, 'Project name is required').max(100, 'Name must be less than 100 characters'),
  company: z.string().min(1, 'Company is required').max(100, 'Company must be less than 100 characters'),
  clientId: z.string().optional(),
  divisionId: z.string().optional(),
  status: z.enum(['running', 'in-progress', 'completed', 'handed-over']),
  assignedTo: z.string().min(1, 'Assignee is required'),
  deadline: z.string().min(1, 'Deadline is required'),
  budget: z.coerce.number().min(0, 'Budget must be a positive number').optional(),
  description: z.string().max(2000, 'Description must be less than 2000 characters').optional(),
});

export type ProjectFormData = z.infer<typeof projectSchema>;

interface ProjectFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project?: Project | null;
  onSubmit: (data: ProjectFormData) => void | Promise<void>;
  /** Starting values for a new project (e.g. created from a deal). */
  prefill?: Partial<ProjectFormData>;
}

const ProjectForm: React.FC<ProjectFormProps> = ({
  open,
  onOpenChange,
  project,
  onSubmit,
  prefill,
}) => {
  const { employees } = useData();
  const { allUsers } = useAuth();
  const { divisions } = useWorkspace();
  const defaultDivisionId = divisions[0]?.id ?? '';
  const isEditing = !!project;

  // Get client users from allUsers
  const clientUsers = React.useMemo(() => {
    return allUsers.filter(u => u.role === 'client');
  }, [allUsers]);

  const staffAssignees = React.useMemo(() => {
    const staff = allUsers.filter(u => u.role !== 'client');
    if (staff.length > 0) {
      return staff;
    }
    return employees.map(e => ({ id: e.id, name: e.name }));
  }, [allUsers, employees]);

  const form = useForm<ProjectFormData>({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      name: project?.name || '',
      company: project?.company || '',
      clientId: project?.clientId || '',
      divisionId: project?.divisionId || defaultDivisionId,
      status: project?.status || 'running',
      assignedTo: project?.assignedTo || '',
      deadline: project?.deadline || '',
      budget: project?.budget || 0,
      description: project?.description || '',
    },
  });

  React.useEffect(() => {
    if (project) {
      form.reset({
        name: project.name,
        company: project.company,
        clientId: project.clientId || '',
        divisionId: project.divisionId || '',
        status: project.status,
        assignedTo: project.assignedTo,
        deadline: project.deadline,
        budget: project.budget || 0,
        description: project.description || '',
      });
    } else {
      form.reset({
        name: '',
        company: '',
        clientId: '',
        divisionId: defaultDivisionId,
        status: 'running',
        assignedTo: '',
        deadline: '',
        budget: 0,
        description: '',
        ...prefill,
      });
    }
  }, [project, form, defaultDivisionId, prefill, open]);

  // Report success only once the save has gone through; on failure keep the
  // form open so nothing typed is lost (e.g. a read-only company).
  const handleSubmit = async (data: ProjectFormData) => {
    try {
      await onSubmit(data);
    } catch (error) {
      toast({
        title: 'Not saved',
        description: error instanceof Error ? error.message : 'Something went wrong. Please try again.',
        variant: 'destructive',
      });
      return;
    }
    toast({
      title: isEditing ? 'Project Updated' : 'Project Created',
      description: `${data.name} has been ${isEditing ? 'updated' : 'created'} successfully.`,
    });
    onOpenChange(false);
    form.reset();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[550px] max-h-[90vh] flex flex-col p-0">
        <DialogHeader className="p-6 pb-2">
          <DialogTitle>{isEditing ? 'Edit Project' : 'Create New Project'}</DialogTitle>
          <DialogDescription>
            Enter project details, client, ownership, status, assignment, deadline, and budget.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="flex flex-col h-full overflow-hidden">
            <ScrollArea className="flex-1 h-[50vh] px-6 pb-6 overflow-y-auto">
              <div className="space-y-4 py-2">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Project Name</FormLabel>
                      <FormControl>
                        <Input placeholder="Enter project name" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Description (optional)</FormLabel>
                      <FormControl>
                        <Textarea rows={3} placeholder="What this project covers" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="clientId"
                  render={({ field }) => (
                    <FormItem className="relative border-primary/30 bg-primary/5 rounded-lg p-4 -mx-2">
                      <div className="absolute -top-3 left-4 bg-primary text-primary-foreground text-xs font-bold px-2 py-0.5 rounded">
                        IMPORTANT
                      </div>
                      <FormLabel className="text-base font-semibold">Client</FormLabel>
                      <Select 
                        onValueChange={(value) => {
                          field.onChange(value);
                          if (value && value !== 'none') {
                            const selectedClient = clientUsers.find(c => c.id === value);
                            if (selectedClient?.company) {
                              form.setValue('company', selectedClient.company);
                            }
                          }
                        }} 
                        value={field.value || 'none'}
                      >
                        <FormControl>
                          <SelectTrigger className="border-primary/50 bg-background">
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

                <FormField
                  control={form.control}
                  name="company"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Company</FormLabel>
                      <FormControl>
                        <Input placeholder="Enter company name" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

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
                          <SelectItem value="running">Running</SelectItem>
                          <SelectItem value="in-progress">In Progress</SelectItem>
                          <SelectItem value="completed">Completed</SelectItem>
                          <SelectItem value="handed-over">Handed Over</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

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
                          {staffAssignees.map((assignee) => (
                            <SelectItem key={assignee.id} value={assignee.id}>
                              {assignee.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="deadline"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Deadline</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="budget"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Total Budget (AED)</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder="Enter total project budget" {...field} />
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
                {isEditing ? 'Update Project' : 'Create Project'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

export default ProjectForm;
