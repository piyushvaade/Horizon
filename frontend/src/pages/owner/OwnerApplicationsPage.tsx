import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  FileUp,
  MessageSquare,
  Plus,
  XCircle,
} from 'lucide-react';
import { ROUTES } from '../../config/routes';
import {
  createLoanApplication,
  getLoanApplication,
  listApplicationDocumentRequests,
  listLoanApplications,
  markDocumentUnavailable,
  requestDocumentExtension,
  submitDocumentFiles,
  updateLoanApplicationStatus,
  type DocumentRequestItem,
  type LoanApplicationDetail,
  type LoanApplicationSummary,
} from '../../services/lendingApi';

export function OwnerApplicationsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedIdParam = searchParams.get('applicationId');

  const [applications, setApplications] = useState<LoanApplicationSummary[]>([]);
  const [selectedApp, setSelectedApp] = useState<LoanApplicationDetail | null>(null);
  const [docRequests, setDocRequests] = useState<DocumentRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // New application form
  const [showNewForm, setShowNewForm] = useState(false);
  const [reqAmount, setReqAmount] = useState('4500000');
  const [loanPurpose, setLoanPurpose] = useState('New Moulding Machine');
  const [tenureMonths, setTenureMonths] = useState('36');
  const [ownerRemarks, setOwnerRemarks] = useState('');
  const [submittingApp, setSubmittingApp] = useState(false);

  // Upload state per request
  const [uploadFiles, setUploadFiles] = useState<Record<number, File[]>>({});
  const [uploadRemarks, setUploadRemarks] = useState<Record<number, string>>({});
  const [busyRequestId, setBusyRequestId] = useState<number | null>(null);

  const loadList = useCallback(async () => {
    try {
      const list = await listLoanApplications('owner');
      setApplications(list);
      if (selectedIdParam) {
        const id = Number(selectedIdParam);
        if (!Number.isNaN(id)) {
          const detail = await getLoanApplication('owner', id);
          const docs = await listApplicationDocumentRequests('owner', id);
          setSelectedApp(detail);
          setDocRequests(docs);
        }
      } else if (list.length > 0 && !selectedApp) {
        const detail = await getLoanApplication('owner', list[0].id);
        const docs = await listApplicationDocumentRequests('owner', list[0].id);
        setSelectedApp(detail);
        setDocRequests(docs);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load applications.');
    } finally {
      setLoading(false);
    }
  }, [selectedIdParam, selectedApp]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const selectApplication = async (appId: number) => {
    setSearchParams({ applicationId: String(appId) });
    const [detail, docs] = await Promise.all([
      getLoanApplication('owner', appId),
      listApplicationDocumentRequests('owner', appId),
    ]);
    setSelectedApp(detail);
    setDocRequests(docs);
  };

  const handleCreateApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingApp(true);
    setError(null);
    try {
      const created = await createLoanApplication('owner', {
        requested_amount: Number(reqAmount),
        loan_purpose: loanPurpose,
        requested_tenure_months: Number(tenureMonths),
        owner_remarks: ownerRemarks || undefined,
      });
      setShowNewForm(false);
      setOwnerRemarks('');
      await loadList();
      await selectApplication(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit application.');
    } finally {
      setSubmittingApp(false);
    }
  };

  const handleUpload = async (requestId: number) => {
    const files = uploadFiles[requestId];
    if (!files || files.length === 0 || !selectedApp) return;
    setBusyRequestId(requestId);
    setError(null);
    try {
      await submitDocumentFiles('owner', requestId, files, uploadRemarks[requestId]);
      setUploadFiles((prev) => ({ ...prev, [requestId]: [] }));
      setUploadRemarks((prev) => ({ ...prev, [requestId]: '' }));
      await selectApplication(selectedApp.id);
      await loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setBusyRequestId(null);
    }
  };

  const handleUnavailable = async (requestId: number) => {
    const reason = window.prompt('Explain why this document is unavailable:');
    if (!reason || !selectedApp) return;
    setBusyRequestId(requestId);
    try {
      await markDocumentUnavailable('owner', requestId, reason);
      await selectApplication(selectedApp.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyRequestId(null);
    }
  };

  const handleExtension = async (requestId: number) => {
    const until = window.prompt('Enter requested deadline (YYYY-MM-DD):');
    if (!until || !selectedApp) return;
    const reason = window.prompt('Reason for extension:');
    if (!reason) return;
    setBusyRequestId(requestId);
    try {
      await requestDocumentExtension('owner', requestId, {
        requested_until: until,
        reason,
      });
      await selectApplication(selectedApp.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Extension request failed.');
    } finally {
      setBusyRequestId(null);
    }
  };

  const handleWithdraw = async () => {
    if (!selectedApp) return;
    if (!window.confirm('Are you sure you want to withdraw this loan application?')) return;
    try {
      await updateLoanApplicationStatus('owner', selectedApp.id, {
        new_status: 'WITHDRAWN',
        owner_visible_remarks: 'Withdrawn by owner.',
      });
      await selectApplication(selectedApp.id);
      await loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to withdraw.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">{t('applications.ownerTitle')}</h1>
          <p className="text-sm text-slate-500">{t('applications.ownerSubtitle')}</p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          {t('applications.newApplication')}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-700">
          {error}
        </div>
      )}

      {showNewForm && (
        <form
          onSubmit={handleCreateApplication}
          className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-2"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Requested Loan Amount (INR)
            </label>
            <input
              type="number"
              required
              min={1000}
              value={reqAmount}
              onChange={(e) => setReqAmount(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Tenure (Months)
            </label>
            <input
              type="number"
              required
              min={1}
              max={360}
              value={tenureMonths}
              onChange={(e) => setTenureMonths(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700">Loan Purpose</label>
            <input
              type="text"
              required
              value={loanPurpose}
              onChange={(e) => setLoanPurpose(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700">
              Remarks (Optional)
            </label>
            <textarea
              rows={2}
              value={ownerRemarks}
              onChange={(e) => setOwnerRemarks(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 md:col-span-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingApp}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submittingApp ? 'Submitting...' : 'Submit Application'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          Loading applications...
        </div>
      ) : applications.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No loan applications submitted yet. Click "New Application" to apply.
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
                    INR {Number(app.requested_amount).toLocaleString('en-IN')} · {app.loan_purpose}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>Lender: {app.assigned_lender_name ?? 'Unassigned'}</span>
                    <span>Pending Docs: {app.pending_document_count}</span>
                  </div>
                  {app.required_owner_actions.length > 0 && (
                    <div className="mt-2 rounded bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800">
                      Action: {app.required_owner_actions[0]}
                    </div>
                  )}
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
                      {selectedApp.reference_number}
                    </h2>
                    <p className="text-sm text-slate-500">
                      INR {Number(selectedApp.requested_amount).toLocaleString('en-IN')} ·{' '}
                      {selectedApp.loan_purpose}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(`${ROUTES.OWNER.MESSAGES}?applicationId=${selectedApp.id}`)
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      {t('common.contactLender')}
                    </button>
                    {!['APPROVED', 'REJECTED', 'WITHDRAWN'].includes(selectedApp.status) && (
                      <button
                        type="button"
                        onClick={() => void handleWithdraw()}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        Withdraw
                      </button>
                    )}
                  </div>
                </div>

                {selectedApp.lender_owner_visible_remarks && (
                  <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                    <span className="font-semibold">Lender Remarks: </span>
                    {selectedApp.lender_owner_visible_remarks}
                  </div>
                )}

                {selectedApp.status === 'APPROVED' && (
                  <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <CheckCircle2 className="h-4 w-4" />
                      Approved Loan Terms
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                      <div>
                        <span className="text-emerald-700">Approved Amount:</span>
                        <div className="font-semibold">
                          INR {Number(selectedApp.approved_amount).toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div>
                        <span className="text-emerald-700">Interest Rate:</span>
                        <div className="font-semibold">{selectedApp.annual_interest_rate}% p.a.</div>
                      </div>
                      <div>
                        <span className="text-emerald-700">Tenure:</span>
                        <div className="font-semibold">{selectedApp.approved_tenure_months} months</div>
                      </div>
                      <div>
                        <span className="text-emerald-700">Estimated EMI:</span>
                        <div className="font-semibold">
                          INR {Number(selectedApp.estimated_emi).toLocaleString('en-IN')}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {selectedApp.status === 'CONDITIONALLY_APPROVED' && (
                  <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    <div className="font-semibold">Conditional Approval Requirements</div>
                    <p className="mt-1 text-xs">{selectedApp.approval_conditions}</p>
                  </div>
                )}

                {selectedApp.status === 'REJECTED' && (
                  <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <XCircle className="h-4 w-4" />
                      Application Rejected
                    </div>
                    <p className="mt-1 text-xs">Reason: {selectedApp.rejection_reason}</p>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="text-sm font-semibold text-slate-900">{t('applications.requestedDocuments')}</h3>
                {docRequests.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    No documents requested for this application yet.
                  </p>
                ) : (
                  <div className="mt-3 space-y-4">
                    {docRequests.map((req) => (
                      <div
                        key={req.id}
                        className="rounded-lg border border-slate-200 p-4 text-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold text-slate-900">
                              {req.display_title}
                            </span>
                            <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                              {req.status.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <span className="text-xs text-slate-500">Priority: {req.priority}</span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600">Reason: {req.reason}</p>
                        {req.reporting_period && (
                          <p className="text-xs text-slate-500">
                            Reporting Period: {req.reporting_period}
                          </p>
                        )}
                        {req.submissions.length > 0 && (
                          <div className="mt-2 text-xs text-slate-600">
                            Uploaded: {req.submissions.map((s) => `${s.original_filename} (v${s.version_number})`).join(', ')}
                          </div>
                        )}
                        {['REQUESTED', 'RESUBMISSION_REQUIRED'].includes(req.status) && (
                          <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="file"
                                multiple
                                onChange={(e) =>
                                  setUploadFiles((prev) => ({
                                    ...prev,
                                    [req.id]: Array.from(e.target.files ?? []),
                                  }))
                                }
                                className="text-xs"
                              />
                              <input
                                type="text"
                                placeholder="Submission remarks (optional)"
                                value={uploadRemarks[req.id] ?? ''}
                                onChange={(e) =>
                                  setUploadRemarks((prev) => ({
                                    ...prev,
                                    [req.id]: e.target.value,
                                  }))
                                }
                                className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs"
                              />
                              <button
                                type="button"
                                disabled={busyRequestId === req.id}
                                onClick={() => void handleUpload(req.id)}
                                className="inline-flex items-center gap-1 rounded bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                              >
                                <FileUp className="h-3.5 w-3.5" />
                                Upload
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => void handleExtension(req.id)}
                                className="text-xs font-medium text-slate-600 hover:text-slate-900"
                              >
                                Request Extension
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleUnavailable(req.id)}
                                className="text-xs font-medium text-rose-600 hover:text-rose-700"
                              >
                                Mark Unavailable
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="text-sm font-semibold text-slate-900">{t('applications.statusTimeline')}</h3>
                <div className="mt-3 space-y-2">
                  {selectedApp.status_history.map((h) => (
                    <div key={h.id} className="flex items-start gap-2.5 text-xs">
                      <Clock className="mt-0.5 h-3.5 w-3.5 text-slate-400" />
                      <div>
                        <span className="font-semibold text-slate-800">
                          {h.new_status.replace(/_/g, ' ')}
                        </span>{' '}
                        <span className="text-slate-500">
                          ({h.changed_by_role}) · {new Date(h.created_at).toLocaleString()}
                        </span>
                        {h.reason_or_remarks && (
                          <p className="text-slate-600">{h.reason_or_remarks}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
