import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  SHARING_CATEGORY_LIST,
  SHARING_CATEGORY_META,
  getSharingCategoryLabel,
} from '../../config/permissions';
import { PORTAL_PROFILES, PROJECT_CONTEXT } from '../../config/routes';
import { useSectionQuery } from '../../hooks/useSectionQuery';
import {
  getSharingPermissions,
  previewSharingPermissions,
  updateSharingPermissions,
} from '../../services/sharingApi';
import { isApiError } from '../../types/api';
import type {
  SharingCategory,
  SharingPermissions,
  SharingPreviewData,
} from '../../types/permissions';
import { formatDisplayDate, formatIndianCurrency } from '../../utils/format';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CurrencyDisplay,
  ErrorState,
  LoadingSkeleton,
  Modal,
  PageHeader,
} from '../../components/ui';

function buildUniformPermissions(value: boolean): SharingPermissions {
  const result = {} as SharingPermissions;
  for (const key of SHARING_CATEGORY_LIST) {
    result[key] = value;
  }
  return result;
}

export function OwnerSharingPage() {
  const { t } = useTranslation();
  const [draftPermissions, setDraftPermissions] =
    useState<SharingPermissions | null>(null);
  const [previewData, setPreviewData] = useState<SharingPreviewData | null>(null);
  const [previewStale, setPreviewStale] = useState(false);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const previewControllerRef = useRef<AbortController | null>(null);
  const saveControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    document.title = `Data Sharing Controls · Owner Portal | ${PROJECT_CONTEXT.platformName}`;
    return () => {
      previewControllerRef.current?.abort();
      saveControllerRef.current?.abort();
    };
  }, []);

  const fetchSharing = useCallback(
    (signal: AbortSignal) => getSharingPermissions(signal),
    [],
  );
  const saved = useSectionQuery(fetchSharing);

  const savedPermissions = saved.data?.permissions ?? null;
  const activeDraft = draftPermissions ?? savedPermissions;

  const diff = useMemo(() => {
    if (!savedPermissions || !activeDraft) {
      return {
        hasChanges: false,
        granted: [] as SharingCategory[],
        revoked: [] as SharingCategory[],
      };
    }
    const granted: SharingCategory[] = [];
    const revoked: SharingCategory[] = [];
    for (const cat of SHARING_CATEGORY_LIST) {
      if (!savedPermissions[cat] && activeDraft[cat]) {
        granted.push(cat);
      } else if (savedPermissions[cat] && !activeDraft[cat]) {
        revoked.push(cat);
      }
    }
    return {
      hasChanges: granted.length > 0 || revoked.length > 0,
      granted,
      revoked,
    };
  }, [activeDraft, savedPermissions]);

  const sharedCount = useMemo(() => {
    if (!savedPermissions) return 0;
    return SHARING_CATEGORY_LIST.filter((cat) => savedPermissions[cat]).length;
  }, [savedPermissions]);

  const draftSharedCount = useMemo(() => {
    if (!activeDraft) return 0;
    return SHARING_CATEGORY_LIST.filter((cat) => activeDraft[cat]).length;
  }, [activeDraft]);

  const handleToggleCategory = (category: SharingCategory) => {
    if (!activeDraft) return;
    setDraftPermissions({
      ...activeDraft,
      [category]: !activeDraft[category],
    });
    setSaveSuccess(null);
    setSaveError(null);
    if (previewData) {
      setPreviewStale(true);
    }
  };

  const handleSelectAll = () => {
    setDraftPermissions(buildUniformPermissions(true));
    setSaveSuccess(null);
    setSaveError(null);
    if (previewData) setPreviewStale(true);
  };

  const handleDeselectAll = () => {
    setDraftPermissions(buildUniformPermissions(false));
    setSaveSuccess(null);
    setSaveError(null);
    if (previewData) setPreviewStale(true);
  };

  const handleResetDraft = () => {
    setDraftPermissions(null);
    setSaveSuccess(null);
    setSaveError(null);
    if (previewData) setPreviewStale(true);
  };

  const handlePreview = async () => {
    if (!activeDraft || isPreviewLoading) return;
    previewControllerRef.current?.abort();
    const controller = new AbortController();
    previewControllerRef.current = controller;

    setIsPreviewLoading(true);
    setPreviewError(null);
    try {
      const response = await previewSharingPermissions(
        {
          permissions: activeDraft,
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setPreviewData(response.data);
      setPreviewStale(false);
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError')
      ) {
        return;
      }
      setPreviewError(
        isApiError(err)
          ? err.message
          : 'Unable to preview lender visibility.',
      );
    } finally {
      if (previewControllerRef.current === controller) {
        previewControllerRef.current = null;
      }
      setIsPreviewLoading(false);
    }
  };

  const handleConfirmSave = async () => {
    if (!activeDraft || isSaving) return;
    saveControllerRef.current?.abort();
    const controller = new AbortController();
    saveControllerRef.current = controller;

    setIsSaving(true);
    setSaveError(null);
    setSaveSuccess(null);
    try {
      await updateSharingPermissions(
        { permissions: activeDraft },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setConfirmOpen(false);
      setDraftPermissions(null);
      setSaveSuccess(
        'Sharing permissions updated. Saved policy is active and lender views will reflect these disclosures on refresh.',
      );
      setPreviewData(null);
      setPreviewStale(false);
      // Refetch authoritative saved permissions from backend
      saved.refresh();
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError')
      ) {
        return;
      }
      setConfirmOpen(false);
      setSaveError(
        isApiError(err)
          ? err.message
          : 'Failed to save sharing permissions.',
      );
    } finally {
      if (saveControllerRef.current === controller) {
        saveControllerRef.current = null;
      }
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.ownerSharing.title')}
        description={t('pages.ownerSharing.subtitle')}
        contextLabel={`${t('common.ownerPortal')} · ${PORTAL_PROFILES.owner.userName}`}
        contextTone="owner"
        reportingPeriod={PROJECT_CONTEXT.reportingPeriod}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={saved.refresh}
            disabled={saved.isLoading}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh Saved State
          </Button>
        }
      />

      {saved.isError ? (
        <ErrorState
          title="Unable to load sharing permissions"
          message={
            saved.errorMessage ?? 'Sharing settings could not be loaded.'
          }
          onRetry={saved.refresh}
        />
      ) : saved.isLoading || !activeDraft ? (
        <div className="space-y-4">
          <LoadingSkeleton variant="card" />
          <LoadingSkeleton variant="table" lines={6} />
        </div>
      ) : (
        <>
          {/* Current Status & Bulk Controls */}
          <Card padding="md">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="owner">
                    {sharedCount} of {SHARING_CATEGORY_LIST.length} Categories Shared
                  </Badge>
                  {diff.hasChanges ? (
                    <Badge tone="warning">
                      Unsaved Draft Changes ({draftSharedCount} selected)
                    </Badge>
                  ) : (
                    <Badge tone="success">Saved State Synced</Badge>
                  )}
                </div>
                <p className="text-xs text-slate-600">
                  Last saved on{' '}
                  <span className="font-medium text-slate-800">
                    {formatDisplayDate(saved.data?.updated_at)}
                  </span>{' '}
                  by{' '}
                  <span className="font-medium text-slate-800">
                    {saved.data?.updated_by ?? PROJECT_CONTEXT.ownerName}
                  </span>
                  . Access enforcement is handled by the backend API; draft
                  toggles and previews do not modify saved permissions until
                  confirmed.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSelectAll}
                  disabled={isSaving}
                >
                  Select All
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDeselectAll}
                  disabled={isSaving}
                >
                  Deselect All
                </Button>
                {diff.hasChanges && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleResetDraft}
                    disabled={isSaving}
                    leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                  >
                    Discard Draft
                  </Button>
                )}
              </div>
            </div>
          </Card>

          {saveSuccess && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-950"
            >
              <CheckCircle2
                className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700"
                aria-hidden="true"
              />
              <span>{saveSuccess}</span>
            </div>
          )}

          {saveError && (
            <ErrorState title="Unable to save sharing policy" message={saveError} />
          )}

          {/* Main 2-Column Layout: Permissions Checklist + Preview & Confirm */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <Card className="lg:col-span-7" padding="none">
              <div className="border-b border-slate-200 px-5 py-4">
                <h2 className="text-sm font-semibold text-slate-900">
                  Disclosure Categories
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Check or uncheck categories locally, then preview lender
                  impact or confirm changes.
                </p>
              </div>

              <ul className="divide-y divide-slate-100">
                {SHARING_CATEGORY_LIST.map((key) => {
                  const meta = SHARING_CATEGORY_META[key];
                  const isChecked = activeDraft[key];
                  const savedValue = savedPermissions?.[key] ?? false;
                  const changed = isChecked !== savedValue;

                  return (
                    <li key={key} className="px-5 py-3.5 hover:bg-slate-50/70">
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleCategory(key)}
                          className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600 cursor-pointer"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-slate-900">
                              {meta.label}
                            </span>
                            <code className="text-[11px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                              {key}
                            </code>
                            {meta.sensitivity === 'sensitive' && (
                              <Badge tone="warning">Sensitive</Badge>
                            )}
                            {changed && (
                              <Badge tone={isChecked ? 'success' : 'danger'}>
                                {isChecked ? 'Pending Grant' : 'Pending Revoke'}
                              </Badge>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-600 leading-5">
                            {meta.description}
                          </p>
                        </div>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </Card>

            {/* Right: Preview & Confirm Actions */}
            <div className="lg:col-span-5 space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>{t('sharing.reviewTitle')}</CardTitle>
                  <CardDescription>
                    Preview Ms. Iyer&apos;s exact access scope before persisting
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5">
                    <Button
                      variant="secondary"
                      fullWidth
                      onClick={handlePreview}
                      isLoading={isPreviewLoading}
                      disabled={isPreviewLoading || isSaving}
                      leftIcon={<Eye className="h-4 w-4" />}
                    >
                      Preview Lender Access
                    </Button>

                    <Button
                      variant="primary"
                      fullWidth
                      onClick={() => setConfirmOpen(true)}
                      disabled={!diff.hasChanges || isSaving}
                      leftIcon={<ShieldCheck className="h-4 w-4" />}
                    >
                      {diff.revoked.length > 0 && diff.granted.length === 0
                        ? 'Revoke Selected Access'
                        : 'Confirm Sharing Changes'}
                    </Button>
                  </div>

                  {diff.hasChanges && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
                      {diff.granted.length > 0 && (
                        <p className="text-emerald-800">
                          <strong>Will Grant:</strong>{' '}
                          {diff.granted.map(getSharingCategoryLabel).join(', ')}
                        </p>
                      )}
                      {diff.revoked.length > 0 && (
                        <p className="text-red-800">
                          <strong>Will Revoke:</strong>{' '}
                          {diff.revoked.map(getSharingCategoryLabel).join(', ')}
                        </p>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>

              {previewError && (
                <ErrorState title="Preview failed" message={previewError} />
              )}

              {previewData && (
                <Card>
                  <CardHeader
                    action={
                      previewStale ? (
                        <Badge tone="warning">Draft Changed · Stale</Badge>
                      ) : (
                        <Badge tone="lender">Preview Only · Not Saved</Badge>
                      )
                    }
                  >
                    <CardTitle>{t('sharing.previewTitle')}</CardTitle>
                    <CardDescription>{previewData.summary_note}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4 text-xs">
                    {previewStale && (
                      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-900">
                        <AlertTriangle
                          className="h-4 w-4 shrink-0 mt-0.5 text-amber-700"
                          aria-hidden="true"
                        />
                        <span>
                          Draft checkboxes changed after this preview. Click{' '}
                          <strong>Preview Lender Access</strong> again to refresh.
                        </span>
                      </div>
                    )}

                    {previewData.lender_overview_preview && (
                      <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <p className="font-semibold text-slate-800">
                          Lender Overview Snapshot Under Draft
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <span className="text-slate-500 block">
                              Annual Revenue
                            </span>
                            <span className="font-medium text-slate-900">
                              {previewData.lender_overview_preview
                                .restricted_fields.includes('annual_revenue') ? (
                                <span className="text-slate-500">Restricted</span>
                              ) : (
                                <CurrencyDisplay
                                  value={
                                    previewData.lender_overview_preview
                                      .annual_revenue
                                  }
                                  compact
                                />
                              )}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">
                              Receivables
                            </span>
                            <span className="font-medium text-slate-900">
                              {previewData.lender_overview_preview
                                .restricted_fields.includes(
                                'total_receivables',
                              ) ? (
                                <span className="text-slate-500">Restricted</span>
                              ) : (
                                <CurrencyDisplay
                                  value={
                                    previewData.lender_overview_preview
                                      .total_receivables
                                  }
                                  compact
                                />
                              )}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">
                              Existing Debt
                            </span>
                            <span className="font-medium text-slate-900">
                              {previewData.lender_overview_preview
                                .restricted_fields.includes('existing_debt') ? (
                                <span className="text-slate-500">Restricted</span>
                              ) : (
                                <CurrencyDisplay
                                  value={
                                    previewData.lender_overview_preview
                                      .existing_debt
                                  }
                                  compact
                                />
                              )}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">
                              Est. DSCR
                            </span>
                            <span className="font-medium text-slate-900">
                              {previewData.lender_overview_preview
                                .restricted_fields.includes('estimated_dscr')
                                ? 'Restricted'
                                : previewData.lender_overview_preview
                                      .estimated_dscr !== null &&
                                    previewData.lender_overview_preview
                                      .estimated_dscr !== undefined
                                  ? `${previewData.lender_overview_preview.estimated_dscr.toFixed(2)}x`
                                  : 'Unavailable'}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    <div>
                      <p className="font-semibold text-slate-700 mb-1.5">
                        Accessible to Lender ({previewData.visible_to_lender.length})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {previewData.visible_to_lender.length === 0 ? (
                          <span className="text-slate-500">None</span>
                        ) : (
                          previewData.visible_to_lender.map((cat) => (
                            <Badge key={cat} tone="success">
                              {getSharingCategoryLabel(cat)}
                            </Badge>
                          ))
                        )}
                      </div>
                    </div>

                    <div>
                      <p className="font-semibold text-slate-700 mb-1.5">
                        Restricted from Lender ({previewData.hidden_from_lender.length})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {previewData.hidden_from_lender.length === 0 ? (
                          <span className="text-slate-500">None</span>
                        ) : (
                          previewData.hidden_from_lender.map((cat) => (
                            <Badge key={cat} tone="neutral">
                              <Lock className="h-3 w-3" aria-hidden="true" />
                              {getSharingCategoryLabel(cat)}
                            </Badge>
                          ))
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </>
      )}

      {/* Confirmation Modal */}
      <Modal
        open={confirmOpen}
        onClose={() => !isSaving && setConfirmOpen(false)}
        title="Confirm Sharing Policy Update"
        description={`Update lender disclosure permissions for ${PROJECT_CONTEXT.lenderName} (${PROJECT_CONTEXT.businessName}).`}
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmOpen(false)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button
              variant={diff.revoked.length > 0 && diff.granted.length === 0 ? 'danger' : 'primary'}
              size="sm"
              isLoading={isSaving}
              disabled={isSaving}
              onClick={handleConfirmSave}
            >
              Save &amp; Apply ({formatIndianCurrency(4_500_000, { compact: true })} Review)
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-xs text-slate-700">
          {diff.granted.length > 0 && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
              <p className="font-semibold text-emerald-950 mb-1">
                Granting Access To:
              </p>
              <ul className="space-y-1">
                {diff.granted.map((cat) => (
                  <li key={cat}>• {getSharingCategoryLabel(cat)}</li>
                ))}
              </ul>
            </div>
          )}

          {diff.revoked.length > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3">
              <p className="font-semibold text-red-950 mb-1">
                Revoking Access From:
              </p>
              <ul className="space-y-1">
                {diff.revoked.map((cat) => (
                  <li key={cat}>• {getSharingCategoryLabel(cat)}</li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-slate-500">
            All {SHARING_CATEGORY_LIST.length} category flags will be sent in a
            complete permission map to <code>PUT /api/sharing</code>.
          </p>
        </div>
      </Modal>
    </div>
  );
}
