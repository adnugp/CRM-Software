import React from 'react';
import { Pencil } from 'lucide-react';
import type { Partner } from '@/types';
import { Button } from '@/components/ui/button';
import StatusBadge from '@/components/ui/StatusBadge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatTenderDate as formatDate } from '@/lib/tender-register';

interface Props {
  /** The partner to show; the box is open while this is set. */
  partner: Partner | null;
  onOpenChange: (open: boolean) => void;
  onEdit: (partner: Partner) => void;
}

const DASH = '—';

const Field: React.FC<{ label: string; children: React.ReactNode; wide?: boolean }> = ({ label, children, wide }) => (
  <div className={wide ? 'sm:col-span-2' : undefined}>
    <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
    <dd className="mt-0.5 text-sm text-foreground break-words">{children}</dd>
  </div>
);

/** Services or licenses as tags, or "NA" when there are none. */
const Tags: React.FC<{ items?: string[] }> = ({ items }) => (
  items && items.length ? (
    <div className="mt-1 flex flex-wrap gap-1.5">
      {items.map(item => (
        <span key={item} className="rounded-full bg-muted px-2 py-0.5 text-xs text-foreground">{item}</span>
      ))}
    </div>
  ) : <span className="text-muted-foreground">NA</span>
);

const PartnerDetailsDialog: React.FC<Props> = ({ partner, onOpenChange, onEdit }) => {
  const value = (text?: string | null) => (text && String(text).trim() ? text : DASH);
  return (
    <Dialog open={!!partner} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="pr-6">{partner?.name}</DialogTitle>
          <DialogDescription>{partner?.company}</DialogDescription>
        </DialogHeader>
        {partner && (
          <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
            <Field label="Email">
              {partner.email ? <a href={`mailto:${partner.email}`} className="text-primary hover:underline">{partner.email}</a> : DASH}
            </Field>
            <Field label="Phone Number">{value(partner.phone)}</Field>
            <Field label="Services" wide><Tags items={partner.services} /></Field>
            <Field label="Licenses" wide><Tags items={partner.licenses} /></Field>
            <Field label="Partnership Type">{value(partner.partnershipType)}</Field>
            <Field label="Category">{value(partner.category)}</Field>
            <Field label="Partner Since">{formatDate(partner.since)}</Field>
            <Field label="Status"><StatusBadge status={partner.status} variant="partner" /></Field>
          </dl>
        )}
        <DialogFooter>
          {partner && (
            <Button variant="outline" onClick={() => onEdit(partner)}>
              <Pencil className="mr-2 h-4 w-4" /> Edit
            </Button>
          )}
          <Button onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default PartnerDetailsDialog;
