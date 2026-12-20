import { apiRequest, apiRequestWithMeta } from './api';
import type { Paginated, PaginationMeta } from '../types/api';

type RequestOptions = Parameters<typeof apiRequest>[1];

export type QueryValue = string | number | boolean | null | undefined;

/** Builds `?a=1&b=2`, skipping empty values. Returns '' when nothing is set. */
export function buildQuery(params: Record<string, QueryValue> = {}): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

/** `apiRequest` that guarantees a value (throws when the response had no data). */
export async function request<T>(path: string, options?: RequestOptions): Promise<T> {
  const data = await apiRequest<T>(path, options);
  if (data === undefined) throw new Error('The server returned an empty response.');
  return data;
}

function fallbackMeta(count: number): PaginationMeta {
  return {
    page: 1,
    limit: count,
    total: count,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  };
}

/** Paginated endpoints return `data: T[]` with the pagination `meta` next to it. */
export async function requestPage<T>(
  path: string,
  options?: RequestOptions
): Promise<Paginated<T>> {
  const { data, meta } = await apiRequestWithMeta<T[] | Paginated<T>>(path, options);
  if (Array.isArray(data)) {
    return { items: data, meta: (meta as PaginationMeta | undefined) ?? fallbackMeta(data.length) };
  }
  if (data && Array.isArray(data.items)) return data;
  return { items: [], meta: fallbackMeta(0) };
}
