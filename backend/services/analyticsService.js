const Issue = require("../models/Issue");
const User = require("../models/User");
const { VALID_CATEGORIES } = require("../middlewares/validate");

function buildAnalyticsMatch({ startDate, endDate, category, department }) {
  const match = {};
  if (category && VALID_CATEGORIES.includes(String(category).toLowerCase())) {
    match.category = String(category).toLowerCase();
  }
  if (department && VALID_CATEGORIES.includes(String(department).toLowerCase())) {
    match.department = String(department).toLowerCase();
  }
  if (startDate || endDate) {
    match.createdAt = {};
    if (startDate) {
      const start = new Date(startDate);
      if (!Number.isNaN(start.getTime())) match.createdAt.$gte = start;
    }
    if (endDate) {
      const end = new Date(endDate);
      if (!Number.isNaN(end.getTime())) {
        end.setHours(23, 59, 59, 999);
        match.createdAt.$lte = end;
      }
    }
    if (Object.keys(match.createdAt).length === 0) delete match.createdAt;
  }
  return match;
}

async function getAdminStats() {
  const [
    totalIssues,
    pendingIssues,
    inProgressIssues,
    resolvedIssues,
    rejectedIssues,
    totalUsers,
    citizenCount,
    departmentCount,
    issuesByCategory,
    recentIssues,
  ] = await Promise.all([
    Issue.countDocuments(),
    Issue.countDocuments({ status: "pending" }),
    Issue.countDocuments({ status: "in_progress" }),
    Issue.countDocuments({ status: "resolved" }),
    Issue.countDocuments({ status: "rejected" }),
    User.countDocuments(),
    User.countDocuments({ role: "citizen" }),
    User.countDocuments({ role: "department" }),
    Issue.aggregate([
      { $group: { _id: "$category", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Issue.find()
      .populate("reportedBy", "name")
      .sort({ createdAt: -1 })
      .limit(5)
      .select("title status category createdAt"),
  ]);

  return {
    issues: {
      total: totalIssues,
      pending: pendingIssues,
      in_progress: inProgressIssues,
      resolved: resolvedIssues,
      rejected: rejectedIssues,
    },
    users: {
      total: totalUsers,
      citizens: citizenCount,
      departments: departmentCount,
    },
    issuesByCategory,
    recentIssues,
  };
}

async function getCivicAnalytics(query) {
  const match = buildAnalyticsMatch(query);

  const [statusCounts, avgResolutionAgg, departmentPerf, trendsAgg, categoriesAgg, hotspotsAgg] =
    await Promise.all([
      Issue.aggregate([{ $match: match }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
      Issue.aggregate([
        { $match: { ...match, status: "resolved", resolvedAt: { $ne: null } } },
        { $project: { resolutionMs: { $subtract: ["$resolvedAt", "$createdAt"] } } },
        { $group: { _id: null, avgMs: { $avg: "$resolutionMs" } } },
      ]),
      Issue.aggregate([
        { $match: match },
        {
          $project: {
            dept: { $ifNull: ["$department", "$category"] },
            status: 1,
            resolutionMs: {
              $cond: [
                { $and: [{ $eq: ["$status", "resolved"] }, { $ne: ["$resolvedAt", null] }] },
                { $subtract: ["$resolvedAt", "$createdAt"] },
                null,
              ],
            },
          },
        },
        {
          $group: {
            _id: "$dept",
            total: { $sum: 1 },
            resolved: { $sum: { $cond: [{ $eq: ["$status", "resolved"] }, 1, 0] } },
            pending: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
            in_progress: { $sum: { $cond: [{ $eq: ["$status", "in_progress"] }, 1, 0] } },
            rejected: { $sum: { $cond: [{ $eq: ["$status", "rejected"] }, 1, 0] } },
            avgResolutionMs: { $avg: "$resolutionMs" },
          },
        },
        { $sort: { total: -1 } },
      ]),
      Issue.aggregate([
        { $match: match },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            total: { $sum: 1 },
            resolved: { $sum: { $cond: [{ $eq: ["$status", "resolved"] }, 1, 0] } },
          },
        },
        { $sort: { _id: 1 } },
        { $limit: 90 },
      ]),
      Issue.aggregate([
        { $match: match },
        { $group: { _id: "$category", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Issue.aggregate([
        {
          $match: {
            ...match,
            "location.lat": { $type: "number" },
            "location.lng": { $type: "number" },
          },
        },
        {
          $group: {
            _id: { lat: { $round: ["$location.lat", 2] }, lng: { $round: ["$location.lng", 2] } },
            lat: { $avg: "$location.lat" },
            lng: { $avg: "$location.lng" },
            count: { $sum: 1 },
            unresolvedCount: {
              $sum: { $cond: [{ $in: ["$status", ["pending", "in_progress"]] }, 1, 0] },
            },
            sampleAddress: { $first: "$location.address" },
            categories: { $addToSet: "$category" },
          },
        },
        { $sort: { count: -1 } },
        { $limit: 20 },
      ]),
    ]);

  const byStatus = { pending: 0, in_progress: 0, resolved: 0, rejected: 0 };
  let total = 0;
  for (const row of statusCounts) {
    if (row._id in byStatus) byStatus[row._id] = row.count;
    total += row.count;
  }

  const avgMs = avgResolutionAgg[0]?.avgMs;
  const avgResolutionHours =
    typeof avgMs === "number" && Number.isFinite(avgMs)
      ? Number((avgMs / 3600000).toFixed(1))
      : null;

  return {
    summary: { ...byStatus, total, avgResolutionHours },
    departmentPerformance: departmentPerf.map((d) => ({
      department: d._id || "other",
      total: d.total,
      resolved: d.resolved,
      pending: d.pending,
      in_progress: d.in_progress,
      rejected: d.rejected,
      resolutionRate: d.total > 0 ? Math.round((d.resolved / d.total) * 100) : 0,
      avgResolutionHours:
        typeof d.avgResolutionMs === "number" && Number.isFinite(d.avgResolutionMs)
          ? Number((d.avgResolutionMs / 3600000).toFixed(1))
          : null,
    })),
    trendsOverTime: trendsAgg.map((t) => ({ date: t._id, total: t.total, resolved: t.resolved })),
    topCategories: categoriesAgg.map((c) => ({ category: c._id || "other", count: c.count })),
    hotspots: hotspotsAgg.map((h) => ({
      lat: Number(h.lat.toFixed(4)),
      lng: Number(h.lng.toFixed(4)),
      count: h.count,
      unresolvedCount: h.unresolvedCount,
      sampleAddress: h.sampleAddress || "Unknown area",
      categories: h.categories || [],
    })),
  };
}

module.exports = { getAdminStats, getCivicAnalytics };
