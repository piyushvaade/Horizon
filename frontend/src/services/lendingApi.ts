import { ENV } from '../config/env';
import type { UserRole } from '../config/routes';
import { apiRequest, getRoleSessionId } from './api';

async function apiGet<T>(
  endpoint: string,
  options: { role: UserRole; query?: Record<string, string | number | boolean | undefined> },
) {
  return apiRequest<T>(endpoint, {
    method: 'GET',
    query: options.query,
  });
}

async function apiPost<T>(
  endpoint: string,
  body: unknown,
  _options: { role: UserRole },
) {
  return apiRequest<T, unknown>(endpoint, {
    method: 'POST',
    body,
  });
}

export type ApplicationStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'DOCUMENTS_REQUIRED'
  | 'DOCUMENTS_SUBMITTED'
  | 'ON_HOLD'
  | 'CONDITIONALLY_APPROVED'
  | 'APPROVED'
  | 'REJECTED'
  | 'WITHDRAWN';

export type DocumentRequestStatus =
  | 'REQUESTED'
  | 'SUBMITTED'
  | 'UNDER_VERIFICATION'
  | 'VERIFIED'
  | 'RESUBMISSION_REQUIRED'
  | 'UNAVAILABLE'
  | 'CANCELLED';

export type DocumentPriority = 'NORMAL' | 'HIGH' | 'URGENT';

export interface ApplicationStatusHistoryItem {
  id: number;
  previous_status: string | null;
  new_status: string;
  changed_by_user_id: number;
  changed_by_role: string;
  reason_or_remarks: string | null;
  created_at: string;
}

export interface LoanApplicationSummary {
  id: number;
  reference_number: string;
  business_id: number;
  business_name: string;
  owner_user_id: number;
  owner_name: string;
  assigned_lender_id: number | null;
  assigned_lender_name: string | null;
  requested_amount: number;
  loan_purpose: string;
  requested_tenure_months: number | null;
  status: ApplicationStatus;
  pending_document_count: number;
  required_owner_actions: string[];
  submitted_at: string;
  updated_at: string;
}

export interface LoanApplicationDetail extends LoanApplicationSummary {
  owner_remarks: string | null;
  lender_owner_visible_remarks: string | null;
  lender_internal_notes: string | null;
  approved_amount: number | null;
  annual_interest_rate: number | null;
  approved_tenure_months: number | null;
  estimated_emi: number | null;
  approval_conditions: string | null;
  rejection_reason: string | null;
  decision_date: string | null;
  status_history: ApplicationStatusHistoryItem[];
}

export interface DocumentSubmissionItem {
  id: number;
  document_request_id: number;
  version_number: number;
  uploaded_by_user_id: number;
  original_filename: string;
  content_type: string;
  file_size_bytes: number;
  submission_remarks: string | null;
  created_at: string;
}

export interface DocumentReviewHistoryItem {
  id: number;
  document_request_id: number;
  submission_id: number | null;
  reviewer_user_id: number;
  action: string;
  remarks: string | null;
  created_at: string;
}

export interface DocumentRequestItem {
  id: number;
  request_code: string;
  application_id: number;
  requested_by_lender_id: number;
  owner_id: number;
  document_type: string;
  custom_document_title: string | null;
  display_title: string;
  description: string | null;
  reason: string;
  reporting_period: string | null;
  submission_deadline: string | null;
  priority: DocumentPriority;
  status: DocumentRequestStatus;
  unavailable_reason: string | null;
  extension_requested_until: string | null;
  extension_reason: string | null;
  extension_status: string | null;
  extension_response_note: string | null;
  created_at: string;
  updated_at: string;
  submissions: DocumentSubmissionItem[];
  review_history: DocumentReviewHistoryItem[];
}

export interface ConversationSummary {
  id: number;
  application_id: number;
  application_reference: string;
  application_status: string;
  participant_name: string;
  participant_role: string;
  unread_count: number;
  last_message_preview: string | null;
  last_message_at: string | null;
  updated_at: string;
}

export interface ConversationMessageItem {
  id: number;
  conversation_id: number;
  sender_user_id: number | null;
  sender_name: string;
  sender_role: 'owner' | 'lender' | 'system';
  message_type: 'text' | 'system_event';
  body: string;
  related_document_request_id: number | null;
  is_read_by_owner: boolean;
  is_read_by_lender: boolean;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  recipient_user_id: number;
  notification_type: string;
  title: string;
  message: string;
  related_application_id: number | null;
  related_document_request_id: number | null;
  is_read: boolean;
  created_at: string;
}

async function apiPatch<T>(
  endpoint: string,
  role: UserRole,
  body?: unknown,
): Promise<T> {
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const withoutDuplicateApi =
    ENV.apiBaseUrl.endsWith('/api') && cleanEndpoint.startsWith('/api/')
      ? cleanEndpoint.slice(4)
      : cleanEndpoint;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'X-Horizon-Role': role,
  };
  const sessionId = getRoleSessionId(role);
  if (sessionId) {
    headers['X-Horizon-Session'] = sessionId;
  }
  const res = await fetch(`${ENV.apiBaseUrl}${withoutDuplicateApi}`, {
    method: 'PATCH',
    credentials: 'include',
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.detail || 'Request failed');
  }
  return json.data as T;
}

// Loan Applications
export async function listLoanApplications(
  role: UserRole,
  statusFilter?: string,
): Promise<LoanApplicationSummary[]> {
  const res = await apiGet<LoanApplicationSummary[]>('/api/loan-applications', {
    role,
    query: statusFilter ? { status_filter: statusFilter } : undefined,
  });
  return res.data;
}

export async function getLoanApplication(
  role: UserRole,
  applicationId: number,
): Promise<LoanApplicationDetail> {
  const res = await apiGet<LoanApplicationDetail>(
    `/api/loan-applications/${applicationId}`,
    { role },
  );
  return res.data;
}

export async function createLoanApplication(
  role: UserRole,
  payload: {
    requested_amount: number;
    loan_purpose: string;
    requested_tenure_months?: number;
    owner_remarks?: string;
  },
): Promise<LoanApplicationDetail> {
  const res = await apiPost<LoanApplicationDetail>(
    '/api/loan-applications',
    payload,
    { role },
  );
  return res.data;
}

export async function updateLoanApplicationStatus(
  role: UserRole,
  applicationId: number,
  payload: {
    new_status: ApplicationStatus;
    owner_visible_remarks?: string;
    lender_internal_notes?: string;
  },
): Promise<LoanApplicationDetail> {
  return apiPatch<LoanApplicationDetail>(
    `/api/loan-applications/${applicationId}/status`,
    role,
    payload,
  );
}

export async function recordApplicationDecision(
  role: UserRole,
  applicationId: number,
  payload: {
    decision: 'APPROVED' | 'CONDITIONALLY_APPROVED' | 'REJECTED';
    approved_amount?: number;
    annual_interest_rate?: number;
    approved_tenure_months?: number;
    approval_conditions?: string;
    rejection_reason?: string;
    owner_visible_remarks?: string;
    lender_internal_notes?: string;
  },
): Promise<LoanApplicationDetail> {
  const res = await apiPost<LoanApplicationDetail>(
    `/api/loan-applications/${applicationId}/decision`,
    payload,
    { role },
  );
  return res.data;
}

// Document Requests
export async function listApplicationDocumentRequests(
  role: UserRole,
  applicationId: number,
): Promise<DocumentRequestItem[]> {
  const res = await apiGet<DocumentRequestItem[]>(
    `/api/loan-applications/${applicationId}/document-requests`,
    { role },
  );
  return res.data;
}

export async function createDocumentRequest(
  role: UserRole,
  applicationId: number,
  payload: {
    document_type: string;
    custom_document_title?: string;
    description?: string;
    reason: string;
    reporting_period?: string;
    submission_deadline?: string;
    priority: DocumentPriority;
  },
): Promise<DocumentRequestItem> {
  const res = await apiPost<DocumentRequestItem>(
    `/api/loan-applications/${applicationId}/document-requests`,
    payload,
    { role },
  );
  return res.data;
}

export async function submitDocumentFiles(
  role: UserRole,
  requestId: number,
  files: File[],
  submissionRemarks?: string,
): Promise<DocumentRequestItem> {
  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file);
  }
  if (submissionRemarks) {
    formData.append('submission_remarks', submissionRemarks);
  }
  const headers: Record<string, string> = {
    'X-Horizon-Role': role,
  };
  const sessionId = getRoleSessionId(role);
  if (sessionId) {
    headers['X-Horizon-Session'] = sessionId;
  }
  const base = ENV.apiBaseUrl.endsWith('/api')
    ? ENV.apiBaseUrl.slice(0, -4)
    : ENV.apiBaseUrl;
  const res = await fetch(`${base}/api/document-requests/${requestId}/submit`, {
    method: 'POST',
    credentials: 'include',
    headers,
    body: formData,
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.detail || 'Upload failed');
  }
  return json.data as DocumentRequestItem;
}

export async function reviewDocumentRequest(
  role: UserRole,
  requestId: number,
  payload: {
    action: 'VERIFIED' | 'RESUBMISSION_REQUIRED' | 'UNDER_VERIFICATION';
    remarks?: string;
  },
): Promise<DocumentRequestItem> {
  const res = await apiPost<DocumentRequestItem>(
    `/api/document-requests/${requestId}/review`,
    payload,
    { role },
  );
  return res.data;
}

export async function requestDocumentExtension(
  role: UserRole,
  requestId: number,
  payload: { requested_until: string; reason: string },
): Promise<DocumentRequestItem> {
  const res = await apiPost<DocumentRequestItem>(
    `/api/document-requests/${requestId}/extension`,
    payload,
    { role },
  );
  return res.data;
}

export async function respondDocumentExtension(
  role: UserRole,
  requestId: number,
  payload: { decision: 'APPROVED' | 'DECLINED'; note?: string },
): Promise<DocumentRequestItem> {
  const res = await apiPost<DocumentRequestItem>(
    `/api/document-requests/${requestId}/extension/respond`,
    payload,
    { role },
  );
  return res.data;
}

export async function markDocumentUnavailable(
  role: UserRole,
  requestId: number,
  reason: string,
): Promise<DocumentRequestItem> {
  const res = await apiPost<DocumentRequestItem>(
    `/api/document-requests/${requestId}/unavailable`,
    { reason },
    { role },
  );
  return res.data;
}

export async function cancelDocumentRequest(
  role: UserRole,
  requestId: number,
  reason?: string,
): Promise<DocumentRequestItem> {
  const res = await apiPost<DocumentRequestItem>(
    `/api/document-requests/${requestId}/cancel`,
    { reason },
    { role },
  );
  return res.data;
}

export function getDocumentDownloadUrl(documentId: number): string {
  const base = ENV.apiBaseUrl.endsWith('/api')
    ? ENV.apiBaseUrl.slice(0, -4)
    : ENV.apiBaseUrl;
  return `${base}/api/documents/${documentId}/download`;
}

// Messaging
export async function listConversations(
  role: UserRole,
): Promise<ConversationSummary[]> {
  const res = await apiGet<ConversationSummary[]>('/api/conversations', { role });
  return res.data;
}

export async function getApplicationConversation(
  role: UserRole,
  applicationId: number,
): Promise<ConversationSummary> {
  const res = await apiGet<ConversationSummary>(
    `/api/loan-applications/${applicationId}/conversation`,
    { role },
  );
  return res.data;
}

export async function listConversationMessages(
  role: UserRole,
  conversationId: number,
  limit = 100,
  offset = 0,
): Promise<ConversationMessageItem[]> {
  const res = await apiGet<ConversationMessageItem[]>(
    `/api/conversations/${conversationId}/messages`,
    { role, query: { limit, offset } },
  );
  return res.data;
}

export async function sendConversationMessage(
  role: UserRole,
  conversationId: number,
  body: string,
  relatedDocumentRequestId?: number,
): Promise<ConversationMessageItem> {
  const res = await apiPost<ConversationMessageItem>(
    `/api/conversations/${conversationId}/messages`,
    { body, related_document_request_id: relatedDocumentRequestId },
    { role },
  );
  return res.data;
}

export async function markConversationRead(
  role: UserRole,
  conversationId: number,
): Promise<void> {
  await apiPatch(`/api/conversations/${conversationId}/read`, role);
}

// Notifications
export async function listNotifications(
  role: UserRole,
  limit = 30,
): Promise<NotificationItem[]> {
  const res = await apiGet<NotificationItem[]>('/api/notifications', {
    role,
    query: { limit },
  });
  return res.data;
}

export async function getUnreadNotificationCount(
  role: UserRole,
): Promise<number> {
  const res = await apiGet<{ unread_count: number }>(
    '/api/notifications/unread-count',
    { role },
  );
  return res.data.unread_count;
}

export async function markNotificationRead(
  role: UserRole,
  notificationId: number,
): Promise<NotificationItem> {
  return apiPatch<NotificationItem>(
    `/api/notifications/${notificationId}/read`,
    role,
  );
}

export async function markAllNotificationsRead(role: UserRole): Promise<void> {
  await apiPatch('/api/notifications/read-all', role);
}
