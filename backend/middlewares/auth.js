// backend/middlewares/auth.js
const jwt = require("jsonwebtoken");
const User = require("../models/User");

function parseCookies(cookieHeader) {
  const map = {};
  if (!cookieHeader || typeof cookieHeader !== "string") return map;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        map[key] = decodeURIComponent(val);
      } catch {
        map[key] = val;
      }
    }
  }
  return map;
}

/**
 * Extract JWT from Authorization Bearer header or HttpOnly access_token cookie.
 */
function extractToken(req) {
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer ")
  ) {
    return req.headers.authorization.split(" ")[1];
  }

  const cookies = parseCookies(req.headers.cookie);
  return cookies.access_token || cookies.token || null;
}

// ─── Protect: verify JWT and attach user to req ───────────────────────────────
const protect = async (req, res, next) => {
  const hasBearer = Boolean(
    req.headers.authorization && req.headers.authorization.startsWith("Bearer ")
  );
  const token = extractToken(req);

  if (!token) {
    return res
      .status(401)
      .json({ success: false, message: "Not authorized. No token provided." });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("-password");

    if (!user) {
      return res
        .status(401)
        .json({ success: false, message: "User not found. Token invalid." });
    }

    if (user.role === "department" && user.approvalStatus !== "approved") {
      return res.status(403).json({
        success: false,
        message: "Department account is pending administrator approval.",
      });
    }

    if (!user.isActive) {
      return res
        .status(403)
        .json({ success: false, message: "Account has been deactivated." });
    }

    req.user = user;
    req.authMethod = hasBearer ? "bearer" : "cookie";
    next();
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return res
        .status(401)
        .json({ success: false, message: "Token expired. Please login again." });
    }
    return res
      .status(401)
      .json({ success: false, message: "Invalid token." });
  }
};

// ─── Authorize: restrict to specific roles ────────────────────────────────────
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Role '${req.user?.role || "unknown"}' is not authorized for this action.`,
      });
    }
    next();
  };
};

module.exports = { protect, authorize, extractToken, parseCookies };
