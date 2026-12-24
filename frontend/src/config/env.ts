export interface AppEnvConfig {
  useMockApi: boolean;
  apiBaseUrl: string;
}

function parseBooleanEnv(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === '') {
    return fallback;
  }
  return value.trim().toLowerCase() === 'true';
}

function normalizeBaseUrl(value: string | undefined): string {
  const raw = value?.trim() || '/api';
  return raw.endsWith('/') && raw.length > 1 ? raw.slice(0, -1) : raw;
}

export const ENV: AppEnvConfig = {
  useMockApi: parseBooleanEnv(import.meta.env.VITE_USE_MOCK_API, true),
  apiBaseUrl: normalizeBaseUrl(import.meta.env.VITE_API_BASE_URL),
};
