import type { Profile } from "../generated/prisma/client.js";
import type { AuthContext } from "../middleware/auth.js";

export interface ValidatedInput {
  body?: unknown;
  query?: unknown;
  params?: unknown;
}

declare global {
  namespace Express {
    interface Locals {
      requestId?: string;
      auth?: AuthContext;
      profile?: Profile;
      input?: ValidatedInput;
    }
  }
}

export {};
