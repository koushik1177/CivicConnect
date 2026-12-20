const fs = require("fs/promises");
const Issue = require("../models/Issue");
const ActivityLog = require("../models/ActivityLog");
const AppError = require("../utils/AppError");
const civicAI = require("./civicAI");
const notificationService = require("./notificationService");
const { hashUploadedFiles } = require("./mediaService");
const { computeImageSha256, rankDuplicateCandidates } = require("./duplicateDetection");
const { VALID_CATEGORIES, VALID_PRIORITIES, sanitizeText } = require("../middlewares/validate");

function buildRoleFilter(user, query = {}) {
  const filter = {};
  if (user.role === "citizen") {
    filter.reportedBy = user._id;
  } else if (user.role === "department") {
    if (!user.department) {
      throw new AppError(400, "Department user has no department assigned.", "NO_DEPARTMENT");
    }
    filter.department = user.department;
  }

  if (query.status) filter.status = String(query.status).toLowerCase();
  if (query.category) filter.category = String(query.category).toLowerCase();
  if (query.priority) filter.priority = String(query.priority).toLowerCase();
  return filter;
}

async function listIssues(user, query = {}) {
  const filter = buildRoleFilter(user, query);
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const sortField = ["createdAt", "priority", "status", "confirmationCount"].includes(query.sortBy)
    ? query.sortBy
    : "createdAt";
  const sortDir = query.sortOrder === "asc" ? 1 : -1;

  const skip = (page - 1) * limit;
  const [total, issues] = await Promise.all([
    Issue.countDocuments(filter),
    Issue.find(filter)
      .populate("reportedBy", "name email")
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

async function getIssueById(issueId, user) {
  const issue = await Issue.findById(issueId)
    .populate("reportedBy", "name email phone")
    .populate("assignedTo", "name email department")
    .populate("comments.user", "name role");

  if (!issue) throw new AppError(404, "Issue not found.", "NOT_FOUND");

  if (user.role === "citizen" && String(issue.reportedBy?._id) !== String(user._id)) {
    throw new AppError(403, "Not authorized to view this issue.", "FORBIDDEN");
  }
  if (user.role === "department" && issue.department !== user.department) {
    throw new AppError(403, "Not authorized to view issues outside your department.", "FORBIDDEN");
  }

  return issue;
}

function parseLocationPayload(rawLocation) {
  let parsed = rawLocation;
  if (typeof rawLocation === "string") {
    try {
      parsed = JSON.parse(rawLocation);
    } catch {
      parsed = { address: rawLocation };
    }
  }
  const address = sanitizeText(parsed?.address, 500);
  if (!parsed || !address) {
    throw new AppError(400, "Location address is required.", "INVALID_LOCATION");
  }
  const clean = { address };
  if (parsed.lat !== undefined && parsed.lng !== undefined) {
    const lat = Number(parsed.lat);
    const lng = Number(parsed.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      throw new AppError(400, "Invalid location coordinates.", "INVALID_COORDINATES");
    }
    clean.lat = lat;
    clean.lng = lng;
  }
  return clean;
}

function parseOptionalAIAnalysis(rawAI) {
  if (!rawAI) return undefined;
  try {
    const parsed = typeof rawAI === "string" ? JSON.parse(rawAI) : rawAI;
    if (!parsed || typeof parsed !== "object") return undefined;
    return {
      valid: typeof parsed.valid === "boolean" ? parsed.valid : undefined,
      uncertain: Boolean(parsed.uncertain),
      suggestedCategory: VALID_CATEGORIES.includes(parsed.category) ? parsed.category : null,
      suggestedPriority: VALID_PRIORITIES.includes(parsed.priority) ? parsed.priority : null,
      explanation: sanitizeText(parsed.explanation || parsed.message, 500),
      confidence: typeof parsed.confidence === "number" ? Math.max(0, Math.min(1, parsed.confidence)) : null,
      objects_detected: Array.isArray(parsed.objects_detected)
        ? parsed.objects_detected.slice(0, 20).map((s) => sanitizeText(s, 80))
        : [],
      reviewStatus: parsed.reviewStatus || null,
      modelVersion: sanitizeText(parsed.modelVersion, 80) || null,
      promptVersion: sanitizeText(parsed.promptVersion, 40) || null,
      latencyMs: typeof parsed.latencyMs === "number" ? parsed.latencyMs : null,
      analyzedAt: new Date(),
    };
  } catch {
    return undefined;
  }
}

async function queryGeoOrRecentUnresolved({ lat, lng, radiusKm = 3, category }) {
  const baseFilter = {
    status: { $in: ["pending", "in_progress"] },
    ...(category ? { category: String(category).toLowerCase() } : {}),
  };

  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    const geoQuery = {
      ...baseFilter,
      geoLocation: {
        $nearSphere: {
          $geometry: { type: "Point", coordinates: [lng, lat] },
          $maxDistance: radiusKm * 1000,
        },
      },
    };
    const geoResults = await Issue.find(geoQuery)
      .select("title description category priority status location votes confirmationCount imageHashes aiAnalysis.objects_detected createdAt")
      .limit(200)
      .lean();
    if (geoResults.length > 0) return geoResults;
  }

  return Issue.find(baseFilter)
    .select("title description category priority status location votes confirmationCount imageHashes aiAnalysis.objects_detected createdAt")
    .sort({ createdAt: -1 })
    .limit(250)
    .lean();
}

async function createIssue(body, files, user) {
  const title = sanitizeText(body.title, 200);
  const description = sanitizeText(body.description, 4000);
  const category = typeof body.category === "string" ? body.category.trim().toLowerCase() : "";
  const priority = typeof body.priority === "string" ? body.priority.trim().toLowerCase() : "medium";

  if (!title || !description) throw new AppError(400, "Title and description are required.");
  if (!VALID_CATEGORIES.includes(category)) {
    throw new AppError(400, `Invalid category. Allowed: ${VALID_CATEGORIES.join(", ")}`);
  }

  const cleanLocation = parseLocationPayload(body.location);
  const safePriority = VALID_PRIORITIES.includes(priority) ? priority : "medium";
  const uploadedFilenames = Array.isArray(files) ? files.map((f) => f.filename) : [];
  const imageHashes = await hashUploadedFiles(files);
  const aiAnalysisPayload = parseOptionalAIAnalysis(body.aiAnalysis);

  const candidates = await queryGeoOrRecentUnresolved({
    lat: cleanLocation.lat,
    lng: cleanLocation.lng,
    radiusKm: 3,
  });
  const rankedDuplicates = rankDuplicateCandidates(
    {
      title,
      description,
      category,
      lat: cleanLocation.lat,
      lng: cleanLocation.lng,
      imageHashes,
      objects_detected: aiAnalysisPayload?.objects_detected || [],
    },
    candidates,
    { radiusKm: 3, minScore: 0.25, limit: 5 }
  );

  const issue = await Issue.create({
    title,
    description,
    category,
    priority: safePriority,
    location: cleanLocation,
    images: uploadedFilenames.map((fn) => `/uploads/${fn}`),
    imageHashes,
    ...(aiAnalysisPayload ? { aiAnalysis: aiAnalysisPayload } : {}),
    duplicateCheck: {
      checkedAt: new Date(),
      candidateCount: rankedDuplicates.length,
      userProceededAnyway:
        rankedDuplicates.length > 0 ||
        body.proceededAfterDuplicateCheck === "true" ||
        body.proceededAfterDuplicateCheck === true,
      topMatches: rankedDuplicates.map((m) => ({
        issueId: m.issue._id,
        score: m.overallScore,
        distanceKm: m.distanceKm,
        reasons: m.reasons,
      })),
    },
    reportedBy: user._id,
    department: category,
  });

  if (uploadedFilenames.length > 0) {
    issue.images = uploadedFilenames.map((fn) => `/api/issues/${issue._id}/media/${fn}`);
    await issue.save();
  }

  const populated = await Issue.findById(issue._id).populate("reportedBy", "name email");
  await ActivityLog.create({
    issueId: issue._id,
    action: "CREATED",
    performedBy: user._id,
    newStatus: issue.status,
    remarks: "Issue reported by citizen",
  }).catch(() => {});

  if (issue.priority === "high") {
    await notificationService.notifyAdminsImportantIssue(issue, "ADMIN_HIGH_PRIORITY");
  }

  return populated;
}

async function updateIssue(issueId, body, user) {
  const issue = await Issue.findById(issueId);
  if (!issue) throw new AppError(404, "Issue not found.", "NOT_FOUND");

  if (user.role === "citizen") {
    if (String(issue.reportedBy) !== String(user._id)) {
      throw new AppError(403, "Not authorized to edit this issue.", "FORBIDDEN");
    }
    if (issue.status !== "pending") {
      throw new AppError(400, "Cannot edit an issue that is no longer pending.", "INVALID_STATE");
    }
    const { title, description, location } = body;
    return Issue.findByIdAndUpdate(
      issueId,
      { ...(title && { title }), ...(description && { description }), ...(location && { location }) },
      { new: true, runValidators: true }
    );
  }

  if (user.role === "department") {
    if (issue.department !== user.department) {
      throw new AppError(403, "Not authorized to update issues outside your department.", "FORBIDDEN");
    }
    const { status, adminNote } = body;
    if (status && !["in_progress", "resolved", "rejected"].includes(status)) {
      throw new AppError(400, "Invalid status value.");
    }
    return Issue.findByIdAndUpdate(
      issueId,
      { ...(status && { status }), ...(adminNote && { adminNote }) },
      { new: true, runValidators: true }
    );
  }

  const allowed = ["title", "description", "category", "priority", "status", "department", "adminNote", "assignedTo"];
  const adminUpdate = {};
  for (const key of allowed) {
    if (body[key] !== undefined) adminUpdate[key] = body[key];
  }
  return Issue.findByIdAndUpdate(issueId, adminUpdate, { new: true, runValidators: true });
}

async function deleteIssue(issueId, user) {
  const issue = await Issue.findById(issueId);
  if (!issue) throw new AppError(404, "Issue not found.", "NOT_FOUND");

  if (user.role === "department") {
    throw new AppError(403, "Department users cannot delete issues.", "FORBIDDEN");
  }
  if (user.role === "citizen" && String(issue.reportedBy) !== String(user._id)) {
    throw new AppError(403, "Not authorized to delete this issue.", "FORBIDDEN");
  }

  await issue.deleteOne();
}

async function addComment(issueId, text, user) {
  if (!text || !text.trim()) throw new AppError(400, "Comment text is required.");
  const issue = await Issue.findById(issueId);
  if (!issue) throw new AppError(404, "Issue not found.", "NOT_FOUND");

  if (user.role === "citizen" && String(issue.reportedBy) !== String(user._id)) {
    throw new AppError(403, "Not authorized to comment on this issue.", "FORBIDDEN");
  }

  issue.comments.push({ user: user._id, text: text.trim() });
  await issue.save();
  const updated = await Issue.findById(issueId).populate("comments.user", "name role");
  return updated.comments;
}

async function getStats(user) {
  const matchFilter = {};
  if (user.role === "department") matchFilter.department = user.department;
  else if (user.role === "citizen") matchFilter.reportedBy = user._id;

  const [statusStats, categoryStats, total] = await Promise.all([
    Issue.aggregate([{ $match: matchFilter }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    Issue.aggregate([{ $match: matchFilter }, { $group: { _id: "$category", count: { $sum: 1 } } }]),
    Issue.countDocuments(matchFilter),
  ]);

  const byStatus = { pending: 0, in_progress: 0, resolved: 0, rejected: 0 };
  statusStats.forEach(({ _id, count }) => {
    if (_id in byStatus) byStatus[_id] = count;
  });

  return { total, byStatus, byCategory: categoryStats };
}

async function getNearbyIssues(params) {
  const latitude = params.latitude ?? params.lat;
  const longitude = params.longitude ?? params.lng;
  const radius = params.radius || params.radiusKm || 5;
  const category = params.category;

  if (latitude == null || longitude == null || latitude === "" || longitude === "") {
    throw new AppError(400, "Latitude and longitude are required.");
  }

  const lat = parseFloat(latitude);
  const lng = parseFloat(longitude);
  const km = Number(radius);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || !Number.isFinite(km) || km <= 0 || km > 50) {
    throw new AppError(400, "Invalid coordinates or radius.");
  }

  const issues = await queryGeoOrRecentUnresolved({ lat, lng, radiusKm: km, category });
  return issues
    .filter((i) => Number.isFinite(i.location?.lng) && civicAI.distanceKm({ lat, lng }, i.location) <= km)
    .map((i) => ({
      _id: i._id,
      title: i.title,
      description: i.description,
      category: i.category,
      priority: i.priority,
      status: i.status,
      location: i.location,
      votesCount: Array.isArray(i.votes) ? i.votes.length : 0,
      confirmationCount: i.confirmationCount || 0,
      createdAt: i.createdAt,
      distanceKm: Number(civicAI.distanceKm({ lat, lng }, i.location).toFixed(3)),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

async function checkDuplicates(body) {
  const title = sanitizeText(body.title, 200);
  const description = sanitizeText(body.description, 4000);
  const category = typeof body.category === "string" ? body.category.trim().toLowerCase() : undefined;
  const latRaw = body.lat ?? body.latitude;
  const lngRaw = body.lng ?? body.longitude;
  const radiusKm = Math.min(25, Math.max(0.2, Number(body.radiusKm) || 3));

  const lat = latRaw !== undefined && latRaw !== "" ? Number(latRaw) : undefined;
  const lng = lngRaw !== undefined && lngRaw !== "" ? Number(lngRaw) : undefined;
  if ((lat !== undefined && !Number.isFinite(lat)) || (lng !== undefined && !Number.isFinite(lng))) {
    throw new AppError(400, "Invalid coordinates provided for duplicate check.");
  }

  const unresolved = await queryGeoOrRecentUnresolved({ lat, lng, radiusKm });
  return rankDuplicateCandidates(
    {
      title,
      description,
      category,
      lat,
      lng,
      objects_detected: Array.isArray(body.objects_detected) ? body.objects_detected : [],
      imageHashes: Array.isArray(body.imageHashes) ? body.imageHashes : [],
    },
    unresolved,
    { radiusKm, minScore: 0.2, limit: 5 }
  ).map((m) => ({
    _id: m.issue._id,
    title: m.issue.title,
    description: m.issue.description,
    category: m.issue.category,
    priority: m.issue.priority,
    status: m.issue.status,
    location: m.issue.location,
    votesCount: Array.isArray(m.issue.votes) ? m.issue.votes.length : 0,
    confirmationCount: m.issue.confirmationCount || 0,
    createdAt: m.issue.createdAt,
    distanceKm: m.distanceKm,
    score: m.overallScore,
    textScore: m.textScore,
    locationScore: m.locationScore,
    imageScore: m.imageScore,
    matchedKeywords: m.matchedKeywords,
    reasons: m.reasons,
  }));
}

async function voteIssue(issueId, userId) {
  const issue = await Issue.findById(issueId);
  if (!issue) throw new AppError(404, "Issue not found.", "NOT_FOUND");

  const updated = await Issue.findOneAndUpdate(
    { _id: issue._id, votes: { $ne: userId } },
    { $addToSet: { votes: userId } },
    { new: true }
  );
  if (!updated) throw new AppError(400, "You have already voted for this issue.", "DUPLICATE_VOTE");
  return updated.votes.length;
}

async function validateImageFile(file, category) {
  if (!file) throw new AppError(400, "No image provided.");
  let imageHash = null;
  try {
    const fileBuf = await fs.readFile(file.path);
    imageHash = computeImageSha256(fileBuf);
    const result = await civicAI.analyze({ mime: file.mimetype, data: fileBuf }, category);
    const reviewStatus = !result.valid ? "rejected" : result.uncertain ? "uncertain" : "ai_suggested";
    return { ...result, imageHash, reviewStatus };
  } catch {
    return {
      valid: false,
      uncertain: true,
      confidence: null,
      imageHash,
      reviewStatus: "manual_review",
      explanation: "AI service unavailable. You may submit for manual admin review.",
      message: "AI unavailable. You may submit for manual admin review.",
    };
  } finally {
    await fs.unlink(file.path).catch(() => {});
  }
}

async function updateStatusByRole(issueId, { status, adminNote }, user) {
  const normalized = status?.toLowerCase();
  const allowed = ["pending", "in_progress", "resolved", "rejected"];
  if (!normalized || !allowed.includes(normalized)) {
    throw new AppError(400, `Invalid status. Allowed values: ${allowed.join(", ")}`);
  }

  const issue = await Issue.findById(issueId);
  if (!issue) throw new AppError(404, "Issue not found.", "NOT_FOUND");
  if (user.role === "department" && issue.department !== user.department) {
    throw new AppError(403, "Not authorized to update issues outside your department.", "FORBIDDEN");
  }

  issue.status = normalized;
  if (adminNote) issue.adminNote = adminNote;
  if (normalized === "resolved") issue.resolvedAt = new Date();
  await issue.save();

  const updated = await Issue.findById(issue._id)
    .populate("reportedBy", "name email")
    .populate("assignedTo", "name email");

  if (["in_progress", "resolved", "rejected"].includes(normalized)) {
    await notificationService.notifyCitizenStatusChange(updated, normalized);
  }
  return updated;
}

async function getIssueLogs(issueId, user) {
  const issue = await Issue.findById(issueId);
  if (!issue) throw new AppError(404, "Issue not found.", "NOT_FOUND");

  const isForbiddenCitizen = user.role === "citizen" && String(issue.reportedBy) !== String(user._id);
  const isForbiddenDept =
    user.role === "department" && (!user.department || issue.department !== user.department);
  if (isForbiddenCitizen || isForbiddenDept) {
    throw new AppError(403, "Not authorized.", "FORBIDDEN");
  }

  const logs = await ActivityLog.find({ issueId })
    .populate("performedBy", "name email role")
    .sort({ createdAt: -1 });
  return logs || [];
}

module.exports = {
  listIssues,
  getIssueById,
  createIssue,
  updateIssue,
  deleteIssue,
  addComment,
  getStats,
  getNearbyIssues,
  checkDuplicates,
  voteIssue,
  validateImageFile,
  updateStatusByRole,
  getIssueLogs,
};
