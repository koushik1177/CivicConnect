// backend/models/Issue.js
const mongoose = require("mongoose");

const commentSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { timestamps: true }
);

const issueSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Title is required"],
      trim: true,
      maxlength: [200, "Title cannot exceed 200 characters"],
    },
    description: {
      type: String,
      required: [true, "Description is required"],
      trim: true,
    },
    category: {
      type: String,
      required: [true, "Category is required"],
      enum: ["roads", "water", "electricity", "sanitation", "parks", "other"],
    },
    status: {
      type: String,
      enum: ["pending", "in_progress", "resolved", "rejected"],
      default: "pending",
    },
    priority: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "medium",
    },
    location: {
      address: {
        type: String,
        required: [true, "Location address is required"],
        trim: true,
      },
      // Optional coordinates for map display
      lat: { type: Number },
      lng: { type: Number },
    },
    geoLocation: {
      type: {
        type: String,
        enum: ["Point"],
      },
      coordinates: {
        type: [Number], // [lng, lat]
      },
    },
    images: [
      {
        type: String, // file path or URL
      },
    ],
    imageHashes: [
      {
        type: String, // SHA-256 hex digest of uploaded image content
      },
    ],
    aiAnalysis: {
      valid: { type: Boolean },
      uncertain: { type: Boolean, default: false },
      suggestedCategory: {
        type: String,
        enum: ["roads", "water", "electricity", "sanitation", "parks", "other", null],
        default: null,
      },
      suggestedPriority: {
        type: String,
        enum: ["low", "medium", "high", null],
        default: null,
      },
      explanation: { type: String, trim: true },
      confidence: { type: Number, min: 0, max: 1, default: null },
      objects_detected: [{ type: String }],
      reviewStatus: {
        type: String,
        enum: ["ai_suggested", "uncertain", "rejected", "manual_review", null],
        default: null,
      },
      modelVersion: { type: String, trim: true, default: null },
      promptVersion: { type: String, trim: true, default: null },
      latencyMs: { type: Number, default: null },
      analyzedAt: { type: Date },
    },
    aiReview: {
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
      reviewedAt: { type: Date, default: null },
      overridden: { type: Boolean, default: false },
      correctedCategory: {
        type: String,
        enum: ["roads", "water", "electricity", "sanitation", "parks", "other", null],
        default: null,
      },
      correctedPriority: {
        type: String,
        enum: ["low", "medium", "high", null],
        default: null,
      },
      reviewNote: { type: String, trim: true },
    },
    duplicateCheck: {
      checkedAt: { type: Date },
      candidateCount: { type: Number, default: 0 },
      userProceededAnyway: { type: Boolean, default: false },
      topMatches: [
        {
          issueId: { type: mongoose.Schema.Types.ObjectId, ref: "Issue" },
          score: { type: Number },
          distanceKm: { type: Number, default: null },
          reasons: [{ type: String }],
        },
      ],
    },
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    department: {
      type: String,
      enum: ["roads", "water", "electricity", "sanitation", "parks", "other"],
    },
    votes: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    confirmationCount: { type: Number, default: 0 },
    verificationStatus: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
    verifiedAt: Date,
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    rejectedAt: Date,
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    rejectionReason: String,
    resolutionAI: { assessment: {type:String, enum:["improved","unchanged","uncertain"]}, explanation:String },
    proof: [{ filename: String, path: String, uploadedAt: Date }],
    comments: [commentSchema],
    resolvedAt: {
      type: Date,
      default: null,
    },
    adminNote: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true }
);

// Auto-set department from category, sync GeoJSON point, and track resolvedAt
issueSchema.pre("save", function () {
  if (!this.department && this.category) {
    this.department = this.category;
  }
  if (this.status === "resolved" && !this.resolvedAt) {
    this.resolvedAt = new Date();
  }
  if (
    this.location &&
    Number.isFinite(this.location.lat) &&
    Number.isFinite(this.location.lng)
  ) {
    this.geoLocation = {
      type: "Point",
      coordinates: [this.location.lng, this.location.lat],
    };
  }
});

issueSchema.index({ geoLocation: "2dsphere" }, { sparse: true });
issueSchema.index({ status: 1, category: 1, createdAt: -1 });
issueSchema.index({ department: 1, status: 1, createdAt: -1 });
issueSchema.index({ reportedBy: 1, createdAt: -1 });

module.exports = mongoose.model("Issue", issueSchema);
