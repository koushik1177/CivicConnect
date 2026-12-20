const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "CivicConnect AI API",
    version: "2.0.0",
    description:
      "Production REST API for CivicConnect AI — citizen issue reporting, duplicate detection, Gemini AI classification with human review, department workflows, analytics, and notifications.",
  },
  servers: [{ url: "/api", description: "API Base" }],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      cookieAuth: { type: "apiKey", in: "cookie", name: "access_token" },
    },
  },
  security: [{ bearerAuth: [] }, { cookieAuth: [] }],
  paths: {
    "/health": {
      get: {
        summary: "Health & database connectivity check",
        tags: ["System"],
        responses: { 200: { description: "Healthy" }, 503: { description: "DB disconnected" } },
      },
    },
    "/auth/register": {
      post: {
        summary: "Register citizen or submit pending department account request",
        tags: ["Auth"],
        responses: { 201: { description: "Created" }, 400: { description: "Validation error" }, 409: { description: "Conflict" } },
      },
    },
    "/auth/login": {
      post: {
        summary: "Authenticate and issue HttpOnly access + refresh cookies",
        tags: ["Auth"],
        responses: { 200: { description: "Authenticated" }, 401: { description: "Invalid credentials" }, 423: { description: "Account locked" } },
      },
    },
    "/auth/refresh": {
      post: { summary: "Rotate refresh token and issue fresh access cookie", tags: ["Auth"], responses: { 200: { description: "Refreshed" }, 401: { description: "Invalid/expired" } } },
    },
    "/auth/logout": {
      post: { summary: "Revoke refresh token and clear session cookies", tags: ["Auth"], responses: { 200: { description: "Logged out" } } },
    },
    "/auth/csrf": {
      get: { summary: "Obtain double-submit CSRF token", tags: ["Auth"], responses: { 200: { description: "CSRF token issued" } } },
    },
    "/auth/me": {
      get: { summary: "Get current authenticated user", tags: ["Auth"], responses: { 200: { description: "User profile" } } },
    },
    "/auth/profile": {
      patch: { summary: "Update profile name or phone", tags: ["Auth"], responses: { 200: { description: "Updated" } } },
    },
    "/auth/change-password": {
      post: { summary: "Change current user password", tags: ["Auth"], responses: { 200: { description: "Password changed" } } },
    },
    "/issues": {
      get: { summary: "List role-scoped issues with pagination & sorting", tags: ["Issues"], responses: { 200: { description: "Paginated issues" } } },
      post: { summary: "Create civic complaint with validated images", tags: ["Issues"], responses: { 201: { description: "Issue created" } } },
    },
    "/issues/validate": {
      post: { summary: "Analyze image with Gemini AI and compute SHA-256 hash", tags: ["Issues"], responses: { 200: { description: "AI suggestion or manual fallback" } } },
    },
    "/issues/check-duplicates": {
      post: { summary: "Check unresolved issues via 2dsphere geo, text, and image similarity", tags: ["Issues"], responses: { 200: { description: "Ranked duplicate candidates" } } },
    },
    "/issues/nearby": {
      get: { summary: "Find nearby unresolved issues", tags: ["Issues"], responses: { 200: { description: "Nearby issues" } } },
      post: { summary: "Find nearby unresolved issues", tags: ["Issues"], responses: { 200: { description: "Nearby issues" } } },
    },
    "/issues/stats": {
      get: { summary: "Get role-scoped issue stats", tags: ["Issues"], responses: { 200: { description: "Stats" } } },
    },
    "/issues/{id}": {
      get: { summary: "Get issue detail", tags: ["Issues"], responses: { 200: { description: "Issue detail" }, 403: { description: "Forbidden" }, 404: { description: "Not found" } } },
      put: { summary: "Update issue (role-scoped)", tags: ["Issues"], responses: { 200: { description: "Updated" } } },
      delete: { summary: "Delete issue (owner or admin)", tags: ["Issues"], responses: { 200: { description: "Deleted" } } },
    },
    "/issues/{id}/media/{filename}": {
      get: { summary: "Serve authorized complaint/proof media", tags: ["Issues"], responses: { 200: { description: "Binary image" }, 403: { description: "Forbidden" }, 404: { description: "Not found" } } },
    },
    "/issues/{id}/vote": {
      post: { summary: "Upvote an issue", tags: ["Issues"], responses: { 200: { description: "Vote recorded" } } },
    },
    "/issues/{id}/comments": {
      post: { summary: "Add a comment to an issue", tags: ["Issues"], responses: { 201: { description: "Comment added" } } },
    },
    "/issues/{id}/logs": {
      get: { summary: "Get ActivityLog timeline for an issue", tags: ["Issues"], responses: { 200: { description: "Timeline logs" } } },
    },
    "/confirmations/{id}/confirm": {
      post: { summary: "Add crowd confirmation for an issue", tags: ["Confirmations"], responses: { 201: { description: "Confirmed" } } },
    },
    "/confirmations/{id}/confirmations": {
      get: { summary: "List confirmations for an issue", tags: ["Confirmations"], responses: { 200: { description: "Confirmations" } } },
    },
    "/admin/issues": {
      get: { summary: "List all issues for admin with filters & pagination", tags: ["Admin"], responses: { 200: { description: "Issues list" } } },
    },
    "/admin/issues/{id}": {
      get: { summary: "Get admin issue detail & logs", tags: ["Admin"], responses: { 200: { description: "Issue detail" } } },
    },
    "/admin/issues/{id}/ai-review": {
      patch: { summary: "Confirm or override AI classification", tags: ["Admin"], responses: { 200: { description: "Review saved" } } },
    },
    "/admin/approve": {
      post: { summary: "Approve issue with optional AI override", tags: ["Admin"], responses: { 200: { description: "Approved" } } },
    },
    "/admin/reject": {
      post: { summary: "Reject issue with reason", tags: ["Admin"], responses: { 200: { description: "Rejected" } } },
    },
    "/admin/assign": {
      post: { summary: "Assign issue to department/officer", tags: ["Admin"], responses: { 200: { description: "Assigned" } } },
    },
    "/admin/analytics": {
      get: { summary: "Live Civic Intelligence analytics aggregations", tags: ["Admin"], responses: { 200: { description: "Analytics payload" } } },
    },
    "/admin/department-users": {
      get: { summary: "List department users", tags: ["Admin"], responses: { 200: { description: "Department users" } } },
      post: { summary: "Create approved department user", tags: ["Admin"], responses: { 201: { description: "Created" } } },
    },
    "/admin/department-users/{id}/approval": {
      patch: { summary: "Approve or reject pending department user", tags: ["Admin"], responses: { 200: { description: "Updated" } } },
    },
    "/department/issues": {
      get: { summary: "List issues assigned to officer department", tags: ["Department"], responses: { 200: { description: "Department issues" } } },
    },
    "/department/issues/{id}/status": {
      patch: { summary: "Update department issue status", tags: ["Department"], responses: { 200: { description: "Status updated" } } },
    },
    "/department/issues/{id}/proof": {
      post: { summary: "Upload completion proof images", tags: ["Department"], responses: { 200: { description: "Proof uploaded" } } },
    },
    "/notifications": {
      get: { summary: "Get notification history & unread count", tags: ["Notifications"], responses: { 200: { description: "Notifications" } } },
    },
    "/notifications/read-all": {
      patch: { summary: "Mark all notifications as read", tags: ["Notifications"], responses: { 200: { description: "Marked read" } } },
    },
    "/notifications/{id}/read": {
      patch: { summary: "Mark single notification as read", tags: ["Notifications"], responses: { 200: { description: "Marked read" } } },
    },
  },
};

module.exports = openApiSpec;
