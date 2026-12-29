import type { ErrorRequestHandler, NextFunction, Request, Response } from "express";
import type { Logger } from "pino";
import { ZodError } from "zod";
import {
  AppError,
  conflictError,
  ERROR_CODES,
  notFoundError,
  payloadTooLargeError,
  unavailableError,
  validationError,
  type ErrorCode,
  type ErrorDetail,
} from "@circle/shared";

interface ErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    details: ErrorDetail[];
    requestId: string;
  };
}

function sendErrorResponse(
  res: Response,
  status: number,
  code: ErrorCode,
  message: string,
  details: ErrorDetail[],
): void {
  const body: ErrorBody = {
    error: {
      code,
      message,
      details,
      requestId: res.locals.requestId ?? "unknown",
    },
  };
  res.status(status).json(body);
}

function extractErrorTypeAndCode(err: unknown): { type?: string; code?: string } {
  if (typeof err !== "object" || err === null) {
    return {};
  }
  const obj = err as { type?: unknown; code?: unknown };
  return {
    type: typeof obj.type === "string" ? obj.type : undefined,
    code: typeof obj.code === "string" ? obj.code : undefined,
  };
}

export function notFoundHandler(_req: Request, _res: Response, next: NextFunction): void {
  next(notFoundError("Endpoint not found"));
}

export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (err: unknown, req: Request, res: Response, _next: NextFunction): void => {
    if (res.headersSent) {
      return;
    }

    if (err instanceof AppError) {
      sendErrorResponse(res, err.status, err.code, err.message, err.details);
      return;
    }

    if (err instanceof ZodError) {
      const details: ErrorDetail[] = err.issues.map((issue) => ({
        field: issue.path.map((p) => String(p)).join("."),
        message: issue.message,
        code: issue.code,
      }));
      const mapped = validationError("Validation failed", details);
      sendErrorResponse(res, mapped.status, mapped.code, mapped.message, mapped.details);
      return;
    }

    const { type, code } = extractErrorTypeAndCode(err);

    if (type === "entity.too.large") {
      const mapped = payloadTooLargeError("Request body exceeds the 32 KB limit");
      sendErrorResponse(res, mapped.status, mapped.code, mapped.message, mapped.details);
      return;
    }

    if (type === "entity.parse.failed") {
      const mapped = validationError("Malformed JSON request body");
      sendErrorResponse(res, mapped.status, mapped.code, mapped.message, mapped.details);
      return;
    }

    if (code === "P2002") {
      const mapped = conflictError("Resource already exists");
      sendErrorResponse(res, mapped.status, mapped.code, mapped.message, mapped.details);
      return;
    }

    if (code === "P2025") {
      const mapped = notFoundError("Resource not found");
      sendErrorResponse(res, mapped.status, mapped.code, mapped.message, mapped.details);
      return;
    }

    if (code === "P1001" || code === "P1008" || code === "P2024") {
      const mapped = unavailableError("Database temporarily unavailable");
      sendErrorResponse(res, mapped.status, mapped.code, mapped.message, mapped.details);
      return;
    }

    logger.error(
      {
        err,
        requestId: res.locals.requestId,
        userId: res.locals.auth?.userId ?? null,
        method: req.method,
        route: req.originalUrl,
      },
      "Unhandled API error",
    );

    sendErrorResponse(res, 500, ERROR_CODES.INTERNAL, "Internal server error", []);
  };
}
