import type { UserRole } from '../config/routes';
import type { LenderCreditOverviewData } from './financial';

export type SharingCategory =
  | 'revenue_summary'
  | 'receivables_summary'
  | 'existing_debt'
  | 'cash_flow_summary'
  | 'customer_concentration'
  | 'customer_identities'
  | 'customer_transactions'
  | 'supplier_details'
  | 'expense_details'
  | 'bank_details';

export type SharingPermissions = Record<SharingCategory, boolean>;

export interface SharingStateData {
  permissions: SharingPermissions;
  updated_at: string;
  updated_by: string;
}

export interface SharingPreviewRequest {
  permissions: SharingPermissions;
}

export interface SharingPreviewData {
  permissions: SharingPermissions;
  visible_to_lender: SharingCategory[];
  hidden_from_lender: SharingCategory[];
  restricted_lender_fields: string[];
  summary_note: string;
  lender_overview_preview?: LenderCreditOverviewData;
}

export type DataRequestStatus = 'pending' | 'approved' | 'declined';

export interface DataRequestItem {
  id: string;
  category: SharingCategory;
  reason: string;
  status: DataRequestStatus;
  created_at: string;
  requested_by: string;
  responded_at: string | null;
  response_note: string | null;
}

export interface DataRequestListData {
  requests: DataRequestItem[];
}

export interface CreateDataRequestPayload {
  category: SharingCategory;
  reason: string;
}

export type DataRequestDecision = 'approve' | 'decline';

export interface RespondDataRequestPayload {
  decision: DataRequestDecision;
  response_note?: string;
}

export interface DemoSessionRequest {
  role: UserRole;
}

export interface DemoSessionData {
  session_id: string;
  role: UserRole;
  actor_name: string;
  business_name: string;
  active_permissions: SharingPermissions | null;
  issued_at: string;
}

export interface HealthData {
  service: string;
  status: 'ok' | 'degraded';
  database: 'connected' | 'mocked';
  version: string;
  timestamp: string;
}
