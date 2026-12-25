import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DemoDataNotice } from '../../components/financial/DemoDataNotice';
import { ExistingDebtSummary } from '../../components/financial/ExistingDebtSummary';
import { LoanScenarioWorkbench } from '../../components/financial/LoanScenarioWorkbench';
import { Button, PageHeader } from '../../components/ui';
import { PORTAL_PROFILES, PROJECT_CONTEXT } from '../../config/routes';
import { useSectionQuery } from '../../hooks/useSectionQuery';
import { getExistingLoans } from '../../services/financialApi';
import type { ResponseMetadata } from '../../types/api';
import { formatReportingRange } from '../../utils/format';

export function OwnerLoanAffordabilityPage() {
  const { t } = useTranslation();
  const [assessmentMetadata, setAssessmentMetadata] =
    useState<ResponseMetadata | null>(null);

  useEffect(() => {
    document.title = `Loan Affordability · Owner Portal | ${PROJECT_CONTEXT.platformName}`;
  }, []);

  const fetchExistingLoans = useCallback(
    (signal: AbortSignal) => getExistingLoans(undefined, signal, 'owner'),
    [],
  );
  const existingLoans = useSectionQuery(fetchExistingLoans);

  const activeMetadata = assessmentMetadata ?? existingLoans.metadata;
  const reportingRange = activeMetadata
    ? formatReportingRange(activeMetadata.period_start, activeMetadata.period_end)
    : PROJECT_CONTEXT.reportingPeriod;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.ownerLoanAffordability.title')}
        description={t('pages.ownerLoanAffordability.subtitle')}
        contextLabel={`${t('common.ownerPortal')} · ${PORTAL_PROFILES.owner.userName}`}
        contextTone="owner"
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
              {t('common.refresh')}
            </Button>
          </>
        }
      />

      <ExistingDebtSummary query={existingLoans} role="owner" />

      <LoanScenarioWorkbench
        role="owner"
        onMetadataReceived={setAssessmentMetadata}
      />
    </div>
  );
}
