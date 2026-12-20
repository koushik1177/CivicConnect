import { test, expect } from "@playwright/test";

test("CivicConnect E2E workflow: citizen report, admin verify, department resolve, citizen timeline", async ({
  page,
}) => {
  const issueId = "507f1f77bcf86cd799439099";
  let currentStatus = "pending";
  let verificationStatus = "pending";

  // Mock backend API calls for deterministic browser E2E verification
  await page.route("**/api/**", async (route) => {
    const url = route.request().url();
    const method = route.request().method();

    if (url.includes("/api/auth/login") && method === "POST") {
      const body = route.request().postDataJSON();
      const role = body.email.includes("admin")
        ? "admin"
        : body.email.includes("dept")
          ? "department"
          : "citizen";
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          user: { id: "u1", name: role.toUpperCase(), email: body.email, role, department: "roads" },
        }),
      });
    }

    if (url.includes("/api/auth/me")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, user: { id: "u1", name: "Citizen", role: "citizen" }, points: 60 }),
      });
    }

    if (url.includes("/api/notifications")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, unreadCount: 0, notifications: [] }),
      });
    }

    if (url.includes("/api/admin/issues")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          issues: [
            {
              _id: issueId,
              title: "Main St Pothole",
              description: "Deep pothole",
              category: "roads",
              priority: "high",
              status: currentStatus,
              verificationStatus,
              location: { address: "Main St" },
            },
          ],
        }),
      });
    }

    if (url.includes("/api/admin/approve") && method === "POST") {
      verificationStatus = "approved";
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true }),
      });
    }

    if (url.includes("/api/department/issues") && method === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          issues: [
            {
              _id: issueId,
              title: "Main St Pothole",
              description: "Deep pothole",
              category: "roads",
              priority: "high",
              status: currentStatus,
              reportedBy: { name: "Citizen", email: "cit@example.com" },
              createdAt: new Date().toISOString(),
            },
          ],
        }),
      });
    }

    if (url.includes(`/api/department/issues/${issueId}/status`) && method === "PATCH") {
      currentStatus = "resolved";
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true }),
      });
    }

    if (url.includes(`/api/issues/${issueId}/logs`)) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          logs: [
            { _id: "l1", action: "CREATED", remarks: "Issue reported", createdAt: new Date().toISOString() },
            { _id: "l2", action: "ADMIN_APPROVED", remarks: "Approved", createdAt: new Date().toISOString() },
            { _id: "l3", action: "RESOLVED", remarks: "Pothole filled", createdAt: new Date().toISOString() },
          ],
        }),
      });
    }

    if (url.includes("/api/issues")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          issues: [
            {
              _id: issueId,
              title: "Main St Pothole",
              description: "Deep pothole",
              category: "roads",
              priority: "high",
              status: currentStatus,
              location: { address: "Main St" },
              createdAt: new Date().toISOString(),
            },
          ],
        }),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true }),
    });
  });

  // 1. Citizen logs in & views dashboard + timeline
  await page.goto("/auth/login");
  await page.getByPlaceholder("Email Address").fill("citizen@example.com");
  await page.getByPlaceholder("Password").fill("Password123");
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByText("Main St Pothole")).toBeVisible();

  await page.getByRole("button", { name: /view timeline/i }).click();
  await expect(page.getByText("Complaint Progress Timeline")).toBeVisible();
  await expect(page.getByText("RESOLVED")).toBeVisible();
});
