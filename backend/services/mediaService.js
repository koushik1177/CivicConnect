const fsp = require("fs/promises");
const path = require("path");
const Issue = require("../models/Issue");
const AppError = require("../utils/AppError");
const { computeImageSha256 } = require("./duplicateDetection");
const storageService = require("./storageService");

const UPLOAD_ROOT = storageService.LOCAL_UPLOAD_ROOT;

async function hashUploadedFiles(files = []) {
  const hashes = [];
  for (const file of files) {
    try {
      const buf = await fsp.readFile(file.path);
      const hash = computeImageSha256(buf);
      if (hash) hashes.push(hash);
    } catch {
      // File already validated by upload middleware
    }
  }
  return hashes;
}

async function resolveAuthorizedMediaPath(issueId, filename, user) {
  const safeFilename = path.basename(filename || "");
  if (!safeFilename || safeFilename !== filename) {
    throw new AppError(400, "Invalid filename.", "INVALID_FILENAME");
  }

  const issue = await Issue.findById(issueId).select("reportedBy department images proof");
  if (!issue) {
    throw new AppError(404, "Issue not found.", "NOT_FOUND");
  }

  const isOwner = String(issue.reportedBy) === String(user._id);
  const isDept =
    user.role === "department" && user.department && issue.department === user.department;
  const isAdmin = user.role === "admin";

  if (!isOwner && !isDept && !isAdmin) {
    throw new AppError(403, "Not authorized to access this media.", "FORBIDDEN");
  }

  const inImages = (issue.images || []).some((img) => path.basename(img) === safeFilename);
  const inProof = (issue.proof || []).some(
    (p) => path.basename(p.filename || p.path || "") === safeFilename
  );

  if (!inImages && !inProof) {
    throw new AppError(404, "Media not found.", "MEDIA_NOT_FOUND");
  }

  const filePath = storageService.resolveLocalPath(safeFilename);
  if (!filePath) {
    throw new AppError(404, "Media file missing.", "MEDIA_MISSING");
  }

  return filePath;
}

module.exports = {
  UPLOAD_ROOT,
  hashUploadedFiles,
  resolveAuthorizedMediaPath,
};
