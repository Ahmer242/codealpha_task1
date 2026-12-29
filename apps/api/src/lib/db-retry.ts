function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function jitteredBackoffMs(attempt: number, baseMs = 50): number {
  const exp = baseMs * 2 ** attempt;
  const jitter = Math.floor(Math.random() * baseMs);
  return exp + jitter;
}

function getPrismaErrorCode(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

/**
 * Retries Prisma P2034 serialization/deadlock conflicts up to 3 times with jittered backoff.
 */
export async function withTransactionRetry<T>(
  operation: () => Promise<T>,
  maxRetries = 3,
): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (getPrismaErrorCode(error) === "P2034" && attempt < maxRetries) {
        await sleep(jitteredBackoffMs(attempt));
        continue;
      }
      throw error;
    }
  }
}

/**
 * Retries idempotent operations at most twice with jittered backoff.
 */
export async function withIdempotentRetry<T>(
  operation: () => Promise<T>,
  shouldRetry: (error: unknown) => boolean,
  maxRetries = 2,
): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (attempt < maxRetries && shouldRetry(error)) {
        await sleep(jitteredBackoffMs(attempt, 100));
        continue;
      }
      throw error;
    }
  }
}
