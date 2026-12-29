import { ERROR_CODES, type ErrorCode } from "./constants.js";

export interface ErrorDetail {
  field?: string;
  message: string;
  code?: string;
}

export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details: ErrorDetail[];

  constructor(
    status: number,
    code: ErrorCode,
    message: string,
    details: ErrorDetail[] = [],
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function validationError(message = "Invalid input", details: ErrorDetail[] = []): AppError {
  return new AppError(400, ERROR_CODES.VALIDATION_FAILED, message, details);
}

export function unauthenticatedError(message = "Authentication required"): AppError {
  return new AppError(401, ERROR_CODES.UNAUTHENTICATED, message);
}

export function forbiddenError(
  message = "You do not have permission to perform this action",
): AppError {
  return new AppError(403, ERROR_CODES.FORBIDDEN, message);
}

export function accountDeletingError(message = "Account is scheduled for deletion"): AppError {
  return new AppError(403, ERROR_CODES.ACCOUNT_DELETING, message);
}

export function notFoundError(message = "Resource not found"): AppError {
  return new AppError(404, ERROR_CODES.NOT_FOUND, message);
}

export function conflictError(message = "Resource conflict"): AppError {
  return new AppError(409, ERROR_CODES.CONFLICT, message);
}

export function payloadTooLargeError(message = "Payload too large"): AppError {
  return new AppError(413, ERROR_CODES.PAYLOAD_TOO_LARGE, message);
}

export function rateLimitedError(message = "Too many requests"): AppError {
  return new AppError(429, ERROR_CODES.RATE_LIMITED, message);
}

export function unavailableError(message = "Service temporarily unavailable"): AppError {
  return new AppError(503, ERROR_CODES.UNAVAILABLE, message);
}
