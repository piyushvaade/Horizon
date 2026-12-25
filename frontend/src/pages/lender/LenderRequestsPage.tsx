import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import {
  SHARING_CATEGORY_LIST,
  SHARING_CATEGORY_META,
  getSharingCategoryLabel,
} from '../../config/permissions';
import { PORTAL_PROFILES, PROJECT_CONTEXT } from '../../config/routes';
import { useSectionQuery } from '../../hooks/useSectionQuery';
import { createDataRequest, getDataRequests } from '../../services/sharingApi';
import { isApiError } from '../../types/api';
import type {
  DataRequestItem,
  SharingCategory,
} from '../../types/permissions';
import { formatDisplayDate } from '../../utils/format';
import { DataRequestStatusBadge } from '../../components/financial/DataRequestStatusBadge';
import {
  Button,
  Card,
  CardContent,
  DataTable,
  ErrorState,
  MetricCard,
  Modal,
  PageHeader,
  Select,
  type DataTableColumn,
} from '../../components/ui';

function isValidCategory(value: string | null): value is SharingCategory {
  return Boolean(
    value && SHARING_CATEGORY_LIST.includes(value as SharingCategory),
  );
}

export function LenderRequestsPage() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialParamCategory = searchParams.get('category');

  const [modalOpen, setModalOpen] = useState(() =>
    isValidCategory(initialParamCategory),
  );
  const [selectedCategory, setSelectedCategory] = useState<SharingCategory>(() =>
    isValidCategory(initialParamCategory)
      ? initialParamCategory
      : 'customer_identities',
  );
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  const [prevParamCategory, setPrevParamCategory] = useState<string | null>(
    initialParamCategory,
  );
  const currentParamCategory = searchParams.get('category');
  if (currentParamCategory !== prevParamCategory) {
    setPrevParamCategory(currentParamCategory);
    if (isValidCategory(currentParamCategory)) {
      setSelectedCategory(currentParamCategory);
      setModalOpen(true);
      setFormError(null);
    }
  }

  const submitControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    document.title = `Information Requests · Lender Portal | ${PROJECT_CONTEXT.platformName}`;
    return () => {
      submitControllerRef.current?.abort();
    };
  }, []);

  const fetchRequests = useCallback(
    (signal: AbortSignal) => getDataRequests(signal, 'lender'),
    [],
  );
  const requestsQuery = useSectionQuery(fetchRequests, {
    refetchOnPermissionChange: true,
  });

  const requests = useMemo(
    () => requestsQuery.data?.requests ?? [],
    [requestsQuery.data],
  );

  const pendingCategories = useMemo(
    () =>
      new Set(
        requests
          .filter((item) => item.status === 'pending')
          .map((item) => item.category),
      ),
    [requests],
  );

  const isDuplicatePending = pendingCategories.has(selectedCategory);

  const counts = useMemo(() => {
    return {
      pending: requests.filter((r) => r.status === 'pending').length,
      approved: requests.filter((r) => r.status === 'approved').length,
      declined: requests.filter((r) => r.status === 'declined').length,
    };
  }, [requests]);

  const handleOpenModal = (category?: SharingCategory) => {
    if (category) {
      setSelectedCategory(category);
    }
    setReason('');
    setFormError(null);
    setModalOpen(true);
  };

  const handleCloseModal = () => {
    if (isSubmitting) return;
    setModalOpen(false);
    if (searchParams.has('category')) {
      setSearchParams({}, { replace: true });
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;

    if (isDuplicatePending) {
      setFormError(
        `A pending request for ${getSharingCategoryLabel(selectedCategory)} is already awaiting Mr. Kulkarni's response.`,
      );
      return;
    }

    if (!reason.trim() || reason.trim().length < 5) {
      setFormError(
        'Please enter a concise underwriting rationale (at least 5 characters).',
      );
      return;
    }

    submitControllerRef.current?.abort();
    const controller = new AbortController();
    submitControllerRef.current = controller;

    setIsSubmitting(true);
    setFormError(null);
    setSubmitSuccess(null);

    try {
      const response = await createDataRequest(
        {
          category: selectedCategory,
          reason: reason.trim(),
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setModalOpen(false);
      if (searchParams.has('category')) {
        setSearchParams({}, { replace: true });
      }
      setSubmitSuccess(
        `Request ${response.data.id} submitted for ${getSharingCategoryLabel(response.data.category)}.`,
      );
      requestsQuery.refresh();
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError')
      ) {
        return;
      }
      setFormError(
        isApiError(err)
          ? err.message
          : 'Unable to submit information request.',
      );
    } finally {
      if (submitControllerRef.current === controller) {
        submitControllerRef.current = null;
      }
      setIsSubmitting(false);
    }
  };

  const columns: DataTableColumn<DataRequestItem>[] = [
    {
      key: 'id',
      header: t('requests.colRequestId'),
      width: '110px',
      render: (row) => (
        <span className="font-mono text-xs font-medium text-slate-700">
          {row.id}
        </span>
      ),
    },
    {
      key: 'category',
      header: t('requests.colCategory'),
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">
            {getSharingCategoryLabel(row.category)}
          </p>
          <code className="text-[11px] text-slate-500">{row.category}</code>
        </div>
      ),
    },
    {
      key: 'reason',
      header: t('requests.colReason'),
      render: (row) => (
        <p className="text-xs text-slate-700 max-w-md leading-5">{row.reason}</p>
      ),
    },
    {
      key: 'created_at',
      header: t('requests.colRequestedOn'),
      render: (row) => (
        <span className="text-xs text-slate-600 whitespace-nowrap">
          {formatDisplayDate(row.created_at)}
        </span>
      ),
    },
    {
      key: 'status',
      header: t('requests.colStatus'),
      render: (row) => (
        <DataRequestStatusBadge status={row.status} perspective="lender" />
      ),
    },
    {
      key: 'response_note',
      header: t('requests.colOwnerResponse'),
      render: (row) => (
        <div className="text-xs text-slate-600">
          {row.response_note ? (
            <p>{row.response_note}</p>
          ) : row.responded_at ? (
            <span>Responded {formatDisplayDate(row.responded_at)}</span>
          ) : (
            <span className="text-slate-400">Awaiting response</span>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.lenderRequests.title')}
        description={t('pages.lenderRequests.subtitle')}
        contextLabel={`${t('common.lenderPortal')} · ${PORTAL_PROFILES.lender.userName}`}
        contextTone="lender"
        reportingPeriod={PROJECT_CONTEXT.reportingPeriod}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={requestsQuery.refresh}
              disabled={requestsQuery.isLoading}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => handleOpenModal()}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              Request Access
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          label={t('requests.pending')}
          value={requestsQuery.data ? counts.pending : null}
          isLoading={requestsQuery.isLoading}
          statusLabel={counts.pending > 0 ? t('requests.awaitingOwner') : undefined}
          statusTone={counts.pending > 0 ? 'warning' : 'neutral'}
        />
        <MetricCard
          label={t('requests.approvedDisclosures')}
          value={requestsQuery.data ? counts.approved : null}
          isLoading={requestsQuery.isLoading}
          statusLabel={counts.approved > 0 ? t('requests.unlocked') : undefined}
          statusTone={counts.approved > 0 ? 'success' : 'neutral'}
        />
        <MetricCard
          label={t('requests.declinedRequests')}
          value={requestsQuery.data ? counts.declined : null}
          isLoading={requestsQuery.isLoading}
        />
      </div>

      {submitSuccess && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-950"
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700"
            aria-hidden="true"
          />
          <span>{submitSuccess}</span>
        </div>
      )}

      {requestsQuery.isError ? (
        <ErrorState
          title="Unable to load information requests"
          message={
            requestsQuery.errorMessage ?? 'Request history could not be loaded.'
          }
          onRetry={requestsQuery.refresh}
        />
      ) : (
        <div className="space-y-2.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Request History
          </h2>
          <DataTable
            caption="Lender information requests and approval history"
            columns={columns}
            data={requests}
            getRowKey={(row) => row.id}
            isLoading={requestsQuery.isLoading}
            emptyTitle="No disclosure requests yet"
            emptyDescription="Use Request Access to ask Mr. Kulkarni for additional financial disclosures."
          />
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={handleCloseModal}
        title="Request Additional Financial Information"
        description={`Send a formal disclosure request to ${PROJECT_CONTEXT.ownerName} (${PROJECT_CONTEXT.businessName}).`}
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={handleCloseModal}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="lender-request-form"
              variant="primary"
              size="sm"
              isLoading={isSubmitting}
              disabled={isSubmitting || isDuplicatePending}
            >
              Submit Request
            </Button>
          </>
        }
      >
        <form
          id="lender-request-form"
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          <Select
            label={t('requests.disclosureCategory')}
            value={selectedCategory}
            onChange={(event) => {
              setSelectedCategory(event.target.value as SharingCategory);
              setFormError(null);
            }}
            options={SHARING_CATEGORY_LIST.map((cat) => ({
              value: cat,
              label: `${SHARING_CATEGORY_META[cat].label}${pendingCategories.has(cat) ? ' (Pending)' : ''}`,
            }))}
            hint={SHARING_CATEGORY_META[selectedCategory].description}
          />

          {isDuplicatePending && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
            >
              <AlertCircle
                className="h-4 w-4 shrink-0 mt-0.5 text-amber-700"
                aria-hidden="true"
              />
              <span>
                A pending request for{' '}
                <strong>{getSharingCategoryLabel(selectedCategory)}</strong>{' '}
                already exists. Duplicate pending requests are prevented.
              </span>
            </div>
          )}

          <div>
            <label
              htmlFor="request-reason-input"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Underwriting Reason
            </label>
            <textarea
              id="request-reason-input"
              rows={3}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                setFormError(null);
              }}
              placeholder="e.g., Evaluate top buyer concentration and counterparty credit risk."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[var(--portal-accent)] focus-visible:ring-2 focus-visible:ring-[var(--portal-accent)]/25"
            />
          </div>

          {formError && (
            <Card padding="sm" className="border-red-200 bg-red-50 text-xs text-red-800">
              <CardContent>{formError}</CardContent>
            </Card>
          )}
        </form>
      </Modal>
    </div>
  );
}
