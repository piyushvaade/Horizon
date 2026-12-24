import type { UserRole } from '../config/routes';
import type {
  DataRequestItem,
  DemoSessionData,
  SharingCategory,
  SharingPermissions,
} from '../types/permissions';
import {
  DEFAULT_DEMO_SHARING_PERMISSIONS,
  INITIAL_DEMO_DATA_REQUESTS,
} from './fixtures';

interface MockState {
  permissions: SharingPermissions;
  permissionsUpdatedAt: string;
  permissionsUpdatedBy: string;
  requests: DataRequestItem[];
  roleSessions: Record<UserRole, DemoSessionData | null>;
}

const clonePermissions = (p: SharingPermissions): SharingPermissions => ({ ...p });
const cloneRequests = (items: DataRequestItem[]): DataRequestItem[] =>
  items.map((item) => ({ ...item }));

const mockState: MockState = {
  permissions: clonePermissions(DEFAULT_DEMO_SHARING_PERMISSIONS),
  permissionsUpdatedAt: '2026-11-25',
  permissionsUpdatedBy: 'Mr. Kulkarni',
  requests: cloneRequests(INITIAL_DEMO_DATA_REQUESTS),
  roleSessions: {
    owner: null,
    lender: null,
  },
};

export function getMockPermissions(): {
  permissions: SharingPermissions;
  updated_at: string;
  updated_by: string;
} {
  return {
    permissions: clonePermissions(mockState.permissions),
    updated_at: mockState.permissionsUpdatedAt,
    updated_by: mockState.permissionsUpdatedBy,
  };
}

export function setMockPermissions(
  next: SharingPermissions,
  updatedBy = 'Mr. Kulkarni',
): {
  permissions: SharingPermissions;
  updated_at: string;
  updated_by: string;
} {
  mockState.permissions = clonePermissions(next);
  mockState.permissionsUpdatedAt = '2026-11-29';
  mockState.permissionsUpdatedBy = updatedBy;
  return getMockPermissions();
}

export function getMockDataRequests(): DataRequestItem[] {
  return cloneRequests(mockState.requests);
}

export function addMockDataRequest(
  category: SharingCategory,
  reason: string,
): DataRequestItem {
  const nextId = `REQ-${1001 + mockState.requests.length}`;
  const created: DataRequestItem = {
    id: nextId,
    category,
    reason,
    status: 'pending',
    created_at: '2026-11-29',
    requested_by: 'Ms. Iyer',
    responded_at: null,
    response_note: null,
  };
  mockState.requests = [created, ...mockState.requests];
  return { ...created };
}

export type RespondMockDataRequestResult =
  | { kind: 'ok'; item: DataRequestItem }
  | { kind: 'not_found' }
  | { kind: 'already_resolved'; currentStatus: DataRequestItem['status'] };

export function respondMockDataRequest(
  id: string,
  decision: 'approve' | 'decline' | 'approved' | 'declined',
  responseNote?: string,
): RespondMockDataRequestResult {
  const targetIndex = mockState.requests.findIndex((item) => item.id === id);
  if (targetIndex === -1) {
    return { kind: 'not_found' };
  }

  const existing = mockState.requests[targetIndex];
  if (existing.status !== 'pending') {
    return { kind: 'already_resolved', currentStatus: existing.status };
  }

  const normalizedStatus =
    decision === 'approve' || decision === 'approved' ? 'approved' : 'declined';

  const updated: DataRequestItem = {
    ...existing,
    status: normalizedStatus,
    responded_at: '2026-11-29',
    response_note: responseNote?.trim() || null,
  };
  mockState.requests[targetIndex] = updated;

  if (normalizedStatus === 'approved') {
    mockState.permissions[existing.category] = true;
    mockState.permissionsUpdatedAt = '2026-11-29';
    mockState.permissionsUpdatedBy = 'Mr. Kulkarni';
  }

  return { kind: 'ok', item: { ...updated } };
}

export function issueMockRoleSession(role: UserRole): DemoSessionData {
  const session: DemoSessionData = {
    session_id: `demo-${role}-session-2026`,
    role,
    actor_name: role === 'owner' ? 'Mr. Kulkarni' : 'Ms. Iyer',
    business_name: 'Shree Ganesh Polymers',
    active_permissions:
      role === 'owner' ? clonePermissions(mockState.permissions) : null,
    issued_at: '2026-11-29T10:00:00Z',
  };
  mockState.roleSessions[role] = session;
  return { ...session };
}

export function resetMockStoreForTesting(): void {
  mockState.permissions = clonePermissions(DEFAULT_DEMO_SHARING_PERMISSIONS);
  mockState.permissionsUpdatedAt = '2026-11-25';
  mockState.permissionsUpdatedBy = 'Mr. Kulkarni';
  mockState.requests = cloneRequests(INITIAL_DEMO_DATA_REQUESTS);
  mockState.roleSessions = { owner: null, lender: null };
}
