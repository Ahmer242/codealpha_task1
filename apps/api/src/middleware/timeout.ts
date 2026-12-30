import type { NextFunction, Request, RequestHandler, Response } from "express";
import { unavailableError } from "@circle/shared";

export function createTimeoutMiddleware(timeoutMs: number): RequestHandler {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const originalJson = res.json.bind(res);
    const originalSend = res.send.bind(res);

    // Guard late async handlers from throwing ERR_HTTP_HEADERS_SENT after a timeout response.
    res.json = ((body?: unknown) => {
      if (res.headersSent) {
        return res;
      }
      return originalJson(body);
    }) as typeof res.json;

    res.send = ((body?: unknown) => {
      if (res.headersSent) {
        return res;
      }
      return originalSend(body);
    }) as typeof res.send;

    const timer = setTimeout(() => {
      if (!res.headersSent) {
        next(unavailableError("Request timed out"));
      }
    }, timeoutMs);

    const clear = () => {
      clearTimeout(timer);
    };

    res.once("finish", clear);
    res.once("close", clear);
    next();
  };
}
