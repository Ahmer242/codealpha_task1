import { createHash } from "node:crypto";
import type { Request } from "express";
import { conflictError, validationError } from "@circle/shared";
import type { Prisma, PrismaClient } from "../generated/prisma/client.js";

export function readIdempotencyKeyHeader(req: Request): string | undefined {
  const raw = req.header("idempotency-key");
  if (raw === undefined) {
    return undefined;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > 100) {
    throw validationError("Idempotency-Key header must be 1 to 100 characters");
  }
  return trimmed;
}

export function hashIdempotencyRequest(scope: string, body: unknown): string {
  return createHash("sha256")
    .update(`${scope}:${JSON.stringify(body)}`)
    .digest("hex");
}

export async function findStoredIdempotencyResponse(
  prisma: PrismaClient,
  userId: string,
  key: string,
  requestHash: string,
): Promise<{ status: number; response: unknown } | null> {
  const existing = await prisma.idempotencyKey.findUnique({
    where: { userId_key: { userId, key } },
  });
  if (!existing) {
    return null;
  }
  if (existing.requestHash !== requestHash) {
    throw conflictError("Idempotency-Key was already used with a different request");
  }
  return { status: existing.status, response: existing.response };
}

export async function saveIdempotencyResponseTx(
  tx: Prisma.TransactionClient,
  params: {
    userId: string;
    key: string;
    requestHash: string;
    status: number;
    response: Prisma.InputJsonValue;
  },
): Promise<{ replay: { status: number; response: unknown } | null }> {
  const existing = await tx.idempotencyKey.findUnique({
    where: { userId_key: { userId: params.userId, key: params.key } },
  });
  if (existing) {
    if (existing.requestHash !== params.requestHash) {
      throw conflictError("Idempotency-Key was already used with a different request");
    }
    return { replay: { status: existing.status, response: existing.response } };
  }

  await tx.idempotencyKey.create({
    data: {
      userId: params.userId,
      key: params.key,
      requestHash: params.requestHash,
      status: params.status,
      response: params.response,
    },
  });

  return { replay: null };
}
