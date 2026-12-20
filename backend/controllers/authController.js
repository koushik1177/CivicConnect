// backend/controllers/authController.js
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const RefreshToken = require("../models/RefreshToken");
const { parseCookies } = require("../middlewares/auth");
const {
  VALID_CATEGORIES,
  sanitizeText,
  isStrongPassword,
  PASSWORD_POLICY_MESSAGE,
} = require("../middlewares/validate");

const MAX_FAILED_LOGINS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const ACCESS_COOKIE_MAX_AGE_MS = 60 * 60 * 1000; // 1 hour

const isProd = () => process.env.NODE_ENV === "production";

const generateAccessToken = (userId) => {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "1h",
  });
};

const hashToken = (raw) =>
  crypto.createHash("sha256").update(String(raw)).digest("hex");

async function issueSessionCookies(res, userId) {
  const accessToken = generateAccessToken(userId);
  const rawRefresh = crypto.randomBytes(48).toString("hex");
  const refreshHash = hashToken(rawRefresh);
  const csrfToken = crypto.randomBytes(32).toString("hex");

  await RefreshToken.create({
    userId,
    tokenHash: refreshHash,
    expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
  });

  const cookieBase = {
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax",
  };

  res.cookie("access_token", accessToken, {
    ...cookieBase,
    path: "/",
    maxAge: ACCESS_COOKIE_MAX_AGE_MS,
  });

  res.cookie("refresh_token", rawRefresh, {
    ...cookieBase,
    path: "/api/auth",
    maxAge: REFRESH_TTL_MS,
  });

  // Readable double-submit CSRF cookie
  res.cookie("csrf_token", csrfToken, {
    httpOnly: false,
    secure: isProd(),
    sameSite: "lax",
    path: "/",
    maxAge: REFRESH_TTL_MS,
  });

  return { accessToken, csrfToken };
}

function clearSessionCookies(res) {
  const opts = {
    secure: isProd(),
    sameSite: "lax",
  };
  res.clearCookie("access_token", { ...opts, httpOnly: true, path: "/" });
  res.clearCookie("token", { ...opts, httpOnly: false, path: "/" });
  res.clearCookie("refresh_token", { ...opts, httpOnly: true, path: "/api/auth" });
  res.clearCookie("csrf_token", { ...opts, httpOnly: false, path: "/" });
}

// ─── POST /api/auth/register ──────────────────────────────────────────────────
const register = async (req, res) => {
  const name = sanitizeText(req.body.name, 120);
  const password = req.body.password;
  const role =
    typeof req.body.role === "string" ? req.body.role.trim().toLowerCase() : "citizen";
  const department =
    typeof req.body.department === "string"
      ? req.body.department.trim().toLowerCase()
      : null;
  const phone = sanitizeText(req.body.phone, 30);
  const email =
    typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";

  if (!name || !email) {
    return res.status(400).json({
      success: false,
      message: "Name and valid email are required.",
    });
  }

  if (!isStrongPassword(password)) {
    return res.status(400).json({
      success: false,
      message: PASSWORD_POLICY_MESSAGE,
    });
  }

  if (role === "admin") {
    return res.status(403).json({
      success: false,
      message: "Administrator accounts cannot be self-registered.",
    });
  }

  const allowedSelfRoles = ["citizen", "department"];
  const userRole = allowedSelfRoles.includes(role) ? role : "citizen";

  if (userRole === "department") {
    if (!department || !VALID_CATEGORIES.includes(department)) {
      return res.status(400).json({
        success: false,
        message: "A valid department is required for department account requests.",
      });
    }
  }

  const userExists = await User.findOne({ email });
  if (userExists) {
    return res
      .status(409)
      .json({ success: false, message: "Email already registered." });
  }

  const isDepartmentRequest = userRole === "department";

  const user = await User.create({
    name,
    email,
    password,
    role: userRole,
    department: isDepartmentRequest ? department : null,
    approvalStatus: isDepartmentRequest ? "pending" : "approved",
    isActive: !isDepartmentRequest,
    phone: phone || undefined,
  });

  if (isDepartmentRequest) {
    return res.status(201).json({
      success: true,
      pendingApproval: true,
      message:
        "Department account request submitted. An administrator must approve your account before you can sign in.",
      user: {
        id: user._id,
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        approvalStatus: user.approvalStatus,
      },
    });
  }

  const { accessToken } = await issueSessionCookies(res, user._id);

  res.status(201).json({
    success: true,
    token: accessToken,
    user: {
      id: user._id,
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department,
      approvalStatus: user.approvalStatus,
      points: user.points || 0,
    },
  });
};

// ─── POST /api/auth/login ─────────────────────────────────────────────────────
const login = async (req, res) => {
  const { password } = req.body;
  const email =
    typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";

  if (!email || typeof password !== "string" || !password) {
    return res
      .status(400)
      .json({ success: false, message: "Email and password are required." });
  }

  const user = await User.findOne({ email }).select("+password");

  if (user && user.lockUntil && user.lockUntil.getTime() > Date.now()) {
    const minutesLeft = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
    return res.status(423).json({
      success: false,
      message: `Account temporarily locked due to repeated failed logins. Try again in ${minutesLeft} minute(s).`,
    });
  }

  if (!user || !(await user.matchPassword(password))) {
    if (user) {
      const nextAttempts = (user.failedLoginAttempts || 0) + 1;
      user.failedLoginAttempts = nextAttempts;
      if (nextAttempts >= MAX_FAILED_LOGINS) {
        user.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
      }
      await user.save();
    }
    return res
      .status(401)
      .json({ success: false, message: "Invalid email or password." });
  }

  if (user.role === "department" && user.approvalStatus === "pending") {
    return res.status(403).json({
      success: false,
      message: "Your department account is pending administrator approval.",
    });
  }

  if (user.role === "department" && user.approvalStatus === "rejected") {
    return res.status(403).json({
      success: false,
      message: "Your department account request was rejected.",
    });
  }

  if (!user.isActive) {
    return res
      .status(403)
      .json({ success: false, message: "Account deactivated. Contact admin." });
  }

  if (user.failedLoginAttempts > 0 || user.lockUntil) {
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();
  }

  const { accessToken } = await issueSessionCookies(res, user._id);

  res.status(200).json({
    success: true,
    token: accessToken,
    user: {
      id: user._id,
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department,
      approvalStatus: user.approvalStatus,
      points: user.points || 0,
    },
  });
};

// ─── POST /api/auth/refresh ───────────────────────────────────────────────────
const refresh = async (req, res) => {
  const cookies = parseCookies(req.headers.cookie);
  const rawRefresh = cookies.refresh_token || req.body?.refreshToken;

  if (!rawRefresh) {
    return res
      .status(401)
      .json({ success: false, message: "Refresh token missing." });
  }

  const tokenHash = hashToken(rawRefresh);
  const stored = await RefreshToken.findOne({ tokenHash });

  if (!stored) {
    clearSessionCookies(res);
    return res
      .status(401)
      .json({ success: false, message: "Invalid refresh token." });
  }

  // Reuse detection: if a revoked token is replayed, revoke all tokens for the user
  if (stored.revokedAt) {
    await RefreshToken.updateMany(
      { userId: stored.userId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    clearSessionCookies(res);
    return res
      .status(401)
      .json({ success: false, message: "Refresh token reuse detected. Session revoked." });
  }

  if (stored.expiresAt.getTime() <= Date.now()) {
    stored.revokedAt = new Date();
    await stored.save();
    clearSessionCookies(res);
    return res
      .status(401)
      .json({ success: false, message: "Refresh token expired." });
  }

  const user = await User.findById(stored.userId).select("-password");
  if (!user || !user.isActive || (user.role === "department" && user.approvalStatus !== "approved")) {
    stored.revokedAt = new Date();
    await stored.save();
    clearSessionCookies(res);
    return res
      .status(403)
      .json({ success: false, message: "Account is not active." });
  }

  const { accessToken } = await issueSessionCookies(res, user._id);
  stored.revokedAt = new Date();
  await stored.save();

  res.status(200).json({
    success: true,
    token: accessToken,
    user: {
      id: user._id,
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department,
      approvalStatus: user.approvalStatus,
      points: user.points || 0,
    },
  });
};

// ─── POST /api/auth/logout ────────────────────────────────────────────────────
const logout = async (req, res) => {
  const cookies = parseCookies(req.headers.cookie);
  const rawRefresh = cookies.refresh_token || req.body?.refreshToken;

  if (rawRefresh) {
    const tokenHash = hashToken(rawRefresh);
    await RefreshToken.findOneAndUpdate(
      { tokenHash, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
  }

  clearSessionCookies(res);
  res.status(200).json({ success: true, message: "Logged out successfully." });
};

// ─── GET /api/auth/csrf ───────────────────────────────────────────────────────
const getCsrfToken = async (req, res) => {
  const cookies = parseCookies(req.headers.cookie);
  let csrfToken = cookies.csrf_token;
  if (!csrfToken) {
    csrfToken = crypto.randomBytes(32).toString("hex");
    res.cookie("csrf_token", csrfToken, {
      httpOnly: false,
      secure: isProd(),
      sameSite: "lax",
      path: "/",
      maxAge: REFRESH_TTL_MS,
    });
  }
  res.status(200).json({ success: true, csrfToken });
};

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────
const getMe = async (req, res) => {
  res.status(200).json({
    success: true,
    user: req.user,
    points: req.user?.points || 0,
  });
};

// ─── PATCH /api/auth/profile ──────────────────────────────────────────────────
const updateProfile = async (req, res) => {
  const updates = {};
  if (req.body.name !== undefined) {
    const cleanName = sanitizeText(req.body.name, 120);
    if (!cleanName) {
      return res
        .status(400)
        .json({ success: false, message: "Name cannot be empty." });
    }
    updates.name = cleanName;
  }
  if (req.body.phone !== undefined) {
    updates.phone = sanitizeText(req.body.phone, 30);
  }

  const user = await User.findByIdAndUpdate(req.user._id, updates, {
    new: true,
    runValidators: true,
  });

  res.status(200).json({ success: true, user });
};

// ─── POST /api/auth/change-password ───────────────────────────────────────────
const changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  if (typeof currentPassword !== "string" || !isStrongPassword(newPassword)) {
    return res.status(400).json({
      success: false,
      message: PASSWORD_POLICY_MESSAGE,
    });
  }
  const user = await User.findById(req.user._id).select("+password");

  if (!(await user.matchPassword(currentPassword))) {
    return res
      .status(400)
      .json({ success: false, message: "Current password is incorrect." });
  }

  user.password = newPassword;
  await user.save();

  res
    .status(200)
    .json({ success: true, message: "Password changed successfully." });
};

module.exports = {
  register,
  login,
  refresh,
  logout,
  getCsrfToken,
  getMe,
  updateProfile,
  changePassword,
};
