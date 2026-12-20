const test = require("node:test");
const assert = require("node:assert/strict");
const {
  buildEmailContent,
  dispatchNotification,
} = require("../services/notificationService");
const Notification = require("../models/Notification");

test("buildEmailContent escapes HTML in issue titles", () => {
  const email = buildEmailContent("ISSUE_APPROVED", {
    title: "<script>alert(1)</script>",
    department: "roads",
  });
  assert.ok(!email.html.includes("<script>"));
  assert.ok(email.html.includes("&lt;script&gt;"));
});

test("dispatchNotification deduplicates and handles SMTP failures without throwing", async () => {
  const origFindOne = Notification.findOne;
  const origCreate = Notification.create;

  try {
    // 1. Simulate duplicate notification
    Notification.findOne = () => ({
      lean: async () => ({ _id: "existing-1", dedupeKey: "k1" }),
    });
    const dupRes = await dispatchNotification({
      recipientId: "u1",
      type: "ISSUE_APPROVED",
      title: "Approved",
      message: "Approved",
      dedupeKey: "k1",
    });
    assert.equal(dupRes.created, false);
    assert.equal(dupRes.duplicate, true);

    // 2. Simulate SMTP failure: workflow must still succeed and record emailStatus: 'failed'
    Notification.findOne = () => ({ lean: async () => null });
    Notification.create = async (doc) => ({ _id: "new-1", ...doc });
    process.env.SMTP_HOST = "smtp.invalid";
    process.env.SMTP_USER = "user@example.com";
    process.env.SMTP_PASS = "secret";

    const failingMailer = {
      createTransport: () => ({
        sendMail: async () => {
          throw new Error("SMTP connection refused");
        },
      }),
    };

    const res = await dispatchNotification({
      recipientId: "u1",
      recipientEmail: "citizen@example.com",
      type: "ISSUE_RESOLVED",
      title: "Resolved",
      message: "Your issue was resolved",
      dedupeKey: "k2",
      mailer: failingMailer,
    });

    assert.equal(res.created, true);
    assert.equal(res.emailStatus, "failed");
  } finally {
    Notification.findOne = origFindOne;
    Notification.create = origCreate;
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
  }
});
