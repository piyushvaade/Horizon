import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  FilePlus,
  MessageSquare,
  PauseCircle,
  PlayCircle,
  XCircle,
} from 'lucide-react';
import { ROUTES } from '../../config/routes';
import {
  cancelDocumentRequest,
  createDocumentRequest,
  getDocumentDownloadUrl,
  getLoanApplication,
  listApplicationDocumentRequests,
  listLoanApplications,
  recordApplicationDecision,
  respondDocumentExtension,
  reviewDocumentRequest,
  updateLoanApplicationStatus,
  type DocumentPriority,
  type DocumentRequestItem,
  type LoanApplicationDetail,
  type LoanApplicationSummary,
} from '../../services/lendingApi';

const STATUS_TABS = [
  'ALL',
  'SUBMITTED',
  'UNDER_REVIEW',
  'DOCUMENTS_REQUIRED',
  'DOCUMENTS_SUBMITTED',
  'ON_HOLD',
  'CONDITIONALLY_APPROVED',
  'APPROVED',
  'REJECTED',
];

const DOC_TYPES = [
  { value: 'bank_statements', label: 'Bank Statements' },
  { value: 'gst_returns', label: 'GST Returns' },
  { value: 'itr', label: 'Income Tax Returns (ITR)' },
  { value: 'audited_financials', label: 'Audited Financial Statements' },
  { value: 'existing_loans', label: 'Existing Loan Statements' },
  { value: 'machinery_quotations', label: 'Machinery Quotations' },
  { value: 'business_registration', label: 'Business Registration Documents' },
  { value: 'receivables_statements', label: 'Receivables Statements' },
  { value: 'payables_statements', label: 'Payables Statements' },
  { value: 'custom', label: 'Custom / Other Document' },
];

export function LenderApplicationsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedIdParam = searchParams.get('applicationId');

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [applications, setApplications] = useState<LoanApplicationSummary[]>([]);
  const [selectedApp, setSelectedApp] = useState<LoanApplicationDetail | null>(null);
  const [docRequests, setDocRequests] = useState<DocumentRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Document request form
  const [showDocForm, setShowDocForm] = useState(false);
  const [docType, setDocType] = useState('bank_statements');
  const [customTitle, setCustomTitle] = useState('');
  const [docReason, setDocReason] = useState('');
  const [reportingPeriod, setReportingPeriod] = useState('');
  const [priority, setPriority] = useState<DocumentPriority>('NORMAL');

  const loadList = useCallback(async () => {
    try {
      const list = await listLoanApplications(
        'lender',
        statusFilter === 'ALL' ? undefined : statusFilter,
      );
      setApplications(list);
      if (selectedIdParam) {
        const id = Number(selectedIdParam);
        if (!Number.isNaN(id)) {
          const [detail, docs] = await Promise.all([
            getLoanApplication('lender', id),
            listApplicationDocumentRequests('lender', id),
          ]);
          setSelectedApp(detail);
          setDocRequests(docs);
        }
      } else if (list.length > 0 && !selectedApp) {
        const [detail, docs] = await Promise.all([
          getLoanApplication('lender', list[0].id),
          listApplicationDocumentRequests('lender', list[0].id),
        ]);
        setSelectedApp(detail);
        setDocRequests(docs);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load applications.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, selectedIdParam, selectedApp]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const selectApplication = async (appId: number) => {
    setSearchParams({ applicationId: String(appId) });
    const [detail, docs] = await Promise.all([
      getLoanApplication('lender', appId),
      listApplicationDocumentRequests('lender', appId),
    ]);
    setSelectedApp(detail);
    setDocRequests(docs);
  };

  const handleStatusAction = async (
    newStatus: 'UNDER_REVIEW' | 'ON_HOLD',
  ) => {
    if (!selectedApp) return;
    let remarks: string | undefined;
    if (newStatus === 'ON_HOLD') {
      const r = window.prompt('Enter reason for placing application on hold:');
      if (!r) return;
      remarks = r;
    }
    try {
      await updateLoanApplicationStatus('lender', selectedApp.id, {
        new_status: newStatus,
        owner_visible_remarks: remarks,
      });
      await selectApplication(selectedApp.id);
      await loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleDecision = async (
    decision: 'APPROVED' | 'CONDITIONALLY_APPROVED' | 'REJECTED',
  ) => {
    if (!selectedApp) return;
    try {
      if (decision === 'REJECTED') {
        const reason = window.prompt('Enter mandatory rejection reason:');
        if (!reason) return;
        await recordApplicationDecision('lender', selectedApp.id, {
          decision: 'REJECTED',
          rejection_reason: reason,
        });
      } else {
        const amtStr = window.prompt(
          'Approved Amount (INR):',
          String(selectedApp.requested_amount),
        );
        if (!amtStr) return;
        const rateStr = window.prompt('Annual Interest Rate (%):', '11.5');
        if (!rateStr) return;
        const tenureStr = window.prompt(
          'Approved Tenure (Months):',
          String(selectedApp.requested_tenure_months ?? 36),
        );
        if (!tenureStr) return;
        let conditions: string | undefined;
        if (decision === 'CONDITIONALLY_APPROVED') {
          const c = window.prompt('Enter conditional approval requirements:');
          if (!c) return;
          conditions = c;
        }
        await recordApplicationDecision('lender', selectedApp.id, {
          decision,
          approved_amount: Number(amtStr),
          annual_interest_rate: Number(rateStr),
          approved_tenure_months: Number(tenureStr),
          approval_conditions: conditions,
        });
      }
      await selectApplication(selectedApp.id);
      await loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Decision failed.');
    }
  };

  const handleCreateDocRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApp) return;
    setError(null);
    try {
      await createDocumentRequest('lender', selectedApp.id, {
        document_type: docType,
        custom_document_title: docType === 'custom' ? customTitle : undefined,
        reason: docReason,
        reporting_period: reportingPeriod || undefined,
        priority,
      });
      setShowDocForm(false);
      setCustomTitle('');
      setDocReason('');
      setReportingPeriod('');
      await selectApplication(selectedApp.id);
      await loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to request document.');
    }
  };

  const handleReviewDoc = async (
    requestId: number,
    action: 'VERIFIED' | 'RESUBMISSION_REQUIRED',
  ) => {
    if (!selectedApp) return;
    let remarks: string | undefined;
    if (action === 'RESUBMISSION_REQUIRED') {
      const r = window.prompt('Enter mandatory reason for resubmission:');
      if (!r) return;
      remarks = r;
    }
    try {
      await reviewDocumentRequest('lender', requestId, { action, remarks });
      await selectApplication(selectedApp.id);
      await loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document review failed.');
    }
  };

  const isFinalized =
    selectedApp && ['APPROVED', 'REJECTED', 'WITHDRAWN'].includes(selectedApp.status);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">{t('applications.lenderTitle')}</h1>
        <p className="text-sm text-slate-500">{t('applications.lenderSubtitle')}</p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              statusFilter === tab
                ? 'bg-blue-600 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab.replace(/_/g, ' ')}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          Loading applications...
        </div>
      ) : applications.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No applications match the selected filter.
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-3">
            {applications.map((app) => {
              const active = selectedApp?.id === app.id;
              return (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => void selectApplication(app.id)}
                  className={`w-full rounded-xl border p-4 text-left transition ${
                    active
                      ? 'border-blue-500 bg-blue-50/40 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      {app.reference_number}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      {app.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="mt-1 text-sm font-medium text-slate-800">
                    {app.business_name} · INR {Number(app.requested_amount).toLocaleString('en-IN')}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">{app.loan_purpose}</div>
                </button>
              );
            })}
          </div>

          {selectedApp && (
            <div className="space-y-6 lg:col-span-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900">
                      {selectedApp.reference_number} · {selectedApp.business_name}
                    </h2>
                    <p className="text-sm text-slate-500">
                      Requested: INR {Number(selectedApp.requested_amount).toLocaleString('en-IN')} ·{' '}
                      {selectedApp.loan_purpose}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`${ROUTES.LENDER.MESSAGES}?applicationId=${selectedApp.id}`)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    {t('common.contactOwner')}
                  </button>
                </div>

                {!isFinalized && (
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                    {selectedApp.status === 'SUBMITTED' && (
                      <button
                        type="button"
                        onClick={() => void handleStatusAction('UNDER_REVIEW')}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                      >
                        <PlayCircle className="h-3.5 w-3.5" />
                        Start Review
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowDocForm((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <FilePlus className="h-3.5 w-3.5" />
                      Request Additional Document
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleStatusAction('ON_HOLD')}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
                    >
                      <PauseCircle className="h-3.5 w-3.5" />
                      Put On Hold
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDecision('CONDITIONALLY_APPROVED')}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                    >
                      Conditional Approval
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDecision('APPROVED')}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDecision('REJECTED')}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                )}

                {showDocForm && (
                  <form
                    onSubmit={handleCreateDocRequest}
                    className="mt-4 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 md:grid-cols-2"
                  >
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Document Type
                      </label>
                      <select
                        value={docType}
                        onChange={(e) => setDocType(e.target.value)}
                        className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        {DOC_TYPES.map((dt) => (
                          <option key={dt.value} value={dt.value}>
                            {dt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">Priority</label>
                      <select
                        value={priority}
                        onChange={(e) => setPriority(e.target.value as DocumentPriority)}
                        className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="NORMAL">NORMAL</option>
                        <option value="HIGH">HIGH</option>
                        <option value="URGENT">URGENT</option>
                      </select>
                    </div>
                    {docType === 'custom' && (
                      <div className="md:col-span-2">
                        <label className="block text-xs font-medium text-slate-700">
                          Custom Document Name
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g., Last 12 months bank statements"
                          value={customTitle}
                          onChange={(e) => setCustomTitle(e.target.value)}
                          className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Reporting Period (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g., Last 12 months"
                        value={reportingPeriod}
                        onChange={(e) => setReportingPeriod(e.target.value)}
                        className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Reason for Requesting
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g., Required to verify cash flow"
                        value={docReason}
                        onChange={(e) => setDocReason(e.target.value)}
                        className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div className="flex justify-end gap-2 md:col-span-2">
                      <button
                        type="button"
                        onClick={() => setShowDocForm(false)}
                        className="rounded border border-slate-200 bg-white px-3 py-1 text-xs"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="rounded bg-blue-600 px-3 py-1 text-xs font-medium text-white"
                      >
                        Send Request
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="text-sm font-semibold text-slate-900">
                  Document Requests & Verification
                </h3>
                {docRequests.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">No document requests yet.</p>
                ) : (
                  <div className="mt-3 space-y-3">
                    {docRequests.map((req) => (
                      <div key={req.id} className="rounded-lg border border-slate-200 p-4 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900">{req.display_title}</span>
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                            {req.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-600">Reason: {req.reason}</p>
                        {req.submissions.length > 0 && (
                          <div className="mt-2 space-y-1">
                            {req.submissions.map((sub) => (
                              <div
                                key={sub.id}
                                className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1.5"
                              >
                                <span>
                                  v{sub.version_number}: {sub.original_filename}
                                </span>
                                <a
                                  href={getDocumentDownloadUrl(sub.id)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline"
                                >
                                  <Download className="h-3 w-3" />
                                  Download
                                </a>
                              </div>
                            ))}
                          </div>
                        )}
                        {req.extension_status === 'PENDING' && (
                          <div className="mt-2 flex items-center gap-2 rounded bg-amber-50 p-2 text-amber-900">
                            <span>
                              Extension requested until {req.extension_requested_until}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void respondDocumentExtension('lender', req.id, {
                                  decision: 'APPROVED',
                                }).then(() => selectApplication(selectedApp.id))
                              }
                              className="rounded bg-emerald-600 px-2 py-0.5 text-white"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void respondDocumentExtension('lender', req.id, {
                                  decision: 'DECLINED',
                                }).then(() => selectApplication(selectedApp.id))
                              }
                              className="rounded bg-rose-600 px-2 py-0.5 text-white"
                            >
                              Decline
                            </button>
                          </div>
                        )}
                        <div className="mt-3 flex flex-wrap gap-2">
                          {req.status === 'SUBMITTED' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleReviewDoc(req.id, 'VERIFIED')}
                                className="rounded bg-emerald-600 px-2.5 py-1 font-medium text-white"
                              >
                                Verify
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleReviewDoc(req.id, 'RESUBMISSION_REQUIRED')
                                }
                                className="rounded bg-amber-600 px-2.5 py-1 font-medium text-white"
                              >
                                Request Resubmission
                              </button>
                            </>
                          )}
                          {!['VERIFIED', 'CANCELLED'].includes(req.status) && (
                            <button
                              type="button"
                              onClick={() =>
                                void cancelDocumentRequest('lender', req.id).then(() =>
                                  selectApplication(selectedApp.id),
                                )
                              }
                              className="rounded border border-slate-200 px-2.5 py-1 text-slate-600"
                            >
                              Cancel Request
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
