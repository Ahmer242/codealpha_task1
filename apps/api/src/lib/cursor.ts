import { cursorPayloadSchema, searchCursorPayloadSchema, validationError } from "@circle/shared";
import type { z } from "zod";

export interface DecodedCursor {
  createdAt: Date;
  id: string;
}

export interface DecodedSearchCursor {
  username: string;
  id: string;
}

function decodeBase64UrlJson<T>(raw: string, schema: z.ZodType<T>): T {
  try {
    const json = Buffer.from(raw, "base64url").toString("utf8");
    const parsed = schema.safeParse(JSON.parse(json));
    if (!parsed.success) {
      throw validationError("Invalid pagination cursor");
    }
    return parsed.data;
  } catch (err) {
    if (err instanceof Error && err.name === "AppError") {
      throw err;
    }
    throw validationError("Invalid pagination cursor");
  }
}

export function encodeCursor(createdAt: Date, id: string): string {
  const payload = JSON.stringify({ createdAt: createdAt.toISOString(), id });
  return Buffer.from(payload, "utf8").toString("base64url");
}

export function decodeCursor(raw: string): DecodedCursor {
  const data = decodeBase64UrlJson(raw, cursorPayloadSchema);
  return {
    createdAt: new Date(data.createdAt),
    id: data.id,
  };
}

export function encodeSearchCursor(username: string, id: string): string {
  const payload = JSON.stringify({ username, id });
  return Buffer.from(payload, "utf8").toString("base64url");
}

export function decodeSearchCursor(raw: string): DecodedSearchCursor {
  return decodeBase64UrlJson(raw, searchCursorPayloadSchema);
}
