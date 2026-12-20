import { getAccessToken, setAccessToken } from './session';

export class ApiConfigurationError extends Error {
  constructor() {
    super('The API is not configured. Set VITE_API_BASE_URL in frontend/.env.');
    this.name = 'ApiConfigurationError';
  }
}

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(message: string, status: number, code = 'REQUEST_FAILED', details?: unknown) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type ApiRequestOptions = Omit<RequestInit, 'body'> & {
  body?: BodyInit | Record<string, unknown> | null;
  /** Skip Authorization header (login/register/refresh). */
  skipAuth?: boolean;
  /** Internal: do not attempt refresh+retry on 401. */
  _retried?: boolean;
};

type ApiEnvelope<T> = {
  success?: boolean;
  data?: T;
  message?: string;
  meta?: unknown;
  error?: { code?: string; message?: string; details?: unknown };
};

function isJsonBody(body: ApiRequestOptions['body']): body is Record<string, unknown> {
  return (
    typeof body === 'object' &&
    body !== null &&
    !(body instanceof Blob) &&
    !(body instanceof FormData) &&
    !(body instanceof URLSearchParams) &&
    !(body instanceof ArrayBuffer) &&
    !ArrayBuffer.isView(body) &&
    !(body instanceof ReadableStream)
  );
}

function getConfiguredBase(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  if (!configured) throw new ApiConfigurationError();
  return configured;
}

function buildUrl(path: string): URL {
  if (/^[a-z][a-z\d+.-]*:/i.test(path)) {
    throw new TypeError('API request paths must be relative to the configured API base URL.');
  }

  const configured = getConfiguredBase();
  const baseHref = /^[a-z][a-z\d+.-]*:/i.test(configured)
    ? configured
    : new URL(configured.startsWith('/') ? configured : `/${configured}`, window.location.origin)
        .href;

  const baseUrl = new URL(baseHref.endsWith('/') ? baseHref : `${baseHref}/`);
  const url = new URL(path.replace(/^\/+/, ''), baseUrl);
  const allowedPrefix = baseUrl.pathname.replace(/\/+$/, '');

  if (url.origin !== baseUrl.origin || !url.pathname.startsWith(allowedPrefix)) {
    throw new TypeError('API request paths must stay within the configured API base URL.');
  }

  return url;
}

let refreshInFlight: Promise<boolean> | null = null;

async function tryRefreshAccessToken(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const response = await fetch(buildUrl('auth/refresh'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (!response.ok) {
        setAccessToken(null);
        return false;
      }
      const payload = (await response.json()) as ApiEnvelope<{ accessToken?: string }>;
      const next = payload.data?.accessToken;
      if (!next) {
        setAccessToken(null);
        return false;
      }
      setAccessToken(next);
      return true;
    } catch {
      setAccessToken(null);
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

type ApiResult<T> = { data: T | undefined; meta?: unknown };

async function execute<T>(path: string, options: ApiRequestOptions): Promise<ApiResult<T>> {
  const url = buildUrl(path);
  const headers = new Headers(options.headers);
  const body = options.body;
  const requestBody = isJsonBody(body) ? JSON.stringify(body) : body;

  if (isJsonBody(body)) {
    headers.set('Content-Type', 'application/json');
  }

  if (!options.skipAuth) {
    const token = getAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(url, {
    ...options,
    body: requestBody ?? undefined,
    credentials: options.credentials ?? 'include',
    headers,
  });

  const normalizedPath = path.replace(/^\/+/, '');
  if (
    response.status === 401 &&
    !options.skipAuth &&
    !options._retried &&
    !normalizedPath.startsWith('auth/refresh')
  ) {
    const refreshed = await tryRefreshAccessToken();
    if (refreshed) {
      return execute<T>(path, { ...options, _retried: true });
    }
  }

  const responseText = await response.text();
  let payload: ApiEnvelope<T> | undefined;
  if (responseText) {
    try {
      payload = JSON.parse(responseText) as ApiEnvelope<T>;
    } catch {
      payload = undefined;
    }
  }

  if (!response.ok) {
    throw new ApiRequestError(
      payload?.error?.message ?? `API request failed with status ${response.status}.`,
      response.status,
      payload?.error?.code ?? 'REQUEST_FAILED',
      payload?.error?.details
    );
  }

  if (response.status === 204) return { data: undefined };
  if (!responseText) return { data: undefined };
  if (payload && typeof payload === 'object' && 'data' in payload) {
    return { data: payload.data, meta: payload.meta };
  }
  return { data: responseText as T };
}

export async function apiRequest<T = unknown>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T | undefined> {
  return (await execute<T>(path, options)).data;
}

/** Like `apiRequest`, but also returns the envelope `meta` (used by paginated endpoints). */
export async function apiRequestWithMeta<T = unknown>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<ApiResult<T>> {
  return execute<T>(path, options);
}

export const refreshAccessToken = tryRefreshAccessToken;
