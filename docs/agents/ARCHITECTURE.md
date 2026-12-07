# Architecture — CourseAttendance

<!-- graffino-agentic:begin v1 -->
> How this repo is built, generated from the code at backfill and kept current by
> whoever changes the structure. The code wins: when this page is wrong, fix it.
<!-- graffino-agentic:end -->

## Overview
The repository includes a minimal Next.js App Router application and a local
Supabase configuration. The [approved stack](DECISIONS.md) uses Vercel and
managed Supabase in production.

## Parts
| Part | Path | Responsibility | Talks to |
|---|---|---|---|
| Next.js app | `app/` | Renders the CourseAttendance starter page | Browser |
| Local Supabase | `supabase/config.jsonc` | Configures local PostgreSQL, Auth, and Storage | Docker Engine |
| Working rules | `AGENTS.md`, `CLAUDE.md` | Agent workflow | Knowledge ledger |
| Knowledge ledger | `docs/agents/` | Decisions, patterns, contracts, and questions | Working rules |
| Ledger CI | `.github/workflows/ci.yml` | Validates the knowledge ledger on pushes and pull requests | GitHub Actions |
| Workflow skills | `.claude/skills/`, `.agents/skills/` | Planning and implementation instructions | Agent definitions |
| Agent definitions | `.claude/agents/` | Planner and builder roles | Workflow skills |

## Data flow
The browser requests the Next.js starter page. The starter page has no database
dependency.

## State and storage
The Supabase CLI configures PostgreSQL, Auth, and Storage for local development.
The application schema and private document bucket are pending.

## Configuration
The root npm manifest and lockfile define the Node.js application and the
Supabase CLI version. The local service configuration lives in `supabase/config.jsonc`.

## Build, deploy, runtime
Next.js builds and runs on Node.js 22. Docker runs the local Supabase services.
Production deployment configuration is pending.

## Boundaries
No application contracts or integrations exist yet.
