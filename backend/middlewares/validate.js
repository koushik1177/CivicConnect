const mongoose = require("mongoose");

/**
 * Middleware to validate MongoDB ObjectId route parameters.
 */
const validateObjectId = (paramName = "id") => (req, res, next) => {
  const value = req.params[paramName];
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    return res.status(400).json({
      success: false,
      message: `Invalid ${paramName} format.`,
    });
  }
  next();
};

const VALID_CATEGORIES = ["roads", "water", "electricity", "sanitation", "parks", "other"];
const VALID_PRIORITIES = ["low", "medium", "high"];
const VALID_STATUSES = ["pending", "in_progress", "resolved", "rejected"];

const isNonEmptyString = (val, maxLen = 5000) =>
  typeof val === "string" && val.trim().length > 0 && val.trim().length <= maxLen;

const sanitizeText = (val, maxLen = 5000) =>
  typeof val === "string" ? val.trim().slice(0, maxLen) : "";

const PASSWORD_POLICY_MESSAGE =
  "Password must be at least 8 characters and include at least one letter and one number.";

const isStrongPassword = (val) =>
  typeof val === "string" && /^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(val);

module.exports = {
  validateObjectId,
  VALID_CATEGORIES,
  VALID_PRIORITIES,
  VALID_STATUSES,
  isNonEmptyString,
  sanitizeText,
  PASSWORD_POLICY_MESSAGE,
  isStrongPassword,
};
