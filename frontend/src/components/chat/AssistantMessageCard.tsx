import { useState } from 'react';
import {
  Bot,
  ChevronDown,
  ChevronRight,
  Info,
  Lock,
  Sparkles,
} from 'lucide-react';
import { getSharingCategoryLabel } from '../../config/permissions';
import type { UserRole } from '../../config/routes';
import type { ChatMetricValue, ChatResponseData } from '../../types/chat';
import { RequestAccessLink } from '../financial/RequestAccessLink';
import {
  Badge,
  CurrencyDisplay,
  ErrorState,
  LoadingSkeleton,
  RestrictedDataCard,
} from '../ui';

export interface AssistantTurn {
  id: string;
  question: string;
  status: 'loading' | 'success' | 'error' | 'restricted';
  data?: ChatResponseData;
  errorMessage?: string;
  requiredPermission?: string;
}

export interface AssistantMessageCardProps {
  turn: AssistantTurn;
  role: UserRole;
  isSending: boolean;
  onRetry: (turnId: string, question: string) => void;
  onSelectSuggestedQuestion: (question: string) => void;
}

function formatMetricLabel(key: string): string {
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function isCurrencyMetricKey(key: string): boolean {
  const lower = key.toLowerCase();
  return (
    lower.includes('revenue') ||
    lower.includes('cash') ||
    lower.includes('debt') ||
    lower.includes('emi') ||
    lower.includes('receivable') ||
    lower.includes('payable') ||
    lower.includes('loan') ||
    lower.includes('amount') ||
    lower.includes('balance') ||
    lower.includes('outstanding') ||
    lower.includes('principal') ||
    lower.includes('interest_paid') ||
    lower.includes('service')
  );
}

function renderMetricValue(key: string, value: ChatMetricValue) {
  if (value === null || value === undefined) {
    return <span className="text-xs font-medium text-slate-500">Unavailable</span>;
  }
  if (typeof value === 'string') {
    return <span className="text-sm font-semibold text-slate-900">{value}</span>;
  }

  const lower = key.toLowerCase();
  if (lower.includes('dscr')) {
    return (
      <span className="text-sm font-semibold text-slate-900 tabular-nums">
        {value.toFixed(2)}x
      </span>
    );
  }
  if (lower.includes('percent') || lower.includes('share') || lower.includes('volatility')) {
    return (
      <span className="text-sm font-semibold text-slate-900 tabular-nums">
        {value.toFixed(2)}%
      </span>
    );
  }
  if (lower.includes('days')) {
    return (
      <span className="text-sm font-semibold text-slate-900 tabular-nums">
        {value} days
      </span>
    );
  }
  if (isCurrencyMetricKey(key)) {
    return (
      <CurrencyDisplay
        value={value}
        className="text-sm font-semibold text-slate-900"
      />
    );
  }

  return (
    <span className="text-sm font-semibold text-slate-900 tabular-nums">
      {value.toLocaleString('en-IN')}
    </span>
  );
}

export function AssistantMessageCard({
  turn,
  role,
  isSending,
  onRetry,
  onSelectSuggestedQuestion,
}: AssistantMessageCardProps) {
  const [sourcesExpanded, setSourcesExpanded] = useState(false);
  const isLender = role === 'lender';

  return (
    <div className="flex items-start gap-3">
      <span
        className={
          isLender
            ? 'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-900'
            : 'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-700'
        }
        aria-hidden="true"
      >
        <Bot className="h-4 w-4" />
      </span>

      <div className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white p-4 space-y-4">
        {turn.status === 'loading' ? (
          <div className="space-y-2" role="status" aria-label="Assistant generating response">
            <p className="text-xs font-medium text-slate-500">
              Querying authorized financial records...
            </p>
            <LoadingSkeleton lines={3} />
          </div>
        ) : turn.status === 'restricted' ? (
          <RestrictedDataCard
            title="Restricted Information"
            description={
              turn.errorMessage ??
              'This topic requires owner approval before it can be accessed.'
            }
            badgeLabel={
              turn.requiredPermission
                ? getSharingCategoryLabel(turn.requiredPermission)
                : 'Access Restricted'
            }
            action={
              isLender ? (
                <RequestAccessLink category={turn.requiredPermission} />
              ) : undefined
            }
          />
        ) : turn.status === 'error' ? (
          <ErrorState
            title="Unable to complete assistant query"
            message={
              turn.errorMessage ??
              'A network or server error occurred while fetching the response.'
            }
            onRetry={() => onRetry(turn.id, turn.question)}
            retryLabel="Retry Question"
          />
        ) : turn.data ? (
          (() => {
            const metrics = turn.data.metrics ?? {};
            const missingPermissions = turn.data.missing_permissions ?? [];
            const assumptions = turn.data.assumptions ?? [];
            const sources = turn.data.sources ?? [];
            const suggestedQuestions = turn.data.suggested_questions ?? [];

            return (
              <>
                <p className="whitespace-pre-line text-sm text-slate-800 leading-relaxed max-w-[72ch]">
                  {turn.data.answer}
                </p>

                {/* Structured Financial Metric Cards */}
                {Object.keys(metrics).length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-2.5">
                    {Object.entries(metrics).map(([key, value]) => (
                      <div
                        key={key}
                        className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5"
                      >
                        <p className="text-[11px] font-medium text-slate-500 truncate">
                          {formatMetricLabel(key)}
                        </p>
                        <div className="mt-1">{renderMetricValue(key, value)}</div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Missing Permissions & Assumptions */}
                {(missingPermissions.length > 0 || assumptions.length > 0) && (
                  <div className="space-y-2.5 pt-2 border-t border-slate-100 text-xs">
                    {missingPermissions.length > 0 && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-950">
                            <Lock className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                            Missing / Restricted Disclosures
                          </span>
                          {isLender && (
                            <RequestAccessLink
                              category={missingPermissions[0]}
                              label="Request Access"
                            />
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {missingPermissions.map((perm) => (
                            <Badge key={perm} tone="warning">
                              {getSharingCategoryLabel(perm)}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}

                    {assumptions.length > 0 && (
                      <div className="space-y-1 text-slate-600">
                        {assumptions.map((item, idx) => (
                          <p key={`${idx}-${item}`} className="flex items-start gap-1.5">
                            <Info
                              className="h-3.5 w-3.5 shrink-0 mt-0.5 text-slate-400"
                              aria-hidden="true"
                            />
                            <span>{item}</span>
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Expandable Source References */}
                {sources.length > 0 && (
                  <div className="pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setSourcesExpanded((prev) => !prev)}
                      aria-expanded={sourcesExpanded}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      {sourcesExpanded ? (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>
                        Evidence &amp; Source References ({sources.length})
                      </span>
                    </button>

                    {sourcesExpanded && (
                      <ul className="mt-2 space-y-1 text-xs text-slate-600">
                        {sources.map((src, idx) => (
                          <li
                            key={`${idx}-${src}`}
                            className="rounded-md border border-slate-100 bg-slate-50 px-2.5 py-1.5"
                          >
                            {src}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {/* Follow-up Suggested Questions */}
                {suggestedQuestions.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    <p className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      <span>Follow-up questions</span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {suggestedQuestions.map((q, idx) => (
                        <button
                          key={`${idx}-${q}`}
                          type="button"
                          disabled={isSending}
                          onClick={() => onSelectSuggestedQuestion(q)}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 cursor-pointer transition-colors text-left"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            );
          })()
        ) : null}
      </div>
    </div>
  );
}
