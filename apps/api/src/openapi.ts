import {
  careCommit,
  householdCommand,
  change,
  operation,
  toJsonSchema,
  credentials,
  identityBegin,
  identityFinish,
  familyAction,
} from "@medora/contracts";
const ownerHeader = {
  in: "header",
  name: "X-Medora-Owner",
  required: true,
  schema: { type: "string" },
  description: "Account expected by this client",
};
const session = [{ session: [] }];
const response = (description: string) => ({ description });
const jsonBody = (schema: unknown) => ({
  required: true,
  content: { "application/json": { schema } },
});
const binary = { type: "string", format: "binary" };
export const contract = {
  openapi: "3.1.0",
  info: { title: "Medora incremental care", version: "2.0.0" },
  components: {
    securitySchemes: {
      session: { type: "apiKey", in: "cookie", name: "__Host-medora_session" },
    },
  },
  paths: {
    "/api/v2/household": {
      get: {
        security: session,
        parameters: [ownerHeader],
        responses: { "200": response("Household memberships and invitations") },
      },
      post: {
        security: session,
        parameters: [ownerHeader],
        requestBody: jsonBody(toJsonSchema(householdCommand)),
        responses: {
          "200": response("Household action"),
          "403": response("Outside grant"),
        },
      },
    },
    "/api/v2/care": {
      get: {
        security: session,
        parameters: [ownerHeader],
        responses: {
          "200": response("Account care document"),
          "304": response("Unchanged"),
        },
      },
      post: {
        security: session,
        parameters: [ownerHeader],
        requestBody: jsonBody(toJsonSchema(careCommit)),
        responses: {
          "200": response("Committed or replayed"),
          "400": response("Invalid care change"),
          "409": response("Stale revision or operation reused"),
        },
      },
    },
    "/api/v2/health": {
      get: {
        responses: {
          "200": response("Database schema reachable (exempt from maintenance mode)"),
          "503": response("Service unavailable"),
        },
      },
    },
    "/api/v2/product-writer": {
      get: {
        responses: {
          "200": response("Active writer mode and registration availability"),
        },
      },
    },
    "/api/v2/openapi.json": {
      get: {
        responses: { "200": response("OpenAPI 3.1 contract") },
      },
    },
    "/api/v2/profile": {
      get: {
        security: session,
        responses: { "200": response("Signed-in account profile and scope") },
      },
    },
    "/api/v2/config": {
      get: {
        responses: {
          "200": response("VAPID public key when reminders are enabled"),
          "503": response("Reminders unconfigured or writer inactive"),
        },
      },
    },
    "/api/v2/reminders": {
      get: { responses: { "200": response("Device reminder registration status") } },
      put: { responses: { "200": response("Update device reminder schedule") } },
    },
    "/api/v2/reminders/enroll": {
      post: { responses: { "200": response("Enroll push subscription") } },
    },
    "/api/v2/reminders/test": {
      post: { responses: { "200": response("Send test push notification") } },
    },
    "/api/v2/promotion": {
      get: { responses: { "200": response("Active promotion banner") } },
    },
    "/api/v2/promotion/events": {
      post: { responses: { "204": response("Record impression or click") } },
    },
    "/api/v2/promotion/media/{id}": {
      get: { responses: { "200": response("Active promotion media (supports Range)") } },
      head: { responses: { "200": response("Promotion media metadata") } },
    },
    "/api/v2/operations": {
      get: { responses: { "200": response("Public rollout flags and notice") } },
    },
    "/api/v2/operations/activity": {
      post: { responses: { "204": response("Record anonymous app-open counter") } },
    },
    "/api/v2/operations/release": {
      get: { responses: { "200": response("Release notification batch status") } },
    },
    "/api/v2/support": {
      get: { security: session, responses: { "200": response("Caller support tickets") } },
      post: { security: session, responses: { "201": response("Submit support ticket") } },
    },
    "/api/v2/admin/accounts": {
      get: { security: session, responses: { "200": response("List accounts (admin only)") } },
      patch: { security: session, responses: { "200": response("Revoke sessions (recent session + tag)") } },
      delete: { security: session, responses: { "200": response("Delete account (recent session + tag)") } },
    },
    "/api/v2/admin/operations": {
      get: { security: session, responses: { "200": response("Operations dashboard (admin only)") } },
      put: { security: session, responses: { "200": response("Update rollout flags/notice") } },
    },
    "/api/v2/admin/operations/access": {
      get: { security: session, responses: { "200": response("Caller operations role") } },
    },
    "/api/v2/admin/operations/tickets": {
      get: { security: session, responses: { "200": response("Support queue (admin/support)") } },
      put: { security: session, responses: { "200": response("Reply or close ticket") } },
    },
    "/api/v2/admin/operations/export": {
      get: { security: session, responses: { "200": response("Stream redacted NDJSON export") } },
      head: { security: session, responses: { "200": response("Export metadata check") } },
    },
    "/api/v2/admin/promotion": {
      get: { security: session, responses: { "200": response("List campaigns (admin only)") } },
      put: { security: session, responses: { "200": response("Save campaign") } },
      delete: { security: session, responses: { "200": response("Delete campaign") } },
    },
    "/api/v2/admin/promotion/preview": {
      get: { security: session, responses: { "200": response("Preview draft campaign") } },
      put: { security: session, responses: { "200": response("Save preview draft") } },
    },
    "/api/v2/admin/promotion/media": {
      get: { security: session, responses: { "200": response("Media library") } },
      post: { security: session, responses: { "201": response("Upload media asset") } },
      delete: { security: session, responses: { "200": response("Delete unused media asset") } },
    },
    "/api/v2/admin/promotion/media/{id}": {
      get: { security: session, responses: { "200": response("Admin media preview") } },
      head: { security: session, responses: { "200": response("Admin media metadata") } },
    },
    "/api/v2/identity/confirm-email": {
      post: { responses: { "200": response("Confirm registration code and issue grant") } },
    },
    "/api/v2/identity/register": {
      post: { responses: { "200": response("Complete registration with grant") } },
    },
    "/api/v2/session": {
      post: {
        requestBody: jsonBody(toJsonSchema(credentials, { io: "input" })),
        responses: {
          "200": response("Session cookie issued"),
          "401": response("Invalid credentials"),
          "429": response("Rate limited"),
        },
      },
      get: {
        security: session,
        responses: {
          "200": response("Active account identifier"),
          "401": response("Session required"),
        },
      },
      delete: {
        security: session,
        responses: {
          "204": response("Session revoked"),
          "403": response("Invalid origin"),
        },
      },
    },
    "/api/v2/identity/challenges": {
      post: {
        requestBody: jsonBody(toJsonSchema(identityBegin, { io: "input" })),
        responses: {
          "202": response("Challenge accepted"),
          "400": response("Invalid input"),
          "429": response("Rate limited"),
        },
      },
    },
    "/api/v2/identity/verify": {
      post: {
        requestBody: jsonBody(toJsonSchema(identityFinish, { io: "input" })),
        responses: {
          "200": response("Registration or reset completed"),
          "400": response("Code unavailable"),
          "409": response("Account unavailable"),
        },
      },
    },
    "/api/v2/families": {
      parameters: [ownerHeader],
      get: {
        security: session,
        responses: {
          "200": response("Memberships and invitations"),
          "401": response("Session required"),
        },
      },
      post: {
        security: session,
        requestBody: jsonBody(toJsonSchema(familyAction, { io: "input" })),
        responses: {
          "200": response("Scoped action result"),
          "404": response("Resource or permission unavailable"),
          "409": response("Account changed"),
          "429": response("Rate limited"),
        },
      },
    },
    "/api/v2/backups": {
      parameters: [ownerHeader],
      get: {
        security: session,
        responses: {
          "200": response("Ready encrypted archives for this account"),
        },
      },
      post: {
        security: session,
        requestBody: {
          required: true,
          content: { "application/octet-stream": { schema: binary } },
        },
        responses: {
          "200": response("Verified digest and byte count"),
          "400": response("Unknown archive"),
          "409": response("Owner or quota conflict"),
          "413": response("Size limit exceeded"),
        },
      },
    },
    "/api/v2/backups/{id}": {
      parameters: [
        ownerHeader,
        {
          name: "id",
          in: "path",
          required: true,
          schema: { type: "string", pattern: "^[a-f0-9]{64}$" },
        },
      ],
      get: {
        security: session,
        responses: {
          "200": {
            description: "Encrypted backup",
            content: { "application/octet-stream": { schema: binary } },
          },
          "404": response("Archive unavailable"),
          "503": response("Storage or integrity failure"),
        },
      },
    },
    "/api/v2/changes": {
      parameters: [
        {
          in: "header",
          name: "X-Medora-Owner",
          required: true,
          schema: { type: "string" },
          description: "Expected signed-in account for this device queue",
        },
      ],
      get: {
        security: [{ session: [] }],
        parameters: [
          {
            in: "query",
            name: "after",
            schema: { type: "integer", minimum: 0 },
          },
        ],
        responses: {
          "200": {
            description: "Ordered changes",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    changes: { type: "array", items: toJsonSchema(change) },
                  },
                  required: ["changes"],
                },
              },
            },
          },
          "401": { description: "Session required" },
        },
      },
      post: {
        security: [{ session: [] }],
        requestBody: {
          required: true,
          content: { "application/json": { schema: toJsonSchema(operation) } },
        },
        responses: {
          "200": {
            description: "Committed or replayed",
            content: { "application/json": { schema: toJsonSchema(change) } },
          },
          "409": { description: "Revision or generation conflict" },
        },
      },
    },
  },
};
