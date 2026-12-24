import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  Bot,
  Send,
  Trash2,
  User,
} from 'lucide-react';
import { PORTAL_PROFILES, PROJECT_CONTEXT, type UserRole } from '../../config/routes';
import { getAuthState, subscribeSessionReset } from '../../services/authApi';
import { sendChatMessage } from '../../services/chatApi';
import { ensureRoleSession, sessionContext } from '../../services/sessionApi';
import { subscribeToPermissionUpdates } from '../../services/sharingApi';
import {
  isApiError,
  isRestrictedAccessError,
  type ResponseMetadata,
} from '../../types/api';
import { formatReportingRange } from '../../utils/format';
import { DemoDataNotice } from '../financial/DemoDataNotice';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
} from '../ui';
import { AssistantMessageCard, type AssistantTurn } from './AssistantMessageCard';

export interface ChatAssistantProps {
  role: UserRole;
  title: string;
  description: string;
  suggestedQuestions: readonly string[];
  emptyTitle: string;
  emptyDescription: string;
}

export function ChatAssistant({
  role,
  title,
  description,
  suggestedQuestions,
  emptyTitle,
  emptyDescription,
}: ChatAssistantProps) {
  const [sessionId, setSessionId] = useState<string | null>(() =>
    sessionContext.getRoleSessionId(role),
  );
  const [sessionLoading, setSessionLoading] = useState(
    () => !sessionContext.getRoleSessionId(role),
  );
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sessionTick, setSessionTick] = useState(0);

  const [turns, setTurns] = useState<AssistantTurn[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [metadata, setMetadata] = useState<ResponseMetadata | null>(null);
  const [permissionResetNotice, setPermissionResetNotice] = useState(false);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const inFlightControllerRef = useRef<AbortController | null>(null);
  const isSendingRef = useRef(false);
  const activeRoleRef = useRef<UserRole>(role);

  const profile = PORTAL_PROFILES[role];
  const isLender = role === 'lender';

  useEffect(() => {
    activeRoleRef.current = role;
    inFlightControllerRef.current?.abort();
    inFlightControllerRef.current = null;
    isSendingRef.current = false;
    setTurns([]);
    setInputValue('');
    setIsSending(false);
    setMetadata(null);
    setPermissionResetNotice(false);
    setShowJumpToLatest(false);
    setSessionError(null);
    return () => {
      inFlightControllerRef.current?.abort();
      isSendingRef.current = false;
    };
  }, [role]);

  useEffect(() => {
    const unsubscribeReset = subscribeSessionReset(() => {
      inFlightControllerRef.current?.abort();
      inFlightControllerRef.current = null;
      isSendingRef.current = false;
      setSessionId(null);
      setTurns([]);
      setInputValue('');
      setIsSending(false);
      setMetadata(null);
      setPermissionResetNotice(false);
      setShowJumpToLatest(false);
      setSessionError(null);
    });
    return unsubscribeReset;
  }, []);

  // Establish role-scoped server session only when authenticated for this role
  useEffect(() => {
    const existing = sessionContext.getRoleSessionId(role);
    if (existing) {
      setSessionId(existing);
      setSessionLoading(false);
      setSessionError(null);
      return;
    }

    const auth = getAuthState();
    if (auth.status !== 'authenticated' || auth.user?.role !== role) {
      setSessionId(null);
      setSessionLoading(false);
      return;
    }

    const controller = new AbortController();
    setSessionId(null);
    setSessionLoading(true);
    setSessionError(null);

    ensureRoleSession(role, controller.signal)
      .then((id) => {
        if (controller.signal.aborted) return;
        setSessionId(id);
        setSessionLoading(false);
      })
      .catch((err) => {
        if (
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError')
        ) {
          return;
        }
        setSessionError(
          isApiError(err)
            ? err.message
            : 'Unable to initialize assistant session.',
        );
        setSessionLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [role, sessionTick]);

  // Clear lender conversation if owner sharing permissions change so revoked data is never reused
  useEffect(() => {
    if (!isLender) return;
    return subscribeToPermissionUpdates(() => {
      inFlightControllerRef.current?.abort();
      inFlightControllerRef.current = null;
      isSendingRef.current = false;
      sessionContext.clearSessionContext('lender');
      setSessionId(null);
      setTurns([]);
      setIsSending(false);
      setPermissionResetNotice(true);
      setSessionTick((t) => t + 1);
    });
  }, [isLender]);

  const scrollToBottom = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    if (typeof container.scrollTo === 'function') {
      container.scrollTo({
        top: container.scrollHeight,
        behavior: 'smooth',
      });
    } else {
      container.scrollTop = container.scrollHeight;
    }
    setShowJumpToLatest(false);
  }, []);

  useEffect(() => {
    if (turns.length === 0) return;
    if (isNearBottomRef.current) {
      scrollToBottom();
    } else {
      setShowJumpToLatest(true);
    }
  }, [turns, scrollToBottom]);

  const handleScroll = () => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    const nearBottom = distanceFromBottom <= 80;
    isNearBottomRef.current = nearBottom;
    if (nearBottom) {
      setShowJumpToLatest(false);
    }
  };

  const executeQuery = useCallback(
    async (questionText: string, existingTurnId?: string) => {
      const trimmed = questionText.trim();
      if (!trimmed || !sessionId || isSendingRef.current) return;

      isSendingRef.current = true;
      inFlightControllerRef.current?.abort();
      const controller = new AbortController();
      inFlightControllerRef.current = controller;

      const targetId =
        existingTurnId ?? `turn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      setIsSending(true);
      setPermissionResetNotice(false);
      if (!existingTurnId) {
        isNearBottomRef.current = true;
      }

      setTurns((prev) => {
        if (existingTurnId) {
          return prev.map((t) =>
            t.id === existingTurnId
              ? {
                  ...t,
                  status: 'loading',
                  errorMessage: undefined,
                  requiredPermission: undefined,
                }
              : t,
          );
        }
        return [...prev, { id: targetId, question: trimmed, status: 'loading' }];
      });

      try {
        const response = await sendChatMessage(
          { session_id: sessionId, question: trimmed },
          { role, signal: controller.signal },
        );

        if (controller.signal.aborted || activeRoleRef.current !== role) {
          return;
        }

        setMetadata(response.metadata);
        setTurns((prev) =>
          prev.map((t) =>
            t.id === targetId
              ? { ...t, status: 'success', data: response.data }
              : t,
          ),
        );
      } catch (err) {
        if (
          controller.signal.aborted ||
          activeRoleRef.current !== role ||
          (err instanceof DOMException && err.name === 'AbortError')
        ) {
          return;
        }

        if (isRestrictedAccessError(err)) {
          setTurns((prev) =>
            prev.map((t) =>
              t.id === targetId
                ? {
                    ...t,
                    status: 'restricted',
                    errorMessage: err.message,
                    requiredPermission: err.requiredPermission,
                  }
                : t,
            ),
          );
        } else {
          setTurns((prev) =>
            prev.map((t) =>
              t.id === targetId
                ? {
                    ...t,
                    status: 'error',
                    errorMessage: isApiError(err)
                      ? err.message
                      : 'Failed to reach assistant endpoint.',
                  }
                : t,
            ),
          );
        }
      } finally {
        if (inFlightControllerRef.current === controller) {
          inFlightControllerRef.current = null;
          isSendingRef.current = false;
        }
        if (activeRoleRef.current === role) {
          setIsSending(false);
        }
      }
    },
    [role, sessionId],
  );

  const handleSubmit = (event?: React.FormEvent) => {
    event?.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed || isSendingRef.current || !sessionId) return;
    setInputValue('');
    void executeQuery(trimmed);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      handleSubmit();
    }
  };

  const handleClearConversation = () => {
    inFlightControllerRef.current?.abort();
    inFlightControllerRef.current = null;
    isSendingRef.current = false;
    setTurns([]);
    setIsSending(false);
    setShowJumpToLatest(false);
  };

  const reportingRange = metadata
    ? formatReportingRange(metadata.period_start, metadata.period_end)
    : PROJECT_CONTEXT.reportingPeriod;

  return (
    <div className="space-y-5">
      <PageHeader
        title={title}
        description={description}
        contextLabel={`${profile.label} · ${profile.userName}`}
        contextTone={isLender ? 'lender' : 'owner'}
        reportingPeriod={reportingRange}
        actions={
          <>
            <DemoDataNotice metadata={metadata} />
            {turns.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleClearConversation}
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              >
                Clear Chat
              </Button>
            )}
          </>
        }
      />

      {permissionResetNotice && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950"
        >
          <AlertCircle
            className="h-4 w-4 shrink-0 mt-0.5 text-amber-700"
            aria-hidden="true"
          />
          <span>
            Owner sharing permissions changed. Previous lender conversation
            messages were cleared so revoked data is not reused.
          </span>
        </div>
      )}

      {sessionError && (
        <ErrorState
          title="Unable to initialize AI session"
          message={sessionError}
          onRetry={() => setSessionTick((t) => t + 1)}
          retryLabel="Retry Session"
        />
      )}

      <Card padding="none" className="flex flex-col overflow-hidden">
        {/* Suggested Questions Bar */}
        <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-slate-700">
              Suggested Questions
            </span>
            <Badge tone={isLender ? 'lender' : 'owner'}>
              {isLender
                ? 'Scoped to Authorized Disclosures'
                : 'Owner Ledger Scope'}
            </Badge>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {suggestedQuestions.map((question) => (
              <button
                key={question}
                type="button"
                disabled={isSending || sessionLoading || !sessionId}
                onClick={() => void executeQuery(question)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 cursor-pointer transition-colors text-left"
              >
                {question}
              </button>
            ))}
          </div>
        </div>

        {/* Conversation Message List */}
        <div className="relative">
          <div
            ref={scrollContainerRef}
            onScroll={handleScroll}
            role="log"
            aria-live="polite"
            aria-label={`${profile.label} AI conversation history`}
            className="min-h-[360px] h-[clamp(380px,54vh,640px)] overflow-y-auto px-4 sm:px-5 py-5 space-y-5 bg-slate-50/40"
          >
            {sessionLoading ? (
              <EmptyState
                icon={<Bot className="h-5 w-5" aria-hidden="true" />}
                title="Initializing role-isolated session..."
                description="Connecting to the backend session endpoint."
              />
            ) : turns.length === 0 ? (
              <EmptyState
                icon={<Bot className="h-5 w-5" aria-hidden="true" />}
                title={emptyTitle}
                description={emptyDescription}
              />
            ) : (
              turns.map((turn) => (
                <div key={turn.id} className="space-y-3">
                  {/* User Message */}
                  <div className="flex items-start justify-end gap-2.5">
                    <div
                      className={
                        isLender
                          ? 'max-w-[85%] lg:max-w-[65ch] rounded-xl rounded-tr-sm bg-blue-900 px-4 py-2.5 text-sm text-white'
                          : 'max-w-[85%] lg:max-w-[65ch] rounded-xl rounded-tr-sm bg-teal-600 px-4 py-2.5 text-sm text-white'
                      }
                    >
                      <p className="whitespace-pre-line leading-relaxed">
                        {turn.question}
                      </p>
                    </div>
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600"
                      aria-hidden="true"
                    >
                      <User className="h-4 w-4" />
                    </span>
                  </div>

                  {/* Assistant Response */}
                  <AssistantMessageCard
                    turn={turn}
                    role={role}
                    isSending={isSending}
                    onRetry={(id, q) => void executeQuery(q, id)}
                    onSelectSuggestedQuestion={(q) => void executeQuery(q)}
                  />
                </div>
              ))
            )}
          </div>

          {showJumpToLatest && (
            <button
              type="button"
              onClick={scrollToBottom}
              className="absolute bottom-3 right-4 inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50 cursor-pointer"
            >
              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Jump to latest</span>
            </button>
          )}
        </div>

        {/* Multiline Input Composer */}
        <form
          onSubmit={handleSubmit}
          className="border-t border-slate-200 bg-white p-3 sm:p-4"
        >
          <label htmlFor={`chat-input-${role}`} className="sr-only">
            Ask a financial question
          </label>
          <div className="flex flex-col sm:flex-row sm:items-end gap-2.5">
            <textarea
              id={`chat-input-${role}`}
              rows={2}
              value={inputValue}
              disabled={sessionLoading || !sessionId}
              onChange={(event) => setInputValue(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                isLender
                  ? 'Ask about authorized revenue, customer risk, debt, or missing disclosures... (Enter to send, Shift+Enter for new line)'
                  : 'Ask about receivables, June–July sales, cash flow, or the INR 45L machine loan... (Enter to send, Shift+Enter for new line)'
              }
              className="w-full flex-1 resize-none rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[var(--portal-accent)] focus-visible:ring-2 focus-visible:ring-[var(--portal-accent)]/25 disabled:bg-slate-50"
            />
            <Button
              type="submit"
              size="lg"
              isLoading={isSending}
              disabled={!inputValue.trim() || isSending || !sessionId}
              leftIcon={<Send className="h-4 w-4" />}
              className="shrink-0"
            >
              {isSending ? 'Sending...' : 'Send'}
            </Button>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            Backend-grounded responses only; Horizon never executes financial
            calculations or accesses LLM APIs directly from the browser.
          </p>
        </form>
      </Card>
    </div>
  );
}
