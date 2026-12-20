const test = require("node:test");
const assert = require("node:assert/strict");
const { detectImageMimeFromBuffer } = require("../middlewares/upload");
const { validateObjectId } = require("../middlewares/validate");
const { extractToken, authorize } = require("../middlewares/auth");

test("detectImageMimeFromBuffer accepts valid JPEG, PNG, and WebP magic bytes", () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const webp = Buffer.from("RIFF1234WEBP");

  assert.equal(detectImageMimeFromBuffer(jpeg), "image/jpeg");
  assert.equal(detectImageMimeFromBuffer(png), "image/png");
  assert.equal(detectImageMimeFromBuffer(webp), "image/webp");
});

test("detectImageMimeFromBuffer rejects spoofed text or executable content", () => {
  const text = Buffer.from("<!DOCTYPE html><script>alert(1)</script>");
  const shortBuf = Buffer.from([0xff, 0xd8]);
  assert.equal(detectImageMimeFromBuffer(text), null);
  assert.equal(detectImageMimeFromBuffer(shortBuf), null);
});

test("validateObjectId rejects invalid IDs with 400 and passes valid ObjectIds", () => {
  const mw = validateObjectId("id");
  let statusCode = null;
  let body = null;
  let nextCalled = false;

  mw(
    { params: { id: "not-an-object-id" } },
    {
      status(code) {
        statusCode = code;
        return this;
      },
      json(payload) {
        body = payload;
      },
    },
    () => {
      nextCalled = true;
    }
  );

  assert.equal(statusCode, 400);
  assert.equal(body.success, false);
  assert.equal(nextCalled, false);

  nextCalled = false;
  mw(
    { params: { id: "507f1f77bcf86cd799439011" } },
    { status() { return this; }, json() {} },
    () => {
      nextCalled = true;
    }
  );
  assert.equal(nextCalled, true);
});

test("extractToken reads Bearer header and token cookie", () => {
  assert.equal(
    extractToken({ headers: { authorization: "Bearer abc.def.ghi" } }),
    "abc.def.ghi"
  );
  assert.equal(
    extractToken({ headers: { cookie: "foo=bar; token=xyz123" } }),
    "xyz123"
  );
  assert.equal(extractToken({ headers: {} }), null);
});

test("authorize enforces role-based access control", () => {
  const adminOnly = authorize("admin");
  let status = null;
  let nextCalled = false;

  adminOnly(
    { user: { role: "citizen" } },
    { status(c) { status = c; return this; }, json() {} },
    () => { nextCalled = true; }
  );
  assert.equal(status, 403);
  assert.equal(nextCalled, false);

  adminOnly(
    { user: { role: "admin" } },
    { status() { return this; }, json() {} },
    () => { nextCalled = true; }
  );
  assert.equal(nextCalled, true);
});
