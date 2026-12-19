export type { Division } from '@/lib/workspace';
import type { Division } from '@/lib/workspace';
import type { InviteStatus, WorkspaceStatus } from '@/lib/subscription';
import type { PaymentMethodSummary } from '@/lib/payment';
import type { BillingCycle } from '@/config/plans';

export type UserRole = 'admin' | 'user' | 'client' | 'manager';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  company?: string;
  organizationId?: string;
  /** The customer company (workspace) this login belongs to. */
  workspaceId?: string;
  avatar?: string;
  /** The invite this login joined through, if any. */
  inviteId?: string;
}

/** A customer company using the CRM. Its records live under workspaces/{id}/. */
export interface Workspace {
  id: string;
  name: string;
  logoUrl?: string;
  /** Hex colour, e.g. #16a34a. Drives the primary accent colour. */
  brandColor?: string;
  divisions: Division[];
  createdAt?: Date;
  /** Plan state. Missing = 'active' (companies created before plans). */
  status?: WorkspaceStatus;
  /** 'starter' | 'team' | 'business' (src/config/plans.ts) or 'custom'. */
  plan?: string;
  /** Maximum staff; 0 = unlimited. */
  staffLimit?: number;
  /** Staff (non-client) members right now. */
  staffCount?: number;
  trialEndsAt?: Date;
  createdBy?: string;
}

/**
 * workspaces/{id}/private/billing: kept off the workspace record because every
 * member, clients included, can read that. Only the company's admins and the
 * super admin can read this one (firestore.rules).
 */
export interface WorkspaceBilling {
  contactName?: string;
  contactEmail?: string;
  billingCycle?: BillingCycle;
  /** Card on file, once a real payment provider is added. Not stored while in testing. */
  paymentMethod?: PaymentMethodSummary;
}

/**
 * Result of signing up a company or joining by invite: done (true), an error
 * message, or "confirm your email first" (a link was sent to this address).
 */
export type OnboardResult = true | string | { confirmEmail: string };

/** A one-time link that lets someone join a workspace with a given role. */
export interface Invite {
  /** The random document id; it is the secret in the link. */
  id: string;
  workspaceId: string;
  workspaceName: string;
  email: string;
  name: string;
  role: UserRole;
  company?: string;
  organizationId?: string;
  status: InviteStatus;
  invitedBy: string;
  createdAt?: Date;
  expiresAt: Date;
  acceptedBy?: string;
  acceptedAt?: Date;
}

export interface DocumentFile {
  name: string;
  size: number;
  type: string;
  data: string;
}

export interface ProjectTask {
  id: string;
  projectId: string;
  name: string;
  description: string;
  assignedTo: string;
  assignedToName: string;
  dueDate: string;
  status: 'pending' | 'in-progress' | 'completed';
  priority: 'low' | 'medium' | 'high';
  fileAttachment?: DocumentFile;
}

export interface ProjectCost {
  id: string;
  projectId: string;
  description: string;
  amount: number;
  date: string;
  category: string;
  type?: 'debit' | 'credit';
}

export interface Project {
  id: string;
  projectId?: string;
  /** The awarded tender this project was made from, if any. */
  tenderId?: string;
  clientId?: string;
  clientName?: string;
  name: string;
  company: string;
  organizationId?: string;
  /** Directory company this record belongs to (records made from a deal). */
  companyId?: string;
  /** The deal this record was created from. */
  dealId?: string;
  /** Division of the workspace this record belongs to (optional). */
  divisionId?: string;
  status: 'running' | 'in-progress' | 'completed' | 'handed-over';
  assignedTo: string;
  assignedToName: string;
  deadline: string;
  document?: string;
  documentFile?: DocumentFile;
  documents?: DocumentFile[];
  description?: string;
  budget?: number;
  tasks?: ProjectTask[];
  /**
   * Older records only. Costs now live in projects/{id}/private/costs, which
   * clients cannot read; the app moves these there (moveLegacyProjectCosts).
   */
  costs?: ProjectCost[];
  /** Employee ids added to the team by hand (Team & HR). */
  teamMembers?: string[];
  createdAt?: Date;
}

export interface Tender {
  id: string;
  /** The project made when this tender was awarded (it is never made twice). */
  projectRecordId?: string;
  clientId?: string;
  clientName?: string;
  name: string;
  company: string;
  organizationId?: string;
  /** Directory company this record belongs to (records made from a deal). */
  companyId?: string;
  /** The deal this record was created from. */
  dealId?: string;
  rfqCode?: string;
  portal?: string;
  /** Division of the workspace this record belongs to (optional). */
  divisionId?: string;
  /** 'closed' = a running tender past its closing date (shown by liveTenderStatus), or set by hand. */
  status: 'running' | 'submitted' | 'cancelled' | 'to-be-evaluated' | 'winner' | 'awarded' | 'closed';
  assignedTo: string;
  assignedToName: string;
  deadline: string;
  document?: string;
  documentFile?: DocumentFile;
  documents?: DocumentFile[];
  description?: string;
  createdAt?: Date;
  // Tender register fields (see src/lib/tender-register.ts). Blank is '' or null.
  openingDate?: string;
  paymentStatus?: '' | 'paid' | 'unpaid';
  assignedTo2?: string;
  assignedTo2Name?: string;
  priority?: '' | 'high' | 'medium' | 'low';
  estimatedValue?: number | null;
  bidBondRequired?: boolean | null;
  submissionDate?: string;
  contactPerson?: string;
  followUpDate?: string;
  /** Set when a bulk upload created the tender (its summary email covers it). */
  fromUpload?: boolean;
  /** Set by an employee merge: the old employee id this tender was moved from. */
  mergedFrom?: string;
}

export interface Employee {
  id: string;
  name: string;
  email: string;
  department: string;
  position: string;
  phone: string;
  joinDate: string;
  status: 'active' | 'inactive';
  /** Set when this record belongs to a login (same id as the login). Name and email then follow the login. */
  userId?: string;
  createdAt?: Date;
}

export interface Registration {
  id: string;
  name: string;
  company: string;
  organizationId?: string;
  /** Division of the workspace this record belongs to (optional). */
  divisionId?: string;
  type: string;
  registrationDate: string;
  expiryDate: string;
  status: 'active' | 'expired' | 'pending';
  assignedTo?: string;
  assignedToName?: string;
  document?: string;
  documentFile?: DocumentFile;
  createdAt?: Date;
}

export interface Payment {
  id: string;
  description: string;
  amount: number;
  dueDate: string;
  status: 'pending' | 'paid' | 'overdue';
  company: string;
  organizationId?: string;
  createdAt?: Date;
}

export interface Subscription {
  id: string;
  name: string;
  provider: string;
  amount: number;
  billingCycle: 'monthly' | 'yearly';
  nextBillingDate: string;
  status: 'active' | 'cancelled' | 'expired';
  createdAt?: Date;
}

export interface Partner {
  id: string;
  name: string;
  company: string;
  organizationId?: string;
  email: string;
  phone: string;
  /** May be empty for partners added by bulk upload. */
  partnershipType: string;
  category?: string;
  /** YYYY-MM-DD, or empty. */
  since: string;
  /** Services the partner offers; empty or missing means none (NA). */
  services?: string[];
  /** Licenses the partner holds; empty or missing means none (NA). */
  licenses?: string[];
  status: 'active' | 'inactive';
  createdAt?: Date;
}

export interface FileRecord {
  id: string;
  name: string;
  /** No longer set or shown; older records may still have one. */
  category?: string;
  divisionId?: string;
  organizationId?: string;
  uploadedAt: string;
  uploadedBy: string;
  document: DocumentFile;
  documents: DocumentFile[];
  createdAt?: Date;
}

// ---- Sales: companies, contacts and deals --------------------------------
export type { DealStage, ActivityType } from '@/config/pipeline';
import type { DealStage, ActivityType } from '@/config/pipeline';

export interface Company {
  id: string;
  name: string;
  industry?: string;
  phone?: string;
  email?: string;
  website?: string;
  address?: string;
  notes?: string;
  /** Same format as client logins (ORG-XX-NNN); set when a client is invited. */
  organizationId?: string;
  ownerId: string;
  createdAt?: Date;
}

export interface Contact {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  jobTitle?: string;
  companyId?: string;
  notes?: string;
  createdAt?: Date;
}

export interface FollowUp {
  date: string; // YYYY-MM-DD
  note: string;
}

export interface Activity {
  id: string;
  type: ActivityType | 'stage';
  text: string;
  at: string; // ISO time (nested values aren't converted from Timestamps)
  byId: string;
}

export interface ConvertedTo {
  kind: 'tender' | 'project';
  id: string;
}

export interface Deal {
  id: string;
  title: string;
  value: number; // AED
  stage: DealStage;
  companyId: string;
  contactId?: string;
  ownerId: string;
  divisionId?: string;
  expectedCloseDate?: string;
  source?: string;
  nextFollowUp?: FollowUp | null;
  lostReason?: string | null;
  activities: Activity[];
  convertedTo?: ConvertedTo | null;
  wonAt?: Date | null;
  closedAt?: Date | null;
  createdAt?: Date;
}

/** What the New deal form provides; the context adds history and close fields. */
export type NewDeal = Omit<Deal, 'id' | 'activities' | 'createdAt' | 'wonAt' | 'closedAt' | 'lostReason' | 'convertedTo'>;
