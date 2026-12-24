import { useEffect, useRef, useState } from 'react';
import { Calculator } from 'lucide-react';
import type { UserRole } from '../../config/routes';
import { assessLoanAffordability } from '../../services/financialApi';
import { subscribeToPermissionUpdates } from '../../services/sharingApi';
import {
  isApiError,
  isRestrictedAccessError,
  type ResponseMetadata,
} from '../../types/api';
import type { LoanAssessmentData } from '../../types/financial';
import { formatIndianCurrency } from '../../utils/format';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Input,
  RestrictedDataCard,
} from '../ui';
import { LoanAssessmentResultCard } from './LoanAssessmentResultCard';
import { RequestAccessLink } from './RequestAccessLink';

interface FormErrors {
  loanAmount?: string;
  interestRate?: string;
  tenureMonths?: string;
}

const DEFAULT_LOAN_AMOUNT = '4500000';
const DEFAULT_INTEREST_RATE = '12';
const DEFAULT_TENURE_MONTHS = '60';

export interface LoanScenarioWorkbenchProps {
  role?: UserRole;
  onMetadataReceived?: (metadata: ResponseMetadata) => void;
}

export function LoanScenarioWorkbench({
  role = 'owner',
  onMetadataReceived,
}: LoanScenarioWorkbenchProps) {
  const [loanAmount, setLoanAmount] = useState(DEFAULT_LOAN_AMOUNT);
  const [interestRate, setInterestRate] = useState(DEFAULT_INTEREST_RATE);
  const [tenureMonths, setTenureMonths] = useState(DEFAULT_TENURE_MONTHS);
  const [formErrors, setFormErrors] = useState<FormErrors>({});

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitRestricted, setSubmitRestricted] = useState<{
    message: string;
    permission?: string;
  } | null>(null);
  const [assessmentResult, setAssessmentResult] =
    useState<LoanAssessmentData | null>(null);
  const [isResultStale, setIsResultStale] = useState(false);

  const [lastRole, setLastRole] = useState<UserRole>(role);
  if (lastRole !== role) {
    setLastRole(role);
    setIsSubmitting(false);
    setAssessmentResult(null);
    setIsResultStale(false);
    setSubmitError(null);
    setSubmitRestricted(null);
  }

  const inFlightControllerRef = useRef<AbortController | null>(null);
  const isLender = role === 'lender';

  useEffect(() => {
    return () => {
      inFlightControllerRef.current?.abort();
      inFlightControllerRef.current = null;
    };
  }, [role]);

  useEffect(() => {
    if (!isLender) return;
    return subscribeToPermissionUpdates(() => {
      inFlightControllerRef.current?.abort();
      inFlightControllerRef.current = null;
      setIsSubmitting(false);
      setAssessmentResult(null);
      setIsResultStale(false);
      setSubmitError(null);
      setSubmitRestricted(null);
    });
  }, [isLender]);

  const markStaleIfNeeded = () => {
    if (assessmentResult) {
      setIsResultStale(true);
    }
  };

  const validateInputs = (): {
    valid: boolean;
    parsed?: {
      loan_amount: number;
      annual_interest_rate: number;
      tenure_months: number;
    };
  } => {
    const nextErrors: FormErrors = {};
    const amountNum = Number(loanAmount);
    const rateNum = Number(interestRate);
    const tenureNum = Number(tenureMonths);

    if (
      !loanAmount.trim() ||
      !Number.isFinite(amountNum) ||
      amountNum <= 0 ||
      amountNum > 1_000_000_000_000
    ) {
      nextErrors.loanAmount =
        'Enter a finite loan amount between 1 and 1,00,000 crore INR.';
    }
    if (
      !interestRate.trim() ||
      !Number.isFinite(rateNum) ||
      rateNum < 0 ||
      rateNum > 100
    ) {
      nextErrors.interestRate =
        'Enter an annual interest rate between 0% and 100%.';
    }
    if (
      !tenureMonths.trim() ||
      !Number.isFinite(tenureNum) ||
      !Number.isInteger(tenureNum) ||
      tenureNum < 1 ||
      tenureNum > 360
    ) {
      nextErrors.tenureMonths =
        'Enter a whole tenure between 1 and 360 months.';
    }

    setFormErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return { valid: false };
    }

    return {
      valid: true,
      parsed: {
        loan_amount: amountNum,
        annual_interest_rate: rateNum,
        tenure_months: tenureNum,
      },
    };
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;

    const validation = validateInputs();
    if (!validation.valid || !validation.parsed) {
      return;
    }

    inFlightControllerRef.current?.abort();
    const controller = new AbortController();
    inFlightControllerRef.current = controller;

    setIsSubmitting(true);
    setSubmitError(null);
    setSubmitRestricted(null);

    try {
      const response = await assessLoanAffordability(
        validation.parsed,
        controller.signal,
        role,
      );
      if (controller.signal.aborted) return;
      setAssessmentResult(response.data);
      setIsResultStale(false);
      onMetadataReceived?.(response.metadata);
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError')
      ) {
        return;
      }
      if (isRestrictedAccessError(err)) {
        setAssessmentResult(null);
        setSubmitRestricted({
          message: err.message,
          permission: err.requiredPermission,
        });
      } else {
        setSubmitError(
          isApiError(err)
            ? err.message
            : 'Unable to calculate loan affordability right now.',
        );
      }
    } finally {
      if (inFlightControllerRef.current === controller) {
        inFlightControllerRef.current = null;
      }
      setIsSubmitting(false);
    }
  };

  const parsedHintAmount = Number(loanAmount);
  const formattedHintAmount =
    Number.isFinite(parsedHintAmount) && parsedHintAmount > 0
      ? formatIndianCurrency(parsedHintAmount)
      : 'Enter positive amount';

  return (
    <section
      aria-label="Proposed loan scenario modeling"
      className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
    >
      <Card className="lg:col-span-5">
        <CardHeader
          action={
            <Badge tone={isLender ? 'lender' : 'owner'}>
              {isLender ? 'Underwriting Scenario' : 'Proposed Machine Loan'}
            </Badge>
          }
        >
          <CardTitle>
            {isLender
              ? 'Stress-Test Proposed Facility'
              : 'Evaluate New Term Loan'}
          </CardTitle>
          <CardDescription>
            Submit proposed facility terms to compute authoritative EMI, DSCR,
            and repayment burden via the backend.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <Input
              type="number"
              min={1}
              step={1000}
              label="Proposed Loan Amount (INR)"
              value={loanAmount}
              error={formErrors.loanAmount}
              hint={`Default: INR 45,00,000 for moulding machine (${formattedHintAmount})`}
              onChange={(event) => {
                setLoanAmount(event.target.value);
                setFormErrors((prev) => ({ ...prev, loanAmount: undefined }));
                markStaleIfNeeded();
              }}
            />

            <Input
              type="number"
              min={0}
              max={100}
              step={0.1}
              label="Annual Interest Rate (% p.a.)"
              value={interestRate}
              error={formErrors.interestRate}
              hint="Illustrative assumption: 12% p.a. (subject to credit pricing)"
              onChange={(event) => {
                setInterestRate(event.target.value);
                setFormErrors((prev) => ({ ...prev, interestRate: undefined }));
                markStaleIfNeeded();
              }}
            />

            <Input
              type="number"
              min={1}
              max={360}
              step={1}
              label="Repayment Tenure (Months)"
              value={tenureMonths}
              error={formErrors.tenureMonths}
              hint="Illustrative assumption: 60 months (5 years)"
              onChange={(event) => {
                setTenureMonths(event.target.value);
                setFormErrors((prev) => ({ ...prev, tenureMonths: undefined }));
                markStaleIfNeeded();
              }}
            />

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
              12% p.a. and 60 months are pre-filled as illustrative assumptions
              only. All EMI, DSCR, and serviceability outputs come directly from{' '}
              <code>POST /api/loan-assessment</code>.
            </div>

            <Button
              type="submit"
              fullWidth
              isLoading={isSubmitting}
              disabled={isSubmitting}
              leftIcon={<Calculator className="h-4 w-4" />}
            >
              {isSubmitting
                ? 'Calculating Serviceability...'
                : isLender
                  ? 'Run Debt Service Assessment'
                  : 'Calculate Affordability'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="lg:col-span-7 space-y-4">
        {submitRestricted ? (
          <RestrictedDataCard
            title="Loan Serviceability Assessment Restricted"
            description={submitRestricted.message}
            action={
              isLender ? (
                <RequestAccessLink
                  category={submitRestricted.permission ?? 'cash_flow_summary'}
                />
              ) : undefined
            }
          />
        ) : submitError ? (
          <ErrorState
            title="Loan assessment failed"
            message={submitError}
          />
        ) : null}

        {assessmentResult ? (
          <LoanAssessmentResultCard
            result={assessmentResult}
            isStale={isResultStale}
            role={role}
          />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>
                {isLender
                  ? 'Pro-Forma Debt Serviceability Output'
                  : 'Backend Assessment Output'}
              </CardTitle>
              <CardDescription>
                No scenario submitted yet for the current view
              </CardDescription>
            </CardHeader>
            <CardContent>
              <EmptyState
                icon={<Calculator className="h-5 w-5" aria-hidden="true" />}
                title={
                  isLender
                    ? 'Ready to model proposed facility obligations'
                    : 'Ready to evaluate loan affordability'
                }
                description="Review the proposed loan amount (INR 45,00,000) and illustrative assumptions (12% p.a., 60 months), then submit to fetch backend EMI, combined repayment burden, and DSCR."
              />
            </CardContent>
          </Card>
        )}
      </div>
    </section>
  );
}
