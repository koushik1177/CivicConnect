const crypto = require("crypto");
const { parseCookies } = require("./auth");

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const CSRF_EXEMPT_PATHS = new Set([
  "/api/auth/login",
  "/api/auth/register",
]);

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Double-submit CSRF + Origin check for cookie-authenticated state-changing requests.
 * Bearer-authenticated requests are exempt because browsers do not auto-attach Authorization headers.
 */
function csrfProtection(allowedOrigins = []) {
  return (req, res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();

    const fullPath = `${req.baseUrl || ""}${req.path || ""}` || req.originalUrl?.split("?")[0];
    if (CSRF_EXEMPT_PATHS.has(fullPath)) return next();

    // Bearer-token API/test clients are not vulnerable to cookie CSRF
    if (req.headers.authorization && req.headers.authorization.startsWith("Bearer ")) {
      return next();
    }

    const cookies = parseCookies(req.headers.cookie);
    const hasSessionCookie = Boolean(
      cookies.access_token || cookies.token || cookies.refresh_token
    );

    if (!hasSessionCookie) {
      return next();
    }

    // Optional Origin / Referer check when header is provided by browser
    const origin = req.headers.origin;
    if (origin && allowedOrigins.length > 0 && !allowedOrigins.includes(origin)) {
      return res.status(403).json({
        success: false,
        message: "CSRF check failed: untrusted origin.",
      });
    }

    const headerToken = req.headers["x-csrf-token"];
    const cookieToken = cookies.csrf_token;

    if (!headerToken || !cookieToken || !safeEqual(String(headerToken), String(cookieToken))) {
      return res.status(403).json({
        success: false,
        message: "CSRF token missing or invalid.",
      });
    }

    return next();
  };
}

module.exports = { csrfProtection };
