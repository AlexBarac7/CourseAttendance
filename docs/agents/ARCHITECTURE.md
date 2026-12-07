# Architecture — CourseAttendance

<!-- graffino-agentic:begin v1 -->
> How this repo is built, generated from the code at backfill and kept current by
> whoever changes the structure. The code wins: when this page is wrong, fix it.
<!-- graffino-agentic:end -->

## Overview
The Next.js App Router application provides the public home page, demo
authentication and a PostgreSQL health endpoint. The
[approved stack](DECISIONS.md) uses Vercel and managed Supabase in production.

## Parts
| Part | Path | Responsibility | Talks to |
|---|---|---|---|
| Next.js app | `app/` | Renders the home, sign-in and account pages and serves the health and session APIs | Browser, Supabase Auth, PostgreSQL |
| Local Supabase | `supabase/config.jsonc` | Configures local PostgreSQL, Auth, and Storage | Docker Engine |
| Working rules | `AGENTS.md`, `CLAUDE.md` | Agent workflow | Knowledge ledger |
| Knowledge ledger | `docs/agents/` | Decisions, patterns, contracts, and questions | Working rules |
| CI | `.github/workflows/ci.yml` | Validates the ledger, builds the app and runs browser and API smoke tests with local Supabase | GitHub Actions, Docker Engine |
| Workflow skills | `.claude/skills/`, `.agents/skills/` | Planning and implementation instructions | Agent definitions |
| Agent definitions | `.claude/agents/` | Planner and builder roles | Workflow skills |

## Data flow
Next.js sends email and password to Supabase Auth from a Server Action and
stores the session in HttpOnly cookies. The session endpoint verifies the
user with Supabase Auth. The public health endpoint runs `select 1` through
the PostgreSQL connection pool.

## State and storage
The Supabase CLI configures PostgreSQL, Auth, and Storage for local development.
The application schema and private document bucket are pending.

## Configuration
The root npm manifest and lockfile define the Node.js application and the
Supabase CLI version. The local service configuration lives in `supabase/config.jsonc`.

## Build, deploy, runtime
Next.js builds and runs on Node.js 22. Docker runs the local Supabase services.
See the [deployment guide](../DEPLOY.md) for hosted configuration and verification.

## Boundaries
The demo uses an administrator-created Auth account. University sign-in remains
open under [Q-006](OPEN-QUESTIONS.md#q-006--which-university-identity-provider-can-the-pilot-use).
