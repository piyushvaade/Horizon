import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  SHARING_CATEGORY_META,
  getSharingCategoryLabel,
} from '../../config/permissions';
import { PORTAL_PROFILES, PROJECT_CONTEXT } from '../../config/routes';
import { useSectionQuery } from '../../hooks/useSectionQuery';
import {
  getDataRequests,
  respondToDataRequest,
} from '../../services/sharingApi';
import { isApiError } from '../../types/api';
import type {
  DataRequestDecision,
  DataRequestItem,
} from '../../types/permissions';
import { formatDisplayDate } from '../../utils/format';
import { DataRequestStatusBadge } from '../../components/financial/DataRequestStatusBadge';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Input,
  LoadingSkeleton,
  MetricCard,
  Modal,
  PageHeader,
} from '../../components/ui';

export function OwnerRequestsPage() {
  const [confirmTarget, setConfirmTarget] = useState<{
    request: DataRequestItem;
    decision: DataRequestDecision;
  } | null>(null);
  const [responseNote, setResponseNote] = useState('');
  const [isResponding, setIsResponding] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const respondControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    document.title = `Lender Requests · Owner Portal | ${PROJECT_CONTEXT.platformName}`;
    return () => {
      respondControllerRef.current?.abort();
    };
  }, []);

  const fetchRequests = useCallback(
    (signal: AbortSignal) => getDataRequests(signal, 'owner'),
    [],
  );
  const requestsQuery = useSectionQuery(fetchRequests);

  const requests = useMemo(
    () => requestsQuery.data?.requests ?? [],
    [requestsQuery.data],
  );

  const pendingRequests = useMemo(
    () => requests.filter((r) => r.status === 'pending'),
    [requests],
  );
  const resolvedRequests = useMemo(
    () => requests.filter((r) => r.status !== 'pending'),
    [requests],
  );

  const handleOpenConfirm = (
    request: DataRequestItem,
    decision: DataRequestDecision,
  ) => {
    setConfirmTarget({ request, decision });
    setResponseNote('');
    setActionError(null);
  };

  const handleConfirmDecision = async () => {
    if (!confirmTarget || isResponding) return;
    respondControllerRef.current?.abort();
    const controller = new AbortController();
    respondControllerRef.current = controller;

    setIsResponding(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const res = await respondToDataRequest(
        confirmTarget.request.id,
        {
          decision: confirmTarget.decision,
          response_note: responseNote.trim() || undefined,
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      const updated = res.data;
      setConfirmTarget(null);
      setActionSuccess(
        updated.status === 'approved'
          ? `Approved ${updated.id}: ${getSharingCategoryLabel(updated.category)} is now shared with ${PROJECT_CONTEXT.lenderName}.`
          : `Declined ${updated.id}: ${getSharingCategoryLabel(updated.category)} remains restricted.`,
      );
      requestsQuery.refresh();
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError')
      ) {
        return;
      }
      setConfirmTarget(null);
      setActionError(
        isApiError(err)
          ? err.message
          : 'Unable to record your response right now.',
      );
    } finally {
      if (respondControllerRef.current === controller) {
        respondControllerRef.current = null;
      }
      setIsResponding(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Incoming Lender Requests"
        description={`Review, approve, or decline financial disclosure requests from ${PROJECT_CONTEXT.lenderName}. Approving a request automatically grants lender access to that category.`}
        contextLabel={`${PORTAL_PROFILES.owner.label} · ${PORTAL_PROFILES.owner.userName}`}
        contextTone="owner"
        reportingPeriod={PROJECT_CONTEXT.reportingPeriod}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={requestsQuery.refresh}
            disabled={requestsQuery.isLoading}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          label="Pending Requests"
          value={requestsQuery.data ? pendingRequests.length : null}
          isLoading={requestsQuery.isLoading}
          statusLabel={pendingRequests.length > 0 ? 'Needs Decision' : undefined}
          statusTone={pendingRequests.length > 0 ? 'warning' : 'neutral'}
        />
        <MetricCard
          label="Approved"
          value={
            requestsQuery.data
              ? requests.filter((r) => r.status === 'approved').length
              : null
          }
          isLoading={requestsQuery.isLoading}
        />
        <MetricCard
          label="Declined"
          value={
            requestsQuery.data
              ? requests.filter((r) => r.status === 'declined').length
              : null
          }
          isLoading={requestsQuery.isLoading}
        />
      </div>

      {actionSuccess && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-950"
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700"
            aria-hidden="true"
          />
          <span>{actionSuccess}</span>
        </div>
      )}

      {actionError && (
        <ErrorState title="Response failed" message={actionError} />
      )}

      {requestsQuery.isError ? (
        <ErrorState
          title="Unable to load incoming requests"
          message={
            requestsQuery.errorMessage ?? 'Lender requests could not be loaded.'
          }
          onRetry={requestsQuery.refresh}
        />
      ) : requestsQuery.isLoading ? (
        <div className="space-y-4">
          <LoadingSkeleton variant="card" />
          <LoadingSkeleton variant="card" />
        </div>
      ) : (
        <>
          {/* Pending Requests Queue */}
          <section aria-label="Pending lender requests" className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Pending Requests ({pendingRequests.length})
            </h2>

            {pendingRequests.length === 0 ? (
              <EmptyState
                icon={<Clock className="h-5 w-5" aria-hidden="true" />}
                title="No pending lender requests"
                description="All incoming requests from Ms. Iyer have been reviewed."
              />
            ) : (
              <div className="space-y-3">
                {pendingRequests.map((req) => {
                  const meta = SHARING_CATEGORY_META[req.category];
                  return (
                    <Card key={req.id}>
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-medium text-slate-500">
                              {req.id}
                            </span>
                            <DataRequestStatusBadge
                              status={req.status}
                              perspective="owner"
                            />
                            <span className="text-xs text-slate-500">
                              Requested {formatDisplayDate(req.created_at)} by{' '}
                              {req.requested_by}
                            </span>
                          </div>

                          <h3 className="text-base font-semibold text-slate-900">
                            {getSharingCategoryLabel(req.category)}
                          </h3>
                          {meta && (
                            <p className="text-xs text-slate-500">
                              {meta.description}
                            </p>
                          )}
                          <p className="text-xs text-slate-700 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                            <strong>Lender rationale:</strong> {req.reason}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleOpenConfirm(req, 'decline')}
                            leftIcon={<X className="h-3.5 w-3.5" />}
                          >
                            Decline
                          </Button>
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleOpenConfirm(req, 'approve')}
                            leftIcon={<Check className="h-3.5 w-3.5" />}
                          >
                            Approve &amp; Share
                          </Button>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          {/* Resolved History */}
          {resolvedRequests.length > 0 && (
            <section aria-label="Resolved lender requests" className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Resolved History ({resolvedRequests.length})
              </h2>
              <div className="space-y-2.5">
                {resolvedRequests.map((req) => (
                    <Card key={req.id} padding="sm">
                      <CardHeader
                        action={
                          <DataRequestStatusBadge
                            status={req.status}
                            perspective="owner"
                          />
                        }
                      >
                        <CardTitle>
                          {getSharingCategoryLabel(req.category)} ({req.id})
                        </CardTitle>
                        <CardDescription>
                          Requested {formatDisplayDate(req.created_at)} ·
                          Responded{' '}
                          {req.responded_at
                            ? formatDisplayDate(req.responded_at)
                            : 'Recently'}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="text-xs text-slate-600 space-y-1">
                        <p>
                          <strong>Lender rationale:</strong> {req.reason}
                        </p>
                        {req.response_note && (
                          <p>
                            <strong>Your note:</strong> {req.response_note}
                          </p>
                        )}
                      </CardContent>
                    </Card>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* Confirmation Modal Before Approval / Decline */}
      <Modal
        open={Boolean(confirmTarget)}
        onClose={() => !isResponding && setConfirmTarget(null)}
        title={
          confirmTarget?.decision === 'approve'
            ? 'Confirm Disclosure Approval'
            : 'Confirm Request Decline'
        }
        description={
          confirmTarget
            ? `${confirmTarget.request.id} · ${getSharingCategoryLabel(confirmTarget.request.category)}`
            : undefined
        }
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmTarget(null)}
              disabled={isResponding}
            >
              Cancel
            </Button>
            <Button
              variant={
                confirmTarget?.decision === 'approve' ? 'primary' : 'danger'
              }
              size="sm"
              isLoading={isResponding}
              disabled={isResponding}
              onClick={handleConfirmDecision}
            >
              {confirmTarget?.decision === 'approve'
                ? 'Confirm Approve & Share'
                : 'Confirm Decline'}
            </Button>
          </>
        }
      >
        {confirmTarget && (
          <div className="space-y-4 text-xs text-slate-700">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1">
              <p className="font-semibold text-slate-900">
                {confirmTarget.decision === 'approve'
                  ? `Approving this request will enable "${getSharingCategoryLabel(confirmTarget.request.category)}" for ${PROJECT_CONTEXT.lenderName}.`
                  : `Declining this request keeps "${getSharingCategoryLabel(confirmTarget.request.category)}" restricted from ${PROJECT_CONTEXT.lenderName}.`}
              </p>
              <p className="text-slate-600">
                Lender reason: {confirmTarget.request.reason}
              </p>
            </div>

            <Input
              label="Optional response note for lender"
              value={responseNote}
              onChange={(event) => setResponseNote(event.target.value)}
              placeholder={
                confirmTarget.decision === 'approve'
                  ? 'e.g., Shared for underwriting review.'
                  : 'e.g., Keeping confidential at this stage.'
              }
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
