import type { UserRole } from '../config/routes';
import type { ApiSuccessResponse } from '../types/api';
import type {
  CreateDataRequestPayload,
  DataRequestItem,
  DataRequestListData,
  RespondDataRequestPayload,
  SharingPreviewData,
  SharingPreviewRequest,
  SharingStateData,
} from '../types/permissions';
import { apiRequest } from './api';
import { sessionContext } from './sessionApi';

/** A17: Fetch current owner sharing permissions. */
export function getSharingPermissions(
  signal?: AbortSignal,
): Promise<ApiSuccessResponse<SharingStateData>> {
  return apiRequest<SharingStateData>('/api/sharing', {
    method: 'GET',
    roleHeader: 'owner',
    signal,
  });
}

/** A18: Preview lender visibility impact of proposed sharing changes. */
export function previewSharingPermissions(
  payload: SharingPreviewRequest,
  signal?: AbortSignal,
): Promise<ApiSuccessResponse<SharingPreviewData>> {
  return apiRequest<SharingPreviewData, SharingPreviewRequest>(
    '/api/sharing/preview',
    {
      method: 'POST',
      body: payload,
      roleHeader: 'owner',
      signal,
    },
  );
}

const permissionListeners = new Set<() => void>();

export function subscribeToPermissionUpdates(listener: () => void): () => void {
  permissionListeners.add(listener);
  return () => {
    permissionListeners.delete(listener);
  };
}

function notifyPermissionUpdates(): void {
  // Invalidate any cached lender session whenever owner permissions change
  // so revoked disclosures cannot persist in lender session context.
  sessionContext.clearSessionContext('lender');
  for (const listener of permissionListeners) {
    listener();
  }
}

/** A19: Persist updated owner sharing permissions. */
export async function updateSharingPermissions(
  payload: SharingPreviewRequest,
  signal?: AbortSignal,
): Promise<ApiSuccessResponse<SharingStateData>> {
  const response = await apiRequest<SharingStateData, SharingPreviewRequest>(
    '/api/sharing',
    {
      method: 'PUT',
      body: payload,
      roleHeader: 'owner',
      signal,
    },
  );
  notifyPermissionUpdates();
  return response;
}

/** A20: Retrieve lender additional-information requests. */
export function getDataRequests(
  signal?: AbortSignal,
  role?: UserRole,
): Promise<ApiSuccessResponse<DataRequestListData>> {
  return apiRequest<DataRequestListData>('/api/data-requests', {
    method: 'GET',
    roleHeader: role,
    signal,
  });
}

/** A21: Create a new lender request for restricted disclosure categories. */
export function createDataRequest(
  payload: CreateDataRequestPayload,
  signal?: AbortSignal,
): Promise<ApiSuccessResponse<DataRequestItem>> {
  return apiRequest<DataRequestItem, CreateDataRequestPayload>(
    '/api/data-requests',
    {
      method: 'POST',
      body: payload,
      roleHeader: 'lender',
      signal,
    },
  );
}

/** A22: Owner approval or decline for a pending information request. */
export async function respondToDataRequest(
  requestId: string,
  payload: RespondDataRequestPayload,
  signal?: AbortSignal,
): Promise<ApiSuccessResponse<DataRequestItem>> {
  const encodedId = encodeURIComponent(requestId);
  const response = await apiRequest<DataRequestItem, RespondDataRequestPayload>(
    `/api/data-requests/${encodedId}/respond`,
    {
      method: 'POST',
      body: payload,
      roleHeader: 'owner',
      signal,
    },
  );
  if (payload.decision === 'approve') {
    notifyPermissionUpdates();
  }
  return response;
}
