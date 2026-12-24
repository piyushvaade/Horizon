import type { SharingCategory } from './permissions';

export interface ChatRequest {
  session_id: string;
  question: string;
}

export type ChatMetricValue = number | string | null;

export interface ChatResponseData {
  answer: string;
  metrics: Record<string, ChatMetricValue>;
  sources: string[];
  suggested_questions: string[];
  missing_permissions: SharingCategory[];
  assumptions: string[];
}
