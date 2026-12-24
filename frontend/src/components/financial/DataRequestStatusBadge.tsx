import type { DataRequestStatus } from '../../types/permissions';
import { Badge, type BadgeTone } from '../ui';

const DATA_REQUEST_STATUS_MAP: Record<
  'owner' | 'lender',
  Record<DataRequestStatus, { label: string; tone: BadgeTone }>
> = {
  owner: {
    pending: { label: 'Pending Your Review', tone: 'warning' },
    approved: { label: 'Approved & Shared', tone: 'success' },
    declined: { label: 'Declined', tone: 'danger' },
  },
  lender: {
    pending: { label: 'Pending Owner Review', tone: 'warning' },
    approved: { label: 'Approved', tone: 'success' },
    declined: { label: 'Declined', tone: 'danger' },
  },
};

export interface DataRequestStatusBadgeProps {
  status: DataRequestStatus;
  perspective: 'owner' | 'lender';
}

/** Shared status badge for lender/owner additional information requests. */
export function DataRequestStatusBadge({
  status,
  perspective,
}: DataRequestStatusBadgeProps) {
  const meta = DATA_REQUEST_STATUS_MAP[perspective][status];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}
