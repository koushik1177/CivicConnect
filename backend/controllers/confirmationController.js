const Confirmation = require('../models/Confirmation');
const Issue = require('../models/Issue');
const ActivityLog = require('../models/ActivityLog');

// Add confirmation to an issue
const addConfirmation = async (req, res) => {
  const issueId = req.params.id;
  const userId = req.user._id;
  const rawConfidence = req.body?.confidence;
  const confidence =
    rawConfidence === undefined
      ? 5
      : Math.min(5, Math.max(1, Math.round(Number(rawConfidence) || 5)));

  const issue = await Issue.findById(issueId);
  if (!issue) {
    return res.status(404).json({ success: false, message: 'Issue not found' });
  }

  const existingConfirmation = await Confirmation.findOne({ issueId, userId });
  if (existingConfirmation) {
    return res
      .status(400)
      .json({ success: false, message: 'You have already confirmed this issue' });
  }

  const confirmation = await Confirmation.create({
    issueId,
    userId,
    confidence,
  });

  await Issue.findByIdAndUpdate(issueId, {
    $inc: { confirmationCount: 1 },
  });

  await ActivityLog.create({
    issueId,
    action: 'CROWD_CONFIRMED',
    performedBy: userId,
    remarks: `Crowd confirmation added with confidence ${confidence}`,
    metadata: { confidence },
  });

  res.status(201).json({
    success: true,
    message: 'Confirmation added successfully',
    confirmation,
  });
};

// Get confirmations for an issue
const getIssueConfirmations = async (req, res) => {
  const issueId = req.params.id;
  const issue = await Issue.findById(issueId).select('reportedBy department');
  if (!issue) {
    return res.status(404).json({ success: false, message: 'Issue not found' });
  }

  const confirmations = await Confirmation.find({ issueId })
    .populate('userId', 'name')
    .sort({ createdAt: -1 });

  res.status(200).json({ success: true, confirmations });
};

// Get user's confirmations
const getUserConfirmations = async (req, res) => {
  const userId = req.user._id;

  const confirmations = await Confirmation.find({ userId })
    .populate('issueId', 'title category status')
    .sort({ createdAt: -1 });

  res.status(200).json({ success: true, confirmations });
};

module.exports = {
  addConfirmation,
  getIssueConfirmations,
  getUserConfirmations,
};
