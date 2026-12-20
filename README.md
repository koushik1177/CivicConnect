# CivicConnect AI – Smart Civic Issue Reporting & Resolution Platform

[![CI](https://github.com/koushik1177/CivicConnect-AI/actions/workflows/ci.yml/badge.svg)](https://github.com/koushik1177/CivicConnect-AI/actions/workflows/ci.yml)
![Backend Coverage](https://img.shields.io/badge/backend%20coverage-88%25-brightgreen)
![Node](https://img.shields.io/badge/node-%3E%3D22-blue)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

CivicConnect AI is a full-stack civic engagement and issue-resolution platform that connects citizens, municipal administrators, and utility departments through location-aware reporting, AI-assisted classification with human review, geospatial duplicate detection, live analytics, and notification tracking.

---

## Quick Start (Under 5 Minutes)

### Option A: Docker Compose (Recommended)
```bash
git clone https://github.com/koushik1177/CivicConnect-AI.git
cd CivicConnect-AI
docker compose up --build
```
- **Frontend:** http://localhost:3000
- **Backend API:** http://localhost:5000/api/health
- **Interactive API Docs (Swagger):** http://localhost:5000/api/docs

Optional demo seed (creates sample citizen, department, and admin accounts + 2 issues):
```bash
docker compose exec backend npm run seed
```

### Option B: Local Development
1. **Backend:**
   ```bash
   cd backend
   npm ci
   cp .env.example .env   # set MONGO_URI and a 32+ char JWT_SECRET
   npm run seed           # optional demo data
   npm run dev
   ```
2. **Frontend:**
   ```bash
   cd frontend
   npm ci
   cp .env.example .env.local
   npm run dev
   ```

---

## System Architecture

```mermaid
flowchart LR
  C[Next.js 16 + TypeScript + Tailwind + Zustand + Leaflet] -->|HttpOnly Cookies + CSRF + HTTPS| API[Express API<br/>Helmet + Rate Limit + Zod + Pino + Swagger]
  API --> DB[(MongoDB + Mongoose<br/>2dsphere Geo + Indexes)]
  API --> AI[Google Gemini API<br/>Classification & Before/After Comparison]
  API --> SMTP[SMTP via Nodemailer<br/>Optional Email Alerts]
  API --> ST[Storage Interface<br/>Local Disk or S3-Compatible]
```

## Database Design (ER Diagram)

```mermaid
erDiagram
  USER ||--o{ ISSUE : reports
  USER ||--o{ ISSUE : assigned_to
  USER ||--o{ REFRESH_TOKEN : owns
  USER ||--o{ CONFIRMATION : submits
  USER ||--o{ ACTIVITY_LOG : performs
  USER ||--o{ NOTIFICATION : receives
  ISSUE ||--o{ CONFIRMATION : has
  ISSUE ||--o{ ACTIVITY_LOG : tracks
  ISSUE ||--o{ NOTIFICATION : triggers

  USER {
    ObjectId _id
    string name
    string email
    string role "citizen | department | admin"
    string department
    string approvalStatus "approved | pending | rejected"
    number failedLoginAttempts
    date lockUntil
  }
  ISSUE {
    ObjectId _id
    string title
    string category
    string status "pending | in_progress | resolved | rejected"
    string priority "low | medium | high"
    object geoLocation "GeoJSON Point (2dsphere)"
    string[] imageHashes
    object aiAnalysis "modelVersion, promptVersion, latencyMs"
    object aiReview
    object duplicateCheck
  }
```

---

## Key Features & Security Design
- **Authentication & Session Security:** `HttpOnly`, `SameSite=Lax`, `Secure` (production) access (`1h`) and rotating refresh (`7d`, SHA-256 hashed in DB) cookies, double-submit `X-CSRF-Token` protection, 5-attempt account lockout, and `>= 8` char letter+number password policy. See [docs/SECURITY.md](docs/SECURITY.md).
- **Protected Media & Storage Interface:** Magic-byte validation (`JPEG`, `PNG`, `WebP`), authenticated `/api/issues/:id/media/:filename` access control, and pluggable local/S3 storage ([backend/services/storageService.js](backend/services/storageService.js)).
- **Smart Duplicate Detection:** Combines MongoDB `2dsphere` `$nearSphere` geo queries, term-frequency cosine text similarity, SHA-256 image hashes, and AI visual tags with transparent matching reasons.
- **AI Classification & Evaluation:** Gemini integration with `uncertain` confidence gating, latency/version logging, and admin human-in-the-loop override. See [docs/AI_EVALUATION.md](docs/AI_EVALUATION.md).
- **Civic Intelligence Dashboard:** Live MongoDB aggregations for resolution time, department performance, daily trends, top categories, and geographic hotspots.
- **Multilingual Citizen Dashboard:** English, Telugu, and Hindi support with `ActivityLog` progress timeline and deduplicated notifications.

---

## API Documentation
Interactive OpenAPI 3.0 documentation is served at **`GET /api/docs`** (and raw JSON at **`GET /api/docs.json`**).

---

## Testing & Coverage

### Backend (Unit + `mongodb-memory-server` Integration + `c8` >= 80%)
```bash
cd backend
npm run lint
npm run test:coverage
```
Current measured coverage: **87.96% statements/lines, 88.32% functions** across 24 tests.

### Frontend (Type-Check, Lint, Vitest, Playwright E2E, Build)
```bash
cd frontend
npx tsc --noEmit
npm run lint
npm test
npm run build
npm run test:e2e
```

---

## Documentation
- [Security Design & Threat Model](docs/SECURITY.md)
- [AI Evaluation Report](docs/AI_EVALUATION.md)
- [Verification Report](docs/VERIFICATION.md)
- [Contributing Guide](CONTRIBUTING.md)

---

## Limitations & Future Work
- **AI Dataset Evaluation:** The 22-case baseline in `backend/scripts/eval-ai.js` evaluates recorded fixtures; live field accuracy depends on image quality and lighting.
- **Near-Duplicate Image Matching:** Uses exact SHA-256 file hashes + AI visual object overlap; perceptual hashing (`pHash`) can be added for resized/cropped duplicates.
- **Real-Time Updates:** Notifications currently poll on view/open; WebSockets (Socket.IO) can be added for instant push updates.
- **Lighthouse Accessibility Audit:** Accessibility attributes (`aria-*`, semantic `<label>`/`<nav>`/`<dialog>`) are implemented, but a live browser Lighthouse run was not executed in this headless CLI environment.

## License
[MIT](LICENSE)
