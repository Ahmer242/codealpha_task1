import type { IncomingMessage, ServerResponse } from "node:http";
import type { RequestHandler } from "express";
import pino, { type DestinationStream, type Logger } from "pino";
import { pinoHttp } from "pino-http";

export const LOG_REDACT_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  "req.body",
  'res.headers["set-cookie"]',
  "password",
  "*.password",
  "*.*.password",
  "token",
  "*.token",
  "*.*.token",
  "accessToken",
  "*.accessToken",
  "*.*.accessToken",
  "refreshToken",
  "*.refreshToken",
  "*.*.refreshToken",
  "secret",
  "*.secret",
  "*.*.secret",
  "email",
  "*.email",
  "*.*.email",
  "content",
  "*.content",
  "*.*.content",
  "body",
  "*.body",
  "*.*.body",
];

export function createLogger(level = "info", destination?: DestinationStream): Logger {
  return pino(
    {
      level,
      redact: {
        paths: LOG_REDACT_PATHS,
        censor: "[REDACTED]",
      },
      serializers: {
        err: pino.stdSerializers.err,
      },
    },
    destination,
  );
}

interface RequestWithLocals extends IncomingMessage {
  url?: string;
}

interface ResponseWithLocals extends ServerResponse {
  locals?: {
    requestId?: string;
    auth?: { userId?: string };
  };
}

export function createHttpLogger(logger: Logger): RequestHandler {
  return pinoHttp({
    logger,
    genReqId(req: IncomingMessage, res: ResponseWithLocals) {
      return res.locals?.requestId ?? req.headers["x-request-id"] ?? "unknown";
    },
    customAttributeKeys: {
      reqId: "requestId",
      responseTime: "durationMs",
    },
    customProps(req: RequestWithLocals, res: ResponseWithLocals) {
      return {
        requestId: res.locals?.requestId,
        userId: res.locals?.auth?.userId ?? null,
        route: req.url,
      };
    },
    autoLogging: {
      ignore(req: IncomingMessage) {
        return req.url === "/health/live";
      },
    },
  });
}
