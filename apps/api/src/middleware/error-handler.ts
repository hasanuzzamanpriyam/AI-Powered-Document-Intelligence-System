/**
 * Global error handler middleware for Fastify
 */
import { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { env } from '../config/env.js';

export interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

function isZodError(error: unknown): error is ZodError {
  return error instanceof ZodError;
}

function isFastifyValidationError(error: FastifyError): boolean {
  return error.validation !== undefined;
}

function getErrorCode(error: FastifyError): string {
  if (isZodError(error)) return 'VALIDATION_ERROR';
  if (isFastifyValidationError(error)) return 'VALIDATION_ERROR';
  if (error.statusCode === 401) return 'UNAUTHORIZED';
  if (error.statusCode === 403) return 'FORBIDDEN';
  if (error.statusCode === 404) return 'NOT_FOUND';
  if (error.statusCode === 409) return 'CONFLICT';
  if (error.statusCode === 422) return 'UNPROCESSABLE_ENTITY';
  if (error.statusCode && error.statusCode >= 500) return 'INTERNAL_SERVER_ERROR';
  return 'BAD_REQUEST';
}

function getErrorMessage(error: FastifyError): string {
  if (isZodError(error)) {
    return error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join('; ');
  }
  if (isFastifyValidationError(error)) {
    return error.message;
  }
  return error.message || 'An unexpected error occurred';
}

function getErrorDetails(error: FastifyError): unknown {
  if (isZodError(error)) {
    return error.errors.map(e => ({
      field: e.path.join('.'),
      message: e.message,
      code: e.code,
    }));
  }
  if (isFastifyValidationError(error)) {
    return error.validation;
  }
  if (env.NODE_ENV === 'development') {
    return { stack: error.stack };
  }
  return undefined;
}

export async function errorHandler(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const code = getErrorCode(error);
  const message = getErrorMessage(error);
  const details = getErrorDetails(error);

  const statusCode = error.statusCode || (code === 'INTERNAL_SERVER_ERROR' ? 500 : 400);

  // Log the error
  request.log.error({ err: error, code, message }, 'Request error');

  const response: ErrorResponse = {
    success: false,
    error: {
      code,
      message,
      details,
    },
  };

  reply.status(statusCode).send(response);
}