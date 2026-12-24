import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { DemoDataNotice } from '../../components/financial/DemoDataNotice';
import { ExistingDebtSummary } from '../../components/financial/ExistingDebtSummary';
import { LenderReportingFilterBar } from '../../components/financial/LenderReportingFilterBar';
import { LoanScenarioWorkbench } from '../../components/financial/LoanScenarioWorkbench';
import { Button, PageHeader } from '../../components/ui';
import { PORTAL_PROFILES, PROJECT_CONTEXT } from '../../config/routes';
import { useSectionQuery } from '../../hooks/useSectionQuery';
import { getExistingLoans } from '../../services/financialApi';
import type { ReportingQueryParams, ResponseMetadata } from '../../types/api';
import { formatReportingRange } from '../../utils/format';

export function LenderDebtPage() {
  const [appliedFilter, setAppliedFilter] = useState<ReportingQueryParams>({});
  const [assessmentMetadata, setAssessmentMetadata] =
    useState<ResponseMetadata | null>(null);

  useEffect(() => {
    document.title = `Debt & Obligations · Lender Portal | ${PROJECT_CONTEXT.platformName}`;
  }, []);

  const fetchExistingLoans = useCallback(
    (signal: AbortSignal) => getExistingLoans(appliedFilter, signal, 'lender'),
    [appliedFilter],
  );
  const existingLoans = useSectionQuery(fetchExistingLoans, {
    refetchOnPermissionChange: true,
  });

  const activeMetadata = assessmentMetadata ?? existingLoans.metadata;
  const reportingRange = activeMetadata
    ? formatReportingRange(activeMetadata.period_start, activeMetadata.period_end)
    : PROJECT_CONTEXT.reportingPeriod;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Debt Obligations & Serviceability Analysis"
        description="Evaluate existing borrower debt balances, historical repayments, and pro-forma DSCR burden for the requested INR 45,00,000 facility."
        contextLabel={`${PORTAL_PROFILES.lender.label} · ${PORTAL_PROFILES.lender.userName}`}
        contextTone="lender"
        reportingPeriod={reportingRange}
        actions={
          <>
            <DemoDataNotice metadata={activeMetadata} />
            <Button
              variant="outline"
              size="sm"
              onClick={existingLoans.refresh}
              disabled={existingLoans.isLoading}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh Debt Data
            </Button>
          </>
        }
      />

      <LenderReportingFilterBar
        mode="range"
        appliedFilter={appliedFilter}
        onApply={setAppliedFilter}
        disabled={existingLoans.isLoading}
      />

      <ExistingDebtSummary query={existingLoans} role="lender" />

      <LoanScenarioWorkbench
        role="lender"
        onMetadataReceived={setAssessmentMetadata}
      />
    </div>
  );
}
