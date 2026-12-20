# US CMA Learning Platform — Backend API

Node.js + Express 5 + TypeScript (ESM) + Prisma 7 on **plain PostgreSQL**.
Supabase is used purely as a Postgres host: there is **no** Supabase Auth, SDK, RLS or Storage.
Authentication (JWT + rotating refresh tokens + bcrypt) and authorization (roles table) are implemented in this codebase,
so moving to AWS RDS is a connection-string change.

## Project layout

```
src/
  config/        env (zod), logger (winston), constants
  lib/           prisma client, ApiError, ApiResponse, asyncHandler
  middlewares/   authenticate, authorize, validate, errorHandler, rateLimit, requestLogger
  validators/    zod schemas (auth, profile, catalog, content, question, assessment, dashboard, common)
  services/      business logic (all DB access)
  controllers/   thin HTTP wrappers (asyncHandler + sendSuccess)
  routes/        route modules, mounted under /api/v1 in routes/index.ts
  utils/         password, token (JWT + sha256), cookie, pagination, grading, ...
prisma/
  schema.prisma  source of truth (do not edit casually)
  migrations/
  seed.ts        idempotent seed
```

## Setup

```bash
cd backend
npm install
cp .env.example .env          # then fill in DATABASE_URL, DIRECT_URL and JWT secrets
npm run prisma:generate
npm run prisma:migrate:deploy # applies prisma/migrations to DIRECT_URL
npm run prisma:seed           # roles, admin users, CMA parts, sample content
npm run dev                   # http://localhost:5000
```

Useful scripts

| Script                          | Purpose                                                                      |
| ------------------------------- | ---------------------------------------------------------------------------- |
| `npm run dev`                   | `tsx watch src/server.ts`                                                    |
| `npm run build` / `npm start`   | compile to `dist/` and run                                                   |
| `npm run typecheck`             | `tsc --noEmit` (app code)                                                    |
| `npm run typecheck:all`         | also type-checks `prisma/seed.ts`                                            |
| `npm run test`                  | unit tests for grading, content status, and authorize                        |
| `npm run prisma:migrate`        | `prisma migrate dev` (create + apply a migration locally)                    |
| `npm run prisma:migrate:deploy` | `prisma migrate deploy` (CI / production)                                    |
| `npm run prisma:seed`           | run `prisma/seed.ts` (also wired to `prisma db seed` via `prisma.config.ts`) |

Seed users (**`SEED_ADMIN_PASSWORD` is required**, min 8 chars locally; 16+ in production):

- `owner@uscma.local` — `PLATFORM_OWNER` (override with `SEED_PLATFORM_OWNER_EMAIL`)
- `admin@uscma.local` — `ADMIN` (override with `SEED_ADMIN_EMAIL`)

Re-running the seed is safe for content and **resets passwords** for those privileged seed emails to `SEED_ADMIN_PASSWORD`. Privileged roles are **not** granted to a pre-existing self-registered account with the same email.
The seed needs `DATABASE_URL` + `SEED_ADMIN_PASSWORD`; it does not require JWT secrets. Changing `.env` alone does nothing until you run `npm run prisma:seed`.

## Environment variables

Required at app runtime: `DATABASE_URL`, `DIRECT_URL`, `JWT_ACCESS_SECRET` (>= 32 chars), `JWT_REFRESH_SECRET` (>= 32 chars).
Everything else has a default. Empty values (`FOO=`) are treated as unset.

| Variable                                            | Default                                       | Notes                                                                                     |
| --------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `NODE_ENV`                                          | `development`                                 | `development` / `test` / `production`                                                     |
| `PORT`                                              | `5000`                                        |                                                                                           |
| `API_PREFIX`                                        | `/api/v1`                                     |                                                                                           |
| `CLIENT_URL`                                        | `http://localhost:5173`                       |                                                                                           |
| `CORS_ORIGINS`                                      | `http://localhost:5173,http://localhost:3000` | comma separated allow-list                                                                |
| `CORS_CREDENTIALS`                                  | `true`                                        | needed for the refresh cookie                                                             |
| `TRUST_PROXY`                                       | `false`                                       | `true` = 1 hop; or a hop count (set behind ALB / nginx so rate limiting sees real IPs)    |
| `DATABASE_URL`                                      | —                                             | app connection (pooled URL is fine)                                                       |
| `DIRECT_URL`                                        | —                                             | direct / session connection used by Prisma CLI                                            |
| `DB_SSL`                                            | `false`                                       | TLS is also auto-enabled for `supabase.*`, `rds.amazonaws.com` and `sslmode=require` URLs |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`           | —                                             | required                                                                                  |
| `JWT_ACCESS_EXPIRES_IN` / `JWT_REFRESH_EXPIRES_IN`  | `15m` / `7d`                                  |                                                                                           |
| `COOKIE_SECURE`                                     | `true` in production, else `false`            | forced `true` when `COOKIE_SAME_SITE=none`                                                |
| `COOKIE_SAME_SITE`                                  | `lax`                                         | `lax` / `strict` / `none`                                                                 |
| `COOKIE_DOMAIN`                                     | unset                                         |                                                                                           |
| `EXPOSE_REFRESH_TOKEN_IN_BODY`                      | `false`                                       | non-browser clients may opt in to getting the refresh token in JSON                       |
| `BCRYPT_ROUNDS`                                     | `12`                                          | 4–15                                                                                      |
| `PASSWORD_RESET_TOKEN_TTL_MINUTES`                  | `30`                                          |                                                                                           |
| `REQUEST_BODY_LIMIT`                                | `1mb`                                         |                                                                                           |
| `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX`           | `900000` / `300`                              | whole API, per IP                                                                         |
| `AUTH_RATE_LIMIT_WINDOW_MS` / `AUTH_RATE_LIMIT_MAX` | `900000` / `20`                               | register / login / refresh (forgot/reset use half, min 3)                                 |
| `LOG_LEVEL`                                         | `info`                                        | `error` / `warn` / `info` / `http` / `debug`                                              |
| `SEED_ADMIN_PASSWORD`                               | — (required to seed)                          | min 8 locally; 16+ in production; re-seed applies it to seed admin/owner                  |
| `SEED_PLATFORM_OWNER_EMAIL`                         | `owner@uscma.local`                           | seed only                                                                                 |
| `SEED_ADMIN_EMAIL`                                  | `admin@uscma.local`                           | seed only                                                                                 |
| `DB_SSL_REJECT_UNAUTHORIZED`                        | `true`                                        | set `false` only for local/self-signed tunnels                                            |

## Response format

```jsonc
// success
{ "success": true, "data": { }, "meta": { "page": 1, "limit": 20, "total": 3, "totalPages": 1, "hasNextPage": false, "hasPreviousPage": false }, "message": "optional" }
// error
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Request validation failed", "details": [ { "path": "email", "message": "..." } ] } }
```

Pagination: `?page=1&limit=20` (defaults 1 / 20, max limit 100).

## Authentication model

- **Access token**: JWT `{ userId, role, email }`, sent as `Authorization: Bearer <token>`.
  `role` is the highest-privilege role of the user (`PLATFORM_OWNER` > `ADMIN` > `STUDENT`). It is stateless, so a suspended
  user keeps API access until the access token (15 min) expires; refresh is blocked immediately.
- **Refresh token**: JWT stored in the HTTP-only cookie `cma_refresh` (`SameSite=Lax`, `Path=/`, `Secure` in production).
  Only its **SHA-256 hash** is stored (`refresh_tokens.token_hash`). `/auth/refresh` accepts the cookie or `{ "refreshToken" }` in the body.
- **Rotation**: every refresh revokes the presented token and issues a new one. Presenting an already revoked token revokes all of
  that user's sessions (token-theft protection).
- **Password reset**: random 256-bit token, only its SHA-256 hash is stored, single-use, expires after
  `PASSWORD_RESET_TOKEN_TTL_MINUTES`. **No email is sent**; in `development` the raw token is written to the log so the flow can be
  tested. Resetting a password revokes all refresh tokens. `forgot-password` always returns the same message.
- Registration always assigns the `STUDENT` role through `user_roles`.

## API (`/api/v1`, all endpoints below `auth` require a Bearer token)

| Method      | Path                                     | Description                                                                                                        |
| ----------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| GET         | `/health`                                | liveness (no DB)                                                                                                   |
| GET         | `/health/ready`                          | readiness (runs `SELECT 1`)                                                                                        |
| POST        | `/auth/register`                         | `{ fullName, email, password }` → `{ user, accessToken }` + cookie                                                 |
| POST        | `/auth/login`                            | `{ email, password }` → `{ user, accessToken }` + cookie                                                           |
| POST        | `/auth/refresh`                          | rotate refresh token (cookie or body)                                                                              |
| POST        | `/auth/logout`                           | revoke refresh token, clear cookie                                                                                 |
| POST        | `/auth/forgot-password`                  | `{ email }` — always succeeds                                                                                      |
| POST        | `/auth/reset-password`                   | `{ token, password }`                                                                                              |
| GET         | `/auth/me`                               | current user                                                                                                       |
| GET / PATCH | `/profile`                               | `fullName, targetExamDate (YYYY-MM-DD), selectedCmaPartId, weeklyStudyHours, notificationPreferences`              |
| GET         | `/catalog/parts`                         | active CMA parts                                                                                                   |
| GET         | `/catalog/parts/:partId/subjects`        |                                                                                                                    |
| GET         | `/catalog/subjects/:subjectId/topics`    |                                                                                                                    |
| GET         | `/catalog/topics/:topicId/subtopics`     |                                                                                                                    |
| GET         | `/topics/:topicId/notes`                 | PUBLISHED only, paginated                                                                                          |
| GET         | `/topics/:topicId/formulas`              | PUBLISHED only, paginated                                                                                          |
| GET         | `/topics/:topicId/flashcards`            | PUBLISHED only, paginated                                                                                          |
| GET         | `/questions`                             | filters: `cmaPartId, subjectId, topicId, subtopicId, difficulty, questionType, search` — no answers / explanations |
| GET         | `/questions/:id`                         | options without `isCorrect`, no explanation                                                                        |
| POST        | `/questions/:id/attempt`                 | `{ selectedOptionId }` (or `{ numericAnswer }`) → `isCorrect, correctOptionId, explanation, topic`                 |
| GET         | `/tests`                                 | published & currently available tests (+ your last attempt)                                                        |
| GET         | `/tests/:id`                             | metadata, topic breakdown, your recent attempts                                                                    |
| POST        | `/tests/:id/start`                       | creates (201) or resumes (200) an attempt; returns questions without answers                                       |
| PATCH       | `/test-attempts/:attemptId/answers`      | `{ answers: [{ questionId, selectedOptionId \| numericAnswer \| null, timeSpentSeconds? }] }`                      |
| POST        | `/test-attempts/:attemptId/submit`       | idempotent; scores and returns the result                                                                          |
| GET         | `/test-attempts/:attemptId/result`       | result + answer review (only after submit)                                                                         |
| GET         | `/dashboard/summary`                     | practice / test stats, open mistakes, top weak areas, readiness                                                    |
| GET         | `/dashboard/weak-areas`                  | `limit, minAttempts, threshold` — topics below `threshold`% accuracy                                               |
| GET         | `/dashboard/mistakes`                    | `resolved` (default `false`), `topicId`, pagination                                                                |
| POST        | `/dashboard/mistakes/:mistakeId/resolve` | mark mistake resolved (owner only)                                                                                 |
| POST        | `/dashboard/mistakes/:mistakeId/retry`   | safe question payload for retry (no answer key)                                                                    |
| POST        | `/progress/topics/:topicId`              | upsert topic progress (`notesCompleted?`)                                                                          |
| POST        | `/progress/flashcards/:flashcardId`      | upsert flashcard progress (`known`)                                                                                |
| GET / POST  | `/revision/plan`                         | get active plan or regenerate from weak areas / mistakes                                                           |
| PATCH       | `/revision/tasks/:taskId`                | `{ status: COMPLETED \| SKIPPED }`                                                                                 |
| GET         | `/notifications`                         | in-app notifications                                                                                               |
| PATCH       | `/notifications/:id/read`                | mark notification read                                                                                             |
| `*`         | `/admin/*`                               | ADMIN / PLATFORM_OWNER CMS: catalog, content, questions, tests, users (+ audit log)                                |

### Assessment rules

- Attempt time is enforced with `expires_at` (`startedAt + durationMinutes`). If a save/submit/result request arrives after
  `expires_at`, the attempt is auto-submitted and scored with the answers saved so far (`ATTEMPT_EXPIRED` is returned for saves).
- Submit runs in one transaction guarded by a Postgres advisory lock: status `SUBMITTED` → grading → `test_topic_results` rows →
  `SCORED`. Calling it again (or concurrently) returns the existing result.
- Correct answers are never sent before submission. The answer key is frozen into `test_attempts.test_snapshot` when the
  attempt starts and is never returned by the API.
- `passingScore` is compared against `score` in marks (same unit as `totalMarks`).
- Wrong answers (practice or test) create/refresh an open `mistakes` row; answering correctly later resolves it.

## Moving from Supabase to AWS RDS

Nothing in the code is Supabase-specific.

1. Create an RDS PostgreSQL instance (the schema uses `gen_random_uuid()` and the `vector` extension, so use PostgreSQL 13+ and
   run `CREATE EXTENSION IF NOT EXISTS vector;` as a privileged user — the pgvector extension is available on RDS).
2. Dump / restore the data (`pg_dump` → `pg_restore`), or run `npm run prisma:migrate:deploy` + `npm run prisma:seed` on an empty database.
3. Point `DATABASE_URL` and `DIRECT_URL` at RDS (use the RDS endpoint, or RDS Proxy for `DATABASE_URL`). TLS is enabled
   automatically for `*.rds.amazonaws.com`; otherwise set `DB_SSL=true`.
4. Run behind an ALB / reverse proxy with `TRUST_PROXY=true`, `NODE_ENV=production` and the real `CORS_ORIGINS`.

Raw SQL is limited to `pg_advisory_xact_lock` and the dashboard aggregations (standard PostgreSQL). If you use PgBouncer in
_transaction_ mode (Supabase pooler / RDS Proxy), that is fine: advisory locks are transaction-scoped.
