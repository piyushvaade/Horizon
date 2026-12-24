import type { UserRole } from '../config/routes';
import type { ApiSuccessResponse } from '../types/api';
import type { ChatRequest, ChatResponseData } from '../types/chat';
import { apiRequest } from './api';

/** A23: Send a role-scoped financial question to the Horizon AI assistant. */
export function sendChatMessage(
  payload: ChatRequest,
  options?: { role?: UserRole; signal?: AbortSignal },
): Promise<ApiSuccessResponse<ChatResponseData>> {
  return apiRequest<ChatResponseData, ChatRequest>('/api/chat', {
    method: 'POST',
    body: payload,
    roleHeader: options?.role,
    signal: options?.signal,
  });
}
