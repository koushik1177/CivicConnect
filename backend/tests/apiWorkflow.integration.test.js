const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-key-for-ci";

const { app } = require("../server");

function request(server, method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: addr.port,
        path,
        method,
        headers: {
          "Content-Type": "application/json",
          ...headers,
        },
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(data || "{}") });
          } catch {
            resolve({ status: res.statusCode, body: data });
          }
        });
      }
    );
    req.on("error", reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

test("API HTTP contract: health check and protected routes reject unauthenticated requests", async () => {
  const server = app.listen(0);
  try {
    const health = await request(server, "GET", "/api/health");
    assert.equal(health.status, 503);
    assert.equal(health.body.status, "DEGRADED");
    assert.equal(health.body.db, "disconnected");

    const unauthIssues = await request(server, "GET", "/api/issues");
    assert.equal(unauthIssues.status, 401);

    const unauthAdmin = await request(server, "GET", "/api/admin/analytics");
    assert.equal(unauthAdmin.status, 401);

    const unauthNotif = await request(server, "GET", "/api/notifications");
    assert.equal(unauthNotif.status, 401);

    const unauthMedia = await request(
      server,
      "GET",
      "/api/issues/507f1f77bcf86cd799439011/media/test.jpg"
    );
    assert.equal(unauthMedia.status, 401);
  } finally {
    await new Promise((r) => server.close(r));
  }
});
