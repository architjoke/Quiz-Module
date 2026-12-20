# 🎓 US CMA Learning Platform

A full-stack exam-prep platform for the **US CMA** (Certified Management Accountant) exam: a structured question bank, practice mode, **timed mock tests with server-side scoring**, revision plans and an exam-readiness score, plus an admin panel to manage all of it.

![TypeScript](https://img.shields.io/badge/TypeScript-0f172a?style=flat-square&logo=typescript&logoColor=3178C6)
![React](https://img.shields.io/badge/React-0f172a?style=flat-square&logo=react&logoColor=61DAFB)
![Express](https://img.shields.io/badge/Express_5-0f172a?style=flat-square&logo=express&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma_7-0f172a?style=flat-square&logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-0f172a?style=flat-square&logo=postgresql&logoColor=4169E1)
![Zod](https://img.shields.io/badge/Zod-0f172a?style=flat-square&logo=zod&logoColor=3E67B1)

| | |
|---|---|
| **Backend** | ~9k lines of TypeScript · **70 API endpoints** · **52 database models** · 4 migrations |
| **Frontend** | ~5k lines of React + TypeScript · 8 feature modules |
| **Roles** | Student · Admin · Platform owner |

---

## ✨ What students get

- **Syllabus-mapped content:** CMA Part → Subject → Topic → Subtopic, with notes, formulas, flashcards and case studies
- **Practice mode:** MCQs by topic and difficulty, with instant feedback, explanations and a mistakes log to revisit
- **Timed mock tests:** countdown timer, resume a running attempt, **auto-submit when time runs out**, topic-wise results
- **Revision plans:** generated task lists for revision, with progress tracking
- **Readiness score:** one 0–100 number that blends practice accuracy, test results, mistakes resolved and syllabus coverage, and stays fair when some data is still missing
- **Dashboard and profile:** progress per topic, recent attempts, notifications

## 🛠️ What admins get

- Manage the catalog (parts, subjects, topics), content, questions, options and tests
- Draft → published content workflow
- User management with roles and permissions
- An audit log of admin actions

## 🔒 Engineering highlights

- **Answers never leave the server.** Correct options and explanations are deliberately excluded from test payloads; grading happens on the backend.
- **Frozen test snapshots.** When an attempt starts, its questions and answer key are snapshotted into the attempt, so later edits to a test can't change an in-progress or past result.
- **Race-safe, idempotent submission.** Starting and submitting attempts run inside Postgres transactions with **advisory locks**. A double-click or retry can never create two attempts or score one twice.
- **Auth built in-house.** Short-lived JWT access tokens, plus rotating refresh tokens in `httpOnly` cookies. Only **SHA-256 hashes** of tokens are stored, and **reuse of a revoked token revokes every session** (token-theft protection).
- **Role-based access control:** users → roles → permissions tables, enforced by an `authorize` middleware.
- **Validated at the edge:** every request body, query and param goes through **Zod** schemas; environment config is Zod-validated too.
- **Production hardening:** Helmet, CORS, compression, rate limiting, structured Winston logs, a consistent `ApiResponse` / `ApiError` shape.
- **Portable database.** Plain PostgreSQL through Prisma. Supabase is used only as a host, so moving to AWS RDS is a connection-string change.

## 🏗️ Architecture

```
frontend/ (React + Vite + Zustand)
   │  REST /api/v1  (Bearer access token + httpOnly refresh cookie)
   ▼
backend/ (Express 5 + TypeScript)
   routes → validators (Zod) → controllers → services → Prisma
   middlewares: authenticate · authorize · validate · rateLimit · errorHandler
   ▼
PostgreSQL (52 models: users & RBAC, catalog, content, questions,
            tests & attempts, progress, revision, readiness, notifications, audit)
```

## 🚀 Run it locally

**Needs:** Node 20+, and a PostgreSQL database (local or Supabase).

```bash
git clone https://github.com/architjoke/Quiz-Module.git
cd Quiz-Module
npm install

# Backend
cd backend
npm install
cp .env.example .env           # set DATABASE_URL, DIRECT_URL and JWT secrets
npm run prisma:generate
npm run prisma:migrate:deploy
npm run prisma:seed            # roles, admin users, CMA parts, sample content
cd ..

# Frontend
cd frontend
npm install
cp .env.example .env           # VITE_API_BASE_URL=http://localhost:5000/api/v1
cd ..

# Both together
npm run dev
```

The API runs on `http://localhost:5000/api/v1` and the web app on Vite's URL (usually `http://localhost:5173`).

| Command (from the repo root) | Does |
|---|---|
| `npm run dev` | Backend and frontend together |
| `npm run typecheck` | Type-check both apps |
| `npm test` | Backend tests |
| `npm run build` | Production builds |

Full API reference, environment variables and the auth model are in **[backend/README.md](backend/README.md)**.

## 🗺️ Roadmap

- [x] Auth, RBAC, catalog, content, question bank, practice, timed tests, revision, readiness, admin
- [ ] Frontend redesign *(in progress)*
- [ ] AI tutor and AI question generation (the schema for both is already in place)
- [ ] Payments and subscriptions (models in place)
- [ ] Wider test coverage

---

Built by **[Archit Gupta](https://github.com/architjoke)**.
