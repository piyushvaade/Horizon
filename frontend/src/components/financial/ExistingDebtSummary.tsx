import { Landmark } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { UserRole } from '../../config/routes';
import type { SectionQueryState } from '../../hooks/useSectionQuery';
import type { ExistingLoanFacility, ExistingLoansData } from '../../types/financial';
import { formatIndianCurrency } from '../../utils/format';
import {
  Badge,
  CurrencyDisplay,
  DataTable,
  ErrorState,
  MetricCard,
  RestrictedDataCard,
  type DataTableColumn,
} from '../ui';
import { RequestAccessLink } from './RequestAccessLink';

export interface ExistingDebtSummaryProps {
  query: SectionQueryState<ExistingLoansData>;
  role?: UserRole;
}

export function ExistingDebtSummary({
  query,
  role = 'owner',
}: ExistingDebtSummaryProps) {
  const { t } = useTranslation();
  const isLender = role === 'lender';

  const facilityColumns: DataTableColumn<ExistingLoanFacility>[] = [
    {
      key: 'lender_name',
      header: 'Lender & Facility',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.lender_name}</p>
          <p className="text-[11px] text-slate-500">{row.facility_type}</p>
        </div>
      ),
    },
    {
      key: 'opening_balance',
      header: 'Opening Balance',
      align: 'right',
      render: (row) => <CurrencyDisplay value={row.opening_balance} />,
    },
    {
      key: 'remaining_balance',
      header: 'Remaining Balance',
      align: 'right',
      render: (row) => (
        <CurrencyDisplay
          value={row.remaining_balance}
          className="font-semibold text-slate-900"
        />
      ),
    },
    {
      key: 'monthly_emi',
      header: 'Monthly EMI',
      align: 'right',
      render: (row) => <CurrencyDisplay value={row.monthly_emi} />,
    },
    {
      key: 'interest_rate_percent',
      header: 'Rate %',
      align: 'right',
      render: (row) => (
        <span className="tabular-nums text-slate-700">
          {row.interest_rate_percent.toFixed(2)}%
        </span>
      ),
    },
  ];

  return (
    <section aria-label="Existing debt service summary" className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">
          {isLender ? t('debt.lenderTitle') : t('debt.ownerTitle')}
        </h2>
        <Badge tone="neutral">{t('debt.priorBadge')}</Badge>
      </div>

      {query.isRestricted ? (
        <RestrictedDataCard
          title={t('debt.restrictedTitle')}
          description={
            query.errorMessage ??
            'The owner has not shared existing loan obligation details.'
          }
          action={
            isLender ? (
              <RequestAccessLink
                category={query.requiredPermission ?? 'existing_debt'}
              />
            ) : undefined
          }
        />
      ) : query.isError ? (
        <ErrorState
          title={t('debt.errorTitle')}
          message={
            query.errorMessage ??
            'Existing loan balances could not be retrieved.'
          }
          onRetry={query.refresh}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
            <MetricCard
              label={t('debt.openingBalance')}
              value={query.data?.opening_loan_balance}
              isCurrency
              compactCurrency
              isLoading={query.isLoading}
              icon={<Landmark className="h-4 w-4" />}
              helperText={
                query.data
                  ? formatIndianCurrency(query.data.opening_loan_balance)
                  : undefined
              }
            />
            <MetricCard
              label={t('debt.principalRepaid')}
              value={query.data?.principal_repaid}
              isCurrency
              compactCurrency
              isLoading={query.isLoading}
              helperText={
                query.data
                  ? formatIndianCurrency(query.data.principal_repaid)
                  : undefined
              }
            />
            <MetricCard
              label={t('debt.interestPaid')}
              value={query.data?.interest_paid}
              isCurrency
              compactCurrency
              isLoading={query.isLoading}
              helperText={
                query.data
                  ? formatIndianCurrency(query.data.interest_paid)
                  : undefined
              }
            />
            <MetricCard
              label={t('debt.remainingBalance')}
              value={query.data?.remaining_loan_balance}
              isCurrency
              compactCurrency
              isLoading={query.isLoading}
              helperText={
                query.data
                  ? formatIndianCurrency(query.data.remaining_loan_balance)
                  : undefined
              }
            />
            <MetricCard
              label={t('debt.monthlyService')}
              value={query.data?.average_monthly_debt_service}
              isCurrency
              isLoading={query.isLoading}
              helperText={t('debt.monthlyHelper')}
            />
          </div>

          {query.data?.facilities && query.data.facilities.length > 0 && (
            <DataTable
              caption="Existing credit facilities"
              columns={facilityColumns}
              data={query.data.facilities}
              getRowKey={(row) => row.facility_id}
            />
          )}
        </>
      )}
    </section>
  );
}
