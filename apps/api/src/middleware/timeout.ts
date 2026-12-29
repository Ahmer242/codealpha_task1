import type { NextFunction, Request, RequestHandler, Response } from "express";
import { unavailableError } from "@circle/shared";

export function createTimeoutMiddleware(timeoutMs: number): RequestHandler {
  return (_req: Request, res: Response, next: NextFunction): void => {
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
