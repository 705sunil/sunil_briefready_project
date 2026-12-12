# BriefReady

BriefReady converts unclear, unstructured client project requests into structured, reviewable, and exportable project briefs for freelancers and small teams.

## Key Features

- **Request Validation & Contradiction Detection**: Classifies inputs before analysis (`valid_project_request`, `incomplete_valid_project_idea`, `invalid_random_text`, `casual_conversation`, `unrelated_query`, `unsupported_or_unsafe`, `extremely_long_input`) and flags contradictory requirements.
- **Server-Side AI Integration + Honest Local Demo Mode**:
  - Supports **OpenAI** (`OPENAI_API_KEY`) or **Google Gemini** (`GEMINI_API_KEY`) via server-side API routes (`/api/analyze`, `/api/scope-diff`, `/api/meeting-notes`) with **Zod** schema validation, rate limiting, timeouts, and strict verbatim quote verification.
  - When no AI API key is configured, runs an explicit **Local Demo Mode** using deterministic heuristics across 18+ project categories. Failed AI calls never silently fall back to fake results.
- **Interactive Brief Dashboard**:
  - Indicative Completeness Meter, Priority Action Center, 8-item Project Readiness Checklist, Confirmed Requirements with expandable verbatim evidence, Scope Risk Radar, Assumption Detector, Deliverables Checklist, Client Question Tracker (`Pending` / `Sent` / `Answered` / `Resolved`), and Client Communication Assistant.
- **Consultancy-Grade Multi-Page PDF Reports**:
  - Built with `jsPDF` + `jspdf-autotable` and bundled `DejaVuSans` TTF fonts for Unicode and Indian Rupee (`₹`) support, live Preview Report modal, Regenerate after edits, and Download PDF.
- **Freelancer Workspace (`My Projects`)**:
  - Save, rename, delete, and version-track projects; run Scope Change Detection on revised requests; generate editable Proposals; analyze Meeting Notes; and draft indicative Estimations.
- **Persistence**:
  - Uses **Supabase** (`/api/projects`, `/api/projects/[id]`) when configured; otherwise clearly operates in Local Browser Storage Mode (`localStorage`).

## Setup Instructions

```bash
cd briefready
npm install
cp .env.example .env.local
```

1. *(Optional)* Add `OPENAI_API_KEY` or `GEMINI_API_KEY` in `.env.local` to enable live AI analysis.
2. *(Optional)* Create the `briefready_projects` table in Supabase using [supabase/schema.sql](supabase/schema.sql) and set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`.
3. Run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

- `npm run dev` — Start Next.js development server
- `npm run build` — Create production build
- `npm run start` — Serve production build
- `npm run lint` — Run ESLint
- `npm test` — Run automated test suite (`tests/briefready.test.ts`)

## Deployment (Vercel / Node.js)

1. Push the `briefready` directory (or configure Vercel Root Directory to `briefready`).
2. Add environment variables (`AI_PROVIDER`, `OPENAI_API_KEY` or `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`) in your hosting provider's secret settings.
3. Run `npm run build` and deploy. Never prefix secret API keys with `NEXT_PUBLIC_`.

## Known Limitations

- **Single-workspace persistence without user authentication**: User login/accounts are not implemented yet. If deploying publicly with Supabase configured, add Supabase Auth + Row-Level Security (RLS) before storing confidential client projects.
- **In-memory rate limiting**: `/api/*` rate limiting uses per-instance memory (`lib/rate-limit.ts`). For multi-instance serverless production at scale, replace with Redis/Upstash rate limiting.
- **Completeness & estimates are indicative**: Completeness scores and estimation ranges are heuristic aids, not guaranteed project quotes.
