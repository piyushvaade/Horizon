import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from '../components/ui';
import { ROUTES } from '../config/routes';

export function NotFoundPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <Card padding="lg" className="max-w-md w-full text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          404 · Route Not Found
        </p>
        <h1 className="mt-2 text-xl font-semibold text-slate-900">
          This page does not exist in Horizon
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Return to the Horizon homepage or sign in to access your workspace.
        </p>
        <div className="mt-6">
          <Link
            to={ROUTES.HOME}
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[var(--horizon-forest)] px-4 text-sm font-medium text-white hover:bg-[var(--horizon-deep)] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Homepage</span>
          </Link>
        </div>
      </Card>
    </div>
  );
}
