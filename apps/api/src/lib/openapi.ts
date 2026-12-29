import { z } from "zod";
import {
  apiErrorResponseSchema,
  createUploadUrlInputSchema,
  cursorQuerySchema,
  healthLiveResponseSchema,
  healthReadyResponseSchema,
  onboardingInputSchema,
  ownProfileDtoSchema,
  publicProfileDtoSchema,
  signedUploadDtoSchema,
  singleResponseSchema,
  updateProfileInputSchema,
  usernameAvailabilityDtoSchema,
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

const errorRef = { $ref: "#/components/schemas/ErrorResponse" };
const errorResponse = (description: string) => ({
  description,
  content: { "application/json": { schema: errorRef } },
});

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
        OnboardingInput: toSchema(onboardingInputSchema),
        UpdateProfileInput: toSchema(updateProfileInputSchema),
        CreateUploadUrlInput: toSchema(createUploadUrlInputSchema),
        OwnProfileResponse: toSchema(singleResponseSchema(ownProfileDtoSchema.nullable())),
        PublicProfileResponse: toSchema(singleResponseSchema(publicProfileDtoSchema)),
        UsernameAvailabilityResponse: toSchema(singleResponseSchema(usernameAvailabilityDtoSchema)),
        SignedUploadResponse: toSchema(singleResponseSchema(signedUploadDtoSchema)),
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
            "503": errorResponse("Database unavailable"),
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
      "/v1/me": {
        get: {
          summary: "Get own profile or null before onboarding",
          tags: ["Profiles"],
          security: [{ bearerAuth: [] }],
          responses: {
            "200": {
              description: "Own profile or null",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/OwnProfileResponse" },
                },
              },
            },
            "401": errorResponse("Unauthenticated"),
            "403": errorResponse("Account deleting"),
          },
        },
        patch: {
          summary: "Update own profile",
          tags: ["Profiles"],
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/UpdateProfileInput" },
              },
            },
          },
          responses: {
            "200": {
              description: "Updated profile",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/OwnProfileResponse" },
                },
              },
            },
            "400": errorResponse("Validation failed"),
            "401": errorResponse("Unauthenticated"),
            "403": errorResponse("Onboarding required or account deleting"),
          },
        },
      },
      "/v1/me/onboarding": {
        post: {
          summary: "Complete onboarding and create profile",
          tags: ["Profiles"],
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/OnboardingInput" },
              },
            },
          },
          responses: {
            "201": {
              description: "Profile created",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/OwnProfileResponse" },
                },
              },
            },
            "400": errorResponse("Validation failed"),
            "401": errorResponse("Unauthenticated"),
            "403": errorResponse("Account deleting"),
            "409": errorResponse("Username taken or already onboarded"),
          },
        },
      },
      "/v1/usernames/{username}/availability": {
        get: {
          summary: "Check username availability",
          tags: ["Profiles"],
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "username",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": {
              description: "Username availability result",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/UsernameAvailabilityResponse" },
                },
              },
            },
            "400": errorResponse("Invalid username format"),
            "401": errorResponse("Unauthenticated"),
          },
        },
      },
      "/v1/users/{username}": {
        get: {
          summary: "Get public profile by username",
          tags: ["Profiles"],
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "username",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            "200": {
              description: "Public profile",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/PublicProfileResponse" },
                },
              },
            },
            "401": errorResponse("Unauthenticated"),
            "403": errorResponse("Onboarding required"),
            "404": errorResponse("Profile not found or blocked"),
          },
        },
      },
      "/v1/uploads": {
        post: {
          summary: "Create a signed upload URL for temporary image upload",
          tags: ["Media"],
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/CreateUploadUrlInput" },
              },
            },
          },
          responses: {
            "201": {
              description: "Signed upload URL created",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/SignedUploadResponse" },
                },
              },
            },
            "400": errorResponse("Validation failed"),
            "401": errorResponse("Unauthenticated"),
            "403": errorResponse("Onboarding required"),
          },
        },
      },
    },
  };
}
