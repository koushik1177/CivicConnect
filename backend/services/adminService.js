const User = require("../models/User");
const Issue = require("../models/Issue");
const ActivityLog = require("../models/ActivityLog");
const AppError = require("../utils/AppError");
const notificationService = require("./notificationService");
const {
  VALID_CATEGORIES,
  VALID_PRIORITIES,
  sanitizeText,
  isStrongPassword,
  PASSWORD_POLICY_MESSAGE,
} = require("../middlewares/validate");

async function getIssuesForAdmin(query = {}) {
  const { status, priority, category, verificationStatus } = query;
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 100));
  const sortField = ["createdAt", "priority", "status", "confirmationCount"].includes(query.sortBy)
    ? query.sortBy
    : "createdAt";
  const sortDir = query.sortOrder === "asc" ? 1 : -1;

  const filter = {};
  if (status) filter.status = String(status).toLowerCase();
  if (priority) filter.priority = String(priority).toLowerCase();
  if (category) filter.category = String(category).toLowerCase();
  if (verificationStatus) filter.verificationStatus = verificationStatus;

  const skip = (page - 1) * limit;
  const [total, issues] = await Promise.all([
    Issue.countDocuments(filter),
    Issue.find(filter)
      .populate("reportedBy", "name email phone")
      .populate("assignedTo", "name email department")
      .sort({ [sortField]: sortDir })
      .skip(skip)
      .limit(limit),
  ]);

  return {
    issues,
    total,
    count: issues.length,
    totalPages: Math.ceil(total / limit),
    currentPage: page,
  };
}

async function getIssueDetail(issueId) {
  const issue = await Issue.findById(issueId)
    .populate("reportedBy", "name email phone")
    .populate("assignedTo", "name email department")
    .populate("comments.user", "name role email");

  if (!issue) throw new AppError(404, "Issue not found.", "NOT_FOUND");

  const activityLogs = await ActivityLog.find({ issueId })
    .populate("performedBy", "name email role")
    .sort({ createdAt: -1 });

  return { issue, activityLogs };
}

async function approveIssue({ issueId, category, priority, department, reviewNote }, adminUser) {
  const issue = await Issue.findById(issueId);
  if (!issue) throw new AppError(404, "Issue not found.", "NOT_FOUND");

  let overridden = false;
  if (category && VALID_CATEGORIES.includes(String(category).toLowerCase())) {
    const nextCat = String(category).toLowerCase();
    if (nextCat !== issue.category) overridden = true;
    issue.category = nextCat;
    issue.department =
      department && VALID_CATEGORIES.includes(String(department).toLowerCase())
        ? String(department).toLowerCase()
        : nextCat;
  } else if (department && VALID_CATEGORIES.includes(String(department).toLowerCase())) {
    issue.department = String(department).toLowerCase();
  }

  if (priority && VALID_PRIORITIES.includes(String(priority).toLowerCase())) {
    const nextPri = String(priority).toLowerCase();
    if (nextPri !== issue.priority) overridden = true;
    issue.priority = nextPri;
  }

  issue.status = "pending";
  issue.verificationStatus = "approved";
  issue.verifiedAt = new Date();
  issue.verifiedBy = adminUser._id;
  issue.aiReview = {
    reviewedBy: adminUser._id,
    reviewedAt: new Date(),
    overridden,
    correctedCategory: overridden ? issue.category : null,
    correctedPriority: overridden ? issue.priority : null,
    reviewNote: sanitizeText(reviewNote, 500) || undefined,
  };

  await issue.save();

  await ActivityLog.create({
    issueId: issue._id,
    action: "ADMIN_APPROVED",
    performedBy: adminUser._id,
    remarks: overridden
      ? `Issue approved with admin classification override (${issue.category}, ${issue.priority})`
      : "Issue approved by admin",
    metadata: { overridden, category: issue.category, priority: issue.priority },
  });

  const updated = await Issue.findById(issue._id)
    .populate("reportedBy", "name email")
    .populate("verifiedBy", "name email");

  await notificationService.notifyCitizenStatusChange(updated, "approved");
  return updated;
}

async function rejectIssue({ issueId, reason, rejectionReason }, adminUser) {
  const finalReason = sanitizeText(reason || rejectionReason, 500) || "Rejected by admin";
  const issue = await Issue.findById(issueId);
  if (!issue) throw new AppError(404, "Issue not found.", "NOT_FOUND");

  issue.status = "rejected";
  issue.verificationStatus = "rejected";
  issue.rejectionReason = finalReason;
  issue.rejectedAt = new Date();
  issue.rejectedBy = adminUser._id;
  await issue.save();

  await ActivityLog.create({
    issueId: issue._id,
    action: "ADMIN_REJECTED",
    performedBy: adminUser._id,
    remarks: finalReason,
  });

  const updated = await Issue.findById(issue._id)
    .populate("reportedBy", "name email")
    .populate("rejectedBy", "name email");

  await notificationService.notifyCitizenStatusChange(updated, "rejected", { reason: finalReason });
  return updated;
}

async function assignDepartment({ issueId, assignedTo, department, priority }, adminUser) {
  const issue = await Issue.findById(issueId);
  if (!issue) throw new AppError(404, "Issue not found.", "NOT_FOUND");

  if (assignedTo) {
    const assignee = await User.findById(assignedTo);
    if (!assignee || assignee.role !== "department") {
      throw new AppError(400, "Assignee must be a valid department user.");
    }
  }

  issue.assignedTo = assignedTo || null;
  issue.department = department || issue.department;
  issue.priority = priority || issue.priority;
  issue.status = "in_progress";
  await issue.save();

  await ActivityLog.create({
    issueId: issue._id,
    action: "DEPARTMENT_ASSIGNED",
    performedBy: adminUser._id,
    remarks: `Assigned to ${assignedTo ? "user" : "department"}: ${issue.department}`,
    metadata: { assignedTo, department: issue.department },
  });

  const updated = await Issue.findById(issue._id)
    .populate("reportedBy", "name email")
    .populate("assignedTo", "name email department");

  await notificationService.notifyCitizenStatusChange(updated, "assigned");
  await notificationService.notifyDepartmentAssignment(updated);
  return updated;
}

async function reviewAISuggestion(issueId, { category, priority, reviewNote, approve }, adminUser) {
  const issue = await Issue.findById(issueId);
  if (!issue) throw new AppError(404, "Issue not found.", "NOT_FOUND");

  const prevCategory = issue.category;
  const prevPriority = issue.priority;
  let overridden = false;

  if (category !== undefined) {
    const nextCat = String(category).toLowerCase();
    if (!VALID_CATEGORIES.includes(nextCat)) {
      throw new AppError(400, `Invalid category. Allowed: ${VALID_CATEGORIES.join(", ")}`);
    }
    if (nextCat !== prevCategory) overridden = true;
    issue.category = nextCat;
    issue.department = nextCat;
  }

  if (priority !== undefined) {
    const nextPri = String(priority).toLowerCase();
    if (!VALID_PRIORITIES.includes(nextPri)) {
      throw new AppError(400, `Invalid priority. Allowed: ${VALID_PRIORITIES.join(", ")}`);
    }
    if (nextPri !== prevPriority) overridden = true;
    issue.priority = nextPri;
  }

  issue.aiReview = {
    reviewedBy: adminUser._id,
    reviewedAt: new Date(),
    overridden,
    correctedCategory: issue.category,
    correctedPriority: issue.priority,
    reviewNote: sanitizeText(reviewNote, 500) || undefined,
  };

  if (approve === true) {
    issue.verificationStatus = "approved";
    issue.verifiedAt = new Date();
    issue.verifiedBy = adminUser._id;
  }
  await issue.save();

  await ActivityLog.create({
    issueId: issue._id,
    action: "AI_VALIDATED",
    performedBy: adminUser._id,
    remarks: overridden
      ? `Admin corrected AI suggestion: ${prevCategory}/${prevPriority} -> ${issue.category}/${issue.priority}`
      : "Admin confirmed AI classification",
    metadata: {
      overridden,
      previous: { category: prevCategory, priority: prevPriority },
      updated: { category: issue.category, priority: issue.priority },
    },
  });

  return Issue.findById(issue._id)
    .populate("reportedBy", "name email")
    .populate("verifiedBy", "name email");
}

async function getDepartmentUsers(query = {}) {
  const { department, approvalStatus } = query;
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 50));

  const filter = { role: "department" };
  if (department && VALID_CATEGORIES.includes(String(department).toLowerCase())) {
    filter.department = String(department).toLowerCase();
  }
  if (approvalStatus && ["approved", "pending", "rejected"].includes(String(approvalStatus))) {
    filter.approvalStatus = String(approvalStatus);
  }

  const skip = (page - 1) * limit;
  const [total, users] = await Promise.all([
    User.countDocuments(filter),
    User.find(filter).select("-password").sort({ createdAt: -1 }).skip(skip).limit(limit),
  ]);

  return { users, total, count: users.length, totalPages: Math.ceil(total / limit), currentPage: page };
}

async function createDepartmentUser(body) {
  const name = sanitizeText(body.name, 120);
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const department = typeof body.department === "string" ? body.department.trim().toLowerCase() : "";
  const phone = sanitizeText(body.phone, 30);

  if (!name || !email || !isStrongPassword(body.password)) {
    throw new AppError(400, `Name, valid email, and strong password required. ${PASSWORD_POLICY_MESSAGE}`);
  }
  if (!VALID_CATEGORIES.includes(department)) {
    throw new AppError(400, `Invalid department. Allowed: ${VALID_CATEGORIES.join(", ")}`);
  }

  if (await User.findOne({ email })) {
    throw new AppError(409, "Email already registered.", "CONFLICT");
  }

  const user = await User.create({
    name,
    email,
    password: body.password,
    role: "department",
    department,
    approvalStatus: "approved",
    isActive: true,
    phone: phone || undefined,
  });

  return {
    id: user._id,
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    department: user.department,
    approvalStatus: user.approvalStatus,
    isActive: user.isActive,
  };
}

async function updateDepartmentApproval(userId, { approvalStatus, isActive }) {
  const user = await User.findById(userId).select("-password");
  if (!user || user.role !== "department") {
    throw new AppError(404, "Department user not found.", "NOT_FOUND");
  }

  if (approvalStatus !== undefined) {
    if (!["approved", "rejected", "pending"].includes(approvalStatus)) {
      throw new AppError(400, "Invalid approvalStatus. Allowed: approved, rejected, pending.");
    }
    user.approvalStatus = approvalStatus;
    if (approvalStatus === "approved") user.isActive = true;
    if (approvalStatus === "rejected") user.isActive = false;
  }

  if (typeof isActive === "boolean") user.isActive = isActive;
  await user.save();
  return user;
}

module.exports = {
  getIssuesForAdmin,
  getIssueDetail,
  approveIssue,
  rejectIssue,
  assignDepartment,
  reviewAISuggestion,
  getDepartmentUsers,
  createDepartmentUser,
  updateDepartmentApproval,
};
