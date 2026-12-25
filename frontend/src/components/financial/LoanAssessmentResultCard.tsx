import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { UserRole } from '../../config/routes';
import type {
  LoanAffordabilityAssessment,
  LoanAssessmentData,
} from '../../types/financial';
import { formatIndianCurrency } from '../../utils/format';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CurrencyDisplay,
  type BadgeTone,
} from '../ui';

const ASSESSMENT_META: Record<
  LoanAffordabilityAssessment,
  { label: string; tone: BadgeTone }
> = {
  comfortable: { label: 'Comfortable Serviceability', tone: 'success' },
  manageable_with_tight_liquidity: {
    label: 'Manageable · Tight Liquidity',
    tone: 'warning',
  },
  strained: { label: 'Strained Affordability', tone: 'danger' },
};

export interface LoanAssessmentResultCardProps {
  result: LoanAssessmentData;
  isStale: boolean;
  role?: UserRole;
}

export function LoanAssessmentResultCard({
  result,
  isStale,
  role = 'owner',
}: LoanAssessmentResultCardProps) {
  const { t } = useTranslation();
  const assessmentLabelMap: Record<LoanAffordabilityAssessment, string> = {
    comfortable: t('loanResult.comfortable'),
    manageable_with_tight_liquidity: t('loanResult.manageable'),
    strained: t('loanResult.strained'),
  };
  const assessmentMeta = ASSESSMENT_META[result.assessment] ?? {
    label: result.assessment,
    tone: 'neutral' as BadgeTone,
  };
  const assessmentLabel =
    assessmentLabelMap[result.assessment] ?? assessmentMeta.label;

  const isLender = role === 'lender';
  const existingVal = result.existing_monthly_debt_service ?? 0;
  const proposedVal = result.new_monthly_emi ?? 0;
  const combinedVal = result.combined_monthly_debt_service ?? 0;
  const availableVal = result.estimated_monthly_cash_available ?? 0;
  const scaleBase = Math.max(availableVal, combinedVal, 1);

  return (
    <Card className="space-y-5">
      <CardHeader action={<Badge tone={assessmentMeta.tone}>{assessmentLabel}</Badge>}>
        <CardTitle>
          {isLender ? t('loanResult.lenderTitle') : t('loanResult.ownerTitle')}
        </CardTitle>
        <CardDescription>{t('loanResult.subtitle')}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        {isStale && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
            <span>
              Scenario inputs changed since this calculation. Do not rely on stale
              figures — submit the form again to recompute backend serviceability.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="text-xs text-slate-600">{t('loanResult.proposedEmi')}</p>
            <p className="mt-1 text-lg font-semibold text-slate-900">
              {result.new_monthly_emi !== null && result.new_monthly_emi !== undefined ? (
                <CurrencyDisplay value={result.new_monthly_emi} />
              ) : (
                <span className="text-sm font-medium text-slate-500">{t('common.unavailable')}</span>
              )}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="text-xs text-slate-600">{t('loanResult.existingService')}</p>
            <p className="mt-1 text-lg font-semibold text-slate-900">
              {result.existing_monthly_debt_service !== null &&
              result.existing_monthly_debt_service !== undefined ? (
                <CurrencyDisplay value={result.existing_monthly_debt_service} />
              ) : (
                <span className="text-sm font-medium text-slate-500">{t('common.unavailable')}</span>
              )}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="text-xs text-slate-600">
              {isLender ? t('loanResult.lenderCombined') : t('loanResult.ownerCombined')}
            </p>
            <p className="mt-1 text-lg font-semibold text-slate-900">
              {result.combined_monthly_debt_service !== null &&
              result.combined_monthly_debt_service !== undefined ? (
                <CurrencyDisplay value={result.combined_monthly_debt_service} />
              ) : (
                <span className="text-sm font-medium text-slate-500">{t('common.unavailable')}</span>
              )}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="text-xs text-slate-600">
              {isLender ? t('loanResult.lenderAvailable') : t('loanResult.ownerAvailable')}
            </p>
            <p className="mt-1 text-lg font-semibold text-slate-900">
              {result.estimated_monthly_cash_available !== null &&
              result.estimated_monthly_cash_available !== undefined ? (
                <CurrencyDisplay value={result.estimated_monthly_cash_available} />
              ) : (
                <span className="text-sm font-medium text-slate-500">{t('common.unavailable')}</span>
              )}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
            <p className="text-xs text-slate-600">
              {isLender ? t('loanResult.lenderRemaining') : t('loanResult.ownerRemaining')}
            </p>
            <p className="mt-1 text-lg font-semibold text-slate-900">
              {result.estimated_cash_after_debt_service !== null &&
              result.estimated_cash_after_debt_service !== undefined ? (
                <CurrencyDisplay
                  value={result.estimated_cash_after_debt_service}
                  className={
                    result.estimated_cash_after_debt_service < 0
                      ? 'text-red-700'
                      : 'text-slate-900'
                  }
                />
              ) : (
                <span className="text-sm font-medium text-slate-500">Unavailable</span>
              )}
            </p>
          </div>

          <div
            className={
              isLender
                ? 'rounded-lg border border-blue-200 bg-blue-50/60 p-3.5'
                : 'rounded-lg border border-teal-200 bg-teal-50/60 p-3.5'
            }
          >
            <p
              className={
                isLender
                  ? 'text-xs font-medium text-blue-900'
                  : 'text-xs font-medium text-teal-900'
              }
            >
              {t('loanResult.dscr')}
            </p>
            <p
              className={
                isLender
                  ? 'mt-1 text-lg font-semibold text-blue-950 tabular-nums'
                  : 'mt-1 text-lg font-semibold text-teal-950 tabular-nums'
              }
            >
              {result.estimated_dscr !== null && result.estimated_dscr !== undefined
                ? `${result.estimated_dscr.toFixed(2)}x`
                : 'Unavailable'}
            </p>
            <p
              className={
                isLender
                  ? 'mt-0.5 text-[11px] text-blue-800'
                  : 'mt-0.5 text-[11px] text-teal-800'
              }
            >
              Net after debt:{' '}
              {result.estimated_cash_after_debt_service !== null &&
              result.estimated_cash_after_debt_service !== undefined
                ? formatIndianCurrency(result.estimated_cash_after_debt_service, {
                    compact: true,
                  })
                : 'Unavailable'}
            </p>
          </div>
        </div>

        {/* Existing vs. Proposed Monthly Debt Obligation Comparison Bar */}
        {result.combined_monthly_debt_service !== null &&
          result.combined_monthly_debt_service !== undefined && (
            <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-800">
                  Existing vs. Proposed Monthly Debt Obligations
                </span>
                <span className="text-slate-500 tabular-nums">
                  Combined {formatIndianCurrency(combinedVal)} / Available{' '}
                  {availableVal > 0 ? formatIndianCurrency(availableVal) : 'Unavailable'}
                </span>
              </div>

              <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden flex">
                <div
                  style={{
                    width: `${Math.min(100, (existingVal / scaleBase) * 100)}%`,
                  }}
                  className="bg-slate-600 h-full"
                  title={`Existing: ${formatIndianCurrency(existingVal)}`}
                />
                <div
                  style={{
                    width: `${Math.min(100, (proposedVal / scaleBase) * 100)}%`,
                  }}
                  className={isLender ? 'bg-blue-800 h-full' : 'bg-teal-600 h-full'}
                  title={`Proposed EMI: ${formatIndianCurrency(proposedVal)}`}
                />
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-slate-600" aria-hidden="true" />
                  Existing Debt Service ({formatIndianCurrency(existingVal)})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={
                      isLender
                        ? 'h-2.5 w-2.5 rounded-sm bg-blue-800'
                        : 'h-2.5 w-2.5 rounded-sm bg-teal-600'
                    }
                    aria-hidden="true"
                  />
                  Proposed Loan EMI ({formatIndianCurrency(proposedVal)})
                </span>
              </div>
            </div>
          )}

        {/* Assessment Reasons */}
        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            {t('loanResult.reasonsHeading')}
          </h3>
          {result.reasons.length === 0 ? (
            <p className="text-xs text-slate-500">
              No detailed reasons returned by the backend.
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs text-slate-700">
              {result.reasons.map((reason) => (
                <li key={reason} className="flex items-start gap-2">
                  <CheckCircle2
                    className={
                      isLender
                        ? 'h-3.5 w-3.5 shrink-0 mt-0.5 text-blue-800'
                        : 'h-3.5 w-3.5 shrink-0 mt-0.5 text-teal-700'
                    }
                    aria-hidden="true"
                  />
                  <span>{reason}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Assumptions, Missing Info & Sources */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
              {t('loanResult.assumptionsHeading')}
            </h3>
            {result.assumptions.length === 0 && result.estimated_dscr !== null ? (
              <p className="text-xs text-slate-500">No explicit assumptions returned.</p>
            ) : (
              <ul className="space-y-1 text-xs text-slate-600">
                {result.assumptions.map((item) => (
                  <li key={item} className="flex items-start gap-1.5">
                    <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-slate-400" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
                {result.estimated_dscr === null && (
                  <li className="text-amber-800">
                    DSCR could not be calculated because operating cash availability was missing.
                  </li>
                )}
              </ul>
            )}
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
              {t('loanResult.sourcesHeading')}
            </h3>
            {result.sources.length === 0 ? (
              <p className="text-xs text-slate-500">No source references returned.</p>
            ) : (
              <ul className="space-y-1 text-xs text-slate-600">
                {result.sources.map((src) => (
                  <li key={src}>• {src}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
