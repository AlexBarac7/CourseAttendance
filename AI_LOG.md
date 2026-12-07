# AI Log · CourseAttendance

Entries are listed from newest to oldest.
Add each new entry immediately below this note, above all existing entries.

## 2026-12-07 · Deploying and verifying the demo

Tool used: Codex, with the project build workflow, the Supabase and Vercel CLIs, and Playwright.

What I asked for (briefly): Publish a public home page and a demo login, add a PostgreSQL health check, add login and health checks to CI, and verify the hosted demo over HTTPS.

What I received: Codex added a public home page and an email and password form. The Next.js server signs in through Supabase Auth, stores the session in HttpOnly cookies, and clears the cookies on sign-out. The protected API returns HTTP 401 without a session. Codex set up dedicated Supabase and Vercel projects, disabled public signups, and created a demo user through Supabase Auth Admin. The first PostgreSQL connection failed certificate validation. Configuring the official Supabase CA allowed the health endpoint to run `SELECT 1` over verified TLS. Codex deployed the local `feat/live-login` checkout through Vercel CLI. Six Playwright checks passed locally and five passed on the public HTTPS deployment. The test for HTTP 503 with an unreachable database ran locally. The GitHub Actions job was added and its first run for this change was pending. [Deployment guide](docs/DEPLOY.md) · [Public demo](https://courseattendance.vercel.app/)

What I did with it: I approved the demo sign-in and hosted deployment, authorized access to Vercel and Supabase, and asked for an explanation of how the browser, Next.js, Supabase Auth, and PostgreSQL communicate. The university identity provider remains open under Q-006.

## 2026-12-07 · Local Next.js and Supabase setup

Tool used: Codex, with the project plan, build, and check workflows and the Supabase skills.

What I asked for (briefly): Set up the approved Next.js and Supabase stack locally, verify it in WSL, and identify what remained before deployment.

What I received: A minimal Next.js App Router application with TypeScript and a pinned Supabase CLI. Docker ran PostgreSQL, Auth, and Storage. Lint, TypeScript, the build, and ledger lint passed. The starter page returned HTTP 200, and a read-only query returned 1 from local PostgreSQL. The deployment check found that the login and health endpoints were still missing.

What I did with it: I started Docker Desktop and confirmed the engine responded. I approved the local setup plan, asked how the Next.js frontend and API fit together, and chose to commit the verified setup before adding the database connection, login, and health check.

## 2026-12-07 · CourseAttendance stack selection

Tool used: Codex, with free-form prompts and local Supabase, PostgreSQL, Vercel CLI, and Docker Compose skills consulted.

What I asked for (briefly): Re-read the project requirements, recommend a stack based on Vercel, Supabase, PostgreSQL, and Docker, and explain how the frontend, backend, and services fit together.

What I received: A proposal for a single Next.js and TypeScript application with React and a Node.js API on Vercel, managed PostgreSQL, Auth, and private Storage on Supabase, and Docker for local development and CI. The proposal covered evaluator access, shared rate limits, secure sessions, automated migrations, and tests on real PostgreSQL.

What I did with it: I asked for a clearer breakdown of frontend and backend, then for a mapping from the project requirements to each technology. I approved the integrated stack and asked Codex to record the decision and the answered stack question. The university identity provider and student behavior during an instructor outage remain open.
