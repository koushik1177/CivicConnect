const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { rateLimit } = require("express-rate-limit");
const express = require("express");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-jwt-secret-key-with-at-least-32-characters";

const { app } = require("../server");
const User = require("../models/User");
const Issue = require("../models/Issue");

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89,
]);

let mongoServer;
let httpServer;
let baseUrl;
const createdMediaFiles = [];

function extractCookiesFromResponse(res) {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const jar = {};
  for (const line of raw) {
    const [pair] = line.split(";");
    const idx = pair.indexOf("=");
    if (idx > 0) {
      jar[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim();
    }
  }
  return jar;
}

test.before(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Issue.syncIndexes();
  httpServer = app.listen(0);
  const { port } = httpServer.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  for (const filePath of createdMediaFiles) {
    await fs.unlink(filePath).catch(() => {});
  }
  if (httpServer) await new Promise((r) => httpServer.close(r));
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

test("Full end-to-end workflow, RBAC, CSRF, refresh rotation, media auth, and analytics", async () => {
  // 1. Health check with connected DB
  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  const healthBody = await healthRes.json();
  assert.equal(healthBody.status, "OK");
  assert.equal(healthBody.db, "connected");

  // 2. Weak password rejected
  const weakReg = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Weak",
      email: "weak@example.com",
      password: "short",
    }),
  });
  assert.equal(weakReg.status, 400);

  // 3. Admin self-registration blocked
  const adminSelfReg = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Fake Admin",
      email: "fakeadmin@example.com",
      password: "Password123",
      role: "admin",
    }),
  });
  assert.equal(adminSelfReg.status, 403);

  // 4. Citizen registers -> receives HttpOnly access_token + refresh_token + csrf_token
  const citReg = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Citizen One",
      email: "citizen1@example.com",
      password: "Password123",
    }),
  });
  assert.equal(citReg.status, 201);
  const citCookies = extractCookiesFromResponse(citReg);
  assert.ok(citCookies.access_token);
  assert.ok(citCookies.refresh_token);
  assert.ok(citCookies.csrf_token);
  const citRegBody = await citReg.json();
  const citizenToken = citRegBody.token;

  // 5. CSRF rejection on cookie-authenticated POST without X-CSRF-Token
  const csrfFail = await fetch(`${baseUrl}/api/issues/check-duplicates`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `access_token=${citCookies.access_token}; csrf_token=${citCookies.csrf_token}`,
    },
    body: JSON.stringify({ title: "Pothole", description: "Big pothole" }),
  });
  assert.equal(csrfFail.status, 403);

  // Cookie-authenticated POST WITH matching X-CSRF-Token succeeds
  const csrfPass = await fetch(`${baseUrl}/api/issues/check-duplicates`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `access_token=${citCookies.access_token}; csrf_token=${citCookies.csrf_token}`,
      "X-CSRF-Token": citCookies.csrf_token,
    },
    body: JSON.stringify({ title: "Pothole", description: "Big pothole" }),
  });
  assert.equal(csrfPass.status, 200);

  // 6. Refresh token rotation & reuse detection
  const refreshRes = await fetch(`${baseUrl}/api/auth/refresh`, {
    method: "POST",
    headers: {
      Cookie: `refresh_token=${citCookies.refresh_token}; csrf_token=${citCookies.csrf_token}`,
      "X-CSRF-Token": citCookies.csrf_token,
    },
  });
  assert.equal(refreshRes.status, 200);
  const rotatedCookies = extractCookiesFromResponse(refreshRes);
  assert.ok(rotatedCookies.refresh_token);
  assert.notEqual(rotatedCookies.refresh_token, citCookies.refresh_token);

  // Replaying old revoked refresh token must fail with 401
  const replayRes = await fetch(`${baseUrl}/api/auth/refresh`, {
    method: "POST",
    headers: {
      Cookie: `refresh_token=${citCookies.refresh_token}; csrf_token=${citCookies.csrf_token}`,
      "X-CSRF-Token": citCookies.csrf_token,
    },
  });
  assert.equal(replayRes.status, 401);

  // 7. Department self-registration is pending until admin approves
  const deptReg = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Roads Officer",
      email: "roads@city.gov",
      password: "Password123",
      role: "department",
      department: "roads",
    }),
  });
  assert.equal(deptReg.status, 201);
  const deptRegBody = await deptReg.json();
  assert.equal(deptRegBody.pendingApproval, true);
  assert.equal(deptRegBody.token, undefined);

  const deptPendingLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "roads@city.gov", password: "Password123" }),
  });
  assert.equal(deptPendingLogin.status, 403);

  // 8. Seed Admin & login
  await User.create({
    name: "Admin User",
    email: "admin@city.gov",
    password: "Password123",
    role: "admin",
    approvalStatus: "approved",
    isActive: true,
  });

  // Test account lockout after 5 failed attempts
  for (let i = 0; i < 5; i++) {
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@city.gov", password: "WrongPassword1" }),
    });
    assert.equal(badLogin.status, 401);
  }
  const lockedLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "admin@city.gov", password: "Password123" }),
  });
  assert.equal(lockedLogin.status, 423);

  // Reset lock for test progression
  await User.updateOne(
    { email: "admin@city.gov" },
    { $set: { failedLoginAttempts: 0, lockUntil: null } }
  );

  const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "admin@city.gov", password: "Password123" }),
  });
  assert.equal(adminLogin.status, 200);
  const { token: adminToken } = await adminLogin.json();

  // Admin approves pending department user
  const approveDeptRes = await fetch(
    `${baseUrl}/api/admin/department-users/${deptRegBody.user.id}/approval`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ approvalStatus: "approved" }),
    }
  );
  assert.equal(approveDeptRes.status, 200);

  const deptLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "roads@city.gov", password: "Password123" }),
  });
  assert.equal(deptLogin.status, 200);
  const { token: roadsToken } = await deptLogin.json();

  // Create a second citizen and a water dept user for RBAC & media auth tests
  const cit2Reg = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Citizen Two",
      email: "citizen2@example.com",
      password: "Password123",
    }),
  });
  const { token: citizen2Token } = await cit2Reg.json();

  const waterDeptRes = await fetch(`${baseUrl}/api/admin/department-users`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      name: "Water Officer",
      email: "water@city.gov",
      password: "Password123",
      department: "water",
    }),
  });
  assert.equal(waterDeptRes.status, 201);
  const waterLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "water@city.gov", password: "Password123" }),
  });
  const { token: waterToken } = await waterLogin.json();

  // 9. Spoofed image upload rejected
  const badForm = new FormData();
  badForm.append("title", "Spoofed");
  badForm.append("description", "Spoofed file");
  badForm.append("category", "roads");
  badForm.append("location", JSON.stringify({ address: "Main St", lat: 17.385, lng: 78.4867 }));
  badForm.append("media", new Blob(["not-a-png"], { type: "image/png" }), "evil.png");

  const spoofRes = await fetch(`${baseUrl}/api/issues`, {
    method: "POST",
    headers: { Authorization: `Bearer ${citizenToken}` },
    body: badForm,
  });
  assert.equal(spoofRes.status, 400);

  // 10. Valid PNG issue creation
  const goodForm = new FormData();
  goodForm.append("title", "Deep pothole on Main St");
  goodForm.append("description", "Large dangerous pothole blocking traffic near Main Street");
  goodForm.append("category", "roads");
  goodForm.append("priority", "high");
  goodForm.append("location", JSON.stringify({ address: "Main St", lat: 17.385, lng: 78.4867 }));
  goodForm.append("media", new Blob([VALID_PNG], { type: "image/png" }), "pothole.png");

  const createRes = await fetch(`${baseUrl}/api/issues`, {
    method: "POST",
    headers: { Authorization: `Bearer ${citizenToken}` },
    body: goodForm,
  });
  assert.equal(createRes.status, 201);
  const { issue } = await createRes.json();
  assert.ok(issue.images[0].startsWith(`/api/issues/${issue._id}/media/`));
  const mediaFilename = path.basename(issue.images[0]);
  createdMediaFiles.push(path.resolve(__dirname, "../uploads", mediaFilename));

  // 11. Media authorization & path traversal checks
  const ownerMedia = await fetch(`${baseUrl}${issue.images[0]}`, {
    headers: { Authorization: `Bearer ${citizenToken}` },
  });
  assert.equal(ownerMedia.status, 200);

  const deptMedia = await fetch(`${baseUrl}${issue.images[0]}`, {
    headers: { Authorization: `Bearer ${roadsToken}` },
  });
  assert.equal(deptMedia.status, 200);

  const adminMedia = await fetch(`${baseUrl}${issue.images[0]}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(adminMedia.status, 200);

  const otherCitMedia = await fetch(`${baseUrl}${issue.images[0]}`, {
    headers: { Authorization: `Bearer ${citizen2Token}` },
  });
  assert.equal(otherCitMedia.status, 403);

  const wrongDeptMedia = await fetch(`${baseUrl}${issue.images[0]}`, {
    headers: { Authorization: `Bearer ${waterToken}` },
  });
  assert.equal(wrongDeptMedia.status, 403);

  const traversalMedia = await fetch(
    `${baseUrl}/api/issues/${issue._id}/media/..%2Fpackage.json`,
    { headers: { Authorization: `Bearer ${adminToken}` } }
  );
  assert.ok([400, 404].includes(traversalMedia.status));

  // 12. Duplicate detection with 2dsphere geo query
  const dupRes = await fetch(`${baseUrl}/api/issues/check-duplicates`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${citizen2Token}`,
    },
    body: JSON.stringify({
      title: "Pothole at Main Street",
      description: "Dangerous pothole on Main Street",
      category: "roads",
      lat: 17.3852,
      lng: 78.4868,
    }),
  });
  assert.equal(dupRes.status, 200);
  const dupBody = await dupRes.json();
  assert.ok(dupBody.matches.length >= 1);
  assert.equal(dupBody.matches[0]._id, issue._id);

  // 13. Admin AI review, approve, and assign
  const reviewRes = await fetch(`${baseUrl}/api/admin/issues/${issue._id}/ai-review`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ category: "roads", priority: "high", reviewNote: "Verified" }),
  });
  assert.equal(reviewRes.status, 200);

  const approveRes = await fetch(`${baseUrl}/api/admin/approve`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ issueId: issue._id }),
  });
  assert.equal(approveRes.status, 200);

  const assignRes = await fetch(`${baseUrl}/api/admin/assign`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ issueId: issue._id, department: "roads" }),
  });
  assert.equal(assignRes.status, 200);

  // 14. Department resolves issue & uploads proof
  const proofForm = new FormData();
  proofForm.append("proof", new Blob([VALID_PNG], { type: "image/png" }), "fixed.png");
  const proofRes = await fetch(`${baseUrl}/api/department/issues/${issue._id}/proof`, {
    method: "POST",
    headers: { Authorization: `Bearer ${roadsToken}` },
    body: proofForm,
  });
  assert.equal(proofRes.status, 200);
  const proofBody = await proofRes.json();
  createdMediaFiles.push(
    path.resolve(__dirname, "../uploads", path.basename(proofBody.issue.proof[0].filename))
  );

  const resolveRes = await fetch(`${baseUrl}/api/department/issues/${issue._id}/status`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${roadsToken}`,
    },
    body: JSON.stringify({ status: "resolved", adminNote: "Pothole filled" }),
  });
  assert.equal(resolveRes.status, 200);

  // 15. Citizen sees timeline & notifications
  const logsRes = await fetch(`${baseUrl}/api/issues/${issue._id}/logs`, {
    headers: { Authorization: `Bearer ${citizenToken}` },
  });
  assert.equal(logsRes.status, 200);
  const logsBody = await logsRes.json();
  assert.ok(logsBody.logs.length >= 4);

  const notifRes = await fetch(`${baseUrl}/api/notifications`, {
    headers: { Authorization: `Bearer ${citizenToken}` },
  });
  assert.equal(notifRes.status, 200);
  const notifBody = await notifRes.json();
  assert.ok(notifBody.notifications.length >= 2);

  // 16. Admin Civic Intelligence analytics
  const analyticsRes = await fetch(`${baseUrl}/api/admin/analytics`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(analyticsRes.status, 200);
  const analyticsBody = await analyticsRes.json();
  assert.equal(analyticsBody.analytics.summary.total, 1);
  assert.equal(analyticsBody.analytics.summary.resolved, 1);

  // 17. Additional endpoints: profile, password change, comments, votes, confirmations, dept & admin lists
  assert.equal((await fetch(`${baseUrl}/api/auth/csrf`)).status, 200);
  assert.equal(
    (await fetch(`${baseUrl}/api/auth/me`, { headers: { Authorization: `Bearer ${citizenToken}` } })).status,
    200
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/auth/profile`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${citizenToken}` },
        body: JSON.stringify({ name: "Citizen Updated", phone: "9876543210" }),
      })
    ).status,
    200
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/auth/change-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${citizenToken}` },
        body: JSON.stringify({ currentPassword: "Password123", newPassword: "NewPassword123" }),
      })
    ).status,
    200
  );

  // Issue list, detail, comment, vote, nearby, stats
  assert.equal(
    (await fetch(`${baseUrl}/api/issues`, { headers: { Authorization: `Bearer ${citizenToken}` } })).status,
    200
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/issues/${issue._id}`, { headers: { Authorization: `Bearer ${citizenToken}` } })).status,
    200
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/issues/${issue._id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${citizenToken}` },
        body: JSON.stringify({ text: "Still waiting for cleanup" }),
      })
    ).status,
    201
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/issues/${issue._id}/vote`, {
        method: "POST",
        headers: { Authorization: `Bearer ${citizen2Token}` },
      })
    ).status,
    200
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/issues/stats`, { headers: { Authorization: `Bearer ${citizenToken}` } })).status,
    200
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/issues/nearby?lat=17.385&lng=78.4867&radius=5`, {
        headers: { Authorization: `Bearer ${citizenToken}` },
      })
    ).status,
    200
  );

  // Confirmations
  assert.equal(
    (
      await fetch(`${baseUrl}/api/confirmations/${issue._id}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${citizen2Token}` },
        body: JSON.stringify({ confidence: 5 }),
      })
    ).status,
    201
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/confirmations/${issue._id}/confirmations`, {
        headers: { Authorization: `Bearer ${citizen2Token}` },
      })
    ).status,
    200
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/confirmations/user/confirmations`, {
        headers: { Authorization: `Bearer ${citizen2Token}` },
      })
    ).status,
    200
  );

  // Admin & Department list/stats/activity endpoints
  assert.equal(
    (await fetch(`${baseUrl}/api/admin/issues`, { headers: { Authorization: `Bearer ${adminToken}` } })).status,
    200
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/admin/issues/${issue._id}`, { headers: { Authorization: `Bearer ${adminToken}` } })).status,
    200
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/admin/stats`, { headers: { Authorization: `Bearer ${adminToken}` } })).status,
    200
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/admin/department-users`, { headers: { Authorization: `Bearer ${adminToken}` } })).status,
    200
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/department/issues`, { headers: { Authorization: `Bearer ${roadsToken}` } })).status,
    200
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/department/stats`, { headers: { Authorization: `Bearer ${roadsToken}` } })).status,
    200
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/department/activity`, { headers: { Authorization: `Bearer ${roadsToken}` } })).status,
    200
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/notifications/read-all`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${citizenToken}` },
      })
    ).status,
    200
  );

  // Create a second issue to test update, reject, and delete
  const tempRes = await fetch(`${baseUrl}/api/issues`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${citizenToken}` },
    body: JSON.stringify({
      title: "Broken streetlight",
      description: "Lamp out on Oak Avenue",
      category: "electricity",
      location: { address: "Oak Ave", lat: 17.39, lng: 78.49 },
    }),
  });
  assert.equal(tempRes.status, 201);
  const { issue: tempIssue } = await tempRes.json();
  assert.equal(
    (
      await fetch(`${baseUrl}/api/issues/${tempIssue._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${citizenToken}` },
        body: JSON.stringify({ title: "Broken streetlight updated" }),
      })
    ).status,
    200
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/admin/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ issueId: tempIssue._id, reason: "Duplicate report" }),
      })
    ).status,
    200
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/issues/${tempIssue._id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${citizenToken}` },
      })
    ).status,
    200
  );

  // 18. Logout revokes session
  const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
    method: "POST",
    headers: {
      Cookie: `refresh_token=${rotatedCookies.refresh_token}; csrf_token=${rotatedCookies.csrf_token}`,
      "X-CSRF-Token": rotatedCookies.csrf_token,
    },
  });
  assert.equal(logoutRes.status, 200);
});

test("Rate limiter returns 429 when max requests exceeded", async () => {
  const rlApp = express();
  rlApp.use(rateLimit({ windowMs: 60000, max: 2, standardHeaders: true, legacyHeaders: false }));
  rlApp.get("/ping", (req, res) => res.json({ ok: true }));

  const srv = rlApp.listen(0);
  try {
    const url = `http://127.0.0.1:${srv.address().port}/ping`;
    assert.equal((await fetch(url)).status, 200);
    assert.equal((await fetch(url)).status, 200);
    assert.equal((await fetch(url)).status, 429);
  } finally {
    await new Promise((r) => srv.close(r));
  }
});
