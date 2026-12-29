import { cursorPayloadSchema, validationError } from "@circle/shared";

export interface DecodedCursor {
  createdAt: Date;
  id: string;
}

export function encodeCursor(createdAt: Date, id: string): string {
  const payload = JSON.stringify({ createdAt: createdAt.toISOString(), id });
  return Buffer.from(payload, "utf8").toString("base64url");
}

export function decodeCursor(raw: string): DecodedCursor {
  try {
    const json = Buffer.from(raw, "base64url").toString("utf8");
    const parsed = cursorPayloadSchema.safeParse(JSON.parse(json));
    if (!parsed.success) {
      throw validationError("Invalid pagination cursor");
    }
    return {
      createdAt: new Date(parsed.data.createdAt),
      id: parsed.data.id,
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AppError") {
      throw err;
    }
    throw validationError("Invalid pagination cursor");
  }
}
