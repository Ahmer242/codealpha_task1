"use client";

import type { ApiErrorResponse, ErrorCode } from "@circle/shared";
import { getBrowserSupabaseClient } from "./supabase/client";

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: ErrorCode | "OFFLINE";
  readonly retryAfterSeconds: number | null;

  constructor(
    status: number,
    code: ErrorCode | "OFFLINE",
    message: string,
    retryAfterSeconds: number | null = null,
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export interface PaginatedResult<T> {
  data: T[];
  nextCursor: string | null;
}

let authRedirectHandler: ((path: string) => void) | null = null;

export function setAuthRedirectHandler(handler: ((path: string) => void) | null): void {
  authRedirectHandler = handler;
}

async function getAccessToken(): Promise<string | null> {
  const supabase = getBrowserSupabaseClient();
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

async function handleUnauthorizedOrDeleting(
  status: number,
  code: ErrorCode | undefined,
): Promise<boolean> {
  const supabase = getBrowserSupabaseClient();

  if (status === 403 && code === "ACCOUNT_DELETING") {
    await supabase.auth.signOut();
    authRedirectHandler?.("/login?reason=deleting");
    return false;
  }

  if (status === 401) {
    const { data, error } = await supabase.auth.refreshSession();
    if (!error && data.session?.access_token) {
      return true;
    }
    await supabase.auth.signOut();
    authRedirectHandler?.("/login");
  }

  return false;
}

async function apiFetchEnvelope(path: string, options: ApiRequestOptions = {}): Promise<unknown> {
  const apiBase = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "");
  if (!apiBase) {
    throw new ApiClientError(500, "INTERNAL", "NEXT_PUBLIC_API_URL is not configured");
  }

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    throw new ApiClientError(0, "OFFLINE", "You're offline. Reconnect to continue.");
  }

  const execute = async (token: string | null): Promise<Response> => {
    const headers: Record<string, string> = {
      ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    };

    try {
      return await fetch(`${apiBase}/v1${path}`, {
        method: options.method ?? "GET",
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: options.signal,
      });
    } catch {
      throw new ApiClientError(0, "OFFLINE", "You're offline. Reconnect to continue.");
    }
  };

  let token = await getAccessToken();
  let response = await execute(token);

  if (response.status === 401) {
    const refreshed = await handleUnauthorizedOrDeleting(401, undefined);
    if (refreshed) {
      token = await getAccessToken();
      response = await execute(token);
      if (response.status === 401) {
        await handleUnauthorizedOrDeleting(401, undefined);
      }
    }
  }

  if (response.status === 204) {
    return undefined;
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const parsedError = payload as Partial<ApiErrorResponse> | null;
    const code = parsedError?.error?.code ?? "INTERNAL";
    const retryAfterHeader = response.headers.get("Retry-After");
    const retryAfter = retryAfterHeader ? Number.parseInt(retryAfterHeader, 10) : null;

    if (response.status === 403 && code === "ACCOUNT_DELETING") {
      await handleUnauthorizedOrDeleting(403, code);
    }

    const message =
      response.status === 429
        ? `Too many actions. Try again in ${String(retryAfter && !Number.isNaN(retryAfter) ? retryAfter : 60)} seconds.`
        : (parsedError?.error?.message ?? "Something went wrong. Please try again.");

    throw new ApiClientError(
      response.status,
      code,
      message,
      retryAfter && !Number.isNaN(retryAfter) ? retryAfter : null,
    );
  }

  return payload;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const envelope = await apiFetchEnvelope(path, options);
  if (envelope === undefined) {
    return undefined as T;
  }
  return (envelope as { data: T }).data;
}

export async function apiRequestPaginated<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<PaginatedResult<T>> {
  const envelope = (await apiFetchEnvelope(path, options)) as PaginatedResult<T>;
  return envelope;
}

export async function uploadFileToSignedUrl(signedUrl: string, file: File): Promise<void> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    throw new ApiClientError(0, "OFFLINE", "You're offline. Reconnect to continue.");
  }
  const res = await fetch(signedUrl, {
    method: "PUT",
    headers: {
      "Content-Type": file.type,
    },
    body: file,
  });
  if (!res.ok) {
    throw new ApiClientError(res.status, "UNAVAILABLE", "Image upload failed. Please try again.");
  }
}
