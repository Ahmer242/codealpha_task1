import type { NextFunction, Request, RequestHandler, Response } from "express";
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey, type JWTPayload } from "jose";
import {
  accountDeletingError,
  forbiddenError,
  unauthenticatedError,
  uuidSchema,
} from "@circle/shared";
import type { PrismaClient } from "../generated/prisma/client.js";

export interface AuthContext {
  userId: string;
  role: string;
  amrAuthTime: number | null;
}

export interface AuthenticateOptions {
  supabaseUrl: string;
  getKey?: JWTVerifyGetKey;
}

const ALLOWED_JWT_ALGORITHMS = ["ES256", "RS256", "EdDSA"];

function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) {
    return null;
  }
  const match = /^Bearer\s+(\S+)$/i.exec(authHeader.trim());
  return match?.[1] ?? null;
}

function extractLatestAmrTimestamp(payload: JWTPayload): number | null {
  const amr = payload.amr;
  if (!Array.isArray(amr)) {
    return null;
  }
  let latest: number | null = null;
  for (const entry of amr) {
    if (typeof entry === "object" && entry !== null && "timestamp" in entry) {
      const ts = (entry as Record<string, unknown>).timestamp;
      if (typeof ts === "number" && (latest === null || ts > latest)) {
        latest = ts;
      }
    }
  }
  return latest;
}

export function createAuthenticateMiddleware(options: AuthenticateOptions): RequestHandler {
  const baseUrl = options.supabaseUrl.replace(/\/+$/, "");
  const issuer = `${baseUrl}/auth/v1`;
  const jwks = options.getKey ?? createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const token = extractBearerToken(req.header("authorization"));
    if (!token) {
      next(unauthenticatedError("Missing or malformed Bearer token"));
      return;
    }

    try {
      const { payload } = await jwtVerify(token, jwks, {
        issuer,
        audience: "authenticated",
        algorithms: ALLOWED_JWT_ALGORITHMS,
      });

      const parsedSub = uuidSchema.safeParse(payload.sub);
      if (!parsedSub.success) {
        next(unauthenticatedError("Token subject must be a valid UUID"));
        return;
      }

      const role = typeof payload.role === "string" ? payload.role : "authenticated";
      res.locals.auth = {
        userId: parsedSub.data,
        role,
        amrAuthTime: extractLatestAmrTimestamp(payload),
      };
      next();
    } catch {
      next(unauthenticatedError("Invalid or expired authentication token"));
    }
  };
}

async function loadAuthProfileState(prisma: PrismaClient, userId: string) {
  const profile = await prisma.profile.findUnique({ where: { id: userId } });
  if (profile) {
    return { deleting: profile.status === "DELETING", profile };
  }
  const deletion = await prisma.accountDeletion.findUnique({
    where: { userId },
    select: { userId: true },
  });
  return { deleting: Boolean(deletion), profile: null };
}

/**
 * Ensures an authenticated user does not have a pending AccountDeletion or DELETING profile.
 * Used on pre-onboarding endpoints (`GET /me`, username availability, onboarding).
 */
export function createRequireNotDeletingMiddleware(prisma: PrismaClient): RequestHandler {
  return async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    const auth = res.locals.auth;
    if (!auth) {
      next(unauthenticatedError());
      return;
    }

    const { deleting, profile } = await loadAuthProfileState(prisma, auth.userId);
    if (deleting) {
      next(accountDeletingError());
      return;
    }

    if (profile) {
      res.locals.profile = profile;
    }
    next();
  };
}

/**
 * Loads the authenticated user's active profile and rejects onboarding-incomplete or deleting accounts.
 */
export function createRequireProfileMiddleware(prisma: PrismaClient): RequestHandler {
  return async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    const auth = res.locals.auth;
    if (!auth) {
      next(unauthenticatedError());
      return;
    }

    const { deleting, profile } = await loadAuthProfileState(prisma, auth.userId);
    if (deleting) {
      next(accountDeletingError());
      return;
    }

    if (!profile) {
      next(forbiddenError("Complete onboarding before accessing this resource"));
      return;
    }

    res.locals.profile = profile;
    next();
  };
}
