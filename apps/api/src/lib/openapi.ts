import { z } from "zod";
import {
  apiErrorResponseSchema,
  cursorQuerySchema,
  healthLiveResponseSchema,
  healthReadyResponseSchema,
} from "@circle/shared";

function toSchema(schema: z.ZodType): Record<string, unknown> {
  const jsonSchema = z.toJSONSchema(schema, { unrepresentable: "any" }) as Record<string, unknown>;
  delete jsonSchema.$schema;
  return jsonSchema;
}

export interface OpenApiDocument {
  openapi: string;
  info: {
    title: string;
    version: string;
    description: string;
  };
  servers: Array<{ url: string }>;
  components: {
    securitySchemes: Record<string, unknown>;
    schemas: Record<string, unknown>;
  };
  paths: Record<string, unknown>;
}

export function buildOpenApiDocument(): OpenApiDocument {
  return {
    openapi: "3.1.0",
    info: {
      title: "Circle API",
      version: "0.1.0",
      description: "Production REST API for Circle (Express 5 + Zod 4 + Supabase + Prisma 7).",
    },
    servers: [{ url: "/" }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
        },
      },
      schemas: {
        ErrorResponse: toSchema(apiErrorResponseSchema),
        HealthLiveResponse: toSchema(healthLiveResponseSchema),
        HealthReadyResponse: toSchema(healthReadyResponseSchema),
        CursorQuery: toSchema(cursorQuerySchema),
      },
    },
    paths: {
      "/health/live": {
        get: {
          summary: "Liveness check",
          tags: ["Health"],
          responses: {
            "200": {
              description: "Process is alive",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/HealthLiveResponse" },
                },
              },
            },
          },
        },
      },
      "/health/ready": {
        get: {
          summary: "Readiness check",
          tags: ["Health"],
          responses: {
            "200": {
              description: "Database is reachable",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/HealthReadyResponse" },
                },
              },
            },
            "503": {
              description: "Database unavailable",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ErrorResponse" },
                },
              },
            },
          },
        },
      },
      "/v1/openapi.json": {
        get: {
          summary: "OpenAPI 3.1 specification",
          tags: ["Meta"],
          responses: {
            "200": {
              description: "OpenAPI specification JSON",
              content: {
                "application/json": {
                  schema: { type: "object" },
                },
              },
            },
          },
        },
      },
    },
  };
}
