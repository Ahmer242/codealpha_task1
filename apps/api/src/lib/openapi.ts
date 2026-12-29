import { z } from "zod";
import {
  accountExportDtoSchema,
  apiErrorResponseSchema,
  blockedUserDtoSchema,
  commentDtoSchema,
  createCommentInputSchema,
  createPostInputSchema,
  createReportInputSchema,
  createUploadUrlInputSchema,
  cursorQuerySchema,
  deleteAccountInputSchema,
  deleteAccountResponseDtoSchema,
  healthLiveResponseSchema,
  healthReadyResponseSchema,
  likeResultDtoSchema,
  onboardingInputSchema,
  ownProfileDtoSchema,
  paginatedResponseSchema,
  postDtoSchema,
  publicProfileDtoSchema,
  reportDtoSchema,
  signedUploadDtoSchema,
  singleResponseSchema,
  updatePostInputSchema,
  updateProfileInputSchema,
  usernameAvailabilityDtoSchema,
  userSummaryDtoSchema,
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
        CreatePostInput: toSchema(createPostInputSchema),
        UpdatePostInput: toSchema(updatePostInputSchema),
        CreateCommentInput: toSchema(createCommentInputSchema),
        OwnProfileResponse: toSchema(singleResponseSchema(ownProfileDtoSchema.nullable())),
        PublicProfileResponse: toSchema(singleResponseSchema(publicProfileDtoSchema)),
        UsernameAvailabilityResponse: toSchema(singleResponseSchema(usernameAvailabilityDtoSchema)),
        SignedUploadResponse: toSchema(singleResponseSchema(signedUploadDtoSchema)),
        PostResponse: toSchema(singleResponseSchema(postDtoSchema)),
        PostListResponse: toSchema(paginatedResponseSchema(postDtoSchema)),
        CommentResponse: toSchema(singleResponseSchema(commentDtoSchema)),
        CommentListResponse: toSchema(paginatedResponseSchema(commentDtoSchema)),
        LikeResultResponse: toSchema(singleResponseSchema(likeResultDtoSchema)),
        UserSummaryListResponse: toSchema(paginatedResponseSchema(userSummaryDtoSchema)),
        SuggestionsResponse: toSchema(singleResponseSchema(z.array(userSummaryDtoSchema))),
        CreateReportInput: toSchema(createReportInputSchema),
        ReportResponse: toSchema(singleResponseSchema(reportDtoSchema)),
        BlockedUserListResponse: toSchema(paginatedResponseSchema(blockedUserDtoSchema)),
        AccountExportResponse: toSchema(singleResponseSchema(accountExportDtoSchema)),
        DeleteAccountInput: toSchema(deleteAccountInputSchema),
        DeleteAccountResponse: toSchema(singleResponseSchema(deleteAccountResponseDtoSchema)),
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
        delete: {
          summary: "Permanently delete account after recent password re-authentication",
          tags: ["Account"],
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/DeleteAccountInput" } },
            },
          },
          responses: {
            "202": {
              description: "Account deletion accepted/in progress",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/DeleteAccountResponse" },
                },
              },
            },
            "400": errorResponse("Username confirmation mismatch"),
            "401": errorResponse("Unauthenticated"),
            "403": errorResponse("Recent password re-authentication required"),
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
            { name: "username", in: "path", required: true, schema: { type: "string" } },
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
            { name: "username", in: "path", required: true, schema: { type: "string" } },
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
      "/v1/users/{username}/posts": {
        get: {
          summary: "List user's posts with cursor pagination",
          tags: ["Posts"],
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "username", in: "path", required: true, schema: { type: "string" } },
            { name: "cursor", in: "query", required: false, schema: { type: "string" } },
            { name: "limit", in: "query", required: false, schema: { type: "integer" } },
          ],
          responses: {
            "200": {
              description: "User posts page",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/PostListResponse" },
                },
              },
            },
            "401": errorResponse("Unauthenticated"),
            "403": errorResponse("Onboarding required"),
            "404": errorResponse("User not found or blocked"),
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
      "/v1/posts": {
        post: {
          summary: "Create a post",
          tags: ["Posts"],
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "Idempotency-Key", in: "header", required: false, schema: { type: "string" } },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/CreatePostInput" },
              },
            },
          },
          responses: {
            "201": {
              description: "Created post",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/PostResponse" },
                },
              },
            },
            "400": errorResponse("Validation failed"),
            "401": errorResponse("Unauthenticated"),
            "403": errorResponse("Onboarding required"),
            "409": errorResponse("Idempotency mismatch"),
          },
        },
      },
      "/v1/posts/{id}": {
        get: {
          summary: "Get a post",
          tags: ["Posts"],
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "200": {
              description: "Post",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/PostResponse" },
                },
              },
            },
            "401": errorResponse("Unauthenticated"),
            "404": errorResponse("Post not found or blocked"),
          },
        },
        patch: {
          summary: "Edit post content or image alt text",
          tags: ["Posts"],
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/UpdatePostInput" },
              },
            },
          },
          responses: {
            "200": {
              description: "Updated post",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/PostResponse" },
                },
              },
            },
            "400": errorResponse("Validation failed"),
            "401": errorResponse("Unauthenticated"),
            "403": errorResponse("Forbidden"),
            "404": errorResponse("Post not found"),
          },
        },
        delete: {
          summary: "Soft-delete own post",
          tags: ["Posts"],
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "204": { description: "Deleted" },
            "401": errorResponse("Unauthenticated"),
            "403": errorResponse("Forbidden"),
            "404": errorResponse("Post not found"),
          },
        },
      },
      "/v1/posts/{id}/comments": {
        get: {
          summary: "List comments on a post (oldest first)",
          tags: ["Comments"],
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string" } },
            { name: "cursor", in: "query", required: false, schema: { type: "string" } },
            { name: "limit", in: "query", required: false, schema: { type: "integer" } },
          ],
          responses: {
            "200": {
              description: "Comments page",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/CommentListResponse" },
                },
              },
            },
            "401": errorResponse("Unauthenticated"),
            "404": errorResponse("Post not found or blocked"),
          },
        },
        post: {
          summary: "Add a comment to a post",
          tags: ["Comments"],
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "string" } },
            { name: "Idempotency-Key", in: "header", required: false, schema: { type: "string" } },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/CreateCommentInput" },
              },
            },
          },
          responses: {
            "201": {
              description: "Created comment",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/CommentResponse" },
                },
              },
            },
            "400": errorResponse("Validation failed"),
            "401": errorResponse("Unauthenticated"),
            "404": errorResponse("Post not found or blocked"),
            "409": errorResponse("Idempotency mismatch"),
          },
        },
      },
      "/v1/comments/{id}": {
        delete: {
          summary: "Soft-delete a comment (author or post author)",
          tags: ["Comments"],
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "204": { description: "Deleted" },
            "401": errorResponse("Unauthenticated"),
            "403": errorResponse("Forbidden"),
            "404": errorResponse("Comment not found"),
          },
        },
      },
      "/v1/posts/{id}/like": {
        put: {
          summary: "Like a post (idempotent)",
          tags: ["Likes"],
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "200": {
              description: "Post liked",
              content: {
                "application/json": { schema: { $ref: "#/components/schemas/LikeResultResponse" } },
              },
            },
            "401": errorResponse("Unauthenticated"),
            "404": errorResponse("Post not found or blocked"),
          },
        },
        delete: {
          summary: "Unlike a post (idempotent)",
          tags: ["Likes"],
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "200": {
              description: "Post unliked",
              content: {
                "application/json": { schema: { $ref: "#/components/schemas/LikeResultResponse" } },
              },
            },
            "401": errorResponse("Unauthenticated"),
            "404": errorResponse("Post not found or blocked"),
          },
        },
      },
      "/v1/users/{id}/follow": {
        put: {
          summary: "Follow a user (idempotent)",
          tags: ["Follows"],
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "204": { description: "Followed" },
            "400": errorResponse("Cannot follow yourself"),
            "401": errorResponse("Unauthenticated"),
            "404": errorResponse("User not found or blocked"),
          },
        },
        delete: {
          summary: "Unfollow a user (idempotent)",
          tags: ["Follows"],
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "204": { description: "Unfollowed" },
            "400": errorResponse("Cannot unfollow yourself"),
            "401": errorResponse("Unauthenticated"),
            "404": errorResponse("User not found or blocked"),
          },
        },
      },
      "/v1/users/{username}/followers": {
        get: {
          summary: "List user followers with cursor pagination",
          tags: ["Follows"],
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "username", in: "path", required: true, schema: { type: "string" } },
            { name: "cursor", in: "query", required: false, schema: { type: "string" } },
            { name: "limit", in: "query", required: false, schema: { type: "integer" } },
          ],
          responses: {
            "200": {
              description: "Followers page",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/UserSummaryListResponse" },
                },
              },
            },
            "401": errorResponse("Unauthenticated"),
            "404": errorResponse("User not found or blocked"),
          },
        },
      },
      "/v1/users/{username}/following": {
        get: {
          summary: "List accounts a user follows with cursor pagination",
          tags: ["Follows"],
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "username", in: "path", required: true, schema: { type: "string" } },
            { name: "cursor", in: "query", required: false, schema: { type: "string" } },
            { name: "limit", in: "query", required: false, schema: { type: "integer" } },
          ],
          responses: {
            "200": {
              description: "Following page",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/UserSummaryListResponse" },
                },
              },
            },
            "401": errorResponse("Unauthenticated"),
            "404": errorResponse("User not found or blocked"),
          },
        },
      },
      "/v1/suggestions": {
        get: {
          summary: "Get up to 3 Who to follow suggestions",
          tags: ["Follows"],
          security: [{ bearerAuth: [] }],
          responses: {
            "200": {
              description: "Suggested profiles",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/SuggestionsResponse" },
                },
              },
            },
            "401": errorResponse("Unauthenticated"),
          },
        },
      },
      "/v1/feed": {
        get: {
          summary: "Get following or explore timeline feed",
          tags: ["Feed"],
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "scope",
              in: "query",
              required: false,
              schema: { type: "string", enum: ["following", "explore"] },
            },
            { name: "cursor", in: "query", required: false, schema: { type: "string" } },
            { name: "limit", in: "query", required: false, schema: { type: "integer" } },
          ],
          responses: {
            "200": {
              description: "Feed page",
              content: {
                "application/json": { schema: { $ref: "#/components/schemas/PostListResponse" } },
              },
            },
            "400": errorResponse("Invalid feed query"),
            "401": errorResponse("Unauthenticated"),
          },
        },
      },
      "/v1/search/users": {
        get: {
          summary: "Prefix search users by username or display name",
          tags: ["Search"],
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "q", in: "query", required: true, schema: { type: "string" } },
            { name: "cursor", in: "query", required: false, schema: { type: "string" } },
            { name: "limit", in: "query", required: false, schema: { type: "integer" } },
          ],
          responses: {
            "200": {
              description: "Matching users page",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/UserSummaryListResponse" },
                },
              },
            },
            "400": errorResponse("Invalid search query"),
            "401": errorResponse("Unauthenticated"),
          },
        },
      },
      "/v1/users/{id}/block": {
        put: {
          summary: "Block a user and remove reciprocal follows",
          tags: ["Moderation"],
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "204": { description: "Blocked" },
            "400": errorResponse("Cannot block yourself"),
            "401": errorResponse("Unauthenticated"),
            "404": errorResponse("User not found"),
          },
        },
        delete: {
          summary: "Unblock a user (idempotent)",
          tags: ["Moderation"],
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "204": { description: "Unblocked" },
            "400": errorResponse("Cannot unblock yourself"),
            "401": errorResponse("Unauthenticated"),
          },
        },
      },
      "/v1/me/blocks": {
        get: {
          summary: "List users blocked by the authenticated account",
          tags: ["Moderation"],
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "cursor", in: "query", required: false, schema: { type: "string" } },
            { name: "limit", in: "query", required: false, schema: { type: "integer" } },
          ],
          responses: {
            "200": {
              description: "Blocked users page",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/BlockedUserListResponse" },
                },
              },
            },
            "401": errorResponse("Unauthenticated"),
          },
        },
      },
      "/v1/reports": {
        post: {
          summary: "Report a visible post, comment, or user",
          tags: ["Moderation"],
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/CreateReportInput" } },
            },
          },
          responses: {
            "201": {
              description: "Report created",
              content: {
                "application/json": { schema: { $ref: "#/components/schemas/ReportResponse" } },
              },
            },
            "200": {
              description: "Report already submitted (repeat report)",
              content: {
                "application/json": { schema: { $ref: "#/components/schemas/ReportResponse" } },
              },
            },
            "400": errorResponse("Validation failed or self-report rejected"),
            "401": errorResponse("Unauthenticated"),
            "404": errorResponse("Reported target not found or not visible"),
          },
        },
      },
      "/v1/me/export": {
        get: {
          summary: "Export authenticated user's Circle data as JSON",
          tags: ["Account"],
          security: [{ bearerAuth: [] }],
          responses: {
            "200": {
              description: "JSON export payload",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/AccountExportResponse" },
                },
              },
            },
            "401": errorResponse("Unauthenticated"),
            "403": errorResponse("Account deleting or onboarding required"),
          },
        },
      },
    },
  };
}
