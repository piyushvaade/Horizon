import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CollectionPriorityBadge } from '../../components/financial/CollectionPriorityBadge';
import { DemoDataNotice } from '../../components/financial/DemoDataNotice';
import {
  Badge,
  Button,
  Card,
  CurrencyDisplay,
  DataTable,
  EmptyState,
  ErrorState,
  Input,
  MetricCard,
  PageHeader,
  RestrictedDataCard,
  Select,
  type DataTableColumn,
  type SortDirection,
} from '../../components/ui';
import { PORTAL_PROFILES, PROJECT_CONTEXT } from '../../config/routes';
import { useSectionQuery } from '../../hooks/useSectionQuery';
import { getReceivables } from '../../services/financialApi';
import type { ReportingQueryParams } from '../../types/api';
import type {
  CollectionPriority,
  CustomerInvoiceItem,
  ReceivableCustomer,
} from '../../types/financial';
import {
  formatDisplayDate,
  formatIndianCurrency,
  formatReportingRange,
} from '../../utils/format';

type SortField =
  | 'customer_name'
  | 'total_invoiced'
  | 'total_received'
  | 'outstanding'
  | 'oldest_unpaid_days'
  | 'average_payment_days'
  | 'unpaid_invoice_count'
  | 'collection_priority';

const PRIORITY_RANK: Record<CollectionPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

function renderInvoiceTermsAndAge(invoice: CustomerInvoiceItem) {
  const hasDueDate = Boolean(invoice.due_date && invoice.due_date.trim() !== '');

  if (!hasDueDate) {
    return (
      <div className="space-y-0.5">
        <span className="text-xs text-slate-600">Credit terms unavailable</span>
        <p className="text-[11px] text-slate-500">
          Status: {invoice.status === 'partial' ? 'Partially paid' : 'Unpaid'}
        </p>
      </div>
    );
  }

  if (invoice.days_overdue > 0) {
    return (
      <div className="space-y-0.5">
        <span className="text-xs font-medium text-red-700 tabular-nums">
          {invoice.days_overdue} days past due
        </span>
        <p className="text-[11px] text-slate-500">
          Due {formatDisplayDate(invoice.due_date)}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-0.5">
      <span className="text-xs text-slate-700">Within credit terms</span>
      <p className="text-[11px] text-slate-500">
        Due {formatDisplayDate(invoice.due_date)}
      </p>
    </div>
  );
}

export function OwnerReceivablesPage() {
  const { t } = useTranslation();
  const [draftAsOf, setDraftAsOf] = useState<string>('');
  const [appliedFilter, setAppliedFilter] = useState<ReportingQueryParams>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | CollectionPriority>('all');
  const [sortKey, setSortKey] = useState<SortField | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [expandedCustomerIds, setExpandedCustomerIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    document.title = `Receivables & Ageing · Owner Portal | ${PROJECT_CONTEXT.platformName}`;
  }, []);

  const fetchReceivables = useCallback(
    (signal: AbortSignal) => getReceivables(appliedFilter, signal),
    [appliedFilter],
  );

  const receivables = useSectionQuery(fetchReceivables);

  const reportingRange = receivables.metadata
    ? formatReportingRange(
        receivables.metadata.period_start,
        receivables.metadata.period_end,
      )
    : PROJECT_CONTEXT.reportingPeriod;

  const handleDateChange = (nextValue: string) => {
    setDraftAsOf(nextValue);
    if (nextValue === '' || /^\d{4}-\d{2}-\d{2}$/.test(nextValue)) {
      setAppliedFilter(nextValue ? { as_of: nextValue } : {});
    }
  };

  const handleResetDateFilter = () => {
    setDraftAsOf('');
    setAppliedFilter({});
  };

  const handleToggleSort = (columnKey: string) => {
    const nextKey = columnKey as SortField;
    if (sortKey === nextKey) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(nextKey);
      setSortDirection(nextKey === 'customer_name' ? 'asc' : 'desc');
    }
  };

  const handleToggleExpand = (customerId: string) => {
    setExpandedCustomerIds((prev) => ({
      ...prev,
      [customerId]: !prev[customerId],
    }));
  };

  const customers = useMemo(
    () => receivables.data?.customers ?? [],
    [receivables.data],
  );

  const filteredAndSortedCustomers = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase();

    const filtered = customers.filter((customer) => {
      if (
        priorityFilter !== 'all' &&
        customer.collection_priority !== priorityFilter
      ) {
        return false;
      }
      if (!normalizedSearch) return true;
      return (
        customer.customer_name.toLowerCase().includes(normalizedSearch) ||
        customer.priority_reason.toLowerCase().includes(normalizedSearch)
      );
    });

    if (!sortKey) {
      return filtered;
    }

    const factor = sortDirection === 'asc' ? 1 : -1;
    const compareNullableNumber = (
      aVal: number | null | undefined,
      bVal: number | null | undefined,
    ): number => {
      const aMissing = aVal === null || aVal === undefined || Number.isNaN(aVal);
      const bMissing = bVal === null || bVal === undefined || Number.isNaN(bVal);
      if (aMissing && bMissing) return 0;
      if (aMissing) return 1;
      if (bMissing) return -1;
      return (aVal - bVal) * factor;
    };

    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case 'customer_name':
          return a.customer_name.localeCompare(b.customer_name) * factor;
        case 'total_invoiced':
          return compareNullableNumber(a.total_invoiced, b.total_invoiced);
        case 'total_received':
          return compareNullableNumber(a.total_received, b.total_received);
        case 'outstanding':
          return compareNullableNumber(a.outstanding, b.outstanding);
        case 'oldest_unpaid_days':
          return compareNullableNumber(a.oldest_unpaid_days, b.oldest_unpaid_days);
        case 'average_payment_days':
          return compareNullableNumber(
            a.average_payment_days,
            b.average_payment_days,
          );
        case 'unpaid_invoice_count':
          return compareNullableNumber(a.unpaid_invoice_count, b.unpaid_invoice_count);
        case 'collection_priority':
          return (
            (PRIORITY_RANK[a.collection_priority] -
              PRIORITY_RANK[b.collection_priority]) *
            factor
          );
      }
    });
  }, [customers, priorityFilter, searchQuery, sortDirection, sortKey]);

  const highPriorityCount = useMemo(
    () => customers.filter((c) => c.collection_priority === 'high').length,
    [customers],
  );

  const hasInvoices = useMemo(
    () => customers.some((c) => (c.invoices?.length ?? 0) > 0),
    [customers],
  );
  const hasTotalInvoiced = useMemo(
    () =>
      customers.some(
        (c) => c.total_invoiced !== null && c.total_invoiced !== undefined,
      ),
    [customers],
  );
  const hasTotalReceived = useMemo(
    () =>
      customers.some(
        (c) => c.total_received !== null && c.total_received !== undefined,
      ),
    [customers],
  );
  const hasUnpaidCount = useMemo(
    () =>
      customers.some(
        (c) =>
          c.unpaid_invoice_count !== null &&
          c.unpaid_invoice_count !== undefined,
      ),
    [customers],
  );
  const hasAvgPaymentDays = useMemo(
    () =>
      customers.some(
        (c) =>
          c.average_payment_days !== null &&
          c.average_payment_days !== undefined,
      ),
    [customers],
  );

  const columns: DataTableColumn<ReceivableCustomer>[] = [
    ...(hasInvoices
      ? [
          {
            key: 'expand',
            header: t('receivables.colInvoices'),
            width: '56px',
            render: (row: ReceivableCustomer) => {
              const isExpanded = Boolean(expandedCustomerIds[row.customer_id]);
              return (
                <button
                  type="button"
                  onClick={() => handleToggleExpand(row.customer_id)}
                  aria-expanded={isExpanded}
                  aria-label={`${isExpanded ? 'Collapse' : 'Expand'} invoice details for ${row.customer_name}`}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                >
                  {isExpanded ? (
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              );
            },
          } satisfies DataTableColumn<ReceivableCustomer>,
        ]
      : []),
    {
      key: 'customer_name',
      header: t('receivables.colCustomer'),
      sortable: true,
      render: (row) => (
        <div className="min-w-[160px]">
          <p className="font-medium text-slate-900">{row.customer_name}</p>
          <p className="text-[11px] text-slate-500">{row.customer_id}</p>
        </div>
      ),
    },
    ...(hasTotalInvoiced
      ? [
          {
            key: 'total_invoiced',
            header: t('receivables.colTotalInvoiced'),
            align: 'right' as const,
            sortable: true,
            render: (row: ReceivableCustomer) => (
              <CurrencyDisplay
                value={row.total_invoiced}
                className="text-slate-700"
              />
            ),
          } satisfies DataTableColumn<ReceivableCustomer>,
        ]
      : []),
    ...(hasTotalReceived
      ? [
          {
            key: 'total_received',
            header: t('receivables.colCashReceived'),
            align: 'right' as const,
            sortable: true,
            render: (row: ReceivableCustomer) => (
              <CurrencyDisplay
                value={row.total_received}
                className="text-slate-700"
              />
            ),
          } satisfies DataTableColumn<ReceivableCustomer>,
        ]
      : []),
    {
      key: 'outstanding',
      header: t('receivables.colOutstanding'),
      align: 'right',
      sortable: true,
      render: (row) => (
        <CurrencyDisplay
          value={row.outstanding}
          className="font-semibold text-slate-900"
        />
      ),
    },
    {
      key: 'oldest_unpaid_days',
      header: t('receivables.colOldestAge'),
      align: 'right',
      sortable: true,
      render: (row) => (
        <span className="tabular-nums whitespace-nowrap text-slate-700">
          {row.oldest_unpaid_days !== null && row.oldest_unpaid_days !== undefined
            ? `${row.oldest_unpaid_days} days`
            : 'Unavailable'}
        </span>
      ),
    },
    ...(hasAvgPaymentDays
      ? [
          {
            key: 'average_payment_days',
            header: t('receivables.colAvgDays'),
            align: 'right' as const,
            sortable: true,
            render: (row: ReceivableCustomer) => (
              <span className="tabular-nums whitespace-nowrap text-slate-700">
                {row.average_payment_days !== null &&
                row.average_payment_days !== undefined
                  ? `${row.average_payment_days} days`
                  : 'Unavailable'}
              </span>
            ),
          } satisfies DataTableColumn<ReceivableCustomer>,
        ]
      : []),
    ...(hasUnpaidCount
      ? [
          {
            key: 'unpaid_invoice_count',
            header: t('receivables.colUnpaidCount'),
            align: 'right' as const,
            sortable: true,
            render: (row: ReceivableCustomer) => (
              <span className="tabular-nums text-slate-700">
                {row.unpaid_invoice_count ?? 'Unavailable'}
              </span>
            ),
          } satisfies DataTableColumn<ReceivableCustomer>,
        ]
      : []),
    {
      key: 'collection_priority',
      header: t('receivables.colPriority'),
      sortable: true,
      render: (row) => (
        <CollectionPriorityBadge priority={row.collection_priority} />
      ),
    },
    {
      key: 'priority_reason',
      header: t('receivables.colReason'),
      render: (row) => (
        <p className="text-xs text-slate-600 max-w-xs leading-relaxed">
          {row.priority_reason || 'Unavailable'}
        </p>
      ),
    },
  ];

  const renderExpandedInvoices = (customer: ReceivableCustomer) => {
    if (!customer.invoices || customer.invoices.length === 0) {
      return (
        <p className="text-xs text-slate-500 py-2">
          No itemized invoice details are available from the backend for{' '}
          {customer.customer_name}.
        </p>
      );
    }

    return (
      <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3.5 py-2">
          <span className="text-xs font-semibold text-slate-800">
            Unpaid &amp; Partially Paid Invoices — {customer.customer_name}
          </span>
          <Badge tone="neutral">
            {customer.invoices.length} invoice
            {customer.invoices.length === 1 ? '' : 's'}
          </Badge>
        </div>
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-100 text-slate-500">
              <th scope="col" className="px-3.5 py-2 text-left font-medium">
                Invoice #
              </th>
              <th scope="col" className="px-3.5 py-2 text-left font-medium">
                Invoice Date
              </th>
              <th scope="col" className="px-3.5 py-2 text-right font-medium">
                Invoiced
              </th>
              <th scope="col" className="px-3.5 py-2 text-right font-medium">
                Cash Received
              </th>
              <th scope="col" className="px-3.5 py-2 text-right font-medium">
                Outstanding
              </th>
              <th scope="col" className="px-3.5 py-2 text-left font-medium">
                Terms &amp; Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {customer.invoices.map((inv) => (
              <tr key={inv.invoice_number}>
                <td className="px-3.5 py-2 font-medium text-slate-900 whitespace-nowrap">
                  {inv.invoice_number}
                </td>
                <td className="px-3.5 py-2 text-slate-600 whitespace-nowrap">
                  {formatDisplayDate(inv.invoice_date)}
                </td>
                <td className="px-3.5 py-2 text-right text-slate-700">
                  <CurrencyDisplay value={inv.amount} />
                </td>
                <td className="px-3.5 py-2 text-right text-slate-700">
                  <CurrencyDisplay value={inv.paid_amount} />
                </td>
                <td className="px-3.5 py-2 text-right font-semibold text-slate-900">
                  <CurrencyDisplay value={inv.outstanding_amount} />
                </td>
                <td className="px-3.5 py-2 whitespace-nowrap">
                  {renderInvoiceTermsAndAge(inv)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.ownerReceivables.title')}
        description={t('pages.ownerReceivables.subtitle')}
        contextLabel={`${t('common.ownerPortal')} · ${PORTAL_PROFILES.owner.userName}`}
        contextTone="owner"
        reportingPeriod={reportingRange}
        actions={
          <>
            <DemoDataNotice metadata={receivables.metadata} />
            <Button
              variant="outline"
              size="sm"
              onClick={receivables.refresh}
              disabled={receivables.isLoading}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
          </>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          label={t('receivables.totalOutstanding')}
          value={receivables.data?.total_receivables}
          isCurrency
          compactCurrency
          isLoading={receivables.isLoading}
          isRestricted={receivables.isRestricted}
          helperText={
            receivables.data
              ? formatIndianCurrency(receivables.data.total_receivables)
              : undefined
          }
          tooltipText="Total unpaid customer balances across all open invoices. Distinct from invoiced revenue."
        />
        <MetricCard
          label={t('receivables.openCustomers')}
          value={receivables.data ? customers.length : null}
          isLoading={receivables.isLoading}
          isRestricted={receivables.isRestricted}
          helperText="Accounts tracked in Tally"
        />
        <MetricCard
          label={t('receivables.highPriority')}
          value={receivables.data ? highPriorityCount : null}
          isLoading={receivables.isLoading}
          isRestricted={receivables.isRestricted}
          statusLabel={highPriorityCount > 0 ? t('receivables.actionNeeded') : undefined}
          statusTone={highPriorityCount > 0 ? 'danger' : 'neutral'}
          helperText="Ranked by backend policy"
        />
      </div>

      {/* Filters Bar: Reporting Date (server trigger) + Client Search/Priority */}
      <Card padding="sm">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
            <Input
              label={t('receivables.searchLabel')}
              placeholder={t('receivables.searchPlaceholder')}
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              leftAddon={<Search className="h-4 w-4" />}
            />
            <Select
              label={t('receivables.priorityLabel')}
              value={priorityFilter}
              onChange={(event) =>
                setPriorityFilter(
                  event.target.value as 'all' | CollectionPriority,
                )
              }
              options={[
                { value: 'all', label: 'All Priorities' },
                { value: 'high', label: 'High Priority' },
                { value: 'medium', label: 'Medium Priority' },
                { value: 'low', label: 'Low Priority' },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <div className="w-44">
              <Input
                type="date"
                label={t('receivables.asOfLabel')}
                value={draftAsOf}
                onChange={(event) => handleDateChange(event.target.value)}
              />
            </div>
            {appliedFilter.as_of && (
              <Button
                type="button"
                size="md"
                variant="outline"
                onClick={handleResetDateFilter}
              >
                Reset Date
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Main Content States */}
      {receivables.isRestricted ? (
        <RestrictedDataCard
          title="Receivables Data Restricted"
          description={
            receivables.errorMessage ??
            'You do not have permission to view receivables records.'
          }
        />
      ) : receivables.isError ? (
        <ErrorState
          title="Unable to load receivables"
          message={
            receivables.errorMessage ??
            'Failed to retrieve customer receivables from the backend.'
          }
          onRetry={receivables.refresh}
        />
      ) : !receivables.isLoading &&
        customers.length > 0 &&
        filteredAndSortedCustomers.length === 0 ? (
        <EmptyState
          title="No matching customers"
          description="No customer receivables match your current search or priority filter."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery('');
                setPriorityFilter('all');
              }}
            >
              Clear search &amp; filter
            </Button>
          }
        />
      ) : (
        <DataTable
          caption="Customer receivables and backend collection priorities"
          columns={columns}
          data={filteredAndSortedCustomers}
          getRowKey={(row) => row.customer_id}
          isLoading={receivables.isLoading}
          emptyTitle="No customer receivables found"
          emptyDescription="No open customer receivables were returned for the selected reporting date."
          sortKey={sortKey}
          sortDirection={sortDirection}
          onSort={handleToggleSort}
          isRowExpanded={(row) => Boolean(expandedCustomerIds[row.customer_id])}
          renderExpandedRow={renderExpandedInvoices}
        />
      )}
    </div>
  );
}
