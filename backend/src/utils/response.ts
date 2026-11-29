// =============================================================================
// utils/response.ts — Standardized API response helpers
//
// All API responses follow a consistent structure:
// Success: { success: true, data: T, message?: string, meta?: object }
// Error:   { success: false, error: string, details?: object, code?: string }
//
// This consistency makes the frontend API layer predictable.
// =============================================================================

import { Response } from 'express';

export interface ApiSuccess<T> {
  success: true;
  data: T;
  message?: string;
  meta?: Record<string, unknown>;
}

export interface ApiError {
  success: false;
  error: string;
  details?: unknown;
  code?: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

/** Send a 200 success response */
export function sendSuccess<T>(
  res: Response,
  data: T,
  message?: string,
  meta?: Record<string, unknown>,
  statusCode = 200
): Response {
  const payload: ApiSuccess<T> = { success: true, data };
  if (message) payload.message = message;
  if (meta) payload.meta = meta;
  return res.status(statusCode).json(payload);
}

/** Send a 201 created response */
export function sendCreated<T>(res: Response, data: T, message?: string): Response {
  return sendSuccess(res, data, message, undefined, 201);
}

/** Send a paginated list response */
export function sendPaginated<T>(
  res: Response,
  data: T[],
  pagination: PaginationMeta,
  message?: string
): Response {
  return sendSuccess(res, data, message, { pagination });
}

/** Send an error response */
export function sendError(
  res: Response,
  statusCode: number,
  error: string,
  details?: unknown,
  code?: string
): Response {
  const payload: ApiError = { success: false, error };
  if (details !== undefined) payload.details = details;
  if (code) payload.code = code;
  return res.status(statusCode).json(payload);
}
