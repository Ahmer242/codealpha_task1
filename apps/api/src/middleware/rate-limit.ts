import type { Request, Response } from "express";
import { ipKeyGenerator, rateLimit, type RateLimitRequestHandler } from "express-rate-limit";
import { ERROR_CODES } from "@circle/shared";

export interface RateLimitTierConfig {
  windowMs: number;
  limit: number;
  name: string;
}

export const RATE_LIMIT_TIERS = {
  reads: { name: "reads", windowMs: 5 * 60_000, limit: 300 },
  likesFollows: { name: "likesFollows", windowMs: 60_000, limit: 60 },
  posts: { name: "posts", windowMs: 10 * 60_000, limit: 10 },
  comments: { name: "comments", windowMs: 5 * 60_000, limit: 20 },
  uploads: { name: "uploads", windowMs: 10 * 60_000, limit: 10 },
  searchUsername: { name: "searchUsername", windowMs: 60_000, limit: 30 },
  reports: { name: "reports", windowMs: 60 * 60_000, limit: 10 },
  accountActions: { name: "accountActions", windowMs: 24 * 60 * 60_000, limit: 3 },
} as const satisfies Record<string, RateLimitTierConfig>;

export interface RateLimiterSet {
  reads: RateLimitRequestHandler;
  likesFollows: RateLimitRequestHandler;
  posts: RateLimitRequestHandler;
  comments: RateLimitRequestHandler;
  uploads: RateLimitRequestHandler;
  searchUsername: RateLimitRequestHandler;
  reports: RateLimitRequestHandler;
  accountActions: RateLimitRequestHandler;
}

export interface CreateRateLimitersOptions {
  multiplier?: number;
}

function createTierLimiter(tier: RateLimitTierConfig, multiplier = 1): RateLimitRequestHandler {
  const effectiveLimit = Math.max(1, Math.floor(tier.limit * multiplier));
  return rateLimit({
    windowMs: tier.windowMs,
    limit: effectiveLimit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator(req: Request, res: Response): string {
      const userId = res.locals.auth?.userId;
      if (userId) {
        return `${tier.name}:user:${userId}`;
      }
      const ip = req.ip ?? req.socket.remoteAddress ?? "127.0.0.1";
      return `${tier.name}:ip:${ipKeyGenerator(ip)}`;
    },
    handler(req: Request, res: Response, _next, options): void {
      const resetSeconds = Math.max(1, Math.ceil(options.windowMs / 1000));
      const existingRetryAfter = res.getHeader("Retry-After");
      if (!existingRetryAfter) {
        res.setHeader("Retry-After", String(resetSeconds));
      }
      res.status(429).json({
        error: {
          code: ERROR_CODES.RATE_LIMITED,
          message: `Too many requests. Try again in ${String(existingRetryAfter ?? resetSeconds)} seconds.`,
          details: [],
          requestId: res.locals.requestId ?? "unknown",
        },
      });
    },
  });
}

export function createRateLimiters(options: CreateRateLimitersOptions = {}): RateLimiterSet {
  const multiplier = options.multiplier ?? 1;
  return {
    reads: createTierLimiter(RATE_LIMIT_TIERS.reads, multiplier),
    likesFollows: createTierLimiter(RATE_LIMIT_TIERS.likesFollows, multiplier),
    posts: createTierLimiter(RATE_LIMIT_TIERS.posts, multiplier),
    comments: createTierLimiter(RATE_LIMIT_TIERS.comments, multiplier),
    uploads: createTierLimiter(RATE_LIMIT_TIERS.uploads, multiplier),
    searchUsername: createTierLimiter(RATE_LIMIT_TIERS.searchUsername, multiplier),
    reports: createTierLimiter(RATE_LIMIT_TIERS.reports, multiplier),
    accountActions: createTierLimiter(RATE_LIMIT_TIERS.accountActions, multiplier),
  };
}
