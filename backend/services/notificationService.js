const nodemailer = require("nodemailer");
const Notification = require("../models/Notification");
const User = require("../models/User");

function getSmtpConfig() {
  const user = process.env.SMTP_USER || process.env.EMAIL_USER;
  const pass = process.env.SMTP_PASS || process.env.EMAIL_PASS;
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = process.env.SMTP_SECURE === "true" || port === 465;

  if (!user || !pass) return null;

  if (host) {
    return { host, port, secure, auth: { user, pass } };
  }
  return { service: "gmail", auth: { user, pass } };
}

function createTransporter(mailer = nodemailer) {
  const config = getSmtpConfig();
  if (!config) return null;
  return mailer.createTransport(config);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildEmailContent(type, data = {}) {
  const title = escapeHtml(data.title || "Civic Issue");
  const dept = escapeHtml(data.department || "Assigned Department");
  const reason = escapeHtml(data.reason || "No reason specified");

  const templates = {
    ISSUE_APPROVED: {
      subject: `Issue Approved: ${title}`,
      html: `<p>Your reported issue <strong>${title}</strong> has been approved and queued for the <strong>${dept}</strong> department.</p>`,
    },
    ISSUE_REJECTED: {
      subject: `Issue Update: ${title}`,
      html: `<p>Your reported issue <strong>${title}</strong> was rejected. Reason: ${reason}</p>`,
    },
    ISSUE_ASSIGNED: {
      subject: `Issue Assigned: ${title}`,
      html: `<p>Your issue <strong>${title}</strong> has been assigned to the <strong>${dept}</strong> department.</p>`,
    },
    ISSUE_IN_PROGRESS: {
      subject: `Work In Progress: ${title}`,
      html: `<p>Work has started on your reported issue <strong>${title}</strong>.</p>`,
    },
    ISSUE_RESOLVED: {
      subject: `Issue Resolved: ${title}`,
      html: `<p>Your reported issue <strong>${title}</strong> has been marked as resolved.</p>`,
    },
    DEPARTMENT_ASSIGNED: {
      subject: `New Department Assignment: ${title}`,
      html: `<p>An issue (<strong>${title}</strong>) has been assigned to your department (<strong>${dept}</strong>).</p>`,
    },
    ADMIN_HIGH_PRIORITY: {
      subject: `High-Priority Complaint Reported: ${title}`,
      html: `<p>A high-priority complaint <strong>${title}</strong> was submitted and requires attention.</p>`,
    },
    ADMIN_UNRESOLVED_ALERT: {
      subject: `Unresolved Complaint Alert: ${title}`,
      html: `<p>Complaint <strong>${title}</strong> has remained unresolved and requires administrative follow-up.</p>`,
    },
  };

  return (
    templates[type] || {
      subject: "CivicConnect AI Update",
      html: `<p>You have a new update regarding <strong>${title}</strong>.</p>`,
    }
  );
}

/**
 * Create a deduplicated in-app notification and optionally send an SMTP email.
 * Never throws so complaint workflows cannot be broken by notification/email failures.
 */
async function dispatchNotification({
  recipientId,
  recipientEmail,
  issueId = null,
  type,
  title,
  message,
  dedupeKey,
  emailData = {},
  mailer = nodemailer,
}) {
  if (!recipientId || !type || !dedupeKey) {
    return { created: false, emailStatus: "skipped" };
  }

  try {
    const existing = await Notification.findOne({ dedupeKey }).lean();
    if (existing) {
      return { created: false, duplicate: true, notification: existing };
    }

    let emailStatus = "skipped";
    const transporter = recipientEmail ? createTransporter(mailer) : null;
    if (transporter && recipientEmail) {
      try {
        const template = buildEmailContent(type, emailData);
        await transporter.sendMail({
          from: process.env.SMTP_FROM || process.env.SMTP_USER || process.env.EMAIL_USER,
          to: recipientEmail,
          subject: template.subject,
          html: template.html,
        });
        emailStatus = "sent";
      } catch (mailErr) {
        console.warn("SMTP delivery failed (non-fatal):", mailErr.message);
        emailStatus = "failed";
      }
    }

    const notification = await Notification.create({
      recipient: recipientId,
      issueId,
      type,
      title,
      message,
      emailStatus,
      dedupeKey,
    });

    return { created: true, emailStatus, notification };
  } catch (err) {
    // Handle race-condition duplicate key (11000) or any DB error gracefully
    if (err && err.code === 11000) {
      return { created: false, duplicate: true };
    }
    console.warn("Notification dispatch error (non-fatal):", err.message);
    return { created: false, error: err.message };
  }
}

async function notifyCitizenStatusChange(issue, newStatus, extra = {}) {
  try {
    const citizenId = issue.reportedBy?._id || issue.reportedBy;
    if (!citizenId) return;

    let citizenEmail = issue.reportedBy?.email;
    if (!citizenEmail) {
      const u = await User.findById(citizenId).select("email").lean();
      citizenEmail = u?.email;
    }

    const typeMap = {
      approved: "ISSUE_APPROVED",
      rejected: "ISSUE_REJECTED",
      assigned: "ISSUE_ASSIGNED",
      in_progress: "ISSUE_IN_PROGRESS",
      resolved: "ISSUE_RESOLVED",
    };
    const type = typeMap[newStatus] || "ISSUE_IN_PROGRESS";

    const messageMap = {
      approved: `Your complaint "${issue.title}" was approved and routed to ${issue.department || issue.category}.`,
      rejected: `Your complaint "${issue.title}" was rejected.${extra.reason ? ` Reason: ${extra.reason}` : ""}`,
      assigned: `Your complaint "${issue.title}" was assigned to the ${issue.department || issue.category} department.`,
      in_progress: `Work is now in progress on your complaint "${issue.title}".`,
      resolved: `Your complaint "${issue.title}" has been marked as resolved.`,
    };

    const dedupeKey = `citizen:${citizenId}:${issue._id}:${type}:${newStatus}`;
    await dispatchNotification({
      recipientId: citizenId,
      recipientEmail: citizenEmail,
      issueId: issue._id,
      type,
      title: `Complaint ${newStatus.replace("_", " ")}`,
      message: messageMap[newStatus] || `Status updated to ${newStatus}`,
      dedupeKey,
      emailData: {
        title: issue.title,
        department: issue.department || issue.category,
        reason: extra.reason || issue.rejectionReason,
      },
    });
  } catch (err) {
    console.warn("notifyCitizenStatusChange failed (non-fatal):", err.message);
  }
}

async function notifyDepartmentAssignment(issue) {
  try {
    const dept = issue.department || issue.category;
    const targets = [];

    if (issue.assignedTo) {
      const assignee = await User.findById(issue.assignedTo).select("_id email").lean();
      if (assignee) targets.push(assignee);
    } else if (dept) {
      const deptUsers = await User.find({
        role: "department",
        department: dept,
        isActive: true,
        approvalStatus: "approved",
      })
        .select("_id email")
        .lean();
      targets.push(...deptUsers);
    }

    for (const user of targets) {
      await dispatchNotification({
        recipientId: user._id,
        recipientEmail: user.email,
        issueId: issue._id,
        type: "DEPARTMENT_ASSIGNED",
        title: "New Issue Assigned",
        message: `Complaint "${issue.title}" (${issue.priority} priority) has been assigned to ${dept}.`,
        dedupeKey: `dept:${user._id}:${issue._id}:DEPARTMENT_ASSIGNED`,
        emailData: { title: issue.title, department: dept },
      });
    }
  } catch (err) {
    console.warn("notifyDepartmentAssignment failed (non-fatal):", err.message);
  }
}

async function notifyAdminsImportantIssue(issue, type = "ADMIN_HIGH_PRIORITY") {
  try {
    const admins = await User.find({ role: "admin", isActive: true })
      .select("_id email")
      .lean();

    for (const admin of admins) {
      await dispatchNotification({
        recipientId: admin._id,
        recipientEmail: admin.email,
        issueId: issue._id,
        type,
        title:
          type === "ADMIN_UNRESOLVED_ALERT"
            ? "Unresolved Complaint Alert"
            : "High-Priority Complaint",
        message:
          type === "ADMIN_UNRESOLVED_ALERT"
            ? `Complaint "${issue.title}" has been unresolved for an extended period.`
            : `High-priority complaint "${issue.title}" was reported in ${issue.category}.`,
        dedupeKey: `admin:${admin._id}:${issue._id}:${type}`,
        emailData: { title: issue.title, department: issue.department || issue.category },
      });
    }
  } catch (err) {
    console.warn("notifyAdminsImportantIssue failed (non-fatal):", err.message);
  }
}

module.exports = {
  createTransporter,
  buildEmailContent,
  dispatchNotification,
  notifyCitizenStatusChange,
  notifyDepartmentAssignment,
  notifyAdminsImportantIssue,
};
