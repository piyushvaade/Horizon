import { useTranslation } from 'react-i18next';
import type { CollectionPriority } from '../../types/financial';
import { Badge, type BadgeTone } from '../ui';

const PRIORITY_TONE: Record<CollectionPriority, BadgeTone> = {
  high: 'danger',
  medium: 'warning',
  low: 'neutral',
};

export interface CollectionPriorityBadgeProps {
  priority: CollectionPriority;
}

export function CollectionPriorityBadge({
  priority,
}: CollectionPriorityBadgeProps) {
  const { t } = useTranslation();
  return <Badge tone={PRIORITY_TONE[priority]}>{t(`priority.${priority}`)}</Badge>;
}
