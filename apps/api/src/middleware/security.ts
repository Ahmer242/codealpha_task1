import cors from "cors";
import express, {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from "express";
import helmet from "helmet";
import { type ZodType } from "zod";
import { forbiddenError, LIMITS, validationError, type ErrorDetail } from "@circle/shared";

export function createSecurityMiddleware(allowedOrigins: string[]): RequestHandler[] {
  const allowSet = new Set(allowedOrigins);

  const corsMiddleware = cors({
    origin(origin, callback) {
      // Allow non-browser requests with no Origin header (e.g., server-to-server, curl, health checks).
      if (!origin || allowSet.has(origin)) {
        callback(null, true);
        return;
      }
      callback(forbiddenError("Origin not allowed by CORS"));
    },
    credentials: false,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type", "Idempotency-Key", "X-Request-Id"],
    exposedHeaders: ["X-Request-Id", "Retry-After"],
    maxAge: 600,
  });

  const jsonParser = express.json({
    limit: LIMITS.JSON_BODY_LIMIT,
    strict: true,
    type: "application/json",
  });

  return [helmet(), corsMiddleware, jsonParser];
}

export interface ValidationSchemas<
  TBody extends ZodType = ZodType,
  TQuery extends ZodType = ZodType,
  TParams extends ZodType = ZodType,
> {
  body?: TBody;
  query?: TQuery;
  params?: TParams;
}

function formatZodIssues(
  prefix: string,
  issues: Array<{ path: PropertyKey[]; message: string; code: string }>,
): ErrorDetail[] {
  return issues.map((issue) => {
    const pathParts = issue.path.map((part) => String(part));
    const field = [prefix, ...pathParts].filter((p) => p.length > 0).join(".");
    return {
      field,
      message: issue.message,
      code: issue.code,
    };
  });
}

/**
 * Validates params, query, and body with strict Zod schemas and stores parsed values on `res.locals.input`
 * because Express 5 makes `req.query` read-only.
 */
export function validateRequest<
  TBody extends ZodType = ZodType,
  TQuery extends ZodType = ZodType,
  TParams extends ZodType = ZodType,
>(schemas: ValidationSchemas<TBody, TQuery, TParams>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const details: ErrorDetail[] = [];
    const parsed: { body?: unknown; query?: unknown; params?: unknown } = {};

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) {
        details.push(...formatZodIssues("params", result.error.issues));
      } else {
        parsed.params = result.data;
      }
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) {
        details.push(...formatZodIssues("query", result.error.issues));
      } else {
        parsed.query = result.data;
      }
    }

    if (schemas.body) {
      const result = schemas.body.safeParse(req.body ?? {});
      if (!result.success) {
        details.push(...formatZodIssues("body", result.error.issues));
      } else {
        parsed.body = result.data;
      }
    }

    if (details.length > 0) {
      next(validationError("Validation failed", details));
      return;
    }

    res.locals.input = parsed;
    next();
  };
}
