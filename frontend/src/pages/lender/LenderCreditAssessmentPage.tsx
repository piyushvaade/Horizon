import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  FileCheck2,
  Info,
  Lock,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DemoDataNotice } from '../../components/financial/DemoDataNotice';
import { LenderReportingFilterBar } from '../../components/financial/LenderReportingFilterBar';
import { RequestAccessLink } from '../../components/financial/RequestAccessLink';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  LoadingSkeleton,
  MetricCard,
  PageHeader,
  RestrictedDataCard,
  type BadgeTone,
} from '../../components/ui';
import { PORTAL_PROFILES, PROJECT_CONTEXT } from '../../config/routes';
import { useSectionQuery } from '../../hooks/useSectionQuery';
import { getLenderCreditAssessment } from '../../services/financialApi';
import type { ReportingQueryParams } from '../../types/api';
import type { CreditRecommendation } from '../../types/financial';
import { formatIndianCurrency, formatReportingRange } from '../../utils/format';

const RECOMMENDATION_CONFIG: Record<
  CreditRecommendation,
  {
    label: string;
    tone: BadgeTone;
    summary: string;
    panelClass: string;
  }
> = {
  yes: {
    label: 'Recommended: Yes',
    tone: 'success',
    summary:
      'Authorized backend financial indicators support proceeding with credit sanction under standard terms.',
    panelClass: 'border-emerald-200 bg-emerald-50/50',
  },
  yes_with_conditions: {
    label: 'Recommended: Yes with Conditions',
    tone: 'warning',
    summary:
      'Facility is viable subject to the underwriting conditions and missing-document verifications listed below.',
    panelClass: 'border-amber-200 bg-amber-50/50',
  },
  no: {
    label: 'Recommended: No',
    tone: 'danger',
    summary:
      'Authorized backend debt-service or risk indicators do not support approval under requested terms.',
    panelClass: 'border-red-200 bg-red-50/50',
  },
  insufficient_information: {
    label: 'Insufficient Information',
    tone: 'neutral',
    summary:
      'Authorized disclosures or core financial inputs are insufficient to complete a credit recommendation.',
    panelClass: 'border-slate-300 bg-slate-100/70',
  },
};

export function LenderCreditAssessmentPage() {
  const { t } = useTranslation();
  const [appliedFilter, setAppliedFilter] = useState<ReportingQueryParams>({});
  const [sourcesExpanded, setSourcesExpanded] = useState(false);

  useEffect(() => {
    document.title = `Credit Assessment · Lender Portal | ${PROJECT_CONTEXT.platformName}`;
  }, []);

  const fetchAssessment = useCallback(
    (signal: AbortSignal) => getLenderCreditAssessment(appliedFilter, signal),
    [appliedFilter],
  );
  const assessment = useSectionQuery(fetchAssessment, {
    refetchOnPermissionChange: true,
  });

  const data = assessment.data;
  const restrictedSet = new Set(data?.restricted_fields ?? []);
  const reportingRange = assessment.metadata
    ? formatReportingRange(
        assessment.metadata.period_start,
        assessment.metadata.period_end,
      )
    : PROJECT_CONTEXT.reportingPeriod;

  const recConfig = data?.recommendation
    ? (RECOMMENDATION_CONFIG[data.recommendation] ?? {
        label: `Recommendation: ${data.recommendation}`,
        tone: 'neutral' as BadgeTone,
        summary: 'Backend recommendation status.',
        panelClass: 'border-slate-200 bg-slate-50',
      })
    : null;

  const metrics = data?.supporting_metrics;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.lenderCreditAssessment.title')}
        description={t('pages.lenderCreditAssessment.subtitle')}
        contextLabel={`${t('common.lenderPortal')} · ${PORTAL_PROFILES.lender.userName}`}
        contextTone="lender"
        reportingPeriod={reportingRange}
        actions={
          <>
            <DemoDataNotice metadata={assessment.metadata} />
            <Button
              variant="outline"
              size="sm"
              onClick={assessment.refresh}
              disabled={assessment.isLoading}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
          </>
        }
      />

      <LenderReportingFilterBar
        mode="range"
        appliedFilter={appliedFilter}
        onApply={setAppliedFilter}
        disabled={assessment.isLoading}
      />

      {assessment.isRestricted ? (
        <RestrictedDataCard
          title="Credit Assessment Restricted"
          description={
            assessment.errorMessage ??
            'Insufficient permissions to view credit assessment.'
          }
          action={
            <RequestAccessLink
              category={assessment.requiredPermission ?? undefined}
            />
          }
        />
      ) : assessment.isError ? (
        <ErrorState
          title="Unable to load credit assessment"
          message={
            assessment.errorMessage ??
            'Credit assessment details could not be loaded.'
          }
          onRetry={assessment.refresh}
        />
      ) : assessment.isLoading || !data ? (
        <div className="space-y-4">
          <LoadingSkeleton variant="card" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <LoadingSkeleton variant="card" />
            <LoadingSkeleton variant="card" />
            <LoadingSkeleton variant="card" />
          </div>
        </div>
      ) : (
        <>
          {/* Applicant, Loan Details & Recommendation Banner */}
          <Card className={recConfig?.panelClass}>
            <CardContent className="space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="lender">Credit Underwriting File</Badge>
                    {recConfig && (
                      <Badge tone={recConfig.tone}>{recConfig.label}</Badge>
                    )}
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    {data.business_name ?? PROJECT_CONTEXT.businessName}
                  </h2>
                  <p className="text-xs text-slate-700">
                    Proposed Facility:{' '}
                    <span className="font-semibold text-slate-900">
                      {data.requested_loan_amount !== undefined &&
                      data.requested_loan_amount !== null
                        ? formatIndianCurrency(data.requested_loan_amount)
                        : 'INR 45,00,000'}
                    </span>{' '}
                    · Purpose: {data.loan_purpose ?? 'New Moulding Machine'}
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600 max-w-md">
                  <p className="font-medium text-slate-900">
                    Decision Support Notice
                  </p>
                  <p className="mt-0.5">{recConfig?.summary}</p>
                </div>
              </div>

              {data.recommendation === 'insufficient_information' && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-amber-200 bg-white px-4 py-3 text-xs">
                  <div className="flex items-start gap-2 text-amber-950">
                    <AlertTriangle
                      className="h-4 w-4 shrink-0 mt-0.5 text-amber-700"
                      aria-hidden="true"
                    />
                    <span>
                      Core financial disclosures required for credit evaluation
                      are restricted or missing. Request access from Mr. Kulkarni
                      before finalizing underwriting.
                    </span>
                  </div>
                  <RequestAccessLink label={t('lenderCredit.requestMissing')} />
                </div>
              )}
            </CardContent>
          </Card>

          {/* Supporting Metrics */}
          <section aria-label="Supporting underwriting metrics" className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Supporting Underwriting Metrics
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <MetricCard
                label={t('lenderCredit.annualRevenue')}
                value={metrics?.annual_revenue}
                isCurrency
                compactCurrency
                isRestricted={
                  restrictedSet.has('annual_revenue') ||
                  restrictedSet.has('revenue_summary')
                }
                restrictedMessage="Restricted by owner"
                helperText={
                  !restrictedSet.has('annual_revenue') &&
                  !restrictedSet.has('revenue_summary') &&
                  typeof metrics?.annual_revenue === 'number'
                    ? formatIndianCurrency(metrics.annual_revenue)
                    : undefined
                }
              />

              <MetricCard
                label={t('lenderCredit.estDscr')}
                value={
                  restrictedSet.has('estimated_dscr') ||
                  restrictedSet.has('cash_flow_summary')
                    ? undefined
                    : metrics?.estimated_dscr !== null &&
                        metrics?.estimated_dscr !== undefined
                      ? `${metrics.estimated_dscr.toFixed(2)}x`
                      : null
                }
                isRestricted={
                  restrictedSet.has('estimated_dscr') ||
                  restrictedSet.has('cash_flow_summary')
                }
                restrictedMessage="Restricted by owner"
                helperText="Pro-forma repayment coverage"
              />

              <MetricCard
                label={t('lenderCredit.existingDebt')}
                value={metrics?.existing_debt}
                isCurrency
                compactCurrency
                isRestricted={restrictedSet.has('existing_debt')}
                restrictedMessage="Restricted by owner"
                helperText={
                  !restrictedSet.has('existing_debt') &&
                  typeof metrics?.existing_debt === 'number'
                    ? formatIndianCurrency(metrics.existing_debt)
                    : undefined
                }
              />

              <MetricCard
                label={t('lenderCredit.top3Concentration')}
                value={
                  metrics?.top_3_customer_share_percent !== null &&
                  metrics?.top_3_customer_share_percent !== undefined
                    ? `${metrics.top_3_customer_share_percent.toFixed(2)}%`
                    : null
                }
                isRestricted={
                  metrics?.top_3_customer_share_percent === null &&
                  restrictedSet.has('customer_concentration')
                }
                restrictedMessage="Restricted by owner"
                helperText="Share of annual invoiced revenue"
              />

              <MetricCard
                label={t('lenderCredit.avgDuration')}
                value={
                  metrics?.average_payment_days !== null &&
                  metrics?.average_payment_days !== undefined
                    ? `${metrics.average_payment_days} days`
                    : null
                }
                isRestricted={
                  restrictedSet.has('total_receivables') ||
                  restrictedSet.has('receivables_summary')
                }
                restrictedMessage="Restricted by owner"
                helperText="Receivables collection cycle"
              />

              <MetricCard
                label={t('lenderCredit.aged61Plus')}
                value={metrics?.overdue_over_60_days_amount}
                isCurrency
                compactCurrency
                isRestricted={
                  restrictedSet.has('total_receivables') ||
                  restrictedSet.has('receivables_summary')
                }
                restrictedMessage="Restricted by owner"
                helperText={
                  !restrictedSet.has('total_receivables') &&
                  !restrictedSet.has('receivables_summary') &&
                  typeof metrics?.overdue_over_60_days_amount === 'number'
                    ? formatIndianCurrency(metrics.overdue_over_60_days_amount)
                    : undefined
                }
              />
            </div>
          </section>

          {/* Financial Strengths & Risks */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CheckCircle2
                    className="h-4 w-4 text-emerald-700"
                    aria-hidden="true"
                  />
                  <span>Financial Strengths</span>
                </CardTitle>
                <CardDescription>
                  Positive underwriting indicators grounded in authorized disclosures
                </CardDescription>
              </CardHeader>
              <CardContent>
                {data.positive_factors.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No authorized positive indicators available under current permissions.
                  </p>
                ) : (
                  <ul className="space-y-2 text-xs text-slate-700 leading-5">
                    {data.positive_factors.map((factor) => (
                      <li key={factor} className="flex items-start gap-2">
                        <span
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600"
                          aria-hidden="true"
                        />
                        <span>{factor}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ShieldAlert
                    className="h-4 w-4 text-red-700"
                    aria-hidden="true"
                  />
                  <span>Financial Risks &amp; Disclosure Gaps</span>
                </CardTitle>
                <CardDescription>
                  Credit risks and unshared data flags identified by the backend
                </CardDescription>
              </CardHeader>
              <CardContent>
                {data.risk_factors.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No risk factors returned for the authorized scope.
                  </p>
                ) : (
                  <ul className="space-y-2 text-xs text-slate-700 leading-5">
                    {data.risk_factors.map((risk) => (
                      <li key={risk} className="flex items-start gap-2">
                        <span
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-600"
                          aria-hidden="true"
                        />
                        <span>{risk}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Conditions & Required Documents */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ClipboardCheck
                    className="h-4 w-4 text-blue-900"
                    aria-hidden="true"
                  />
                  <span>Required Approval Conditions</span>
                </CardTitle>
                <CardDescription>
                  Backend-specified covenants and pre-disbursement conditions
                </CardDescription>
              </CardHeader>
              <CardContent>
                {data.conditions.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No conditional covenants returned.
                  </p>
                ) : (
                  <ul className="space-y-2 text-xs text-slate-700 leading-5">
                    {data.conditions.map((cond) => (
                      <li
                        key={cond}
                        className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                      >
                        {cond}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader action={<RequestAccessLink label={t('lenderCredit.requestInfo')} />}>
                <CardTitle className="flex items-center gap-2">
                  <FileCheck2
                    className="h-4 w-4 text-blue-900"
                    aria-hidden="true"
                  />
                  <span>Additional Information &amp; Documents Required</span>
                </CardTitle>
                <CardDescription>
                  Outstanding verification items and restricted disclosure requests
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.required_documents.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No additional documents listed.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs text-slate-700 leading-5">
                    {data.required_documents.map((doc) => (
                      <li key={doc}>• {doc}</li>
                    ))}
                  </ul>
                )}

                {data.missing_information &&
                  data.missing_information.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Restricted / Missing Disclosures
                      </p>
                      {data.missing_information.map((msg) => (
                        <p
                          key={msg}
                          className="flex items-start gap-1.5 text-xs text-amber-900"
                        >
                          <Lock
                            className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-700"
                            aria-hidden="true"
                          />
                          <span>{msg}</span>
                        </p>
                      ))}
                    </div>
                  )}
              </CardContent>
            </Card>
          </div>

          {/* Calculation Assumptions & Expandable Source References */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            <Card>
              <CardHeader>
                <CardTitle>{t('lenderCredit.assumptionsTitle')}</CardTitle>
                <CardDescription>
                  Underwriting basis and model scope disclosures
                </CardDescription>
              </CardHeader>
              <CardContent>
                {data.assumptions.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No explicit assumptions returned.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs text-slate-600 leading-5">
                    {data.assumptions.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Info
                          className="h-3.5 w-3.5 shrink-0 mt-0.5 text-slate-400"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500">
                  Final credit sanction rests with the lender; automated
                  assessment outputs are decision-support only.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader
                action={
                  <button
                    type="button"
                    onClick={() => setSourcesExpanded((prev) => !prev)}
                    aria-expanded={sourcesExpanded}
                    aria-controls="assessment-source-references"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <span>
                      {sourcesExpanded ? 'Hide Sources' : `Show Sources (${data.sources.length})`}
                    </span>
                    {sourcesExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                }
              >
                <CardTitle>{t('lenderCredit.sourcesTitle')}</CardTitle>
                <CardDescription>
                  Only disclosures permitted by the owner are cited here
                </CardDescription>
              </CardHeader>

              {sourcesExpanded && (
                <CardContent id="assessment-source-references">
                  {data.sources.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No authorized source references available.
                    </p>
                  ) : (
                    <ul className="space-y-1.5 text-xs text-slate-700">
                      {data.sources.map((src) => (
                        <li
                          key={src}
                          className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                        >
                          {src}
                        </li>
                      ))}
                    </ul>
                  )}
                  {data.restricted_fields && data.restricted_fields.length > 0 && (
                    <p className="mt-2.5 text-[11px] text-slate-500">
                      Restricted disclosures ({data.restricted_fields.join(', ')})
                      are excluded from source citations.
                    </p>
                  )}
                </CardContent>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
