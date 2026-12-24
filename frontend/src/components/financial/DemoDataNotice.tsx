import { ENV } from '../../config/env';
import type { ResponseMetadata } from '../../types/api';
import { Badge } from '../ui';

export interface DemoDataNoticeProps {
  metadata?: ResponseMetadata | null;
}

/**
 * Clearly distinguishes synthetic mock data from live Tally XML accounting records.
 */
export function DemoDataNotice({ metadata }: DemoDataNoticeProps) {
  const isDemo = Boolean(metadata?.is_demo_data) || ENV.useMockApi;

  if (!isDemo) {
    return metadata?.source ? (
      <Badge tone="owner">Source: {metadata.source}</Badge>
    ) : null;
  }

  return (
    <Badge tone="warning">
      Synthetic Demo Data · Not Live Accounting
    </Badge>
  );
}
