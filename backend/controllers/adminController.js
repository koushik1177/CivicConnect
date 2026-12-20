const adminService = require("../services/adminService");
const analyticsService = require("../services/analyticsService");

const getIssuesForAdmin = async (req, res) => {
  const result = await adminService.getIssuesForAdmin(req.query);
  res.status(200).json({ success: true, ...result });
};

const getIssueDetail = async (req, res) => {
  const detail = await adminService.getIssueDetail(req.params.id);
  res.status(200).json({ success: true, ...detail });
};

const approveIssue = async (req, res) => {
  const issue = await adminService.approveIssue(req.body, req.user);
  res.status(200).json({ success: true, issue });
};

const rejectIssue = async (req, res) => {
  const issue = await adminService.rejectIssue(req.body, req.user);
  res.status(200).json({ success: true, issue });
};

const assignDepartment = async (req, res) => {
  const issue = await adminService.assignDepartment(req.body, req.user);
  res.status(200).json({ success: true, issue });
};

const reviewAISuggestion = async (req, res) => {
  const issue = await adminService.reviewAISuggestion(req.params.id, req.body, req.user);
  res.status(200).json({ success: true, issue });
};

const getDepartmentUsers = async (req, res) => {
  const result = await adminService.getDepartmentUsers(req.query);
  res.status(200).json({ success: true, ...result });
};

const createDepartmentUser = async (req, res) => {
  const user = await adminService.createDepartmentUser(req.body);
  res.status(201).json({ success: true, user });
};

const updateDepartmentApproval = async (req, res) => {
  const user = await adminService.updateDepartmentApproval(req.params.id, req.body);
  res.status(200).json({ success: true, user });
};

const getAdminStats = async (req, res) => {
  const stats = await analyticsService.getAdminStats();
  res.status(200).json({ success: true, stats });
};

const getCivicAnalytics = async (req, res) => {
  const analytics = await analyticsService.getCivicAnalytics(req.query);
  res.status(200).json({ success: true, analytics });
};

module.exports = {
  getIssuesForAdmin,
  getIssueDetail,
  approveIssue,
  rejectIssue,
  assignDepartment,
  getAdminStats,
  getCivicAnalytics,
  getDepartmentUsers,
  createDepartmentUser,
  updateDepartmentApproval,
  reviewAISuggestion,
};
