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
} from '@/components/ui/dialog';
import { Partner } from '@/types';
import { toast } from '@/hooks/use-toast';
import { trySave } from '@/lib/trySave';
import { PARTNER_LIMITS, listText, parseList } from '@/lib/partner-register';

/** Services or licenses typed as "CCTV, BMS": the same limits as the bulk upload. */
const listField = (many: string) => z.string().max(10000).refine(
  value => parseList(value).every(item => item.length <= PARTNER_LIMITS.item),
  `Each of the ${many} must be ${PARTNER_LIMITS.item} characters or less`,
).refine(
  value => parseList(value).length <= PARTNER_LIMITS.items,
  `At most ${PARTNER_LIMITS.items} ${many}`,
);

// Email, phone, partnership type and date are optional, as for partners
// added by bulk upload, so those partners can still be edited and saved.
const partnerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(PARTNER_LIMITS.name, `Name must be ${PARTNER_LIMITS.name} characters or less`),
  company: z.string().trim().min(1, 'Company is required').max(PARTNER_LIMITS.company, `Company must be ${PARTNER_LIMITS.company} characters or less`),
  email: z.union([z.literal(''), z.string().trim().email('Invalid email address').max(PARTNER_LIMITS.email, 'Email is too long')]),
  phone: z.string().trim().max(PARTNER_LIMITS.phone, `Phone must be ${PARTNER_LIMITS.phone} characters or less`),
  servicesText: listField('services'),
  licensesText: listField('licenses'),
  partnershipType: z.string().optional(),
  category: z.string().optional(),
  partnershipTypeOther: z.string().optional(),
  since: z.string().optional(),
  status: z.enum(['active', 'inactive']),
});

type PartnerFormValues = z.infer<typeof partnerSchema>;

/** What the form saves. */
export type PartnerFormData = Omit<Partner, 'id' | 'createdAt' | 'organizationId'>;

interface PartnerFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  partner?: Partner | null;
  onSubmit: (data: PartnerFormData) => void | Promise<void>;
}

const EMPTY: PartnerFormValues = {
  name: '', company: '', email: '', phone: '', servicesText: '', licensesText: '',
  partnershipType: '', category: '', partnershipTypeOther: '', since: '', status: 'active',
};

const partnershipTypes = [
  'Strategic Partner',
  'Technology Partner',
  'Consulting Partner',
  'Investment Partner',
  'Distribution Partner',
  'Reseller Partner',
  'Others',
];

const partnerCategories = [
  'Technology',
  'Financial',
  'Marketing',
  'Operations',
  'Legal',
  'Other',
];

const PartnerForm: React.FC<PartnerFormProps> = ({
  open,
  onOpenChange,
  partner,
  onSubmit,
}) => {
  const isEditing = !!partner;
  const [otherSpecify, setOtherSpecify] = React.useState('');

  const form = useForm<PartnerFormValues>({
    resolver: zodResolver(partnerSchema),
    defaultValues: EMPTY,
  });

  React.useEffect(() => {
    if (partner) {
      const type = partner.partnershipType || '';
      const isOther = !!type && !partnershipTypes.includes(type);
      form.reset({
        name: partner.name || '',
        company: partner.company || '',
        email: partner.email || '',
        phone: partner.phone || '',
        servicesText: listText(partner.services),
        licensesText: listText(partner.licenses),
        partnershipType: isOther ? 'Others' : type,
        category: partner.category || '',
        partnershipTypeOther: isOther ? type : '',
        since: partner.since || '',
        status: partner.status || 'active',
      });
      setOtherSpecify(isOther ? type : '');
    } else {
      form.reset(EMPTY);
      setOtherSpecify('');
    }
  }, [partner, form]);

  const watchedPartnershipType = form.watch('partnershipType');

  const handleSubmit = async (data: PartnerFormValues) => {
    const payload: PartnerFormData = {
      name: data.name,
      company: data.company,
      email: data.email.toLowerCase(),
      phone: data.phone,
      services: parseList(data.servicesText),
      licenses: parseList(data.licensesText),
      partnershipType: (data.partnershipType === 'Others' ? data.partnershipTypeOther : data.partnershipType) || '',
      category: data.category || '',
      since: data.since || '',
      status: data.status,
    };
    if (!(await trySave(() => onSubmit(payload)))) return;
    toast({
      title: isEditing ? 'Partner Updated' : 'Partner Added',
      description: `${data.name} has been ${isEditing ? 'updated' : 'added'} successfully.`,
    });
    onOpenChange(false);
    form.reset(EMPTY);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Edit Partner' : 'Add New Partner'}</DialogTitle>
          <DialogDescription>
            Name and company are required. Separate several services or licenses with commas.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Contact Name</FormLabel>
                  <FormControl>
                    <Input placeholder="Enter contact name" {...field} />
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
                  <FormLabel>Company Name</FormLabel>
                  <FormControl>
                    <Input placeholder="Enter company name" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email <span className="font-normal text-muted-foreground">(optional)</span></FormLabel>
                    <FormControl>
                      <Input type="email" placeholder="Enter email" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Phone Number <span className="font-normal text-muted-foreground">(optional)</span></FormLabel>
                    <FormControl>
                      <Input placeholder="Enter phone" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="servicesText"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Services</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. CCTV, Access control, BMS (leave empty if none)" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="licensesText"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Licenses</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Civil Defence, SIRA (leave empty if none)" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="partnershipType"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Partnership Type <span className="font-normal text-muted-foreground">(optional)</span></FormLabel>
                  <Select onValueChange={(v) => { field.onChange(v); if (v !== 'Others') setOtherSpecify(''); }} value={field.value || ''}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select partnership type" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {partnershipTypes.map((type) => (
                        <SelectItem key={type} value={type}>
                          {type}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {watchedPartnershipType === 'Others' && (
              <FormField
                control={form.control}
                name="partnershipTypeOther"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Specify Partnership Type</FormLabel>
                    <FormControl>
                      <Input placeholder="Enter partnership type" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={form.control}
              name="category"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Category</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value || ''}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {partnerCategories.map((cat) => (
                        <SelectItem key={cat} value={cat}>
                          {cat}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="since"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Partner Since <span className="font-normal text-muted-foreground">(optional)</span></FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value || 'active'}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select status" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="inactive">Inactive</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="flex justify-end gap-3 pt-4">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" className="gradient-primary text-primary-foreground" disabled={form.formState.isSubmitting}>
                {isEditing ? 'Update Partner' : 'Add Partner'}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

export default PartnerForm;
