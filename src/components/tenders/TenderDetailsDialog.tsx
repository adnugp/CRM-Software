import React from 'react';
import { Pencil } from 'lucide-react';
import type { Tender } from '@/types';
import { Button } from '@/components/ui/button';
import StatusBadge from '@/components/ui/StatusBadge';
import { DivisionBadge } from '@/components/divisions/DivisionBadge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PAYMENT_LABELS, PRIORITY_LABELS, closingAlert, daysText, formatTenderDate as formatDate, todayIso } from '@/lib/tender-register';

interface Props {
  /** The tender to show; the box is open while this is set. */
  tender: Tender | null;
  onOpenChange: (open: boolean) => void;
  /** Shown as an Edit button for staff who can edit. */
  onEdit?: (tender: Tender) => void;
  /** Phone app only: its list has no row buttons, so these live here. */
  onDocuments?: (tender: Tender) => void;
  onDelete?: (tender: Tender) => void;
}

const DASH = '—';

const Field: React.FC<{ label: string; children: React.ReactNode; wide?: boolean }> = ({ label, children, wide }) => (
  <div className={wide ? 'sm:col-span-2' : undefined}>
    <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
    <dd className="mt-0.5 text-sm text-foreground break-words">{children}</dd>
  </div>
);

const TenderDetailsDialog: React.FC<Props> = ({ tender, onOpenChange, onEdit, onDocuments, onDelete }) => {
  const today = todayIso();
  const value = (text?: string | null) => (text && String(text).trim() ? text : DASH);
  const alert = tender ? closingAlert(tender.deadline, today) : '';

  return (
    <Dialog open={!!tender} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[620px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="pr-6">{tender?.name}</DialogTitle>
          <DialogDescription>{tender?.company || 'No entity'}{tender?.rfqCode ? ` · ${tender.rfqCode}` : ''}</DialogDescription>
        </DialogHeader>
        {tender && (
          <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
            <Field label="Tender Number">{value(tender.rfqCode)}</Field>
            <Field label="Entity">{value(tender.company)}</Field>
            <Field label="Tender Platform">{value(tender.portal)}</Field>
            <Field label="Status"><StatusBadge status={tender.status} variant="tender" /></Field>
            <Field label="Priority">{tender.priority ? PRIORITY_LABELS[tender.priority] : DASH}</Field>
            <Field label="Payment Status">{tender.paymentStatus ? PAYMENT_LABELS[tender.paymentStatus] : DASH}</Field>
            <Field label="Assigned Person">{value(tender.assignedToName)}</Field>
            <Field label="Assigned Person 2">{value(tender.assignedTo2Name)}</Field>
            <Field label="Opening Date">
              {formatDate(tender.openingDate)}
              {tender.openingDate && <span className="text-muted-foreground"> ({daysText(tender.openingDate, today)})</span>}
            </Field>
            <Field label="Closing Date">
              {formatDate(tender.deadline)}
              {tender.deadline && <span className="text-muted-foreground"> ({daysText(tender.deadline, today)})</span>}
            </Field>
            <Field label="Closing Alert">{alert || DASH}</Field>
            <Field label="Estimated Value (AED)">
              {typeof tender.estimatedValue === 'number' ? tender.estimatedValue.toLocaleString(undefined, { maximumFractionDigits: 2 }) : DASH}
            </Field>
            <Field label="Bid Bond Required">{tender.bidBondRequired === true ? 'Yes' : tender.bidBondRequired === false ? 'No' : DASH}</Field>
            <Field label="Submission Date">{formatDate(tender.submissionDate)}</Field>
            <Field label="Follow-up Date">{formatDate(tender.followUpDate)}</Field>
            <Field label="Client">{value(tender.clientName)}</Field>
            <Field label="Division">{tender.divisionId ? <DivisionBadge divisionId={tender.divisionId} /> : DASH}</Field>
            <Field label="Contact Person" wide>{value(tender.contactPerson)}</Field>
            <Field label="Notes" wide><span className="whitespace-pre-wrap">{value(tender.description)}</span></Field>
          </dl>
        )}
        <DialogFooter>
          {tender && onDelete && (
            <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => onDelete(tender)}>
              Delete
            </Button>
          )}
          {tender && onDocuments && (
            <Button variant="outline" onClick={() => onDocuments(tender)}>
              Documents
            </Button>
          )}
          {tender && onEdit && (
            <Button variant="outline" onClick={() => onEdit(tender)}>
              <Pencil className="mr-2 h-4 w-4" /> Edit
            </Button>
          )}
          <Button onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default TenderDetailsDialog;
