const issueService = require("../services/issueService");
const adminService = require("../services/adminService");
const mediaService = require("../services/mediaService");

const getIssues = async (req, res) => {
  const result = await issueService.listIssues(req.user, req.query);
  res.status(200).json({ success: true, ...result });
};

const getIssueById = async (req, res) => {
  const issue = await issueService.getIssueById(req.params.id, req.user);
  res.status(200).json({ success: true, issue });
};

const createIssue = async (req, res) => {
  const issue = await issueService.createIssue(req.body, req.files, req.user);
  res.status(201).json({ success: true, issue });
};

const updateIssue = async (req, res) => {
  const issue = await issueService.updateIssue(req.params.id, req.body, req.user);
  res.status(200).json({ success: true, issue });
};

const deleteIssue = async (req, res) => {
  await issueService.deleteIssue(req.params.id, req.user);
  res.status(200).json({ success: true, message: "Issue deleted successfully." });
};

const addComment = async (req, res) => {
  const comments = await issueService.addComment(req.params.id, req.body.text, req.user);
  res.status(201).json({ success: true, comments });
};

const getStats = async (req, res) => {
  const stats = await issueService.getStats(req.user);
  res.status(200).json({ success: true, stats });
};

const getNearbyIssues = async (req, res) => {
  const issues = await issueService.getNearbyIssues({ ...req.body, ...req.query });
  res.status(200).json({ success: true, issues });
};

const checkDuplicates = async (req, res) => {
  const matches = await issueService.checkDuplicates(req.body);
  res.status(200).json({ success: true, matches });
};

const voteIssue = async (req, res) => {
  const votes = await issueService.voteIssue(req.params.id, req.user._id);
  res.status(200).json({ success: true, message: "Vote recorded.", votes });
};

const validateImage = async (req, res) => {
  const result = await issueService.validateImageFile(req.file, req.body?.category);
  res.status(200).json({ success: true, ...result });
};

const approveIssue = async (req, res) => {
  const issue = await adminService.approveIssue({ issueId: req.params.id, ...req.body }, req.user);
  res.status(200).json({ success: true, issue });
};

const rejectIssue = async (req, res) => {
  const issue = await adminService.rejectIssue({ issueId: req.params.id, ...req.body }, req.user);
  res.status(200).json({ success: true, issue });
};

const assignDepartment = async (req, res) => {
  const issue = await adminService.assignDepartment({ issueId: req.params.id, ...req.body }, req.user);
  res.status(200).json({ success: true, issue });
};

const updateDepartmentStatus = async (req, res) => {
  const issue = await issueService.updateStatusByRole(req.params.id, req.body, req.user);
  res.status(200).json({ success: true, issue });
};

const getIssuesByStatus = async (req, res) => {
  const result = await issueService.listIssues(req.user, req.query);
  res.status(200).json({ success: true, ...result });
};

const getIssueActivityLogs = async (req, res) => {
  const logs = await issueService.getIssueLogs(req.params.id, req.user);
  res.status(200).json({ success: true, logs });
};

const getIssueMedia = async (req, res) => {
  const filePath = await mediaService.resolveAuthorizedMediaPath(
    req.params.id,
    req.params.filename,
    req.user
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, max-age=3600");
  res.sendFile(filePath);
};

module.exports = {
  getIssues,
  getIssueById,
  createIssue,
  updateIssue,
  deleteIssue,
  addComment,
  getStats,
  getNearbyIssues,
  voteIssue,
  validateImage,
  approveIssue,
  rejectIssue,
  assignDepartment,
  updateDepartmentStatus,
  getIssuesByStatus,
  getIssueActivityLogs,
  getIssueMedia,
  checkDuplicates,
};
