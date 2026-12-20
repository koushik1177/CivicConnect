# Security Design & Threat Model

## Security Architecture
- **Session & Token Handling:** Access tokens (`1h` expiry) and rotating refresh tokens (`7d` expiry, SHA-256 hashed in MongoDB) are issued in `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookies. `POST /api/auth/logout` revokes the refresh token and clears cookies. Refresh token reuse revokes all active sessions for the user.
- **CSRF Protection:** Cookie-authenticated state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) require a matching double-submit `csrf_token` cookie and `X-CSRF-Token` header plus origin verification.
- **Password & Brute-Force Protection:** Passwords require >= 8 characters with at least 1 letter and 1 number, hashed with `bcryptjs`. Accounts lock for 15 minutes after 5 consecutive failed logins (`423 Locked`), alongside rate limiting (`express-rate-limit`, pluggable Redis store).
- **RBAC & Provisioning:** Public `/api/auth/register` blocks `admin` registration and places `department` requests into `pending` approval (`isActive: false`) until approved by an administrator.
- **Media & Upload Security:** Uploaded files are constrained by Multer (5 MB, extension + MIME allowlist) and verified by magic-byte inspection (`JPEG`, `PNG`, `WebP`). Media is served exclusively via `GET /api/issues/:id/media/:filename` after ownership/department/admin authorization and path-traversal checks.
- **HTTP Hardening:** `helmet` enforces CSP, `X-Content-Type-Options: nosniff`, and `frame-ancestors: 'none'`. All inputs are validated via `zod`.

## Threat Model Summary

| Threat | Mitigation |
|---|---|
| XSS token theft | JWTs stored in `HttpOnly` cookies (removed from `localStorage`). |
| CSRF on cookie sessions | Double-submit `X-CSRF-Token` + `SameSite=Lax` + Origin validation. |
| Privilege escalation (dept/admin) | Server-side role enforcement + admin approval gate for departments. |
| Malicious file upload / polyglot | Extension + MIME + magic-byte signature verification + `nosniff`. |
| Unauthorized evidence access | Protected `/api/issues/:id/media/:filename` route; public `/uploads` removed. |
| Brute-force credential stuffing | Rate limiting + 5-attempt account lockout. |
| Prompt injection in civic photos | AI outputs are strictly schema-validated (`civicAI.js`) and advisory only; human review can override. |

## Reporting a Vulnerability
Please open a private security advisory or contact the repository maintainer directly rather than posting exploit details in public issues.
