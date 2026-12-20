const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    issueId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Issue",
      default: null,
    },
    type: {
      type: String,
      enum: [
        "ISSUE_APPROVED",
        "ISSUE_REJECTED",
        "ISSUE_ASSIGNED",
        "ISSUE_IN_PROGRESS",
        "ISSUE_RESOLVED",
        "DEPARTMENT_ASSIGNED",
        "ADMIN_HIGH_PRIORITY",
        "ADMIN_UNRESOLVED_ALERT",
      ],
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    read: {
      type: Boolean,
      default: false,
    },
    emailStatus: {
      type: String,
      enum: ["sent", "skipped", "failed"],
      default: "skipped",
    },
    dedupeKey: {
      type: String,
      required: true,
      unique: true,
    },
  },
  { timestamps: true }
);

notificationSchema.index({ recipient: 1, createdAt: -1 });

module.exports = mongoose.model("Notification", notificationSchema);
