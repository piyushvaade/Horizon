import { ArrowUpRight, Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../config/routes';

export interface RequestAccessLinkProps {
  category?: string;
  label?: string;
}

export function RequestAccessLink({
  category,
  label = 'Request Access',
}: RequestAccessLinkProps) {
  const target = category
    ? `${ROUTES.LENDER.REQUESTS}?category=${encodeURIComponent(category)}`
    : ROUTES.LENDER.REQUESTS;

  return (
    <Link
      to={target}
      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-medium text-blue-900 hover:bg-blue-100 transition-colors whitespace-nowrap"
    >
      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{label}</span>
      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
    </Link>
  );
}
