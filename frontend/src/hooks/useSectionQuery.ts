import { useCallback, useEffect, useState } from 'react';
import { subscribeSessionReset } from '../services/authApi';
import { subscribeToPermissionUpdates } from '../services/sharingApi';
import {
  isApiError,
  isRestrictedAccessError,
  type ApiSuccessResponse,
  type ResponseMetadata,
} from '../types/api';

export type SectionStatus = 'loading' | 'success' | 'error' | 'restricted';

export interface SectionQueryOptions {
  refetchOnPermissionChange?: boolean;
}

export interface SectionQueryState<T> {
  status: SectionStatus;
  data: T | null;
  metadata: ResponseMetadata | null;
  errorMessage: string | null;
  requiredPermission: string | null;
  isLoading: boolean;
  isError: boolean;
  isRestricted: boolean;
  refresh: () => void;
}

/**
 * Manages independent loading, success, restricted (403), and error states
 * for a single API section, cancelling outdated in-flight requests via AbortController.
 */
export function useSectionQuery<T>(
  fetcher: (signal: AbortSignal) => Promise<ApiSuccessResponse<T>>,
  options: SectionQueryOptions = {},
): SectionQueryState<T> {
  const { refetchOnPermissionChange = false } = options;
  const [status, setStatus] = useState<SectionStatus>('loading');
  const [data, setData] = useState<T | null>(null);
  const [metadata, setMetadata] = useState<ResponseMetadata | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [requiredPermission, setRequiredPermission] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const refresh = useCallback(() => {
    setReloadTick((tick) => tick + 1);
  }, []);

  useEffect(() => {
    if (!refetchOnPermissionChange) return;
    return subscribeToPermissionUpdates(refresh);
  }, [refetchOnPermissionChange, refresh]);

  useEffect(() => {
    const controller = new AbortController();
    const unsubscribeReset = subscribeSessionReset(() => {
      controller.abort();
      setData(null);
      setMetadata(null);
      setErrorMessage(null);
      setRequiredPermission(null);
    });

    async function run() {
      setStatus('loading');
      setErrorMessage(null);
      setRequiredPermission(null);

      try {
        const response = await fetcher(controller.signal);
        if (controller.signal.aborted) return;
        setData(response.data);
        setMetadata(response.metadata);
        setStatus('success');
      } catch (err) {
        if (
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError')
        ) {
          return;
        }

        if (isRestrictedAccessError(err)) {
          setData(null);
          setErrorMessage(err.message);
          setRequiredPermission(err.requiredPermission ?? null);
          setStatus('restricted');
          return;
        }

        const message = isApiError(err)
          ? err.message
          : 'An unexpected error occurred while loading financial data.';
        setErrorMessage(message);
        setStatus('error');
      }
    }

    void run();

    return () => {
      unsubscribeReset();
      controller.abort();
    };
  }, [fetcher, reloadTick]);

  return {
    status,
    data,
    metadata,
    errorMessage,
    requiredPermission,
    isLoading: status === 'loading',
    isError: status === 'error',
    isRestricted: status === 'restricted',
    refresh,
  };
}
