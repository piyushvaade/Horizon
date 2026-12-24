import type { CollectionPriority } from '../../types/financial';
import { Badge, type BadgeTone } from '../ui';

const PRIORITY_TONE: Record<CollectionPriority, BadgeTone> = {
  high: 'danger',
  medium: 'warning',
  low: 'neutral',
};

const PRIORITY_LABEL: Record<CollectionPriority, string> = {
  high: 'High Priority',
  medium: 'Medium Priority',
  low: 'Low Priority',
};

export interface CollectionPriorityBadgeProps {
  priority: CollectionPriority;
}

export function CollectionPriorityBadge({
  priority,
}: CollectionPriorityBadgeProps) {
  return <Badge tone={PRIORITY_TONE[priority]}>{PRIORITY_LABEL[priority]}</Badge>;
}
