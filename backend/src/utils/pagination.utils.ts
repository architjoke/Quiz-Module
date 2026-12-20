import { PAGINATION } from "../config/constants.js";
import type { PaginationMeta } from "../lib/ApiResponse.js";

export interface PaginationInput {
  page?: number;
  limit?: number;
}

export interface PaginationParams {
  page: number;
  limit: number;
  skip: number;
  take: number;
}

/** Normalizes page/limit (defaults 1/20, max 100) into Prisma skip/take. */
export const getPagination = (
  input: PaginationInput = {}
): PaginationParams => {
  const page = Math.max(1, Math.floor(input.page ?? PAGINATION.DEFAULT_PAGE));
  const limit = Math.min(
    PAGINATION.MAX_LIMIT,
    Math.max(1, Math.floor(input.limit ?? PAGINATION.DEFAULT_LIMIT))
  );
  return { page, limit, skip: (page - 1) * limit, take: limit };
};

export const buildPaginationMeta = (
  params: Pick<PaginationParams, "page" | "limit">,
  total: number
): PaginationMeta => {
  const totalPages = Math.max(1, Math.ceil(total / params.limit));
  return {
    page: params.page,
    limit: params.limit,
    total,
    totalPages,
    hasNextPage: params.page < totalPages,
    hasPreviousPage: params.page > 1,
  };
};

export interface Paginated<T> {
  items: T[];
  meta: PaginationMeta;
}
